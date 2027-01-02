#!/usr/bin/env python3
"""Small picture of a finished city for the page where a career begins: main roads, railway, water, yards.

    python3 -I tools/city/overview.py data/cities/belagavi

Reads index.json, roads.json and land.json of the folder and writes overview.json beside them. One unit is 4 m."""
import json, math, sys
from pathlib import Path

UNIT = 4


def points(p, k=100):
    """[x, z, dx, dz, ...] in centimetres to a list of places in metres"""
    out = [(p[0] / k, p[1] / k)]
    for i in range(2, len(p) - 1, 2):
        out.append((out[-1][0] + p[i] / k, out[-1][1] + p[i + 1] / k))
    return out


def thin(P, tol):
    """Douglas and Peucker: leave out points that lie closer than tol to the line between their neighbours"""
    if len(P) < 3:
        return P
    (ax, az), (bx, bz) = P[0], P[-1]
    l = math.hypot(bx - ax, bz - az)
    best, at = 0, 0
    for i in range(1, len(P) - 1):
        x, z = P[i]
        d = abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / l if l > 1e-6 else math.hypot(x - ax, z - az)
        if d > best:
            best, at = d, i
    return thin(P[:at + 1], tol)[:-1] + thin(P[at:], tol) if best > tol else [P[0], P[-1]]


def svg(P, tol=5, close=False):
    Q = [(round(x / UNIT), round(z / UNIT)) for x, z in (thin(P, tol) if not close else thin(P[:len(P) // 2 + 1], tol)[:-1] + thin(P[len(P) // 2:], tol))]
    out, last = f'M{Q[0][0]} {Q[0][1]}', Q[0]
    for q in Q[1:]:
        if q != last:
            dx, dz = q[0] - last[0], q[1] - last[1]
            out += f'l{dx}{"" if dz < 0 else " "}{dz}'
            last = q
    return out + ('z' if close else '')


def along(P, s):
    for a, b in zip(P, P[1:]):
        l = math.dist(a, b)
        if s <= l:
            t = s / l
            return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / l, (b[1] - a[1]) / l
        s -= l
    (x0, z0), (x1, z1) = P[-2:]
    l = math.dist((x0, z0), (x1, z1))
    return x1, z1, (x1 - x0) / l, (z1 - z0) / l


def main(folder):
    d = Path(folder)
    index, roads, land = (json.loads((d / f).read_text()) for f in ('index.json', 'roads.json', 'land.json'))
    kind = {n: i for i, n in enumerate(roads['classes'])}
    level = [{kind['motorway'], kind['trunk'], kind['primary']}, {kind['secondary'], kind['tertiary']}, {kind['unclassified'], kind['industrial']}]
    lines = [''.join(svg(points(r[9])) for r in roads['roads'] if r[0] in L) for L in level]
    yards = {}
    for y in index['sites']['depots']:
        x, z, tx, tz = along(points(roads['roads'][y['road']][9]), y['s'])
        # The yard lies beside its road, half its depth away
        k = y['side'] * (y['depth'] / 2 + 8)
        yards[y["id"]] = [round((x - tz * k) / UNIT), round((z + tx * k) / UNIT)]
    out = {
        'unit': UNIT, 'half': round(index['half'] / UNIT), 'stamp': index['stamp'], 'roads': lines,
        'rails': ''.join(svg(points(r['p'])) for r in land['rails']),
        'water': ''.join(svg(points(w['p']), close=True) for w in land['water'] if len(w['p']) > 8),
        'yards': yards,
        'marks': [[m['name'], round(m['x'] / UNIT), round(m['z'] / UNIT)] for m in index['landmarks']],
    }
    (d / 'overview.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print('overview.json', (d / 'overview.json').stat().st_size, 'bytes,', len(yards), 'yards')


if __name__ == '__main__':
    main(sys.argv[1])
