#!/usr/bin/env node
/**
 * Render the header lockup (mark + wordmark) to assets/icons.
 *
 * The lockup only ever existed as inline SVG plus live HTML text in the
 * header, so there was no single file to hand a designer or drop in a deck.
 * Re-run this if the mark, the typeface or the brand colours change:
 *
 *   node scripts/render-lockup.mjs
 *
 * Transparent background, 2x, so it drops onto any surface.
 *
 * Playwright is NOT a dependency of this repo, which has two and no build
 * step. This uses whatever Playwright the machine already has, the same
 * arrangement as the hand-rendered assets/og.png. If it is missing, the
 * script says so and the committed PNGs stay as they are.
 */
import { createRequire } from 'node:module';

// Resolved the CommonJS way so a globally installed Playwright is found;
// a bare ESM import only looks inside this project's node_modules.
const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Playwright is not available here. Install it, or run this where it is.');
  process.exit(1);
}

const OUT = process.env.OUT || 'assets/icons';
const MARK = `<svg class="m" viewBox="0 0 24 24" aria-hidden="true">
<path d="M3.2 3.6 H10.2 A8.4 8.4 0 0 1 10.2 20.4 H3.2 Z" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/>
<rect x="5.1" y="8.7" width="7.8" height="6.3" rx="1.1" fill="none" stroke="var(--ink)" stroke-width="1.5"/>
<path d="M5.5 9.4 L9 12.1 L12.5 9.4" fill="none" stroke="var(--accent)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M18.3 9.0 A4.6 4.6 0 0 1 18.3 15.0" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
<path d="M21.0 6.4 A8.2 8.2 0 0 1 21.0 17.6" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round"/>
</svg>`;

function page(ink, accent) {
  return `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@800&display=swap" rel="stylesheet">
<style>
  :root { --ink: ${ink}; --accent: ${accent}; }
  html,body { margin:0; background:transparent; }
  #lockup { display:inline-flex; align-items:center; gap:28px; padding:0;
    font-family:Inter,sans-serif; font-weight:800; font-size:80px;
    letter-spacing:-0.025em; color:var(--ink); white-space:nowrap; line-height:1; }
  .m { width:108px; height:108px; flex:none; }
</style></head>
<body><span id="lockup">${MARK}Deliverability Monitor</span></body></html>`;
}

(async () => {
  const b = await chromium.launch();
  const variants = [
    ['logo-lockup-on-light', '#0B111E', '#1D4ED8'], // ink wordmark, for light backgrounds
    ['logo-lockup-on-dark', '#FFFFFF', '#7BA2FF'],  // white wordmark, for the dark band
  ];
  for (const [name, ink, accent] of variants) {
    const p = await b.newPage({ viewport: { width: 1800, height: 300 }, deviceScaleFactor: 2 });
    await p.setContent(page(ink, accent), { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.locator('#lockup').screenshot({ path: `${OUT}/${name}.png`, omitBackground: true });
    const box = await p.locator('#lockup').boundingBox();
    console.log(`${name}.png  ${Math.round(box.width * 2)}x${Math.round(box.height * 2)}`);
    await p.close();
  }
  await b.close();
})();
