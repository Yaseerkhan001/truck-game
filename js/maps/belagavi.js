// Belagavi, Karnataka, from OpenStreetMap data. The streets, junctions, buildings, water, railway and heights are imported by tools/city; nothing of them is drawn by hand.
// Yards, fuel stops and workshops are made up for the game and stand on plots that are free in the data. See data/cities/belagavi/ and tools/city/README.md
export default {
  id: 'belagavi', name: 'Belagavi city', place: 'Belagavi', region: true, city: 'data/cities/belagavi/', short: 'The real streets, buildings and hills of the city, metre for metre, from OpenStreetMap.', blurb: 'The real streets of Belagavi from OpenStreetMap, one metre for one metre: Udyambag, Tilakwadi and RPD Circle up to Chennamma Circle and the Fort. 7 by 7 km, 600 km of road.',
  seed: 41, driveSide: -1, half: 3584, limit: 50, townLimit: 40, hours: true, langs: { plateau: ['en', 'kn', 'mr'], coast: ['en', 'kn', 'mr'] }, towns: [], closures: null,
  // Names only, for lists that are shown before the map is loaded. Their places come from the map data
  depots: [{ id: 'udy', name: 'Udyambag Goods Yard' }, { id: 'fdy', name: 'Udyambag Foundry' }, { id: 'sta', name: 'Station Goods Shed' }, { id: 'sha', name: 'Shahapur Weavers Depot' }, { id: 'frt', name: 'Fort Road Warehouse' }, { id: 'brk', name: 'Angol Brick Works' }],
  credit: 'Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a> (ODbL). Heights: Copernicus DEM. <a href="data/cities/belagavi/CREDITS.md" target="_blank" rel="noopener">All sources</a>',
};
