# Ghat Raja: truck simulator

A 3D truck driving simulator set on Indian roads. It runs in the browser with no build step.

- **Play:** https://yaseerkhan001.github.io/truck-game/
- **Run it on your computer:** `python3 -m http.server 8000` in this folder, then open http://localhost:8000
- **Built with:** plain JavaScript modules and [Three.js](https://threejs.org) 0.187.0, loaded from jsDelivr

Best played in Chrome or Edge on a computer with a graphics card. Settings and progress are kept in your browser.

## Drive in a convoy

Up to eight people on the same home network can drive together. One of them runs the small server that comes with the game. It needs Node 18 or newer and no other packages.

```
node server/convoy.mjs          # only this computer
node server/convoy.mjs --lan    # computers on your home network too
```

Everybody opens the address it shows and chooses **Convoy** in the menu. The version on GitHub Pages is for driving alone, because GitHub Pages cannot run a server.

## Maps

- **Belagavi to Goa:** a made-up region after the real country between the two places.
- **Belagavi city:** the real streets, junctions, buildings, railway, water and heights of 7.2 by 7.2 km around Udyambag, Tilakwadi and RPD Circle. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and Overture Maps, [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Heights: Copernicus DEM. All sources: [data/cities/belagavi/CREDITS.md](data/cities/belagavi/CREDITS.md). Press F3 twice in a drive for the map inspection mode.

Further cities are made with the importer in [tools/city](tools/city/README.md).
