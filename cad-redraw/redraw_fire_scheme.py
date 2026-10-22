#!/usr/bin/env python3
"""Semantic redraft of the fire-notification structural diagram on source sheet 12.

This intentionally replaces traced glyph contours with editable CAD equipment,
connections, annotations and cable notes.  It is a not-to-scale schematic.
"""
from pathlib import Path

import ezdxf
from ezdxf.enums import TextEntityAlignment

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "output" / "sheet-p12.dxf"
MM = 1.0


def line(msp, pts, layer, color=None, width=25, linetype="CONTINUOUS"):
    attrs = {"layer": layer, "lineweight": width, "linetype": linetype}
    if color is not None:
        attrs["color"] = color
    return msp.add_lwpolyline(pts, dxfattribs=attrs)


def text(msp, value, xy, height=3.0, layer="TEXT", color=7, align="LEFT", rotation=0):
    ent = msp.add_text(
        value,
        dxfattribs={
            "insert": xy,
            "height": height,
            "rotation": rotation,
            "layer": layer,
            "color": color,
            "style": "PDF_ARIAL",
        },
    )
    if align == "CENTER":
        ent.set_placement(xy, align=TextEntityAlignment.CENTER)
    elif align == "RIGHT":
        ent.set_placement(xy, align=TextEntityAlignment.RIGHT)
    return ent


def centered_note(msp, value, center, width, height=2.8, layer="TEXT", color=7):
    mtext = msp.add_mtext(
        value,
        dxfattribs={
            "insert": center,
            "char_height": height,
            "width": width,
            "attachment_point": 5,
            "layer": layer,
            "color": color,
            "style": "PDF_ARIAL",
        },
    )
    return mtext


def rect(msp, x0, y0, x1, y1, layer="EQUIPMENT", color=7, width=30):
    return line(msp, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], layer, color, width, "CONTINUOUS").close(True)


def filled_arrow(msp, tip, direction, layer, color):
    x, y = tip
    if direction == "left":
        pts = [(x, y), (x + 5.0, y + 2.4), (x + 5.0, y - 2.4)]
    elif direction == "right":
        pts = [(x, y), (x - 5.0, y + 2.4), (x - 5.0, y - 2.4)]
    elif direction == "up":
        pts = [(x, y), (x - 2.4, y - 5.0), (x + 2.4, y - 5.0)]
    else:
        pts = [(x, y), (x - 2.4, y + 5.0), (x + 2.4, y + 5.0)]
    msp.add_solid(pts, dxfattribs={"layer": layer, "color": color})


def device_box(msp, x0, y0, x1, y1, label, subtitle=None):
    rect(msp, x0, y0, x1, y1)
    label_y = y1 - 9 if subtitle else (y0 + y1) / 2
    centered_note(msp, label, ((x0 + x1) / 2, label_y), x1 - x0 - 8, 3.5)
    if subtitle:
        centered_note(msp, subtitle, ((x0 + x1) / 2, y0 + 8), x1 - x0 - 8, 2.8)
    # Connection ports are explicit objects, not copied pixel silhouettes.
    for px, py in [((x0 + x1) / 2, y0), ((x0 + x1) / 2, y1)]:
        msp.add_circle((px, py), 1.2, dxfattribs={"layer": "PORTS", "color": 7})
    return (x0, y0, x1, y1)


def add_ground(msp, x, y):
    line(msp, [(x, y + 8), (x, y)], "GROUND", 7, 20)
    for width, yy in [(8, y), (5.5, y - 2), (3, y - 4)]:
        line(msp, [(x - width / 2, yy), (x + width / 2, yy)], "GROUND", 7, 20)


def add_antenna(msp, x, y0, y1):
    line(msp, [(x, y0), (x, y1)], "RF_COAX", 6, 25)
    line(msp, [(x, y1 - 3), (x - 5, y1 + 4)], "ANTENNA", 6, 30)
    line(msp, [(x, y1 - 3), (x, y1 + 7)], "ANTENNA", 6, 30)
    line(msp, [(x, y1 - 3), (x + 5, y1 + 4)], "ANTENNA", 6, 30)


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc = ezdxf.new("R2018", setup=True)
    doc.header["$INSUNITS"] = 4
    doc.header["$MEASUREMENT"] = 1
    doc.header["$LIMMIN"] = (0, 0)
    doc.header["$LIMMAX"] = (420, 297)
    layers = {
        "FRAME": 7,
        "EQUIPMENT": 7,
        "PORTS": 7,
        "SIGNAL_FIRE": 3,
        "SIGNAL_FAULT": 5,
        "POWER_220V": 1,
        "RF_COAX": 6,
        "ANTENNA": 6,
        "GROUND": 7,
        "TEXT": 7,
        "CHECK_NOTE": 1,
        "TITLEBLOCK": 7,
    }
    for name, color in layers.items():
        if name not in doc.layers:
            doc.layers.new(name, dxfattribs={"color": color})
    doc.styles.new("PDF_ARIAL", dxfattribs={"font": "Arial.ttf"})
    msp = doc.modelspace()

    # A3 landscape border and sheet identification.
    rect(msp, 8, 8, 412, 289, "FRAME", 7, 45)
    text(msp, "СТРУКТУРНАЯ СХЕМА СИСТЕМЫ ПЕРЕДАЧИ ИЗВЕЩЕНИЙ О ПОЖАРЕ", (210, 276), 5.0, "TEXT", 7, "CENTER")
    text(msp, "РСПИ «СТРЕЛЕЦ-МОНИТОРИНГ» / ППКОп «ТАНДЕМ 2М»", (210, 268), 3.3, "TEXT", 7, "CENTER")
    # Dashed boundary shown in the source sheet.
    rect(msp, 24, 59, 396, 258, "FRAME", 8, 20)
    msp.query("LWPOLYLINE[layer=='FRAME']")[-1].dxf.linetype = "DASHED"

    # Main equipment, redrawn as readable, named CAD blocks.
    device_box(msp, 58, 178, 158, 218, "СТАНЦИЯ\n«СТРЕЛЕЦ-МОНИТОРИНГ»")
    device_box(msp, 58, 103, 158, 143, "ППКОп\n«ТАНДЕМ 2М»")
    device_box(msp, 274, 174, 377, 218, "БЛОК РЕЛЕ\nСУЩЕСТВУЮЩЕЙ АПС")

    # External antenna / commercial radio channel.
    add_antenna(msp, 104, 218, 239)
    centered_note(msp, "КОММЕРЧЕСКАЯ ЛИНИЯ\n470 МГц", (104, 251), 54, 3.0)
    text(msp, "РК-75, комплект", (111, 226), 2.8, "TEXT", 7)

    # A small legend makes the intentionally differentiated CAD line styles
    # understandable, including on a monochrome print.
    text(msp, "УСЛОВНЫЕ ОБОЗНАЧЕНИЯ", (264, 252), 2.45)
    line(msp, [(264, 247), (280, 247)], "SIGNAL_FIRE", 3, 25)
    text(msp, "Пожар — сплошная", (284, 246), 2.35)
    line(msp, [(264, 242), (280, 242)], "SIGNAL_FAULT", 5, 25, "DASHED")
    text(msp, "Неисправность — штриховая", (284, 241), 2.35)
    line(msp, [(264, 237), (280, 237)], "POWER_220V", 1, 38)
    text(msp, "Питание 220 В — толстая", (284, 236), 2.35)
    line(msp, [(264, 232), (280, 232)], "RF_COAX", 6, 25)
    text(msp, "Радиокабель к антенне", (284, 231), 2.35)

    # The two relay indications are independently drawn to both receiving units.
    # Endpoint arrows point into each receiving unit, as in the source diagram.
    line(msp, [(274, 202), (162, 202)], "SIGNAL_FIRE", 3, 25)
    filled_arrow(msp, (158, 202), "left", "SIGNAL_FIRE", 3)
    centered_note(msp, 'СИГНАЛ «ПОЖАР»', (219, 207), 65, 2.9, "TEXT", 7)
    centered_note(msp, "КПСнг(А)-FRLS 1×2×0,5", (219, 197), 84, 2.7, "TEXT", 7)

    line(msp, [(274, 185), (162, 185)], "SIGNAL_FAULT", 5, 25, "DASHED")
    filled_arrow(msp, (158, 185), "left", "SIGNAL_FAULT", 5)
    centered_note(msp, 'СИГНАЛ «НЕИСПРАВНОСТЬ»', (218, 190), 92, 2.8, "TEXT", 7)
    centered_note(msp, "КПСнг(А)-FRLS 1×2×0,5", (218, 180), 84, 2.7, "TEXT", 7)

    # Separate signal pairs from the existing APS relay block to the Tandem unit.
    line(msp, [(292, 174), (292, 158), (194, 158), (194, 129), (162, 129)], "SIGNAL_FIRE", 3, 25)
    filled_arrow(msp, (158, 129), "left", "SIGNAL_FIRE", 3)
    centered_note(msp, 'СИГНАЛ «ПОЖАР»', (227, 162), 67, 2.8, "TEXT", 7)
    centered_note(msp, "КПСнг(А)-FRLS 1×2×0,5", (230, 154), 82, 2.6, "TEXT", 7)

    # Route below the 6 A breaker; do not let this fault signal cross its box.
    line(msp, [(357, 174), (390, 174), (390, 64), (176, 64), (176, 116), (162, 116)], "SIGNAL_FAULT", 5, 25, "DASHED")
    filled_arrow(msp, (158, 116), "left", "SIGNAL_FAULT", 5)
    centered_note(msp, 'СИГНАЛ «НЕИСПРАВНОСТЬ»', (276, 81), 94, 2.7, "TEXT", 7)
    centered_note(msp, "КПСнг(А)-FRLS 1×2×0,5", (274, 75), 82, 2.6, "TEXT", 7)

    # Existing 6 A breaker and the 220 V distribution branch to both devices.
    rect(msp, 278, 69, 359, 103, "EQUIPMENT", 7, 30)
    line(msp, [(290, 85), (316, 85)], "EQUIPMENT", 7, 25)
    line(msp, [(316, 85), (331, 94)], "EQUIPMENT", 7, 25)
    line(msp, [(331, 94), (346, 94)], "EQUIPMENT", 7, 25)
    centered_note(msp, "СУЩЕСТВУЮЩИЙ\nАВТОМАТИЧЕСКИЙ\nВЫКЛЮЧАТЕЛЬ, 6 А", (319, 116), 96, 2.8)
    line(msp, [(278, 85), (40, 85), (40, 198), (58, 198)], "POWER_220V", 1, 38)
    line(msp, [(40, 119), (58, 119)], "POWER_220V", 1, 38)
    filled_arrow(msp, (58, 198), "right", "POWER_220V", 1)
    filled_arrow(msp, (58, 119), "right", "POWER_220V", 1)
    centered_note(msp, "220 В; ВВГнг(А)-FRLS 3×1,5", (150, 76), 110, 3.0, "TEXT", 1)

    # Ground symbols under both units, retained from the source diagram.
    add_ground(msp, 108, 169)
    add_ground(msp, 108, 94)

    # Record only lengths explicitly printed on the source route plan. These are
    # route lengths, not inferred wire lengths for the structural-diagram links.
    rect(msp, 45, 58, 264, 12, "TITLEBLOCK", 7, 20)
    text(msp, "СВЕРКА С ИСХОДНЫМИ ЛИСТАМИ — ЗНАЧЕНИЯ НЕ ПЕРЕНОСИТЬ НА СХЕМУ КАК ИЗМЕРЕННЫЕ", (49, 53), 2.35)
    text(msp, "План трасс, PDF стр. 14: B1/B2 по 6 м (итого 12 м); C1/C2/C3 по 27 м (итого 81 м).", (49, 47), 2.35)
    text(msp, "По легенде плана: B — 220 В; C — антенный кабель 50 Ом. Это длины трасс.", (49, 42), 2.35)
    text(msp, "Спецификация, PDF стр. 13: КПСнг(А)-FRLS 1×2×1,0 — всего 20 м; на схеме 1×2×0,5.", (49, 37), 2.3)
    text(msp, "Спецификация, PDF стр. 13: РК-50-4,8-320нг(С)-HF — всего 180 м; на схеме РК-75.", (49, 32), 2.3)
    text(msp, "Тип/сечение кабелей расходятся: требуется подтверждение проектировщика; не исправлял догадкой.", (49, 26), 2.25, "CHECK_NOTE", 1)
    text(msp, "Длины отдельных сигнальных линий не заданы. Схема не в масштабе — измерять по чертежу нельзя.", (49, 20), 2.25, "CHECK_NOTE", 1)

    # Compact title block.
    rect(msp, 270, 8, 412, 43, "TITLEBLOCK", 7, 25)
    line(msp, [(270, 22), (412, 22)], "TITLEBLOCK", 7, 18)
    line(msp, [(270, 33), (412, 33)], "TITLEBLOCK", 7, 18)
    line(msp, [(350, 8), (350, 43)], "TITLEBLOCK", 7, 18)
    text(msp, "Объект: Москва, Докучаев пер., д. 10", (275, 36.5), 2.4)
    text(msp, "Схема передачи извещений о пожаре РСПИ и МСПИ", (275, 26), 2.5)
    text(msp, "Формат А3; не в масштабе", (275, 13), 2.4)
    text(msp, "ЛИСТ 12", (380, 13), 3.3, "TEXT", 7, "CENTER")

    doc.saveas(OUT)
    audit = doc.audit()
    if audit.errors:
        raise SystemExit(f"DXF audit errors: {len(audit.errors)}")
    print(f"Wrote semantic redraw {OUT}: {len(msp)} CAD entities; audit clean")


if __name__ == "__main__":
    main()
