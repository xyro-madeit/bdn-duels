// Cartoon surface textures, drawn on a canvas once. They are near-white and get their colour from the block's palette
// colour (vertex colours multiply them), so one texture serves every colour. Everything wraps seamlessly.
// TOON[kind] = { tile: metres per texture repeat on blocks, rough, side?: kind used on the block's side faces, draw(g, s) }

const R = (a, b) => a + Math.random() * (b - a);
const grey = (v, a = 1) => `rgba(${Math.round(v * 255)},${Math.round(v * 255)},${Math.round(v * 255)},${a})`;

// draw fn at (x, y) plus its copies across the edges it is near, so the texture tiles without seams
function wrap(s, x, y, r, fn) {
  for (const dx of [-s, 0, s]) for (const dy of [-s, 0, s]) {
    if ((dx && Math.abs(x + dx - s / 2) > s / 2 + r) || (dy && Math.abs(y + dy - s / 2) > s / 2 + r)) continue;
    fn(x + dx, y + dy);
  }
}
function rrect(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function speckle(g, s, n, a, light) { for (let i = 0; i < n; i++) { g.fillStyle = light ? `rgba(255,255,255,${R(0, a)})` : `rgba(0,0,0,${R(0, a)})`; const r = R(0.8, 2.4); g.fillRect(R(0, s), R(0, s), r, r); } }
function blotches(g, s, n, rmin, rmax, a, light) {
  for (let i = 0; i < n; i++) {
    const x = R(0, s), y = R(0, s), r = R(rmin, rmax);
    wrap(s, x, y, r, (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, light ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
}
// a soft bevel on a rounded block: light top-left rim, dark bottom-right rim, bold outline
function bevelBlock(g, x, y, w, h, r, fill, line = 0.32) {
  rrect(g, x, y, w, h, r); g.fillStyle = grey(fill); g.fill();
  g.save(); rrect(g, x, y, w, h, r); g.clip();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x, y, w, Math.max(3, h * 0.12)); g.fillRect(x, y, Math.max(3, w * 0.05), h);
  g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(x, y + h - Math.max(3, h * 0.14), w, h); g.fillRect(x + w - Math.max(3, w * 0.05), y, w, h);
  g.restore();
  rrect(g, x, y, w, h, r); g.strokeStyle = `rgba(0,0,0,${line})`; g.lineWidth = 3; g.stroke();
}

export const TOON = {
  grass: {
    tile: 3, rough: 0.95, side: 'dirt',
    draw(g, s) {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
      blotches(g, s, 14, 40, 110, 0.07, false); blotches(g, s, 10, 30, 80, 0.12, true);
      // tufts: little fans of blades, dark under a light edge
      for (let i = 0; i < 170; i++) {
        const x = R(0, s), y = R(0, s), h = R(7, 15);
        wrap(s, x, y, 16, (px, py) => {
          for (const [dx, lean] of [[-4, -4], [0, 0], [4, 4]]) {
            g.strokeStyle = 'rgba(0,40,0,.28)'; g.lineWidth = 2.6; g.lineCap = 'round';
            g.beginPath(); g.moveTo(px + dx, py); g.quadraticCurveTo(px + dx + lean * 0.3, py - h * 0.6, px + dx + lean, py - h); g.stroke();
            g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 1.1;
            g.beginPath(); g.moveTo(px + dx - 0.6, py - 1); g.quadraticCurveTo(px + dx + lean * 0.3 - 0.6, py - h * 0.6, px + dx + lean - 0.6, py - h + 1); g.stroke();
          }
        });
      }
      speckle(g, s, 1800, 0.08, false);
    },
  },
  dirt: {
    tile: 2.5, rough: 1,
    draw(g, s) {
      g.fillStyle = '#e9e2d8'; g.fillRect(0, 0, s, s);
      blotches(g, s, 16, 30, 90, 0.08, false);
      for (let i = 0; i < 60; i++) { // pebbles
        const x = R(0, s), y = R(0, s), rx = R(4, 10), ry = rx * R(0.55, 0.85), v = R(0.78, 0.98);
        wrap(s, x, y, 12, (px, py) => { g.fillStyle = grey(v); g.beginPath(); g.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2; g.stroke(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.ellipse(px - rx * 0.3, py - ry * 0.35, rx * 0.35, ry * 0.25, 0, 0, Math.PI * 2); g.fill(); });
      }
      speckle(g, s, 2500, 0.12, false);
    },
  },
  path: { // paving stones in staggered rows
    tile: 2.24, rough: 0.85, side: 'stone',
    draw(g, s) {
      g.fillStyle = grey(0.62); g.fillRect(0, 0, s, s);
      const rows = 4, rh = s / rows, gap = 5;
      for (let r = 0; r < rows; r++) {
        let x = r % 2 ? -rh * 0.6 : 0;
        const widths = []; let left = s; while (left > 0) { const w = Math.min(left, Math.round(R(0.9, 1.5) * rh)); widths.push(left - w < rh * 0.5 ? left : w); left -= widths[widths.length - 1]; }
        for (const w of widths) {
          const v = R(0.86, 0.99);
          for (const off of [0, s, -s]) if (x + off < s && x + off + w > 0) bevelBlock(g, x + off + gap / 2, r * rh + gap / 2, w - gap, rh - gap, 12, v, 0.22);
          x += w;
        }
      }
      speckle(g, s, 1500, 0.08, false);
    },
  },
  stone: { // castle blocks: chunky, outlined, a few cracks
    tile: 2.24, rough: 0.9,
    draw(g, s) {
      g.fillStyle = grey(0.5); g.fillRect(0, 0, s, s);
      const rows = 4, rh = s / rows, gap = 6;
      for (let r = 0; r < rows; r++) {
        const n = r % 2 ? 2 : 3, w = s / n, x0 = r % 2 ? -w / 2 : 0;
        for (let i = 0; i <= n; i++) {
          const x = x0 + i * w, v = R(0.8, 0.97);
          for (const off of [0, -s, s]) { if (x + off + w < 0 || x + off > s) continue; bevelBlock(g, x + off + gap / 2, r * rh + gap / 2, w - gap, rh - gap, 9, v, 0.38); }
        }
      }
      g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 2;
      for (let i = 0; i < 6; i++) { let x = R(20, s - 20), y = R(20, s - 20); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { x += R(-14, 14); y += R(4, 14); g.lineTo(x, y); } g.stroke(); }
      speckle(g, s, 2500, 0.1, false); speckle(g, s, 800, 0.15, true);
    },
  },
  brick: {
    tile: 1.6, rough: 0.9,
    draw(g, s) {
      g.fillStyle = '#f3f0ea'; g.fillRect(0, 0, s, s); // mortar
      const rows = 8, rh = s / rows, n = 4, w = s / n, gap = 5;
      for (let r = 0; r < rows; r++) {
        const x0 = r % 2 ? -w / 2 : 0;
        for (let i = 0; i <= n; i++) { const v = R(0.74, 0.9), x = x0 + i * w; for (const off of [0, s]) if (x + off < s) bevelBlock(g, x + off + gap / 2, r * rh + gap / 2, w - gap, rh - gap, 5, v, 0.25); }
      }
      speckle(g, s, 2000, 0.1, false);
    },
  },
  wood: { // planks with bold seams, grain, knots and nails
    tile: 2, rough: 0.8,
    draw(g, s) {
      const n = 4, ph = s / n;
      for (let i = 0; i < n; i++) {
        const y = i * ph, v = R(0.82, 0.98);
        g.fillStyle = grey(v); g.fillRect(0, y, s, ph);
        for (let k = 0; k < 9; k++) { // grain
          const gy = y + R(5, ph - 5); g.strokeStyle = `rgba(60,30,0,${R(0.08, 0.18)})`; g.lineWidth = R(1, 2.2);
          g.beginPath(); g.moveTo(0, gy); g.bezierCurveTo(s * 0.3, gy + R(-5, 5), s * 0.7, gy + R(-5, 5), s, gy); g.stroke();
        }
        const kx = R(30, s - 30), ky = y + ph / 2; // a knot
        g.strokeStyle = 'rgba(60,30,0,.3)'; g.lineWidth = 2; g.beginPath(); g.ellipse(kx, ky, 10, 5, 0, 0, Math.PI * 2); g.stroke();
        g.fillStyle = 'rgba(60,30,0,.25)'; g.beginPath(); g.ellipse(kx, ky, 4, 2, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(0, y + 3, s, 3);                    // lit top edge
        g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, y, s, 3);                              // seam
        const ex = i % 2 ? s / 2 : 0;                                                           // plank ends + nails
        g.fillRect(ex - 1.5, y, 3, ph);
        g.fillStyle = 'rgba(0,0,0,.5)'; for (const nx of [ex + 10, ex - 10 + (ex ? 0 : s)]) for (const ny of [y + ph * 0.3, y + ph * 0.7]) { g.beginPath(); g.arc(nx, ny, 2.6, 0, Math.PI * 2); g.fill(); }
      }
    },
  },
  hedge: { // leafy blobs
    tile: 2.5, rough: 1,
    draw(g, s) {
      g.fillStyle = grey(0.55); g.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        const x = R(0, s), y = R(0, s), r = R(7, 14), v = R(0.7, 1);
        wrap(s, x, y, r, (px, py) => { g.fillStyle = grey(v); g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 1.5; g.stroke(); g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(px - r * 0.3, py - r * 0.3, r * 0.4, 0, Math.PI * 2); g.fill(); });
      }
    },
  },
  painted: { // painted wood/plastic parts: clean colour, faint brush streaks
    tile: 2, rough: 0.6,
    draw(g, s) {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 70; i++) { g.fillStyle = `rgba(0,0,0,${R(0.01, 0.035)})`; g.fillRect(0, R(0, s), s, R(2, 8)); }
      speckle(g, s, 700, 0.05, false);
    },
  },
  // Arena: one texture = one tile (the mesh is laid out in whole tiles)
  floortile: {
    tile: 1, rough: 0.7,
    draw(g, s) {
      g.fillStyle = grey(0.66); g.fillRect(0, 0, s, s);
      bevelBlock(g, 5, 5, s - 10, s - 10, 22, 0.96, 0.2);
      blotches(g, s, 4, 40, 90, 0.04, false);
      g.strokeStyle = 'rgba(0,0,0,.07)'; g.lineWidth = 6; rrect(g, s * 0.22, s * 0.22, s * 0.56, s * 0.56, 18); g.stroke(); // inset
    },
  },
  wallpanel: {
    tile: 1, rough: 0.6,
    draw(g, s) {
      g.fillStyle = grey(0.7); g.fillRect(0, 0, s, s);
      bevelBlock(g, 4, 4, s - 8, s - 8, 10, 0.95, 0.24);
      g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(s * 0.12, s * 0.46, s * 0.76, s * 0.08); // a groove across the panel
      for (const [x, y] of [[22, 22], [s - 22, 22], [22, s - 22], [s - 22, s - 22]]) { // bolts
        g.fillStyle = grey(0.75); g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 2; g.stroke();
        g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(x - 2, y - 2, 2.5, 0, Math.PI * 2); g.fill();
      }
    },
  },
};
