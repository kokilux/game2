# EPHÉMÈRE — 忘却の深淵ダンジョン (Echo of Ephemera)

> **🎮 プレイはこちら (GitHub Pages): [https://kokilux.github.io/ephemere-abyss/](https://kokilux.github.io/ephemere-abyss/)**
> *(リダイレクト前URL: [https://kokilux.github.io/game2/](https://kokilux.github.io/game2/))*

忘却の深淵ダンジョンを巫女ラピスと共に踏破する、見下ろし視点（2D Top-down）の探索型アクションRPG。
プロシージャル生成される広大なダンジョン、未踏エリアを記録するミニマップ、リアルタイム星脈魔法バトル、そしてフロア全域探索による深淵への階層降下。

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

## How to play (操作方法 & ゲームシステム)

| 操作 | アクション |
| --- | --- |
| **W / A / S / D** | プレイヤー（巫女ラピス）の移動 |
| **マウス移動** | 照準（星導の魔導杖の向き） |
| **マウス左クリック長押し** | 星脈魔法弾の連射攻撃 |
| **Space** | 必殺技【儚き絶唱】（ゲージ100%で発動、敵・弾丸を時間停止し全画面大ダメージ） |
| **ミニマップ (画面右上)** | 探索した部屋・通路・ポータル位置をリアルタイム自動マッピング |
| **フロア踏破ポータル** | 階層の全エリア（床タイル96%以上）を探索しきると開放され、次の深淵階層へ進む |
| **記憶の祭壇** | 近づくことで古代の「記憶遺物（レリック）」を調律・獲得 |
| **星の経験値オーブ** | 敵を倒して拾うとレベルアップし、ローグライクな3択強化を選択可能 |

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
