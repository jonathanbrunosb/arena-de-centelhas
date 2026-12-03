/*
 * Teste ponta a ponta com Playwright (Chromium). Não roda no CI por padrão.
 * Uso: npm run build && node e2e/smoke.cjs [url]   (padrão http://localhost:4173/arena-de-centelhas/)
 * Requer o pacote "playwright" disponível (npx playwright / instalação global).
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = process.argv[2] || 'http://localhost:4173/arena-de-centelhas/';
const OUT = process.env.SHOTS || path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function record (profile, test, ok, note = '') { results.push({ profile, test, ok, note }); console.log(`${ok ? 'OK  ' : 'FALHA'} [${profile}] ${test}${note ? ' — ' + note : ''}`); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const snap = (page) => page.evaluate(() => window.__arena.snapshot());

async function waitFor (page, fn, timeout = 15000, every = 100)
{
    const t0 = Date.now();
    while (Date.now() - t0 < timeout)
    {
        const s = await snap(page);
        if (fn(s)) return s;
        await sleep(every);
    }
    throw new Error('tempo esgotado esperando condição');
}

async function open (browser, profile, ctxOpts, query = '')
{
    const ctx = await browser.newContext(ctxOpts);
    const page = await ctx.newPage();
    const errors = [];
    const bad = [];
    const loaded = new Set();
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); else loaded.add(r.url()); });
    await page.goto(URL + query, { waitUntil: 'load' });
    return { ctx, page, errors, bad, loaded, profile };
}

/** O canvas precisa cobrir toda a área reservada à arena (nenhuma faixa vazia). */
async function checkFill (t, label)
{
    const r = await t.page.evaluate(() =>
    {
        const c = document.querySelector('#arena-host canvas').getBoundingClientRect();
        const w = document.querySelector('#arena-wrap').getBoundingClientRect();
        return { c: [c.left, c.top, c.width, c.height].map(Math.round), w: [w.left, w.top, w.width, w.height].map(Math.round) };
    });
    const ok = r.c.every((v, i) => Math.abs(v - r.w[i]) <= 1);
    record(t.profile, `arena ocupa toda a área (${label})`, ok, JSON.stringify(r));
}

/** No celular, placar, cronômetro e botões ficam numa única linha. */
async function checkHudRow (t, label)
{
    const r = await t.page.evaluate(() =>
    {
        const box = (e) => { const b = e.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom), r: Math.round(b.right) }; };
        const items = [...document.querySelectorAll('#hud-players .chip, #hud-timer, #btn-mute, #btn-pause')].map(box);
        return { items, hud: Math.round(document.querySelector('#hud').getBoundingClientRect().height), vw: innerWidth };
    });
    const mid = (i) => (i.t + i.b) / 2;
    const m0 = mid(r.items[0]);
    const oneRow = r.items.every((i) => Math.abs(mid(i) - m0) < 14) && r.items.every((i) => i.r <= r.vw);
    record(t.profile, `placar e cronômetro numa linha (${label})`, oneRow && r.hud <= 64, `altura ${r.hud}px`);
}

async function checkAssets (t)
{
    const pngs = [...t.loaded].filter((u) => u.endsWith('.png'));
    const expected = ['fighters/ivo.png', 'fighters/nacre.png', 'fighters/vesper.png', 'fighters/momo.png', 'arenas/ilha.png', 'bomb.png', 'fx.png'];
    const missing = expected.filter((e) => !pngs.some((u) => u.includes(new globalThis.URL(URL).pathname + 'assets/' + e)));
    const s = await snap(t.page);
    record(t.profile, 'imagens carregadas do subcaminho', missing.length === 0 && t.bad.length === 0 && (!s.missingArt || s.missingArt.length === 0), missing.concat(t.bad).join(', '));
}

async function desktop (browser)
{
    // Notebook: 1366×768 com barra do navegador visível (~111 px) → 1366×657 de área útil.
    const t = await open(browser, 'notebook 1366×657', { viewport: { width: 1366, height: 657 } });
    const { page } = t;

    // Fluxo só pelo teclado.
    const focused = await page.evaluate(() => document.activeElement && document.activeElement.id);
    record(t.profile, 'foco inicial em Jogar', focused === 'btn-play', focused);
    await page.keyboard.press('Enter');
    await page.waitForSelector('#scr-setup:not([hidden])');
    // Primeira visita (sem preferências salvas): bots Calmos por padrão.
    const firstLevel = await page.$eval('#setup-form input[name="bots"]:checked', (e) => e.value);
    record(t.profile, 'primeira partida começa com bots Calmos', firstLevel === 'calmo', firstLevel);
    await page.keyboard.press('Enter'); // começa com o padrão (solo)
    await waitFor(page, (s) => s.phase === 'playing');
    await checkAssets(t);
    record(t.profile, 'partida solo iniciada por teclado', true);

    const layout = await page.evaluate(() =>
    {
        const c = document.querySelector('#arena-host canvas').getBoundingClientRect();
        const hud = document.querySelector('#hud').getBoundingClientRect();
        const hint = document.querySelector('#hint').getBoundingClientRect();
        return { c: [c.left, c.top, c.width, c.height], hud: hud.bottom, hintBottom: hint.bottom, vh: innerHeight, vw: innerWidth, sw: document.documentElement.scrollWidth };
    });
    const fits = layout.c[1] >= layout.hud - 1 && layout.c[1] + layout.c[3] <= layout.vh && layout.hintBottom <= layout.vh && layout.sw <= layout.vw;
    record(t.profile, 'arena, placar e ações cabem na tela', fits, JSON.stringify(layout));
    await checkFill(t, 'notebook');
    await page.screenshot({ path: path.join(OUT, 'notebook-partida.png') });

    // Movimento + esfera (WASD + Espaço).
    const before = await snap(page);
    const me = before.fighters[0];
    await page.keyboard.down('KeyD'); await sleep(300); await page.keyboard.up('KeyD');
    await page.keyboard.down('KeyS'); await sleep(300); await page.keyboard.up('KeyS');
    let s = await snap(page);
    record(t.profile, 'WASD move o jogador', s.fighters[0].x !== me.x || s.fighters[0].y !== me.y, `${me.x},${me.y} → ${s.fighters[0].x},${s.fighters[0].y}`);
    await page.keyboard.press('Space');
    await sleep(50);
    s = await snap(page);
    record(t.profile, 'Espaço solta a esfera', s.bombs >= 1);
    // O alcance da esfera aparece no chão (casa da esfera + braços da cruz).
    record(t.profile, 'alcance da esfera marcado no chão', s.reachCells >= 3, `casas marcadas: ${s.reachCells}`);
    // Dentro do próprio alcance, a dica de fuga aponta uma casa segura (recalculada a cada 100 ms).
    for (let i = 0; i < 10 && s.hintCells === 0; i++) { await sleep(50); s = await snap(page); }
    record(t.profile, 'dica de fuga aparece dentro do alcance', s.hintCells >= 1, `casas no caminho: ${s.hintCells}`);
    await page.screenshot({ path: path.join(OUT, 'alcance-esfera.png') });
    // Fuga seguindo a dica de fuga (setas: o solo aceita as duas combinações).
    {
        const keyFor = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
        let cur = await snap(page);
        for (let i = 0; i < 8 && cur.hint && cur.hint.length > 0 && cur.fighters[0].alive; i++)
        {
            const me = cur.fighters[0];
            const nx = cur.hint[0];
            const dir = nx.x > me.x ? 'right' : nx.x < me.x ? 'left' : nx.y > me.y ? 'down' : 'up';
            await page.keyboard.down(keyFor[dir]); await sleep(240); await page.keyboard.up(keyFor[dir]);
            cur = await snap(page);
        }
        record(t.profile, 'seguindo a dica o jogador sai do alcance (e a dica some)', cur.fighters[0].alive && cur.hintCells === 0, `casas: ${cur.hintCells} · vivo: ${cur.fighters[0].alive}`);
        await sleep(2200); // a esfera explode longe do jogador
    }

    // Pausa e retomada.
    await page.keyboard.press('Escape');
    s = await snap(page);
    const t1 = s.timeLeftMs;
    await sleep(600);
    s = await snap(page);
    record(t.profile, 'Esc pausa e congela o tempo', s.phase === 'paused' && s.timeLeftMs === t1);
    const resumeFocus = await page.evaluate(() => document.activeElement.id);
    await page.keyboard.press('Enter');
    s = await snap(page);
    record(t.profile, 'Enter retoma (foco em Continuar)', s.phase === 'playing' && resumeFocus === 'btn-resume');

    // Perda de foco: pausa e limpa entradas.
    await page.keyboard.down('KeyD');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.keyboard.up('KeyD');
    s = await snap(page);
    record(t.profile, 'perder o foco pausa a partida', s.phase === 'paused');
    await page.click('#btn-resume');

    // Acelera para concluir a rodada.
    await page.evaluate(() => window.__arena.setSpeed(12));
    s = await waitFor(page, (x) => x.phase === 'over', 30000);
    await page.waitForSelector('#ov-result:not([hidden])');
    await sleep(700);
    const title = await page.textContent('#result-h');
    const hits = s.fighters.filter((f) => !f.alive).length;
    const markers = await page.$$eval('#result-list li', (els) => els.map((e) => e.textContent));
    record(t.profile, 'rodada solo completa com resultado', !!title, `${title} | ${JSON.stringify(s.result)} | caídos ${hits}`);
    record(t.profile, 'resultado lista as casas atingidas', markers.filter((m) => m.includes('✖')).length === hits, markers.join(' / '));
    await page.screenshot({ path: path.join(OUT, 'notebook-resultado.png') });
    const remFocus = await page.evaluate(() => document.activeElement.id);
    await page.keyboard.press('Enter');
    s = await waitFor(page, (x) => x.phase === 'countdown' || x.phase === 'playing');
    record(t.profile, 'revanche pelo teclado', remFocus === 'btn-rematch' && s.timeLeftMs > 89000);

    // Recarregar a página.
    await page.reload({ waitUntil: 'load' });
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await waitFor(page, (x) => x.phase === 'playing');
    record(t.profile, 'recarregar e jogar de novo', t.errors.length === 0, t.errors.join(' | '));
    await t.ctx.close();
}

async function localTwo (browser)
{
    const t = await open(browser, 'PC 1920×969 dois jogadores', { viewport: { width: 1920, height: 969 } });
    const { page } = t;
    await page.click('#btn-play');
    // Seleção por teclado: modo → seta para "Dois no teclado".
    await page.focus('#setup-form input[name="mode"]:checked');
    await page.keyboard.press('ArrowRight');
    const p2Visible = await page.isVisible('#grp-p2');
    record(t.profile, 'seta escolhe modo local e mostra Jogador 2', p2Visible);
    // Jogador 2 escolhe o Momo pelo clique.
    await page.click('#grp-p2 input[value="momo"] + span');
    await page.click('#fs-arena input[value="platos"] + span');
    await page.click('#btn-start');
    await waitFor(page, (s) => s.phase === 'playing');
    const a = await snap(page);
    record(t.profile, 'dois humanos + dois bots', a.fighters.filter((f) => f.kind === 'human').length === 2 && a.fighters.length === 4);
    await page.keyboard.down('KeyS');
    await page.keyboard.down('ArrowDown');
    await sleep(300);
    await page.keyboard.press('Space');
    await page.keyboard.press('Enter');
    await sleep(50);
    const b = await snap(page);
    await page.keyboard.up('KeyS');
    await page.keyboard.up('ArrowDown');
    const moved = (i) => a.fighters[i].x !== b.fighters[i].x || a.fighters[i].y !== b.fighters[i].y || a.fighters[i].ty !== b.fighters[i].ty;
    record(t.profile, 'J1 (WASD) e J2 (setas) se movem ao mesmo tempo', moved(0) && moved(1));
    record(t.profile, 'J1 e J2 soltam esferas (Espaço/Enter)', b.bombs >= 2, `esferas: ${b.bombs}`);
    await page.screenshot({ path: path.join(OUT, 'pc-local.png') });
    await page.evaluate(() => window.__arena.setSpeed(12));
    await waitFor(page, (x) => x.phase === 'over', 30000);
    await page.waitForSelector('#ov-result:not([hidden])');
    await sleep(700);
    await page.click('#btn-rematch');
    const r = await waitFor(page, (x) => x.phase === 'countdown' || x.phase === 'playing');
    record(t.profile, 'rodada local completa e revanche por clique', r.fighters.filter((f) => f.kind === 'human').length === 2, t.errors.join(' | '));
    await t.ctx.close();
}

async function touchAt (cdp, type, points)
{
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
}

async function center (page, sel)
{
    const r = await page.$eval(sel, (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; });
    return r;
}

/**
 * Celular: a arena não pode tremer. Simula a barra do navegador aparecendo e sumindo
 * (rajada de mudanças de altura) com o polegar no joystick, e verifica que a imagem
 * nunca é esticada, que o enquadramento é refeito no máximo uma vez por rajada e que,
 * parada a tela, o layout fica idêntico durante o jogo.
 */
async function mobileSteady (browser)
{
    const dev = { ...devices['iPhone 13'], viewport: { width: 440, height: 860 }, deviceScaleFactor: 3 };
    const t = await open(browser, 'celular sem tremor', dev);
    const { page } = t;
    const cdp = await page.context().newCDPSession(page);
    const tap = async (sel) => { const c = await center(page, sel); await touchAt(cdp, 'touchStart', [{ x: c.x, y: c.y, id: 9 }]); await touchAt(cdp, 'touchEnd', []); };
    await tap('#btn-play');
    await page.waitForSelector('#scr-setup:not([hidden])');
    await tap('#btn-start');
    await waitFor(page, (s) => s.phase === 'playing');
    await sleep(400);
    const metrics = () => page.evaluate(() =>
    {
        const cv = document.querySelector('#arena-host canvas');
        const host = document.querySelector('#arena-host').getBoundingClientRect();
        const sx = cv.width / cv.clientWidth;
        const sy = cv.height / cv.clientHeight;
        return { stretch: Math.abs(sx - sy) / Math.max(sx, sy), css: `${cv.clientWidth}x${cv.clientHeight}`, host: `${Math.floor(host.width)}x${Math.floor(host.height)}`, wrap: JSON.stringify(document.querySelector('#arena-wrap').getBoundingClientRect()) };
    });

    // 1) Parado, com o polegar no joystick: layout e zoom idênticos por 1,5 s.
    const pad = await center(page, '#pad');
    await touchAt(cdp, 'touchStart', [{ x: pad.x + pad.w * 0.35, y: pad.y, id: 1 }]);
    const states = new Set();
    for (let i = 0; i < 30; i++) { const m = await metrics(); const z = (await snap(page)).cameraZoom; states.add(`${m.wrap}|${m.css}|${z}`); await sleep(50); }
    await touchAt(cdp, 'touchEnd', []);
    record(t.profile, 'segurando o joystick, arena e zoom não mudam', states.size === 1, `${states.size} estado(s)`);

    // 2) Rajada de mudanças de altura (barra do navegador): nunca estica, refaz no máximo uma vez.
    const fits0 = (await snap(page)).fits;
    let worst = 0;
    for (let i = 0; i < 12; i++)
    {
        await page.setViewportSize({ width: 440, height: i % 2 ? 860 : 800 });
        await sleep(40);
        worst = Math.max(worst, (await metrics()).stretch);
    }
    await page.setViewportSize({ width: 440, height: 860 });
    await sleep(500);
    const fits1 = (await snap(page)).fits;
    const end = await metrics();
    record(t.profile, 'barra do navegador indo e vindo: imagem nunca esticada', worst < 0.01, `pior distorção ${(worst * 100).toFixed(2)}%`);
    record(t.profile, 'rajada de redimensionamento refaz o enquadramento no máximo uma vez', fits1 - fits0 <= 1, `refeitos: ${fits1 - fits0}`);
    record(t.profile, 'depois da rajada o canvas ocupa a área certa', Math.abs(parseInt(end.css) - parseInt(end.host)) <= 2, `${end.css} em ${end.host}`);

    // 3) Joystick de bolinha: a bolinha acompanha o polegar e volta ao centro ao soltar.
    await touchAt(cdp, 'touchStart', [{ x: pad.x, y: pad.y - pad.w * 0.4, id: 2 }]);
    await sleep(80);
    const moved = await page.$eval('#pad', (e) => ({ dir: e.dataset.dir, tf: e.querySelector('.stick-knob').style.transform }));
    await touchAt(cdp, 'touchEnd', []);
    await sleep(200);
    const back = await page.$eval('#pad', (e) => ({ dir: e.dataset.dir, tf: e.querySelector('.stick-knob').style.transform }));
    record(t.profile, 'joystick: bolinha segue o polegar (para cima) e volta ao soltar', moved.dir === 'up' && /translate\(0(\.0)?px, -\d/.test(moved.tf) && back.dir === '' && back.tf === '', `${JSON.stringify(moved)} → ${JSON.stringify(back)}`);
    await page.screenshot({ path: path.join(OUT, 'celular-joystick.png') });
    record(t.profile, 'sem erros no console', t.errors.length === 0, t.errors.join(' | '));
    await t.ctx.close();
}

async function mobile (browser, name, device)
{
    const t = await open(browser, name, { ...device });
    const { page } = t;
    const cdp = await page.context().newCDPSession(page);
    const tap = async (sel) =>
    {
        const c = await center(page, sel);
        await touchAt(cdp, 'touchStart', [{ x: c.x, y: c.y, id: 9 }]);
        await touchAt(cdp, 'touchEnd', []);
    };
    const localHidden = await page.$eval('#fs-mode', (e) => e.hidden);
    record(t.profile, 'celular prioriza solo (escolha de modo oculta)', localHidden);
    await tap('#btn-play');
    await page.waitForSelector('#scr-setup:not([hidden])');
    await tap('#btn-start');
    await waitFor(page, (s) => s.phase === 'playing');
    await checkAssets(t);

    const geo = await page.evaluate(() =>
    {
        const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
        return { canvas: r('#arena-host canvas'), pad: r('#pad'), bomb: r('#bomb-btn'), pause: r('#btn-pause'), vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight };
    });
    const portrait = geo.vh > geo.vw;
    const below = geo.pad.t >= geo.canvas.b - 1 && geo.bomb.t >= geo.canvas.b - 1;
    record(t.profile, 'retrato: direcional e esfera abaixo da arena', portrait && below, JSON.stringify({ canvas: geo.canvas, pad: geo.pad, bomb: geo.bomb }));
    const armMin = Math.min(geo.pad.w / 3, geo.bomb.w, geo.pause.w);
    record(t.profile, 'alvos de toque ≥ 48 px', armMin >= 48, `menor: ${armMin.toFixed(1)}`);
    record(t.profile, 'sem rolagem da página', geo.sw <= geo.vw && geo.sh <= geo.vh);
    await checkFill(t, 'retrato');
    await checkHudRow(t, 'retrato');
    await page.screenshot({ path: path.join(OUT, `${name.replace(/\W+/g, '-')}-retrato.png`) });

    // Dois dedos: segura direita no direcional e toca a esfera com o outro polegar.
    const pad = await center(page, '#pad');
    const bomb = await center(page, '#bomb-btn');
    const s0 = await snap(page);
    // Para baixo: livre no início do jogador 1 nas duas orientações da arena.
    const hold = { x: pad.x, y: pad.y + pad.w * 0.35, id: 1 };
    await touchAt(cdp, 'touchStart', [hold]);
    await sleep(320);
    await touchAt(cdp, 'touchStart', [hold, { x: bomb.x, y: bomb.y, id: 2 }]);
    await sleep(60);
    // No CDP, touchEnd recebe o ponto que termina: solta só o dedo da esfera.
    await touchAt(cdp, 'touchEnd', [{ x: bomb.x, y: bomb.y, id: 2 }]);
    const s1 = await snap(page);
    await sleep(350);
    const s2 = await snap(page);
    // A direção continua acionada no direcional (independe de bots fecharem o caminho).
    const stillHeld = await page.$eval('#pad', (e) => e.dataset.dir === 'down');
    await touchAt(cdp, 'touchEnd', []);
    const f0 = s0.fighters[0]; const f1 = s1.fighters[0]; const f2 = s2.fighters[0];
    record(t.profile, 'segurar direção move', f1.y !== f0.y || f1.ty !== f0.ty, `${f0.y}→${f1.y}`);
    record(t.profile, 'segundo dedo solta a esfera sem soltar a direção', s1.bombs >= 1);
    record(t.profile, 'soltar um dedo preserva o outro (direção segue acionada)', stillHeld,
        `baixo acionado: ${stillHeld}; ${f1.x},${f1.tx} → ${f2.x},${f2.tx}`);

    // Rotação durante a partida.
    const before = await snap(page);
    const vp = page.viewportSize();
    await page.setViewportSize({ width: vp.height, height: vp.width });
    await sleep(500);
    const after = await snap(page);
    const geo2 = await page.evaluate(() =>
    {
        const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
        return { canvas: r('#arena-host canvas'), pad: r('#pad'), bomb: r('#bomb-btn'), vw: innerWidth, vh: innerHeight };
    });
    // Controles nas laterais E na mesma faixa vertical da arena; arena usando a altura disponível.
    const sameRow = (a) => a.t < geo2.canvas.b && a.b > geo2.canvas.t;
    const sides = geo2.pad.r <= geo2.canvas.l + 1 && geo2.bomb.l >= geo2.canvas.r - 1
        && sameRow(geo2.pad) && sameRow(geo2.bomb) && geo2.canvas.h >= geo2.vh * 0.6;
    record(t.profile, 'paisagem: controles nas laterais', sides, JSON.stringify(geo2));
    const kept = after.phase === before.phase || after.phase === 'paused';
    record(t.profile, 'rotação preserva tempo, placar e posições', kept && after.timeLeftMs <= before.timeLeftMs && after.timeLeftMs > before.timeLeftMs - 2000 && after.fighters.length === 4,
        `tempo ${before.timeLeftMs}→${after.timeLeftMs}`);
    await checkFill(t, 'paisagem');
    await page.screenshot({ path: path.join(OUT, `${name.replace(/\W+/g, '-')}-paisagem.png`) });

    // Toque interrompido (troca de app): limpa comandos e pausa.
    await touchAt(cdp, 'touchStart', [{ x: pad.y, y: pad.x, id: 3 }]);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await touchAt(cdp, 'touchCancel', []);
    const p = await snap(page);
    record(t.profile, 'trocar de app pausa e limpa comandos', p.phase === 'paused');
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); });
    await tap('#btn-resume');

    // Termina e pede revanche por toque.
    await page.evaluate(() => window.__arena.setSpeed(12));
    await waitFor(page, (x) => x.phase === 'over', 30000);
    await page.waitForSelector('#ov-result:not([hidden])');
    await sleep(700);
    await page.screenshot({ path: path.join(OUT, `${name.replace(/\W+/g, '-')}-resultado.png`) });
    await tap('#btn-rematch');
    const r = await waitFor(page, (x) => x.phase === 'countdown' || x.phase === 'playing');
    record(t.profile, 'revanche por toque', r.timeLeftMs > 89000, t.errors.join(' | '));
    await t.ctx.close();
}


/** Explosões e morte súbita não podem tremer nem piscar a tela (atrapalha a jogabilidade). */
async function steadyScreen (browser)
{
    const t = await open(browser, 'tela estável', { viewport: { width: 1366, height: 768 } });
    const { page } = t;
    await page.evaluate(() => localStorage.setItem('arena-centelhas:config', JSON.stringify({ mode: 'local', p1: 'ivo', p2: 'nacre', arena: 'coliseu', bots: 'afiado', botCount: 2, bestOf: 1 })));
    await page.reload({ waitUntil: 'load' });
    await page.click('#btn-play');
    await page.click('#btn-start');
    await waitFor(page, (x) => x.phase === 'playing');
    await page.evaluate(() => window.__arena.setSpeed(3));
    let fx = 0;
    let samples = 0;
    let sawBombs = false;
    let sawSudden = false;
    const t0 = Date.now();
    while (Date.now() - t0 < 40000)
    {
        const s = await snap(page);
        if (s.phase === 'over') break;
        samples++;
        if (s.cameraFx) fx++;
        if (s.bombs > 0) sawBombs = true;
        if (s.timeLeftMs < 28000) sawSudden = true;
        await sleep(25);
    }
    record(t.profile, 'explosões e morte súbita sem tremor nem clarão na tela', sawBombs && fx === 0, `amostras ${samples}, com efeito ${fx}, morte súbita ${sawSudden ? 'sim' : 'não'}`);
    record(t.profile, 'sem erros no console', t.errors.length === 0, t.errors.join(' | '));
    await t.ctx.close();
}

/** Escada de dificuldade: botão na tela inicial, degrau em jogo, derrota mantém o degrau, progresso salvo. */
async function ladder (browser)
{
    const t = await open(browser, 'escada', { viewport: { width: 1366, height: 768 } });
    const { page } = t;
    const info = await page.textContent('#ladder-info');
    const status = await page.textContent('#ladder-status');
    record(t.profile, 'tela inicial mostra o degrau 1 e a barra de progresso', /Degrau 1 de 9 · 1 bot calmo/.test(info) && /▱{9} · 0 de 9 vencidos/.test(status), `${info} | ${status}`);
    await page.screenshot({ path: path.join(OUT, 'escada-inicio.png') });

    await page.click('#btn-ladder');
    await page.waitForSelector('#banner:not([hidden])');
    const banner = await page.textContent('#banner');
    const s0 = await waitFor(page, (x) => x.phase === 'playing');
    record(t.profile, 'degrau 1: você contra 1 bot calmo', /Degrau 1 de 9/.test(banner) && s0.fighters.length === 2 && s0.ladder && s0.ladder.at === 0, banner);

    // Parado, você cai: o degrau não avança e o botão vira "Tentar de novo".
    await page.evaluate(() => window.__arena.setSpeed(12));
    await waitFor(page, (x) => x.phase === 'over', 120000, 50);
    await page.waitForSelector('#ov-result:not([hidden])');
    await sleep(700);
    const end = await snap(page);
    const won = end.result.kind === 'win' && end.result.winnerId === 0;
    const line = await page.textContent('#result-streak');
    const btn = await page.textContent('#btn-rematch');
    record(t.profile, 'resultado da escada mostra o degrau e o próximo passo', won
        ? /Degrau 1 vencido/.test(line) && btn === 'Próximo degrau' && end.ladder.unlocked === 1
        : /Degrau 1 de 9 .* tente de novo/.test(line) && btn === 'Tentar de novo' && end.ladder.unlocked === 0, `${line} | ${btn}`);
    await page.click('#btn-rematch');
    const again = await waitFor(page, (x) => x.phase === 'countdown' || x.phase === 'playing');
    record(t.profile, 'o botão principal joga o degrau certo', again.ladder && again.ladder.at === (won ? 1 : 0));

    // Progresso salvo (8 degraus vencidos) aparece ao voltar à tela inicial.
    await page.evaluate(() => localStorage.setItem('arena-centelhas:ladder', JSON.stringify({ unlocked: 8, best: [40000, 41000, 42000, 43000, 44000, 45000, 46000, 47000, null], completed: false })));
    await page.reload({ waitUntil: 'load' });
    const info2 = await page.textContent('#ladder-info');
    const status2 = await page.textContent('#ladder-status');
    record(t.profile, 'progresso salvo: degrau 9 liberado (3 bots afiados)', /Degrau 9 de 9 · 3 bots afiados/.test(info2) && /▰{8}▱ · 8 de 9 vencidos/.test(status2), `${info2} | ${status2}`);
    record(t.profile, 'sem erros no console', t.errors.length === 0, t.errors.join(' | '));
    await t.ctx.close();
}

/** Série melhor de 3: placar, mesmos bots, próxima rodada, nova série; rodada segue depois que você cai. */
async function bestOfThree (browser)
{
    const t = await open(browser, 'melhor de 3', { viewport: { width: 1366, height: 768 } });
    const { page } = t;
    await page.evaluate(() => localStorage.setItem('arena-centelhas:config', JSON.stringify({ mode: 'solo', p1: 'ivo', p2: 'nacre', arena: 'coliseu', bots: 'afiado', botCount: 3, bestOf: 3 })));
    await page.reload({ waitUntil: 'load' });
    await page.click('#btn-play');
    const summary = await page.textContent('#setup-summary');
    record(t.profile, 'formato aparece no resumo da partida', /melhor de 3/.test(summary), summary);
    await page.click('#btn-start');
    await page.waitForSelector('#banner:not([hidden])');
    const banner1 = await page.textContent('#banner');
    const r1 = await waitFor(page, (x) => x.phase === 'playing');
    const pipsHud = await page.$$eval('#hud-players .pips', (els) => els.length);
    record(t.profile, 'faixa "Rodada 1 · melhor de 3" e bolinhas no placar', /Rodada 1 · melhor de 3/.test(banner1) && pipsHud === 4, `${banner1} | ${pipsHud}`);

    // Você solta a esfera no início e fica parado: cai com ~2 s de jogo, com os 3 bots
    // ainda de pé (se esperasse um bot derrubá-lo, poderia ser o penúltimo a cair e a
    // rodada acabaria no mesmo instante, sem resto de partida para acelerar).
    await page.keyboard.press('Space');
    await page.evaluate(() => window.__arena.setSpeed(8));
    const fell = await waitFor(page, (x) => !x.fighters[0].alive || x.phase === 'over', 60000, 50);
    const botsLeft = fell.fighters.filter((f) => f.kind === 'bot' && f.alive).length;
    const keepsGoing = fell.phase !== 'over' || (fell.result && fell.result.kind !== 'humans-out');
    const sp = (await snap(page)).speed;
    await waitFor(page, (x) => x.phase === 'over', 90000, 50);
    await page.waitForSelector('#ov-result:not([hidden])');
    await sleep(700);
    const end1 = await snap(page);
    record(t.profile, 'depois que você cai a rodada vai até o fim (e acelera 3×)', fell.phase !== 'over' && botsLeft >= 2 && keepsGoing && end1.result.kind !== 'humans-out' && sp >= 8 * 3,
        `bots de pé quando você caiu: ${botsLeft} · ${JSON.stringify(end1.result)} · velocidade ${sp}`);
    const h1 = await page.textContent('#result-h');
    const btn1 = await page.textContent('#btn-rematch');
    const line1 = await page.isVisible('#result-series');
    record(t.profile, 'resultado mostra "Rodada 1", placar da série e "Próxima rodada"', /^Rodada 1/.test(h1) && btn1 === 'Próxima rodada' && line1 && end1.series.played === 1, `${h1} | ${btn1}`);
    await page.screenshot({ path: path.join(OUT, 'serie-rodada1.png') });

    let r = r1;
    let rounds = 1;
    // Empates não contam ponto: dá margem para a série terminar mesmo com várias rodadas empatadas.
    while (rounds < 14)
    {
        await page.click('#btn-rematch');
        r = await waitFor(page, (x) => x.phase === 'playing');
        if (rounds === 1)
        {
            const same = r.fighters.map((f) => f.characterId).join() === r1.fighters.map((f) => f.characterId).join();
            record(t.profile, 'mesmos adversários em todas as rodadas da série', same, r.fighters.map((f) => f.characterId).join());
        }
        await page.evaluate(() => window.__arena.setSpeed(12));
        await waitFor(page, (x) => x.phase === 'over', 120000, 50);
        rounds++;
        await page.waitForSelector('#ov-result:not([hidden])');
        await sleep(700);
        // O placar da série é registrado quando o resultado aparece.
        if ((await snap(page)).series.champion !== null) break;
    }
    const fin = await snap(page);
    const h2 = await page.textContent('#result-h');
    const btn2 = await page.textContent('#btn-rematch');
    record(t.profile, 'série decidida: título da série e botão "Nova série"', fin.series.champion !== null && /série/i.test(h2) && btn2 === 'Nova série' && Math.max(...fin.series.wins) === 2, `${h2} | ${JSON.stringify(fin.series)}`);
    await page.screenshot({ path: path.join(OUT, 'serie-final.png') });
    await page.click('#btn-rematch');
    await page.waitForSelector('#banner:not([hidden])');
    const nb = await page.textContent('#banner');
    const ns = await snap(page);
    record(t.profile, '"Nova série" zera o placar', /Rodada 1/.test(nb) && ns.series.played === 0 && ns.series.wins.every((w) => w === 0), nb);
    record(t.profile, 'sem erros no console', t.errors.length === 0, t.errors.join(' | '));
    await t.ctx.close();
}

/** Controle simulado: substitui navigator.getGamepads (o Chromium de teste não tem controle físico). */
const FAKE_PADS = () =>
{
    const pads = [null, null];
    const mk = (index) => ({ index, id: 'Controle de teste', connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => pads });
    window.__pad = {
        connect: (i) => { pads[i] = mk(i); window.dispatchEvent(new Event('gamepadconnected')); },
        disconnect: (i) => { pads[i] = null; window.dispatchEvent(new Event('gamepaddisconnected')); },
        set: (i, b, on) => { pads[i].buttons[b].pressed = on; pads[i].buttons[b].value = on ? 1 : 0; },
    };
};
const BTN = { a: 0, b: 1, start: 9, up: 12, down: 13, left: 14, right: 15 };

async function gamepad (browser)
{
    const t = await open(browser, 'controle (gamepad)', { viewport: { width: 1366, height: 768 } });
    const { page } = t;
    await page.addInitScript(FAKE_PADS);
    await page.reload({ waitUntil: 'load' });
    const press = async (i, b, ms = 90) => { await page.evaluate(([i, b]) => window.__pad.set(i, b, true), [i, b]); await sleep(ms); await page.evaluate(([i, b]) => window.__pad.set(i, b, false), [i, b]); await sleep(90); };
    const hold = async (i, b, on) => page.evaluate(([i, b, on]) => window.__pad.set(i, b, on), [i, b, on]);
    const screen = () => page.evaluate(() => ['title', 'setup', 'game'].find((n) => !document.getElementById(`scr-${n}`).hidden));

    await page.evaluate(() => window.__pad.connect(0));
    await sleep(200);
    const toast = await page.textContent('#toast');
    const keys = await page.textContent('#keys-hint');
    record(t.profile, 'conectar avisa "Controle 1 · Jogador 1" e troca as dicas', /Controle 1 conectado · Jogador 1/.test(toast) && /A confirma/.test(keys), `${toast} | ${keys}`);

    await press(0, BTN.a);
    record(t.profile, 'A confirma no menu (Jogar → montar partida)', (await screen()) === 'setup');
    const f0 = await page.evaluate(() => document.activeElement && document.activeElement.outerHTML.slice(0, 60));
    await press(0, BTN.down);
    const f1 = await page.evaluate(() => document.activeElement && document.activeElement.outerHTML.slice(0, 60));
    record(t.profile, 'direcional move o foco no menu', f0 !== f1, `${f0} → ${f1}`);
    await press(0, BTN.b);
    record(t.profile, 'B volta para a tela inicial', (await screen()) === 'title');

    await page.evaluate(() => document.getElementById('btn-play').focus());
    await press(0, BTN.a);
    await page.evaluate(() => document.getElementById('btn-start').focus());
    await press(0, BTN.a);
    const s0 = await waitFor(page, (x) => x.phase === 'playing');
    await hold(0, BTN.right, true); await hold(0, BTN.down, false);
    await sleep(450);
    await hold(0, BTN.right, false);
    let s1 = await snap(page);
    if (s1.fighters[0].x === s0.fighters[0].x && s1.fighters[0].tx === s0.fighters[0].tx)
    {
        await hold(0, BTN.down, true); await sleep(450); await hold(0, BTN.down, false);
        s1 = await snap(page);
    }
    record(t.profile, 'direcional do controle move o lutador', s1.fighters[0].x !== s0.fighters[0].x || s1.fighters[0].y !== s0.fighters[0].y || s1.fighters[0].tx !== s0.fighters[0].tx || s1.fighters[0].ty !== s0.fighters[0].ty);
    await press(0, BTN.a);
    record(t.profile, 'A solta a esfera', (await snap(page)).bombs >= 1);
    await press(0, BTN.start);
    record(t.profile, 'Start pausa', (await snap(page)).phase === 'paused');
    await press(0, BTN.start);
    record(t.profile, 'Start continua', (await snap(page)).phase === 'playing');
    await page.evaluate(() => window.__pad.disconnect(0));
    await sleep(200);
    record(t.profile, 'desconectar o controle pausa a partida', (await snap(page)).phase === 'paused', await page.textContent('#pause-why'));

    // Dupla com dois controles: o controle 2 move o Jogador 2.
    await page.evaluate(() => localStorage.setItem('arena-centelhas:config', JSON.stringify({ mode: 'local', p1: 'ivo', p2: 'nacre', arena: 'coliseu', bots: 'calmo', botCount: 0 })));
    await page.reload({ waitUntil: 'load' });
    await page.evaluate(() => { window.__pad.connect(0); window.__pad.connect(1); });
    await sleep(200);
    await page.click('#btn-play');
    await page.click('#btn-start');
    const d0 = await waitFor(page, (x) => x.phase === 'playing');
    for (const b of [BTN.left, BTN.up])
    {
        await hold(1, b, true); await sleep(400); await hold(1, b, false);
    }
    const d1 = await snap(page);
    const moved = (i) => d1.fighters[i].x !== d0.fighters[i].x || d1.fighters[i].y !== d0.fighters[i].y;
    record(t.profile, 'dupla: controle 2 move só o Jogador 2', moved(1) && !moved(0), JSON.stringify(d1.fighters.map((f) => [f.x, f.y])));
    record(t.profile, 'sem erros no console', t.errors.length === 0, t.errors.join(' | '));
    await t.ctx.close();

    // Celular: sem teclado, a dupla só aparece com dois controles.
    const m = await open(browser, 'celular + 2 controles', { ...devices['Pixel 7'] });
    await m.page.addInitScript(FAKE_PADS);
    await m.page.reload({ waitUntil: 'load' });
    await m.page.tap('#btn-play');
    const hiddenBefore = await m.page.$eval('#fs-mode', (el) => el.hidden);
    await m.page.evaluate(() => { window.__pad.connect(0); window.__pad.connect(1); });
    await sleep(200);
    const hiddenAfter = await m.page.$eval('#fs-mode', (el) => el.hidden);
    record(m.profile, 'dupla aparece no celular com dois controles', hiddenBefore && !hiddenAfter);
    await m.ctx.close();
}

/** Dupla: quem cai vira espírito na borda, anda e arremessa esferas (vingança). */
async function revenge (browser)
{
    const t = await open(browser, 'dupla: vingança', { viewport: { width: 1366, height: 768 } });
    const { page } = t;
    await page.evaluate(() => localStorage.setItem('arena-centelhas:config', JSON.stringify({ mode: 'local', p1: 'ivo', p2: 'nacre', arena: 'coliseu', bots: 'afiado', botCount: 2 })));
    let ghost = null;
    for (let attempt = 0; attempt < 3 && !ghost; attempt++)
    {
        await page.reload({ waitUntil: 'load' });
        await page.click('#btn-play');
        await page.click('#btn-start');
        await waitFor(page, (x) => x.phase === 'playing');
        await page.evaluate(() => window.__arena.setSpeed(4));
        const s = await waitFor(page, (x) => x.ghosts.length > 0 || x.phase === 'over', 40000, 50);
        await page.evaluate(() => window.__arena.setSpeed(1));
        if (s.phase !== 'over' && s.ghosts.length > 0) ghost = s.ghosts[0];
    }
    record(t.profile, 'humano eliminado vira espírito na borda', !!ghost && (ghost.cell.x === 0 || ghost.cell.y === 0 || ghost.cell.x === 14 || ghost.cell.y === 10 || ghost.cell.x === 10 || ghost.cell.y === 14), JSON.stringify(ghost));
    if (!ghost) { await t.ctx.close(); return; }
    const chip = await page.$eval('#hud-players', (el) => el.innerHTML.includes('ghost'));
    const banner = await page.textContent('#banner');
    record(t.profile, 'placar e faixa avisam a vingança', chip && /vingança/.test(banner || ''), banner);

    const keys = ghost.id === 0 ? { a: 'KeyD', b: 'KeyS', bomb: 'Space' } : { a: 'ArrowRight', b: 'ArrowDown', bomb: 'Enter' };
    const before = ghost.cell;
    await page.keyboard.down(keys.a); await sleep(500); await page.keyboard.up(keys.a);
    let g = (await snap(page)).ghosts.find((x) => x.id === ghost.id);
    if (g && g.cell.x === before.x && g.cell.y === before.y) { await page.keyboard.down(keys.b); await sleep(500); await page.keyboard.up(keys.b); }
    g = (await snap(page)).ghosts.find((x) => x.id === ghost.id);
    record(t.profile, 'espírito anda pela borda com as teclas do jogador', !!g && (g.cell.x !== before.x || g.cell.y !== before.y), `${JSON.stringify(before)} → ${JSON.stringify(g && g.cell)}`);

    await waitFor(page, (x) => { const h = x.ghosts.find((y) => y.id === ghost.id); return x.phase === 'over' || (h && h.cooldownMs <= 0); }, 10000, 50);
    await page.keyboard.press(keys.bomb);
    await sleep(120);
    const after = await snap(page);
    const h = after.ghosts.find((x) => x.id === ghost.id);
    record(t.profile, 'espírito arremessa uma esfera e recarrega', after.phase === 'over' || (!!h && h.cooldownMs > 4000), `recarga ${h && Math.round(h.cooldownMs)}`);
    await sleep(150);
    await page.screenshot({ path: path.join(OUT, 'dupla-vinganca.png') });
    record(t.profile, 'sem erros no console', t.errors.length === 0, t.errors.join(' | '));
    await t.ctx.close();
}

/** Modo atração, desafio do dia, câmera lenta final e compartilhar. */
async function engagement (browser)
{
    const t = await open(browser, 'retenção 1280×720', { viewport: { width: 1280, height: 720 }, permissions: ['clipboard-read', 'clipboard-write'] });
    const { page } = t;
    const frame = () => page.$eval('#attract', (c) => c.toDataURL());

    await sleep(600);
    const a0 = await frame();
    await sleep(900);
    const a1 = await frame();
    record(t.profile, 'modo atração: bots jogando atrás da tela inicial', a0 !== a1);
    await page.screenshot({ path: path.join(OUT, 'inicio-modo-atracao.png') });
    const info = await page.textContent('#daily-info');
    record(t.profile, 'botão do desafio mostra arena e nível', /bots (atentos|afiados)/.test(info), info);

    await page.click('#btn-daily');
    const s0 = await waitFor(page, (x) => x.phase === 'countdown' || x.phase === 'playing');
    await page.waitForSelector('#banner:not([hidden])', { timeout: 10000 });
    const banner = await page.textContent('#banner');
    record(t.profile, 'desafio do dia começa com 3 bots e faixa do dia', s0.fighters.length === 4 && /Desafio de/.test(banner) && !!s0.daily, banner);
    const b0 = await frame();
    await sleep(500);
    record(t.profile, 'modo atração para durante a partida', b0 === (await frame()));
    await page.screenshot({ path: path.join(OUT, 'desafio-inicio.png') });

    await sleep(1500);
    const zPlay = (await snap(page)).cameraZoom;
    await page.evaluate(() => window.__arena.setSpeed(12));
    const over = await waitFor(page, (x) => x.phase === 'over', 30000, 50);
    await page.evaluate(() => window.__arena.setSpeed(1));
    await sleep(500);
    const z = await snap(page);
    const timeout = over.result && over.result.kind === 'draw' && over.result.reason === 'timeout';
    record(t.profile, 'câmera lenta com zoom na última queda', timeout || z.cameraZoom > zPlay * 1.5, `zoom ${zPlay} → ${z.cameraZoom}`);
    await page.screenshot({ path: path.join(OUT, 'camera-lenta.png') });

    await page.waitForSelector('#ov-result:not([hidden])', { timeout: 5000 });
    await sleep(700);
    const line = await page.textContent('#result-streak');
    record(t.profile, 'resultado registra a tentativa do desafio', /Desafio de .*tentativa 1/.test(line), line);
    await page.click('#btn-share');
    await sleep(300);
    const msg = await page.textContent('#share-msg');
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
    record(t.profile, 'compartilhar copia o texto do desafio com link', /Desafio de/.test(clip) && /desafio=\d{4}-\d{2}-\d{2}/.test(clip) && /copiado|Compartilhado/.test(msg), clip.split('\n').join(' | '));
    await page.screenshot({ path: path.join(OUT, 'desafio-resultado.png') });

    await page.click('#btn-rematch');
    const r = await waitFor(page, (x) => x.phase === 'countdown' || x.phase === 'playing');
    record(t.profile, 'revanche repete o mesmo desafio', r.daily === s0.daily && r.timeLeftMs > 89000);
    await page.keyboard.press('Escape');
    await page.click('#btn-quit');
    await sleep(300);
    const status = await page.textContent('#daily-status');
    record(t.profile, 'tela inicial mostra a situação do desafio de hoje', /tentativa|Vencido/.test(status), status);
    record(t.profile, 'sem erros no console', t.errors.length === 0, t.errors.join(' | '));
    await t.ctx.close();

    const rm = await open(browser, 'movimento reduzido', { viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
    await sleep(1200);
    const still0 = await rm.page.$eval('#attract', (c) => c.toDataURL());
    await sleep(600);
    const still1 = await rm.page.$eval('#attract', (c) => c.toDataURL());
    record(rm.profile, 'modo atração fica parado com movimento reduzido', still0 === still1 && rm.errors.length === 0, rm.errors.join(' | '));
    await rm.ctx.close();
}

(async () =>
{
    const browser = await chromium.launch();
    try
    {
        await desktop(browser);
        await localTwo(browser);
        await engagement(browser);
        await revenge(browser);
        await gamepad(browser);
        await bestOfThree(browser);
        await ladder(browser);
        await steadyScreen(browser);
        await mobileSteady(browser);
        await mobile(browser, 'iPhone 13 (emulado)', devices['iPhone 13']);
        await mobile(browser, 'Pixel 7 (emulado)', devices['Pixel 7']);
        await mobile(browser, 'Android estreito 320 px (emulado)', devices['Galaxy S9+']);
        await mobile(browser, 'Tablet Android (emulado)', devices['Galaxy Tab S4']);
    }
    catch (e)
    {
        record('geral', 'execução', false, e.stack);
    }
    finally
    {
        await browser.close();
    }
    fs.writeFileSync(path.join(OUT, 'resultados.json'), JSON.stringify(results, null, 2));
    const failed = results.filter((r) => !r.ok);
    console.log(`\n${results.length - failed.length}/${results.length} verificações ok`);
    process.exit(failed.length ? 1 : 0);
})();
