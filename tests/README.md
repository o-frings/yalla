# Tests

`npm test` runs every suite against the app in this repo, in WebKit (the iPhone's engine), and prints one line per suite run with its PASS count and any FAIL lines. It exits with an error when any check fails, a suite crashes, or a suite passes nothing.

- `npm install` once (installs Playwright); `npx playwright install webkit` if the browser is missing.
- `node tests/run.mjs batchK av7` runs only those suites; `--jobs 8` runs more at once; `--app path` tests another copy of the app.
- On GitHub two Macs share the work (`--shard 1/2` and `--shard 2/2`); the site goes live only when both pass. `--list` names the runs of a shard. A new suite that takes over half a minute gets a line in `SECS` in `run.mjs`, so that both Macs stay equally busy.
- `npm run test:perf` prints how long a 3D frame takes per exercise family (informational).
- Screenshots some suites take land in `tests/out/` (ignored by git).

What the suites cover:

- `batchB` … `batchO`: the flat exercise figures, batch by batch: balance (the centre of mass over the base of support), loads hanging straight, cables taut, natural knee and elbow bends, segment lengths.
- `figapp`: the figures inside the app: the info sheet, captions, the mistake toggle, previews, and that every exercise has a figure.
- `av7`, `av8`, `av9`: the 3D exercise figures on the avatar: hands closing round every handle (never into it), planted feet where the flat figure has them, mistakes shown in red, the head clear of bars, one-arm exercises, landmines, rings, balls.
- `coverage`: every exercise name in the app has a figure; no flat figure stretches a leg or the trunk past its bone; the sheet keeps one 3D canvas.
- `av3app`, `av4phys`, `av5`, `av6`, `avatar`, `neck`, `std`, `own`, `meas`, `mmap`: the 3D avatar on the Me page: shape, proportions, face, hair, muscle sizes, measurements, the muscle map.
- `swkeep`, `final`, `step4`, `newex`, `cardio2`, `copyset`, `sessbody`, `suggest`: the service worker's caches, app flows, new exercises, cardio, copying a set, the session card's Chart / Body switch, a free workout's suggested exercises.
- `joints`, `spine`, `mussize`: every exercise's 3D joints within their ranges (av3.js JOINT_RANGE) and its elbows folding on their hinge, the low back neither rounded nor hyper-arched in any exercise, each muscle sized on its own.
- `hangsmooth`: hanging lifts, presses, a pulldown and the burpee sampled about every drawn frame; the 3D shoulder, elbow and hand never step much further than the flat figure's own joints do.
- `bodyedit`: the Adjust menu (Muscles, Fat & skin, Frame): every muscle and every bone has exactly one slider at any split, no part moves another's, settings from earlier versions keep their shape.
- `context`: the system takes the 3D drawing context away (low memory, a graphics restart); the figure on show comes back by itself from the same side and at the same zoom, and a loss on another canvas changes nothing.
- `zoom`: two fingers, the button and a double tap zoom the 3D body and the exercise figures (3D and flat); taps still find the muscle under them, and the enlarged body stands still.
- `fat`: body fat: the standard shares of the ten places for a man and a woman, always 100% together however they are moved; the layer's thickness on the standard bodies against ultrasound values; the body grows where a share grows and taped girths hold; the Fat & skin page (sliders that follow each other, the lit place, a tap on the body, separate settings and reset for each sex)
- `models`: the training models on constructed logs: seldom "growing" without a gain and mostly with 1% a week; a missed week and another machine change nothing; rising and falling lifts; the effort estimate after a long break and for long sets; readiness from how the lifts go
- `health`: the Healthspan page in both themes: the questions and what each answer closes here, on Home and on Workout, the chair and balance tests, blood pressure and pulse, the backup file, the sources and three phone widths. Its rules run without a browser in `research/healthspan.test`, over every combination of answers
- `home`: the home screen in both themes: today's session with its loads and the body, the recovery question and what it changes, the 20-minute session, rest, the week's bars, each next step doing what it says with Undo, the easy week, the 3D body moving between pages, and three phone widths
- `fullskin`: an exercise in full screen (from the sheet and the press-and-hold preview, in 3D and flat) keeps playing with all its buttons and goes back where it was; the skin's transparency from solid to the bare muscles, 60% being the standard look, with the muscles' colours on a solid skin.
- `mma`: the shadowboxing rounds: on five bodies, over every technique, every round and the stance turned to either side, no limb goes into the body, planted feet stay put, wrists stay straight and nothing jumps; every technique does what its name says while the other hand guards; poses, rounds and breaking come by turns, and a round cut short ends soon.
- `me`: the Me page: the order of its zones, its height, all four progress tiles on the first screen, nothing wider than the phone down to 320 px, targets of 44 px, every link from Home landing on something visible, and its states (on hold, weight hidden, stars off, nothing logged).
- `physics`: every movement, technique and pose as a body can do it, on a man and a woman, from the skeleton at 120 moments a second: how hard the floor pushes the centre of mass sideways, up and down, falls and jumps at 9.81 m/s², the zero moment point under the feet and hands, and no joint that snaps. `V=1` prints the numbers. When a movement in av3.js gets new moments, the table `PACE` says how much longer each one takes.
- `moves`: what a tapped muscle answers with, and breaking: on five bodies, over every movement, no limb goes into the body, nothing goes through the floor, planted feet and hands stay put, nothing jumps, the body stays in the picture; a tap in the middle of a movement carries over smoothly; every muscle on the map has its movement; in Adjust the glow is at the tapped point and nothing but the spot answers. Runs in three parts (`node tests/moves.mjs <app> 1/3`).
- `figsmooth`: every exercise's flat figure sampled every 0.01 s; no elbow pops past its hand and shoulder, and no shoulder, hip, hand or foot leaps; the trunk speeds up and slows down no harder than a body can, the same moment is always the same pose, and the end of a rep meets its start.
