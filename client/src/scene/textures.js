// Surface textures are painted on a canvas at load time, so there are no image files.
// The same picture also serves as its bump map: dark lines read as grooves.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

const cache = new Map();

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function make(key, size, paint, repeat = 1, wrap = true) {
  if (!cache.has(key)) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    paint(c.getContext('2d'), size, seeded(key.length * 7919 + 13));
    const t = new CanvasTexture(c);
    if (wrap) t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    cache.set(key, t);
  }
  return cache.get(key);
}

function speckle(g, size, rnd, colors, count, min, max) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[Math.floor(rnd() * colors.length)];
    g.globalAlpha = 0.25 + rnd() * 0.5;
    const w = min + rnd() * (max - min);
    g.beginPath();
    g.ellipse(rnd() * size, rnd() * size, w, w * (0.4 + rnd() * 0.6), rnd() * 3, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
}

function strokes(g, size, rnd, colors, count, length, angle, spread, width = 1.5) {
  g.lineWidth = width;
  for (let i = 0; i < count; i++) {
    const x = rnd() * size, y = rnd() * size, a = angle + (rnd() - 0.5) * spread, l = length * (0.4 + rnd());
    g.strokeStyle = colors[Math.floor(rnd() * colors.length)];
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
}

// thin wandering cracks, drawn on all four sides so the tile repeats
function cracks(g, size, rnd, color, count, steps, width = 1.2) {
  g.strokeStyle = color;
  g.lineWidth = width;
  for (let i = 0; i < count; i++) {
    let x = rnd() * size, y = rnd() * size, a = rnd() * 7;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < steps; s++) {
      a += (rnd() - 0.5) * 1.3;
      x += Math.cos(a) * 7;
      y += Math.sin(a) * 7;
      g.lineTo(x, y);
      if (rnd() < 0.12) {
        g.moveTo(x, y);
      }
    }
    g.stroke();
  }
}

const fill = (g, size, color) => { g.fillStyle = color; g.fillRect(0, 0, size, size); };

export const earth = () => make('earth', 1024, (g, s, rnd) => {
  fill(g, s, '#a87b50');
  speckle(g, s, rnd, ['#8f6440', '#b98d5f', '#9c7048', '#c29a6c', '#a5774a'], 1400, 5, 46);
  // swept patches and bare foot marks
  speckle(g, s, rnd, ['#c3a073', '#9b6f45'], 60, 40, 110);
  cracks(g, s, rnd, '#6f4a2c', 40, 14, 1.4);
  speckle(g, s, rnd, ['#6e4c31', '#d2b085', '#e3c79d', '#5c3d26'], 5200, 0.6, 2.6);
  // pebbles with a light top and dark rim
  for (let i = 0; i < 180; i++) {
    const x = rnd() * s, y = rnd() * s, r = 1.5 + rnd() * 4;
    g.fillStyle = '#5a3f2a';
    g.beginPath(); g.ellipse(x + 1, y + 1.2, r, r * 0.75, 0, 0, 7); g.fill();
    g.fillStyle = ['#c9b89f', '#9e9180', '#d8c7a8'][i % 3];
    g.beginPath(); g.ellipse(x, y, r, r * 0.75, 0, 0, 7); g.fill();
  }
  // a few dry leaves
  for (let i = 0; i < 26; i++) {
    g.save();
    g.translate(rnd() * s, rnd() * s);
    g.rotate(rnd() * 7);
    g.fillStyle = ['#8a5a1e', '#a8762c', '#6b4a1a'][i % 3];
    g.beginPath(); g.ellipse(0, 0, 9, 4, 0, 0, 7); g.fill();
    g.strokeStyle = '#4d3210'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(-9, 0); g.lineTo(9, 0); g.stroke();
    g.restore();
  }
}, 3);

export const grass = () => make('grass', 512, (g, s, rnd) => {
  fill(g, s, '#5d7a31');
  speckle(g, s, rnd, ['#4b6727', '#6f8c3a', '#7d8f3f', '#8a7a45'], 600, 6, 30);
  strokes(g, s, rnd, ['#3f5a1f', '#86a247', '#a3b45a', '#547028', '#33491a'], 7000, 9, -Math.PI / 2, 1.1);
  speckle(g, s, rnd, ['#f3e7a0', '#ffffff', '#e8c84c'], 50, 1, 2.2);
}, 14);

export const straw = () => make('straw', 256, (g, s, rnd) => {
  fill(g, s, '#c29a45');
  strokes(g, s, rnd, ['#8e6a28', '#e2c271', '#a98534', '#f0d68c', '#6e5020'], 3400, 22, Math.PI / 2, 0.7);
}, 2);

// Shital pati: the woven mat, with a red and green border, painted round its centre.
export const woven = () => make('woven', 1024, (g, s, rnd) => {
  fill(g, s, '#c4a066');
  const step = 14;
  for (let y = 0; y < s; y += step) {
    for (let x = 0; x < s; x += step) {
      const across = ((x + y) / step) % 2 === 0;
      g.fillStyle = across ? '#d3b07a' : '#b18a52';
      g.fillRect(x + 1, y + 1, across ? step - 1 : step - 4, across ? step - 4 : step - 1);
    }
  }
  const c = s / 2;
  const ring = (r, w, color) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); };
  ring(s * 0.47, 26, '#9c2f22');
  ring(s * 0.47, 6, '#e6c25a');
  ring(s * 0.405, 12, '#2f6b3a');
  // diamonds round the border
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    g.save();
    g.translate(c + Math.cos(a) * s * 0.437, c + Math.sin(a) * s * 0.437);
    g.rotate(a);
    g.fillStyle = i % 2 ? '#9c2f22' : '#1f3d5a';
    g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 0); g.lineTo(0, 13); g.lineTo(-9, 0); g.fill();
    g.restore();
  }
  // a flower in the middle
  for (let i = 0; i < 8; i++) {
    g.save();
    g.translate(c, c);
    g.rotate((i / 8) * Math.PI * 2);
    g.fillStyle = i % 2 ? '#9c2f22' : '#2f6b3a';
    g.beginPath(); g.ellipse(0, -48, 16, 40, 0, 0, 7); g.fill();
    g.restore();
  }
  g.fillStyle = '#e6c25a';
  g.beginPath(); g.arc(c, c, 18, 0, 7); g.fill();
  speckle(g, s, rnd, ['#8a6534', '#e0c48c'], 2400, 0.5, 2);
}, 1, false);

export const mud = () => make('mud', 256, (g, s, rnd) => {
  fill(g, s, '#b9895c');
  speckle(g, s, rnd, ['#a3764c', '#c99b6c', '#946a45'], 260, 4, 22);
  strokes(g, s, rnd, ['#8d6440', '#cfa578'], 500, 10, 0, 0.5);
  cracks(g, s, rnd, '#7a5636', 6, 10, 1);
});

// A mud wall: smoothed by hand, a few cracks, and a white alpona band at the bottom.
export const plaster = () => make('plaster', 512, (g, s, rnd) => {
  fill(g, s, '#c79a6a');
  speckle(g, s, rnd, ['#b88a5b', '#d4aa7b', '#ad7f52', '#dcb88c'], 500, 8, 40);
  // hand-smoothed swirls
  g.globalAlpha = 0.18;
  for (let i = 0; i < 120; i++) {
    g.strokeStyle = rnd() < 0.5 ? '#e3c094' : '#9c7149';
    g.lineWidth = 3 + rnd() * 5;
    g.beginPath();
    g.arc(rnd() * s, rnd() * s, 10 + rnd() * 30, rnd() * 6, rnd() * 6 + 1.5);
    g.stroke();
  }
  g.globalAlpha = 1;
  cracks(g, s, rnd, '#7a5333', 9, 12, 1.3);
  // red earth skirting, then the alpona
  g.fillStyle = '#9a4a2c';
  g.fillRect(0, s * 0.9, s, s * 0.1);
  g.fillStyle = '#f6efe0';
  g.strokeStyle = '#f6efe0';
  const y = s * 0.8;
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, y - 26); g.lineTo(s, y - 26); g.stroke();
  g.beginPath(); g.moveTo(0, y + 26); g.lineTo(s, y + 26); g.stroke();
  for (let x = 16; x < s; x += 32) {
    // a squashed flower, because the wall stretches the picture sideways
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      g.beginPath(); g.ellipse(x + Math.cos(a) * 5, y + Math.sin(a) * 10, 3, 6, a + Math.PI / 2, 0, 7); g.fill();
    }
    g.beginPath(); g.arc(x, y, 2.5, 0, 7); g.fill();
    for (let d = 0; d < 3; d++) { g.beginPath(); g.arc(x + 16, y - 12 + d * 12, 1.8, 0, 7); g.fill(); }
  }
  speckle(g, s, rnd, ['#6e4c31', '#e8cfa6'], 1500, 0.5, 1.8);
});

export const tin = () => make('tin', 256, (g, s, rnd) => {
  for (let x = 0; x < s; x++) {
    const v = Math.sin((x / s) * Math.PI * 32);
    g.fillStyle = `hsl(205, 9%, ${52 + v * 16}%)`;
    g.fillRect(x, 0, 1, s);
  }
  // rust runs down from the nails
  for (let i = 0; i < 40; i++) {
    const x = rnd() * s, y = rnd() * s * 0.6;
    const grad = g.createLinearGradient(x, y, x, y + 40 + rnd() * 90);
    grad.addColorStop(0, '#8a4b2acc');
    grad.addColorStop(1, '#8a4b2a00');
    g.fillStyle = grad;
    g.fillRect(x - 2 - rnd() * 4, y, 4 + rnd() * 8, 140);
  }
  speckle(g, s, rnd, ['#8a4b2a', '#a5602f', '#6d3a1f'], 220, 2, 14);
  g.fillStyle = '#0003';
  g.fillRect(0, s / 2, s, 3);
}, 2);

export const wood = () => make('wood', 256, (g, s, rnd) => {
  fill(g, s, '#6d4a2c');
  strokes(g, s, rnd, ['#4f331c', '#8a6038', '#5d3d22', '#7c5532'], 900, 40, Math.PI / 2, 0.08, 2);
  // knots
  for (let i = 0; i < 5; i++) {
    const x = rnd() * s, y = rnd() * s;
    for (let r = 9; r > 1; r -= 2.5) {
      g.strokeStyle = r % 2 ? '#3e2814' : '#5d3d22';
      g.lineWidth = 1.5;
      g.beginPath(); g.ellipse(x, y, r * 0.7, r * 1.6, 0, 0, 7); g.stroke();
    }
  }
});

export const bamboo = () => make('bamboo', 256, (g, s, rnd) => {
  fill(g, s, '#b19a55');
  strokes(g, s, rnd, ['#8f7a3c', '#cdb870', '#9d8a48'], 500, 36, Math.PI / 2, 0.05, 2);
  for (let y = 20; y < s; y += 64) { g.fillStyle = '#6f5c2c'; g.fillRect(0, y, s, 5); g.fillStyle = '#d8c585'; g.fillRect(0, y + 5, s, 2); }
});

// A soft round shadow under a character.
export const blob = () => make('blob', 64, (g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, '#000000aa');
  grad.addColorStop(0.6, '#00000055');
  grad.addColorStop(1, '#00000000');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
}, 1, false);

// A soft round glow for lamps and fireworks.
export const glow = () => make('glow', 64, (g, s) => {
  const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grad.addColorStop(0, '#ffffffff');
  grad.addColorStop(0.25, '#ffffff99');
  grad.addColorStop(1, '#ffffff00');
  g.fillStyle = grad;
  g.fillRect(0, 0, s, s);
}, 1, false);
