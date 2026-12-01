"""Extract draft assets from the user's 4 × 3 PNG; visual approval stays manual."""
import argparse
import hashlib
import json
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
import numpy as np
from scipy.ndimage import distance_transform_edt, find_objects, label

ROOT = Path(__file__).resolve().parent
# Grid coordinates identify each component by its center, leaving shapes intact
# when their outer edges overlap the nominal column boundaries.
ROW_EDGES = (0, 369/1402, 710/1402, 1008/1402, 1)
COL_EDGES = (
    (0, 380/1122, 727/1122, 1),
    (0, 389/1122, 743/1122, 1),
    (0, 363/1122, 743/1122, 1),
    (0, 362/1122, 718/1122, 1),
)


def extract(image, assets):
    rgba = np.array(image)
    alpha = rgba[:, :, 3]
    connected, _ = label(alpha >= 32, np.ones((3, 3)))
    areas = np.bincount(connected.ravel())
    bins = {(item["row"], item["column"]): [] for item in assets}
    # Keep the detached cloud in the riverside artwork along with its main form.
    for component, (ys, xs) in enumerate(find_objects(connected), 1):
        if areas[component] < max(20, image.width * image.height * .00013):
            continue
        x = (xs.start + xs.stop)/(2*image.width)
        y = (ys.start + ys.stop)/(2*image.height)
        row = next(i for i in range(4) if ROW_EDGES[i] <= y < ROW_EDGES[i+1])
        col = next(i for i in range(3) if COL_EDGES[row][i] <= x < COL_EDGES[row][i+1])
        bins[(row+1, col+1)].append(component)
    distance, nearest = distance_transform_edt(connected == 0, return_indices=True)
    owner = connected[tuple(nearest)]
    result = []
    for asset in assets:
        ids = bins[(asset["row"], asset["column"])]
        if not ids:
            raise ValueError(asset["id"] + "：找不到前景")
        keep = np.isin(owner, ids) & (distance <= np.sqrt(2)) & (alpha > 0)
        ys, xs = np.nonzero(keep)
        box = (slice(ys.min(), ys.max()+1), slice(xs.min(), xs.max()+1))
        sprite = rgba[box].copy()
        sprite[~keep[box]] = 0
        result.append((asset, Image.fromarray(sprite)))
    return result


def prepare(source, root=ROOT):
    manifest_path = root / "manifest.json"
    manifest = json.loads(manifest_path.read_text())
    original = source.read_bytes()
    with Image.open(BytesIO(original)) as raw:
        if raw.format != "PNG":
            raise ValueError("需要使用者提供的原始 PNG")
        image = raw.convert("RGBA")
    if image.getchannel("A").getextrema() != (0, 255):
        raise ValueError("來源未具備完整透明與不透明像素，請先人工核對背景")
    # Validate every tile before writing any output.
    sprites = extract(image, manifest["assets"])
    saved = root / "originals/node-location-sticker-sheet.png"
    saved.parent.mkdir(parents=True, exist_ok=True)
    saved.write_bytes(original)
    overview = Image.new("RGB", (960, 1160), "#faf3ec")
    draw = ImageDraw.Draw(overview)
    font = ImageFont.load_default(size=18)
    for asset, sprite in sprites:
        output = root / asset["src"]
        output.parent.mkdir(parents=True, exist_ok=True)
        sprite.save(output, optimize=True)
        asset.update(resolution=list(sprite.size), processing="EXTRACTED", visualReview="NOT_REVIEWED")
        thumb = sprite.copy()
        thumb.thumbnail((277, 234), Image.Resampling.LANCZOS)
        x, y = (asset["column"] - 1)*320, (asset["row"] - 1)*290
        overview.paste(thumb, (x + (320-thumb.width)//2, y + (248-thumb.height)//2), thumb)
        draw.text((x+18, y+258), asset["id"], fill="#232344", font=font)
    overview.save(root / "overview.png", optimize=True)
    manifest["source"].update(status="INGESTED", resolution=list(image.size), sha256=hashlib.sha256(original).hexdigest())
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    args = parser.parse_args()
    prepare(args.source)
