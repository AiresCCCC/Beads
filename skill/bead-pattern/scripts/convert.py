"""Convert artwork to Bead Studio BDS v1, a chart and a grid-free PNG."""
from argparse import ArgumentParser, ArgumentTypeError
from collections import Counter
from math import ceil, hypot
from pathlib import Path
import json
import re
import shutil
import subprocess
from PIL import Image, ImageOps, ImageColor
from sheet import draw_sheet

ASSETS = Path(__file__).resolve().parents[1] / "assets"
PALETTE = json.loads((ASSETS / "mard.json").read_text("utf8"))
ROUND_EYES_V1 = json.loads((ASSETS / "round-eyes-v1.json").read_text("utf8"))


def lab(rgb):
    r, g, b = (x / 3294.6 if x < 11 else ((x / 255 + .055) / 1.055) ** 2.4 for x in rgb)
    l = (.412221*r + .536333*g + .051446*b)**(1/3)
    m = (.211903*r + .680700*g + .107397*b)**(1/3)
    s = (.088302*r + .281719*g + .629979*b)**(1/3)
    return (.210454*l + .793618*m - .004072*s,
            1.977998*l - 2.428592*m + .450594*s,
            .025904*l + .782772*m - .808676*s)


LAB = {c: lab(ImageColor.getrgb(rgb)) for c, rgb in PALETTE.items()}


def delta(x, y):
    return (x[0]-y[0])**2 + (x[1]-y[1])**2 + (x[2]-y[2])**2


def remove_border(img):
    """Flood only the border-connected background, before reducing to bead size."""
    w, h = img.size
    px = img.load()
    border = [(x, y) for x in range(w) for y in (0, h-1)]
    border += [(x, y) for y in range(1, h-1) for x in (0, w-1)]
    corners = [px[x, y] for x in (0, w-1) for y in (0, h-1) if px[x, y][3] >= 110]

    def matches(pixel, bg):
        r, g, b, a = pixel
        return a >= 110 and max(abs(r-bg[0]), abs(g-bg[1]), abs(b-bg[2])) <= 14

    if not corners:
        return False
    bg = max(corners, key=lambda c: sum(matches(px[p], c) for p in border))
    if sum(matches(px[p], bg) for p in border) < len(border)/2:
        return False
    stack = []

    def visit(x, y):
        if matches(px[x, y], bg):
            px[x, y] = (0, 0, 0, 0)
            stack.append((x, y))

    for x, y in border:
        visit(x, y)
    while stack:
        x, y = stack.pop()
        if x:
            visit(x-1, y)
        if x+1 < w:
            visit(x+1, y)
        if y:
            visit(x, y-1)
        if y+1 < h:
            visit(x, y+1)
    return True


def dominant_subject(img):
    """Discard tiny detached marks only when a single connected subject dominates."""
    w, h = img.size
    alpha = img.getchannel("A").tobytes()
    seen = bytearray(w*h)
    main = []
    total = second = 0
    for start, opacity in enumerate(alpha):
        if opacity < 110 or seen[start]:
            continue
        group = [start]
        seen[start] = 1
        for i in group:
            y, x = divmod(i, w)
            for v in range(max(0, y-1), min(h, y+2)):
                for j in range(v*w+max(0, x-1), v*w+min(w, x+2)):
                    if not seen[j] and alpha[j] >= 110:
                        seen[j] = 1
                        group.append(j)
        total += len(group)
        if len(group) > len(main):
            second = len(main)
            main = group
        else:
            second = max(second, len(group))
    if second > .015*len(main) or len(main) < .05*w*h or len(main) < .88*total:
        return img
    mask = bytearray(w*h)
    for i in main:
        mask[i] = 255
    channel = Image.frombytes("L", img.size, bytes(mask))
    img.putalpha(channel)
    return img.crop(channel.getbbox())


def sample_cell(px, x0, y0, x1, y1, chibi=False):
    colors = [px[x, y] for y in range(y0, y1) for x in range(x0, x1) if px[x, y][3] >= 110]
    size = len(colors)
    if size < (.09 if chibi else .16)*(x1-x0)*(y1-y0):
        return None

    def light(c):
        return 3*c[0]+6*c[1]+c[2]

    def saturation(c):
        return max(c[:3])-min(c[:3])

    # Prefer the darker quarter of high-contrast cells without losing small bright accents.
    colors.sort(key=light)
    high = light(colors[int(.84*size)])
    spread = high-light(colors[int(.16*size)])
    chosen = colors[int(.22*size) if spread > 180 else size//2]
    if spread > 400 and high > 1450:
        accent = max(colors, key=saturation)
        if saturation(accent) > 85 and saturation(chosen) < 80 and light(accent) > 650:
            chosen = accent
    if chibi and light(colors[size//2]) < 875 and light(colors[int(.91*size)]) > 2220:
        chosen = colors[int(.91*size)]
    return (*lab(chosen[:3]), spread/2550)


def enhance(values, i, w, h, chibi=False):
    value = values[i]
    if not value or not value[3]:
        return value
    light, a, b, spread = value
    y, x = divmod(i, w)
    neighbors = [values[v*w+u] for v in range(max(0, y-1), min(h, y+2))
                 for u in range(max(0, x-1), min(w, x+2))]
    levels = [c[0] for c in neighbors if c]
    contrast = light - sum(levels)/len(levels)
    chroma = (a*a+b*b)**.5
    # Keep dark hair and light clothing in broad, distinct bands at sprite scale.
    if chibi:
        if .41 < light < .59 and b < -.09 and a < .04:
            return light*.885, a*.73, b*.76
        if chroma > .106 and a > .085 and .375 < light < .60:
            return max(.46, light), a*1.4, b*.96
        if light < .43 and chroma < .08:
            if light < .208:
                return light*.3, a*.3, b*.3
            if light > .342 and contrast > .01:
                return .395, a*.08, b*.15
            return light*.42+.163, a*.87, b*1.1
        if None not in neighbors and .715 < light < .939 and b < -.019 and chroma < .11:
            if light > .862:
                return .92, a*.2, b*.45
            return light+.008, a*.5+.012, b*.8
        if .65 < light < .93 and a > .015 and b > -.015 and chroma < .08:
            return light-.012, a*1.5, b+.023
        if None not in neighbors and .55 < light < .715 and b < -.05:
            return light+.01, a*.8+.01, b*.94
        if None in neighbors and light > .75 and spread < .09 and b < -.01:
            return light-.08, a+.018, b*1.45
    # Carry small accents into adjacent highlights of a similar hue.
    if .62 < light < .93 and chroma > .018 and contrast > 0:
        accent = max((c for c in neighbors if c and c[0] < light and c[3] > .18
                      and c[1]**2+c[2]**2 > .085**2), key=lambda c:c[3], default=None)
        if accent and a*accent[1]+b*accent[2] > 0:
            return min(.71, light), accent[1]*.5, accent[2]
    if light < .38 and chroma < .09:
        if light < .23:
            return light*.25, a*.25, b*.25
        return light*.5+.142, a*.87, b*.87
    if None in neighbors and light > .6 and spread > .04:
        boost = min(4, .1/max(.001, chroma))
        return light*.52, a*boost, b*boost
    if light > .93 and chroma < .025 and a < .007:
        return 1, 0, 0
    if light > .93 and b > -.01:
        return light, a*1.1, b+.017
    if light > .67 and a > .025 and b > -.013 and chroma < .08:
        return light-.035, a, b+.03
    if chroma > .115 and light < .55 and spread < .2 and a > .07:
        return light, a*1.65, b*.92
    if spread > .23 and chroma > .08 and .38 < light < .60 and contrast > -.1:
        return light+.085, a*.55, b*1.3
    if .40 < light < .61 and chroma > .075:
        return light*.88, a*.84, b*.84
    if light > .66 and spread > .105 and contrast < 0:
        return light-.095, a*1.15, b*1.15
    return min(1, light+max(-.1, min(.04, .75*contrast))), a*1.05, b*1.05


def find_eyes(values, w, h, requested=False):
    """Look for two small colored irises with dark lids and a light face between them."""
    candidates = []
    for y in range(2, h-4):
        for x in range(2, w-2):
            i = y*w+x
            c = values[i]
            if not c or not .27 <= c[0] <= .68 or hypot(c[1], c[2]) < .075 or c[3] < .12:
                continue
            dark = light = near = 0
            for dx in (-1, 0, 1):
                top, side, bottom = values[i-w+dx], values[i+dx], values[i+2*w+dx]
                if top and top[0] < .41:
                    dark += 1
                if bottom and bottom[0] > .82:
                    light += 1
                if side and side[1]*c[1]+side[2]*c[2] > .004:
                    near += 1
            if min(dark, light, near) >= 2:
                candidates.append((x, y, c, dark+light+near))
    if len(candidates) > 100:
        return None
    best = None
    near_matches = []
    for x, y, a, score_a in candidates:
        for u, v, b, score_b in candidates:
            dx = u-x
            if not 6 <= dx <= 10 or abs(v-y) > dx*.55 or hypot(a[1]-b[1], a[2]-b[2]) > .055:
                continue
            mid = ((y+v+1)//2)*w+(x+u+1)//2
            skin = values[mid]
            if not skin or skin[0] < .9 or hypot(skin[1], skin[2]) > .055:
                continue
            cheek = sum(1 for i in (mid-w, mid+w, mid+2*w, mid-1, mid+1)
                        if values[i] and delta(values[i], skin) < .008)
            score = score_a+score_b+cheek+hypot(a[1]+b[1], a[2]+b[2])*10
            pair = score, (x, y), (u, v), mid, (a[1]+b[1])/2, (a[2]+b[2])/2
            if cheek >= 4 and score >= 22 and (not best or score > best[0]):
                best = pair
            if (requested and 20 <= score < 22 and cheek == 5 and min(a[3], b[3]) >= .32
                    and hypot(a[1]-b[1], a[2]-b[2]) <= .015):
                near_matches.append(pair)
    return best or (near_matches[0] if len(near_matches) == 1 else None)


def eye_lights(cells, values, w, h, pair, chibi, args):
    choices = list(dict.fromkeys(c for c in cells if c))
    if len(choices) < 6:
        return
    if not pair or not values[pair[3]]:
        return
    score, (x, y), (u, v), mid, a, b = pair

    def nearest(target, available=choices):
        return min(available, key=lambda c:delta(target, LAB[c]))

    white, dark = nearest((1, 0, 0)), nearest((.05, 0, 0))
    skin, blush = nearest(values[mid]), nearest((.8, .08, .025))
    available = list(PALETTE)[:args.palette] if len(choices) < args.colors else choices
    iris = nearest((.34, a*.55, b*1.6), available) if chibi else nearest((.34, a, b*1.6))
    eye_colors = set(choices) | {iris}

    def detail_color(target):
        extra = chibi and score < 22 and len(eye_colors) < args.colors
        code = nearest(target, available if extra else choices)
        eye_colors.add(code)
        return code

    tint = detail_color((.68, a*.55, b*1.1))
    glow = nearest((.89, a*.2, b*.45))
    if LAB[white][0] < .96 or LAB[dark][0] > .32 or LAB[tint][0]-LAB[iris][0] < .17:
        return
    cx, cy = (x+u)/2, (y+v)/2
    shade = nearest((.42, .045, .01) if chibi else (.5, .06, .01))
    slope, radius = (v-y)/(u-x), (u-x)/2+(2.55 if chibi else 2)
    for row in range(int(cy), min(h, ceil(cy+radius+.4))):
        for col in range(x-2, u+3):
            i = row*w+col
            if not cells[i] or row < cy+(col-cx)*slope-.7:
                continue
            r = hypot(col-cx, row-cy)
            if r < radius+.1 or (r < radius+.4 and values[i][0] > .39):
                cells[i] = skin
            elif r < radius+1.25 and row > cy+radius*.65 and values[i][0] > .41:
                cells[i] = shade

    if chibi:
        tilted = abs(y-v) > 1
        direction = -1 if tilted and y > v else 1
        colors = dict(k=dark, i=iris, t=tint, g=glow, w=white, s=skin, b=blush, m=shade,
                      l=detail_color((.806, a*.25, b*.55)), h=nearest((.30, 0, 0)),
                      o=nearest((.28, a*.55, b*.65)))
        for col, row in ((x, y), (u, v)):
            shape = ("wide" if row < cy else "narrow") if tilted else "front"
            top = row-(2 if tilted else 1)
            for dy, line in enumerate(ROUND_EYES_V1["eyes"][shape]):
                for dx, key in enumerate(line):
                    px = col+(dx-2)*direction
                    py = top+dy
                    if key in colors and 0 <= px < w and 0 <= py < h and cells[py*w+px]:
                        cells[py*w+px] = colors[key]
        return

    for col, row, inward in ((x, y, 1), (u, v, -1)):
        def put(dx, dy, color):
            pos = (row+dy)*w+col+dx
            if cells[pos]:
                cells[pos] = color

        for dx in (-1, 0, 1):
            for dy, color in enumerate((dark, iris, iris, tint, skin), -1):
                put(dx, dy, color)
        put(0, 0, white)
        put(0, 2, glow)
        put(-inward, 1, tint)
        put(-2*inward, -1, dark)
        put(2*inward, 2, skin)
        if row < cy-.5:
            put(2*inward, -1, dark)
            put(2*inward, 0, dark)
            put(2*inward, 1, iris)
            put(-2*inward, 2, blush)
            put(0, 3, tint)
            put(inward, 3, tint)
            put(0, 4, skin)
            put(2*inward, 3, skin)
            put(2*inward, 4, skin)
        else:
            put(-2*inward, 0, dark)
            put(-2*inward, 1, blush)
            put(-2*inward, 2, skin)
            put(-inward, 3, shade)
            put(0, 3, shade)


def chibi_layout(w, h, limit, pair, anchored=False):
    """Scale the head around the eye line and taper the change near the shoulders."""
    score, (x, y), (u, v), _, a, b = pair
    span = u-x
    cx, cy = (x+u)/2, (y+v)/2
    if not anchored and (min(w, h) < 5*span or not (2*span <= cx <= w-2*span and 2*span <= cy <= h-2*span)):
        return None
    width = w if anchored else min(limit, int(w*1.06+.5))
    scale, shift = width/w, 0 if anchored else (v-y)*.47
    lift = 0 if anchored else .1*span
    tx, ty = (cx+.5)*scale-.5+shift, cy+lift

    def move(col, row):
        if anchored:
            return col, row
        return int(tx+(col-cx)+.5), int(ty+(row-cy)*1.3+.5)

    def source(col, row):
        r = hypot((col-tx)/(span*3.8), (row-ty+span*.55)/(span*3.6))
        weight = max(0, min(1, (1-r)*2))
        return ((col+.5)/scale-.5-weight*((col-tx)*.09+shift/scale),
                row-weight*((row-ty)*.085+lift))

    mid = int(ty+.5)*width+int(tx+.5)
    return width, source, (score, move(x, y), move(u, v), mid, a, b)


def silhouette_layout(values, w):
    """Gently enlarge the upper silhouette, fading out before the lower third."""
    occupied = [i for i, value in enumerate(values) if value]
    if not occupied:
        return None
    top = occupied[0]//w
    height = occupied[-1]//w-top
    if height < 2:
        return None
    upper = [i % w for i in occupied if i//w <= top+int(height*.4)]
    cx = sum(upper)/len(upper)
    cy, radius = top+height*.25, height*.4

    def source(x, y):
        dx, dy = x-cx, y-cy
        rx = min(radius, max(1, cx if dx < 0 else w-1-cx))
        ry = cy-top if dy < 0 else radius
        weight = .08*max(0, 1-(dx/rx)**2-(dy/ry)**2)
        return x-dx*weight, y-dy*weight

    return w, source, None


def sample_grid(img, w, h, layout=None, original=None):
    px = img.load()
    values = []
    for y in range(h):
        for x in range(layout[0] if layout else w):
            u, v = layout[1](x, y) if layout else (x, y)
            if original is not None and u == x and v == y:
                values.append(original[y*w+x])
                continue
            x0 = min(img.width-1, max(0, int(u*img.width/w+.5)))
            x1 = min(img.width, int((u+1)*img.width/w+.5))
            y0 = min(img.height-1, max(0, int(v*img.height/h+.5)))
            y1 = min(img.height, int((v+1)*img.height/h+.5))
            values.append(sample_cell(px, x0, y0, max(x0+1, x1), max(y0+1, y1), bool(layout)))
    return values


def preset_raster(img, dims):
    """Match the web raster's floor((index + .5) * source / target) tie break."""
    raster = img.resize(dims, Image.Resampling.NEAREST)
    # Pillow can round a half-way sample down after accumulating a fractional
    # step. Correct just those rows and columns, keeping ordinary resize fast.
    src, dst = img.load(), raster.load()
    w, h = dims
    for x in range(w):
        if img.width % w and (2*x+1)*img.width % (2*w) == 0:
            for y in range(h):
                dst[x, y] = src[int((x+.5)*img.width/w), int((y+.5)*img.height/h)]
    for y in range(h):
        if img.height % h and (2*y+1)*img.height % (2*h) == 0:
            for x in range(w):
                dst[x, y] = src[int((x+.5)*img.width/w), int((y+.5)*img.height/h)]
    return raster


def sample_artwork(img, args):
    size, remove = args.size, args.remove_bg
    max_w, max_h = size
    scale = min(max_w/img.width, max_h/img.height)
    detail = remove and scale <= 1/3
    work_scale = min(1, 8*scale, 1024/max(img.size)) if detail else scale
    dims = tuple(max(1, int(n*work_scale+.5)) for n in img.size)
    if detail and (args.preset or args.chibi):
        img = preset_raster(img, dims)
    else:
        img = img.resize(dims, Image.Resampling.NEAREST if detail else Image.Resampling.BOX)
    if remove and remove_border(img) and detail:
        img = dominant_subject(img)
    if not detail and not args.chibi:
        rgba = img.get_flattened_data() if hasattr(img, "get_flattened_data") else img.getdata()
        return img.width, img.height, [lab(c[:3]) if c[3] >= 110 else None for c in rgba], detail, None, False

    scale = min(max_w/img.width, max_h/img.height)
    w, h = (max(1, int(n*scale+.5)) for n in img.size)
    values = sample_grid(img, w, h)
    pair = find_eyes(values, w, h, requested=bool(args.preset)) if detail and args.colors >= 6 else None
    layout = chibi_layout(w, h, max_w, pair) if pair and not args.no_chibi else None
    if not layout and args.chibi:
        layout = chibi_layout(w, h, max_w, pair, anchored=True) if pair else silhouette_layout(values, w)
    if layout:
        values = sample_grid(img, w, h, layout, original=None if pair else values)
        w, _, pair = layout
    return w, h, values, detail, pair, bool(layout)


def canvas_limit(value):
    parts = re.fullmatch(r"\s*(\d{1,3})(?:\s*[xX×]\s*(\d{1,3}))?\s*", value)
    if parts:
        w = int(parts[1])
        h = int(parts[2] or w)
        if 1 <= w <= 256 and 1 <= h <= 256:
            return w, h
    raise ArgumentTypeError("Use a long edge or WIDTHxHEIGHT, each 1-256")


def pet_project(img, args):
    """Use the same bounded RGBA portrait engine as the web and offline editions."""
    node = shutil.which("node")
    if not node:
        raise ValueError("pet-v1 requires Node.js 22+ on PATH")
    if max(img.size) > 1536:
        img.thumbnail((1536, 1536), Image.Resampling.LANCZOS)
    params = (*img.size, *args.size, args.colors, args.palette, int(not args.no_eye_lights),
              int(args.head_only), args.correction or "light", int(args.chibi))
    run = subprocess.run([node, Path(__file__).with_name("pet-cli.mjs"), *map(str, params)],
                         input=img.tobytes(), capture_output=True)
    if run.returncode:
        raise ValueError(run.stderr.decode("utf8", "replace")[:500])
    result = json.loads(run.stdout)
    if "error" in result:
        raise ValueError(result["error"])
    if args.head_only and not result["cropped"]:
        print("Could not locate the pet head reliably. Original framing retained.")
    if args.chibi and not result["roundEyes"]:
        print("No reliable eye pair or too few eye cells. Original eye shape retained.")
    project = result["project"]
    project["name"] = (args.name or args.input.stem).strip()[:48] or "萌宠"
    return project


def convert(args):
    with Image.open(args.input) as raw:
        img = ImageOps.exif_transpose(raw).convert("RGBA")
    if args.trim:
        box = img.getchannel("A").point(lambda a: 255 if a >= 110 else 0).getbbox()
        if not box:
            raise ValueError("No opaque artwork found")
        img = img.crop(box)
    if args.preset == "pet-v1":
        return pet_project(img, args)
    w, h, samples, detail, pair, chibi = sample_artwork(img, args)
    values = [enhance(samples, i, w, h, chibi) for i in range(w*h)] if detail else samples

    def mapped(choices):
        lookup = {v:min(choices, key=lambda c:delta(v, LAB[c])) for v in set(values) if v}
        return [lookup.get(v) for v in values]

    cells = mapped(list(PALETTE)[:args.palette])
    counts = Counter(c for c in cells if c)
    if len(counts) > args.colors:
        residual = dict.fromkeys(counts, 1.)
        weights = counts.copy()
        space = LAB.copy()
        if detail and args.colors > 1:
            # Preserve small accents and separate near-whites in the coverage pass.
            for code, count in counts.items():
                light, a, b = LAB[code]
                weights[code] = count**.95*(1+5*(a*a+b*b)**.5)
                space[code] = (light+max(0, light-.88)*2, a*1.25, b*1.25)
        keep = []
        while len(keep) < args.colors:
            c = max(residual, key=lambda k:weights[k]*residual[k])
            if detail and len(keep) >= 8 and weights[c]*residual[c] < .000045*w*h:
                break
            keep.append(c)
            del residual[c]
            for k in residual:
                residual[k] = min(residual[k], delta(space[c], space[k]))
        cells = mapped(keep)
    if pair and not args.no_eye_lights:
        eye_lights(cells, samples, w, h, pair, chibi, args)
    if not any(cells):
        raise ValueError("No beads. Check transparency or retry without --remove-bg.")
    return dict(format="BDS", version=1, name=((args.name or "").strip() or args.input.stem)[:48],
                width=w, height=h, palette=args.palette, cells=cells)


def validate(data, args):
    if not isinstance(data, dict) or not {"width", "height", "palette", "cells"} <= data.keys():
        raise ValueError("Missing BDS fields")
    w, h, n, cells = (data[k] for k in ("width","height","palette","cells"))
    if (data.get("format") != "BDS" or type(data.get("version")) is not int or data["version"] != 1
            or type(n) is not int or n not in (221,291)
            or not all(type(x) is int and 1 <= x <= 256 for x in (w,h))
            or not isinstance(cells, list) or len(cells) != w*h or not isinstance(data.get("name"), str)):
        raise ValueError("Invalid BDS v1 project")
    allowed = set(list(PALETTE)[:n])
    if any(c is not None and (not isinstance(c, str) or c not in allowed) for c in cells):
        raise ValueError("Unknown color for MARD " + str(n))
    if args.palette is not None and n != args.palette:
        raise ValueError("Project uses a different palette")
    if args.size and (w > args.size[0] or h > args.size[1]):
        raise ValueError("Project exceeds canvas bounds")
    counts = Counter(c for c in cells if c)
    if args.colors is not None and not len(counts) <= args.colors <= n:
        raise ValueError("Project exceeds color limit or limit exceeds palette")
    return counts


def render(data, dest, counts):
    w, h, cells = data["width"], data["height"], data["cells"]
    colors = dict(PALETTE)
    inks = data.get("inks")
    if isinstance(inks, dict):
        colors.update({c:v for c,v in inks.items() if c in counts and isinstance(v, str)
                       and re.fullmatch("#[0-9a-fA-F]{6}", v)})
    rgba = {c:ImageColor.getcolor(colors[c], "RGBA") for c in counts}
    image = Image.new("RGBA", (w,h))
    image.putdata([rgba.get(c, (0,0,0,0)) for c in cells])
    scale = max(1, 960 // max(w,h))
    image.resize((w*scale,h*scale), Image.Resampling.NEAREST).save(dest.with_suffix(".preview.png"))
    draw_sheet(data, colors, counts).save(dest.with_suffix(".sheet.png"))


def main():
    cli = ArgumentParser(description=__doc__)
    cli.add_argument("input",type=Path)
    cli.add_argument("output",type=Path,nargs="?")
    cli.add_argument("--preset", choices=[ROUND_EYES_V1["id"], "pet-v1"], help="Illustration or pet portrait")
    cli.add_argument("--head-only", action="store_true", help="Crop to a detected pet head (pet-v1 only)")
    cli.add_argument("--correction", choices=("off", "light", "medium", "strong"),
                     help="Pet shadow and color cast correction (default: light)")
    cli.add_argument("--size",type=canvas_limit,help="Maximum long edge or WIDTHxHEIGHT in beads")
    cli.add_argument("--colors",type=int,help="Maximum number of bead colors")
    cli.add_argument("--palette",type=int,choices=[221,291])
    cli.add_argument("--name")
    cli.add_argument("--trim",action="store_true",help="Crop transparent margins before resizing")
    cli.add_argument("--remove-bg",action="store_true",help="Clear a solid connected border background")
    cli.add_argument("--no-eye-lights",action="store_true",help="Skip illustrated eye and cheek enhancement")
    proportions = cli.add_mutually_exclusive_group()
    proportions.add_argument("--chibi",action="store_true",help="Apply chibi proportions or round pet eyes and simplify fur")
    proportions.add_argument("--no-chibi",action="store_true",help="Keep original proportions and shading")
    cli.add_argument("--check",action="store_true",help="Validate an existing BDS and redraw both PNGs")
    args = cli.parse_args()
    if args.head_only and args.preset != "pet-v1":
        cli.error("--head-only requires --preset pet-v1")
    if args.correction and args.preset != "pet-v1":
        cli.error("--correction requires --preset pet-v1")
    dest = args.input if args.check else args.output
    if not dest or dest.suffix.lower() != ".bds":
        cli.error("Specify a .bds project path")
    if args.colors is not None and not 1 <= args.colors <= (args.palette or 291):
        cli.error("Color limit must be within the selected palette")
    if args.check:
        if args.output or args.preset or args.trim or args.remove_bg or args.no_eye_lights or args.chibi or args.no_chibi or args.name is not None:
            cli.error("--check takes a single .bds file and optional limits")
    else:
        if args.preset == ROUND_EYES_V1["id"]:
            profile = ROUND_EYES_V1
            args.size = args.size or (profile["size"],)*2
            args.colors = args.colors or profile["colors"]
            args.palette = args.palette or profile["palette"]
            args.remove_bg = args.remove_bg or profile["removeBackground"]
            args.no_chibi = args.no_chibi or not profile["chibi"]
            args.chibi = not args.no_chibi
            args.no_eye_lights = args.no_eye_lights or not profile["eyeLights"]
        else:
            args.size = args.size or (64, 64)
            args.colors = args.colors or 24
            args.palette = args.palette or 221
        if args.colors > args.palette:
            cli.error("Color limit exceeds the selected palette")
        if any(args.input.resolve() == dest.with_suffix(s).resolve()
               for s in (".bds", ".preview.png", ".sheet.png")):
            cli.error("Choose an output name distinct from the input")
    try:
        result = json.loads(dest.read_text("utf8")) if args.check else convert(args)
        counts = validate(result, args)
        dest.parent.mkdir(parents=True, exist_ok=True)
        render(result, dest, counts)
        if not args.check:
            dest.write_text(json.dumps(result, ensure_ascii=False, separators=(",",":")), encoding="utf8")
    except (ValueError, OSError) as error:
        cli.error(str(error))
    print(result["width"], "x", result["height"], "MARD", result["palette"],
          len(counts), "colors", sum(counts.values()), "beads")
    print(dict(counts.most_common()))


if __name__ == "__main__":
    main()
