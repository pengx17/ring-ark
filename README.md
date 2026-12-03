# 星海山水 / Ring Ark

A ring-shaped habitat turning in space, with mountains, a river and a lake inside, to walk, raft and fly through. Built with three.js on WebGPU. Play: https://pengx17.github.io/ring-ark/

## Build

```
npm i
node build.mjs
```

This writes `ringship.html`. Serve the folder with any static server (for instance `npm start`) and open `ringship.html` in a browser with WebGPU: a current Chrome, Edge, Safari or Firefox.

Where things are: `src/main.js` starts it all; `src/terrain.js` is the land, `src/tsl_terrain.js` the water, `src/build.js` and `src/village.js` what is built on it, `src/veg.js` and `src/trees.js` what grows, `src/stroke.js` and `src/hatch.js` the way in.

## Inspired by

- **The Witness** (Thekla, Inc., 2016): big clear shapes, clean colours, light and shade that say what things are.
- **Outer Wilds: Echoes of the Eye** (Mobius Digital, 2021): a world inside a ring, a river that runs round it, rafts, a gorge and a dam.

Only ideas were learned from them. No code, models, textures, sounds or text of these games are used. This is a fan's homage, not connected with or endorsed by their makers; the names belong to their owners.

## Built on

Other people's code used here: see `LICENSES.txt`. Textures: [ambientCG](https://ambientcg.com) (CC0). Sounds and music: made with ElevenLabs.

## Licence

The code is under the MIT licence (`LICENSE`). Parts adapted from other projects keep their own notices (`LICENSES.txt`). The sounds and music were made with ElevenLabs and are included for building and playing this project; ElevenLabs' terms apply to any other use of them.
