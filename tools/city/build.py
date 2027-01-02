#!/usr/bin/env python3
"""Turns OpenStreetMap data and an elevation model into the files of a drivable city.

  python3 -I tools/city/build.py belagavi --area prototype --from work/belagavi --dem work/belagavi/dem.tif --out data/cities/belagavi

--from may be given more than once: a folder from fetch.py, .osm.pbf, .osm, .xml or .geojson. See README.md"""
import sys, os, json, math, argparse, hashlib, time, heapq
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from collections import defaultdict, Counter
import numpy as np
from shapely.geometry import LineString, Point, Polygon, MultiPolygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree
from shapely import affinity, make_valid, prepare, contains_xy
import readers, geo
from roads import Graph, CLS, cum, part, at, num

KIND = {'house': 0, 'flats': 1, 'shop': 2, 'shed': 3, 'factory': 4, 'fuel': 5, 'hotel': 6, 'school': 7, 'hospital': 8, 'office': 9, 'hall': 10, 'station': 11}
COVER = {'open': 0, 'town': 1, 'farm': 2, 'wood': 3, 'water': 4, 'works': 5, 'camp': 6, 'rail': 7, 'park': 8, 'scrub': 9, 'bare': 10}
TAGKIND = {'house': 'house', 'detached': 'house', 'residential': 'house', 'bungalow': 'house', 'terrace': 'house', 'hut': 'house', 'apartments': 'flats', 'dormitory': 'flats', 'retail': 'shop', 'commercial': 'shop', 'supermarket': 'shop', 'kiosk': 'shop', 'shop': 'shop', 'warehouse': 'shed', 'industrial': 'factory', 'factory': 'factory', 'manufacture': 'factory', 'hotel': 'hotel', 'school': 'school', 'college': 'school', 'university': 'school', 'kindergarten': 'school', 'hospital': 'hospital', 'clinic': 'hospital', 'office': 'office', 'public': 'office', 'government': 'office', 'civic': 'office', 'train_station': 'station', 'church': 'hall', 'temple': 'hall', 'mosque': 'hall', 'shelter': 'shed', 'roof': 'shed', 'garage': 'shed'}
POIKIND = {'fuel': 'fuel', 'school': 'school', 'college': 'school', 'university': 'school', 'kindergarten': 'school', 'hospital': 'hospital', 'clinic': 'hospital', 'hotel': 'hotel', 'guest_house': 'hotel', 'police': 'office', 'post_office': 'office', 'townhall': 'office', 'courthouse': 'office', 'public_building': 'office', 'government': 'office', 'bus_station': 'station'}


def smoothstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Dem:
    """Elevations in metres above the sea, on a regular grid in local metres. The source sees roofs and trees, so it is smoothed down to the lie of the land"""
    def __init__(s, path, frame, half, cell=32, far=15360):
        import rasterio
        from rasterio.windows import from_bounds
        from scipy.ndimage import gaussian_filter, minimum_filter, map_coordinates
        s.cell, s.half = cell, half; c = [frame.lonlat(x, z) for x in (-far - 900, far + 900) for z in (-far - 900, far + 900)]
        with rasterio.open(path) as f:
            b = (max(f.bounds.left, min(p[0] for p in c)), max(f.bounds.bottom, min(p[1] for p in c)), min(f.bounds.right, max(p[0] for p in c)), min(f.bounds.top, max(p[1] for p in c))); w = from_bounds(*b, f.transform); raw = f.read(1, window=w).astype(float); tr = f.window_transform(w)
        s.raw_range = [round(float(np.percentile(raw, q)), 1) for q in (0, 50, 100)]
        low = minimum_filter(gaussian_filter(raw, .8), 3); land = gaussian_filter(low, 3) # 30 m cells: roofs out first, then a soft mean of about 90 m
        def grid(h, step):
            n = int(round(2 * h / step)) + 1; v = np.linspace(-h, h, n); X, Z = np.meshgrid(v, v); lon, lat = frame.b.transform(X * frame.k + frame.E, -Z * frame.k + frame.N); r = ((lat - tr.f) / tr.e - .5); q = ((lon - tr.c) / tr.a - .5); return map_coordinates(land, [r, q], order=1, mode='nearest')
        pad = 16; s.pad = pad; s.h = half + pad * cell; s.g = grid(s.h, cell); s.far = grid(far, 480); s.farh = far
        s.zero = 0.

    def __call__(s, x, z):
        u = np.clip((np.asarray(x) + s.h) / s.cell, 0, s.g.shape[0] - 1.001); v = np.clip((np.asarray(z) + s.h) / s.cell, 0, s.g.shape[0] - 1.001); i = u.astype(int); j = v.astype(int); p, q = u - i, v - j; g = s.g
        return (g[j, i] * (1 - p) + g[j, i + 1] * p) * (1 - q) + (g[j + 1, i] * (1 - p) + g[j + 1, i + 1] * p) * q - s.zero


def polys(src, frame, half):
    """Areas in local metres, mended where a ring crosses itself"""
    B = box(-half - 400, -half - 400, half + 400, half + 400)
    for a in src['areas']:
        R = [frame.line(r) for r in a['rings'] if len(r) > 3]
        if not R or max(abs(R[0][0][0]), abs(R[0][0][1])) > half + 4000: continue
        p = Polygon(R[0], [h for h in R[1:]])
        if not p.is_valid: p = make_valid(p)
        for q in [p] if p.geom_type == 'Polygon' else [g for g in getattr(p, 'geoms', []) if g.geom_type == 'Polygon']:
            if q.area > 1 and q.intersects(B): yield a, q


def lorry(g):
    """For every road: how many metres a 16 m lorry lacks at the tightest corner between it and the main roads, in and out.
    The rear of the lorry needs a turning circle between 5.3 and 12.5 m (EU directive 96/53, the usual test for goods vehicles)"""
    def lack(a, b, t):
        if t < .7: return 0.
        p, q = (12.5 - 2 * r.hw - .8 for r in (a, b))
        if p <= 0 or q <= 0: return 0.
        t = min(t, 2.5); return min(6., max(0., math.sqrt(max(0, p * p + q * q - 2 * p * q * math.cos(t))) / math.sin(t) - 5.3)) * min(1., (t - .6) * 2)
    def out(e, end): # direction in which the road leaves this junction
        D = cum(e.P); s = e.len - e.tb - 3 if end else e.ta + 3; p, q = at(e.P, D, s - 1), at(e.P, D, s + 1); a = math.atan2(q[1] - p[1], q[0] - p[0]); return a + math.pi if end else a
    def bend(e): # the same question for the sharpest bend within a street, where walls may stand at both edges
        if e.hw > 4 or e.len < 24: return 0.
        D = cum(e.P); S = np.arange(0, e.len, 2.); d = at(e.P, D, S + 1) - at(e.P, D, S - 1); h = np.unwrap(np.arctan2(d[:, 1], d[:, 0])); a = float(np.abs(h[10:] - h[:-10]).max()) if len(h) > 10 else 0.
        if a < .6: return 0.
        R = max(13., 20 / a); t = math.sqrt(max(0, (R + e.hw - .3) ** 2 - 27)) - 1.25; return min(6., max(0., R - e.hw + .3 - math.sqrt(max(0, t * t - 57.8)) + 1.25)) * min(1., (a - .5) * 1.5)
    turn_in = {id(e): bend(e) for e in g.E}; ar = g.arms(); near = {id(e): [None, None] for e in g.E}
    for k, A in ar.items():
        for e, end in A: near[id(e)][1 if end else 0] = [(f, fe, abs((out(e, end) + math.pi - out(f, fe) + math.pi) % (2 * math.pi) - math.pi)) for f, fe in A if f is not e]
    res = []
    for back in (0, 1): # state: a road and the end at which the lorry leaves it (or, backwards, comes in)
        best = {}; Q = []
        for e in g.E:
            if e.rank >= 6 and not e.off:
                for end in (0, 1):
                    if not e.one or end == (0 if back else 1): best[(id(e), end)] = 0.; Q.append((0., id(e), end))
        by = {id(e): e for e in g.E}; heapq.heapify(Q)
        while Q:
            c, i, end = heapq.heappop(Q); e = by[i]
            if c > best[(i, end)]: continue
            for f, fe, t in near[i][end] or []:
                if f.off or f.one and fe != (1 if back else 0): continue
                k = max(c, lack(e, f, t), turn_in[id(f)], 2.5 if f.hw < (2.1 if f.one else 2.7) else 0.); s = (id(f), 1 - fe)
                if k < best.get(s, 99) - 1e-3: best[s] = k; heapq.heappush(Q, (k, *s))
        res.append(best)
    return {id(e): max(min(b.get((id(e), 0), 99), b.get((id(e), 1), 99)) for b in res) for e in g.E}
def seed(s): return int(hashlib.md5(s.encode()).hexdigest()[:8], 16)


def main():
    A = argparse.ArgumentParser(); A.add_argument('city'); A.add_argument('--area', default='prototype'); A.add_argument('--from', dest='src', action='append', required=True); A.add_argument('--boundary', help='GeoJSON polygon of the city limit'); A.add_argument('--dem'); A.add_argument('--out', required=True); A.add_argument('--quiet', action='store_true'); o = A.parse_args(); here = os.path.dirname(os.path.abspath(__file__))
    conf = json.load(open(o.city if o.city.endswith('.json') else os.path.join(here, 'cities', o.city + '.json'))); half = conf['areas'][o.area]['half']; SEC = conf['sector']; t0 = time.time(); rep = {}
    def log(what, **k):
        rep.setdefault('steps', {})[what] = k
        if not o.quiet: print(f'{time.time() - t0:6.1f} s  {what}: ' + ', '.join(f'{a} {b}' for a, b in k.items()), flush=True)
    frame = geo.Frame(conf['epsg'], conf['origin']['lat'], conf['origin']['lon']); src = readers.join([readers.read(p, conf['bbox']) for p in o.src])
    if o.boundary: # a city limit: keep what lies in it, or crosses it
        from shapely.geometry import shape as geom
        J = json.load(open(o.boundary)); lim_ = unary_union([make_valid(geom(f['geometry'])) for f in J.get('features', [J])]); prepare(lim_); ring = lambda n: [(q[1], q[2]) for q in n]; n0 = len(src['ways']), len(src['areas']), len(src['points'])
        src['ways'] = [w for w in src['ways'] if len(w['nodes']) > 1 and lim_.intersects(LineString(ring(w['nodes'])))]; src['areas'] = [a for a in src['areas'] if lim_.intersects(make_valid(Polygon(a['rings'][0])))]; src['points'] = [p for p in src['points'] if lim_.intersects(Point(p['lon'], p['lat']))]
        log('city limit', ways=f"{len(src['ways'])} of {n0[0]}", areas=f"{len(src['areas'])} of {n0[1]}", points=f"{len(src['points'])} of {n0[2]}")
    log('read', ways=len(src['ways']), areas=len(src['areas']), points=len(src['points']), turn_bans=len(src['bans'])); rep['left_out'] = dict(src['notes'])
    dem = Dem(o.dem, frame, half) if o.dem else None
    if dem is None: raise SystemExit('No elevation model. See README.md for where to get one')
    dem.zero = float(np.median(dem.g)) - conf['ground']; log('elevation', metres_above_sea=dem.raw_range, zero_at=round(dem.zero, 2), lowest=round(float(dem.g.min()), 1), highest=round(float(dem.g.max()), 1))

    # ---- roads
    g = Graph(src, frame, half, log); g.rings(); g.tidy(); g.crossings(); g.junctions(); g.shove(); g.widths(); g.trims()
    for e in g.E:
        f = (e.len - 3) / (e.ta + e.tb) if e.ta + e.tb > 0 else 1
        if f < 1: e.ta *= max(.1, f); e.tb *= max(.1, f)
    g.strong(); g.outline(); rails = []; lim = half + 300
    for w in src['ways']:
        if w['tags'].get('railway') != 'rail': continue
        l = LineString(frame.line([(n[1], n[2]) for n in w['nodes']])).intersection(box(-lim, -lim, lim, lim))
        for m in [l] if l.geom_type == 'LineString' else getattr(l, 'geoms', []):
            if m.geom_type == 'LineString' and m.length > 15: rails.append({'P': np.array(m.coords), 'id': w['id'], 'tags': w['tags']})
    for r in rails:
        D = cum(r['P']); n = max(2, int(D[-1] / 24) + 1); S = np.linspace(0, D[-1], n); Q = at(r['P'], D, S); y = dem(Q[:, 0], Q[:, 1]); from scipy.ndimage import gaussian_filter1d; r['y'] = gaussian_filter1d(y, 5, mode='nearest') * .0 + y; r['S'] = S; r['Q'] = Q
    g.heights(lambda x, z: dem(x, z), rails); N = sorted(g.nodes, key=str); nid = {k: i for i, k in enumerate(N)}; g.E.sort(key=lambda e: (-e.rank, str(e.ways[0]), e.P[0][0])); names = []; nm = {}
    def name(e):
        k = e.name or ''
        if k not in nm: nm[k] = len(names); names.append([k, e.names.get('kn', ''), e.names.get('mr', ''), e.names.get('en', '')] if any(e.names.values()) else [k])
        return nm[k]
    for i, e in enumerate(g.E): e.id = i

    # ---- what each area is used for
    land = []; water = []; bld = []
    for a, p in polys(src, frame, half):
        T = a['tags']
        if 'building' in T: bld.append((a, p)); continue
        c = T.get('landuse') or T.get('leisure') or T.get('amenity') or T.get('natural') or T.get('water') or ('military' if 'military' in T else ''); wt = T.get('water') or (c == 'water' and 'water') or (c in ('reservoir', 'basin') and c)
        if wt and wt != 'swimming_pool': water.append((a, p)); continue
        k = {'industrial': 'works', 'railway': 'rail', 'farmland': 'farm', 'orchard': 'farm', 'farmyard': 'farm', 'vineyard': 'farm', 'meadow': 'farm', 'forest': 'wood', 'wood': 'wood', 'scrub': 'scrub', 'shrub': 'scrub', 'heath': 'scrub', 'grassland': 'park', 'grass': 'park', 'park': 'park', 'garden': 'park', 'recreation_ground': 'park', 'pitch': 'park', 'golf_course': 'park', 'military': 'camp', 'quarry': 'bare', 'residential': 'town', 'commercial': 'town', 'retail': 'town', 'cemetery': 'park'}.get(c)
        if k: land.append((k, a, p))
    log('areas', buildings=len(bld), land=len(land), water=len(water))
    works = [p for k, a, p in land if k == 'works']; WT = STRtree(works) if works else None

    # ---- yards, fuel stations and workshops: free ground beside a real road, close to the wished place
    RL = [LineString(e.P) for e in g.E]; RT = STRtree(RL); strips = []
    for e, l in zip(g.E, RL): strips.append(l.buffer(e.hw + .9, cap_style='flat'))
    jun = [Polygon(n['poly']).buffer(.6) for n in g.nodes.values() if 'poly' in n]; solid = strips + jun; ST = STRtree(solid); BP = [p for _, p in bld]; BT = STRtree(BP); rl = [LineString(r['P']).buffer(7) for r in rails]; wt = [p for _, p in water]; used = []; gone = set()
    room = lorry(g); rep['lorry_16m'] = {'km_reached_with_room_at_every_corner': round(sum(e.len for e in g.E if room[id(e)] < .6) / 1000, 1), 'km_reached_by_using_the_edge': round(sum(e.len for e in g.E if .6 <= room[id(e)] < 2) / 1000, 1)}; log('lorry access', **rep['lorry_16m'])
    def spot(want, hw, depth, kind, most=1.2, R=900):
        x0, z0 = frame.xz(*want['near']); best = None
        for i in RT.query(Point(x0, z0), predicate='dwithin', distance=R):
            e = g.E[i]
            if e.off or e.rank < 3 or e.hw < 2.7 or e.link or e.len - e.ta - e.tb < 2 * hw + 26 or any(d[3] for d in e.decks): continue
            if kind != 'repair' and room[id(e)] > most: continue # a 16 m lorry must get there
            D = cum(e.P); l = RL[i]
            for s in np.arange(e.ta + hw + 12, e.len - e.tb - hw - 12, 9.):
                p = at(e.P, D, s); d0 = math.hypot(p[0] - x0, p[1] - z0)
                if d0 > R: continue
                v = at(e.P, D, s + hw) - at(e.P, D, s - hw); L = np.hypot(*v)
                if L < 2 * hw * .995: continue # the road bends here
                v /= L; off = max(abs((at(e.P, D, s + q) - p) @ np.array([-v[1], v[0]])) for q in (-hw, -hw / 2, hw / 2, hw))
                if off > .8: continue
                for sd in (-1, 1):
                    if e.one and sd > 0: continue # a yard on a one-way road is on the left
                    n = np.array([-v[1], v[0]]) * sd; a = e.hw - .7; q = Polygon([p + v * hw + n * a, p - v * hw + n * a, p - v * hw + n * (a + depth), p + v * hw + n * (a + depth)]); inner = q.intersection(q) if 0 else Polygon([p + v * hw + n * (a + 3), p - v * hw + n * (a + 3), p - v * hw + n * (a + depth + 2), p + v * hw + n * (a + depth + 2)])
                    if any(u.intersects(q) for u in used) or any(r.intersects(q) for r in rl) or any(w.intersects(q) for w in wt): continue
                    if any(solid[j].intersection(inner).area > .5 for j in ST.query(inner)): continue
                    hit = [j for j in BT.query(inner, predicate='intersects')]; lost = sum(BP[j].area for j in hit); h = dem(*np.array([p + n * (a + depth * f) + v * hw * k for f in (.2, .9) for k in (-.8, 0, .8)]).T); slope = float(h.max() - h.min())
                    if slope > 3.2 or lost > 500: continue
                    sc = d0 + lost * .9 + slope * 60 - e.hw * 25 + room[id(e)] * 150
                    if best is None or sc < best[0]: best = (sc, e, s, sd, q, hit, d0)
        if best is None: return spot(want, hw, depth, kind, most, 1700) if R < 1000 and most < 2 else spot(want, hw, depth, kind, 2.5) if most < 2 else None
        _, e, s, sd, q, hit, d0 = best; used.append(q.buffer(3)); gone.update(hit); lon, lat = frame.lonlat(*q.centroid.coords[0]); return {**{k: v for k, v in want.items() if k != 'near'}, 'road': e.id, 's': round(float(s), 1), 'side': sd, 'half': hw, 'depth': depth, 'at': [round(lon, 6), round(lat, 6)], 'from_wish_m': round(d0), 'buildings_removed': len(hit)}
    sites = {'depots': [q for w in conf['yards'] if (q := spot(w, 44, 66, w['kind']))], 'fuels': [q for w in conf['fuels'] if (q := spot(w, 46, 46, 'fuel'))], 'repairs': [q for w in conf['repairs'] if (q := spot(w, 19, 34, 'repair'))]}
    log('game places', yards=f"{len(sites['depots'])} of {len(conf['yards'])}", fuel=f"{len(sites['fuels'])} of {len(conf['fuels'])}", workshops=f"{len(sites['repairs'])} of {len(conf['repairs'])}", buildings_removed=len(gone))

    # ---- places with names and uses
    poi = []
    for p in src['points']:
        x, z = frame.xz(p['lon'], p['lat']); T = p['tags']
        if abs(x) < half and abs(z) < half: poi.append((x, z, T, p['id']))
    PT = STRtree([Point(q[0], q[1]) for q in poi]) if poi else None

    # ---- buildings
    clear = unary_union([]); kinds = Counter(); heights = Counter(); fate = Counter(); sect = defaultdict(lambda: {'b': []}); occ = []; yards = used
    YT = STRtree(yards) if yards else None; railbox = STRtree([LineString(r['P']).buffer(2.6) for r in rails]) if rails else None; rb = [LineString(r['P']).buffer(2.6) for r in rails]; wT = STRtree(wt) if wt else None
    for i, (a, p) in enumerate(bld):
        c = p.centroid
        if abs(c.x) > half + 150 or abs(c.y) > half + 150: continue
        if i in gone: fate['removed for a yard'] += 1; continue
        area0 = p.area
        if area0 < 14: fate['smaller than 14 square metres'] += 1; continue
        q = p.simplify(.35)
        cuts = [solid[j] for j in ST.query(q, predicate='intersects')] + ([yards[j] for j in YT.query(q, predicate='intersects')] if YT else []) + ([rb[j] for j in railbox.query(q, predicate='intersects')] if railbox else [])
        if cuts:
            q = q.difference(unary_union(cuts)).buffer(-.6, join_style='mitre').buffer(.6, join_style='mitre')
            if q.geom_type == 'MultiPolygon': q = max(q.geoms, key=lambda k: k.area)
            if q.is_empty or q.area < max(12, .45 * area0): fate['left out, it stands on a road, a railway or a yard'] += 1; continue
            fate['trimmed at a road'] += 1; q = q.simplify(.35)
        if wT is not None and any(wt[j].contains(c) for j in wT.query(c)): fate['left out, it stands in water'] += 1; continue
        if q.geom_type != 'Polygon' or len(q.exterior.coords) < 4: fate['broken outline'] += 1; continue
        T = a['tags']; k = TAGKIND.get(T.get('building')); known = k is not None; near = [poi[j] for j in PT.query(q, predicate='dwithin', distance=6)] if PT else []
        sd = seed(a['id']); rnd = lambda n: ((sd >> (n * 3)) & 1023) / 1023
        if k in (None, 'house', 'office'):
            for x, z, t, _ in near:
                u = POIKIND.get(t.get('amenity')) or POIKIND.get(t.get('tourism')) or ('shop' if t.get('shop') or t.get('amenity') in ('restaurant', 'cafe', 'bank', 'pharmacy', 'fast_food', 'bar', 'marketplace') else None)
                if u: k = u; known = True; break
        C = q.centroid; inw = bool(works) and any(works[j].contains(C) for j in WT.query(C)); br = min((( RL[j].distance(q) - g.E[j].hw, -g.E[j].rank, j) for j in RT.query(q, predicate='dwithin', distance=26)), default=None); rank = -br[1] if br else 0; gap = br[0] if br else 99; A_ = q.area
        if k is None:
            if inw: k = 'factory' if A_ > 700 else 'shed' if A_ > 110 else 'shop' if gap < 6 and rnd(1) < .5 else 'house'
            elif A_ > 1500: k = 'shed' if rnd(1) < .6 else 'office'
            elif rank >= 5 and gap < 9 and rnd(1) < .78 or rank >= 3 and gap < 4 and rnd(1) < .13: k = 'shop'
            elif A_ > 260 and rnd(2) < .55: k = 'flats'
            else: k = 'house'
        lv = num(T.get('building:levels')); ht = num(T.get('height')); how = 'osm'
        if ht and 2 <= ht <= 120: fl = max(1, round(ht / 3.1))
        elif lv and 1 <= lv <= 40: fl = int(lv); ht = fl * 3.1 + .5
        else:
            how = 'guess'; r = rnd(3)
            if k in ('shed', 'factory'): fl = 1; ht = (4.6 if A_ < 300 else 6.4 if A_ < 900 else 8.2) + r * 1.8
            else:
                top = 1.35 if A_ < 45 else 2.35 if A_ < 110 else 2.9 if A_ < 220 else 3.5 if A_ < 600 else 3.3; top += {'flats': 1.3, 'hotel': 1.6, 'hospital': 1.2, 'shop': .7, 'office': .6}.get(k, 0) + (.5 if rank >= 6 and gap < 12 else 0); fl = 1 + int(r ** 1.15 * top); ht = fl * 3.1 + .5
                if k == 'station' or k == 'fuel': fl = 1; ht = 5
        kinds[k + ('' if known else ' (inferred)')] += 1; heights['from OpenStreetMap' if how == 'osm' else 'inferred'] += 1
        ring = list(q.exterior.coords)[:-1]; ring = ring if Polygon(ring).exterior.is_ccw else ring[::-1]
        holes = [list(h.coords)[:-1] for h in q.interiors if Polygon(h).area > 6]
        front = -1
        if br: # the wall that faces the nearest road
            l = RL[br[2]]; bs = -1e9; L = len(ring)
            for j in range(L):
                u, v = np.array(ring[j]), np.array(ring[(j + 1) % L]); m = (u + v) / 2; w = np.hypot(*(v - u)); d = l.distance(Point(m)); pr = l.interpolate(l.project(Point(m))); nn = np.array([(v - u)[1], -(v - u)[0]]) / (w or 1); to = np.array([pr.x - m[0], pr.y - m[1]]); f = nn @ to / (np.hypot(*to) or 1)
                if w > 2 and f > .35 and f * 6 + min(w, 12) * .4 - d * .5 > bs: bs = f * 6 + min(w, 12) * .4 - d * .5; front = j
        si, sj = math.floor(C.x / SEC), math.floor(C.y / SEC)
        if not (-half / SEC <= si < half / SEC and -half / SEC <= sj < half / SEC): continue
        X0, Z0 = si * SEC, sj * SEC; dm = lambda r: [v for (x, z) in r for v in (round((x - X0) * 10), round((z - Z0) * 10))]
        srcn = {'OpenStreetMap': 0, 'Google Open Buildings': 1, 'Microsoft ML Buildings': 2}.get(a['src'], 0); flags = srcn | (4 if how == 'osm' else 0) | (8 if known else 0) | (16 if T.get('roof:shape') in ('gabled', 'hipped', 'pitched') else 0)
        rec = [KIND[k], fl, round(ht * 10), flags, sd & 65535, front, min(9, int(rank)) if gap < 9 else 0, dm(ring)]
        if holes: rec.append([dm(h) for h in holes])
        sect[(si, sj)]['b'].append(rec); occ.append(q); fate['kept'] += 1; srcs = rep.setdefault('building_sources', {}); srcs[a['src']] = srcs.get(a['src'], 0) + 1
    log('buildings', **fate); rep['building_uses'] = dict(kinds.most_common()); rep['building_heights'] = dict(heights)

    # ---- ground cover, 8 m cells: what grows where, and which cells are taken
    from rasterio.features import rasterize
    from rasterio.transform import from_origin
    CC = 8; M = int(2 * half / CC); tf = from_origin(-half, 0, CC, -CC); tf = __import__('affine').Affine(CC, 0, -half, 0, CC, -half); cov = np.zeros((M, M), np.uint8)
    occG = rasterize([(q, 1) for q in occ], (M, M), transform=tf, all_touched=True, dtype='uint8') if occ else np.zeros((M, M), np.uint8)
    from scipy.ndimage import uniform_filter; dens = uniform_filter(occG.astype(float), 15); cov[dens > .16] = COVER['town']
    order = ['town', 'farm', 'park', 'scrub', 'bare', 'camp', 'wood', 'works', 'rail']
    for k in order:
        S = [(p, COVER[k]) for q, a, p in land if q == k]
        if S: m = rasterize(S, (M, M), transform=tf, dtype='uint8'); cov[(m > 0) & ~((dens > .16) & (k in ('farm', 'scrub')))] = COVER[k]
    if rails: cov[rasterize([(LineString(r['P']).buffer(9), 1) for r in rails], (M, M), transform=tf, dtype='uint8') > 0] = COVER['rail']
    if wt: cov[rasterize([(p, 1) for p in wt], (M, M), transform=tf, dtype='uint8') > 0] = COVER['water']
    cov[occG > 0] |= 64; runs = []; f = cov.ravel(); e_ = np.nonzero(np.diff(f))[0]; st = np.concatenate([[0], e_ + 1]); ln = np.diff(np.concatenate([st, [len(f)]])); v = f[st]; runs = [int(x) for p in zip(v, ln) for x in p]
    log('ground cover', cells=M * M, built_over=f'{100 * float((cov > 63).mean()):.1f}%', **{k: f'{100 * float(((cov & 63) == c).mean()):.1f}%' for k, c in COVER.items() if ((cov & 63) == c).any()})

    # ---- junctions: signals, turns that the data does not allow, lanes
    sig = [Point(x, z) for x, z, T, _ in poi if T.get('highway') == 'traffic_signals']; ban = Counter(); J = []; waysof = defaultdict(list)
    for e in g.E:
        for w in e.ways: waysof[w].append(e)
    want = defaultdict(list)
    for f, v, t, only in src['bans']: want[g.own(v)].append((f, t, only))
    for k in N:
        n = g.nodes[k]; arms = n.get('arms', []); rec = [round(n['x'], 2), round(n['z'], 2), round(n['y'], 2)]; x = {}
        if n.get('island'): x['i'] = round(n['island'], 1)
        if n.get('name'): x['n'] = n['name']
        if n.get('uturn'): x['u'] = 1
        if any(str(m) in g.cuts for m in n['mem']): x['edge'] = 1
        big = [e for e, _ in arms if e.rank >= 5.5]; three = len(arms) > 2
        if three and not n.get('island'):
            if any(p.distance(Point(n['x'], n['z'])) < 26 for p in sig): x['s'] = 1; ban['signals from OpenStreetMap'] += 1
            elif len({e.name or i for i, e in enumerate(big)}) > 1 and sum(.5 if e.one else 1 for e in big) >= 3 and sum(e.rank >= 7 for e in big) >= 2: x['s'] = 2; ban['signals inferred'] += 1
        # Which ways through this junction exist in the data
        if n.get('moves') or k in want:
            G_ = defaultdict(set); ring = {m for m in n['mem'] if n.get('island')}
            for a, b, one in n.get('moves', []):
                G_[a].add(b)
                if not one: G_[b].add(a)
            def reach(s):
                seen = {s}; Q = [s]
                while Q:
                    u = Q.pop()
                    for v in G_[u]:
                        if v not in seen: seen.add(v); Q.append(v)
                return seen
            B = []
            for e, end in arms:
                if e.one and not end: continue
                s = e.b if end else e.a; R_ = reach(s) if not n.get('island') else None
                for f, fe in arms:
                    if f is e or f.one and fe: continue
                    no = R_ is not None and (f.b if fe else f.a) not in R_
                    for wf, wt_, only in want.get(k, []):
                        if wf in e.ways and (wt_ in f.ways) != only: no = True; ban['turn restrictions used'] += 1
                    if no: B += [e.id, f.id]
            if B: x['b'] = B; ban['turns not possible in the data'] += len(B) // 2
        if 'poly' in n: x['p'] = [v for p in n['poly'] for v in (round((p[0] - n['x']) * 10), round((p[1] - n['z']) * 10))]
        J.append(rec + ([x] if x else []))
    log('junction rules', **ban)

    # ---- files
    def enc(P): # centimetres, as differences
        q = np.round(np.asarray(P) * 100).astype(int); d = np.diff(q, axis=0, prepend=[[0, 0]]); return [int(v) for v in d.ravel()]
    roads = []; cl = Counter(); wsrc = Counter(); lsrc = Counter(); ssrc = Counter()
    for e in g.E:
        C = CLS[e.cls]; P = np.array(LineString(e.P).simplify(.06).coords); x = {}
        if e.one: x['o'] = 1
        if e.link: x['l'] = 1
        if e.off: x['x'] = 1
        if e.ref: x['r'] = e.ref
        if e.mr: x['m'] = e.mr
        if C.get('kerb') or e.cls == 'residential' and e.hw > 3.3: x['k'] = [round(e.kl, 1), round(e.kr, 1)]
        if e.decks: x['d'] = [[round(a, 1), round(b, 1), lay, round(H, 1)] for a, b, lay, H, _ in e.decks]
        if e.limits: x['q'] = e.limits
        if e.surface in ('unpaved', 'dirt', 'gravel', 'ground', 'earth'): x['u'] = 1
        x['w'] = [int(w.split('/')[-1]) if w.split('/')[-1].isdigit() else 0 for w in e.ways[:4]]; x['i'] = (e.src != 'class') * 1 + (e.lanes_src == 'osm') * 2 + (e.speed_src == 'osm') * 4
        y = np.round(e.h * 100).astype(int); roads.append([list(CLS).index(e.cls), nid[g.own(e.a)], nid[g.own(e.b)], name(e), round(e.hw * 100), e.lanes, e.speed, round(e.ta * 100), round(e.tb * 100), enc(P), [int(v) for v in np.diff(y, prepend=0)], x])
        cl[e.cls + ('_link' if e.link else '')] += e.len / 1000; wsrc[e.src] += e.len / 1000; lsrc[e.lanes_src] += e.len / 1000; ssrc[e.speed_src] += e.len / 1000
    rep['road_km'] = {k: round(v, 1) for k, v in cl.most_common()}; rep['road_width_from_km'] = {k: round(v, 1) for k, v in wsrc.items()}; rep['lanes_from_km'] = {k: round(v, 1) for k, v in lsrc.items()}; rep['speed_from_km'] = {k: round(v, 1) for k, v in ssrc.items()}
    marks = []
    for m in conf['landmarks']:
        p = None
        if m.get('osm'):
            n = next((n for n in g.nodes.values() if m['osm'] in n.get('ways', [])), None); p = (n['x'], n['z']) if n else None
        elif m.get('junction'):
            x, z = frame.xz(*m['near']); c = [(math.hypot(n['x'] - x, n['z'] - z), n) for n in g.nodes.values() if set(m['junction']) <= {e.name for e, _ in n.get('arms', [])}]; n = min(c, key=lambda q: q[0])[1] if c and min(c, key=lambda q: q[0])[0] < 250 else None; p = (n['x'], n['z']) if n else None
            if n: n['name'] = m['name']
        elif m.get('find'):
            c = [(a, q.representative_point()) for a, q in water if a['tags'].get('name') == m['find']] + [(a, q.centroid) for _, a, q in land if a['tags'].get('name') == m['find']] + [(0, Point(x, z)) for x, z, T, _ in poi if T.get('name') == m['find']]; p = (c[0][1].x, c[0][1].y) if c else None
        if p and abs(p[0]) < half and abs(p[1]) < half: lon, lat = frame.lonlat(*p); marks.append({'id': m['id'], 'name': m['name'], 'x': round(p[0], 1), 'z': round(p[1], 1), 'lat': round(lat, 6), 'lon': round(lon, 6), 'basis': m['basis'], **({'model': m['model']} if m.get('model') else {})})
        else: rep.setdefault('landmarks_not_placed', []).append(f"{m['name']}: {m['basis']}")
    out = o.out; os.makedirs(os.path.join(out, 's'), exist_ok=True); size = {}; sums = {}
    def put(n, d):
        t = json.dumps(d, separators=(',', ':'), ensure_ascii=False, default=lambda v: v.item()); open(os.path.join(out, n), 'w', encoding='utf8').write(t); size[n] = len(t.encode()); sums[n] = hashlib.md5(t.encode()).hexdigest()
    for (i, j), d in sorted(sect.items()): put(f's/{i}_{j}.json', d)
    for f in os.listdir(os.path.join(out, 's')): # sectors of an earlier run that this one does not have
        if f'{"s/" + f}' not in size and f.endswith('.json'): os.remove(os.path.join(out, 's', f))
    put('roads.json', {'classes': list(CLS), 'names': names, 'nodes': J, 'roads': roads})
    i8 = lambda a: [int(v) for v in np.diff(np.round(a).astype(int).ravel(), prepend=0)]
    put('land.json', {'grid': {'n': dem.g.shape[0], 'cell': dem.cell, 'x0': -dem.h, 'dm': i8((dem.g - dem.zero) * 10)}, 'far': {'n': dem.far.shape[0], 'cell': 480, 'x0': -dem.farh, 'dm': i8((dem.far - dem.zero) * 10)}, 'cover': {'n': M, 'cell': CC, 'x0': -half, 'names': list(COVER), 'rle': runs},
        'water': [{'n': a['tags'].get('name', ''), 'y': round(float(np.percentile(dem(*np.array(p.exterior.coords).T), 10)) - .7, 2), 'p': enc(p.simplify(.8).exterior.coords)} for a, p in water if p.area > 90 and p.intersects(box(-half, -half, half, half))],
        'streams': [enc(l.simplify(1).coords) for w in src['ways'] if w['tags'].get('waterway') and w['tags']['waterway'] not in ('weir', 'dam') and len(w['nodes']) > 1 and (l := LineString(frame.line([(n[1], n[2]) for n in w['nodes']]))).intersects(box(-half, -half, half, half))],
        'rails': [{'p': enc(r['Q']), 'y': [round(float(v) * 100) for v in r['y']], 'b': int(r['tags'].get('bridge', 'no') != 'no')} for r in rails], 'trees': [round(v) for x, z, T, _ in poi if T.get('natural') == 'tree' for v in (x, z)]})
    places = [{'n': T['name'], 'k': T.get('amenity') or T.get('tourism') or ('shop' if T.get('shop') else ''), 'x': round(x), 'z': round(z)} for x, z, T, _ in poi if T.get('name') and (T.get('amenity') in ('police', 'hospital', 'bus_station', 'fire_station', 'post_office', 'marketplace', 'college', 'school', 'fuel') or T.get('railway') == 'station')]
    idx = {'format': 1, 'id': conf['id'], 'name': conf['name'], 'area': o.area, 'made': time.strftime('%Y-%m-%d'), 'frame': {**frame.info(), 'zero': round(dem.zero, 2)}, 'half': half, 'sector': SEC, 'langs': conf['langs'], 'sectors': {f'{i}_{j}': len(d['b']) for (i, j), d in sorted(sect.items())}, 'landmarks': marks, 'places': places, 'sites': sites, 'kinds': list(KIND),
        'credits': ['Map data © OpenStreetMap contributors, ODbL 1.0 (openstreetmap.org/copyright)', 'Overture Maps Foundation (overturemaps.org), ODbL 1.0', 'Building outlines: OpenStreetMap, Google Open Buildings, Microsoft ML Buildings, through Overture Maps, ODbL 1.0', 'Elevation: Copernicus DEM GLO-30, © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA. All rights reserved']}
    idx['stamp'] = hashlib.md5(''.join(f'{k}{sums[k]}' for k in sorted(sums)).encode()).hexdigest()[:8]; put('index.json', idx); rep['files'] = {'count': len(size), 'total_MB': round(sum(size.values()) / 1e6, 2), 'roads_MB': round(size['roads.json'] / 1e6, 2), 'land_MB': round(size['land.json'] / 1e6, 2), 'largest_sector_KB': round(max((v for k, v in size.items() if k.startswith('s/')), default=0) / 1e3)}
    log('files', **rep['files'])
    import validate; rep['checks'] = validate.run(g, frame, dem, rails, src, half, occ, log); rep['inputs'] = src['files']; put('report.json', rep)


if __name__ == '__main__': main()
