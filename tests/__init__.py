"""Make the independently deployed modules importable during test discovery."""

from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / folder) for folder in ("backend", "collectors", "scripts")]
