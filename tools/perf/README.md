# Measuring the game

Open the game with `?bench` at the end of the address. It drives the same places with the same traffic, weather and hour, 60 seconds each, and shows a table that can be copied. Nothing is saved meanwhile.

- `?bench=cabin,rain` only these places. Names: menu, yard, cabin, chase, reverse, highway, hairpins, traffic, rain, night, rainnight, slow
- `&seconds=20` shorter turns
- `&quality=high` another graphics level (low, medium, high, ultra)

While playing, the key End (or Settings, Graphics, Performance monitor) shows the same numbers live.

`preload.mjs` writes the list of program files into `index.html`. Run it after adding or removing a file under `js/`.
