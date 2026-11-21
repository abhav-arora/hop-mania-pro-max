"""Test the game, inline its assets and build a reproducible offline release."""
from pathlib import Path
import shutil
import subprocess
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "source-browser"
TITLE = "Hop Mania Pro Max.html"
VERSION = "1.1.0"


def main():
    for script in ("tests.cjs", "build.cjs"):
        subprocess.run(["node", script], cwd=SOURCE, check=True)
    shutil.copyfile(SOURCE / TITLE, ROOT / TITLE)
    downloads = ROOT / "downloads"
    downloads.mkdir(exist_ok=True)
    archive = downloads / f"hop-mania-pro-max-v{VERSION}.zip"
    temporary = archive.with_suffix(".zip.tmp")
    with ZipFile(temporary, "w", compression=ZIP_DEFLATED) as package:
        for name in (TITLE, "README.txt"):
            entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            package.writestr(entry, (SOURCE / name).read_bytes(), compress_type=ZIP_DEFLATED)
    with ZipFile(temporary) as package:
        assert package.testzip() is None
        for entry in package.namelist():
            assert package.read(entry) == (SOURCE / entry).read_bytes()
    temporary.replace(archive)
    print(f"Ready: {archive.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
