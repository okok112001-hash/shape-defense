"""구운 그림(dist/art/*.png)을 게임에 넣을 webp 로 줄여 src/art/ 에 둔다. build.py 가 ui.js 의 ART 에 넣는다.
   실행: python tools/art/pack.py"""
import pathlib
from PIL import Image
R = pathlib.Path(__file__).parent.parent.parent; O = R / 'src' / 'art'; O.mkdir(exist_ok=True); tot = 0
for f in sorted((R / 'dist' / 'art').glob('*.png')):
    im = Image.open(f)
    if f.stem == 'demon':   # 위아래 빈 곳을 자른다 (가로는 그대로 두어 가운데가 맞는다)
        b = im.getchannel('A').point(lambda a: 255 * (a > 8)).getbbox(); m = min(b[0], im.width - b[2]); im = im.crop((m, b[1], im.width - m, b[3])); print('demon', im.size)
    p = O / (f.stem + '.webp'); im.save(p, 'WEBP', quality=84, method=6, alpha_quality=90); tot += p.stat().st_size; print(f.stem, p.stat().st_size)
print('total', tot)
