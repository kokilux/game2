// Everything in public/ is copied verbatim by Vite and its URLs are NOT rewritten
// at build time, so a hardcoded "/assets/..." string keeps pointing at the domain
// root. On GitHub Pages a project site is served from /<repo>/, which turned every
// image into a 404. Build asset URLs here instead.
//
// import.meta.env.BASE_URL is '/' in dev and '/game2/' in the Pages build (see
// vite.config.js). The fallback keeps this importable from plain Node (unit tests).
const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/';

/** asset('character_boss.png') -> '/game2/assets/character_boss.png' on Pages. */
export function asset(path) {
  const clean = String(path).replace(/^\/+/, '').replace(/^assets\//, '');
  return `${BASE}assets/${clean}`;
}
