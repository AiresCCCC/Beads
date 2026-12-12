"""Run the distributed ZIP as a standalone Skill in an empty working directory."""
import json
from hashlib import sha256
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from zipfile import ZipFile

from PIL import Image, ImageColor, ImageDraw

ROOT = Path(__file__).resolve().parent


class PortableSkill(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.work = Path(tmp.name)
        with ZipFile(ROOT / "bead-pattern.zip") as archive:
            archive.extractall(self.work)
        self.skill = self.work / "bead-pattern"
        self.project = self.work / "结果" / "我的 图纸.bds"
        self.palette = json.loads((self.skill / "assets/mard.json").read_text("utf8"))

    def cli(self, *args, fail=False):
        run = subprocess.run([sys.executable, self.skill / "scripts/convert.py", *args],
                             cwd=self.work, capture_output=True)
        self.assertEqual(run.returncode, 2 if fail else 0, run.stderr)
        self.assertNotIn(b"Traceback", run.stderr)
        return run.stdout

    def test_package_matches_sources(self):
        source = ROOT / "bead-pattern"
        for path in source.rglob("*"):
            if path.is_file() and "__pycache__" not in path.parts:
                self.assertEqual(path.read_bytes(), (self.skill / path.relative_to(source)).read_bytes())
        self.assertEqual(len(self.palette), 291)
        self.assertEqual(list(self.palette)[220:222], ["M15", "P1"])

    def test_round_eyes_v1_respects_overrides_and_check_mode(self):
        img = Image.new("RGB", (128, 128), "white")
        img.paste(self.palette["Q3"], (32, 16, 96, 112))
        img.save(self.work / "art.png")
        self.cli("art.png", self.project, "--preset", "round-eyes-v1",
                 "--size", "12", "--palette", "291", "--colors", "1")
        result = json.loads(self.project.read_text("utf8"))
        self.assertEqual((result["width"], result["height"], result["palette"]), (8, 12, 291))
        self.assertEqual(set(result["cells"]), {"Q3"})
        self.cli("--check", self.project, "--preset", "round-eyes-v1", fail=True)

    def test_pet_portrait_matches_saved_grid_and_keeps_catchlights(self):
        source = ROOT.parent / "三花猫头像/三花猫-原照.png"
        reference = source.parent / "三花猫-亮色版.bds"
        if not source.is_file() or not reference.is_file():
            self.skipTest("Local pet photo or portrait reference is unavailable")
        self.cli(source, self.project, "--preset", "pet-v1")
        data = json.loads(self.project.read_text("utf8"))
        self.assertEqual((data["width"], data["height"], data["palette"]), (62, 64, 221))
        cells = data["cells"]
        self.assertEqual(len(set(cells)-{None}), 24)
        self.assertEqual(sum(map(bool, cells)), 2611)
        for x, y in [(24, 34), (43, 34)]:
            self.assertEqual(cells[y*62+x], "H2")
        self.assertIn("B11", cells)
        self.assertEqual(sha256(json.dumps(cells, separators=(",", ":")).encode()).hexdigest(),
                         "78fe8e66394774bf9f22457fc2a63fbfb73b0a602873cfb7d87e9668d541c65e")
        self.assert_images_match(data)
        grids = set()
        for level in ("off", "light", "medium", "strong"):
            self.cli(source, self.project, "--preset", "pet-v1", "--correction", level)
            current = json.loads(self.project.read_text("utf8"))["cells"]
            self.assertEqual([bool(c) for c in current], [bool(c) for c in cells])
            self.assertLessEqual(len(set(current)-{None}), 24)
            grids.add(tuple(current))
            if level == "light":
                self.assertEqual(current, cells)
        self.assertEqual(len(grids), 4)
        self.cli(source, self.project, "--correction", "strong", fail=True)
        self.cli(source, self.project, "--preset", "pet-v1", "--head-only")
        portrait = json.loads(self.project.read_text("utf8"))
        self.assertEqual((portrait["width"], portrait["height"]), (57, 64))
        self.assertEqual(portrait["cells"].count("H2"), 2)
        self.cli(source, self.project, "--head-only", fail=True)
        self.cli(source, self.project, "--preset", "pet-v1", "--palette", "291", "--size", "42x48", "--colors", "8")
        data = json.loads(self.project.read_text("utf8"))
        self.assertLessEqual(data["width"], 42)
        self.assertLessEqual(data["height"], 48)
        self.assertEqual(data["palette"], 291)
        self.assertLessEqual(len(set(data["cells"])-{None}), 8)
        self.cli(source, self.project, "--preset", "pet-v1", "--chibi")
        full = json.loads(self.project.read_text("utf8"))
        self.assertEqual((full["width"], full["height"]), (62, 64))
        self.assertNotEqual(full["cells"], cells)
        self.cli(source, self.project, "--preset", "pet-v1", "--chibi", "--head-only", "--correction", "strong")
        q = json.loads(self.project.read_text("utf8"))
        self.assertEqual((q["width"], q["height"], q["palette"]), (55, 64, 221))
        self.assertLessEqual(len(set(q["cells"])-{None}), 24)
        for x, y in [(14, 36), (36, 36)]:
            row = y*q["width"] + x
            self.assertEqual(q["cells"][row:row+6], ["H2"]+["H16"]*3+["H2"]*2)
            self.assertEqual(q["cells"][row+3*q["width"]+2], "B27")
        self.assertEqual(q["cells"][46*55+28], "H16")  # freckle
        self.assertEqual(q["cells"][50*55+24], "A18")
        self.assertEqual(q["cells"][50*55+34], "G10")
        self.assert_images_match(q)

        # Compare output from the unedited photo to the independent hand-finished portrait.
        ref = json.loads(reference.read_text("utf8"))
        self.assertEqual((ref["width"], ref["height"]), (q["width"], q["height"]))
        pairs = [(a, b) for a, b in zip(q["cells"], ref["cells"]) if a or b]
        common = [(a, b) for a, b in pairs if a and b]
        self.assertGreater(len(common)/len(pairs), .93)
        rgb = {c: ImageColor.getrgb(v) for c, v in self.palette.items()}
        error = sum(abs(u-v) for a, b in common for u, v in zip(rgb[a], rgb[b]))
        self.assertLess(error/(3*len(common)), 21)

    def test_white_beads_and_empty_cells(self):
        img = Image.new("RGB", (7, 5), "white")
        ImageDraw.Draw(img).rectangle((1, 1, 5, 3), outline=self.palette["H7"])
        img.save(self.work / "photo.png")
        self.cli("photo.png", self.project, "--palette", "221", "--size", "7", "--colors", "8",
                 "--remove-bg", "--name", "白豆")
        data = json.loads(self.project.read_text("utf8"))
        self.assertEqual(data["name"], "白豆")
        self.assertEqual(data["cells"].count("H2"), 3)
        self.assertEqual(data["cells"].count(None), 20)
        self.assertEqual(data["cells"].count("H7"), 12)
        self.assert_images_match(data)

    def assert_images_match(self, data):
        w, h = data["width"], data["height"]
        colors = {**self.palette, **data.get("inks", {})}
        scale = 960 // max(w, h)
        cell = min(54, 5650 // max(w, h))
        with (Image.open(self.project.with_suffix(".preview.png")) as preview,
              Image.open(self.project.with_suffix(".sheet.png")) as sheet):
            self.assertEqual(preview.size, (w * scale, h * scale))
            left = (sheet.width - w * cell) // 2
            for i, code in enumerate(data["cells"]):
                x, y = i % w, i // w
                fill = ImageColor.getrgb(colors[code]) if code else (255, 255, 255)
                expected = (*fill, 255) if code else (0, 0, 0, 0)
                self.assertEqual(preview.getpixel((x * scale, y * scale)), expected)
                sx, sy = left + x * cell, 175 + y * cell
                self.assertEqual(sheet.getpixel((sx + 4, sy + 4)), fill)
                inside = sheet.crop((sx + 3, sy + 3, sx + cell - 3, sy + cell - 3))
                self.assertEqual(len(inside.getcolors()) > 1, code is not None)

    def test_pale_outline_survives_downsampling_and_detached_marks(self):
        img = Image.new("RGB", (160, 128), "white")
        draw = ImageDraw.Draw(img)
        draw.rectangle((32, 16, 127, 111), outline="#CDD2F0", width=3)
        draw.rectangle((64, 48, 95, 79), fill=self.palette["D10"])
        draw.rectangle((4, 4, 11, 11), fill="red")
        img.save(self.work / "caption.png")
        self.cli("caption.png", self.project, "--size", "20", "--remove-bg", "--colors", "8")
        data = json.loads(self.project.read_text("utf8"))
        self.assertEqual((data["width"], data["height"]), (20, 20))
        self.assertNotIn(None, data["cells"])
        self.assertEqual(data["cells"][10*20+10], "D10")
        self.assertEqual(data["cells"][2*20+2], "H2")
        self.assertNotEqual(data["cells"][0], "H2")
        self.assert_images_match(data)

    def test_paired_eye_highlights_use_existing_beads(self):
        img = Image.new("RGB", (192, 192), self.palette["E16"])
        draw = ImageDraw.Draw(img)
        draw.rectangle((0, 0, 191, 191), outline=self.palette["H6"], width=12)
        # White outer border for removal, plus a range of swatches under the face.
        for i, code in enumerate(("H2", "D4", "D2", "D17", "M12", "G3")):
            img.paste(self.palette[code], (16+i*24, 144, 40+i*24, 168))
        for x in (8, 15):
            img.paste(self.palette["H7"], (8*x-8, 64, 8*x+16, 72))
            img.paste("#512789", (8*x-8, 72, 8*x+16, 76))
            img.paste("#AF92E8", (8*x-8, 76, 8*x+16, 80))
        framed = Image.new("RGB", (240, 240), "white")
        framed.paste(img, (24, 24))
        framed.save(self.work / "eyes.png")
        args = ("eyes.png", self.project, "--size", "24", "--remove-bg", "--colors", "16")
        self.cli(*args, "--no-eye-lights")
        before = json.loads(self.project.read_text("utf8"))["cells"]
        self.cli(*args)
        after = json.loads(self.project.read_text("utf8"))["cells"]
        self.assertEqual([bool(c) for c in before], [bool(c) for c in after])
        self.assertTrue(set(after) <= set(before))
        for x in (8, 15):
            self.assertNotEqual(before[9*24+x], "H2")
            self.assertEqual(after[9*24+x], "H2")

    def test_chibi_preserves_highlights_and_respects_canvas_limit(self):
        img = Image.new("RGB", (320, 352), "white")
        img.paste(self.palette["H6"], (16, 16, 304, 336))
        img.paste(self.palette["E16"], (64, 80, 256, 224))
        for x in (14, 21):
            img.paste(self.palette["H7"], (8*x, 144, 8*x+24, 152))
            img.paste("#512789", (8*x, 152, 8*x+24, 156))
            img.paste("#AF92E8", (8*x, 156, 8*x+24, 160))
        for i, code in enumerate(("H2", "D4", "D2", "D17", "M12", "G3")):
            img.paste(self.palette[code], (32+i*40, 264, 64+i*40, 296))
        img.save(self.work / "portrait.png")
        args = ("portrait.png", self.project, "--size", "37x40", "--remove-bg", "--colors", "16")
        self.cli(*args, "--no-chibi")
        original = json.loads(self.project.read_text("utf8"))
        self.assertEqual((original["width"], original["height"]), (36, 40))
        self.cli(*args)
        result = json.loads(self.project.read_text("utf8"))
        self.assertEqual((result["width"], result["height"]), (37, 40))
        self.assertLessEqual(len(set(result["cells"])), 16)
        # Equal-strength iris candidates can fall on either side of a cell boundary.
        for x in (14, 21):
            window = result["cells"][18*37+x-1:18*37+x+2]
            self.assertEqual(window.count("H2"), 1)
            self.assertIn("D15", window)
        self.assert_images_match(result)
        # A tilted head has a wider near eye and the far glint moves outwards.
        img.paste(self.palette["E16"], (168, 144, 192, 160))
        img.paste(self.palette["H7"], (168, 168, 192, 176))
        img.paste("#512789", (168, 176, 192, 180))
        img.paste("#AF92E8", (168, 180, 192, 184))
        img.save(self.work / "portrait.png")
        self.cli(*args)
        tilted = json.loads(self.project.read_text("utf8"))["cells"]
        glints = [(i % 37, i // 37) for i, c in enumerate(tilted)
                  if i % 37 and c == "H2" and tilted[i-1] == "D15"]
        self.assertEqual(len(glints), 2)
        (lx, ly), (rx, ry) = glints
        self.assertEqual((rx-lx, ry-ly), (9, 5))
        pos = ly*37+lx
        self.assertEqual(tilted[pos+37:pos+39], ["D15", "D15"])
        # The glint is one cell to the right of the lower arc's first bead.
        self.assertEqual(tilted[pos+3*37-2:pos+3*37+2], ["E16", "D2", "D2", "E16"])
        self.cli(*args[:-1], "8")
        capped = json.loads(self.project.read_text("utf8"))["cells"]
        self.assertLessEqual(len({c for c in capped if c}), 8)

    def test_two_subjects_keep_their_spacing(self):
        img = Image.new("RGB", (160, 80), "white")
        img.paste(self.palette["H6"], (8, 8, 72, 72))
        img.paste(self.palette["D2"], (96, 16, 144, 64))
        img.save(self.work / "pair.png")
        self.cli("pair.png", self.project, "--size", "20", "--remove-bg", "--colors", "2")
        data = json.loads(self.project.read_text("utf8"))
        self.assertEqual((data["width"], data["height"]), (20, 10))
        self.assertEqual(data["cells"].count("H6"), 64)
        self.assertEqual(data["cells"].count("D2"), 36)
        self.assertEqual(data["cells"].count(None), 100)

    def test_trim_bounds_and_extended_palette(self):
        img = Image.new("RGBA", (18, 16))
        img.paste(self.palette["Q3"], (1, 2, 5, 6))
        img.paste(self.palette["ZG8"], (5, 2, 9, 6))
        img.save(self.work / "art.png")
        self.cli("art.png", self.project, "--trim", "--palette", "291", "--size", "12 × 4", "--colors", "2")
        data = json.loads(self.project.read_text("utf8"))
        self.assertEqual((data["width"], data["height"]), (8, 4))
        self.assertEqual(set(data["cells"]), {"Q3", "ZG8"})
        self.assert_images_match(data)
        data["inks"] = {"ZG8": "#345678"}
        self.project.write_text(json.dumps(data), encoding="utf8")
        before = self.project.read_bytes()
        self.cli("--check", self.project, "--size", "8x4", "--colors", "2", "--palette", "291")
        self.assertEqual(self.project.read_bytes(), before)
        self.assert_images_match(data)
        for flag, value in [("--colors", "1"), ("--size", "7x4"), ("--palette", "221")]:
            self.cli("--check", self.project, flag, value, fail=True)
        data["palette"] = 221
        self.project.write_text(json.dumps(data), encoding="utf8")
        self.cli("--check", self.project, fail=True)

    def test_jpeg_orientation_and_color_cap(self):
        img = Image.new("RGB", (60, 30), "red")
        img.paste("green", (20, 0, 40, 30))
        img.paste("blue", (40, 0, 60, 30))
        exif = Image.Exif()
        exif[274] = 6
        img.save(self.work / "photo.jpg", exif=exif)
        self.cli("photo.jpg", self.project, "--size", "6x40", "--palette", "221", "--colors", "2")
        data = json.loads(self.project.read_text("utf8"))
        self.assertEqual((data["width"], data["height"]), (6, 12))
        self.assertEqual(len(set(data["cells"])), 2)
        self.assert_images_match(data)

    def test_bad_inputs(self):
        Image.new("RGBA", (4, 4)).save(self.work / "empty.png")
        self.cli("empty.png", self.project, fail=True)
        self.cli("empty.png", self.project, "--trim", fail=True)
        Image.new("RGB", (4, 4), "blue").save(self.work / "ok.png")
        for flag, value in [("--size", "0"), ("--size", "48x257"), ("--size", "foo"),
                            ("--colors", "222"), ("--colors", "0"), ("--palette", "222")]:
            self.cli("ok.png", self.project, flag, value, fail=True)
        self.assertFalse(self.project.exists())


if __name__ == "__main__":
    unittest.main()
