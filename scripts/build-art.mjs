// Gera os PNGs distribuídos em public/assets a partir das definições em art/.
// Uso: npm run art   (os PNGs gerados são versionados; Node só é preciso aqui)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIGHTERS, fighterSheet } from '../art/fighters.mjs';
import { Raster } from '../art/raster.mjs';
import { arenaTileset, fxSheet, iconRaster } from '../art/tiles.mjs';
import { encodePng } from './png.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (...p) => path.join(root, 'public', ...p);

function write (file, raster)
{
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, encodePng(raster.w, raster.h, raster.rgba()));
    console.log('gerado', path.relative(root, file), `${raster.w}×${raster.h}`);
}

for (const def of FIGHTERS) write(out('assets', 'fighters', `${def.id}.png`), fighterSheet(def));
for (const id of ['patio', 'arquipelago']) write(out('assets', 'arenas', `${id}.png`), arenaTileset(id));
write(out('assets', 'fx.png'), fxSheet());
write(out('favicon.png'), iconRaster(32));
write(out('apple-touch-icon.png'), iconRaster(176));

// Prancha de conferência (não publicada): todos os quadros ampliados.
if (process.argv.includes('--preview'))
{
    const sheets = [...FIGHTERS.map(fighterSheet), arenaTileset('patio'), arenaTileset('arquipelago'), fxSheet()];
    const w = Math.max(...sheets.map((s) => s.w));
    const h = sheets.reduce((a, s) => a + s.h + 2, 0);
    const board = new Raster(w, h).rect(0, 0, w, h, '#3a3a4a');
    let y = 0;
    for (const s of sheets) { board.blit(s, 0, y); y += s.h + 2; }
    const file = process.argv[process.argv.indexOf('--preview') + 1];
    const big = board.scaled(6);
    fs.writeFileSync(file, encodePng(big.w, big.h, big.rgba()));
    console.log('prévia', file);
}
