"""Verify the approved illustration against the web engine and packaged CLI."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "微信图片_20261212201526_47_2.png"
REFERENCE = ROOT / "紫羽少女/紫羽少女-圆眼版.bds"
SOURCE_SHA = "a5b6b3e49521b62dc9b2a26b9966bee5081dd367a52bcb2b82360e551b21dabe"
CELLS_SHA = "e34d47b5963e8ffd6e9972c06dc5f83abb133c5c50eac1121475c327b622d3df"
TEA = ROOT / "ScreenShot_2026-12-12_210838_303.png"
TEA_SHA = "3801c2566a8c8c508869ab46b36032f65b8d4f430aa74a72aabdde9cb31567c3"


def convert_web(source, *options):
    with Image.open(source) as image:
        web = subprocess.run(["node", "scripts/round-eyes-v1.mjs", str(image.width), str(image.height), *map(str, options)],
                             cwd=ROOT, input=image.convert("RGBA").tobytes(), stdout=subprocess.PIPE, check=True)
    return json.loads(web.stdout)


def convert_both(source, tmp, settings=()):
    web = convert_web(source, *settings)
    options = []
    if settings:
        size, colors = settings
        options = ["--size", str(size), "--colors", str(colors)]
    dest = Path(tmp) / "v1.bds"
    subprocess.run([sys.executable, "bead-pattern/scripts/convert.py", source, dest,
                    "--preset", "round-eyes-v1", *options], cwd=tmp, check=True)
    return web, json.loads(dest.read_text("utf8"))


def verify(label, result, expected, width=64, height=64):
    cells = result["cells"]
    if (result["width"], result["height"], result["palette"], len(cells)) != (width, height, 221, width*height):
        raise ValueError(f"{label} dimensions or palette changed")
    differences = [i for i, code in enumerate(cells) if code != expected[i]]
    if differences:
        i = differences[0]
        raise ValueError(f"{label} changed {len(differences)} cells. First at column {i%width+1}, "
                         f"row {i//width+1}: {expected[i]} -> {cells[i]}")
    print(f"{label} matched all {len(cells)} cells")


def main():
    subprocess.run(["node", "build-offline.mjs", "--check"], cwd=ROOT, check=True)
    with TemporaryDirectory() as tmp:
        with ZipFile(ROOT / "skill/bead-pattern.zip") as archive:
            archive.extractall(tmp)
        if SOURCE.is_file() and REFERENCE.is_file():
            if sha256(SOURCE.read_bytes()).hexdigest() != SOURCE_SHA:
                raise ValueError("The original v1 input changed")
            expected = json.loads(REFERENCE.read_text("utf8"))["cells"]
            if sha256(json.dumps(expected, separators=(",", ":")).encode()).hexdigest() != CELLS_SHA:
                raise ValueError("The approved v1 grid changed")
            web, cli = convert_both(SOURCE, tmp)
            verify("Web engine", web, expected)
            verify("Portable CLI", cli, expected)
        else:
            print("Skipping the reference illustration check without the local artwork")
        if TEA.is_file():
            web, cli = convert_both(TEA, tmp)
            if sha256(json.dumps(web["cells"], separators=(",", ":")).encode()).hexdigest() != TEA_SHA:
                raise ValueError("The blue-eye preset changed")
            verify("Blue eyes", cli, web["cells"])

            # At 96 the small-eye detector misses this pair. Check the ribbon
            # and the entire lower third against the unwarped preview.
            original = convert_web(TEA, 96, 20, "--no-chibi")
            web, cli = convert_both(TEA, tmp, settings=(96, 20))
            verify("Tea at 96", cli, web["cells"], 92, 96)
            def ribbon_top(grid):
                return min(i//92 for i, c in enumerate(grid["cells"]) if c and 74 <= i%92 < 87)

            shift = ribbon_top(web)-ribbon_top(original)
            if abs(shift) > 2:
                raise ValueError(f"Head enlargement displaced the ribbon by {shift} rows")
            if any(bool(a) != bool(b) for a, b in zip(original["cells"][64*92:], web["cells"][64*92:], strict=True)):
                raise ValueError("Head enlargement changed the outline of the legs or skirt")

        # A two-color figure cannot supply eye landmarks. Check that a manual
        # request actually enlarges the head, including on a square canvas.
        art = Path(tmp) / "silhouette.png"
        image = Image.new("RGB", (320, 320), "white")
        draw = ImageDraw.Draw(image)
        draw.rectangle((96, 32, 223, 127), fill="red")
        draw.rectangle((32, 128, 287, 287), fill="black")
        image.save(art)
        web, cli = convert_both(art, tmp)
        verify("Without eye landmarks", cli, web["cells"])
        if sum(bool(c) for c in web["cells"][640:704]) <= 32 or len(set(web["cells"])-{None}) != 2:
            raise ValueError("Expected a wider head with no extra eye colors")

        # A seated figure with a large head, outstretched arms and a straight
        # lower body. Silhouette-only scaling should leave the latter in place.
        image = Image.new("RGB", (920, 960), "white")
        draw = ImageDraw.Draw(image)
        draw.ellipse((180, 0, 639, 459), fill="black")
        draw.rectangle((240, 450, 609, 959), fill="black")
        draw.rectangle((0, 450, 919, 489), fill="red")
        image.save(art)
        web, cli = convert_both(art, tmp, settings=(96, 20))
        verify("Silhouette at 96", cli, web["cells"], 92, 96)
        cells = web["cells"]
        head = sum(map(bool, cells[25*92:26*92]))
        if not 46 < head <= 50:
            raise ValueError(f"Expected modest enlargement of a 46-cell head, got {head}")
        if any(cells[y*92:(y+1)*92] != cells[-92:] for y in range(64, 95)):
            raise ValueError("Head enlargement changed the lower body")
        if [y for y in range(96) if cells[y*92+80]] != [45, 46, 47, 48]:
            raise ValueError("Head enlargement displaced the extended arm")


if __name__ == "__main__":
    main()
