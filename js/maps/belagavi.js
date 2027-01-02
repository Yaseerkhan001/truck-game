// Belagavi, Karnataka, from OpenStreetMap data. The streets, junctions, buildings, water, railway and heights are imported by tools/city; nothing of them is drawn by hand.
// Yards, fuel stops and workshops are made up for the game and stand on plots that are free in the data. See data/cities/belagavi/ and tools/city/README.md
export default {
  id: 'belagavi', name: 'Belagavi city', place: 'Belagavi', region: true, city: 'data/cities/belagavi/', short: 'The real streets, buildings and hills of the city, metre for metre, from OpenStreetMap.', blurb: 'The real streets of Belagavi from OpenStreetMap, one metre for one metre: Udyambag, Tilakwadi and RPD Circle up to Chennamma Circle and the Fort. 7 by 7 km, 600 km of road.',
  seed: 41, driveSide: -1, half: 3584, limit: 50, townLimit: 40, hours: true, langs: { plateau: ['en', 'kn', 'mr'], coast: ['en', 'kn', 'mr'] }, towns: [], closures: null,
  // Names only, for lists that are shown before the map is loaded. Their places come from the map data
  depots: [
    { id: 'udy', name: 'Udyambag Goods Yard', about: 'In the industrial area in the south-west. Castings, machine tools, pumps' },
    { id: 'fdy', name: 'Udyambag Foundry', about: 'On Congress Road, towards Tilakwadi. Pig iron, engine blocks, hydraulic parts' },
    { id: 'sta', name: 'Station Goods Shed', about: 'On Congress Road, 400 m from the railway station. Cement, fertiliser, parcels' },
    { id: 'sha', name: 'Shahapur Weavers Depot', about: 'In the old town, 300 m from Nath Pai Circle. Sarees, cotton yarn, loom parts' },
    { id: 'frt', name: 'Fort Road Warehouse', about: 'Near the Fort and Ashoka Circle. Kunda sweets, groceries, vegetables' },
    { id: 'brk', name: 'Angol Brick Works', about: 'At the south end of the city, 2 km from RPD Circle. Bricks, roof tiles, clay pots' },
  ],
  // Shown on the small map where a career begins
  marks: [['RPD Circle', 0, [0, 2.4]], ['Rani Chennamma Circle', 0, [0, 1]], ['Belagavi Railway Station'], ['Nath Pai Circle'], ['Belagavi Fort', 1], ['Tilakwadi', 1]], // 1: the name stands on the left of its dot. [right, down]: moved, in hundredths of the map
  credit: 'Map data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>, <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a> (ODbL). Heights: Copernicus DEM. <a href="data/cities/belagavi/CREDITS.md" target="_blank" rel="noopener">All sources</a>',
};
