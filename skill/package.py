"""Package only the portable Skill files, never user artwork or Python caches."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parent
FILES = ("SKILL.md", "assets/LICENSE.txt", "assets/mard.json", "assets/round-eyes-v1.json",
         "scripts/convert.py", "scripts/sheet.py", "scripts/pet.mjs", "scripts/pet-cli.mjs")


if __name__ == "__main__":
    folder = ROOT / "bead-pattern"
    output = folder.with_suffix(".zip")
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for name in FILES:
            archive.write(folder / name, f"{folder.name}/{name}")
    print(output)
