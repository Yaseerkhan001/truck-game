"""Checks of a finished import. Every line is measured on the result, against the source"""
import math
from collections import defaultdict
import numpy as np
from shapely.geometry import LineString, Point, Polygon, box
from shapely.strtree import STRtree
from pyproj import Geod
from roads import CLS, cum, at, part


def run(g, frame, dem, rails, src, half, buildings, log):
    R = {}; geod = Geod(ellps='WGS84')
    # Scale: lengths in the game against lengths on the ellipsoid
    a = b = 0; worst = 0
    for w in src['ways']:
        if 'highway' not in w['tags']: continue
        P = [(n[1], n[2]) for n in w['nodes']]; X = frame.line(P)
        if max(abs(v) for p in X for v in p) > half: continue
        l = geod.line_length([p[0] for p in P], [p[1] for p in P]); m = sum(math.dist(p, q) for p, q in zip(X, X[1:])); a += l; b += m
    R['scale'] = {'source_km': round(a / 1000, 2), 'game_km': round(b / 1000, 2), 'error_percent': round(100 * (b / a - 1), 4)}
    # Position: there and back again
    e = max(math.dist(p, frame.xz(*frame.lonlat(*p))) for p in [(0, 0), (half, half), (-half, half), (half, -half)]); R['round_trip_mm'] = round(e * 1000, 3)
    # Alignment: every road of the game lies on a centre line of the source
    L = [LineString(frame.line([(n[1], n[2]) for n in w['nodes']])) for w in src['ways'] if 'highway' in w['tags']]; T = STRtree(L); off = []
    for r in g.E:
        for p in at(r.P, cum(r.P), np.linspace(0, r.len, 4)): off.append(Point(p).distance(L[T.nearest(Point(p))]))
    R['distance_from_source_line_m'] = {'mean': round(float(np.mean(off)), 4), 'worst': round(float(max(off)), 3), 'moved_over_to_make_room': g.moved}
    # Strips that lie over each other outside junctions
    S = [LineString(part(r.P, r.ta, r.len - r.tb)).buffer(r.hw - .05, cap_style='flat') if r.len - r.ta - r.tb > 1 else None for r in g.E]; I = [i for i, s in enumerate(S) if s is not None]; TT = STRtree([S[i] for i in I]); over = 0; area = 0; list_ = []
    for k, i in enumerate(I):
        for m in TT.query(S[i], predicate='intersects'):
            if m <= k: continue
            j = I[m]; q = S[i].intersection(S[j]); up = any(d[3] for d in g.E[i].decks + g.E[j].decks)
            if q.area > 3 and not up: over += 1; area += q.area; c = q.centroid; list_.append((round(q.area), round(c.x), round(c.y)))
    R['roads_over_each_other'] = {'pairs': over, 'square_metres': round(area), 'worst': sorted(list_, reverse=True)[:6]}
    # Each road must touch its junction surface
    gap = []; ar = g.arms()
    for k, A in ar.items():
        n = g.nodes[k]
        if 'poly' not in n: continue
        p = Polygon(n['poly'])
        for e, end in A: q = at(e.P, cum(e.P), e.len - e.tb if end else e.ta); gap.append(p.distance(Point(q)))
    R['gap_road_to_junction_m'] = {'mean': round(float(np.mean(gap)), 3), 'over_half_a_metre': int(sum(v > .5 for v in gap)), 'of': len(gap)}
    hs = [abs((e.h[-1] if end else e.h[0]) - g.nodes[k]['y']) for k, A in ar.items() for e, end in A]; R['height_step_at_junction_m'] = round(float(max(hs)), 4)
    R['roads_in_drivable_network_percent'] = round(100 * sum(e.len for e in g.E if not e.off) / sum(e.len for e in g.E), 2)
    # Buildings on roads
    BT = STRtree(buildings) if buildings else None; bad = 0
    if BT: bad = sum(1 for s in S if s is not None for j in BT.query(s, predicate='intersects') if buildings[j].intersection(s).area > 1)
    R['buildings_on_roads'] = bad
    # Bridges: room under the deck
    room = []
    for e in g.E:
        D = cum(e.P)
        for s0, s1, lay, H, what in e.decks:
            if H <= 0: continue
            c = (s0 + s1) / 2; y = float(np.interp(c, np.linspace(e.ta, e.len - e.tb, len(e.h)), e.h)); room.append((round(y - float(dem(*at(e.P, D, c))), 1), what))
    R['crossings'] = {'notes': g.cross_notes, 'room_under_bridges': g.clear}; R['bridges'] = {'raised': len(room), 'lowest_deck_above_ground_m': min((r[0] for r in room), default=None)}
    R['steepest_road_percent'] = round(100 * float(g.steep[0][0]), 1); R['road_km_over_8_percent'] = round(sum(e.len for q, e in g.steep if q > .08) / 1000, 2)
    # Lorry access: how much of the network has room for a 2.6 m wide lorry and one oncoming car
    main = [e for e in g.E if not e.off]; R['lorry_can_pass_km'] = round(sum(e.len for e in main if e.hw >= (2.2 if e.one else 2.6)) / 1000, 1); R['drivable_km'] = round(sum(e.len for e in main) / 1000, 1)
    log('checks', **{k: v for k, v in R.items()}); return R
