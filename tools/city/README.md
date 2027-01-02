# City importer

Turns open geographical data into a city that can be driven in Ghat Raja. It runs on your computer, once. The game only reads the finished files, so it stays a static site and never asks a map server anything.

```
OpenStreetMap, Overture, HOT ─┐
                              ├─ fetch.py ─ work/<city>/ ─ build.py ─ data/cities/<city>/ ─ the game
Copernicus heights ───────────┘                                └ validate.py writes report.json
```

## Make the Belagavi map again

```
python3 -m venv venv && venv/bin/pip install numpy scipy shapely pyproj rasterio pyarrow osmium affine
venv/bin/python tools/city/fetch.py belagavi --to work/belagavi
venv/bin/python -I tools/city/build.py belagavi --from work/belagavi --dem work/belagavi/dem.tif --out data/cities/belagavi
venv/bin/python -I tools/city/real.py cities/belagavi.json data/cities/belagavi --cache work/belagavi
venv/bin/python -I tools/city/places.py data/cities/belagavi --poi work/belagavi/hot_points_of_interest.parquet --conf cities/belagavi.json
venv/bin/python -I tools/city/overview.py data/cities/belagavi
```

`real.py` (also needs pillow) adds what satellites have measured: heights of buildings (Google Open Buildings 2.5D Temporal), colours of roofs and soil and the trees (Sentinel-2), and the fort with its moat, traced from the same picture. `places.py` puts temples, mosques, churches, statues and the name boards of public places at their mapped positions. Run both once, in this order, straight after build.py: they change its files.

The download is about 75 MB, the build takes about 70 seconds. Every line the build prints is also in `report.json`, with the checks. Commit `data/cities/belagavi`, not `work/`. The last line draws the small map of the page where a career begins: run it again after each build. A build writes the data files only: keep `CREDITS.md`, and change the release number in it.

| Option of build.py | |
| --- | --- |
| `--area prototype` or `--area city` | the squares named under `areas` in the city file. `prototype` is 7.2 by 7.2 km, `city` is 23.6 by 23.6 km |
| `--from` | may be given more than once: a folder from fetch.py, `.osm.pbf`, `.osm` or `.xml`, `.geojson` |
| `--boundary limit.geojson` | keep only what lies inside or crosses a polygon |
| `--dem` | any elevation GeoTIFF |

## Where the data comes from

**With fetch.py.** Overture Maps (roads, junctions, buildings, land, water), the raw exports of the Humanitarian OpenStreetMap Team (all OpenStreetMap tags) and Copernicus GLO-30 (heights). All three are public buckets and need no account.

**By hand**, when the buckets cannot be reached, or to have turn restrictions, which the two sources above leave out:

1. *OSM PBF.* https://download.geofabrik.de/asia/india/southern-zone.html, file `southern-zone-latest.osm.pbf`. Cut the city out with osmium-tool: `osmium extract -b 74.40,15.74,74.64,15.96 southern-zone-latest.osm.pbf -o belagavi.osm.pbf`. For Goa, Kolhapur and Pune the file is `western-zone-latest.osm.pbf`.
2. *OSM XML.* On https://overpass-turbo.eu run `[out:xml][timeout:180];(nwr["highway"](15.74,74.40,15.96,74.64);nwr["building"](15.74,74.40,15.96,74.64);nwr["landuse"](15.74,74.40,15.96,74.64);nwr["natural"](15.74,74.40,15.96,74.64);nwr["railway"](15.74,74.40,15.96,74.64);nwr["waterway"](15.74,74.40,15.96,74.64);rel["restriction"](15.74,74.40,15.96,74.64););(._;>;);out meta;`, then Export, raw data. Once, by hand: the game must never ask Overpass.
3. *GeoJSON.* The same export as GeoJSON. Lines are joined where they share a coordinate, as GeoJSON has no node numbers.
4. *City limit.* The downloads hold the district of Belagavi but no municipal limit. On overpass-turbo: `rel["boundary"="administrative"]["name"~"Belagavi|Belgaum"](15.7,74.3,16.0,74.8);out geom;`. Look at the result: use the one with the municipal corporation's `admin_level`, save it as GeoJSON, give it with `--boundary`.
5. *Heights.* https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N15_00_E074_00_DEM/Copernicus_DSM_COG_10_N15_00_E074_00_DEM.tif

Google Maps and its pictures may not be used: its terms do not allow copying or tracing.

## What the build does

1. Reads all sources into one form (`readers.py`).
2. Projects WGS84 to UTM zone 43 north, EPSG:32643, and divides by the scale of the projection at the origin, so one unit is one true metre. `frame` in `index.json` holds the origin; `js/city/geo.js` turns metres back into latitude and longitude.
3. Makes the road graph out of shared OpenStreetMap nodes (`roads.py`). Nodes that lie close together on dual carriageways become one junction. Roads that cross without a shared node pass over each other. Widths and lanes come from `width` and `lanes`, else from `classes.json`.
4. Works out the paved surface of each junction, then heights: land, smoothed roads, ramps, bridges with at least 5 m of room, underpasses.
5. Places buildings by their outlines, with courtyards, and trims those that stand on a road. Use and height come from tags, else from a fixed rule that gives the same answer each time. Each building carries a mark that says what is known.
6. Finds free plots for loading yards, fuel stops and workshops near the wished places, only where a 16 m lorry can get round the corners.
7. Cuts everything into squares of 512 m and writes the files, then measures the result (`validate.py`).

### Files

| File | Holds |
| --- | --- |
| `index.json` | frame, size, landmarks, places, yards, squares, credits |
| `roads.json` | classes, names, junctions, roads. Kept in memory as a whole, so routes never stop at a square |
| `land.json` | heights, ground cover, water, railway, trees |
| `s/<i>_<j>.json` | the buildings of one square, fetched when the truck comes near |
| `overview.json` | the small map of the page where a career begins: main roads, railway, water, yards, landmarks. `overview.py` makes it from the three files above |
| `soil.jpg`, `trees.png` | colour of the ground, and how much of each place lies under trees, from Sentinel-2. North at the top, 116 m wider than the map on each side |
| `report.json` | counts, where each width and height came from, checks. The game does not read it |

## Another city: Hubballi, Dharwad, Goa, Kolhapur, Pune

1. Copy `cities/belagavi.json` and change `id`, `name`, `bbox`, `origin`, `epsg`, `areas`, `langs`, `landmarks`, `yards`, `fuels`, `repairs`. All five lie in zone 43, EPSG:32643. Elsewhere in India the zone is `floor((longitude + 180) / 6) + 1`.

| City | Origin, latitude and longitude | Height picture |
| --- | --- | --- |
| Hubballi | 15.35, 75.13 | N15 E075 |
| Dharwad | 15.46, 75.01 | N15 E075 and N15 E074 |
| Goa (Panaji) | 15.49, 73.83 | N15 E073 |
| Kolhapur | 16.70, 74.24 | N16 E074 |
| Pune | 18.52, 73.86 | N18 E073 |

2. Run fetch.py, build.py and overview.py. Read the lines `connected`, `room under bridges` and `checks`.
3. Copy `js/maps/belagavi.js`, change the id, names, folder and yards, and add it to `js/maps/index.js`. Give each yard its goods in `js/jobs.js` (`CARGO`, `SHIPS`).
4. Write a `CREDITS.md` beside the data.

Distances far from the origin stay exact: squares hold positions from their own corner, and `Frame.rebase` moves the origin. Joining several cities into one drive would use that; the game does not do it yet.

## Landmarks

`landmarks` in the city file holds name, place and `basis`, the evidence for the place. Without evidence the landmark is not placed. To put a model there, add a GLB or glTF file to the city's data folder and

```
"model": { "file": "models/fort-gate.glb", "yaw": 30, "scale": 1, "lift": 0, "clear": 40, "solid": [12, 6, 9] }
```

`clear` takes away imported buildings within so many metres, `solid` is half width, half depth and height of what a truck hits. Only models that you made or that a free licence covers. No model is included: until there is one, a name board marks the spot.

## Look at the result

In the game, press F3 twice on a city map: road numbers, widths known or assumed, lane directions, junction nodes, building outlines by source, heights, squares, collision shapes, missing data, and the latitude and longitude of the truck.

## Known gaps in the Belagavi data

One traffic signal, no turn restrictions, no height or weight limits, almost no building heights. RPD Circle has no name in the data and was found as the junction of Deshmukh Road and GSS Gogte College Road. Auto Nagar was not found by name. Whoever adds these to OpenStreetMap improves the next build.

The lines of side-by-side roads are some metres out in the source. Where a street crowds a two-way main road on one side and the other side has room, `shove()` in `roads.py` moves the main road over by up to 2.5 m and says so in the report (`moved_over_to_make_room`). No other line is moved.
