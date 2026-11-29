# Third-party notices

This project includes third-party code. The MIT License requires that the
copyright notice and permission notice accompany any copy or substantial portion
of the software, so this file must ship with the game.

---

## pixelfx — `src/pixelfx/**`

The pixel-art VFX runtime and effect modules under `src/pixelfx/` are adapted
from the **pixelfx** project and from the Sprite Fusion pixel-art VFX series.

- **pixelfx** — <https://github.com/patch-gg/pixelfx>
- **Sprite Fusion pixel art VFX** — <https://www.spritefusion.com/pixel-art-vfx>
- **Hollow Crown** (character rig / act system) —
  <https://github.com/rehan-remade/hollow-crown>

Copyright (c) 2026 Hugo Duprez
Copyright (c) 2026 rehan-remade

Individual files carry their own source URL in a header comment; retain those
comments when modifying or moving the files.

Effects in use, with their upstream references:

| Local module | Upstream reference |
| --- | --- |
| `core/sim.js` | Sprite Fusion pixel-art VFX |
| `core/act.js` | rehan-remade/hollow-crown |
| `fx/arcane/*` | spritefusion.com/pixel-art-vfx/energy |
| `fx/holy/_lib.js` | spritefusion.com/pixel-art-vfx/sparkle |
| `fx/ice/_lib.js` | spritefusion.com/pixel-art-vfx/ice |
| `fx/ice/snowflake-burst.js` | spritefusion.com/pixel-art-vfx/ice |
| `fx/impacts/_lib.js` | spritefusion.com/pixel-art-vfx/explosion |
| `fx/impacts/crit-hit.js` | spritefusion.com/pixel-art-vfx/impact |
| `fx/lightning/_lib.js` | spritefusion.com/pixel-art-vfx/lightning |
| `fx/lightning/charge-up.js` | spritefusion.com/pixel-art-vfx/energy |

### MIT License

```
MIT License

Copyright (c) 2026 Hugo Duprez
Copyright (c) 2026 rehan-remade

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## Runtime dependencies

| Package | License | Used for |
| --- | --- | --- |
| `canvas-confetti` | ISC | celebration bursts in `main.js` |

Development-only tooling (`vite`, `vitest`, `jsdom`) is not distributed with the
built game. Run `npx license-checker --summary` for the full dependency tree.
