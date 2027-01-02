"""Puts measured things into a finished city: building heights, roof colours, the colour of the soil, where trees stand, and forts traced from satellite pictures.

    python3 -I tools/city/real.py cities/belagavi.json data/cities/belagavi --cache work/belagavi

Run it once after build.py. Sources, both public and without an account:
  Google Open Buildings 2.5D Temporal (2023), CC BY 4.0: height of buildings, 0.5 m picture with about 4 m of real detail
  Sentinel-2 L2A (Copernicus), three clear days of February 2024: colours at 10 m"""
import argparse, glob, json, math, os, re
import numpy as np
import rasterio
from affine import Affine
from PIL import Image
from rasterio.features import rasterize
from rasterio.windows import from_bounds
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely import unary_union
from shapely.geometry import LineString, Polygon
from shapely.ops import substring

os.environ['AWS_NO_SIGN_REQUEST'] = 'YES'
S2 = '/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/'
a = argparse.ArgumentParser(); a.add_argument('conf'); a.add_argument('city'); a.add_argument('--cache', required=True); a = a.parse_args()
here = os.path.dirname(os.path.abspath(__file__)); conf = json.load(open(a.conf if os.path.exists(a.conf) else os.path.join(here, a.conf)))['real']; D = a.city; idx = json.load(open(f'{D}/index.json')); F = idx['frame']; k = F['k']; half = idx['half']; R = half + 116; os.makedirs(a.cache, exist_ok=True)


def keep(name, make):
    f = os.path.join(a.cache, name + '.npy')
    if not os.path.exists(f): np.save(f, make())
    return np.load(f)


def raster(path, band, res):
    with rasterio.open(path) as s: return s.read(band, window=from_bounds(F['e'] - R * k, F['n'] - R * k, F['e'] + R * k, F['n'] + R * k, s.transform), out_shape=(round(2 * R / res),) * 2).astype('f4')


H = keep('height', lambda: raster(conf['heights'], 2, 1)); P = keep('presence', lambda: raster(conf['heights'], 3, 1))
C = [keep('tci' + str(b), lambda: np.mean([raster(f'{S2}{d}/TCI.tif', b, 10) for d in conf['days']], 0)) for b in (1, 2, 3)]
nir, red = [keep(b, lambda: np.mean([raster(f'{S2}{d}/{b}.tif', 1, 10) for d in conf['days']], 0)) for b in ('B08', 'B04')]
ndvi = (nir - red) / (nir + red + 1); rgb = np.clip(np.stack(C) * np.array(conf['white'])[:, None, None], 0, 255)  # white balance: bright concrete roofs are white

# ---- buildings
files = {f: json.load(open(f)) for f in glob.glob(f'{D}/s/*.json')}; B = []
for f, d in files.items():
    i, j = map(int, re.findall(r'-?\d+', os.path.basename(f))[:2])
    for b in d['b']: r = np.array(b[7], float).reshape(-1, 2) / 10 + [i * 512, j * 512]; B.append((b, r))
T = Affine(1, 0, -R, 0, 1, -R); lab = rasterize([({'type': 'Polygon', 'coordinates': [np.vstack([r, r[:1]]).tolist()]}, n + 1) for n, (_, r) in enumerate(B)], H.shape, transform=T, dtype='int32').ravel()
o = np.argsort(lab, kind='stable'); l, h, p = lab[o], H.ravel()[o], P.ravel()[o]; st = np.searchsorted(l, np.arange(1, len(B) + 2)); n_h = n_t = n_c = 0; up = []; look = {'tile': 0, 'sheet': 0, 'flat': 0}
at = lambda A, x, z: map_coordinates(A, [[(z + R) / 10 - .5], [(x + R) / 10 - .5]], order=1, mode='nearest')[0]
for n, (b, r) in enumerate(B):
    s, e = st[n], st[n + 1]; kind, fl, ht, flags = b[:4]; flags &= 31; area = Polygon(r).area
    if not flags & 4 and e - s >= 8 and p[s:e].mean() > .4:
        m = float(np.percentile(h[s:e], 70)); m = min(max(m, 3), 45)
        if kind in (3, 4): b[1], b[2] = 1, round(min(max(m, 4.2), 14) * 10)
        else: b[1] = max(1, round((m - .4) / 3.15)); b[2] = round((b[1] * 3.1 + .5) * 10)
        flags |= 32; n_h += 1; up.append(b[1])
    q = r.mean(0); g = at(ndvi, *q); roof = 0
    if g < .36:
        c = np.array([at(x, *q) for x in rgb]); lum = c.mean(); flat = c - lum; c = np.clip(lum * 1.12 + flat * 1.5, 40, 250); roof = int(sum(int(round(v / 17)) << (8 - 4 * i) for i, v in enumerate(c))); n_c += 1
        rr = c[0] / c[1]
        if (rr > 1.17 or rr > 1.08 and lum < 150 and b[1] < 3 and (b[4] >> 3 & 3) < 2) and area < 900 and kind not in (3, 4): flags |= 64; look['tile'] += 1  # reddish: clay tiles
        elif c[2] > c[0] * 1.07 and b[1] < 3 and area > 60: flags |= 128; look['sheet'] += 1  # bluish: painted metal sheets
        else: look['flat'] += 1
    b[3] = flags; holes = b[8] if len(b) > 8 else 0; del b[8:]; b.extend([holes, roof] if roof else [holes] if holes else [])

# ---- soil and trees
cov = json.load(open(f'{D}/land.json')); occ = np.asarray(Image.fromarray(np.clip(P * 255, 0, 255).astype('u1')).resize(ndvi.shape[::-1], Image.BOX), float) / 255; w = np.clip(1 - occ * 3, 0, 1) * np.clip((.42 - ndvi) / .14, 0, 1) * (rgb.mean(0) < 215) + 1e-4
soil = np.stack([(gaussian_filter(c * w, 1.1) + gaussian_filter(c * w, 7) * .02) / (gaussian_filter(w, 1.1) + gaussian_filter(w, 7) * .02) for c in rgb]); green = np.stack([(gaussian_filter(c, 1)) for c in rgb]); m = np.clip((ndvi - .34) / .16, 0, 1) * .55; soil = soil * (1 - m) + green * m
Image.fromarray(np.clip(soil, 0, 255).transpose(1, 2, 0).astype('u1')).save(f'{D}/soil.jpg', quality=88)
tree = np.clip((ndvi - .33) / .22, 0, 1) * np.clip((150 - rgb.mean(0)) / 40, 0, 1); Image.fromarray((np.clip(gaussian_filter(tree, .5), 0, 1) * 255).astype('u1')).resize((tree.shape[1] // 2,) * 2, Image.BOX).save(f'{D}/trees.png', optimize=True)

# ---- forts: the middle of the moat, traced, and the rampart inside it
roads = json.load(open(f'{D}/roads.json')); W = []
for r in roads['roads']: q = np.cumsum(np.array(r[9], float).reshape(-1, 2), 0) / 100; W.append(LineString(q).buffer(r[4] / 100 + 5) if len(q) > 1 else None)
rel = cov['grid']; g0 = np.cumsum(rel['dm']).reshape(rel['n'], rel['n']) / 10; hg = lambda x, z: float(map_coordinates(g0, [[(z - rel['x0']) / rel['cell']], [(x - rel['x0']) / rel['cell']]], order=1)[0]); cov['water'] = [w for w in cov['water'] if not w.get('moat')]; cov['forts'] = []; cc = cov['cover']; grid = np.repeat(np.array(cc['rle'][::2]), cc['rle'][1::2]).reshape(cc['n'], cc['n']).astype('u1')
dline = lambda q: np.diff(np.round(np.array(q) * 100).astype(int), axis=0, prepend=0).ravel().tolist()
for f in conf.get('forts', []):
    M = np.array(f['moat'], float); ring = Polygon(M).buffer(0); near = [w for w in W if w is not None and w.intersects(ring.exterior.buffer(20))]; cut = unary_union(near); body = ring.exterior.buffer(f['width'] / 2).difference(cut); arms = []
    for q in getattr(body, 'geoms', [body]):
        if q.area < 250: continue
        # the land slopes: a few pools one below the other, each as long as the ground stays within 2 m
        D0 = ring.exterior; L = np.linspace(0, D0.length, max(8, round(D0.length / 110)) + 1)
        for u, v in zip(L[:-1], L[1:]):
            part = substring(D0, u, v).buffer(f['width'] / 2, cap_style='flat').intersection(q)
            for t in getattr(part, 'geoms', [part]):
                if t.area < 120 or t.geom_type != 'Polygon': continue
                y = min(hg(x, z) for x, z in t.exterior.coords) - 1.6; arms.append(t); cov['water'].append({'n': f['name'], 'y': round(y, 2), 'p': dline(t.simplify(.5).exterior.coords[:-1]), 'moat': 1})
    grid[rasterize([(t.buffer(1.5), 1) for t in arms], grid.shape, transform=Affine(cc['cell'], 0, cc['x0'], 0, cc['cell'], cc['x0']), dtype='uint8') > 0] = 4
    wall = ring.buffer(-f['width'] / 2 - 7, join_style='mitre'); cov['forts'].append({'name': f['name'], 'wall': dline(wall.exterior.coords[:-1]), 'h': f['wall']})
v = grid.ravel(); ch = np.flatnonzero(np.diff(v)) + 1; s0 = np.r_[0, ch]; cc['rle'] = [int(x) for p in zip(v[s0], np.diff(np.r_[s0, len(v)])) for x in p]

for f, d in files.items(): json.dump(d, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
json.dump(cov, open(f'{D}/land.json', 'w'), separators=(',', ':'), ensure_ascii=False)
for c in ('Building heights: Google Open Buildings 2.5D Temporal, 2023, CC BY 4.0', 'Colours of roofs and soil, and trees: contains modified Copernicus Sentinel data 2024'):
    if c not in idx['credits']: idx['credits'].append(c)
idx['real'] = 1; idx['stamp'] = f"{abs(hash((n_h, n_c, len(json.dumps(cov))))) % 16 ** 8:08x}"; json.dump(idx, open(f'{D}/index.json', 'w'), separators=(',', ':'), ensure_ascii=False)
rep = json.load(open(f'{D}/report.json')); rep['measured'] = {'buildings': len(B), 'height measured': n_h, 'height from OpenStreetMap': sum(1 for b, _ in B if b[3] & 4), 'roof colour measured': n_c, 'roofs': look}; json.dump(rep, open(f'{D}/report.json', 'w'), indent=1, ensure_ascii=False); print(rep['measured'], np.bincount(up), 'moat pools', len([w for w in cov['water'] if w.get('moat')]))
