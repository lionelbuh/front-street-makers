# Pulls the chosen makers from the live market data into makers/<slug>.json + their photos.
# Usage: python3 fetch_makers.py   (edit PICKS below: slug -> overrides you choose)
import json, os, urllib.request, sys
UA = {'User-Agent': 'Mozilla/5.0 (social-kit)'}
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30)
K = os.path.dirname(os.path.abspath(__file__))
API = 'https://front-street-makers-api.buhler-lionel.workers.dev/api/market'
PICKS = json.load(open(os.path.join(K, 'picks.json')))
data = json.load(get(API))
json.dump(data, open(os.path.join(K, 'market.json'), 'w'))
byname = {b['name']: b for b in data['businesses']}
for slug, o in PICKS.items():
    b = byname[o['name']]
    d = os.path.join(K, 'makers', slug); os.makedirs(d, exist_ok=True)
    photos = []
    for i, p in enumerate(b['photos'][:6]):
        f = f'{i + 1}.jpg'
        if not os.path.exists(os.path.join(d, f)):
            open(os.path.join(d, f), 'wb').write(get(p['url']).read())
        photos.append(f'makers/{slug}/{f}')
    ig = (b['links'].get('instagram') or '').rstrip('/').split('/')[-1].lower()
    rec = {'slug': slug, 'id': b['id'], 'name': b['name'], 'city': b['city'], 'handle': '@' + ig if ig else '',
           'colors': b['stall']['colors'], 'photos': photos, 'showcase': b.get('showcase', []), **o}
    json.dump(rec, open(os.path.join(K, 'makers', slug + '.json'), 'w'), indent=1, ensure_ascii=False)
    print(slug, rec['handle'], len(photos), 'photos')
