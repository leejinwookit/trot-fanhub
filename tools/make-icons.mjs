// 테마 색으로 앱 아이콘(PNG)을 직접 그린다. 외부 라이브러리 없음.
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgba) {
  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8bit RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const hex2rgb = (hex) => {
  const n = parseInt(String(hex).replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// 8분음표 모양 (0~1 좌표)
function noteHit(x, y) {
  const cx = 0.36, cy = 0.7, rx = 0.15, ry = 0.105, a = -0.38;
  const dx = x - cx, dy = y - cy, c = Math.cos(a), s = Math.sin(a);
  const u = (dx * c + dy * s) / rx, v = (-dx * s + dy * c) / ry;
  if (u * u + v * v <= 1) return true;
  if (x >= 0.47 && x <= 0.52 && y >= 0.18 && y <= 0.7) return true;
  return inPoly(x, y, [[0.52, 0.18], [0.74, 0.3], [0.74, 0.44], [0.52, 0.31]]);
}

export function makeIcon(size, themeHex, maskable = false) {
  const top = mix(hex2rgb(themeHex), [255, 255, 255], 0.12);
  const bot = mix(hex2rgb(themeHex), [0, 0, 0], 0.35);
  const buf = Buffer.alloc(size * size * 4);
  const SS = 3;
  const scale = maskable ? 0.74 : 0.92; // 마스크 아이콘은 안전 영역 안에
  const radius = maskable ? 0 : 0.22;
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let cov = 0, note = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const x = (px + (sx + 0.5) / SS) / size, y = (py + (sy + 0.5) / SS) / size;
        // 둥근 사각형 안쪽인가
        let inside = true;
        if (radius) {
          const qx = Math.abs(x - 0.5) - (0.5 - radius), qy = Math.abs(y - 0.5) - (0.5 - radius);
          inside = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) <= radius;
        }
        if (inside) {
          cov++;
          if (noteHit((x - 0.5) / scale + 0.5, (y - 0.5) / scale + 0.5)) note++;
        }
      }
      const i = (py * size + px) * 4;
      const bg = mix(top, bot, py / size);
      const t = cov ? note / cov : 0;
      const col = mix(bg, [255, 255, 255], t);
      buf[i] = col[0]; buf[i + 1] = col[1]; buf[i + 2] = col[2];
      buf[i + 3] = Math.round((cov / (SS * SS)) * 255);
    }
  }
  return encodePNG(size, size, buf);
}

export function writeIcons(outDir, themeHex) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'icon-192.png'), makeIcon(192, themeHex));
  fs.writeFileSync(path.join(outDir, 'icon-512.png'), makeIcon(512, themeHex));
  fs.writeFileSync(path.join(outDir, 'icon-maskable-512.png'), makeIcon(512, themeHex, true));
}
