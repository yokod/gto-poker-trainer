#!/usr/bin/env python3
"""
Deterministic PDF-to-JSON GTO Preflop Chart Extractor
for The_Ultimate_Tournament_Preflop_Guide.pdf (507 8-Max MTT charts).

Uses PyMuPDF (fitz), OpenCV (cv2), NumPy, Pillow, and RapidOCR (local ONNX OCR
for the chart header bar labels & validation percentages — no LLM Vision API).
"""

import argparse
from concurrent.futures import ProcessPoolExecutor
import json
import os
import re
import sys
from typing import Dict, List, Optional, Tuple

import cv2
import fitz
import numpy as np
from rapidocr_onnxruntime import RapidOCR

RANKS = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"]

# Grid geometry inside every 659x425 embedded chart image
IMG_W = 659
IMG_H = 425
HDR_Y0 = 0
HDR_Y1 = 47
GRID_Y0 = 52
GRID_Y1 = 425
CELL_H = (GRID_Y1 - GRID_Y0) / 13.0
CELL_W = IMG_W / 13.0

# Canonical RGB prototypes for header action classes
CANONICAL_COLORS = {
    "MAROON": np.array([88.0, 17.0, 17.0]),   # All-In / Shove
    "RED":    np.array([241.0, 60.0, 59.0]),  # Raise / 3-Bet / 4-Bet
    "GREEN":  np.array([93.0, 191.0, 102.0]), # Call / Limp / Check
    "BLUE":   np.array([61.0, 121.0, 185.0]), # Fold
}
BLACK_RGB = np.array([8.0, 8.0, 8.0])

SCENARIO_MAP = {
    "RAISE FIRST IN": "RFI",
    "VS RFI": "VS_RFI",
    "VS 3-BET": "VS_3BET",
    "VS 4-BET": "VS_4BET",
}


def hand_name_and_combos(r: int, c: int) -> Tuple[str, int]:
    if r == c:
        return f"{RANKS[r]}{RANKS[c]}", 6
    elif r < c:
        return f"{RANKS[r]}{RANKS[c]}s", 4
    else:
        return f"{RANKS[c]}{RANKS[r]}o", 12


def classify_canonical_color(rgb: np.ndarray) -> str:
    best_name = "BLUE"
    best_dist = float("inf")
    for name, proto in CANONICAL_COLORS.items():
        d = float(np.linalg.norm(rgb - proto))
        if d < best_dist:
            best_dist = d
            best_name = name
    return best_name


def format_bb_size(num_str: str) -> str:
    """Round noisy 3-decimal solver sizes (e.g. 7.498 -> 7.5, 10.005 -> 10, 2.3 -> 2.3)."""
    val = round(float(num_str), 1)
    if val == int(val):
        return f"{int(val)}bb"
    return f"{val:.1f}bb"


def clean_action_label(raw: str, color_class: str, stack_bb: int) -> str:
    """Normalize OCR text for a header action button."""
    s = raw.strip()
    s = re.sub(r"\s+", " ", s)

    # BLUE is always Fold; MAROON is always Allin {stack_bb}bb
    if color_class == "BLUE":
        return "Fold"
    if color_class == "MAROON":
        return f"Allin {stack_bb}bb"

    # GREEN is Call, Limp, or Check
    if color_class == "GREEN":
        low = s.lower()
        if "limp" in low:
            return "Limp"
        if "check" in low:
            return "Check"
        return "Call"

    # RED is Raise / 3-Bet / 4-Bet with a bb size (e.g. "Raise 7.498bb" -> "Raise 7.5bb")
    m = re.search(r"(\d+(?:\.\d+)?)\s*b[b68]?", s, re.IGNORECASE)
    if m:
        return f"Raise {format_bb_size(m.group(1))}"
    # Check for bare number if 'bb' was clipped
    m2 = re.search(r"(\d+(?:\.\d+)?)", s)
    if m2:
        return f"Raise {format_bb_size(m2.group(1))}"
    return "Raise"


def parse_header_buttons(
    arr: np.ndarray, ocr: RapidOCR, stack_bb: int
) -> List[Dict]:
    """
    Detect colored action buttons in the header bar, sample their exact RGB,
    and OCR the action label and printed total percentage.
    """
    img_h, img_w = arr.shape[:2]
    sy = img_h / float(IMG_H)
    sx = img_w / float(IMG_W)
    hdr_y1 = int(round(HDR_Y1 * sy))

    hdr = arr[0:hdr_y1, :, :]
    # Non-black columns in header (max RGB > 40)
    y_scan0 = int(round(5 * sy))
    y_scan1 = int(round(42 * sy))
    col_bright = hdr[y_scan0:y_scan1, :, :].max(axis=2).mean(axis=0) > 40
    boxes = []
    in_b = False
    start = 0
    for x, v in enumerate(col_bright):
        if v and not in_b:
            start = x
            in_b = True
        elif not v and in_b:
            boxes.append((start, x - 1))
            in_b = False
    if in_b:
        boxes.append((start, len(col_bright) - 1))
    min_btn_w = int(round(20 * sx))
    boxes = [(x0, x1) for x0, x1 in boxes if x1 - x0 > min_btn_w]

    buttons = []
    for x0, x1 in boxes:
        # Sample clean top strip of button (avoiding white text)
        py0, py1 = int(round(3 * sy)), int(round(8 * sy))
        px_pad = int(round(8 * sx))
        patch = arr[py0:py1, x0 + px_pad : max(x0 + px_pad + 1, x1 - px_pad)]
        med_rgb = np.median(patch.reshape(-1, 3), axis=0).astype(float)
        color_class = classify_canonical_color(med_rgb)

        # Crop button, upscale 2x for fast & crisp OCR
        cy0, cy1 = int(round(2 * sy)), int(round(45 * sy))
        crop = arr[cy0:cy1, x0 + 2 : max(x0 + 3, x1 - 1)]
        up = cv2.resize(crop, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
        res, _ = ocr(cv2.cvtColor(up, cv2.COLOR_RGB2BGR))

        label_text = ""
        pct_val: Optional[float] = None
        if res:
            items = []
            for box, txt, score in res:
                yc = sum(pt[1] for pt in box) / 4.0
                xc = sum(pt[0] for pt in box) / 4.0
                items.append((yc, xc, txt.strip()))
            items.sort()

            label_parts = []
            for yc, xc, txt in items:
                m = re.search(r"(\d+(?:\.\d+)?)\s*%", txt)
                if m:
                    val = float(m.group(1))
                    # Fix OCR occasionally dropping decimal point (e.g. 731 -> 7.31, 4717 -> 47.17)
                    if val > 100.0:
                        val = round(val / 100.0, 2)
                    pct_val = val
                    rem = txt[: m.start()].strip()
                    if rem:
                        label_parts.append(rem)
                else:
                    label_parts.append(txt)
            label_text = " ".join(label_parts).strip()

        action_name = clean_action_label(label_text, color_class, stack_bb)
        buttons.append(
            {
                "action": action_name,
                "color_class": color_class,
                "rgb": med_rgb,
                "header_pct": pct_val,
                "x0": x0,
                "x1": x1,
            }
        )

    # Deduplicate action names if two buttons somehow got identical OCR names
    seen = {}
    for b in buttons:
        a = b["action"]
        if a in seen:
            seen[a] += 1
            b["action"] = f"{a} ({b['color_class'].title()})"
        else:
            seen[a] = 1

    return buttons


def extract_grid_hands(
    arr: np.ndarray, buttons: List[Dict], snap_threshold: float = 0.03
) -> Tuple[Dict[str, Dict[str, float]], Dict[str, float]]:
    """
    Divide the 13x13 grid into 169 cells, sample clean text-free horizontal strips
    (scaled proportionally to arr.shape), classify every pixel against the chart's
    header RGB prototypes + BLACK, and return:
      - hands: { "AA": {"Raise 2.3bb": 1.0}, ... } (omitting BLACK out-of-range hands)
      - weighted_pcts: { action: weighted_combo_pct } across all in-range hands
    """
    img_h, img_w = arr.shape[:2]
    sy = img_h / float(IMG_H)
    sx = img_w / float(IMG_W)
    grid_y0 = GRID_Y0 * sy
    cell_h = (img_h - grid_y0) / 13.0
    cell_w = img_w / 13.0

    protos = np.vstack([b["rgb"] for b in buttons] + [BLACK_RGB])  # (K+1, 3)
    k_actions = len(buttons)
    black_idx = k_actions

    hands: Dict[str, Dict[str, float]] = {}
    action_combos = {b["action"]: 0.0 for b in buttons}
    total_in_range_combos = 0.0

    top_dy0, top_dy1 = int(round(4 * sy)), int(round(8 * sy))
    bot_dy0, bot_dy1 = int(round(21 * sy)), int(round(25 * sy))
    x_pad = max(1, int(round(3 * sx)))

    for r in range(13):
        y0 = int(round(grid_y0 + r * cell_h))
        # Clean horizontal strips completely avoiding center white text (dy=9..19)
        # and top/bottom 1-2px borders
        y_rows = list(range(y0 + top_dy0, min(y0 + top_dy1, img_h))) + list(
            range(y0 + bot_dy0, min(y0 + bot_dy1, img_h))
        )
        for c in range(13):
            x0 = int(round(c * cell_w))
            x1 = int(round((c + 1) * cell_w))
            # Avoid left/right 1-2px borders & rounded corners
            xs0 = min(x0 + x_pad, img_w - 1)
            xs1 = max(xs0 + 1, min(x1 - x_pad, img_w))

            strip = arr[y_rows, xs0:xs1, :].reshape(-1, 3).astype(float)
            # Squared Euclidean distance to each prototype: (N, K+1)
            dists = np.sum((strip[:, None, :] - protos[None, :, :]) ** 2, axis=2)
            labels = np.argmin(dists, axis=1)

            total_px = len(labels)
            black_ratio = float(np.sum(labels == black_idx)) / total_px
            if black_ratio > 0.85:
                # Fallback for partially-rendered/low-height cells (e.g. p87 BTN vs HJ All-In)
                # Check the very bottom 2 interior rows (dy=24..25) before declaring out-of-range
                y_bot_rows = [
                    min(y0 + int(round(d * sy)), img_h - 1) for d in (24, 25)
                ]
                bot_strip = arr[y_bot_rows, xs0:xs1, :].reshape(-1, 3).astype(float)
                bot_dists = np.sum(
                    (bot_strip[:, None, :] - protos[None, :, :]) ** 2, axis=2
                )
                bot_labels = np.argmin(bot_dists, axis=1)
                bot_non_black = bot_labels[bot_labels != black_idx]
                if len(bot_non_black) < 0.4 * len(bot_labels):
                    # Truly out of range (folded on previous street)
                    continue
                non_black = bot_non_black
            else:
                non_black = labels[labels != black_idx]
            if len(non_black) == 0:
                continue

            raw_freqs = {}
            for i, b in enumerate(buttons):
                f = float(np.sum(non_black == i)) / len(non_black)
                if f >= snap_threshold:
                    raw_freqs[b["action"]] = f

            if not raw_freqs:
                # Edge case: take max action
                counts = [int(np.sum(non_black == i)) for i in range(k_actions)]
                best_i = int(np.argmax(counts))
                raw_freqs[buttons[best_i]["action"]] = 1.0

            # Renormalize and round to 2 decimal places summing strictly to 1.0
            s_raw = sum(raw_freqs.values())
            normed = {k: round(v / s_raw, 2) for k, v in raw_freqs.items()}
            # Drop any that rounded to 0.0
            normed = {k: v for k, v in normed.items() if v > 0.0}
            residual = round(1.0 - sum(normed.values()), 2)
            if residual != 0.0:
                top_k = max(normed, key=lambda k: normed[k])
                normed[top_k] = round(normed[top_k] + residual, 2)

            hname, combos = hand_name_and_combos(r, c)
            hands[hname] = normed
            total_in_range_combos += combos
            for act, freq in normed.items():
                action_combos[act] += combos * freq

    weighted_pcts = {}
    if total_in_range_combos > 0:
        for b in buttons:
            act = b["action"]
            weighted_pcts[act] = round(100.0 * action_combos[act] / total_in_range_combos, 2)
    else:
        for b in buttons:
            weighted_pcts[b["action"]] = 0.0

    return hands, weighted_pcts


def parse_chart_metadata(
    stack_bb: int, scenario: str, raw_title: str
) -> Dict:
    """Parse hero_pos, villain_pos, display title, and deterministic unique id."""
    if "·" in raw_title:
        left, suffix = [p.strip() for p in raw_title.split("·", 1)]
    else:
        left, suffix = raw_title.strip(), ""

    if " vs " in left:
        hero_pos, villain_pos = [p.strip() for p in left.split(" vs ", 1)]
    else:
        hero_pos, villain_pos = left.strip(), None

    display_title = f"{left} {suffix}".strip()

    def slug(s: str) -> str:
        s = s.lower().replace("+", "p").replace("-", "")
        return re.sub(r"[^a-z0-9]+", "_", s).strip("_")

    scen_slug = scenario.lower()
    if villain_pos:
        base_id = f"{stack_bb}bb_{scen_slug}_{slug(hero_pos)}_vs_{slug(villain_pos)}"
    else:
        base_id = f"{stack_bb}bb_{scen_slug}_{slug(hero_pos)}"

    # Disambiguate special villain actions (All-In, Limp)
    suf_low = suffix.lower()
    if "all-in" in suf_low or "allin" in suf_low:
        base_id += "_allin"
    elif "limp" in suf_low:
        base_id += "_limp"

    return {
        "id": base_id,
        "stack_bb": stack_bb,
        "scenario": scenario,
        "hero_pos": hero_pos,
        "villain_pos": villain_pos,
        "villain_action": suffix or scenario,
        "title": display_title,
    }


def extract_pages(
    pdf_path: str, pages: List[int], ocr: RapidOCR
) -> Tuple[List[Dict], List[Dict]]:
    """Extract charts from 1-indexed page numbers. Returns (charts, validation_rows)."""
    doc = fitz.open(pdf_path)
    charts = []
    val_rows = []

    for pnum in pages:
        page = doc[pnum - 1]
        imgs = [im for im in page.get_image_info(xrefs=True) if im["width"] > 100]
        # Sort top-to-bottom, left-to-right
        imgs.sort(key=lambda im: (round(im["bbox"][1] / 50.0), im["bbox"][0]))

        # Collect text lines
        lines = []
        for b in page.get_text("dict")["blocks"]:
            if b["type"] == 0:
                for l in b["lines"]:
                    txt = "".join(s["text"] for s in l["spans"]).strip()
                    if txt and "POKERCOACHING" not in txt:
                        lines.append((l["bbox"], txt))

        stack_txt = next((t for bb, t in lines if bb[1] < 80 and "BB" in t), None)
        scen_txt = next((t for bb, t in lines if bb[1] < 80 and "BB" not in t), None)
        if not stack_txt or not scen_txt:
            raise ValueError(f"Page {pnum}: Missing stack/scenario header ({stack_txt}, {scen_txt})")

        stack_bb = int(re.search(r"(\d+)", stack_txt).group(1))
        scenario = SCENARIO_MAP[scen_txt.strip().upper()]

        for im in imgs:
            ix0, iy0, ix1, iy1 = im["bbox"]
            cands = [
                (bb, t)
                for bb, t in lines
                if iy0 - 40 <= bb[1] <= iy0 and abs(bb[0] - ix0) < 30
            ]
            if len(cands) != 1:
                raise ValueError(f"Page {pnum}: Expected 1 title above chart, got {cands}")
            raw_title = cands[0][1]

            # Extract native embedded RGB array and verify expected chart dimensions
            pix = fitz.Pixmap(doc, im["xref"])
            if pix.n > 3:
                pix = fitz.Pixmap(fitz.csRGB, pix)
            arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(
                pix.height, pix.width, 3
            )
            assert arr.shape[0] >= 300 and arr.shape[1] >= 400, (
                f"Page {pnum}: Unexpected chart image size {arr.shape}"
            )
            if (arr.shape[1], arr.shape[0]) != (IMG_W, IMG_H):
                print(
                    f"NOTE: Page {pnum} chart '{raw_title}' has size {arr.shape[1]}x{arr.shape[0]} "
                    f"(scaling proportionally from {IMG_W}x{IMG_H})",
                    file=sys.stderr,
                )

            meta = parse_chart_metadata(stack_bb, scenario, raw_title)
            buttons = parse_header_buttons(arr, ocr, stack_bb)
            hands, weighted_pcts = extract_grid_hands(arr, buttons)

            chart_obj = {
                "id": meta["id"],
                "stack_bb": meta["stack_bb"],
                "scenario": meta["scenario"],
                "hero_pos": meta["hero_pos"],
                "villain_pos": meta["villain_pos"],
                "title": meta["title"],
                "actions": [b["action"] for b in buttons],
                "action_colors": {b["action"]: b["color_class"] for b in buttons},
                "header_pcts": {
                    b["action"]: b["header_pct"] for b in buttons
                },
                "hands": hands,
            }
            charts.append(chart_obj)

            # Build validation record
            diffs = []
            comp_str = []
            for b in buttons:
                act = b["action"]
                hp = b["header_pct"]
                ep = weighted_pcts[act]
                if hp is not None:
                    d = abs(ep - hp)
                    diffs.append(d)
                    comp_str.append(f"{act}: ext={ep:.2f}% vs hdr={hp:.2f}% (Δ={d:.2f}%)")
                else:
                    comp_str.append(f"{act}: ext={ep:.2f}% vs hdr=N/A")

            val_rows.append(
                {
                    "page": pnum,
                    "id": meta["id"],
                    "title": meta["title"],
                    "in_range_hands": len(hands),
                    "max_diff": max(diffs) if diffs else None,
                    "details": " | ".join(comp_str),
                }
            )

    return charts, val_rows


def _worker_extract_chunk(args_tuple):
    pdf_path, page_chunk = args_tuple
    ocr = RapidOCR(use_angle_cls=False)
    return extract_pages(pdf_path, page_chunk, ocr)


def main():
    parser = argparse.ArgumentParser(
        description="Extract MTT Preflop GTO charts from PDF to JSON."
    )
    parser.add_argument(
        "--pdf",
        default="The_Ultimate_Tournament_Preflop_Guide.pdf",
        help="Path to the PDF file",
    )
    parser.add_argument(
        "--pages",
        default="4-95",
        help="Pages to extract (e.g. '4,13,18,63' or '4-95')",
    )
    parser.add_argument(
        "--out",
        default="data/ranges.json",
        help="Output JSON path (ignored if --dry-run)",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=6,
        help="Number of parallel worker processes (default: 6)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run extraction and print validation report without writing JSON",
    )
    args = parser.parse_args()

    # Parse page list
    pages: List[int] = []
    for part in args.pages.split(","):
        part = part.strip()
        if "-" in part:
            a, b = part.split("-", 1)
            pages.extend(range(int(a), int(b) + 1))
        else:
            pages.append(int(part))

    n_workers = max(1, min(args.workers, len(pages)))
    print(f"Processing {len(pages)} page(s) using {n_workers} worker(s)...")

    charts: List[Dict] = []
    val_rows: List[Dict] = []
    if n_workers == 1:
        ocr = RapidOCR(use_angle_cls=False)
        charts, val_rows = extract_pages(args.pdf, pages, ocr)
    else:
        chunks = [pages[i::n_workers] for i in range(n_workers)]
        chunks = [c for c in chunks if c]
        with ProcessPoolExecutor(max_workers=len(chunks)) as ex:
            results = list(
                ex.map(_worker_extract_chunk, [(args.pdf, ch) for ch in chunks])
            )
        # Reassemble in original page order
        by_page: Dict[int, Tuple[List[Dict], List[Dict]]] = {}
        for ch_charts, ch_vals in results:
            for c_obj, v_row in zip(ch_charts, ch_vals):
                p = v_row["page"]
                if p not in by_page:
                    by_page[p] = ([], [])
                by_page[p][0].append(c_obj)
                by_page[p][1].append(v_row)
        for p in pages:
            if p in by_page:
                charts.extend(by_page[p][0])
                val_rows.extend(by_page[p][1])

    # Check ID uniqueness
    ids = [c["id"] for c in charts]
    if len(ids) != len(set(ids)):
        from collections import Counter
        dups = [k for k, v in Counter(ids).items() if v > 1]
        print(f"WARNING: Duplicate chart IDs detected: {dups}", file=sys.stderr)

    # Print Validation Report
    print("\n" + "=" * 90)
    print(f"VALIDATION REPORT ({len(charts)} charts across {len(pages)} pages)")
    print("=" * 90)
    full_range_diffs = []
    partial_range_diffs = []
    missing_hdr = 0
    for row in val_rows:
        if row["max_diff"] is None:
            missing_hdr += 1
        elif row["in_range_hands"] == 169:
            full_range_diffs.append(row["max_diff"])
        else:
            partial_range_diffs.append(row["max_diff"])
        if len(val_rows) <= 30 or (row["max_diff"] is not None and row["max_diff"] > 5.0) or row["max_diff"] is None:
            print(
                f"p{row['page']:02d} | {row['id']:35s} | hands={row['in_range_hands']:3d} | {row['details']}"
            )

    print("-" * 90)
    if full_range_diffs:
        print(
            f"Full-range charts (169 hands, n={len(full_range_diffs)}): "
            f"mean max-diff = {np.mean(full_range_diffs):.2f}%, "
            f"median = {np.median(full_range_diffs):.2f}%, "
            f"max = {np.max(full_range_diffs):.2f}%"
        )
    if partial_range_diffs:
        print(
            f"Partial-range charts (<169 hands, n={len(partial_range_diffs)}): "
            f"mean max-diff = {np.mean(partial_range_diffs):.2f}%, "
            f"median = {np.median(partial_range_diffs):.2f}%, "
            f"max = {np.max(partial_range_diffs):.2f}% "
            "(Note: partial-range charts in the PDF weight header % by prior-street reach freq)"
        )
    if missing_hdr:
        print(f"Charts with missing OCR header pct: {missing_hdr}")
    print("=" * 90)

    if not args.dry_run:
        os.makedirs(os.path.dirname(args.out) or ".", exist_ok=True)
        with open(args.out, "w", encoding="utf-8") as f:
            json.dump(charts, f, indent=2)
        print(f"\nSaved {len(charts)} charts to {args.out}")


if __name__ == "__main__":
    main()
