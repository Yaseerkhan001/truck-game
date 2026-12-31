// Outside models and pictures. Every line is optional: when a file is missing, slow, broken or too heavy, the game keeps its own built-in model.
//
// Each entry:
//   kind      truck | tree | rock | building | prop | interior  (a .glb or .gltf file), or ground | road  (a picture that tiles)
//   name      what it replaces, see SLOTS in library.js. For truck and interior a free name is allowed together with `at`
//   file      a path inside this project, such as 'assets/trees/neem.glb'. Addresses on other sites are refused
//   licence, by, from    needed: which licence, who made it, where it comes from
//   height    metres from the ground to the top (or `scale`, a plain factor). Buildings without it are fitted to their plot
//   turn      degrees to the left, if the model does not look along +z
//   at        [x, y, z] in metres, truck and interior only: x to the left, y from the road, z forward, in the drawing of the cab (front axle at z 3.75)
//   on        truck only: 'summit' or 'ghatraja'
//   hide      truck only: built-in parts to leave out, from: cab doors grille bar roofbar visor stacks horns decal tank skirts
//   rough     ground and road only: 0 smooth to 1 matt.  relief: height of the bumps, 1 is normal
export default [
  { kind: 'interior', name: 'bottle', file: 'assets/interior/bottle.glb', height: .19, licence: 'CC0 1.0', by: 'Microsoft, for the Khronos glTF sample models', from: 'https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/WaterBottle', note: 'Pictures reduced to 512 px, marks painted over' },
];
