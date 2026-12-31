# Outside models and pictures

The game draws almost everything itself. Files in this folder are extras that take the place of a built-in part.
They are listed in `js/assets/manifest.js`, where every field is explained, and loaded by `js/assets/library.js`.

What happens when a file is missing, slow (over 6 seconds in all), broken, too heavy, or has no licence entry: a note in the
browser console, and the built-in part stays. `GAME.library.report` in the console shows what was used and why not.

| Kind | Replaces | Most triangles |
| --- | --- | --- |
| truck | parts put on or in place of cab, doors, grille, bars, visor, tanks and more | 150,000 |
| tree | mango, neem, banyan, ever, gulmohar, ashoka, coco, areca, bamboo, banana, lantana, shrub, fern (near model and distant pictures) | 12,000 |
| rock | boulder0 to boulder6, the shape only, the stone surface is the game's | 6,000 |
| building | tea stall, bus stop, village house, water tower, painted wall, eating place, provision store, puncture shop | 40,000 |
| prop | motorcycle, person, worker, forklift, transformer, pole, coconut cart, hay cart | 15,000 |
| interior | bottle, or any name with a place in the cab | 25,000 |
| ground, road | grass, dry, laterite, earth, gravel, mud, concrete, canopy, leafy; asphalt (pictures that tile) | |

Models: `.glb` or `.gltf`, standard materials, no bones. Meshopt compression is prepared but has not been tried with a real file. Draco and KTX2 are not supported.

## In use

| File | Source | Licence |
| --- | --- | --- |
| interior/bottle.glb | Khronos glTF sample model "WaterBottle", by Microsoft. Pictures reduced to 512 px, marks painted over | CC0 1.0 |
