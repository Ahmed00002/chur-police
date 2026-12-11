// Surface textures are painted on a canvas at load time, so there are no image files.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

const cache = new Map();

function seeded(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function make(key, size, paint, repeat = 1) {
  if (!cache.has(key)) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    paint(c.getContext('2d'), size, seeded(key.length * 7919 + 13));
    const t = new CanvasTexture(c);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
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

const fill = (g, size, color) => { g.fillStyle = color; g.fillRect(0, 0, size, size); };

export const earth = () => make('earth', 512, (g, s, rnd) => {
  fill(g, s, '#a87b50');
  speckle(g, s, rnd, ['#8f6440', '#b98d5f', '#9c7048', '#c29a6c'], 700, 3, 26);
  speckle(g, s, rnd, ['#6e4c31', '#d2b085'], 2200, 0.6, 2.2);
}, 3);

export const grass = () => make('grass', 512, (g, s, rnd) => {
  fill(g, s, '#5d7a31');
  speckle(g, s, rnd, ['#4b6727', '#6f8c3a', '#7d8f3f', '#8a7a45'], 600, 6, 30);
  strokes(g, s, rnd, ['#3f5a1f', '#86a247', '#a3b45a', '#547028'], 5000, 9, -Math.PI / 2, 1.1);
}, 14);

export const straw = () => make('straw', 256, (g, s, rnd) => {
  fill(g, s, '#c29a45');
  strokes(g, s, rnd, ['#8e6a28', '#e2c271', '#a98534', '#f0d68c'], 2600, 22, Math.PI / 2, 0.7);
}, 2);

export const woven = () => make('woven', 512, (g, s, rnd) => {
  fill(g, s, '#b8935a');
  const step = 16;
  for (let y = 0; y < s; y += step) {
    for (let x = 0; x < s; x += step) {
      const across = ((x + y) / step) % 2 === 0;
      g.fillStyle = across ? '#c9a66b' : '#a98048';
      g.fillRect(x + 1, y + 1, across ? step - 1 : step - 5, across ? step - 5 : step - 1);
    }
  }
  speckle(g, s, rnd, ['#8a6534', '#e0c48c'], 1200, 0.5, 2);
}, 1);

export const mud = () => make('mud', 256, (g, s, rnd) => {
  fill(g, s, '#b9895c');
  speckle(g, s, rnd, ['#a3764c', '#c99b6c', '#946a45'], 260, 4, 22);
  strokes(g, s, rnd, ['#8d6440', '#cfa578'], 500, 10, 0, 0.5);
});

export const tin = () => make('tin', 256, (g, s, rnd) => {
  for (let x = 0; x < s; x++) {
    const v = Math.sin((x / s) * Math.PI * 32);
    g.fillStyle = `hsl(205, 9%, ${52 + v * 16}%)`;
    g.fillRect(x, 0, 1, s);
  }
  speckle(g, s, rnd, ['#8a4b2a', '#a5602f'], 130, 2, 14);
  g.fillStyle = '#0003';
  g.fillRect(0, s / 2, s, 3);
}, 2);

export const wood = () => make('wood', 256, (g, s, rnd) => {
  fill(g, s, '#6d4a2c');
  strokes(g, s, rnd, ['#4f331c', '#8a6038', '#5d3d22'], 700, 40, Math.PI / 2, 0.08, 2);
});

export const bamboo = () => make('bamboo', 256, (g, s, rnd) => {
  fill(g, s, '#b19a55');
  strokes(g, s, rnd, ['#8f7a3c', '#cdb870', '#9d8a48'], 500, 36, Math.PI / 2, 0.05, 2);
  for (let y = 20; y < s; y += 64) { g.fillStyle = '#6f5c2c'; g.fillRect(0, y, s, 5); }
});
