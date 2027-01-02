#!/usr/bin/env python3
"""Downloads the open data for one city. Run it once on your own computer, never from the game.

  python3 tools/city/fetch.py belagavi --to work/belagavi
  python3 tools/city/fetch.py belagavi --to work/belagavi --release 2026-12-16.0

Three sources, all open and all without an account:
  Overture Maps (s3://overturemaps-us-west-2)   roads, junctions, buildings, land use, water, from OpenStreetMap and open building outlines. ODbL 1.0
  HOT raw data exports (s3://production-raw-data-api)   the full OpenStreetMap tags that Overture leaves out. ODbL 1.0
  Copernicus DEM GLO-30 (s3://copernicus-dem-30m)   heights of the land, one picture per degree

Only the box of the city is read out of the large files, so the download is some tens of megabytes. See README.md for other ways in"""
import argparse, json, math, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor

LAYERS = ['transportation/segment', 'transportation/connector', 'buildings/building', 'base/land_use', 'base/water', 'base/land', 'base/infrastructure', 'divisions/division_area']
HOT = ['roads', 'railways', 'waterways', 'points_of_interest', 'buildings']


def s3(region):
    import pyarrow.fs as fs
    proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy'); more = {'proxy_options': proxy} if proxy else {}
    if os.environ.get('SSL_CERT_FILE'): more['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    return fs.S3FileSystem(anonymous=True, region=region, **more)


def newest(S):
    """The newest Overture release. Old ones are taken away after about two months"""
    import pyarrow.fs as fs
    L = sorted(os.path.basename(f.path.rstrip('/')) for f in S.get_file_info(fs.FileSelector('overturemaps-us-west-2/release/')) if f.type == fs.FileType.Directory)
    if not L: raise SystemExit('No Overture release found')
    return L[-1]


def main():
    A = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    A.add_argument('city', help='name of a file in cities/, or a path to one'); A.add_argument('--to', required=True, help='new folder for the downloads'); A.add_argument('--release', help='Overture release, else the newest'); A.add_argument('--country', default='IND', help='three letters, for the HOT exports'); A.add_argument('--only', choices=['overture', 'hot', 'dem']); A.add_argument('--force', action='store_true', help='fetch files again that are already there')
    o = A.parse_args(); here = os.path.dirname(os.path.abspath(__file__)); conf = json.load(open(o.city if o.city.endswith('.json') else os.path.join(here, 'cities', o.city + '.json')))
    import pyarrow.dataset as ds, pyarrow.compute as pc, pyarrow.parquet as pq, pyarrow.fs as fs
    W, S_, E, N = conf['bbox']; os.makedirs(o.to, exist_ok=True); f = lambda *a: pc.field('bbox', *a); inside = (f('xmin') < E) & (f('xmax') > W) & (f('ymin') < N) & (f('ymax') > S_); bad = []
    fs.initialize_s3(fs.S3LogLevel.Fatal)

    def part(fsys, path, name):
        out = os.path.join(o.to, name); t = time.time()
        if os.path.exists(out) and not o.force: print(f'{name}: already there'); return
        try:
            T = ds.dataset(path, filesystem=fsys, format='parquet').to_table(filter=inside); pq.write_table(T, out + '.part'); os.replace(out + '.part', out); print(f'{name}: {T.num_rows} things, {os.path.getsize(out) / 1e6:.1f} MB, {time.time() - t:.0f} s', flush=True)
        except Exception as e: bad.append(name); print(f'{name}: failed, {type(e).__name__}: {str(e)[:200]}', file=sys.stderr, flush=True)

    with ThreadPoolExecutor(4) as pool:
        if o.only in (None, 'overture'):
            S = s3('us-west-2'); rel = o.release or newest(S); print('Overture release', rel)
            for l in LAYERS: theme, kind = l.split('/'); pool.submit(part, S, f'overturemaps-us-west-2/release/{rel}/theme={theme}/type={kind}', f'raw_{kind}.parquet')
        if o.only in (None, 'hot'):
            H = s3('us-east-1')
            for l in HOT: pool.submit(part, H, f'production-raw-data-api/ISO3/{o.country}/_layers/osm/{l}.parquet', f'hot_{l}.parquet')
    if o.only in (None, 'dem'):
        tiles = [(la, lo) for la in range(math.floor(S_), math.floor(N) + 1) for lo in range(math.floor(W), math.floor(E) + 1)]; got = []
        for la, lo in tiles:
            n = f"Copernicus_DSM_COG_10_{'N' if la >= 0 else 'S'}{abs(la):02d}_00_{'E' if lo >= 0 else 'W'}{abs(lo):03d}_00_DEM"; out = os.path.join(o.to, 'dem.tif' if len(tiles) == 1 else n + '.tif')
            if os.path.exists(out) and not o.force: print(f'{os.path.basename(out)}: already there'); got.append(out); continue
            try: urllib.request.urlretrieve(f'https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif', out + '.part'); os.replace(out + '.part', out); got.append(out); print(f'{os.path.basename(out)}: {os.path.getsize(out) / 1e6:.1f} MB')
            except Exception as e: bad.append(n); print(f'{n}: failed, {e}', file=sys.stderr)
        if len(got) > 1: # a city on the edge of a degree: one picture out of all
            import rasterio, rasterio.merge
            D = [rasterio.open(g) for g in got]; a, t = rasterio.merge.merge(D, bounds=(W - .2, S_ - .2, E + .2, N + .2)); m = D[0].meta.copy(); m.update(height=a.shape[1], width=a.shape[2], transform=t, driver='GTiff')
            with rasterio.open(os.path.join(o.to, 'dem.tif'), 'w', **m) as r: r.write(a)
            print('dem.tif: joined from', len(got), 'pictures')
    if bad: raise SystemExit('Not complete: ' + ', '.join(bad) + '. Run the same command again, files that are there are kept')
    print('Done. Next: python3 -I tools/city/build.py', conf['id'], '--from', o.to, '--dem', os.path.join(o.to, 'dem.tif'), '--out', f"data/cities/{conf['id']}")


if __name__ == '__main__': main()
