"""Generate static demo-data CSV and JSON artifacts from demo_generator."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.utils.demo_generator import export_demo_files  # noqa: E402


if __name__ == "__main__":
    out = ROOT / "demo-data"
    export_demo_files(out)
    print(f"Exported demo data to {out}")
