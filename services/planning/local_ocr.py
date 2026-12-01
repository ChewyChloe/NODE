"""Opt-in local OCR, with bounded input, execution time and concurrency."""
from io import BytesIO
from pathlib import Path
from threading import BoundedSemaphore
import os
import subprocess

MAX_BYTES = 8_000_000
MODELS = Path(__file__).parent/'ocr-data'
SLOT = BoundedSemaphore(1)


def recognize(raw, mode='text'):
    from PIL import Image, ImageOps, UnidentifiedImageError
    if not 0 < len(raw) <= MAX_BYTES or mode not in {'text','table','sparse'}:
        raise ValueError('無效的 OCR 輸入')
    if not SLOT.acquire(blocking=False):
        raise RuntimeError('已有辨識進行中')
    try:
        try:
            with Image.open(BytesIO(raw)) as source:
                if source.format not in {'JPEG','PNG','WEBP'} or source.width*source.height > 12_000_000:
                    raise ValueError('僅支援 1200 萬像素以內的 JPG、PNG、WebP')
                image = ImageOps.exif_transpose(source).convert('RGBA')
                # Composite transparent backgrounds onto white before grayscale.
                backing = Image.new('RGBA',image.size,'white')
                backing.alpha_composite(image)
                image = ImageOps.autocontrast(backing.convert('L'),cutoff=1)
                image.thumbnail((2200,2200))
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
            raise ValueError('無法解碼圖片') from exc
        output = BytesIO()
        image.save(output,format='PNG')
        env = {**os.environ,'OMP_THREAD_LIMIT':'2'}
        psm = {'text':'6','table':'6','sparse':'11'}[mode]
        completed = subprocess.run(['tesseract','stdin','stdout','--tessdata-dir',str(MODELS),
                                    '-l','chi_tra+eng','--psm',psm,'-c','tessedit_create_tsv=1'],
                                   input=output.getvalue(),capture_output=True,check=True,timeout=15,env=env)
        lines = {}
        scores = []
        for line in completed.stdout.decode('utf-8',errors='replace').splitlines()[1:]:
            row=line.split('\t',11)
            if len(row)!=12 or row[0]!='5' or not row[11].strip():
                continue
            lines.setdefault(tuple(row[1:5]),[]).append(row[11].strip())
            scores.append(max(0,float(row[10])))
        text='\n'.join(' '.join(words) for words in lines.values())[:6000]
        score=round(sum(scores)/len(scores)) if scores else None
        return {'text':text,'meanTokenConfidence':score,'source':'tesseract-local'}
    finally:
        SLOT.release()
