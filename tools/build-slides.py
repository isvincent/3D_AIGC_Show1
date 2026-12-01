# =========================================================
# 投影片轉檔工具：Images/*.png → assets/slides/*.webp（1536x1024）與 assets/thumbs/*.webp（300x200）
# 需求：Python 3 + Pillow（pip install pillow）
# 用法：在專案根目錄執行  python tools/build-slides.py
# 檔名規則：Images/1-1(3).png → assets/slides/1-1-03.webp
# =========================================================
import glob, os, re
from PIL import Image

os.makedirs('assets/slides', exist_ok=True)
os.makedirs('assets/thumbs', exist_ok=True)
for f in sorted(glob.glob('Images/*.png')):
    m = re.match(r'(\d-\d)\((\d+)\)\.png', os.path.basename(f))
    if not m:
        continue
    key = '%s-%02d' % (m.group(1), int(m.group(2)))
    im = Image.open(f).convert('RGB')
    im.save(f'assets/slides/{key}.webp', 'WEBP', quality=80, method=4)
    im.resize((300, 200), Image.LANCZOS).save(f'assets/thumbs/{key}.webp', 'WEBP', quality=70)
    print('OK', key)
