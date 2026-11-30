// Renders the app's raster assets (PWA icons, Apple touch icon, Apple Wallet
// artwork) with headless Chromium and strips the alpha channel, which Wallet
// artwork must not carry.
//
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core/index.js \
//   CHROMIUM=/path/to/chromium \
//   node scripts/gen-assets.mjs
//
// Chromium output is opaque but RGBA; these are re-encoded as 8-bit RGB.
import { deflateSync, inflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const WEB = join(here, "..", "apps", "web");
const pw = await import(
  process.env.PLAYWRIGHT_CORE ?? "/home/rs/tooling/dashverse-qa/node_modules/playwright-core/index.js"
);
const chromium = pw.chromium ?? pw.default.chromium;

const NAVY = "#16233a";
const NIGHT = "#0b1220";
const PAPER = "#faf7f0";
const CRIMSON = "#bf3b2b";

/** The "L" mark from app/icon.svg, in a box of the given pixel size. */
function mark(px) {
  return `<div style="position:relative;width:${px}px;height:${px}px;flex:none">
    <div style="position:absolute;left:24%;top:22%;width:18%;height:56%;background:${PAPER}"></div>
    <div style="position:absolute;left:24%;top:64%;width:40%;height:14%;background:${PAPER}"></div>
    <div style="position:absolute;left:66%;top:52%;width:18%;height:14%;background:${CRIMSON}"></div>
  </div>`;
}

/** A canvas-sized box: everything inside is laid out in pixels, never percentages. */
function tile({ w, h, bg, body }) {
  return `<style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden}</style><div style="width:${w}px;height:${h}px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:${bg}">${body}</div>`;
}

const WORDMARK =
  "font-family:'Liberation Sans Narrow',sans-serif;font-weight:700;line-height:1;white-space:nowrap";

const assets = [
  // Apple Wallet: opaque icon tile + wordmark on the pass background colour
  ...[["icon.png", 29], ["icon@2x.png", 58], ["icon@3x.png", 87]].map(([name, w]) => ({
    file: `wallet-assets/${name}`,
    w,
    h: w,
    html: tile({ w, h: w, bg: NIGHT, body: mark(Math.round(w * 0.76)) }),
  })),
  ...[
    ["logo.png", 160, 50, 23],
    ["logo@2x.png", 320, 100, 46],
    ["logo@3x.png", 480, 150, 69],
  ].map(([name, w, h, px]) => ({
    file: `wallet-assets/${name}`,
    w,
    h,
    html: tile({
      w,
      h,
      bg: PAPER,
      body: `<div style="display:flex;align-items:center;gap:${Math.round(px * 0.3)}px"><div style="width:${Math.round(
        px * 0.9,
      )}px;height:${Math.round(px * 0.9)}px;background:${NIGHT};display:flex;align-items:center;justify-content:center">${mark(
        Math.round(px * 0.62),
      )}</div><span style="${WORDMARK};font-size:${px}px;letter-spacing:${px * 0.04}px;color:${NAVY}">LAYOVER</span></div>`,
    }),
  })),
  // Installable app icons: full-bleed squares so the OS mask crops cleanly
  ...[
    ["public/icons/icon-192.png", 192, 104, 30, 14],
    ["public/icons/icon-512.png", 512, 280, 80, 34],
    ["app/apple-icon.png", 180, 98, 28, 12],
  ].map(([file, w, markPx, px, gap]) => ({
    file,
    w,
    h: w,
    html: tile({
      w,
      h: w,
      bg: NAVY,
      body: `<div style="display:flex;flex-direction:column;align-items:center;gap:${gap}px">${mark(markPx)}<span style="${WORDMARK};font-size:${px}px;letter-spacing:${px * 0.06}px;color:${PAPER}">LAYOVER</span></div>`,
    }),
  })),
];

// --- PNG RGB re-encoding (8-bit, non-interlaced input) ---------------------

function crc32(buf) {
  let c;
  const table = (crc32.table ??= Array.from({ length: 256 }, (_, n) => {
    let x = n;
    for (let k = 0; k < 8; k++) x = x & 1 ? 0xedb88320 ^ (x >>> 1) : x >>> 1;
    return x >>> 0;
  }));
  c = 0xffffffff;
  for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Decode a PNG to raw 8-bit rows and drop the alpha channel. */
function toRgbPng(png) {
  let p = 8;
  let w;
  let h;
  let colorType;
  const idat = [];
  while (p < png.length) {
    const len = png.readUInt32BE(p);
    const type = png.toString("latin1", p + 4, p + 8);
    const data = png.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0) throw new Error("expected 8-bit non-interlaced PNG");
      colorType = data[9];
    } else if (type === "IDAT") idat.push(data);
    p += 12 + len;
  }
  const bpp = colorType === 6 ? 4 : 3;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const px = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[y * stride + x - bpp] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? px[(y - 1) * stride + x - bpp] : 0;
      let v = raw[y * (stride + 1) + 1 + x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a);
        const pb = Math.abs(pp - b);
        const pc = Math.abs(pp - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`unsupported PNG filter ${filter}`);
      px[y * stride + x] = v & 255;
    }
  }
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = y * stride + x * bpp;
      rows[y * (w * 3 + 1) + 1 + x * 3] = px[s];
      rows[y * (w * 3 + 1) + 2 + x * 3] = px[s + 1];
      rows[y * (w * 3 + 1) + 3 + x * 3] = px[s + 2];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour, no alpha
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ----------------------------------------------------------------------------

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM ?? "/home/rs/.local/bin/chromium",
  args: ["--no-sandbox", "--font-render-hinting=none"],
});
for (const a of assets) {
  const page = await browser.newPage({ viewport: { width: a.w, height: a.h }, deviceScaleFactor: 1 });
  await page.setContent(a.html);
  const shot = await page.screenshot({ clip: { x: 0, y: 0, width: a.w, height: a.h } });
  await page.close();
  const out = join(WEB, a.file);
  mkdirSync(dirname(out), { recursive: true });
  const png = toRgbPng(shot);
  writeFileSync(out, png);
  console.log(`${a.file}  ${a.w}x${a.h}  ${png.length} bytes`);
}
await browser.close();
