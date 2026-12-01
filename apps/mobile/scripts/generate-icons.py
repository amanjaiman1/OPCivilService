#!/usr/bin/env python3
"""
The native app's icons and splash mark, drawn by the web's own icon renderer
(scripts/generate-icons.py), so the app wears the same violet plate and ring
as the installed web app.

    python3 apps/mobile/scripts/generate-icons.py

  icon.png                     1024 x 1024, square and opaque: iOS rounds it
                               itself, and the App Store refuses transparency.
                               Same proportions as the web's apple-touch-icon.
  android-icon-foreground.png  432 x 432 (108dp at 4x), the mark inside the
                               adaptive icon's 66dp safe zone, as the web's
                               maskable icon.
  android-icon-background.png  432 x 432, the same plate, behind it.
  splash-icon.png              512 x 512, the rounded icon the web installs with.
  favicon.png                  48 x 48, for the browser preview only.

The themed (monochrome) Android icon needs a mark-only drawing the web
renderer doesn't make yet; the app config leaves it out until it does.
"""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

# Loading the web's renderer must not leave a __pycache__ in scripts/.
sys.dont_write_bytecode = True

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / "assets"
WEB = HERE.parent.parent.parent / "scripts" / "generate-icons.py"

spec = importlib.util.spec_from_file_location("web_icons", WEB)
web = importlib.util.module_from_spec(spec)
assert spec.loader is not None
spec.loader.exec_module(web)


def write(name: str, size: int, content_scale: float, radius_ratio: float, alpha: bool) -> None:
    pixels = web.render(size, content_scale, radius_ratio)
    (ASSETS / name).write_bytes(web.encode_png(pixels, size, size, alpha))
    print(f"  apps/mobile/assets/{name}  ({size}x{size})")


if __name__ == "__main__":
    ASSETS.mkdir(parents=True, exist_ok=True)
    write("icon.png", 1024, 0.66, 0.0, False)
    write("android-icon-foreground.png", 432, 0.5, 0.0, True)
    write("android-icon-background.png", 432, 0.55, 0.0, False)
    write("splash-icon.png", 512, 0.70, 0.22, True)
    write("favicon.png", 48, 0.70, 0.22, True)
