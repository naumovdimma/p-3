#!/usr/bin/env python3
"""Convert every page of the supplied PDF into an editable vector DXF sheet.

Existing PDF vector paths become CAD line/polyline entities. Embedded raster
assets are traced into colored contour polylines; no image underlays are used.
Coordinates are scaled so the whole printed page is represented in millimetres.
"""

from __future__ import annotations

import argparse
import math
import re
from pathlib import Path

import cv2
import ezdxf
import numpy as np
import pymupdf


PT_TO_MM = 25.4 / 72.0
RGB_PALETTE = {
    1: (255, 0, 0),
    2: (255, 255, 0),
    3: (0, 255, 0),
    4: (0, 255, 255),
    5: (0, 0, 255),
    6: (255, 0, 255),
    7: (0, 0, 0),
    8: (128, 128, 128),
    9: (192, 192, 192),
    30: (255, 127, 0),
}


def nearest_aci(rgb: tuple[int, int, int] | None) -> int:
    if rgb is None:
        return 7
    if max(rgb) < 70:
        return 7
    if max(rgb) - min(rgb) < 22:
        return 8 if sum(rgb) / 3 < 155 else 9
    return min(
        RGB_PALETTE,
        key=lambda aci: sum((rgb[i] - RGB_PALETTE[aci][i]) ** 2 for i in range(3)),
    )


def point_xy(point, page_height: float) -> tuple[float, float]:
    x = min(max(float(point.x), 0.0), float("inf"))
    y = min(max(float(point.y), 0.0), page_height)
    return x * PT_TO_MM, (page_height - y) * PT_TO_MM


def bezier_points(points, page_height: float, steps: int = 12):
    p0, p1, p2, p3 = points
    out = []
    for i in range(steps + 1):
        t = i / steps
        u = 1.0 - t
        x = u**3 * p0.x + 3 * u**2 * t * p1.x + 3 * u * t**2 * p2.x + t**3 * p3.x
        y = u**3 * p0.y + 3 * u**2 * t * p1.y + 3 * u * t**2 * p2.y + t**3 * p3.y
        out.append((x * PT_TO_MM, (page_height - y) * PT_TO_MM))
    return out


def add_polyline(msp, points, layer: str, aci: int, lineweight: int = 0, close: bool = False):
    cleaned = []
    for p in points:
        q = (float(p[0]), float(p[1]))
        if not cleaned or math.dist(cleaned[-1], q) > 1e-6:
            cleaned.append(q)
    if close and len(cleaned) > 2 and math.dist(cleaned[0], cleaned[-1]) < 1e-6:
        cleaned.pop()
    if len(cleaned) < 2:
        return 0
    attrs = {"layer": layer, "color": aci}
    if lineweight > 0:
        attrs["lineweight"] = min(211, lineweight)
    msp.add_lwpolyline(cleaned, close=close, dxfattribs=attrs)
    return 1


def create_layers(doc):
    for aci in RGB_PALETTE:
        name = f"PDF_ACI_{aci:03d}"
        if name not in doc.layers:
            doc.layers.new(name, dxfattribs={"color": aci})
    if "PDF_TEXT" not in doc.layers:
        doc.layers.new("PDF_TEXT", dxfattribs={"color": 7})
    if "PDF_IMAGE_TRACE" not in doc.layers:
        doc.layers.new("PDF_IMAGE_TRACE", dxfattribs={"color": 7})


def add_linetype(doc, dashes: str | None) -> str | None:
    if not dashes:
        return None
    match = re.search(r"\[([^\]]+)\]", dashes)
    if not match:
        return None
    try:
        lengths = [float(x) for x in re.findall(r"[-+]?\d*\.?\d+", match.group(1))]
    except ValueError:
        return None
    if not lengths or all(abs(x) < 1e-8 for x in lengths):
        return None
    segments = [abs(x) * PT_TO_MM for x in lengths]
    pattern = [sum(segments)] + [v if i % 2 == 0 else -v for i, v in enumerate(segments)]
    key = "PDF_DASH_" + "_".join(f"{v:.3f}" for v in segments)
    if key not in doc.linetypes:
        try:
            doc.linetypes.new(key, dxfattribs={"description": "Imported PDF dash pattern", "pattern": pattern})
        except (ValueError, ezdxf.DXFValueError):
            return None
    return key


def item_vertices(item, page_height: float):
    kind = item[0]
    if kind == "l":
        return [point_xy(item[1], page_height), point_xy(item[2], page_height)], False
    if kind == "c":
        return bezier_points(item[1:], page_height), False
    if kind == "re":
        rect = item[1]
        pts = [
            (rect.x0, rect.y0), (rect.x1, rect.y0),
            (rect.x1, rect.y1), (rect.x0, rect.y1),
        ]
        return [(x * PT_TO_MM, (page_height - y) * PT_TO_MM) for x, y in pts], True
    if kind == "qu":
        q = item[1]
        pts = [q.ul, q.ur, q.lr, q.ll]
        return [point_xy(p, page_height) for p in pts], True
    return [], False


def pdf_vector_paths(page, msp, doc, counts):
    h = page.rect.height
    w = page.rect.width
    for path in page.get_drawings():
        fill = path.get("fill")
        stroke = path.get("color")
        rect = path.get("rect")
        if fill is not None and stroke is None and rect is not None:
            is_page_bg = (
                max(fill) > 0.985
                and rect.width >= w * 0.98
                and rect.height >= h * 0.98
            )
            if is_page_bg:
                continue
        rgb = tuple(round(c * 255) for c in stroke) if stroke is not None else (
            tuple(round(c * 255) for c in fill) if fill is not None else (0, 0, 0)
        )
        aci = nearest_aci(rgb)
        layer = f"PDF_ACI_{aci:03d}"
        width = path.get("width")
        lw = max(0, round(float(width or 0) * PT_TO_MM * 100))
        dash = add_linetype(doc, path.get("dashes")) if stroke is not None else None
        for item in path.get("items", []):
            verts, closed = item_vertices(item, h)
            if not verts:
                continue
            if len(verts) == 2 and item[0] == "l":
                attrs = {"layer": layer, "color": aci}
                if lw:
                    attrs["lineweight"] = min(211, lw)
                if dash:
                    attrs["linetype"] = dash
                msp.add_line(verts[0], verts[1], dxfattribs=attrs)
                counts["pdf_lines"] += 1
            else:
                add_polyline(msp, verts, layer, aci, lw, closed)
                counts["pdf_polylines"] += 1


def text_entities(page, msp, counts):
    h = page.rect.height
    for block in page.get_text("dict").get("blocks", []):
        for line in block.get("lines", []):
            direction = line.get("dir", (1.0, 0.0))
            angle = math.degrees(math.atan2(-direction[1], direction[0]))
            for span in line.get("spans", []):
                text = span.get("text", "").replace("\x00", "").strip()
                if not text:
                    continue
                origin = span.get("origin", (span["bbox"][0], span["bbox"][3]))
                x = origin[0] * PT_TO_MM
                y = (h - origin[1]) * PT_TO_MM
                height = max(0.45, float(span.get("size", 8.0)) * PT_TO_MM)
                rgb_i = int(span.get("color", 0))
                rgb = ((rgb_i >> 16) & 255, (rgb_i >> 8) & 255, rgb_i & 255)
                aci = nearest_aci(rgb)
                try:
                    ent = msp.add_text(
                        text,
                        dxfattribs={
                            "insert": (x, y),
                            "height": height,
                            "rotation": angle,
                            "layer": "PDF_TEXT",
                            "color": aci,
                            "style": "PDF_ARIAL",
                        },
                    )
                    counts["text_entities"] += 1
                except (ValueError, ezdxf.DXFValueError):
                    continue


def pixmap_rgb(doc, xref: int):
    pix = pymupdf.Pixmap(doc, xref)
    if pix.n not in (3, 4):
        pix = pymupdf.Pixmap(pymupdf.csRGB, pix)
    arr = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, pix.n)
    rgb = arr[:, :, :3].copy()
    if pix.n == 4:
        alpha = arr[:, :, 3]
        rgb[alpha < 16] = 255
    return rgb


def color_masks(rgb: np.ndarray):
    hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV)
    h, s, v = cv2.split(hsv)
    neutral = ((s < 45) & (v < 248)).astype(np.uint8) * 255
    yield 7, neutral
    colored = s >= 45
    ranges = [
        (1, ((h <= 10) | (h >= 170))),
        (30, ((h > 10) & (h <= 22))),
        (2, ((h > 22) & (h <= 37))),
        (3, ((h > 37) & (h <= 82))),
        (4, ((h > 82) & (h <= 100))),
        (5, ((h > 100) & (h <= 135))),
        (6, ((h > 135) & (h < 170))),
    ]
    for aci, hue_mask in ranges:
        mask = (colored & hue_mask & (v < 252)).astype(np.uint8) * 255
        if cv2.countNonZero(mask):
            yield aci, mask


def trace_images(page, msp, doc, counts):
    seen = set()
    for info in page.get_image_info(xrefs=True):
        xref = int(info.get("xref", 0))
        bbox = tuple(float(v) for v in info["bbox"])
        if xref <= 0:
            continue
        occurrence = (xref, tuple(round(v, 2) for v in bbox))
        if occurrence in seen:
            continue
        seen.add(occurrence)
        try:
            rgb = pixmap_rgb(doc, xref)
        except Exception:
            counts["untraced_images"] += 1
            continue
        ph = page.rect.height
        x0, y0, x1, y1 = bbox
        pw, ih = rgb.shape[1], rgb.shape[0]
        if pw < 2 or ih < 2 or x1 <= x0 or y1 <= y0:
            continue
        for aci, mask in color_masks(rgb):
            contours, _ = cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)
            layer = f"PDF_ACI_{aci:03d}"
            for contour in contours:
                if cv2.arcLength(contour, True) < 3.0:
                    continue
                approx = cv2.approxPolyDP(contour, 0.65, True).reshape(-1, 2)
                if len(approx) < 2:
                    continue
                pts = []
                for px, py in approx:
                    pdf_x = x0 + (float(px) / max(1, pw - 1)) * (x1 - x0)
                    pdf_y = y0 + (float(py) / max(1, ih - 1)) * (y1 - y0)
                    pts.append((pdf_x * PT_TO_MM, (ph - pdf_y) * PT_TO_MM))
                add_polyline(msp, pts, layer, aci, lineweight=12, close=True)
                counts["image_contours"] += 1


def convert_page(pdf, page_number: int, out_path: Path):
    page = pdf[page_number - 1]
    doc = ezdxf.new("R2018", setup=True)
    doc.header["$INSUNITS"] = 4  # millimetres
    doc.header["$MEASUREMENT"] = 1
    doc.header["$LIMMIN"] = (0, 0)
    doc.header["$LIMMAX"] = (page.rect.width * PT_TO_MM, page.rect.height * PT_TO_MM)
    create_layers(doc)
    if "PDF_ARIAL" not in doc.styles:
        doc.styles.new("PDF_ARIAL", dxfattribs={"font": "Arial.ttf"})
    msp = doc.modelspace()
    counts = {"pdf_lines": 0, "pdf_polylines": 0, "image_contours": 0, "text_entities": 0, "untraced_images": 0}
    pdf_vector_paths(page, msp, doc, counts)
    text_entities(page, msp, counts)
    trace_images(page, msp, pdf, counts)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    doc.saveas(out_path)
    audit = doc.audit()
    if audit.errors:
        raise RuntimeError(f"DXF audit found {len(audit.errors)} errors in {out_path.name}")
    return {
        "page": page_number,
        "file": out_path.name,
        "entities": len(msp),
        "bytes": out_path.stat().st_size,
        "page_mm": [round(page.rect.width * PT_TO_MM, 2), round(page.rect.height * PT_TO_MM, 2)],
        **counts,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("pdf", type=Path)
    parser.add_argument("outdir", type=Path)
    parser.add_argument("--pages", help="comma-separated 1-based PDF pages; default all")
    args = parser.parse_args()
    pdf = pymupdf.open(args.pdf)
    pages = [int(x) for x in args.pages.split(",")] if args.pages else list(range(1, len(pdf) + 1))
    if any(n < 1 or n > len(pdf) for n in pages):
        raise SystemExit(f"PDF contains {len(pdf)} pages; requested page is out of range")
    print(f"PDF pages: {len(pdf)}; converting: {pages}", flush=True)
    for n in pages:
        name = f"sheet-p{n:02d}.dxf"
        summary = convert_page(pdf, n, args.outdir / name)
        print(summary, flush=True)
    pdf.close()


if __name__ == "__main__":
    main()
