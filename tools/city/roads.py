"""The road graph: real centre lines and shared OpenStreetMap nodes in, roads and junctions that can be built and driven out.
Nothing is drawn by hand here: a line is only cut, joined at a shared node, or shortened where a junction begins."""
import math, json, os, heapq
from collections import defaultdict, Counter
import numpy as np
from shapely.geometry import LineString, Point, Polygon, MultiPolygon, box
from shapely.ops import unary_union, polygonize
from shapely.strtree import STRtree
from scipy.ndimage import gaussian_filter1d

CLS = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'classes.json')))
num = lambda s, d=None: float(m) if (m := ''.join(c for c in str(s or '').split(';')[0].split('|')[0] if c in '0123456789.')) and m != '.' else d


def cum(P):
    return np.concatenate([[0], np.cumsum(np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1])))])


def part(P, a, b):
    """The piece of a line between two distances"""
    D = cum(P); a, b = max(0, a), min(D[-1], b); at = lambda s: (np.interp(s, D, P[:, 0]), np.interp(s, D, P[:, 1]))
    return np.array([at(a), *P[(D > a + 1e-6) & (D < b - 1e-6)], at(b)])


def at(P, D, s):
    s = np.clip(s, 0, D[-1]); return np.stack([np.interp(s, D, P[:, 0]), np.interp(s, D, P[:, 1])], -1)


class Edge:
    """One stretch of road between two nodes"""
    __slots__ = ('P', 'a', 'b', 'cls', 'link', 'one', 'name', 'names', 'ref', 'ways', 'hw', 'src', 'decks', 'speed', 'speed_src', 'lanes', 'lanes_src', 'surface', 'limits', 'len', 'ta', 'tb', 'ring', 'id', 'paint', 'kl', 'kr', 'mr', 'h', 'off', 'private', 'fix')

    def __init__(s, P, a, b, T, way):
        h = T['highway']; s.P = np.array(P, float); s.a, s.b = a, b; s.link = h.endswith('_link'); s.cls = h[:-5] if s.link else h; s.cls = s.cls if s.cls in CLS else 'residential'; C = CLS[s.cls]; o = T.get('oneway') or ''
        s.one = o in ('yes', '1', 'true', '-1') or s.cls == 'motorway' or T.get('junction') == 'roundabout' or T.get('ring') == '1'
        if o == '-1': s.P = s.P[::-1]; s.a, s.b = b, a
        s.name = T.get('name') or None; s.names = {k[5:]: v for k, v in T.items() if k.startswith('name:')}; s.ref = T.get('ref') or None; s.ways = [way]; s.fix = False; s.surface = T.get('surface'); s.private = T.get('access') in ('no', 'private')
        k = CLS['link'] if s.link else C; w = num(T.get('width')); n = num(T.get('lanes')); s.lanes_src = 'osm' if n else 'default'; s.lanes = int(n) if n and 1 <= n <= 8 else k['lanes1'] if s.one else 2
        if w and 2.5 <= w <= 40: s.hw, s.src = w / 2, 'osm width'
        elif n and 1 <= n <= 8 and not (n == 1 and not s.one): s.hw, s.src = max(n * CLS['lane_width'] + (.6 if s.cls in ('trunk', 'primary', 'secondary') else 0), 4.4 if s.one else 5) / 2, 'osm lanes'
        else: s.hw, s.src = (k['one'] if s.one else k['two']) / 2, 'class'
        if s.one and not s.link and s.lanes_src == 'osm' and s.lanes >= 4 and s.cls in ('primary', 'secondary', 'tertiary'): s.lanes //= 2; s.hw /= 2 # one carriageway of a pair, tagged with the lanes of both
        v = num(T.get('maxspeed')); s.speed_src = 'osm' if v and 10 <= v <= 120 else 'default'; s.speed = int(v) if s.speed_src == 'osm' else min(C['speed'], k['speed'])
        s.limits = {q: num(T[t]) for q, t in (('height', 'maxheight'), ('weight', 'maxweight'), ('maxLen', 'maxlength')) if num(T.get(t))}
        if T.get('hgv') in ('no', 'private') or T.get('goods') == 'no': s.limits['noTrucks'] = 1
        s.len = cum(s.P)[-1]; lay = int(num(T.get('layer'), 0) * (-1 if str(T.get('layer', '')).startswith('-') else 1)); s.decks = []
        if T.get('bridge', 'no') != 'no': s.decks = [(0., s.len, max(1, lay))]
        elif T.get('tunnel', 'no') != 'no': s.decks = [(0., s.len, min(-1, lay))]
        s.ta = s.tb = 0.; s.ring = T.get('junction') == 'roundabout' or T.get('ring') == '1'; s.off = False; s.h = None

    @property
    def rank(s): return CLS[s.cls]['rank'] - (.5 if s.link else 0)

    def flip(s):
        s.P = s.P[::-1]; s.a, s.b = s.b, s.a; s.decks = [(s.len - b, s.len - a, l) for a, b, l in s.decks][::-1]


class Graph:
    def __init__(g, src, frame, half, log):
        g.E = []; g.half = half; g.log = log; g.pos = {}; g.frame = frame; use = Counter(); W = []; lim = half - 30
        for w in src['ways']:
            if 'highway' not in w['tags']: continue
            X = frame.line([(n[1], n[2]) for n in w['nodes']])
            if all(abs(x) > lim or abs(z) > lim for x, z in X) and not LineString(X).intersects(box(-lim, -lim, lim, lim)): continue
            ids = [n[0] for n in w['nodes']]; W.append((w, ids, X))
            for i, n in enumerate(ids): use[n] += 2 if i in (0, len(ids) - 1) else 1
        g.raw_nodes = len(use); g.cuts = {}; B = box(-lim, -lim, lim, lim)
        for w, ids, X in W:
            i = 0
            for j in range(1, len(ids)):
                if use[ids[j]] < 2 and j < len(ids) - 1: continue
                P, I = X[i:j + 1], (ids[i], ids[j]); i = j
                l = LineString(P)
                if l.length < .05: continue
                if not l.within(B): # cut at the edge of the map
                    c = l.intersection(B)
                    for m in ([c] if c.geom_type == 'LineString' else getattr(c, 'geoms', [])):
                        if m.geom_type != 'LineString' or m.length < 8: continue
                        Q = list(m.coords); a = I[0] if math.dist(Q[0], P[0]) < .01 else g.edge_node(Q[0]); b = I[1] if math.dist(Q[-1], P[-1]) < .01 else g.edge_node(Q[-1]); g.put(Q, a, b, w)
                else: g.put(P, *I, w)
        log('roads read', ways=len(W), pieces=len(g.E), km=round(sum(e.len for e in g.E) / 1000, 1))

    def edge_node(g, p):
        k = f'cut{len(g.cuts)}'; g.cuts[k] = p; return k

    def put(g, P, a, b, w):
        e = Edge(P, a, b, w['tags'], w['id'])
        if e.private: return
        g.E.append(e); g.pos.setdefault(e.a, tuple(e.P[0])); g.pos.setdefault(e.b, tuple(e.P[-1]))

    def adj(g):
        A = defaultdict(list)
        for e in g.E: A[e.a].append((e, 0)); A[e.b].append((e, 1))
        return A

    def tidy(g):
        """Join pieces that are one road: two ends at a node that nothing else uses"""
        A = g.adj(); n = 0
        for k in list(A):
            L = A[k]
            if len(L) != 2 or L[0][0] is L[1][0] or str(k) in g.cuts or k in g.keep: continue
            (p, pe), (q, qe) = L
            if p.cls != q.cls or p.link != q.link or p.one != q.one or p.ring or q.ring or abs(p.hw - q.hw) > .6 or p.speed != q.speed or p.limits != q.limits or (p.name and q.name and p.name != q.name) or p.len + q.len > 2600: continue
            if p.one and pe == qe: continue
            if pe == 0 and (p.one or qe == 1): p, q, pe, qe = q, p, qe, pe
            if not p.one:
                if pe == 0: p.flip()
                if qe == 1: q.flip()
            if p.b != k or q.a != k: continue
            if p.b == p.a or q.a == q.b or p.a == q.b: continue
            long = p if p.len >= q.len else q
            if not (p.name and q.name): # a nameless piece takes a name only when most of the road has it
                big = (p if p.name else q); p.name, p.names = (big.name, big.names) if big.name and big.len > .5 * (p.len + q.len) else (None, {})
            p.ref = p.ref or q.ref; p.hw = long.hw; p.src = long.src; p.lanes = long.lanes; p.lanes_src = long.lanes_src; p.surface = p.surface or q.surface; p.ways += [w for w in q.ways if w not in p.ways]
            for a, b, l in q.decks:
                if p.decks and p.decks[-1][1] > p.len + a - 1 and p.decks[-1][2] == l: p.decks[-1] = (p.decks[-1][0], p.len + b, l)
                else: p.decks.append((p.len + a, p.len + b, l))
            p.P = np.vstack([p.P, q.P[1:]]); p.len += q.len; A[q.b] = [(p, 1) if (e is q and s == 1) else (e, s) for e, s in A[q.b]]; p.b = q.b; q.len = -1; del A[k]; n += 1
        g.E = [e for e in g.E if e.len >= 0]; g.log('joined at plain nodes', joined=n, roads=len(g.E))

    def rings(g):
        """Roundabouts: small closed rings of one-way road become one junction with an island"""
        g.nodes = {}; g.owner = {}; g.keep = set(); g.inner = defaultdict(list); one = [e for e in g.E if e.one and e.len < 260]; done = 0; small = []
        for p in polygonize([LineString(e.P) for e in one]):
            c, per = p.centroid, p.exterior.length; R = math.sqrt(p.area / math.pi)
            if not (4 * math.pi * p.area / per ** 2 > .72 and 3.5 < R < 34): continue
            r = p.exterior; L = [e for e in one if r.distance(Point(e.P[len(e.P) // 2])) < .3 and r.distance(Point(at(e.P, cum(e.P), e.len / 2))) < .6 and r.distance(Point(e.P[0])) < .1 and r.distance(Point(e.P[-1])) < .1]
            if sum(e.len for e in L) < .9 * per: continue
            k = f'ring{done}'; done += 1; mem = {e.a for e in L} | {e.b for e in L}; w = L[0].hw; name = next((e.name for e in L if e.name), None)
            g.nodes[k] = {'x': c.x, 'z': c.y, 'mem': mem, 'island': max(1.5, R - w), 'ringR': R, 'name': name, 'ways': sorted({q for e in L for q in e.ways})}
            for m in mem: g.owner[m] = k
            g.inner[k] = [(e.P, w) for e in L]; S = set(map(id, L)); g.E = [e for e in g.E if id(e) not in S]; one = [e for e in one if id(e) not in S]
        g.log('roundabouts', found=done)

    def own(g, n):
        while n in g.owner: n = g.owner[n]
        return n

    def merge(g, a, b, edge=None):
        """Two nodes that are parts of one junction"""
        a, b = g.own(a), g.own(b)
        if a == b: return
        A, B = g.nodes[a], g.nodes[b]
        if B.get('island', 0) > A.get('island', 0): a, b, A, B = b, a, B, A
        if not A.get('island'):
            wa, wb = A.get('w', 1), B.get('w', 1); A['x'] = (A['x'] * wa + B['x'] * wb) / (wa + wb); A['z'] = (A['z'] * wa + B['z'] * wb) / (wa + wb); A['w'] = wa + wb
        A['mem'] = A['mem'] | B['mem']; g.inner[a] += g.inner.pop(b, []); A['moves'] = A.get('moves', []) + B.get('moves', []); A['name'] = A.get('name') or B.get('name'); g.owner[b] = a; A['uturn'] = A.get('uturn') or B.get('uturn'); del g.nodes[b]

    LONG, GRADE = 180, .07 # a bridge longer than this holds its own ramps; how steep a ramp may be

    def crossings(g):
        """Roads that cross without a shared node pass over each other. Where the source does not say which one is the bridge, it is worked out here and counted.
        A street that the low end of a flyover leaves no room for is closed on both sides, as the data has no way through there"""
        L = [LineString(e.P) for e in g.E]; T = STRtree(L); n = Counter(); new = []; gone = set(); g.cross_notes = []
        for i, e in enumerate(g.E):
            for j in T.query(L[i], predicate='intersects'):
                if j <= i: continue
                f = g.E[j]; X = L[i].intersection(L[j])
                for p in getattr(X, 'geoms', [X]):
                    if p.geom_type != 'Point': continue
                    near = lambda r, k: p.distance(Point(g.pos.get(k) or g.cuts[k])) < 1.
                    if {e.a, e.b} & {f.a, f.b} and any(near(e, k) for k in {e.a, e.b} & {f.a, f.b}): continue
                    se, sf = L[i].project(p), L[j].project(p); on = lambda r, s, m: [d for d in r.decks if d[0] - m < s < d[1] + m]; De, Df = on(e, se, 2), on(f, sf, 2); n['crossings without a junction'] += 1
                    if not De and not Df:
                        De, Df = [d for d in on(e, se, 60) if d[2] > 0], [d for d in on(f, sf, 60) if d[2] > 0]; r, s, D = (e, se, De) if len(De) > len(Df) or len(De) == len(Df) and e.rank >= f.rank else (f, sf, Df); new.append((r, s, max([d[2] for d in D] or [1]))); n['bridge made longer to cover the crossing' if D else 'bridge inferred'] += 1; g.cross_notes.append((round(p.x), round(p.y), r.name or r.cls, 'longer' if D else 'inferred')); continue
                    top = (e, se, De, f, sf) if max([d[2] for d in De] or [0]) >= max([d[2] for d in Df] or [0]) else (f, sf, Df, e, se); u, su, Du, l, sl = top
                    if any(d[2] < 0 for d in l.decks) or not Du: continue
                    a, b, _ = max(Du, key=lambda d: d[2]); way = min(su, u.len - su) - 20
                    if b - a > g.LONG and 1.2 + g.GRADE * way < 3.6: gone.add((j if l is f else i, round(sl, 1), u.hw + 3.)); n['street closed under the low end of a flyover'] += 1; g.cross_notes.append((round(p.x), round(p.y), l.name or l.cls, 'closed'))
        for r, s, lay in new:
            D = [d for d in r.decks if d[2] > 0 and d[0] - 60 < s < d[1] + 60] # touch or extend
            if D: d = D[0]; r.decks[r.decks.index(d)] = (max(0., min(d[0], s - 14)), min(r.len, max(d[1], s + 14)), d[2])
            else: r.decks = sorted(r.decks + [(max(0., s - 14), min(r.len, s + 14), lay)])
        import copy
        for i, s, w in gone:
            f = g.E[i]; P = f.P; b = copy.copy(f); k1, k2 = f'shut{i}a', f'shut{i}b'; D = f.decks
            if f.len - s - w > 6: b.P = part(P, s + w, f.len); b.a = k2; b.len = cum(b.P)[-1]; b.decks = [(max(0, x - s - w), y - s - w, l) for x, y, l in D if y > s + w]; g.pos[k2] = tuple(b.P[0]); g.E.append(b)
            if s - w > 6: f.P = part(P, 0, s - w); f.b = k1; f.len = cum(f.P)[-1]; f.decks = [(x, min(y, s - w), l) for x, y, l in D if x < s - w]; g.pos[k1] = tuple(f.P[-1])
            else: f.len = -1
        g.E = [e for e in g.E if e.len >= 0]; g.log('crossings', **n)

    def junctions(g):
        for e in g.E:
            for n in (e.a, e.b):
                if g.own(n) not in g.nodes: x, z = g.pos.get(n) or g.cuts[n]; g.nodes[n] = {'x': x, 'z': z, 'mem': {n}}
        # Both carriageways end at the edge of the map: one place to turn round
        C = [(k, p) for k, p in g.cuts.items() if g.own(k) in g.nodes]; ends = {k: e for e in g.E for k in (e.a, e.b) if k in g.cuts}
        for i, (k, p) in enumerate(C):
            for m, q in C[i + 1:]:
                if math.dist(p, q) < 45 and ends[k].one and ends[m].one and ends[k].cls == ends[m].cls and (ends[k].a == k) != (ends[m].a == m): g.merge(k, m); g.nodes[g.own(k)]['uturn'] = 1; break
        for it in range(14):
            g.trims(); hit = 0
            for e in sorted(g.E, key=lambda e: e.len):
                a, b = g.own(e.a), g.own(e.b)
                if e.len < 0 or e.ta + e.tb + max(4, 1.1 * e.hw) < e.len: continue
                if a == b:
                    if e.len < 70: g.inner[a].append((e.P, e.hw)); g.nodes[a].setdefault('moves', []).append((e.a, e.b, e.one)); e.len = -1; hit += 1
                    continue
                A, B = g.nodes[a], g.nodes[b]; far = math.hypot(A['x'] - B['x'], A['z'] - B['z'])
                if A.get('island') and B.get('island') or far > 46 or g.size(A, B) > 62: continue
                g.inner[a].append((e.P, e.hw)); A.setdefault('moves', []).append((e.a, e.b, e.one)); g.merge(a, b); e.len = -1; hit += 1
            g.E = [e for e in g.E if e.len >= 0]
            if not hit: break
        # A road that comes back to its own junction gets a plain node half way
        for e in list(g.E):
            if g.own(e.a) == g.own(e.b): g.split(e, e.len / 2)
        g.trims()
        for e in g.E: # very short pieces between two big junctions: share the room
            f = (e.len - 3) / (e.ta + e.tb) if e.ta + e.tb > 0 else 1
            if f < 1: e.ta *= max(.1, f); e.tb *= max(.1, f); g.squeezed = getattr(g, 'squeezed', 0) + 1
        g.log('junctions', nodes=len(g.nodes), roads=len(g.E), passes=it + 1, squeezed=getattr(g, 'squeezed', 0))

    def size(g, A, B):
        P = [g.pos.get(m) or g.cuts[m] for m in A['mem'] | B['mem']]; return max(math.dist(P[0], p) for p in P) if len(P) < 3 else max(math.dist(p, q) for p in P for q in P[:12])

    def split(g, e, s):
        k = f'mid{len(g.pos)}'; D = cum(e.P); p = tuple(at(e.P, D, s)); g.pos[k] = p; g.nodes[k] = {'x': p[0], 'z': p[1], 'mem': {k}, 'plain': 1}; import copy; f = copy.copy(e); P = e.P; e.P = part(P, 0, s); f.P = part(P, s, e.len); f.a = k; f.b = e.b; e.b = k
        f.decks = [(max(0, a - s), b - s, l) for a, b, l in e.decks if b > s]; e.decks = [(a, min(s, b), l) for a, b, l in e.decks if a < s]; f.len = e.len - s; e.len = s; g.E.append(f)

    def arms(g):
        A = defaultdict(list)
        for e in g.E: A[g.own(e.a)].append((e, 0)); A[g.own(e.b)].append((e, 1))
        return A

    def trims(g):
        """How far each road stops before its junction, so that no two strips lie over each other and lorries can turn"""
        A = g.arms(); CAP = 42
        for k, L in A.items():
            n = g.nodes[k]; F = []
            for e, end in L:
                P = e.P[::-1] if end else e.P; D = cum(P); S = np.arange(0, min(CAP, D[-1]) + .01, 1.); Q = at(P, D, S); d = at(P, D, min(18, D[-1])) - Q[0]; d = d / (np.hypot(*d) or 1); F.append((e, end, Q, S, d, LineString(at(P, D, np.array([0, *np.arange(1, 60, 3)])))))
            for i, (e, end, Q, S, d, _) in enumerate(F):
                t = 0.
                for j, (f, _, R, _, c, l) in enumerate(F):
                    if i == j: continue
                    w = e.hw + f.hw + .5; cs = float(np.clip(d @ c, -1, 1)); ang = math.acos(cs)
                    if ang < .28 and (e.one or f.one): # two carriageways side by side
                        t = max(t, 2.5); continue
                    dist = np.array([l.distance(Point(q)) for q in Q]); bad = np.nonzero(dist < w)[0]; s = S[bad[-1]] + 1 if len(bad) else 0
                    turn = min(CLS[e.cls]['turn'], CLS[f.cls]['turn']) if len(F) > 2 else 2
                    if ang < 2.75: s += turn * min(1, math.tan((math.pi - ang) / 2)) * .8
                    t = max(t, min(s, CAP))
                if n.get('island'): r = np.hypot(Q[:, 0] - n['x'], Q[:, 1] - n['z']); bad = np.nonzero(r < n['ringR'] + 9)[0]; t = max(t, S[bad[-1]] + 1 if len(bad) else 0)
                if len(F) == 1: t = 0.
                elif len(F) == 2 and not n.get('island'): t = max(3., min(t, 12))
                else: t = max(t, 3.5)
                if end: e.tb = t
                else: e.ta = t

    def shove(g):
        """Lines in the source are some metres out. Where a street crowds a two-way main road on one side and there is room on the other, the main road
        moves over by up to 2.5 m, so that it keeps two lanes. Its ends stay where they are"""
        L = [LineString(e.P) for e in g.E]; T = STRtree(L); g.moved = []
        for n, (e, l) in enumerate(zip(g.E, L)):
            if e.one or e.rank < 5 or e.len < 150: continue
            want = min(e.hw, 3.75); D = cum(e.P); S = np.linspace(0, e.len, int(e.len / 6) + 1); Q = at(e.P, D, S); V = at(e.P, D, S + 1) - at(e.P, D, S - 1); V /= np.maximum(np.hypot(V[:, 0], V[:, 1]), 1e-6)[:, None]; near = [i for i in T.query(l, predicate='dwithin', distance=14) if g.E[i] is not e]; d_ = np.full(len(S), np.nan)
            for k, (s, q, v) in enumerate(zip(S, Q, V)):
                if s < 8 or s > e.len - 8 or any(x - 8 < s < y + 8 for x, y, _ in e.decks): continue
                lo, hi = -99., 99.
                for i in near:
                    f, m = g.E[i], L[i]; d = m.distance(Point(q))
                    if d > 14 or d < 1.2: continue
                    u = m.project(Point(q)); c = np.array(m.interpolate(u).coords[0]); w = np.array(m.interpolate(min(u + 1, m.length)).coords[0]) - np.array(m.interpolate(max(u - 1, 0)).coords[0]); w /= np.hypot(*w) or 1
                    if abs(w @ v) < .93: continue
                    need = want + min(f.hw, 2.3 if f.one else 2.8) + .5 - d
                    if v[0] * (c - q)[1] - v[1] * (c - q)[0] > 0: hi = min(hi, -need)
                    else: lo = max(lo, need)
                d_[k] = np.clip((lo + hi) / 2 if lo > hi else min(max(0, lo), hi), -2.5, 2.5)
            ok = ~np.isnan(d_)
            if not ok.any() or np.abs(d_[ok]).max() < .4: continue
            o = gaussian_filter1d(np.interp(S, S[ok], d_[ok]), 3, mode='nearest') * np.clip(S / 30, 0, 1) * np.clip((e.len - S) / 30, 0, 1)
            e.P = np.array(LineString(Q + np.stack([-V[:, 1], V[:, 0]], -1) * o[:, None]).simplify(.04).coords); k = cum(e.P)[-1] / e.len; e.decks = [(a * k, b * k, y) for a, b, y in e.decks]; e.len *= k; e.fix = True; c = e.P[len(e.P) // 2]; g.moved.append((e.name or e.ref or e.cls, round(float(np.abs(o).max()), 1), round(e.len), e.ways[0], round(float(c[0])), round(float(c[1]))))
        g.log('main roads moved over to make room', roads=len(g.moved), metres_at_most=max([m[1] for m in g.moved], default=0), which=g.moved)

    def widths(g):
        """Two roads side by side: neither may be wider than the gap between their centre lines allows. Also the room for footpaths and medians"""
        L = [LineString(e.P) for e in g.E]; T = STRtree(L); cut = 0
        for e, l in sorted(zip(g.E, L), key=lambda q: not q[0].fix): # the roads that were moved over come first: the others take what is left beside them
            e.kl = e.kr = CLS['sidewalk']; e.mr = 0.; gap = {-1: [], 1: []}; D = cum(e.P); a, b = e.ta + 4, e.len - e.tb - 4
            if e.fix: a, b = max(a, 34), min(b, e.len - 34)
            S = np.linspace(a, b, max(3, int((b - a) / 9))) if b > a else np.array([e.len / 2]); Q = at(e.P, D, S); V = at(e.P, D, S + 1) - at(e.P, D, S - 1); V /= np.maximum(np.hypot(V[:, 0], V[:, 1]), 1e-6)[:, None]; near = [i for i in T.query(l, predicate='dwithin', distance=22) if g.E[i] is not e]
            for s, q, v in zip(S, Q, V):
                p = Point(q); best = {}
                if any(x - 8 < s < y + 8 for x, y, _ in e.decks): continue
                for i in near:
                    f, m = g.E[i], L[i]; d = m.distance(p)
                    if d > 20 or d < 1.2: continue
                    u = m.project(p); c = np.array(m.interpolate(u).coords[0]); w = np.array(m.interpolate(min(u + 1, m.length)).coords[0]) - np.array(m.interpolate(max(u - 1, 0)).coords[0]); w /= np.hypot(*w) or 1
                    if abs(w @ v) < .93 or any(x < u < y for x, y, _ in f.decks): continue
                    sd = 1 if v[0] * (c - q)[1] - v[1] * (c - q)[0] > 0 else -1 # 1 is the right of travel
                    if sd not in best or d < best[sd][0]: best[sd] = (d, f)
                for sd, (d, f) in best.items(): gap[sd].append((d, f.hw, e.one and f.one and sd == 1 and w is not None, f.fix, f.one))
            for sd, G in gap.items():
                if len(G) < max(1, .2 * len(S)): continue
                G.sort(key=lambda q: q[0]); d, fw, pair, fix, one = G[len(G) // 8]; room = d - e.hw - fw
                if room < .5: w = max(3., min(3.75, d - .5 - min(fw, 2.4 if one else 2.8))) if e.fix else max(1.9, d - .5 - fw if fix else (d - .5) * e.hw / (e.hw + fw)); cut += w < e.hw - .05; e.hw = min(e.hw, w); room = max(.5, d - e.hw - min(fw, (d - .5) * fw / (e.hw + fw)))
                if pair: e.mr = round(room / 2, 2)
                if sd < 0: e.kl = min(e.kl, max(0, room / 2 - .1))
                else: e.kr = min(e.kr, max(0, room / 2 - .1))
        g.log('roads side by side', narrowed=int(cut), pairs=sum(1 for e in g.E if e.mr))

    def strong(g):
        """Keep for traffic only what can be reached and left again: one-way stubs that lead nowhere are drawn but not driven"""
        N = list(g.nodes); I = {k: i for i, k in enumerate(N)}; from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components; a = []; b = []
        for e in g.E:
            p, q = I[g.own(e.a)], I[g.own(e.b)]; a.append(p); b.append(q)
            if not e.one: a.append(q); b.append(p)
        M = coo_matrix((np.ones(len(a)), (a, b)), shape=(len(N), len(N))); _, C = connected_components(M, directed=True, connection='strong'); big = Counter(C[x] for x in a).most_common(1)[0][0]; km = 0
        for e in g.E:
            if C[I[g.own(e.a)]] != big or C[I[g.own(e.b)]] != big: e.off = True; km += e.len
        nw, W = connected_components(M, directed=False); g.parts = Counter(W).most_common(4); g.log('connected', drive_km=round(sum(e.len for e in g.E if not e.off) / 1000, 1), cut_off_km=round(km / 1000, 1), cut_off_roads=sum(e.off for e in g.E))

    def outline(g):
        """The paved area of each junction: the strips that meet there, with rounded kerbs"""
        bad = 0
        for k, L in g.arms().items():
            n = g.nodes[k]; n['arms'] = [(e, end) for e, end in L]
            if len(L) < 2: continue
            S = []; C = []; r = max(CLS[e.cls]['fillet'] for e, _ in L); r = min(r, 2 + sum(sorted((CLS[e.cls]['fillet'] for e, _ in L))[-2:]) / 2)
            for e, end in L:
                P = e.P[::-1] if end else e.P; t = e.tb if end else e.ta; q = part(P, 0, t + .1); S.append(LineString(q).buffer(e.hw, cap_style='flat', join_style='round')); D = cum(P); u = at(P, D, np.array([t - .5, t + .1])); v = u[1] - u[0]; v /= np.hypot(*v) or 1; m = at(P, D, t); s = np.array([-v[1], v[0]]); C.append(Polygon([m + s * (e.hw + 9), m + s * (e.hw + 9) + v * 9, m - s * (e.hw + 9) + v * 9, m - s * (e.hw + 9)]).buffer(0)); S.append(Point(P[0]).buffer(e.hw * .98))
            for P, w in g.inner.get(k, []): S.append(LineString(P).buffer(w))
            if n.get('island'): S.append(Point(n['x'], n['z']).buffer(n['ringR'] + 4.6))
            if len({e.a if not end else e.b for e, end in L}) > 1: S.append(LineString([(n['x'], n['z']), *[q for e, end in L for q in (tuple(e.P[-1 if end else 0]), (n['x'], n['z']))]]).buffer(1.5))
            u = unary_union(S); m = u.buffer(r, join_style='round').buffer(-r, join_style='round')
            for c in C: # the mouth is straight: no kerb beyond it
                m = m.difference(c)
            m = unary_union([m, *S])
            if m.geom_type == 'MultiPolygon': bad += sum(1 for q in m.geoms if q.area > 4) > 1; m = max(m.geoms, key=lambda q: q.area)
            m = Polygon(m.exterior).simplify(.12); n['poly'] = [tuple(p) for p in m.exterior.coords[:-1]]; n['area'] = m.area
        g.log('junction surfaces', made=sum('poly' in n for n in g.nodes.values()), in_pieces=int(bad))

    def heights(g, dem, rails):
        """Ground heights along each road, smoothed, with bridges lifted over what they cross and ramps down on every road that leads off them"""
        for n in g.nodes.values(): n['y'] = float(dem(n['x'], n['z'])); n['lift'] = 0.
        R = [LineString(r['P']) for r in rails]; L = [LineString(e.P) for e in g.E]; T = STRtree(L); seeds = []; prep = {k: Polygon(n['poly']) for k, n in g.nodes.items() if 'poly' in n}; JK = list(prep); JT = STRtree([prep[k] for k in JK]); low = []; g.over = []; flat = 0; under = set(); g.pairs = []
        for i, e in sorted(enumerate(g.E), key=lambda q: max([0] + [abs(d[2]) for d in q[1].decks])):
            nd = []
            for a, b, lay in e.decks:
                l = LineString(part(e.P, a, b)) if b - a > .5 else None; H = 0.; what = None; X = []; where = lambda q: [a + l.project(Point(c)) for m in getattr(l.intersection(q), 'geoms', [l.intersection(q)]) if not m.is_empty for c in (m.coords[0], m.coords[-1])]
                if l is not None:
                    for r, q in zip(rails, R):
                        if q.intersects(l): H = CLS['clear_rail'] + CLS['deck']; what = 'railway'; r.setdefault('over', []).append(1); X += [(s, H) for s in where(q)]
                    for j in T.query(l, predicate='intersects'):
                        f = g.E[j]
                        if f is e or {g.own(f.a), g.own(f.b)} & {g.own(e.a), g.own(e.b)} and l.intersection(L[j]).distance(Point(0, 0)) >= 0 and min(Point(e.P[0]).distance(l.intersection(L[j])), Point(e.P[-1]).distance(l.intersection(L[j]))) < 12: continue
                        if any(abs(d[2]) == abs(lay) and d[2] == lay for d in f.decks): continue
                        if lay > 0 and not any(d[2] < 0 for d in f.decks): H = max(H, CLS['clear_road'] + CLS['deck'] + (6 if any(d[2] == lay - 1 and lay > 1 for d in f.decks) else 0)); what = what or 'road'; w_ = where(L[j]); X += [(s, H) for s in w_]; g.pairs += [(e, s, f, L[j].project(Point(at(e.P, cum(e.P), s)))) for s in w_[:1]]
                    if lay > 0:
                        for k in JT.query(l.buffer(.4), predicate='intersects'): # a whole junction below the bridge
                            k = JK[k]
                            if k in (g.own(e.a), g.own(e.b)): continue
                            H = max(H, CLS['clear_road'] + CLS['deck']); what = what or 'road'; w_ = [a + l.project(prep[k].centroid)] if l.distance(prep[k]) > 0 else where(prep[k]); X += [(s, H) for s in w_]; under.add(k); low.append((e, sum(w_) / len(w_), k))
                if lay < 0: H = -4.9 if what or l is not None and any(q.intersects(l) for q in R) else 0.
                if H > 0 and b - a > g.LONG and X: # a flyover: full height where it crosses, ramps inside its own length
                    Y = [(s, min(h, 1.2 + g.GRADE * max(0, min(s - e.ta, e.len - e.tb - s)))) for s, h in X]; seeds += [(i, max(a, s - 9), min(b, s + 9), h) for s, h in Y]; S = np.arange(a, b, 2.); up_ = np.max([h - g.GRADE * np.maximum(0, np.abs(S - s) - 17) for s, h in Y], axis=0); m = S[up_ > 1.3]; nd.append((float(m[0]), float(m[-1]), lay, max(h for _, h in Y), what)) if len(m) else None
                elif H: seeds.append((i, a, b, H)); nd.append((a, b, lay, H, what))
                else: nd.append((a, b, lay, 0., 'water or unknown')); flat += 1
            e.decks = nd
        # How much a place is lifted falls with the distance driven from the bridge
        ramp = CLS['ramp']; A = g.arms(); best = {}; Q = []
        for e, s, f, t in g.pairs: # a street under a bridge stays on the ground
            for k, d in ((g.own(f.a), t), (g.own(f.b), f.len - t)):
                if d < 75 and k not in (g.own(e.a), g.own(e.b)): under.add(k)
        for i, a, b, H in seeds:
            e = g.E[i]
            for k, d in ((g.own(e.a), a), (g.own(e.b), e.len - b)):
                h = abs(H) - (g.GRADE if e.len > g.LONG and any(q[1] - q[0] > g.LONG for q in e.decks) else ramp) * max(0, d - 8)
                if h > .05 and h > abs(best.get(k, 0)): best[k] = math.copysign(h, H); heapq.heappush(Q, (-h, str(k), k))
        while Q:
            h, _, k = heapq.heappop(Q); h = -h
            if h < abs(best[k]) - 1e-9: continue
            for e, end in A[k]:
                o = g.own(e.a if end else e.b); d = h - ramp * max(0, e.len - e.ta - e.tb)
                if o in under: continue
                if d > .05 and d > abs(best.get(o, 0)): best[o] = math.copysign(d, best[k]); heapq.heappush(Q, (-d, str(o), o))
        for k, h in best.items(): g.nodes[k]['lift'] = h; g.nodes[k]['y'] += h
        # No road may be steeper than a street can be: where two junctions are close, their heights give way to each other
        for n in g.nodes.values(): n['y0'] = n['y']
        C = [(g.nodes[g.own(e.a)], g.nodes[g.own(e.b)], max(4., e.len - e.ta - e.tb) * .065) for e in g.E]; held = {id(g.nodes[k]) for i, a, b, H in seeds for k in (g.own(g.E[i].a), g.own(g.E[i].b)) if abs(best.get(k, 0)) > 3} | {id(g.nodes[k]) for k in under}
        for a, k in enumerate(JK): # junctions that lie in each other are one level
            C += [(g.nodes[k], g.nodes[JK[b]], .03) for b in JT.query(prep[k], predicate='intersects') if b > a and not {k, JK[b]} & under and prep[k].intersection(prep[JK[b]]).area > 1]
        for it in range(400):
            big = 0
            for a, b, m in C:
                d = b['y'] - a['y']
                if abs(d) <= m: continue
                x = (abs(d) - m) * (1 if d > 0 else -1); big = max(big, abs(x)); wa, wb = (.1 if id(a) in held else 1), (.1 if id(b) in held else 1); a['y'] += x * wa / (wa + wb); b['y'] -= x * wb / (wa + wb)
            if big < .02: break
        g.log('junction heights evened out', passes=it + 1, moved_most=round(max(abs(n['y'] - n['y0']) for n in g.nodes.values()), 2), moved_over_half_a_metre=sum(abs(n['y'] - n['y0']) > .5 for n in g.nodes.values()))
        by = defaultdict(list)
        for i, a, b, H in seeds: by[i].append((a, b, H))
        steep = []
        def e_in(e, end): # how far this road runs on over the paved area of its own junction
            p = prep.get(g.own(e.b if end else e.a)); D = cum(e.P); d = 0.
            if p is None or not hasattr(p, 'contains'): return 0.
            top = max(0., min(48, (e.len - e.ta - e.tb - abs(g.nodes[g.own(e.a)]['y'] - g.nodes[g.own(e.b)]['y']) / .075) / 2))
            for v in np.arange(3, 50, 3.):
                if v - 3 < top and p.distance(Point(at(e.P, D, e.len - e.tb - v if end else e.ta + v))) < e.hw - .1: d = v + 2
            return min(d, top)
        for i, e in enumerate(g.E):
            A_, B_ = g.nodes[g.own(e.a)], g.nodes[g.own(e.b)]; s0, s1 = e.ta, e.len - e.tb; n = max(2, int(round((s1 - s0) / 10)) + 1); S = np.linspace(s0, s1, n); D = cum(e.P); p = at(e.P, D, S); y = np.array([dem(*q) for q in p]); lift = np.zeros(n)
            def up(v): m = np.abs(v) > np.abs(lift); lift[m] = v[m]
            gd = g.GRADE if any(q[1] - q[0] > g.LONG for q in e.decks) else ramp
            for N_, d in ((A_, S - s0), (B_, s1 - S)):
                if N_['lift']: up(np.sign(N_['lift']) * np.maximum(0, abs(N_['lift']) - gd * d))
            for a, b, H in by.get(i, []): up(np.sign(H) * np.maximum(0, abs(H) - gd * np.maximum(0, np.maximum(a - 8 - S, S - b - 8))))
            y = y + lift; y[0] += 0; da, db = A_['y'] - y[0], B_['y'] - y[-1]; L_ = max(s1 - s0, 1); i0, i1 = e_in(e, 0), e_in(e, 1); w = min((L_ - i0 - i1) / 2 + .01, max(60, 30 * max(abs(da), abs(db)) )); u = lambda d: 1 - np.clip(d / w, 0, 1) ** 2 * (3 - 2 * np.clip(d / w, 0, 1)); y = y + da * u(np.maximum(0, S - s0 - i0)) + db * u(np.maximum(0, s1 - S - i1))
            if n > 6:
                pad = 12; z = np.concatenate([2 * y[0] - y[pad:0:-1] if n > pad else np.full(pad, y[0]), y, 2 * y[-1] - y[-2:-pad - 2:-1] if n > pad else np.full(pad, y[-1])]); q = gaussian_filter1d(z, 1.6)[pad:pad + n]; q += np.linspace(y[0] - q[0], y[-1] - q[-1], n); y = q
            if not by.get(i): # short pieces run straight from junction to junction, and so does any part that would be too steep for a street
                line = y[0] + (y[-1] - y[0]) * (S - s0) / L_; m = float(np.clip((L_ - 30) / 90, 0, 1)); st = max(.1, L_ / (n - 1)); top = max(.07, abs(y[-1] - y[0]) / L_ * 1.15); prof = y
                for _ in range(12):
                    y = line + (prof - line) * m
                    if np.max(np.abs(np.diff(y))) / st <= top: break
                    m *= .75
                else: y = line
            e.h = y; gr = np.max(np.abs(np.diff(y))) / max(.1, (s1 - s0) / (n - 1)); steep.append((gr, e))
        H_ = lambda e, s: float(np.interp(s, np.linspace(e.ta, e.len - e.tb, len(e.h)), e.h)); g.clear = []
        for e, s, f, t in g.pairs: # room under each bridge, as built
            p = Point(at(e.P, cum(e.P), s)); n = next((g.nodes[k] for k in (g.own(f.a), g.own(f.b)) if k in prep and prep[k].distance(p) < .5), None); c = H_(e, s) - CLS['deck'] - (n['y'] if n else H_(f, t)); g.clear.append((round(c, 1), round(p.x), round(p.y), e.name or e.cls, f.name or f.cls))
            if c < 4.8: f.limits = {**f.limits, 'height': round(min(f.limits.get('height') or 99, max(0, c - .2)), 1), 'guess': 1}
        for e, s, k in low: p = at(e.P, cum(e.P), s); c = H_(e, s) - CLS['deck'] - g.nodes[k]['y']; g.clear.append((round(c, 1), round(p[0]), round(p[1]), e.name or e.cls, 'junction'))
        ST = STRtree([LineString(e.P).buffer(e.hw + .25, cap_style='flat') for e in g.E]); cut = 0
        for k in JK:
            n = g.nodes[k]; mine = {id(e) for e, _ in n['arms']}; p = prep[k]
            for e, end in n['arms']: # its own roads, where they already climb beside its paved area
                l = e.len; a, b = (max(e.ta, l - e.tb - 48), l - e.tb - .3) if end else (e.ta + .3, min(l - e.tb, e.ta + 48))
                if b - a < 3: continue
                q = LineString(part(e.P, a, b)).buffer(e.hw + .02, cap_style='flat'); z = p.intersection(q)
                if z.area < .5: continue
                far = max(abs(H_(e, LineString(e.P).project(Point(c))) - n['y']) for m in getattr(z, 'geoms', [z]) if m.geom_type == 'Polygon' for c in m.exterior.coords)
                if far > .12:
                    q = p.difference(q); q = max(getattr(q, 'geoms', [q]), key=lambda v: v.area)
                    if q.area > p.area * .35 and q.geom_type == 'Polygon': p = q; cut += 1
            for j in ST.query(p, predicate='intersects'):
                e = g.E[j]
                if id(e) in mine: continue
                z = p.intersection(ST.geometries[j])
                if z.area < .3: continue
                d = H_(e, LineString(e.P).project(z.centroid)) - n['y']
                if .1 < abs(d) < 4.5:
                    q = p.difference(ST.geometries[j]); q = max(getattr(q, 'geoms', [q]), key=lambda v: v.area)
                    if q.area > p.area * .35 and q.geom_type == 'Polygon': p = q; cut += 1
            if p is not prep[k]: n['poly'] = [tuple(v) for v in Polygon(p.exterior).simplify(.12).exterior.coords[:-1]]
        g.log('junctions cut back beside a road at another height', cut=cut); g.clear.sort(); g.log('room under bridges', crossings=len(g.clear), lowest=g.clear[0][0] if g.clear else None, below_5_metres=sum(c[0] < 5 for c in g.clear))
        g.steep = sorted(steep, key=lambda q: -q[0]); g.log('heights', bridges=len(seeds), flat_bridges=flat, steepest=round(float(g.steep[0][0]), 3), over_8_percent=sum(q[0] > .08 for q in steep))
