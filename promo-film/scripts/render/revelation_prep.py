"""PROJECT REVELATION — prepare the frames the edit reads.

    python revelation_prep.py desk      the Blender desk: 16-bit PNG → 3840×2160 JPEG (Lanczos)
    python revelation_prep.py proxies   small copies of every take, for the draft render
    python revelation_prep.py mid       half-width copies of the desktop takes (3200 px or wider), for the 1080p render

desk     public/revelation/desk/png/NNNN.png (1600×900, Cycles) becomes
         public/revelation/desk/jpg/NNNN.jpg at 3840×2160. The render is
         1600×900 because this machine renders Cycles on its CPU; the
         upscale is Lanczos with a light unsharp mask, and the film's
         documentation says so (it is not native 4K).
proxies  public/revelation/p/<take>/NNNN.jpg, a quarter of the capture's
         width (half for phones), decoded at that size directly (JPEG DCT
         scaling), so a draft render reads small files. The edit switches
         to them with REVELATION_PROXY=1.
"""
import os
import sys
from multiprocessing import Pool

from PIL import Image, ImageFilter

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "public", "revelation"))


def desk_one(name):
    src = os.path.join(ROOT, "desk", "png", name)
    dst = os.path.join(ROOT, "desk", "jpg", name.replace(".png", ".jpg"))
    pdst = os.path.join(ROOT, "desk", "proxy", name.replace(".png", ".jpg"))
    if os.path.exists(dst) and os.path.exists(pdst):
        return
    im = Image.open(src)
    im = im.convert("RGB") if im.mode != "I;16" else im.point(lambda v: v / 257).convert("RGB")
    big = im.resize((3840, 2160), Image.LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.6, percent=38, threshold=2))
    big.save(dst, quality=93, subsampling=0)
    im.resize((960, 540), Image.LANCZOS).save(pdst, quality=82)


def proxy_one(args):
    take, name = args
    dst = os.path.join(ROOT, "p", take, name)
    if os.path.exists(dst):
        return
    im = Image.open(os.path.join(ROOT, "f", take, name))
    factor = 2 if im.width < im.height else 4
    im.draft("RGB", (im.width // factor, im.height // factor))
    im = im.convert("RGB")
    target = (im.width, im.height) if im.width <= (1200 if factor == 4 else 600) else (im.width // 2, im.height // 2)
    im.resize(target, Image.BILINEAR).save(dst, quality=80)


def mid_one(args):
    """Half the capture's width (desktop takes only), decoded at that size directly."""
    take, name = args
    dst = os.path.join(ROOT, "m", take, name)
    if os.path.exists(dst):
        return
    im = Image.open(os.path.join(ROOT, "f", take, name))
    if im.width < 3200:
        return
    im.draft("RGB", (im.width // 2, im.height // 2))
    im.convert("RGB").save(dst, quality=90)


def main():
    what = sys.argv[1] if len(sys.argv) > 1 else "desk"
    procs = int(os.environ.get("PREP_PROCS", "4"))
    if what == "desk":
        for d in ("jpg", "proxy"):
            os.makedirs(os.path.join(ROOT, "desk", d), exist_ok=True)
        names = sorted(n for n in os.listdir(os.path.join(ROOT, "desk", "png")) if n.endswith(".png"))
        with Pool(procs) as p:
            p.map(desk_one, names)
        print("desk frames:", len(names))
    elif what == "mid":
        jobs = []
        for take in sorted(os.listdir(os.path.join(ROOT, "f"))):
            src = os.path.join(ROOT, "f", take)
            if not os.path.isdir(src) or take.startswith("ph-"):
                continue
            os.makedirs(os.path.join(ROOT, "m", take), exist_ok=True)
            jobs += [(take, n) for n in os.listdir(src) if n.endswith(".jpg")]
        with Pool(procs) as p:
            p.map(mid_one, jobs, chunksize=32)
        print("mid frames:", len(jobs))
    else:
        jobs = []
        for take in sorted(os.listdir(os.path.join(ROOT, "f"))):
            src = os.path.join(ROOT, "f", take)
            if not os.path.isdir(src):
                continue
            os.makedirs(os.path.join(ROOT, "p", take), exist_ok=True)
            jobs += [(take, n) for n in os.listdir(src) if n.endswith(".jpg")]
        with Pool(procs) as p:
            p.map(proxy_one, jobs, chunksize=32)
        print("proxy frames:", len(jobs))


if __name__ == "__main__":
    main()
