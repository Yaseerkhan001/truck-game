// What can be carried: weight, size, centre of gravity, value, how fragile it is and how it is tied down.
// h: height of the load's centre above the deck in metres. value: rupees per tonne. mu: grip of the load on the deck.
export const GOODS = {
  cotton: { name: 'Cotton bales', on: ['haul', 'box', 'curtain'], look: 'tarp', h: .85, value: 160000, mu: .5, tons: [8, 12] },
  bangles: { name: 'Glass bangles', on: ['haul', 'box'], look: 'tarp', h: .8, value: 240000, fragile: 1, mu: .4, tons: [5, 8] },
  steelware: { name: 'Kitchen steel', on: ['haul', 'box', 'curtain'], look: 'tarp', h: .8, value: 190000, mu: .4, tons: [12, 16] },
  coils: { name: 'Steel coils', on: ['flat', 'haul'], look: 'coils', h: .62, value: 62000, mu: .3, tons: [20, 27] },
  rice: { name: 'Sona masoori rice', on: ['haul', 'curtain'], look: 'sacks', h: .75, value: 52000, mu: .5, tons: [16, 24] },
  turmeric: { name: 'Turmeric sacks', on: ['haul', 'box'], look: 'sacks', h: .75, value: 140000, mu: .5, tons: [9, 14] },
  pots: { name: 'Clay pots', on: ['haul', 'box'], look: 'tarp', h: .7, value: 90000, fragile: 1, mu: .4, tons: [5, 8] },
  bricks: { name: 'Red bricks', on: ['haul', 'flat'], look: 'bricks', h: .5, value: 9000, mu: .55, tons: [18, 24] },
  tiles: { name: 'Roof tiles', on: ['haul', 'curtain'], look: 'bricks', h: .5, value: 24000, fragile: .7, mu: .5, tons: [13, 18] },
  granite: { name: 'Granite blocks', on: ['flat', 'haul'], look: 'granite', h: .6, value: 30000, mu: .4, tons: [22, 28] },
  timber: { name: 'Teak timber', on: ['logs'], look: 'logs', h: .95, value: 110000, mu: .45, tons: [16, 25] },
  rods: { name: 'Steel rods', on: ['flat'], look: 'rods', h: .45, value: 62000, mu: .3, tons: [18, 27] },
  cane: { name: 'Sugarcane', on: ['flat', 'haul'], look: 'cane', h: .95, value: 3400, mu: .55, tons: [12, 18] },
  sugar: { name: 'Sugar bags', on: ['haul', 'curtain'], look: 'sacks', h: .75, value: 42000, mu: .5, tons: [18, 25] },
  cashew: { name: 'Cashew nuts', on: ['haul', 'box'], look: 'sacks', h: .7, value: 480000, mu: .5, tons: [9, 14] },
  pipes: { name: 'Water pipes', on: ['flat'], look: 'pipes', h: .7, value: 58000, mu: .25, tons: [11, 20] },
  machine: { name: 'Excavator', on: ['low'], look: 'digger', h: 1.1, value: 220000, mu: .4, tons: [21, 23], wide: true },
  roller: { name: 'Road roller and generator', on: ['low', 'flat'], look: 'roller', h: .95, value: 180000, mu: .4, tons: [14, 18] },
  mango: { name: 'Alphonso mangoes', on: ['reefer'], look: 'inside', h: 1.0, value: 150000, fragile: .6, mu: .4, tons: [10, 18], temp: 12 },
  fish: { name: 'Frozen fish', on: ['reefer'], look: 'inside', h: 1.0, value: 260000, mu: .4, tons: [14, 24], temp: -18 },
  veg: { name: 'Tomatoes and onions', on: ['reefer', 'box'], look: 'inside', h: .95, value: 32000, fragile: .4, mu: .45, tons: [10, 20], temp: 10 },
  parcels: { name: 'Online shopping parcels', on: ['box', 'curtain'], look: 'inside', h: 1.05, value: 320000, fragile: .3, mu: .35, tons: [5, 11] },
  furniture: { name: 'Wooden furniture', on: ['box', 'curtain'], look: 'inside', h: 1.0, value: 150000, fragile: .5, mu: .35, tons: [5, 9] },
  medicine: { name: 'Medicine', on: ['reefer', 'box'], look: 'inside', h: 1.0, value: 900000, fragile: .4, mu: .4, tons: [4, 9], temp: 5 },
  export: { name: 'Export container', on: ['container'], look: 'box40', h: 1.2, value: 210000, mu: 2, tons: [16, 25] },
  import: { name: 'Imported machine parts', on: ['container'], look: 'box40', h: 1.1, value: 340000, fragile: .2, mu: 2, tons: [12, 22] },
  diesel: { name: 'Diesel', on: ['fuel'], look: 'inside', value: 92000, liquid: true, tons: [8, 24], danger: true },
  petrol: { name: 'Petrol', on: ['fuel'], look: 'inside', value: 98000, liquid: true, tons: [8, 21], danger: true },
  milk: { name: 'Fresh milk', on: ['milk'], look: 'inside', value: 55000, liquid: true, tons: [9, 23], temp: 4 },
  water: { name: 'Drinking water', on: ['water'], look: 'inside', value: 900, liquid: true, tons: [8, 22] },
  cement: { name: 'Loose cement', on: ['cement'], look: 'inside', value: 7500, tons: [18, 26], mu: .9, h: 1.0 },
  sand: { name: 'River sand', on: ['tipper'], look: 'heap', h: .85, value: 2200, tons: [16, 25], mu: .7 },
  gravel: { name: 'Crushed stone', on: ['tipper'], look: 'heap', h: .85, value: 1800, tons: [16, 25], mu: .75 },
  cattle: { name: 'Buffaloes', on: ['cattle'], look: 'inside', h: .9, value: 160000, fragile: .8, tons: [5, 9], mu: .6 },
};
export const TIES = { doors: ['doors', 'Doors shut and locked'], ropes: ['ropes', 'Ropes and tarpaulin tied'], straps: ['straps', 'Ratchet straps tight'], chains: ['chains', 'Chains and binders tight'], locks: ['twist locks', 'Twist locks closed'], valves: ['valves', 'Lids and valves shut'], tarp: ['tarpaulin', 'Tarpaulin pulled over'] };
// Accident-free holding force of each fixing, as a share of the load's weight
export const HOLD = { doors: .55, ropes: .55, straps: .75, chains: 1.0, locks: 2, valves: 9, tarp: 9 };
export const goodsFor = id => Object.entries(GOODS).filter(([, g]) => g.on.includes(id)).map(([k]) => k);
