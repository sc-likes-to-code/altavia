# ALTAVIA

An alpine driving game that runs in the browser, on phones and PCs. One mountain road climbs from a lake, through old forest and a gorge, to a village and a high viaduct.

**Play:** https://sc-likes-to-code.github.io/altavia/

## What is in it

- **Free drive** with traffic and light that changes along the road, from after-rain to dusk
- **Road race** against rivals at three levels, and **time trial** against the ghost of your best run
- **Three cars** modelled for this game: Serano GT-S, Serano Vento R and the 1974 Classica 2900
- **Garage**: any paint colour, five finishes, stripes, six wheel designs, leather, tint, number plate, engine stages, tyres, wing and chassis set-up
- **Seven skies, rain, and wet roads** with screen-space reflections
- **Six cameras**, including a driver's seat with live instruments, plus a rear-view mirror and a photo mode with focus and depth of field
- **Damage** you can see and feel, with repair

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Steer | A D or left and right | Left stick |
| Accelerate, brake | W S or up and down | Triggers |
| Handbrake | Space | A |
| Gears (manual) | E and Q | Bumpers |
| Camera, look back | C, B | Y, right stick press |
| Return to road | R | B |
| Lights, horn, cruise | L, H, K | D-pad up, left stick press, X |
| Mirror, drive mode | V, T | D-pad down, left |
| Map, photo mode, radio | M, P, N | View |
| Pause | Esc | Menu |

Every key can be changed in Settings. On a phone, choose slider, buttons, wheel or tilt steering, and set the size, opacity and side of the controls.

## Run it locally

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

`npm run build` writes the site to `dist`. `npm test` drives every car through performance and lap checks.

## How it is made

Written in TypeScript with three.js. The road, terrain, bridges, tunnel and village are generated at load from a curvature description in `src/world/routeData.ts`. Cars are modelled by the Python scripts in `tools` and exported as compressed glTF. Engine sound and music are synthesised live, so there are no audio files.

See [docs/CREDITS.md](docs/CREDITS.md) for asset sources.
