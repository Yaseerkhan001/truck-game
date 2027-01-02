"""Puts known places into a finished city: temples, mosques and churches instead of the plain house that stood there, and name boards on schools, colleges, police stations, post offices, bus stands and markets.

    python3 -I tools/city/places.py data/cities/belagavi --poi work/hot_points_of_interest.parquet --conf cities/belagavi.json

Run it after real.py. Names and positions come from OpenStreetMap. What a temple or church looks like is NOT in the data: the game draws a simple one of its kind."""
import argparse, glob, json, math, os, re
import pyarrow.parquet as pq, pyproj, shapely.wkb as wkb
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
import numpy as np
a = argparse.ArgumentParser(); a.add_argument('city'); a.add_argument('--poi', required=True); a.add_argument('--conf', required=True); a = a.parse_args(); D = a.city
here = os.path.dirname(os.path.abspath(__file__)); conf = json.load(open(a.conf if os.path.exists(a.conf) else os.path.join(here, a.conf))); idx = json.load(open(f'{D}/index.json')); F = idx['frame']; half = idx['half']; T = pyproj.Transformer.from_crs(4326, F['epsg'], always_xy=True)
files = {f: json.load(open(f)) for f in sorted(glob.glob(f'{D}/s/*.json'))}; B = []
for f, d in files.items():
    i, j = map(int, os.path.basename(f)[:-5].split('_'))
    for b in d['b']: B.append((d, b, Polygon([(i * 512 + b[7][q] / 10, j * 512 + b[7][q + 1] / 10) for q in range(0, len(b[7]), 2)]).buffer(0)))
ST = STRtree([p for _, _, p in B]); roads = json.load(open(f'{D}/roads.json'))['roads']; RL = []; RW = []
for r in roads:
    q = np.cumsum(np.array(r[9], float).reshape(-1, 2), 0) / 100
    if len(q) > 1: RL.append(LineString(q)); RW.append(r[4] / 100)
RT = STRtree(RL); SITES = [Point(s['x'], s['z']) for v in idx['sites'].values() for s in v if 'x' in s]
def road(p): j = RT.nearest(p); q = RL[j].interpolate(RL[j].project(p)); d = math.hypot(q.x - p.x, q.y - p.y) or 1; return (q.x - p.x) / d, (q.y - p.y) / d, d - RW[j]
def kind(n, c):
    n = n.lower()
    if re.search('masjid|dargah|hazrat|sayy?ed|sayyad', n): return 'masjid'
    if re.search('church|cathedral', n) or c == 'church': return 'church'
    if 'gurudwara' in n: return 'gurudwara'
    if 'basti' in n: return 'basti'
    if re.search('mandir|temple|mahadev|basti|iskcon', n) or c == 'temple': return 'temple'
FIX = {'Camp Church (Saint Mary Church)': "St. Mary's Church", 'St Xavier Church': "St. Xavier's Church", 'St Anthonys Church': "St. Anthony's Church", 'Military Mahadev': 'Military Mahadev Temple'}
found = []
for r in pq.read_table(a.poi, columns=['name', 'amenity', 'geom']).to_pylist():
    if r['amenity'] != 'place_of_worship' or not r['name']: continue
    g = wkb.loads(r['geom']).centroid; e, n = T.transform(g.x, g.y); x, z = (e - F['e']) / F['k'], -(n - F['n']) / F['k']; t = kind(r['name'], '')
    if t and max(abs(x), abs(z)) < half - 30 and all(math.hypot(x - o[1], z - o[2]) > 24 for o in found): found.append((t, x, z, FIX.get(r['name'], r['name'])))
sacred = []; gone = set(); BOX = {'temple': (6.5, 4.2), 'basti': (11, 6), 'masjid': (8, 7), 'church': (13, 5.5), 'gurudwara': (8, 7)}
for t, x, z, n in found:
    p = Point(x, z); near = sorted((B[j][2].distance(p), j) for j in ST.query(p, predicate='dwithin', distance=14) if j not in gone and 24 < B[j][2].area < 2600); own = bool(near)
    if own:
        q = B[near[0][1]][2]; gone.add(near[0][1]); R = list(q.minimum_rotated_rectangle.exterior.coords); u = np.array(R[1]) - R[0]; v = np.array(R[2]) - R[1]; lu, lv = np.hypot(*u), np.hypot(*v)
        if lv > lu: u, lu, lv = v, lv, lu
        c, s = u / lu; x, z = q.minimum_rotated_rectangle.centroid.coords[0]; hl, hw = lu / 2, lv / 2
    else:
        c, s, _ = road(p); hl, hw = BOX[t]
    dx, dz, gap = road(Point(x, z))
    # the front: the end of the long side that looks to the nearest road; mosques and short buildings may turn to the other side
    if hl < hw * 1.35 and abs(-s * dx + c * dz) > abs(c * dx + s * dz): c, s, hl, hw = -s, c, hw, hl
    if c * dx + s * dz < 0: c, s = -c, -s
    m = BOX[t]; hl, hw = min(hl, m[0] * 2.2), min(hw, m[1] * 2)
    for _ in range(4): # a little smaller where the road is close
        body = Polygon([(x + c * p * hl - s * q * hw, z + s * p * hl + c * q * hw) for p, q in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); tight = any(body.intersects(RL[j].buffer(RW[j] + .6)) for j in RT.query(body, predicate='dwithin', distance=14))
        if not tight: break
        hl *= .84; hw *= .84; x -= dx * .5; z -= dz * .5
    if not own:
        hit = [j for j in ST.query(body, predicate='intersects') if j not in gone]
        if sum(B[j][2].area for j in hit) > 260 or gap < hl + 1 or any(body.distance(o) < 45 for o in SITES): print('no room', n); continue
        gone.update(hit)
    if tight: print('would reach into a road', n); gone.discard(near[0][1] if near else -1); continue
    sacred.append({'t': t, 'n': n, 'x': round(x, 1), 'z': round(z, 1), 'c': round(float(c), 4), 's': round(float(s), 4), 'l': round(float(hl), 1), 'w': round(float(hw), 1)})
# boards
WANT = {'school': 7, 'college': 7, 'police': 9, 'post_office': 9, 'bus_station': None, 'marketplace': None, 'hospital': 8}; boards = []; used = set()
for q in idx['places']:
    n = q['n'].split(' - ')[0].strip()
    if q['k'] not in WANT or q['k'] == 'hospital' and not re.search('civil|district|govern', n, re.I) or re.search('ground|works|^school$|^college$|anganawadi and', n, re.I) or len(n) > 46 or not n.isascii(): continue
    
    for w, g in (('Cllege', 'College'), ('Belgavi|Belguam', 'Belagavi'), ('Bus Sand', 'Bus Stand'), ('Hospiltal', 'Hospital'), ('^Kle |^KLs |^Kls ', lambda m: m[0].upper()), ('LIngraj', 'Lingaraj'), (' college', ' College'), (' school$', ' School'), (' Pu ', ' PU '), (' Iti ', ' ITI ')): n = re.sub(w, g, n)
    p = Point(q['x'], q['z']); near = sorted((B[j][2].distance(p), j) for j in ST.query(p, predicate='dwithin', distance=40) if j not in gone and j not in used and B[j][2].area > 40)
    if not near: continue
    j = near[0][1]; d, b, g = B[j]; C = list(g.exterior.coords)[:-1]; best = None
    for (x0, z0), (x1, z1) in zip(C, C[1:] + C[:1]):
        l = math.hypot(x1 - x0, z1 - z0); m = Point((x0 + x1) / 2, (z0 + z1) / 2)
        if l < 3: continue
        nx, nz = (z1 - z0) / l, -(x1 - x0) / l
        if g.contains(Point(m.x + nx * .4, m.y + nz * .4)): nx, nz = -nx, -nz
        dx, dz, gap = road(m); w = (nx * dx + nz * dz) * 12 + min(l, 14) * .5 - gap * .3
        if best is None or w > best[0]: best = (w, m.x, m.y, nx, nz, l)
    if not best: continue
    used.add(j); b[3] |= 256; h = b[2] / 10
    if WANT[q['k']]: b[0] = WANT[q['k']]
    _, x, z, nx, nz, l = best; boards.append({'n': n, 'k': q['k'], 'x': round(x, 1), 'z': round(z, 1), 'u': round(nx, 3), 'v': round(nz, 3), 'w': round(min(l * .8, 7.5, 2.2 + len(n) * .2), 1), 'h': round(min(max(2.9, h - .5), 3.4 if b[1] > 1 else 2.9), 1)})
drop = {id(B[j][1]) for j in gone}
for f, d in files.items(): d['b'] = [b for b in d['b'] if id(b) not in drop]; json.dump(d, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
idx['sacred'] = sacred; idx['boards'] = boards; idx['statues'] = conf.get('statues', []); idx['stamp'] = f"{(int(idx['stamp'], 16) * 31 + len(json.dumps([sacred, boards, idx['statues']]))) % 16 ** 8:08x}"; json.dump(idx, open(f'{D}/index.json', 'w'), separators=(',', ':'), ensure_ascii=False)
rep = json.load(open(f'{D}/report.json')); rep['places'] = {'temples, mosques, churches': len(sacred), 'boards': len(boards), 'statues': len(idx['statues']), 'houses replaced': len(gone)}; json.dump(rep, open(f'{D}/report.json', 'w'), indent=1, ensure_ascii=False); print(rep['places']); [print(s['t'], s['n'], s['x'], s['z'], s['l'], s['w']) for s in sacred]; print([b['n'] for b in boards])
