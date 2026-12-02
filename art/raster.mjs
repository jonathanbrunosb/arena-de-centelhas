// Pequena "tela" de pixels usada pelo gerador de arte.

export function hex (c)
{
    const n = parseInt(c.slice(1, 7), 16);
    const a = c.length > 7 ? parseInt(c.slice(7, 9), 16) : 255;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
}

export class Raster
{
    constructor (w, h)
    {
        this.w = w;
        this.h = h;
        this.px = new Array(w * h).fill(null);
    }

    get (x, y)
    {
        return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.px[y * this.w + x];
    }

    set (x, y, c)
    {
        if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
        return this;
    }

    rect (x, y, w, h, c)
    {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
        return this;
    }

    ellipse (cx, cy, rx, ry, c)
    {
        for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        {
            for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
            {
                const dx = (x + 0.5 - cx) / rx;
                const dy = (y + 0.5 - cy) / ry;
                if (dx * dx + dy * dy <= 1) this.set(x, y, c);
            }
        }
        return this;
    }

    /** Desenha linhas de texto centralizadas usando uma paleta letra→cor. */
    rows (rows, palette, y0 = 0)
    {
        rows.forEach((row, j) =>
        {
            const x0 = Math.floor((this.w - row.length) / 2);
            [...row].forEach((ch, i) =>
            {
                if (ch === '.' || ch === ' ') return;
                const c = palette[ch];
                if (!c) throw new Error(`Cor '${ch}' ausente na paleta`);
                this.set(x0 + i, y0 + j, c);
            });
        });
        return this;
    }

    /** Contorno de 1 px nas casas vazias vizinhas a pixels preenchidos. */
    outline (c)
    {
        const add = [];
        for (let y = 0; y < this.h; y++)
        {
            for (let x = 0; x < this.w; x++)
            {
                if (this.get(x, y)) continue;
                if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push([x, y]);
            }
        }
        for (const [x, y] of add) this.set(x, y, c);
        return this;
    }

    map (fn)
    {
        const r = new Raster(this.w, this.h);
        for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) r.set(x, y, fn(this.get(x, y), x, y));
        return r;
    }

    blit (src, ox, oy, flipX = false)
    {
        for (let y = 0; y < src.h; y++)
        {
            for (let x = 0; x < src.w; x++)
            {
                const c = src.get(flipX ? src.w - 1 - x : x, y);
                if (c) this.set(ox + x, oy + y, c);
            }
        }
        return this;
    }

    static strip (frames)
    {
        const w = frames[0].w;
        const out = new Raster(w * frames.length, frames[0].h);
        frames.forEach((f, i) => out.blit(f, i * w, 0));
        return out;
    }

    scaled (k)
    {
        const r = new Raster(this.w * k, this.h * k);
        for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) r.set(x, y, this.get(Math.floor(x / k), Math.floor(y / k)));
        return r;
    }

    rgba ()
    {
        const out = new Uint8Array(this.w * this.h * 4);
        this.px.forEach((c, i) =>
        {
            if (!c) return;
            const [r, g, b, a] = hex(c);
            out.set([r, g, b, a], i * 4);
        });
        return out;
    }
}

/** Ruído determinístico por coordenada, para texturas de piso. */
export function noise (x, y, seed = 0)
{
    let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
