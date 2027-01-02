# Belagavi map: sources and licences

The files in this folder were made by `tools/city` from open data. Nothing was traced from Google Maps or any other closed map.

| What | Source | Licence |
| --- | --- | --- |
| Roads, junctions, road names, railway, water, land use, places | © OpenStreetMap contributors, https://www.openstreetmap.org/copyright, read through Overture Maps release 2026-12-16.0 and the raw data exports of the Humanitarian OpenStreetMap Team | Open Database License 1.0 |
| Building outlines | OpenStreetMap, Google Open Buildings and Microsoft ML Buildings, through Overture Maps | Open Database License 1.0 |
| Heights | Copernicus DEM GLO-30. © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA. All rights reserved | Free use with this notice |
| Measured heights of 28,526 buildings | Google Open Buildings 2.5D Temporal, 2023, https://sites.research.google/gr/open-buildings/temporal/ | CC BY 4.0. Changed: averaged over each outline |
| Colours of roofs and soil, trees, line of the fort moat | Contains modified Copernicus Sentinel data 2024 (Sentinel-2 L2A, three days in February) | Free use with this notice |
| Places of worship, schools, police stations, bus stands and their names | © OpenStreetMap contributors, through the Humanitarian OpenStreetMap Team | Open Database License 1.0 |

**These data files are a database derived from OpenStreetMap and are themselves offered under the Open Database License 1.0**, https://opendatacommons.org/licenses/odbl/1-0/. Whoever passes them on, changed or not, must keep this notice and the same licence. The program code of the game is separate work.

## Real, and worked out by the importer

Taken from the data: the line of every road, which roads meet, names, one-way directions, bridges, the outline and place of every building, the railway, lakes and streams, land heights.

Worked out, because the data does not say: most road widths and lane counts (by class of road), the heights of 16,476 buildings, most building uses, seven of the eight traffic signals, five bridges where the highway crosses a street without a junction, footpaths, lamps, poles, shop boards and plants. In the game, F3 twice shows which is which on the spot. The counts are in `report.json`.

Changed, and listed in `report.json`: two flyovers were moved sideways by 1.3 and 2.5 m, because the streets drawn beside them left less than two lanes, and Tahsildar Galli is closed where it would pass under the low end of the SPM Road flyover. Buildings that reached onto a road were cut back, and 524 that stood on one were left out.

Made up for the game: windows, paint, balconies and compound walls of all buildings, and the shape of temples, mosques, churches, statues and of the fort wall above its line. The data gives their place, name and size, not what they look like. Also made up: the loading yards, fuel stops and workshops. They stand on free plots. Shop boards carry general words, not real businesses.
