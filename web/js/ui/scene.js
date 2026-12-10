// The simulated live-stream camera frame: a self-drawn SVG of a backlit seller holding the pinned
// item up to the camera, with soft-focus clothing racks, string-light bokeh, a warm grade, vignette
// and grain. No footage and no external images; the UI labels it as a simulated stream.
// Each item has its own frame. Frames are rendered as <img> (data URLs), so their ids stay private.

import { itemKind } from './art.js';

// Small deterministic PRNG so every frame is identical on every load.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const PALETTE = ['#6f86a8', '#b46a4c', '#e7dccb', '#7b8a5c', '#cfa451', '#9b9ca3', '#33425a', '#c79591', '#f0eee8', '#5d4b40', '#8aa0a8', '#d8c3a5', '#a34d3c', '#4f6b62'];

function rack(x0, x1, rodY, seed) {
  const r = rng(seed);
  let out = `<rect x="${x0 - 10}" y="${rodY - 2}" width="${x1 - x0 + 20}" height="4" rx="2" fill="#2b2420"/>`;
  let x = x0;
  while (x < x1) {
    const sideOn = r() > 0.22;
    const w = sideOn ? 12 + r() * 18 : 48 + r() * 22;
    const L = 170 + r() * 110;
    const c = PALETTE[Math.floor(r() * PALETTE.length)];
    const cx = x + w / 2;
    out += `<path d="M${cx.toFixed(1)} ${rodY + 1}q0 -9 5 -9" stroke="#3a322c" stroke-width="1.6" fill="none"/>`;
    if (sideOn) {
      out += `<path d="M${x.toFixed(1)} ${rodY + 14}q${(w / 2).toFixed(1)} -10 ${w.toFixed(1)} 0v${(L - 20).toFixed(1)}q-${(w / 2).toFixed(1)} 8 -${w.toFixed(1)} 0z" fill="${c}"/>`;
      out += `<path d="M${(x + w * 0.62).toFixed(1)} ${rodY + 12}v${(L - 18).toFixed(1)}" stroke="#000" stroke-opacity=".18" stroke-width="${(w * 0.35).toFixed(1)}"/>`;
    } else {
      out += `<path d="M${(cx - w * 0.5).toFixed(1)} ${rodY + 16}q${(w * 0.5).toFixed(1)} -14 ${w.toFixed(1)} 0l${(w * 0.12).toFixed(1)} ${(L * 0.45).toFixed(1)}h-${(w * 0.14).toFixed(1)}v${(L * 0.55).toFixed(1)}h-${(w * 0.96).toFixed(1)}v-${(L * 0.55).toFixed(1)}h-${(w * 0.14).toFixed(1)}z" fill="${c}"/>`;
    }
    x += w * (sideOn ? 0.82 : 0.7);
  }
  return out;
}

function bokeh(seed, n) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x = -10 + t * 420;
    const y = 52 + Math.sin(t * Math.PI) * 38 + (r() - 0.5) * 6;
    const rad = 5 + r() * 5;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="url(#bk)" opacity="${(0.55 + r() * 0.4).toFixed(2)}"/>`;
  }
  for (let i = 0; i < 7; i++) {
    const x = r() * 400;
    const y = 90 + r() * 260;
    const rad = 12 + r() * 16;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="#ffe6c4" opacity="${(0.06 + r() * 0.1).toFixed(2)}"/>`;
  }
  return out;
}

const STITCH = 'stroke="#d9ad6a" stroke-width=".9" stroke-dasharray="2.2 1.8" fill="none" opacity=".85"';

// ---------- the items, drawn in the person's coordinate space (hands at x≈133 and x≈267, y≈345) ----------
const ITEMS = {
  jacket: () => `
    <path d="M127 352 L113 362 Q100 470 95 586 L127 592 Q131 480 140 420 Z" fill="url(#denimS)"/>
    <path d="M273 352 L287 362 Q300 470 305 586 L273 592 Q269 480 260 420 Z" fill="url(#denimS)"/>
    <path d="M95 578 L127 584 L127 594 L95 588 Z" fill="#2e4669"/><path d="M305 578 L273 584 L273 594 L305 588 Z" fill="#2e4669"/>
    <path d="M128 352 Q200 334 272 352 L268 612 Q200 622 132 612 Z" fill="url(#denim)"/>
    <path d="M128 352 Q200 334 272 352 L268 612 Q200 622 132 612 Z" fill="url(#twill)" opacity=".55"/>
    <path d="M128 352 Q200 334 272 352 L268 612 Q200 622 132 612 Z" fill="url(#denimShade)"/>
    <path d="M132 596 Q200 606 268 596 L268 612 Q200 622 132 612 Z" fill="#30496d"/>
    <path d="M131 388 Q200 400 269 388" ${STITCH}/>
    <path d="M163 394 L165 598 M237 394 L235 598" ${STITCH}/>
    <path d="M200 352 L200 616" stroke="#233a5a" stroke-width="2.2"/><path d="M203 352 L203 616" ${STITCH}/>
    <path d="M168 344 Q200 330 232 344 L222 352 Q200 346 178 352 Z" fill="#3b5884"/>
    <path d="M178 350 L198 396 L200 352 Z" fill="#41608f"/><path d="M222 350 L202 396 L200 352 Z" fill="#3c5a88"/>
    <path d="M178 350 L198 396 M222 350 L202 396" stroke="#22385a" stroke-width="1.2" fill="none"/>
    <path d="M146 410 h38 v14 l-19 7 l-19 -7 z" fill="#3f5f8f"/><path d="M216 410 h38 v14 l-19 7 l-19 -7 z" fill="#3f5f8f"/>
    <path d="M146 410 h38 v14 l-19 7 l-19 -7 z M216 410 h38 v14 l-19 7 l-19 -7 z" ${STITCH}/>
    <path d="M148 432 v30 h34 v-30 M218 432 v30 h34 v-30" ${STITCH}/>
    ${[402, 452, 502, 552].map((y) => `<circle cx="200" cy="${y}" r="4.2" fill="#a87a45"/><circle cx="199" cy="${y - 1}" r="1.6" fill="#e2b77a"/>`).join('')}
    <circle cx="165" cy="420" r="2.6" fill="#a87a45"/><circle cx="235" cy="420" r="2.6" fill="#a87a45"/>
    <path d="M128 352 Q200 334 272 352 L268 612 Q200 622 132 612 Z" fill="url(#keyLight)"/>`,

  tee: () => `
    <path d="M130 352 L92 384 L110 430 L140 416 Z" fill="url(#teeS)"/>
    <path d="M270 352 L308 384 L290 430 L260 416 Z" fill="url(#teeS)"/>
    <path d="M130 352 Q160 344 176 342 Q200 362 224 342 Q240 344 270 352 L262 610 Q200 618 138 610 Z" fill="url(#teeBody)"/>
    <path d="M176 342 Q200 366 224 342" stroke="#cbbfa9" stroke-width="4" fill="none"/>
    <clipPath id="sun"><circle cx="200" cy="470" r="46"/></clipPath>
    <g clip-path="url(#sun)">
      <rect x="150" y="420" width="100" height="18" fill="#e8a33d"/><rect x="150" y="438" width="100" height="14" fill="#e07a3f"/>
      <rect x="150" y="452" width="100" height="10" fill="#c9533c"/><rect x="150" y="462" width="100" height="8" fill="#9c3d3a"/>
      <rect x="150" y="474" width="100" height="5" fill="#2f6e74"/><rect x="150" y="483" width="100" height="4" fill="#2f6e74"/><rect x="150" y="491" width="100" height="3" fill="#2f6e74"/>
    </g>
    <rect x="164" y="528" width="72" height="7" rx="1" fill="#3b3a36" opacity=".75"/>
    <rect x="176" y="541" width="48" height="4" rx="1" fill="#3b3a36" opacity=".5"/>
    <path d="M130 352 Q160 344 176 342 Q200 362 224 342 Q240 344 270 352 L262 610 Q200 618 138 610 Z" fill="url(#keyLight)"/>
    <path d="M130 352 Q160 344 176 342 Q200 362 224 342 Q240 344 270 352 L262 610 Q200 618 138 610 Z" fill="url(#teeShade)"/>`,

  dress: () => {
    const skirt = 'M166 452 Q200 460 234 452 L292 640 Q246 656 200 650 Q154 656 108 640 Z';
    const bodice = 'M163 392 Q200 384 237 392 L234 452 Q200 460 166 452 Z';
    return `
    <path d="M136 350 L166 394 M264 350 L234 394" stroke="#7f3c43" stroke-width="5" stroke-linecap="round"/>
    <path d="M136 350 L166 394 M264 350 L234 394" stroke="#b4636a" stroke-width="2.4" stroke-linecap="round"/>
    <path d="${skirt}" fill="url(#dressBody)"/>
    <path d="${skirt}" fill="url(#floral)"/>
    <path d="M180 458 Q172 560 150 650 M200 460 L200 650 M220 458 Q228 560 250 650" stroke="#5e2a30" stroke-opacity=".22" stroke-width="7" fill="none"/>
    <path d="M190 459 Q186 560 176 652 M212 459 Q216 560 226 652" stroke="#fff" stroke-opacity=".08" stroke-width="6" fill="none"/>
    <path d="${skirt}" fill="url(#dressShade)"/>
    <path d="${bodice}" fill="url(#dressBody)"/>
    <path d="${bodice}" fill="url(#floral)"/>
    <path d="M200 394 L200 452" stroke="#5e2a30" stroke-opacity=".3" stroke-width="1.4"/>
    <path d="M165 446 Q200 455 235 446 L234 458 Q200 467 166 458 Z" fill="#e9d8c4"/>
    <path d="M196 456 l-10 22 6 1 6 -16 z M204 456 l10 22 -6 1 -6 -16 z" fill="#ddc8b1"/>
    <path d="M163 392 Q200 384 237 392" stroke="#7f3c43" stroke-width="2" fill="none"/>
    <path d="M108 640 Q154 656 200 650 Q246 656 292 640" stroke="#6d3238" stroke-width="2.4" fill="none"/>
    <path d="${skirt}" fill="url(#keyLight)"/><path d="${bodice}" fill="url(#keyLight)"/>`;
  },

  sneaker: () => {
    // One white low-top per hand, side view, toes pointing outward; the fingers grip the top line.
    const upper = 'M96 398 Q94 386 102 380 L118 366 Q126 352 140 346 L160 338 Q168 336 172 342 L180 350 Q190 344 198 346 L204 360 L206 392 Q206 404 196 404 L104 404 Q96 404 96 398 Z';
    const shoe = (t) => `<g transform="${t}">
      <path d="${upper}" fill="url(#leather)"/>
      <path d="M94 396 Q96 414 108 414 L198 414 Q211 414 211 400 L206 392 Q150 398 96 392 Z" fill="url(#sole)"/>
      <path d="M100 405 L207 405" stroke="#b3a790" stroke-width="1.1"/>
      <path d="M97 410 L208 410" stroke="#b3a790" stroke-width=".8" stroke-dasharray="3 2.4" opacity=".7"/>
      <path d="M150 352 Q178 360 204 376 L206 392 Q182 386 152 384 Z" fill="#e9e3d6"/>
      <path d="M176 349 Q186 343 197 347 L199 356 Q188 352 178 355 Z" fill="#3d3a35" opacity=".8"/>
      <path d="M199 348 L205 346 L207 366 L203 368 Z" fill="#2f6e66"/>
      <path d="M128 360 L170 344" stroke="#cfc7b8" stroke-width="7" stroke-linecap="round"/>
      <path d="M134 356 l6 6 M142 352 l6 6 M150 349 l6 6 M158 346 l6 6" stroke="#857e70" stroke-width="1.6" stroke-linecap="round"/>
      <path d="M104 380 Q118 370 128 372 M108 392 Q118 384 132 386" stroke="#c9c1b2" stroke-width="1.2" fill="none"/>
      <path d="M160 378 Q178 368 198 374" stroke="#2f6e66" stroke-width="5" stroke-linecap="round" fill="none" opacity=".85"/>
      <path d="${upper}" fill="url(#shoeShade)"/>
      <path d="${upper}" fill="url(#keyLight)"/>
    </g>`;
    return `${shoe('translate(-12 4) rotate(-7 140 350)')}${shoe('matrix(-1 0 0 1 412 4) rotate(-7 140 350)')}`;
  },

  bag: () => `
    <path d="M136 352 Q142 400 150 440" stroke="#7d5a2c" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M264 352 Q258 400 250 440" stroke="#7d5a2c" stroke-width="9" fill="none" stroke-linecap="round"/>
    <path d="M136 352 Q142 400 150 440 M264 352 Q258 400 250 440" stroke="#b78a4c" stroke-width="3" stroke-dasharray="3 3" fill="none"/>
    <path d="M118 434 L282 434 L270 612 Q200 624 130 612 Z" fill="url(#straw)"/>
    <path d="M118 434 L282 434 L270 612 Q200 624 130 612 Z" fill="url(#weave)" opacity=".75"/>
    <path d="M121 478 L279 478 L278 500 L122 500 Z" fill="#8d3b31"/>
    <path d="M121 478 L279 478 L278 500 L122 500 Z" fill="url(#weave)" opacity=".5"/>
    <path d="M124 489 l8 -6 8 6 8 -6 8 6 8 -6 8 6 8 -6 8 6 8 -6 8 6 8 -6 8 6 8 -6 8 6 8 -6 8 6 8 -6 8 6 8 -6" stroke="#d9b36c" stroke-width="1.6" fill="none"/>
    <path d="M126 520 L274 520 L273 530 L127 530 Z" fill="#2f5e57" opacity=".85"/>
    <path d="M116 430 L284 430 L282 442 L118 442 Z" fill="#8a6634"/>
    <path d="M118 434 L282 434 L270 612 Q200 624 130 612 Z" fill="url(#bagShade)"/>
    <path d="M118 434 L282 434 L270 612 Q200 624 130 612 Z" fill="url(#keyLight)"/>`,

  hat: () => `
    <path d="M154 360 Q152 300 200 296 Q248 300 246 360 Z" fill="url(#canvas)"/>
    <path d="M154 360 Q152 300 200 296 Q248 300 246 360 Z" fill="url(#twill)" opacity=".35"/>
    <path d="M176 300 Q172 330 172 360 M224 300 Q228 330 228 360" stroke="#1d4741" stroke-opacity=".45" stroke-width="1.2" fill="none"/>
    <path d="M152 344 Q200 352 248 344 L247 360 Q200 368 153 360 Z" fill="#244f49"/>
    <path d="M118 360 Q200 336 282 360 Q290 374 270 384 Q200 402 130 384 Q110 374 118 360 Z" fill="url(#canvasBrim)"/>
    <path d="M126 368 Q200 352 274 368 M132 377 Q200 362 268 377" stroke="#9fc4bc" stroke-width=".9" stroke-dasharray="2.2 1.8" fill="none" opacity=".85"/>
    <path d="M154 360 Q152 300 200 296 Q248 300 246 360 Z" fill="url(#hatShade)"/>
    <path d="M118 360 Q200 336 282 360 Q290 374 270 384 Q200 402 130 384 Q110 374 118 360 Z" fill="url(#keyLight)"/>`,
};

const DEFS = `
  <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c7b6a2"/><stop offset=".5" stop-color="#a48d78"/><stop offset="1" stop-color="#5f4e42"/></linearGradient>
  <radialGradient id="window" cx=".86" cy=".1" r=".75"><stop offset="0" stop-color="#fff7ea" stop-opacity=".95"/><stop offset=".35" stop-color="#fbe8cf" stop-opacity=".45"/><stop offset="1" stop-color="#fbe8cf" stop-opacity="0"/></radialGradient>
  <radialGradient id="bk" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff4dc"/><stop offset=".7" stop-color="#ffd59a" stop-opacity=".9"/><stop offset="1" stop-color="#ffcf8a" stop-opacity="0"/></radialGradient>
  <radialGradient id="vig" cx=".5" cy=".46" r=".78"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
  <radialGradient id="face" cx=".36" cy=".34" r=".8"><stop offset="0" stop-color="#8c624a"/><stop offset=".45" stop-color="#694634"/><stop offset="1" stop-color="#3b271d"/></radialGradient>
  <linearGradient id="finger" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a87657"/><stop offset="1" stop-color="#6e4a37"/></linearGradient>
  <linearGradient id="skin" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9a6a4f"/><stop offset=".45" stop-color="#7a523e"/><stop offset="1" stop-color="#4e3428"/></linearGradient>
  <linearGradient id="top" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3836"/><stop offset="1" stop-color="#1c1b1b"/></linearGradient>
  <linearGradient id="hair" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a2a22"/><stop offset=".6" stop-color="#1d1512"/><stop offset="1" stop-color="#120d0b"/></linearGradient>
  <linearGradient id="keyLight" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <linearGradient id="denim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5f80b0"/><stop offset=".55" stop-color="#4a6a9a"/><stop offset="1" stop-color="#36517c"/></linearGradient>
  <linearGradient id="denimS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#52729f"/><stop offset="1" stop-color="#2f4870"/></linearGradient>
  <linearGradient id="denimShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0a1a33" stop-opacity=".35"/><stop offset=".2" stop-color="#0a1a33" stop-opacity="0"/><stop offset=".8" stop-color="#0a1a33" stop-opacity="0"/><stop offset="1" stop-color="#0a1a33" stop-opacity=".4"/></linearGradient>
  <linearGradient id="teeBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3ece0"/><stop offset="1" stop-color="#d9cdb8"/></linearGradient>
  <linearGradient id="teeS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9e0d0"/><stop offset="1" stop-color="#cdbfa8"/></linearGradient>
  <linearGradient id="teeShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b2a1a" stop-opacity=".22"/><stop offset=".25" stop-color="#3b2a1a" stop-opacity="0"/><stop offset=".75" stop-color="#3b2a1a" stop-opacity="0"/><stop offset="1" stop-color="#3b2a1a" stop-opacity=".28"/></linearGradient>
  <linearGradient id="dressBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c0737a"/><stop offset=".6" stop-color="#a95c64"/><stop offset="1" stop-color="#8a4850"/></linearGradient>
  <linearGradient id="dressShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2d0f14" stop-opacity=".38"/><stop offset=".22" stop-color="#2d0f14" stop-opacity="0"/><stop offset=".78" stop-color="#2d0f14" stop-opacity="0"/><stop offset="1" stop-color="#2d0f14" stop-opacity=".42"/></linearGradient>
  <pattern id="floral" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(12)">
    <g fill="#f4e3cf" opacity=".75"><circle cx="5" cy="4" r="1.5"/><circle cx="7.6" cy="5.6" r="1.5"/><circle cx="6.8" cy="8.4" r="1.5"/><circle cx="3.6" cy="8.4" r="1.5"/><circle cx="2.6" cy="5.6" r="1.5"/></g>
    <circle cx="5.1" cy="6.5" r="1.1" fill="#e3b45a"/>
    <path d="M14 15q3 -3 6 0q-3 3 -6 0z" fill="#6f7f5a" opacity=".7"/>
    <g fill="#f4e3cf" opacity=".55"><circle cx="16" cy="3" r="1"/><circle cx="12" cy="19" r="1"/></g>
  </pattern>
  <linearGradient id="leather" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbf8f2"/><stop offset="1" stop-color="#dcd5c8"/></linearGradient>
  <linearGradient id="shoeShade" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#3b3226" stop-opacity="0"/><stop offset="1" stop-color="#3b3226" stop-opacity=".18"/></linearGradient>
  <linearGradient id="sole" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efe8da"/><stop offset="1" stop-color="#c9bea9"/></linearGradient>
  <linearGradient id="straw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8b67a"/><stop offset=".6" stop-color="#c49a5a"/><stop offset="1" stop-color="#a47a40"/></linearGradient>
  <pattern id="weave" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="none"/><path d="M0 2h8M0 6h8" stroke="#6e4c22" stroke-opacity=".35" stroke-width="1.2"/><path d="M2 0v8M6 0v8" stroke="#fff3d6" stroke-opacity=".28" stroke-width="1.2"/></pattern>
  <linearGradient id="bagShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#2b1a08" stop-opacity=".35"/><stop offset=".22" stop-color="#2b1a08" stop-opacity="0"/><stop offset=".78" stop-color="#2b1a08" stop-opacity="0"/><stop offset="1" stop-color="#2b1a08" stop-opacity=".4"/></linearGradient>
  <linearGradient id="canvas" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4f8f85"/><stop offset="1" stop-color="#2f6b62"/></linearGradient>
  <linearGradient id="canvasBrim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f7d73"/><stop offset="1" stop-color="#255a52"/></linearGradient>
  <linearGradient id="hatShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#06201c" stop-opacity=".35"/><stop offset=".3" stop-color="#06201c" stop-opacity="0"/><stop offset=".7" stop-color="#06201c" stop-opacity="0"/><stop offset="1" stop-color="#06201c" stop-opacity=".4"/></linearGradient>
  <linearGradient id="table" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a6a50"/><stop offset=".12" stop-color="#6a4e3a"/><stop offset="1" stop-color="#2e2119"/></linearGradient>
  <pattern id="twill" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(28)"><rect width="4" height="4" fill="none"/><path d="M0 1h4" stroke="#c9d8ef" stroke-opacity=".22" stroke-width=".8"/><path d="M0 3h4" stroke="#0d1e3a" stroke-opacity=".18" stroke-width=".8"/></pattern>
  <filter id="bgBlur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="farBlur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="10"/></filter>
  <filter id="bkBlur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.2"/></filter>
  <filter id="softBlur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation=".7"/></filter>
  <filter id="rimBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter>
  <filter id="fgBlur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="3"/></filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncA type="linear" slope=".55"/></feComponentTransfer></filter>`;

const fingers = (x0, dir) => [0, 1, 2, 3].map((i) => {
  const x = x0 + dir * i * 6.2 - (dir < 0 ? 6.2 : 0);
  const long = i === 1 || i === 2;
  return `<rect x="${x.toFixed(1)}" y="${long ? 338.8 : 340.4}" width="6.2" height="${long ? 14.3 : 12.8}" rx="3.1" fill="url(#finger)" stroke="#4a3125" stroke-opacity=".35" stroke-width=".6"/>`;
}).join('');

function frame(kind) {
  const item = (ITEMS[kind] || ITEMS.tee)();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 720" width="400" height="720" preserveAspectRatio="xMidYMid slice"><defs>${DEFS}</defs>
<rect width="400" height="720" fill="url(#wall)"/>
<g filter="url(#farBlur)" opacity=".55">
  <rect x="20" y="40" width="70" height="250" fill="#e9dccb"/><rect x="300" y="20" width="110" height="300" fill="#fff4e4"/>
  <rect x="150" y="70" width="90" height="6" fill="#6b5545"/>
  <rect x="160" y="40" width="20" height="30" fill="#7c8a5c"/><rect x="186" y="48" width="16" height="22" fill="#c79591"/><rect x="208" y="44" width="22" height="26" fill="#e7dccb"/>
</g>
<rect width="400" height="720" fill="url(#window)"/>
<g filter="url(#bgBlur)">${rack(-20, 175, 168, 11)}${rack(220, 420, 160, 29)}</g>
<g filter="url(#bkBlur)">${bokeh(5, 13)}</g>
<g transform="translate(20 -46) scale(.9) rotate(-1.6 200 420)">
<g filter="url(#softBlur)">
  <path d="M158 196 Q150 280 166 312 L234 312 Q250 280 242 196 Z" fill="url(#hair)"/>
  <path d="M182 282 Q150 296 112 312 Q98 320 96 350 L84 820 L316 820 L304 350 Q302 320 288 312 Q250 296 218 282 Z" fill="url(#top)"/>
  <path d="M100 330 Q86 400 88 476 Q92 500 112 500 Q128 498 130 476 L134 380 Z" fill="#2a2928"/>
  <path d="M300 330 Q314 400 312 476 Q308 500 288 500 Q272 498 270 476 L266 380 Z" fill="#242322"/>
  <path d="M96 470 Q100 420 122 368 L140 364 Q128 420 128 476 Z" fill="url(#skin)"/>
  <path d="M304 470 Q300 420 278 368 L260 364 Q272 420 272 476 Z" fill="url(#skin)"/>
  <path d="M184 244 L216 244 L220 292 Q200 302 180 292 Z" fill="#5a3b2d"/>
  <path d="M200 160 C225 160 239 179 238 205 C237 231 227 250 212 258 C206 261 194 261 188 258 C173 250 163 231 162 205 C161 179 175 160 200 160 Z" fill="url(#face)"/>
  <path d="M188 258 C194 261 206 261 212 258 C222 252 230 240 234 226 C226 244 214 252 200 253 C190 253 182 248 176 240 C180 249 184 255 188 258 Z" fill="#2f1f18" opacity=".45"/>
  <path d="M157 212 C152 172 172 150 200 150 C230 150 249 172 244 212 C242 242 247 272 254 302 L233 306 C229 282 230 252 233 228 C231 198 221 181 200 179 C181 181 170 198 167 228 C170 252 171 282 167 306 L146 302 C153 272 159 242 157 212 Z" fill="url(#hair)"/>
  <path d="M168 206 C176 180 206 170 234 188 C214 181 194 186 179 206 Z" fill="#1a1310"/>
  <circle cx="205" cy="144" r="19" fill="url(#hair)"/>
  <path d="M192 134 Q204 126 217 133" stroke="#6b4a36" stroke-width="2" fill="none" opacity=".5"/>
</g>
<g filter="url(#rimBlur)" opacity=".85">
  <path d="M245 186 Q252 220 249 262" stroke="#ffe5c4" stroke-width="3" fill="none"/>
  <path d="M220 130 Q228 140 222 158" stroke="#ffe5c4" stroke-width="2.6" fill="none"/>
  <path d="M290 314 Q304 324 306 350" stroke="#ffe0bb" stroke-width="3" fill="none"/>
  <path d="M232 160 Q244 172 243 196" stroke="#ffe5c4" stroke-width="2.4" fill="none"/>
</g>
${item}
<g filter="url(#softBlur)">
  <path d="M116 350 Q112 336 124 334 L146 336 Q150 346 146 352 Z" fill="#5e3f2f"/>
  <path d="M284 350 Q288 336 276 334 L254 336 Q250 346 254 352 Z" fill="#553828"/>
  ${fingers(121, 1)}${fingers(279.2, -1)}
  <path d="M120 354 h30 M250 354 h30" stroke="#0b1a30" stroke-opacity=".25" stroke-width="3" filter="url(#rimBlur)"/>
</g>
</g>
<g filter="url(#fgBlur)">
  <path d="M-10 650 Q200 636 410 650 L410 730 L-10 730 Z" fill="url(#table)"/>
  <rect x="-6" y="614" width="70" height="20" rx="3" fill="#cfa451"/><rect x="-2" y="632" width="66" height="18" rx="3" fill="#e7dccb"/>
  <rect x="330" y="618" width="80" height="16" rx="3" fill="#7b8a5c"/><rect x="326" y="632" width="84" height="18" rx="3" fill="#b46a4c"/>
</g>
<rect width="400" height="720" fill="#ff9d4d" opacity=".07" style="mix-blend-mode:soft-light"/>
<rect width="400" height="720" fill="url(#vig)"/>
<rect width="400" height="720" filter="url(#grain)" opacity=".16" style="mix-blend-mode:overlay"/>
</svg>`;
}

const cache = new Map();

/** Data URL of the camera frame for a catalog item (cached per item kind). */
export function frameURL(itemId, title = '') {
  const kind = itemKind(itemId, title);
  if (!cache.has(kind)) cache.set(kind, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(frame(kind))}`);
  return cache.get(kind);
}

/** The raw SVG of a frame (for tooling). */
export const frameSVG = (itemId, title = '') => frame(itemKind(itemId, title));
