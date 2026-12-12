"""Draw a printable bead chart directly from BDS cells, without a browser."""
import re
from PIL import Image, ImageColor, ImageDraw, ImageFont

TEXT = "#1C2B40"
ACCENT = "#116B68"


def find_font(*names):
    for name in names:
        try:
            return ImageFont.truetype(name, 20)
        except OSError:
            continue
    return None


def code_key(code):
    prefix, number = re.fullmatch(r"([A-Z]+)(\d+)", code).groups()
    return prefix, int(number)


def ink(color):
    channels = (v / 3294.6 if v < 11 else ((v / 255 + .055) / 1.055) ** 2.4
                for v in ImageColor.getrgb(color))
    lightness = sum(v * k for v, k in zip(channels, (.2126, .7152, .0722)))
    return "#111827" if lightness > .2 else "white"


def draw_sheet(data, colors, counts):
    w, h = data["width"], data["height"]
    # Keep the editor's grid origin and cell size. Limit memory on 256 x 256 charts.
    cell = min(54, 5650 // max(w, h))
    width = max(1200, w * cell + 200)
    left, top = (width - w * cell) // 2, 175
    right, bottom = left + w * cell, top + h * cell
    cols = min(12, (width - 160) // 240)
    rows = (len(counts) + cols - 1) // cols
    page = Image.new("RGB", (width, bottom + 165 + rows * 54), "white")
    draw = ImageDraw.Draw(page)

    chinese = find_font("msyh.ttc", "PingFang.ttc", "NotoSansCJK-Regular.ttc",
                        "NotoSansSC-Regular.otf", "wqy-zenhei.ttc")
    latin = find_font("arial.ttf", "Arial.ttf", "DejaVuSans.ttf", "LiberationSans-Regular.ttf")

    def font(size, *, label=False):
        face = chinese if label and chinese else latin
        return face.font_variant(size=size) if face else ImageFont.load_default(size=size)

    # English headings keep the chart readable on minimal hosts without CJK fonts.
    title = " ".join(data["name"].split())[:48]
    if not title or (not chinese and not title.isascii()):
        title = "拼豆图纸" if chinese else "Bead pattern"
    heading = font(44, label=True)
    if heading.getlength(title) > width - 510:
        while heading.getlength(title + "...") > width - 510:
            title = title[:-1]
        title += "..."
    draw.text((80, 54), title, font=heading, fill=TEXT, anchor="lm")
    draw.text((width - 80, 54), f'MARD {data["palette"]}', font=font(37), fill=ACCENT, anchor="rm")
    beads = sum(counts.values())
    summary = (f"{w} 列 × {h} 行     {len(counts)} 色     {beads:,} 颗     空格留空" if chinese else
               f"{w} x {h}     {len(counts)} colors     {beads:,} beads     Leave blank cells empty")
    draw.text((80, 110), summary, font=font(26, label=True), fill=TEXT, anchor="lm")

    # Render each distinct code once, including H2 on white. Null cells get no label.
    tiles = {}
    code_font = font(round(cell * .39))
    for code in counts:
        color = colors[code]
        tile = Image.new("RGB", (cell, cell), color)
        pen = ImageDraw.Draw(tile)
        pen.text((cell / 2, cell / 2), code, fill=ink(color), font=code_font, anchor="mm")
        tiles[code] = tile
    for i, code in enumerate(data["cells"]):
        if code is not None:
            page.paste(tiles[code], (left + i % w * cell, top + i // w * cell))

    axis = font(min(22, round(cell * .44)))
    for vertical, count in ((True, w), (False, h)):
        for k in range(count + 1):
            major = k % 5 == 0 or k == count
            offset = k * cell
            x, y = left + offset, top + offset
            line = (x, top, x, bottom) if vertical else (left, y, right, y)
            draw.line(line, fill="#718399" if major else "#A9B7C7", width=2 if major else 1)
            if k == count:
                continue
            points = ([(x + cell / 2, top - 21), (x + cell / 2, bottom + 24)] if vertical else
                      [(left - 45, y + cell / 2), (right + 45, y + cell / 2)])
            for point in points:
                draw.text(point, str(k + 1), fill=TEXT, font=axis, anchor="mm")

    draw.text((80, bottom + 83), "用豆清单" if chinese else "Bead list",
              fill=ACCENT, font=font(30, label=True), anchor="lm")
    column_width = (width - 160) // cols
    legend_font = font(24)
    amount_font = font(22, label=True)
    for i, code in enumerate(sorted(counts, key=code_key)):
        x = 80 + (i % cols) * column_width
        y = bottom + 136 + (i // cols) * 54
        draw.rounded_rectangle((x, y - 16, x + 32, y + 16), radius=5,
                               fill=colors[code], outline="#8393A8")
        draw.text((x + 46, y), code, font=legend_font, fill=TEXT, anchor="lm")
        quantity = f"{counts[code]:,}" + (" 颗" if chinese else "")
        draw.text((x + column_width - 38, y), quantity, font=amount_font, fill=TEXT, anchor="rm")
    return page
