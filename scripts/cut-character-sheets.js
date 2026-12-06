// Cuts 2x2 character sheets (assets-src/characters/*-sheet.webp) into mobile/src/assets/characters/*.png.
// Usage: node scripts/cut-character-sheets.js assets-src/characters mobile/src/assets/characters  (needs: npm i sharp)
const sharp = require('sharp');
const [,, srcDir, outDir] = process.argv;
const sheets = { general: 'general-sheet.webp', grandma: 'grandma-sheet.webp', trainer: 'trainer-sheet.webp' };
const moods = [['disappointed',0,0],['neutral',1,0],['grudging_respect',0,1],['furious',1,1]];
const OUT = 512, A = 24;
(async () => {
  for (const [name, file] of Object.entries(sheets)) {
    const { data, info } = await sharp(`${srcDir}/${file}`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: W, height: H } = info;
    const a = (x, y) => data[(y * W + x) * 4 + 3];
    // find emptiest column/row near the middle as the gutter
    const gutter = (len, other, isCol) => { let best = len/2|0, bestN = 1e9;
      for (let i = len*0.4|0; i < len*0.6; i++) { let n = 0; for (let j = 0; j < other; j++) if ((isCol ? a(i,j) : a(j,i)) > A) n++; if (n < bestN) { bestN = n; best = i; } }
      return [best, bestN]; };
    const [gx, nx] = gutter(W, H, true), [gy, ny] = gutter(H, W, false);
    console.log(name, W, H, 'gutter', gx, nx, gy, ny);
    for (const [mood, cx, cy] of moods) {
      const x0 = cx ? gx : 0, x1 = cx ? W : gx, y0 = cy ? gy : 0, y1 = cy ? H : gy;
      let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (a(x,y) > A) { if (x<minX)minX=x; if(x>maxX)maxX=x; if(y<minY)minY=y; if(y>maxY)maxY=y; }
      const w = maxX-minX+1, h = maxY-minY+1, side = Math.round(Math.max(w,h)*1.04);
      const crop = await sharp(`${srcDir}/${file}`).extract({ left: minX, top: minY, width: w, height: h }).png().toBuffer();
      const left = Math.round((side-w)/2), top = side-h; // centered, bust flush with bottom
      await sharp({ create: { width: side, height: side, channels: 4, background: { r:0,g:0,b:0,alpha:0 } } })
        .composite([{ input: crop, left, top }]).png().toBuffer().then(b => sharp(b).resize(OUT, OUT).png({ compressionLevel: 9, palette: true, quality: 95 })
        .toFile(`${outDir}/${name}_${mood}.png`));
      console.log(' ', mood, w, h);
    }
  }
})();
