// Highway map. A map is plain data: add another file like this one and list it in maps/index.js.
// Road keys such as 0.62 mean "62% of the way from corner 0 to corner 1". Corners are [x, z, bend radius].
export default {
  id: 'highway', name: 'Ghat Highway', blurb: 'Two-way road, two towns, a ghat climb with hairpins and a river bridge.',
  seed: 11, driveSide: -1, // -1 = left-hand traffic
  road: {
    verts: [[-1250, 300, 170], [-1250, -820, 110], [-800, -870, 44], [-1130, -1130, 44], [-560, -1330, 150], [200, -1000, 200], [900, -1300, 150], [1350, -600, 170], [1000, 100, 200], [1300, 800, 170], [600, 1250, 170], [0, 800, 170], [-700, 1200, 180]],
    heights: [[0.08, 13], [0.88, 13], [1.4, 27], [2.0, 44], [3.0, 64], [3.95, 82], [4.28, 74], [4.72, 74], [5.4, 50], [6.1, 26], [6.92, 26], [7.6, 17], [8.25, 13], [8.8, 13], [9.6, 30], [10.2, 38], [10.8, 38], [11.6, 56], [12.3, 40]],
  },
  // The lie of the land, for gen/ghats.js. basin: valley floor (x, z, radius). ranges: crest lines with their rise and width. spurs: ridges that reach into the valley. knolls: granite hills (x, z, radius, height)
  land: {
    top: 860, far: 520, roll: 50, basin: [60, 30, 1500], slips: 9,
    ranges: [{ at: [[-3000, -7000], [-2500, -3300], [-1750, -1850], [-600, -2300], [900, -2700], [2600, -4300], [6000, -5200]], h: 900, w: 820 }, { at: [[-6000, -1500], [-2900, -700], [-2500, 900], [-2900, 2600], [-3300, 6500]], h: 720, w: 760 }, { at: [[-1700, 2900], [300, 2600], [1900, 2900], [4200, 3900]], h: 470, w: 640 }, { at: [[3000, -900], [3600, -2400]], h: 380, w: 560 }],
    spurs: [[[-1750, -1750], [-1010, -1010], 330], [[-420, -2100], [-160, -1420], 240], [[-2100, 500], [-1580, 380], 240]],
    gap: { at: [[1300, 420], [2600, 500], [6000, 300], [10200, 900]], w: 330 },
    knolls: [[-560, -330, 250, 104], [-330, -110, 150, 46], [160, -480, 170, 58], [-520, 420, 215, 78], [1020, -560, 130, 40]],
  },
  lake: { x: 470, z: 240, r: 340 },
  river: [[470, 240], [830, 430], [1150, 450], [1500, 380], [1900, 520], [2600, 420]],
  bridge: { at: 8.5, half: 62 },
  tunnel: { at: 7.27, half: 45, name: 'Kottigere Tunnel' }, // the road is straight there and the hills rise on both sides
  ghat: [1.25, 4.1],
  limit: 60, townLimit: 40,
  towns: [
    { name: 'Nandipura', at: .64, half: 230 },
    { name: 'Kottigere', at: 6.62, half: 180 },
  ],
  depots: [
    { id: 'port', name: 'Nandipura Goods Yard', at: .25, half: 50, depth: 74, kind: 'containers' },
    { id: 'mill', name: 'Kottigere Rice Mill', at: 6.26, half: 44, depth: 70, kind: 'factory' },
    { id: 'timber', name: 'Hosabetta Brick Works', at: 10.5, half: 50, depth: 74, kind: 'bricks' },
  ],
  repairs: [{ id: 'fix1', at: .385, name: 'Nandipura Truck Works' }, { id: 'fix2', at: 4.73, name: 'Ghat View Motors' }, { id: 'fix3', at: 10.72, name: 'Hosabetta Truck Works' }],
  fuel: { name: 'Ghat View Dhaba', at: 4.5, half: 58, depth: 52 },
};
