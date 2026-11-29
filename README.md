# EPHÉMÈRE — 泡沫の残響 (Echo of Ephemera)

A one-screen browser game about weaving star veins before the world forgets itself.
Drag across the concentric astral dial to link stars of the same colour; close a loop
and the eclipse releases. Each depth hides a larger titan of oblivion.

Built as a static, client-side game: vanilla JS modules + Canvas + Web Audio, bundled
by Vite. No backend, no framework, no runtime dependencies beyond a confetti library.

## Run it

```bash
npm ci
npm run dev        # http://localhost:3000
```

```bash
npm test           # unit + DOM smoke tests (Vitest + jsdom)
npm run build      # production bundle into dist/
npm run preview    # serve the built bundle
```

Requires Node 20–22 (`engines` in package.json; `.nvmrc` pins 22).

## How to play

| Action | Effect |
| --- | --- |
| Drag between stars of the same colour | Weave a chain; longer chains multiply damage |
| Return to the first star (4+ links) | Close the orbit: **COSMIC ECLIPSE**, bonus damage and shards |
| Tap the companion, Lapis | Voice line and a dialogue line |
| 刻の逆行 (Reversal) | Rewinds time for 6 s: freezes the titan's countdown, +50% chain damage |
| 天球調相 (Align) | Rotates the inner and outer orbits into alignment |
| 儚き絶唱 (Burst) | Fires when resonance is full: a large percentage of the titan's max HP |
| 追憶昇華 (Transcend) | Prestige: convert the run into permanent perks, then start again |

The titan's countdown pauses while a modal is open or the tab is in the background,
so reading is never punished.

## Project layout

```
index.html            single-page shell: header, 3-column workspace, modals
style.css             all styling, including responsive + reduced-motion rules
main.js               game orchestration: DOM, events, combat, rendering, story
state.js              pure game state: economy, scaling, save/load   <-- unit tested
assets.js             BASE_URL-aware asset URL builder (needed for GitHub Pages)
ring_field.js         the concentric dial: input, link rules, animation loop
companion.js          Lapis controller over the markup in index.html
sound.js              Web Audio synthesis + cached voice playback
ambient.js            background particle canvas
recorder.js           optional in-game screen recorder (getDisplayMedia)
src/pixelfx/**        vendored pixel-art VFX engine (MIT, see THIRD_PARTY_NOTICES.md)
tests/**              Vitest suites (state, boot, dial, skills, a11y, assets)
scripts/              demo-clip renderer (not needed to build or run the game)
```

### Where to change what

- **Balance / progression** → `state.js` (`calcStats`, `setupBossForDepth`,
  `resonanceRequirement`). Keep boss HP and player damage on one curve; `state.test.js`
  and `skills.test.js` assert the shapes.
- **New UI element** → add it to `index.html`, then add its id to `REQUIRED_IDS` in
  `tests/boot.test.js`. That test is what stops a rename from blanking the screen.
- **New image** → put it in `public/assets/`, reference it through `asset('name.webp')`
  or a root-relative `/assets/...` URL, and run `npm test` (it fails on missing files,
  stale `.png` names and unreferenced images).

## Deployment

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on every push to
`main`. Because this is a *project* site served from `/game2/`, `vite.config.js` sets
`base` when running in Actions, and `public/` assets go through `asset()` so their URLs
are rewritten too. `.github/workflows/ci.yml` runs `npm ci`, the tests and a build on
pull requests — `npm ci` fails if the lockfile and manifest have drifted apart.

## Demo clips

`docs/DEVELOPMENT_MEMORY.md` describes the per-version clip archive. The renderer is
optional and needs Pillow:

```bash
python3 scripts/generate_demo_clips.py --version 2.0
```

It refuses to overwrite existing clips unless given `--force`.

## Licensing

Original game code and art are unlicensed/私有 unless stated otherwise. The
`src/pixelfx/` subtree is third-party MIT code — see `THIRD_PARTY_NOTICES.md` for
attribution, which must be kept with any distribution.
