"""입체 그림 굽기: scenes/*.glsl 의 장면을 경로 추적으로 그려 투명 배경 PNG 로 저장한다.
   실행: python tools/art/render.py 이름[,이름…|all] [크기=192] [spp=200] [결과 폴더=dist/art]
   장면 파일 첫 줄 `//! w=1 h=1 ex=1` 로 가로세로 비율과 노출을 정한다. 두 배로 그려 줄인다."""
import asyncio, base64, io, os, pathlib, re, sys, time
from PIL import Image
from playwright.async_api import async_playwright
HERE = pathlib.Path(__file__).parent; ROOT = HERE.parent.parent
A = sys.argv[1:]
names = [p.stem for p in sorted((HERE / 'scenes').glob('*.glsl')) if not p.stem.startswith('_')] if A[0] == 'all' else A[0].split(',')
size = int(A[1]) if len(A) > 1 else 192; spp = int(A[2]) if len(A) > 2 else 200
out = pathlib.Path(A[3]) if len(A) > 3 else ROOT / 'dist' / 'art'; out.mkdir(parents=True, exist_ok=True)
com = (HERE / 'scenes' / '_common.glsl').read_text('utf-8')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'])
        for n in names:
            src = (HERE / 'scenes' / (n + '.glsl')).read_text('utf-8')
            o = dict(re.findall(r'(\w+)=([\d.]+)', src.split('\n')[0])); w = int(size * float(o.get('w', 1))); h = int(size * float(o.get('h', 1)))
            t = time.time(); pg = await b.new_page(); await pg.goto((HERE / 'pt.html').as_uri())
            try:
                u = await pg.evaluate('([s,w,h,n,e])=>render(s,w,h,n,e)', [com + '\n' + src, w * 2, h * 2, spp, float(o.get('ex', 1))])
                im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA')
                if 'crop' not in o:   # 그림이 있는 곳만 잘라 정사각형 가운데에 채운다
                    x0, y0, x1, y1 = im.getchannel('A').point(lambda a: 255 * (a > 20)).getbbox(); s = max(x1 - x0, y1 - y0) + 4; cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
                    q = Image.new('RGBA', (s, s)); q.paste(im, (s // 2 - cx, s // 2 - cy)); im = q
                im = im.convert('RGBa').resize((w, h), Image.LANCZOS).convert('RGBA')
                im.save(out / (n + '.png')); print(n, w, h, round(time.time() - t, 1), 's')
            except Exception as e: print(n, 'ERROR', str(e)[:900])
            await pg.close()
        await b.close()
asyncio.run(main())
