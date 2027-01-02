// Where a place of the map is on the real globe, and the other way round. Universal Transverse Mercator on the WGS84 ellipsoid (for Belagavi zone 43 north, EPSG:32643).
// In the world x is east, z is south and one unit is one metre. The frame of a city file says which point of the globe is the origin.
const A = 6378137, F = 1 / 298.257223563, K0 = .9996, E0 = 500000, n = F / (2 - F), R = A / (1 + n) * (1 + n * n / 4 + n ** 4 / 64), D = Math.PI / 180;
const a = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240], b = [n / 2 - 2 * n * n / 3 + 37 * n ** 3 / 96, n * n / 48 + n ** 3 / 15, 17 * n ** 3 / 480], d = [2 * n - 2 * n * n / 3 - 2 * n ** 3, 7 * n * n / 3 - 8 * n ** 3 / 5, 56 * n ** 3 / 15], e2 = 2 * Math.sqrt(n) / (1 + n);
export class Frame {
  // o: { epsg, e, n, k } as tools/city/build.py writes it
  constructor(o) { Object.assign(this, o); this.zone = o.epsg % 100; this.south = Math.floor(o.epsg / 100) === 327; this.l0 = (this.zone * 6 - 183) * D; }
  toUTM(lat, lon) { const p = lat * D, l = lon * D - this.l0, t = Math.sinh(Math.atanh(Math.sin(p)) - e2 * Math.atanh(e2 * Math.sin(p))), xi = Math.atan2(t, Math.cos(l)), et = Math.atanh(Math.sin(l) / Math.hypot(1, t)); let E = et, N = xi; for (let j = 1; j <= 3; j++) { E += a[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * et); N += a[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * et); } return [E0 + K0 * R * E, K0 * R * N + (this.south ? 1e7 : 0)]; }
  fromUTM(E, N) { const xi = (N - (this.south ? 1e7 : 0)) / (K0 * R), et = (E - E0) / (K0 * R); let x = xi, y = et; for (let j = 1; j <= 3; j++) { x -= b[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * et); y -= b[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * et); } const c = Math.asin(Math.sin(x) / Math.cosh(y)); let p = c; for (let j = 1; j <= 3; j++) p += d[j - 1] * Math.sin(2 * j * c); return [p / D, (this.l0 + Math.atan2(Math.sinh(y), Math.cos(x))) / D]; }
  // World metres to [latitude, longitude] and back
  latlon(x, z) { return this.fromUTM(x * this.k + this.e, -z * this.k + this.n); }
  xz(lat, lon) { const [E, N] = this.toUTM(lat, lon); return [(E - this.e) / this.k, -(N - this.n) / this.k]; }
  text(x, z) { const [p, l] = this.latlon(x, z); return `${Math.abs(p).toFixed(5)}° ${p < 0 ? 'S' : 'N'}, ${Math.abs(l).toFixed(5)}° ${l < 0 ? 'W' : 'E'}`; }
  // The same city seen from another origin: world places move by [dx, dz] metres. Sector files hold places from their own corner, so only the corners move.
  // This is what a later region of several cities needs to keep numbers small near the truck
  rebase(x, z) { return new Frame({ ...this, e: this.e + x * this.k, n: this.n - z * this.k }); }
}
