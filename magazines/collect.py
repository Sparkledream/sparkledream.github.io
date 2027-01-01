# Runs on GitHub (see .github/workflows/magazines.yml), not at home. Fetches every picture in list.json from Wikimedia
# Commons, makes the two sizes the pile uses, and zips them for the publish step. The pictures are never kept in the repo.
import io, json, os, time, urllib.parse, urllib.request, zipfile
from PIL import Image, ImageOps, ImageStat
UA = {'User-Agent': 'collage-picture-search/1.0'}
Image.MAX_IMAGE_PIXELS = None

def get(url):
    for wait in (0, 10, 30, 60, 120, 180):
        time.sleep(wait)
        try: return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90).read()
        except Exception as e:
            err = e; after = (getattr(e, 'headers', None) or {}).get('Retry-After', '')
            if after.isdigit(): time.sleep(min(int(after), 300))
    raise SystemExit(f'could not fetch {url}: {err}')

L = json.load(open('magazines/list.json', encoding='utf-8')); links = {}
# Wikimedia asks for its ready-made sizes, not the originals. Only a picture smaller than all of these comes as it is
fit = lambda x: next((n for n in (1280, 960, 500) if x['width'] > n), 0)
for size in (1280, 960, 500, 0):
    part = [x for x in L if fit(x) == size]
    for n in range(0, len(part), 40):
        q = dict(action='query', format='json', formatversion=2, prop='imageinfo', iiprop='url', titles='|'.join('File:' + x['file'] for x in part[n:n + 40]))
        if size: q['iiurlwidth'] = size
        d = json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(q)))['query']
        back = {y['to']: y['from'] for y in d.get('normalized', [])}
        for p in d['pages']:
            if 'imageinfo' in p: links[back.get(p['title'], p['title'])[5:]] = p['imageinfo'][0].get('thumburl' if size else 'url')
        time.sleep(2)
gone = [x['file'] for x in L if not links.get(x['file'])]
if gone: raise SystemExit(f'not on Commons any more: {gone}')
with zipfile.ZipFile('magazines.zip', 'w', zipfile.ZIP_STORED) as z:
    for x in L:
        im = ImageOps.exif_transpose(Image.open(io.BytesIO(get(links[x['file']]))))
        if im.mode in ('RGBA', 'LA', 'P'): im = im.convert('RGBA'); im = Image.alpha_composite(Image.new('RGBA', im.size, 'white'), im)
        im = im.convert('RGB'); sizes = []
        for folder, box, quality in (('', (1000, 1000), 74), ('small/', (900, 420), 72)):
            c = im.copy(); c.thumbnail(box, Image.LANCZOS); b = io.BytesIO(); c.save(b, 'JPEG', quality=quality, optimize=True, progressive=not folder)
            z.writestr(f"{folder}{x['key']}.jpg", b.getvalue()); sizes.append(f'{c.width}x{c.height} {len(b.getvalue()) // 1024}KB')
        s = ImageStat.Stat(im.convert('L')); print(x['key'], *sizes, f'light {s.mean[0]:.0f} contrast {s.stddev[0]:.0f}', flush=True)
        time.sleep(2)
print('pictures', len(L), 'zip', os.path.getsize('magazines.zip') // 1024, 'KB')
