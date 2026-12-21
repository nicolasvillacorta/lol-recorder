// Genera el logo de LoL Recorder en vector (SVG) y, a partir de él, todos los íconos.
// Uso: npm run icons   (corre con Electron: usa Chromium para pasar el SVG a PNG)
//
// Construcción (grilla de 334 x 172):
//  - "L" + "o": un solo trazo continuo. El pie de la L se convierte en la base del anillo.
//  - El anillo es una rueda de video con el play adentro; el punto rojo es la luz REC.
//  - La segunda "L" toca el anillo por la derecha.
const fs = require('fs');
const path = require('path');

const PAL = {
  lime: '#CCFF00',
  mint: '#00FFCC',
  teal: '#00A386',
  tealDeep: '#006B5A',
  rec: '#FF3B30',
  white: '#F0F4F8',
  tile: '#0E1114',
  tileEdge: '#232A30',
  idle: '#8A939C',
};

// ---------- geometría ----------
const G = { left: 10, cx: 153, cy: 88, r: 76, top: 26, base: 164, stem: 36, footTop: 128, foot: 88 };
// punto del anillo donde se apoya la parte de arriba del pie de la primera L
const footJoinX = +(G.cx - Math.sqrt(G.r ** 2 - (G.footTop - G.cy) ** 2)).toFixed(2);
const DOT_ANGLE = (-42 * Math.PI) / 180;
const dot = { x: +(G.cx + G.r * Math.cos(DOT_ANGLE)).toFixed(2), y: +(G.cy + G.r * Math.sin(DOT_ANGLE)).toFixed(2) };

function playPath(cx, cy, h) {
  // triángulo de play con esquinas redondeadas por el trazo (stroke-linejoin round)
  const w = h * 0.86;
  const x0 = cx - w * 0.42;
  return `M${x0} ${cy - h / 2} L${x0 + w} ${cy} L${x0} ${cy + h / 2} Z`;
}

function markParts(sw) {
  const lo = [
    `M${footJoinX} ${G.footTop}`,
    `H${G.left + G.stem}`,
    `V${G.top}`,
    `H${G.left}`,
    `V${G.base}`,
    `H${G.cx}`,
    `A${G.r} ${G.r} 0 1 0 ${footJoinX} ${G.footTop}`,
  ].join(' ');
  const x2 = G.cx + G.r; // la segunda L arranca tangente al anillo
  const l2 = `M${x2} ${G.top} H${x2 + G.stem} V${G.footTop} H${x2 + G.foot} V${G.base} H${x2} Z`;
  return { lo, l2, play: playPath(G.cx + 3, G.cy, 58), sw };
}

// Marca "LoL" (horizontal). bg: color de fondo opcional detrás.
function markSvg({ sw = 10, x = 0, y = 0, scale = 1, id = 'm' } = {}) {
  const p = markParts(sw);
  return `
  <g transform="translate(${x} ${y}) scale(${scale})">
    <defs>
      <linearGradient id="${id}-a" x1="10" y1="0" x2="229" y2="0" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="${PAL.lime}"/><stop offset="1" stop-color="${PAL.mint}"/>
      </linearGradient>
      <linearGradient id="${id}-b" x1="229" y1="${G.top}" x2="317" y2="${G.base}" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="${PAL.mint}"/><stop offset="1" stop-color="${PAL.tealDeep}"/>
      </linearGradient>
      <mask id="${id}-k" maskUnits="userSpaceOnUse" x="-20" y="-20" width="380" height="220">
        <rect x="-20" y="-20" width="380" height="220" fill="#fff"/>
        <circle cx="${dot.x}" cy="${dot.y}" r="${sw * 1.45}" fill="#000"/>
      </mask>
    </defs>
    <g fill="none" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
      <path d="${p.l2}" stroke="url(#${id}-b)"/>
      <path d="${p.lo}" stroke="url(#${id}-a)" mask="url(#${id}-k)"/>
      <path d="${p.play}" stroke="url(#${id}-a)"/>
    </g>
    <circle cx="${dot.x}" cy="${dot.y}" r="${sw * 0.85}" fill="${PAL.rec}"/>
  </g>`;
}

// Ícono cuadrado: solo la "o" (anillo + play + REC), que se lee hasta 16 px.
function iconSvg({ tile = true, ring, lamp = PAL.rec, sw = 9 } = {}) {
  const cx = 50, cy = 52, r = 30;
  const a = DOT_ANGLE;
  const d = { x: +(cx + r * Math.cos(a)).toFixed(2), y: +(cy + r * Math.sin(a)).toFixed(2) };
  const ringStroke = ring || 'url(#ig)';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <defs>
    <linearGradient id="ig" x1="20" y1="80" x2="80" y2="20" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${PAL.lime}"/><stop offset="1" stop-color="${PAL.mint}"/>
    </linearGradient>
    <mask id="ik" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
      <rect width="100" height="100" fill="#fff"/><circle cx="${d.x}" cy="${d.y}" r="${sw * 1.5}" fill="#000"/>
    </mask>
  </defs>
  ${tile ? `<rect x="2" y="2" width="96" height="96" rx="22" fill="${PAL.tile}" stroke="${PAL.tileEdge}" stroke-width="2"/>` : ''}
  <g fill="none" stroke="${ringStroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
    <circle cx="${cx}" cy="${cy}" r="${r}" mask="url(#ik)"/>
    <path d="${playPath(cx + 1.5, cy, 24)}"/>
  </g>
  <circle cx="${d.x}" cy="${d.y}" r="${sw * 0.9}" fill="${lamp}"/>
</svg>`;
}

function logoSvg() {
  // logo horizontal: marca + nombre (para README y documentación)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 180" role="img" aria-label="LoL Recorder">
  <style>.n{fill:${PAL.white}}.s{fill:#9AA6B2}@media (prefers-color-scheme: light){.n{fill:#14181C}.s{fill:#56606B}}</style>
  ${markSvg({ x: 0, y: 0, scale: 1 })}
  <text x="372" y="108" class="n" font-family="Inter, 'Segoe UI', Roboto, Arial, sans-serif" font-size="84" font-weight="700" letter-spacing="-1.5">LoLRecorder</text>
  <text x="376" y="149" class="s" font-family="Inter, 'Segoe UI', Roboto, Arial, sans-serif" font-size="25" font-weight="500" letter-spacing="5">GAME VIDEO RECORDER</text>
</svg>`;
}

function markOnlySvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 334 172" role="img" aria-label="LoL Recorder">${markSvg()}
</svg>`;
}

// ---------- salida ----------
const out = path.join(__dirname, '..', 'assets');
fs.mkdirSync(out, { recursive: true });
const svgs = {
  'logo.svg': logoSvg(),
  'logo-mark.svg': markOnlySvg(),
  'icon.svg': iconSvg(),
};
for (const [f, s] of Object.entries(svgs)) fs.writeFileSync(path.join(out, f), s.trim() + '\n');

// Variantes para tamaños chicos: trazo más grueso para que no se pierda.
const variants = {
  app: (s) => iconSvg({ sw: s <= 24 ? 12 : s <= 48 ? 10 : 9 }),
  trayIdle: (s) => iconSvg({ tile: false, ring: PAL.white, lamp: PAL.idle, sw: s <= 24 ? 13 : 11 }),
  trayRec: (s) => iconSvg({ tile: false, ring: PAL.white, lamp: PAL.rec, sw: s <= 24 ? 13 : 11 }),
};

function ico(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  let offset = 6 + 16 * pngs.length;
  const entries = pngs.map(({ size, buf }) => {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(buf.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += buf.length;
    return e;
  });
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.buf)]);
}

async function rasterize(win, svg, w, h = w) {
  const url = 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
  const b64 = await win.webContents.executeJavaScript(`new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = ${w}; c.height = ${h};
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, ${w}, ${h});
      res(c.toDataURL('image/png').split(',')[1]);
    };
    img.onerror = () => rej(new Error('svg'));
    img.src = ${JSON.stringify(url)};
  })`);
  return Buffer.from(b64, 'base64');
}

const { app, BrowserWindow } = require('electron');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, webPreferences: { offscreen: true } });
  await win.loadURL('about:blank');
  const pngs = async (fn, sizes) => Promise.all(sizes.map(async (s) => ({ size: s, buf: await rasterize(win, fn(s), s) })));

  fs.writeFileSync(path.join(out, 'icon.ico'), ico(await pngs(variants.app, [16, 24, 32, 48, 64, 128, 256])));
  fs.writeFileSync(path.join(out, 'icon.png'), await rasterize(win, variants.app(256), 256));
  fs.writeFileSync(path.join(out, 'tray-idle.ico'), ico(await pngs(variants.trayIdle, [16, 20, 24, 32, 40, 48])));
  fs.writeFileSync(path.join(out, 'tray-rec.ico'), ico(await pngs(variants.trayRec, [16, 20, 24, 32, 40, 48])));

  // Vista previa opcional: ICON_PREVIEW=<carpeta>
  const prev = process.env.ICON_PREVIEW;
  if (prev) {
    fs.mkdirSync(prev, { recursive: true });
    fs.writeFileSync(path.join(prev, 'logo.png'), await rasterize(win, logoSvg(), 1800, 360));
    fs.writeFileSync(path.join(prev, 'mark.png'), await rasterize(win, markOnlySvg(), 1002, 516));
    for (const s of [256, 48, 32, 24, 16]) fs.writeFileSync(path.join(prev, `app-${s}.png`), await rasterize(win, variants.app(s), s));
    for (const s of [32, 16]) {
      fs.writeFileSync(path.join(prev, `tray-idle-${s}.png`), await rasterize(win, variants.trayIdle(s), s));
      fs.writeFileSync(path.join(prev, `tray-rec-${s}.png`), await rasterize(win, variants.trayRec(s), s));
    }
  }
  console.log('Logo e íconos listos en assets/');
  app.quit();
});
