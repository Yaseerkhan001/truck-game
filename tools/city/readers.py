"""Readers. Every source ends in one form, the form of OpenStreetMap itself:
  ways    [{id, nodes: [(node id, lon, lat), ...], tags}]   roads and railways, joined where node ids are shared
  points  [{id, lon, lat, tags}]                            signals, places
  areas   [{id, rings: [outer, hole, ...], tags, src}]      buildings, land use, water
  bans    [(from way, via node, to way, only)]              turn restrictions
"""
import json, os
from collections import Counter

ROAD = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'industrial'}
ROAD |= {k + '_link' for k in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary')}
AREA = ('building', 'landuse', 'natural', 'water', 'leisure', 'amenity', 'military')
KEEP = ('amenity', 'shop', 'tourism', 'office', 'man_made', 'craft', 'railway', 'healthcare', 'place')


def empty():
    return {'ways': [], 'points': [], 'areas': [], 'bans': [], 'notes': Counter(), 'files': []}


def join(sets):
    out = empty()
    for s in sets:
        for k in ('ways', 'points', 'areas', 'bans', 'files'):
            out[k] += s[k]
        out['notes'] += s['notes']
    return out


def _sort(out, kind, i, tags, nodes=None, rings=None, src='OpenStreetMap'):
    """Put one OpenStreetMap object where it belongs"""
    if nodes and (tags.get('highway') in ROAD or tags.get('railway') == 'rail' or tags.get('waterway')) and tags.get('area') != 'yes':
        out['ways'].append({'id': i, 'nodes': nodes, 'tags': tags}); return
    if rings is None and nodes and len(nodes) > 3 and nodes[0][0] == nodes[-1][0]:
        rings = [[(a[1], a[2]) for a in nodes]]
    if rings and any(k in tags for k in AREA):
        out['areas'].append({'id': i, 'rings': rings, 'tags': tags, 'src': src})


def restriction(out, tags, members):
    kind = tags.get('restriction', '')
    if not kind.startswith(('no_', 'only_')) or 'hgv' in tags.get('except', ''):
        return
    f = [m for m in members if m[2] == 'from']; v = [m for m in members if m[2] == 'via' and m[0] == 'n']; t = [m for m in members if m[2] == 'to']
    for a in f:
        for b in t:
            if v: out['bans'].append((f'way/{a[1]}', v[0][1], f'way/{b[1]}', kind.startswith('only_')))


def rings_of(ways):
    """Chain open ways of a multipolygon into closed rings"""
    left = [list(w) for w in ways if len(w) > 1]; out = []
    while left:
        r = left.pop()
        while r[0][0] != r[-1][0]:
            k = next((i for i, w in enumerate(left) if r[-1][0] in (w[0][0], w[-1][0])), None)
            if k is None: break
            w = left.pop(k); r += (w if w[0][0] == r[-1][0] else w[::-1])[1:]
        if r[0][0] == r[-1][0] and len(r) > 3: out.append([(a[1], a[2]) for a in r])
    return out


def _osm(nodes, ways, rels):
    out = empty()
    for i, (lon, lat, tags) in nodes.items():
        if tags.get('highway') in ('traffic_signals', 'mini_roundabout') or any(k in tags for k in KEEP):
            out['points'].append({'id': f'node/{i}', 'lon': lon, 'lat': lat, 'tags': tags})
    at = lambda refs: [(r, nodes[r][0], nodes[r][1]) for r in refs if r in nodes]
    for i, (refs, tags) in ways.items():
        if tags: _sort(out, 'way', f'way/{i}', tags, at(refs))
    for i, (members, tags) in rels.items():
        if tags.get('type') == 'restriction': restriction(out, tags, members)
        if tags.get('type') == 'multipolygon' and any(k in tags for k in AREA):
            outer = rings_of([at(ways[m[1]][0]) for m in members if m[0] == 'w' and m[2] != 'inner' and m[1] in ways])
            inner = rings_of([at(ways[m[1]][0]) for m in members if m[0] == 'w' and m[2] == 'inner' and m[1] in ways])
            for k, o in enumerate(outer): _sort(out, 'relation', f'relation/{i}' + (f'.{k}' if k else ''), tags, rings=[o] + (inner if len(outer) == 1 else [h for h in inner if _in(h[0], o)]))
    return out


def _in(p, ring):
    c = False; j = len(ring) - 1
    for i in range(len(ring)):
        a, b = ring[i], ring[j]; j = i
        if (a[1] > p[1]) != (b[1] > p[1]) and p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]: c = not c
    return c


def osm_xml(path):
    """.osm files, as JOSM, osmium or the Overpass API write them"""
    import xml.etree.ElementTree as E
    N, W, R = {}, {}, {}
    for _, e in E.iterparse(path):
        if e.tag not in ('node', 'way', 'relation'): continue
        T = {t.get('k'): t.get('v') for t in e.findall('tag')}; i = int(e.get('id'))
        if e.tag == 'node': N[i] = (float(e.get('lon')), float(e.get('lat')), T)
        elif e.tag == 'way': W[i] = ([int(n.get('ref')) for n in e.findall('nd')], T)
        else: R[i] = ([(m.get('type')[0], int(m.get('ref')), m.get('role')) for m in e.findall('member')], T)
        e.clear()
    return _osm(N, W, R)


def osm_pbf(path, bbox=None):
    """.osm.pbf files. Needs: pip install osmium"""
    import osmium
    N, W, R = {}, {}, {}
    inside = lambda lon, lat: bbox is None or bbox[0] - .02 < lon < bbox[2] + .02 and bbox[1] - .02 < lat < bbox[3] + .02
    class H(osmium.SimpleHandler):
        def node(self, n):
            if inside(n.location.lon, n.location.lat): N[n.id] = (n.location.lon, n.location.lat, {t.k: t.v for t in n.tags})
        def way(self, w):
            refs = [n.ref for n in w.nodes]
            if any(r in N for r in refs): W[w.id] = (refs, {t.k: t.v for t in w.tags})
        def relation(self, r): R[r.id] = ([(m.type, m.ref, m.role) for m in r.members], {t.k: t.v for t in r.tags})
    H().apply_file(path)
    return _osm(N, W, R)


def geojson(path):
    """GeoJSON with OpenStreetMap tags as properties. Lines join where they have exactly the same point"""
    out = empty()
    for q, f in enumerate(json.load(open(path, encoding='utf8'))['features']):
        P = f.get('properties') or {}; T = {k: str(v) for k, v in {**P, **(P.get('tags') or {} if isinstance(P.get('tags'), dict) else {})}.items() if v is not None and not isinstance(v, (dict, list))}
        g = f['geometry']; t, c = g['type'], g['coordinates']; i = str(f.get('id') or T.get('@id') or T.get('id') or f'feature/{q}')
        nid = lambda p: f'{p[0]:.7f},{p[1]:.7f}'
        if t == 'Point': out['points'].append({'id': i, 'lon': c[0], 'lat': c[1], 'tags': T})
        for l in [c] if t == 'LineString' else c if t == 'MultiLineString' else []: _sort(out, 'way', i, T, [(nid(p), p[0], p[1]) for p in l])
        for l in [c] if t == 'Polygon' else c if t == 'MultiPolygon' else []:
            if T.get('highway') in ROAD: _sort(out, 'way', i, T, [(nid(p), p[0], p[1]) for p in l[0]])
            else: _sort(out, 'way', i, T, rings=[[(p[0], p[1]) for p in r] for r in l], src=T.get('source', 'OpenStreetMap'))
    return out


def overture(folder):
    """The parquet files that fetch.py writes: Overture Maps (made from OpenStreetMap and open building outlines), and the
    OpenStreetMap tags of the same roads from the Humanitarian OpenStreetMap Team exports"""
    import pyarrow.parquet as pq, shapely, shapely.wkb as wkb
    from shapely.ops import substring
    rd = lambda n: pq.read_table(os.path.join(folder, n)).to_pylist() if os.path.exists(os.path.join(folder, n)) else []
    out = empty(); raw = {}
    for r in rd('hot_roads.parquet'):
        g = wkb.loads(r['geom']); raw[r['id']] = {k: r[k] for k in ('name', 'surface', 'width', 'lanes', 'oneway', 'bridge', 'layer') if r.get(k)}
        if g.geom_type == 'Point' and r['highway'] in ('traffic_signals', 'mini_roundabout'): out['points'].append({'id': r['id'], 'lon': g.x, 'lat': g.y, 'tags': {'highway': r['highway'], 'name': r['name'] or ''}})
        if g.geom_type == 'Polygon' and r['oneway'] != 'no': raw[r['id']]['ring'] = '1'
    for s in rd('raw_segment.parquet'):
        src = next((q for q in s['sources'] if q['property'] == ''), s['sources'][0])
        if src['dataset'] != 'OpenStreetMap': out['notes']['road not from OpenStreetMap, left out'] += 1; continue
        way = 'way/' + src['record_id'][1:].split('@')[0]; c = s['class']; rail = s['subtype'] == 'rail'
        if not rail and c not in ROAD: out['notes'][f'not for lorries or cars: {c}'] += 1; continue
        T = dict(raw.get(way, {})); out['notes']['road with raw OpenStreetMap tags' if T else 'road without raw tags'] += 0 if rail else 1
        if rail: T['railway'] = 'rail'
        else: T['highway'] = c + ('_link' if s['subclass'] == 'link' else '')
        if (s['names'] or {}).get('primary'): T['name'] = s['names']['primary']; T.update({f'name:{k}': v for k, v in (s['names'].get('common') or []) if k in ('en', 'kn', 'mr', 'hi')})
        for q in s['routes'] or []:
            if q.get('ref'): n = q.get('network') or ''; T['ref'] = ('NH ' if 'NH' in n else 'SH ' if 'SH' in n else '') + q['ref']; break
        for a in s['access_restrictions'] or []:
            w = a['when'] or {}
            if a['access_type'] == 'denied' and w.get('heading') == 'backward' and not w.get('mode'): T['oneway'] = 'yes'
            if a['access_type'] == 'denied' and w.get('heading') == 'forward' and not w.get('mode'): T['oneway'] = '-1'
            if a['access_type'] == 'denied' and not w.get('heading') and not w.get('mode') and not w.get('vehicle'): T['access'] = 'private'
            if a['access_type'] == 'denied' and 'hgv' in (w.get('mode') or []): T['hgv'] = 'no'
            for v in w.get('vehicle') or []:
                if v.get('dimension') in ('height', 'weight', 'length') and v.get('comparison', '').startswith('greater'): T['max' + v['dimension']] = str(v['value'])
        for v in s['speed_limits'] or []:
            if v['max_speed'] and not v['between']: T['maxspeed'] = str(v['max_speed']['value'])
        for v in s['width_rules'] or []:
            if not v['between']: T['width'] = str(v['value'])
        for v in s['road_surface'] or []:
            if not v['between'] and v['value'] != 'unknown': T.setdefault('surface', v['value'])
        g = wkb.loads(s['geometry']); P = list(g.coords); L = g.length; at = {}
        D = [0.0]
        for a, b in zip(P, P[1:]): D.append(D[-1] + ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .5)
        for k in s['connectors'] or []:
            d = k['at'] * D[-1]; j = min(range(len(D)), key=lambda i: abs(D[i] - d)); at[j] = k['connector_id']
        nodes = [(at.get(j, f"{s['id'][:13]}:{j}"), p[0], p[1]) for j, p in enumerate(P)]
        # Bridges and tunnels that cover a part of a segment: cut it there
        flag = []
        for f in (s['road_flags'] or []) + (s['rail_flags'] or []):
            for v in f['values']:
                if v in ('is_bridge', 'is_tunnel'): flag.append((*(f['between'] or [0, 1]), v[3:]))
        lev = [(*(v['between'] or [0, 1]), v['value']) for v in s['level_rules'] or []]
        cut = sorted({0, 1, *[x for f in flag + lev for x in f[:2]]}); cuts = [min(range(len(D)), key=lambda i: abs(D[i] - c * D[-1])) for c in cut]
        for (a, b), (i, j) in zip(zip(cut, cut[1:]), zip(cuts, cuts[1:])):
            if j <= i: continue
            m = (a + b) / 2; t = dict(T); t.pop('bridge', 0); t.pop('layer', 0)
            for f in flag:
                if f[0] <= m <= f[1]: t[f[2]] = 'yes'
            for f in lev:
                if f[0] <= m <= f[1]: t['layer'] = str(f[2])
            out['ways'].append({'id': way, 'nodes': nodes[i:j + 1], 'tags': t})
    for r in rd('hot_points_of_interest.parquet'):
        c = wkb.loads(r['geom']).centroid; out['points'].append({'id': r['id'], 'lon': c.x, 'lat': c.y, 'tags': {k: r[k] for k in ('name', 'amenity', 'man_made', 'shop', 'tourism') if r.get(k)}})
    osm = {r['id']: r for r in rd('hot_buildings.parquet')}
    poly = lambda g: [[(p[0], p[1]) for p in r.coords] for r in (g.exterior, *g.interiors)]
    def area(g, **k):
        for n, p in enumerate([g] if g.geom_type == 'Polygon' else g.geoms if g.geom_type == 'MultiPolygon' else []): out['areas'].append({**k, 'id': k['id'] + (f'.{n}' if n else ''), 'rings': poly(p)})
    for b in rd('raw_building.parquet'):
        if b['is_underground']: continue
        q = b['sources'][0]; T = {'building': b['class'] or b['subtype'] or 'yes'}; i = b['id'][:13]
        if q['dataset'] == 'OpenStreetMap':
            i = ('way/' if q['record_id'][0] == 'w' else 'relation/') + q['record_id'][1:].split('@')[0]; h = osm.get(i)
            if h: T.update({k: v for k, v in (('building', h['building']), ('building:levels', h['building_levels']), ('name', h['name']), ('office', h['office'])) if v})
        if b['num_floors']: T['building:levels'] = str(b['num_floors'])
        if b['height']: T['height'] = str(b['height'])
        if b['roof_shape']: T['roof:shape'] = b['roof_shape']
        if (b['names'] or {}).get('primary'): T['name'] = b['names']['primary']
        area(wkb.loads(b['geometry']), id=i, tags=T, src=q['dataset'])
    for n, key in (('raw_land_use', 'landuse'), ('raw_land', 'natural'), ('raw_water', 'water')):
        for a in rd(n + '.parquet'):
            g = wkb.loads(a['geometry']); T = {key: a['class']}
            if (a['names'] or {}).get('primary'): T['name'] = a['names']['primary']
            if g.geom_type == 'LineString' and key == 'water': out['ways'].append({'id': a['id'][:13], 'nodes': [(f"{a['id'][:13]}:{j}", p[0], p[1]) for j, p in enumerate(g.coords)], 'tags': {'waterway': a['class'], **{k: v for k, v in T.items() if k == 'name'}}})
            elif g.geom_type == 'Point' and a['class'] == 'tree': out['points'].append({'id': a['id'][:13], 'lon': g.x, 'lat': g.y, 'tags': {'natural': 'tree'}})
            else: area(g, id=a['id'][:13], tags=T, src='OpenStreetMap')
    return out


def read(path, bbox=None):
    low = path.lower()
    f = (lambda p: osm_pbf(p, bbox)) if low.endswith('.pbf') else osm_xml if low.endswith(('.osm', '.xml')) else geojson if low.endswith(('.geojson', '.json')) else overture if os.path.isdir(path) else None
    if not f: raise SystemExit(f'Cannot read {path}: give a folder from fetch.py, .osm.pbf, .osm, .xml or .geojson')
    s = f(path); s['files'] = [os.path.basename(path.rstrip('/'))]; return s
