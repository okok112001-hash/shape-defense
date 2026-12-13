from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':900,'height':400})
    pg.goto('file:///'+os.path.abspath('dist/t33mg/prev.html').replace(os.sep,'/'))
    pg.screenshot(path='dist/t33mg/prev.png',full_page=True); b.close()
