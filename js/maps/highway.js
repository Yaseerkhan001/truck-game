// Highway map. A map is plain data: add another file like this one and list it in maps/index.js.
// Road keys such as 0.62 mean "62% of the way from corner 0 to corner 1". Corners are [x, z, bend radius].
export default {
  id: 'highway', name: 'Ghat Highway', blurb: 'Two-way road, two towns, a ghat climb with hairpins and a river bridge.',
  seed: 11, driveSide: -1, // -1 = left-hand traffic
  road: {
    verts: [[-1250, 300, 170], [-1250, -820, 110], [-800, -870, 44], [-1130, -1130, 44], [-560, -1330, 150], [200, -1000, 200], [900, -1300, 150], [1350, -600, 170], [1000, 100, 200], [1300, 800, 170], [600, 1250, 170], [0, 800, 170], [-700, 1200, 180]],
    heights: [[0.08, 13], [0.88, 13], [1.4, 27], [2.0, 44], [3.0, 64], [3.95, 82], [4.28, 74], [4.72, 74], [5.4, 50], [6.1, 26], [6.92, 26], [7.6, 17], [8.25, 13], [8.8, 13], [9.6, 30], [10.2, 38], [10.8, 38], [11.6, 56], [12.3, 40]],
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
  fuel: { name: 'Ghat View Dhaba', at: 4.5, half: 58, depth: 52 },
};
