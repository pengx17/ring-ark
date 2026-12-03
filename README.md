# 星海山水 / Ring Ark

![The station seen from space](docs/title.jpg)

A quiet place to wander: a great wheel turning in space, with mountains, a river, a lake and villages laid along the inside of its rim. Walk, ride a raft all the way round, or fly. It runs in the browser, on three.js and WebGPU.

**Play: https://ring-ark.pages.dev** (mirror: https://pengx17.github.io/ring-ark/)

There is no start button. Click, and look at what is in front of you.

| | |
|---|---|
| ![The great ginkgo, and the river climbing the ring behind it](docs/ginkgo.jpg) | ![Maples over the river](docs/maple.jpg) |
| ![Houses hung on the gorge's cliffs](docs/cliff.jpg) | **What is in there:** a gorge cut by two rapids with houses on its cliffs, a lake held by a dam, bamboo, maples, snow, a stair of pools, wetlands, nine villages, a star on the axle, and a few things to find. |

## Browsers

Any browser with WebGPU: a current Chrome, Edge, Safari (macOS 26, iOS 26 or later) or Firefox. There is no WebGL version. Phones and tablets get a lighter scene. If the picture is slow it draws itself a little smaller on its own.

## Controls

| | |
|---|---|
| Mouse | look (Esc lets go of the mouse) |
| W A S D, Shift, Space | walk, run, jump |
| B | ride the raft down the river |
| F | fly (Space up, C down, Q and E roll) |
| 1 to 9 | jump to a place |
| R, M, H | the arrival again, sound on or off, hide the hints |
| Touch | left half of the screen walks, right half looks |

## Build

```
npm i
node build.mjs
```

This writes `ringship.html`. Serve the folder with any static server (for instance `npm start`) and open `ringship.html`. It builds on macOS, Linux and Windows with a current Node.

Where things are:

| | |
|---|---|
| `src/main.js` | start, camera, shadows, picture chain |
| `src/terrain.js`, `src/tsl_terrain.js` | the land; the water |
| `src/build.js`, `src/village.js`, `src/cliffhouse.js` | what is built on it |
| `src/veg.js`, `src/trees.js`, `src/tsl_foliage.js` | what grows |
| `src/sun.js`, `src/sky.js`, `src/mist.js` | the star inside, the planets outside, mist and clouds |
| `src/tsl.js` | the painted light every material shares (TSL) |
| `src/stroke.js`, `src/hatch.js`, `src/chime.js` | the way in, its door, its sound |
| `src/audio.js` | music and the sounds of the land |

There are no 3D model files: everything is shaped in code.

## Inspired by

- **The Witness** (Thekla, Inc., 2016): big clear shapes, clean colours, light and shade that say what things are.
- **Outer Wilds: Echoes of the Eye** (Mobius Digital, 2021): a world inside a ring, a river that runs round it, rafts, a gorge and a dam.

Only ideas were learned from them. No code, models, textures, sounds or text of these games are used. This is a fan's homage, not connected with or endorsed by their makers; the names belong to their owners.

## Built on

[three.js](https://threejs.org). Other people's code used here: see `LICENSES.txt`. Textures: [ambientCG](https://ambientcg.com) (CC0). Sounds and music: made with ElevenLabs.

## Licence

The code is under the MIT licence (`LICENSE`). Parts adapted from other projects keep their own notices (`LICENSES.txt`). The sounds and music were made with ElevenLabs and are included for building and playing this project; ElevenLabs' terms apply to any other use of them.

---

## 中文

星海山水是一个可以慢慢逛的地方：一个在太空里旋转的大轮子，内壁上有山、河、湖和村子。可以走路，可以坐木筏绕一整圈，也可以飞。在浏览器里直接打开：**https://ring-ark.pages.dev**

没有开始按钮。点一下，看看眼前的东西。

需要支持 WebGPU 的浏览器（新版 Chrome、Edge、Safari、Firefox）。操作和构建方法见上面的表。美术和点子学自《见证者》和《星际拓荒：眼之回响》，没有使用它们的代码和素材。代码以 MIT 许可证开源。
