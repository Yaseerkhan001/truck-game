"""Latitude and longitude to local metres and back. x is east, z is south (north is -z), one unit is one true metre on the ground"""
import math
from pyproj import Transformer, Proj


class Frame:
    def __init__(self, epsg, lat, lon):
        self.epsg, self.lat, self.lon = epsg, lat, lon
        self.f = Transformer.from_crs(4326, epsg, always_xy=True); self.b = Transformer.from_crs(epsg, 4326, always_xy=True)
        self.E, self.N = self.f.transform(lon, lat)
        q = Proj(epsg).get_factors(lon, lat); self.k = q.meridional_scale; self.turn = q.meridian_convergence  # scale of the projection here, and the angle between grid north and true north

    def xz(self, lon, lat):
        e, n = self.f.transform(lon, lat); return (e - self.E) / self.k, -(n - self.N) / self.k

    def line(self, P):
        X, Y = self.f.transform([p[0] for p in P], [p[1] for p in P]); return [((e - self.E) / self.k, -(n - self.N) / self.k) for e, n in zip(X, Y)]

    def lonlat(self, x, z):
        return self.b.transform(x * self.k + self.E, -z * self.k + self.N)

    def info(self):
        return {'epsg': self.epsg, 'lat': self.lat, 'lon': self.lon, 'e': round(self.E, 3), 'n': round(self.N, 3), 'k': round(self.k, 9), 'grid_north': round(self.turn, 5)}
