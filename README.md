# ALTAVIA

An alpine driving game that runs in the browser, on phones and PCs. One 24.9 km road in seven stages: lakeside cliffs, old forest, a stone village, a black gorge, a snowbound pass, vineyards, and a harbour town after dark.

**Play:** https://sc-likes-to-code.github.io/altavia/

## What is in it

- **An opening that is part of the drive**: loading follows the real height profile of the road past pictures of its seven places, the last picture turns into a live film of your car, and any key starts the engine
- **Free drive** among other racing cars, with light that changes along the road, from after-rain to night
- **Championship**: seven races from first light to night, each with its own weather, with points, a grid that puts the leader at the back, a table after every round and a trophy at the end. Your place is kept between visits
- **A driver in every car**: race suit, belts, helmet and gloves in the colours of the car, with goggles and an open helmet in the Classica. The hands turn the wheel and change gear, and the head looks into the corner.
- **Replays**: watch any race or time trial again, filmed from the roadside, a helicopter and the cars themselves, or pick the camera and the car yourself. Slow it down, jump to the best moment, take photos, and save a video clip with sound
- **Style points**: slides, close passes, clean corners, slipstreams and overtakes build a chain that multiplies up to five times. Drive calmly for a moment to keep it, or hit something and lose it. Your best is kept for each road
- **Daily challenge**: one road, car, sky and goal each day, the same for everyone: beat the clock, race from the back, or a style run. Medals, a run of days, and a result you can share as text and a picture
- **Road race** against rivals at three levels, with live gaps to the cars ahead and behind, and **time trial** for gold, silver and bronze times and against the ghost of your best run
- **A proper finish**: a start and finish arch at every stage, slow motion over the line, confetti and fireworks for the first three, a podium, medals, and your best result kept for each stage
- **Drive or race with a friend** on any two devices, by code or link
- **Three cars** modelled for this game: Serano GT-S, Serano Vento R and the 1974 Classica 2900, each with a full race body kit, plus three racing cars to meet on the road
- **Garage**: any paint colour, five finishes, four race liveries with your own number, stripes, race or road bodywork, six wheel designs, leather, tint, number plate, engine stages, tyres, wing and chassis set-up; the Cabin tab puts you in the driver's seat to look around
- **Seven skies, rain, snow on the pass, and wet roads** with screen-space reflections, drops on the windscreen and working wipers
- **Six cameras**, including a driver's seat with live instruments, plus a rear-view mirror and a rear camera with guide lines for reversing
- **Photo mode** with ten ready-made angles, free movement, focus, background blur, speed blur, nine looks, seven picture shapes, captions and borders, a choice of time of day, and a four-view sheet
- **Damage** you can see and feel, with repair

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Steer | A D or left and right | Left stick |
| Accelerate, brake | W S or up and down | Triggers |
| Handbrake | Space | A |
| Gears (manual) | E and Q | Bumpers |
| Camera | C | Y |
| Rear camera: while held, on or off | B, X | Right stick press |
| Return to road | R | B |
| Lights, horn, cruise | L, H, K | D-pad up, left stick press, X |
| Mirror, drive mode | V, T | D-pad down, left |
| Map, photo mode, quick photo, radio | M, P, O, N | View |
| Pause | Esc | Menu |

Every key can be changed in Settings. On a phone, choose slider, buttons, wheel or tilt steering, and set the size, opacity and side of the controls.

## Run it locally

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

`npm run build` writes the site to `dist`. `npm test` checks that the opening matches the road, the road geometry, that everything at the roadside is solid, that the championship adds up, that the hands stay on the steering wheel, that replays put the cars back where they were, that style points are earned and lost fairly, that the daily challenge is the same for everyone and can be won, that the finish and the photo angles fit everywhere on the road, and drives every car through performance laps, crashes and some deliberately bad driving.

## Driving with a friend

One player creates a six-character code, the other types it or opens the link. The public [PeerJS](https://peerjs.com) server introduces the two browsers, then driving data goes directly between them, so each device can see the other's network address. Some strict company or school networks block direct connections.

## How it is made

Written in TypeScript with three.js. The road, terrain, bridges, tunnels, vineyards and villages are generated at load from a curvature description in `src/world/routeData.ts`. Cars are modelled by the Python scripts in `tools` and exported as compressed glTF. Engine sound and music are synthesised live, so there are no audio files.

See [docs/CREDITS.md](docs/CREDITS.md) for asset sources.
