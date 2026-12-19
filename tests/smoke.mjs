// Smoke test: starts a throwaway server, connects two players, checks login, movement,
// chat, saving and the static files. Run with: npm test
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 18000 + Math.floor(Math.random() * 1000);
const dir = mkdtempSync(path.join(tmpdir(), 'hv-test-'));
// GAME_FAST makes every roll succeed and stops trees falling and rocks emptying; GAME_XP=20 makes
// levels come quickly, so the test can reach the copper recipes.
const XP = 20;
const env = { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DB_PATH: path.join(dir, 'test.db'), GAME_FAST: '1', GAME_XP: String(XP), GAME_TEST_HOOKS: '1', GAME_PILE_LOCK: '2', GAME_TICK_MS: process.env.GAME_TICK_MS || '100' };   // PILE_LOCK: stage 7 death piles open after 2 s
// GAME_TICK_MS=100 runs the game clock twice as fast (about 5 min instead of 12); 50 breaks the real-time logout check.
const { buildMap } = await import('../shared/map.js');
const MAP = buildMap();
const MINE = buildMap('copperdeep');
// Trees and rocks are few and gathered now (the node overhaul), so pick the nearest of each kind
const nearest = (objs, pred, x, y) => objs.filter(pred).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
const copperRock = nearest(MINE.objs, (o) => o.type === 'copper', 45, 15);
const oak = nearest(MAP.objs, (o) => o.type === 'oak', 17, 15);
const plainTree = nearest(MAP.objs, (o) => o.kind === 'tree' && o.type === 'tree', 21, 18);
const count = (bag, id) => bag.reduce((n, s) => n + (s && s.id === id ? s.n : 0), 0);

function startServer() {
  const proc = spawn(process.execPath, ['server/server.js'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let errOut = '';
  proc.stderr.on('data', (d) => { errOut += d; });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start: ' + errOut)), 8000);
    proc.stdout.on('data', (d) => {
      if (String(d).includes('server running')) { clearTimeout(timer); resolve(proc); }
    });
    proc.on('exit', (code) => reject(new Error(`server exited (${code}): ${errOut}`)));
  });
}
function stopServer(proc) {
  return new Promise((resolve) => { proc.removeAllListeners('exit'); proc.on('exit', resolve); proc.kill('SIGTERM'); });
}

// A test client that remembers every message and can wait for one.
function client() {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}`);
  const inbox = [];
  const waiters = [];
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    inbox.push(m);
    if (m.t === 'bag' || m.t === 'welcome') c.bag = m.bag;   // the latest bag, kept even when the inbox is cleared
    for (const w of [...waiters]) if (w.pred(m)) { waiters.splice(waiters.indexOf(w), 1); w.resolve(m); }
  };
  const c = {
    ws, inbox,
    open: () => new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; }),
    send: (m) => ws.send(JSON.stringify(m)),
    wait: (pred, ms = 4000) => {
      const stackAt = new Error().stack || '';
      const hit = inbox.find(pred);
      if (hit) return Promise.resolve(hit);
      return new Promise((resolve, reject) => {
        const w = { pred, resolve };
        waiters.push(w);
        const at = (stackAt.split('\n')[2] || '').trim();
        setTimeout(() => reject(new Error('timed out waiting for message ' + at)), ms);
      });
    },
    close: () => new Promise((res) => { ws.onclose = res; ws.close(); }),
  };
  return c;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
async function check(name, fn) {
  if (process.env.ONLY && !name.includes(process.env.ONLY)) return;   // ONLY=text runs just the matching checks
  const t0 = Date.now();
  try { await fn(); results.push(['PASS', name + '  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)']); }
  catch (e) { results.push(['FAIL', name + ' -> ' + e.message + ' ' + ((e.stack || '').split('\n').find((l) => l.includes('smoke.mjs')) || '').trim()]); }
}

let server = await startServer();
try {
  const a = client(), b = client();
  await Promise.all([a.open(), b.open()]);
  let aId, bId;

  await check('static page and shared map are served', async () => {
    const r1 = await fetch(`http://127.0.0.1:${PORT}/`);
    assert.equal(r1.status, 200);
    assert.match(await r1.text(), /Hearthvale/);
    const r2 = await fetch(`http://127.0.0.1:${PORT}/shared/map.js`);
    assert.equal(r2.status, 200);
    const r3 = await fetch(`http://127.0.0.1:${PORT}/../server/db.js`);
    assert.equal(r3.status, 404);
    const r4 = await fetch(`http://127.0.0.1:${PORT}/%2e%2e/server/db.js`);
    assert.equal(r4.status, 404);
  });

  await check('ui icons: every side-panel tab and every spell has its own picture, and gear lists its stats', async () => {
    const { SPELLS } = await import('../shared/game.js');
    const icons = await (await fetch(`http://127.0.0.1:${PORT}/icons.js`)).text();
    const html = await (await fetch(`http://127.0.0.1:${PORT}/index.html`)).text();
    const tabs = [...html.matchAll(/data-tab="(\w+)"/g)].map((m) => m[1]);
    assert.ok(tabs.length >= 6, 'the tab buttons are found');
    for (const t of tabs) assert.ok(icons.includes(`'tab:${t}'`), `tab ${t} has a symbol`);
    for (const id of Object.keys(SPELLS)) assert.ok(icons.includes(`'spell:${id}'`), `spell ${id} has a card picture`);
    const client = await (await fetch(`http://127.0.0.1:${PORT}/client.js`)).text();
    assert.match(client, /function gearLines\(/, 'gear stats for the right-click menu');
    assert.match(client, /function spellTip\(/, 'cast info for the spell tooltip');
  });

  await check('facing: the hero turns the way it walks and keeps it when it stops', async () => {
    const { faceDir, viewOf } = await import('../shared/facing.js');
    assert.equal(faceDir(1, 0, 'down'), 'right');
    assert.equal(faceDir(-1, 0, 'down'), 'left');
    assert.equal(faceDir(0, -1, 'left'), 'up');
    assert.equal(faceDir(0, 0.4, 'up'), 'down');            // part-way through a step still counts
    assert.equal(faceDir(0, 0, 'left'), 'left');            // standing still keeps the last way
    assert.equal(faceDir(0, 0), 'down');
    assert.equal(faceDir(1, 1, 'down'), 'down');            // a diagonal keeps a way it is walking
    assert.equal(faceDir(1, -1, 'down'), 'right');
    assert.equal(faceDir(-2, 1, 'up'), 'left');
    assert.deepEqual(viewOf('left'), { view: 'side', mirror: true, f: -1 });
    assert.deepEqual(viewOf('right'), { view: 'side', mirror: false, f: 1 });
    assert.equal(viewOf('up').view, 'up');
    assert.equal(viewOf('down').view, 'down');
    assert.equal(viewOf(undefined).view, 'down');
    // The client serves it, and uses it for every player's sprite
    const r = await fetch(`http://127.0.0.1:${PORT}/shared/facing.js`);
    assert.equal(r.status, 200);
    const cl = await (await fetch(`http://127.0.0.1:${PORT}/client.js`)).text();
    assert.match(cl, /p\.dir = faceDir\(x - rx, y - ry, p\.dir\)/);
    assert.match(cl, /heroSprite\([^)]*player\.dir/);
  });

  await check('facing: hero sprites differ by direction and every worn item shows in every view and step', async () => {
    // Load public/hero.js in node with a tiny fake canvas that records its pixels
    const { readFileSync, writeFileSync } = await import('node:fs');
    const { pathToFileURL } = await import('node:url');
    const src = readFileSync(path.join(ROOT, 'public', 'hero.js'), 'utf8').replace("'/shared/game.js'", JSON.stringify(pathToFileURL(path.join(ROOT, 'shared', 'game.js')).href))
      .replace("'/shared/looks.js'", JSON.stringify(pathToFileURL(path.join(ROOT, 'shared', 'looks.js')).href));
    const file = path.join(dir, 'hero-node.mjs');
    writeFileSync(file, src);
    const prevDoc = globalThis.document;
    globalThis.document = { createElement: () => { const px = new Map(); let fs = ''; return { px, getContext: () => ({ set fillStyle(v) { fs = v; }, get fillStyle() { return fs; }, fillRect: (x, y) => px.set(x + ',' + y, fs) }) }; } };
    try {
      const H = await import(pathToFileURL(file).href);
      const sig = (c) => [...c.px].sort().join(';');
      const cols = (c, y0 = 0, y1 = 999) => new Set([...c.px].filter(([k]) => { const y = +k.split(',')[1]; return y >= y0 && y < y1; }).map(([, v]) => v));
      const views = ['down', 'up', 'left', 'right'];
      const bare = Object.fromEntries(views.map((d) => [d, H.heroSprite(0, 0, {}, null, 'k1', d)]));
      assert.notEqual(sig(bare.down), sig(bare.up), 'front and back views differ');
      assert.notEqual(sig(bare.down), sig(bare.right), 'front and side views differ');
      assert.notEqual(sig(bare.up), sig(bare.right), 'back and side views differ');
      assert.equal(bare.left, bare.right, 'left is the side view mirrored by the client');
      assert.equal(bare.up.view, 'up'); assert.equal(bare.right.view, 'side'); assert.equal(bare.down.view, 'down');
      // the front view keeps its weapon hand on the screen left, the back and side views on the right
      assert.ok(bare.down.hand.x < 0 && bare.up.hand.x > 0 && bare.right.hand.x > 0, 'weapon hand per view');
      // Worn gear in every direction and every walking frame
      const ramp3 = (c) => H.ramp(c[0], c[1], c[2]);
      const COPPER = new Set(ramp3(['#6a3216', '#b0602a', '#f0a058'])), CLOAK = new Set(ramp3(['#20142e', '#433058', '#6a5488']));
      const HOOD = new Set(ramp3(['#4a2c16', '#7a5030', '#b0804e']));
      const has = (set, want) => [...set].some((c) => want.has(c));
      for (const d of views) for (const fr of [0, 1, 2]) {
        const g = H.heroSprite(9, fr, { head: 'copper_helmet', body: 'copper_platebody', legs: 'copper_platelegs', cape: 'duskfeather_cloak' }, null, 'k1', d);
        const hgt = 56;
        assert.ok(has(cols(g, 0, 14), COPPER), `helmet shows facing ${d}, frame ${fr}`);
        assert.ok(has(cols(g, 16, 34), COPPER), `body armour shows facing ${d}, frame ${fr}`);
        assert.ok(has(cols(g, 34, hgt - 4), COPPER), `leg armour shows facing ${d}, frame ${fr}`);
        assert.ok(has(cols(g), CLOAK), `cloak shows facing ${d}, frame ${fr}`);
        assert.ok(g.hand && Number.isFinite(g.hand.x) && Number.isFinite(g.hand.y), `a hand to hold a weapon facing ${d}, frame ${fr}`);
        const h = H.heroSprite(9, fr, { head: 'hunter_hood' }, null, 'k1', d);
        assert.ok(has(cols(h, 0, 16), HOOD), `hood shows facing ${d}, frame ${fr}`);
        // a Hearth Board dye recolours the tunic in every view
        const dyed = H.heroSprite(9, fr, {}, 'dye_frost', 'k1', d), plain = H.heroSprite(9, fr, {}, null, 'k1', d);
        assert.notEqual(sig(dyed), sig(plain), `dye shows facing ${d}, frame ${fr}`);
        // and helmets that players can make; unique drops keep their own colours
        for (const id of ['copper_helmet', 'hunter_hood', 'ember_helmet', 'embercloth_hood']) {
          const top = (dye) => [...H.heroSprite(9, fr, { head: id }, dye, 'k1', d).px].filter(([k]) => +k.split(',')[1] < 14).sort().join(';');
          assert.notEqual(top('dye_frost'), top(null), `${id} takes a dye facing ${d}, frame ${fr}`);
        }
        for (const id of ['rimecrest_helm', 'wyrmscale_helm', 'overlord_crown']) {
          const top = (dye) => [...H.heroSprite(9, fr, { head: id }, dye, 'k1', d).px].filter(([k]) => +k.split(',')[1] < 10).sort().join(';');
          assert.equal(top('dye_crimson'), top(null), `${id} can't be dyed, facing ${d}, frame ${fr}`);
        }
        if (fr) assert.notEqual(sig(H.heroSprite(9, fr, {}, null, 'k1', d)), sig(H.heroSprite(9, 0, {}, null, 'k1', d)), `walk frame ${fr} moves facing ${d}`);
      }
      // Looks: every hair style draws in every view, each differs from the others, women are built differently,
      // and skin and hair colours show
      const L = await import('../shared/looks.js');
      const seen = new Map();
      L.HAIRSTYLES.forEach((st, i) => {
        const sex = st.sex === 'f' ? 1 : 0, k = views.map((d) => sig(H.heroSprite(L.encodeLook({ sex, style: i, hair: 5, skin: 2, tunic: 0 }), 0, {}, null, 'k1', d))).join('|');
        assert.ok(!seen.has(k), `${st.name} looks different from ${seen.get(k)}`);
        seen.set(k, st.name);
        for (const d of views) for (const fr of [1, 2]) H.heroSprite(L.encodeLook({ sex, style: i, hair: 5 }), fr, { head: 'copper_helmet', body: 'hunter_jerkin' }, null, 'k1', d);
      });
      for (const d of views) {
        const man = H.heroSprite(L.encodeLook({ sex: 0, style: 0 }), 0, {}, null, 'k1', d), woman = H.heroSprite(L.encodeLook({ sex: 1, style: 16 }), 0, {}, null, 'k1', d);
        const width = (c, y) => [...c.px.keys()].filter((k) => +k.split(',')[1] === y).length;
        assert.notEqual(sig(man), sig(woman), `man and woman differ facing ${d}`);
        if (d === 'down') assert.ok(width(man, 23) > width(woman, 23), 'her shoulders are narrower');
        // in profile only one arm shows: the body at the chest is much narrower than from the front
        if (d === 'right') for (const fr of [0, 1, 2]) { const side = H.heroSprite(L.encodeLook({ sex: 0, style: 3 }), fr, {}, null, 'k1', 'right'), front = H.heroSprite(L.encodeLook({ sex: 0, style: 3 }), fr, {}, null, 'k1', 'down'); assert.ok(width(side, 30) < width(front, 30) - 4, `a true profile, one arm in view (frame ${fr})`); }
        const green = H.heroSprite(L.encodeLook({ sex: 0, style: 0, skin: 8 }), 0, {}, null, 'k1', d);
        assert.ok(has(cols(green), new Set(ramp3(L.SKINS[8].c))), `green skin shows facing ${d}`);
        const pink = H.heroSprite(L.encodeLook({ sex: 1, style: 22, hair: 18 }), 0, {}, null, 'k1', d);
        assert.ok(has(cols(pink), new Set(ramp3(L.HAIR_COLOURS[18].c))), `pink hair shows facing ${d}`);
      }
    } finally { globalThis.document = prevDoc; }
  });

  await check('node overhaul: a fifth of the trees, ore and fish gathered in one spot per area, all reachable', async () => {
    const { ZONES, pathToObject, findPath } = await import('../shared/map.js');
    const kinds = (m, kind) => [...new Set(m.objs.filter((o) => o.kind === kind).map((o) => o.type || 'fish'))].sort().join(',');
    const spread = (objs) => Math.max(Math.max(...objs.map((o) => o.x)) - Math.min(...objs.map((o) => o.x)), Math.max(...objs.map((o) => o.y)) - Math.min(...objs.map((o) => o.y)));
    // Every area keeps the kinds of tree, ore and fishing it had before the overhaul
    const TREES_BEFORE = 890;   // 611 before the overhaul, plus the Gelmire's 18 and the Howlwood's 261
    const want = {
      hearthvale: { tree: 'oak,tree,willow', spot: 'fish' }, oakwild: { tree: 'oak,tree' }, saltmere: { tree: 'tree', spot: 'fish' },
      emberwall: { tree: 'tree' }, frostspire: { tree: 'pine', rock: 'frost' }, ashen: { tree: 'ashwood', rock: 'ember' },
      gelmire: { tree: 'oak,tree' }, howlwood: { tree: 'pine,tree' },
      copperdeep: { rock: 'copper,essence' }, deeps2: { rock: 'deepcrystal' }, deeps3: { rock: 'deepcrystal' },
    };
    let trees = 0;
    for (const zone of Object.keys(ZONES)) {
      const m = buildMap(zone);
      trees += m.objs.filter((o) => o.kind === 'tree').length;
      for (const kind of ['tree', 'rock', 'spot']) assert.equal(kinds(m, kind), want[zone]?.[kind] || '', `${zone} ${kind} kinds`);
      // Ore and fish sit in one cluster each, and there are fewer of them than before
      const rocks = m.objs.filter((o) => o.kind === 'rock'), spots = m.objs.filter((o) => o.kind === 'spot');
      if (rocks.length) assert.ok(spread(rocks) <= 10, `${zone} rocks gathered (spread ${spread(rocks)})`);
      if (spots.length) assert.ok(spread(spots) <= 4, `${zone} fishing spots gathered (spread ${spread(spots)})`);
      assert.ok(rocks.length <= ({ copperdeep: 12, frostspire: 5, ashen: 5, deeps2: 6, deeps3: 2 }[zone] ?? 0), `${zone} has fewer rocks`);
      assert.ok(spots.length <= ({ hearthvale: 3, saltmere: 2 }[zone] ?? 0), `${zone} has fewer fishing spots`);
      // Every node and exit can still be walked to from where you arrive
      for (const o of m.objs.filter((o) => ['tree', 'rock', 'spot', 'glowcap'].includes(o.kind))) {
        const beside = Math.abs(o.x - m.spawn.x) <= 1 && Math.abs(o.y - m.spawn.y) <= 1;
        assert.ok(beside || pathToObject(m, m.spawn.x, m.spawn.y, o).length, `${zone}: ${o.kind} at ${o.x},${o.y} can be reached`);
      }
      const reach = (e) => { const p = findPath(m, m.spawn.x, m.spawn.y, e.x, e.y); return (e.x === m.spawn.x && e.y === m.spawn.y) || (p.length && p.at(-1)[0] === e.x && p.at(-1)[1] === e.y); };
      for (const to of new Set(m.exits.map((e) => e.to))) assert.ok(m.exits.some((e) => e.to === to && reach(e)), `${zone}: the way to ${to} can be reached`);
    }
    assert.ok(trees >= TREES_BEFORE * 0.15 && trees <= TREES_BEFORE * 0.25, `about a fifth of the trees are left (${trees} of ${TREES_BEFORE})`);
  });

  await check('bad names and short passwords are refused', async () => {
    a.send({ t: 'auth', mode: 'register', name: '<b>', pass: 'longenough' });
    await a.wait((m) => m.t === 'authErr');
    a.inbox.length = 0;
    a.send({ t: 'auth', mode: 'register', name: 'Alice', pass: '123' });
    await a.wait((m) => m.t === 'authErr');
    a.inbox.length = 0;
  });

  await check('two players can register and see each other', async () => {
    a.send({ t: 'auth', mode: 'register', name: 'Alice', pass: 'test-pass-a' });
    const wa = await a.wait((m) => m.t === 'welcome');
    aId = wa.you;
    b.send({ t: 'auth', mode: 'register', name: 'Bob', pass: 'test-pass-b' });
    const wb = await b.wait((m) => m.t === 'welcome');
    bId = wb.you;
    assert.equal(wb.players.length, 2);
    const join = await a.wait((m) => m.t === 'join');
    assert.equal(join.p.name, 'Bob');
  });

  await check('a taken name cannot be registered again', async () => {
    const c = client();
    await c.open();
    c.send({ t: 'auth', mode: 'register', name: 'alice', pass: 'whatever1' });
    const e = await c.wait((m) => m.t === 'authErr');
    assert.match(e.msg, /taken/);
    c.inbox.length = 0;
    c.send({ t: 'auth', mode: 'login', name: 'Alice', pass: 'wrong-pass' });
    await c.wait((m) => m.t === 'authErr');
    await c.close();
  });

  await check('walking: server paths around obstacles and both players see it', async () => {
    a.send({ t: 'move', x: 21, y: 13 });
    await sleep(1800);
    const seen = b.inbox.filter((m) => m.t === 'pos').flatMap((m) => m.m).filter(([id]) => id === aId);
    assert.ok(seen.length >= 3, 'Bob saw Alice move');
    const last = seen.at(-1);
    assert.deepEqual([last[1], last[2]], [21, 13]);
  });

  await check('moves into water or off the map go nowhere harmful', async () => {
    a.send({ t: 'move', x: 24, y: 34 });     // deep in the lake
    a.send({ t: 'move', x: 9999, y: -5 });   // off the map
    a.send({ t: 'move', x: 'x', y: null });  // junk
    await sleep(600);
  });

  await check('looks: a new hero picks a look once, others see it, it is saved, and the looking glass lets you change it', async () => {
    const L = await import('../shared/looks.js');
    // the look number: old looks still read the old way, and only real choices pass
    assert.equal(L.decodeLook(9).custom, false);
    const twin = L.HAIRSTYLES.findIndex((h) => h.name === 'Twin tails'), spikes = L.HAIRSTYLES.findIndex((h) => h.name === 'Hero spikes');
    const her = L.encodeLook({ sex: 1, skin: 9, style: twin, hair: 18, tunic: 3 });
    assert.deepEqual(L.decodeLook(her), { custom: true, sex: 1, skin: 9, style: twin, hair: 18, tunic: 3 });
    assert.ok(L.validLook(her));
    assert.ok(!L.validLook(L.encodeLook({ sex: 1, style: spikes })), 'women get their own styles');
    assert.ok(!L.validLook(L.encodeLook({ sex: 0, style: 0, hair: 63 })), 'no colours past the list');
    assert.ok(!L.validLook(5) && !L.validLook('x'));
    assert.ok(L.SKINS.filter((k) => k.wild).length >= 6 && L.HAIR_COLOURS.length >= 30);
    for (let i = 0; i < 50; i++) assert.ok(L.validLook(L.randomLook()));

    const x = client(), y = client();
    await Promise.all([x.open(), y.open()]);
    x.send({ t: 'auth', mode: 'register', name: 'Lookx', pass: 'test-pass-lx' });
    const wx = await x.wait((m) => m.t === 'welcome');
    assert.equal(wx.fresh, true, 'a new hero opens the maker');
    y.send({ t: 'auth', mode: 'register', name: 'Looky', pass: 'test-pass-ly' });
    const wy = await y.wait((m) => m.t === 'welcome');
    x.send({ t: 'setLook', look: 12345 });   // not a real look: ignored
    x.send({ t: 'setLook', look: her });
    const seen = await y.wait((m) => m.t === 'look' && m.id === wx.you);
    assert.equal(seen.look, her);
    await x.wait((m) => m.t === 'look' && m.look === her);
    // only once: a second change needs the looking glass
    const him = L.encodeLook({ sex: 0, skin: 8, style: spikes, hair: 30, tunic: 1 });
    y.send({ t: 'setLook', look: him }); y.send({ t: 'setLook', look: him });
    await y.wait((m) => m.t === 'look' && m.id === wy.you);
    y.inbox.length = 0; x.inbox.length = 0;
    x.send({ t: 'setLook', look: him });
    await sleep(600);
    assert.ok(!y.inbox.some((m) => m.t === 'look'), 'no second change without the looking glass');
    x.send({ t: 'act', x: 29, y: 13 });
    await x.wait((m) => m.t === 'lookOpen', 8000);
    x.send({ t: 'lookClose' });
    x.send({ t: 'setLook', look: him });
    await sleep(400);
    assert.ok(!y.inbox.some((m) => m.t === 'look'), 'closing the glass ends it');
    x.send({ t: 'act', x: 29, y: 13 });
    await x.wait((m) => m.t === 'lookOpen' && x.inbox.filter((n) => n.t === 'lookOpen').length === 2, 8000);
    x.send({ t: 'setLook', look: him });
    assert.equal((await y.wait((m) => m.t === 'look' && m.id === wx.you)).look, him);
    // saved: logging back in keeps it, and logging in is not a fresh hero
    await x.close();
    const x2 = client(); await x2.open();
    x2.send({ t: 'auth', mode: 'login', name: 'Lookx', pass: 'test-pass-lx' });
    const w2 = await x2.wait((m) => m.t === 'welcome');
    assert.ok(!w2.fresh);
    assert.equal(w2.players.find((q) => q.id === w2.you).look, him);
    await x2.close(); await y.close();
  });

  await check('clicking a banker walks you over and the banker answers', async () => {
    a.send({ t: 'act', x: 21, y: 10 });
    const m = await a.wait((m) => m.t === 'say', 8000);
    assert.equal(m.name, 'Banker');
    assert.deepEqual([m.x, m.y], [21, 9]);
  });

  await check('the furnace asks for ore and the anvil opens its menu', async () => {
    a.inbox.length = 0;
    a.send({ t: 'act', x: 12, y: 13 });
    await a.wait((m) => m.t === 'game' && /no ore/.test(m.text), 8000);
    a.inbox.length = 0;
    a.send({ t: 'act', x: 15, y: 14 });
    const an = await a.wait((m) => m.t === 'makeOpen', 8000);
    assert.equal(an.station, 'anvil');
    a.send({ t: 'make', id: 'copper_sword' });   // no bars and too low: refused
    await a.wait((m) => m.t === 'game' && /need Smithing level/.test(m.text));
  });

  const bagWhere = (c, pred) => c.wait((m) => m.t === 'bag' && pred(m.bag), 20000);

  await check('Elder Maren starts the quest and hands over an axe, a rod and a pickaxe', async () => {
    a.inbox.length = 0;
    a.send({ t: 'act', x: 20, y: 14 });
    const bag = await bagWhere(a, (bag) => count(bag, 'crude_axe') === 1 && count(bag, 'crude_rod') === 1 && count(bag, 'crude_pickaxe') === 1);
    assert.ok(bag);
    const q = await a.wait((m) => m.t === 'quests' && m.quests.fresh?.stage === 1);
    assert.equal(q.quests.fresh.logs, 0);
  });

  await check('chopping a tree gives logs and Woodcutting XP', async () => {
    assert.ok(plainTree, 'found a plain tree near town');
    a.inbox.length = 0;
    a.send({ t: 'act', x: plainTree.x, y: plainTree.y });
    await bagWhere(a, (bag) => count(bag, 'logs') >= 3);
    const xp = await a.wait((m) => m.t === 'xp' && m.s === 'woodcutting');
    assert.equal(xp.gain, 6 * XP);
    a.send({ t: 'move', x: 22, y: 19 });
    await sleep(400);
  });

  await check('fishing at the dock catches fish', async () => {
    a.inbox.length = 0;
    a.send({ t: 'act', x: 22, y: 30 });
    await bagWhere(a, (bag) => count(bag, 'raw_minnow') >= 3);
    a.send({ t: 'move', x: 23, y: 27 });
    await sleep(400);
  });

  await check('cooking at the range turns raw fish into food', async () => {
    a.inbox.length = 0;
    a.send({ t: 'act', x: 37, y: 14 });
    const m = await bagWhere(a, (bag) => count(bag, 'raw_minnow') === 0 && count(bag, 'minnow') >= 3);
    assert.equal(count(m.bag, 'burnt_fish'), 0);
    await a.wait((m) => m.t === 'game' && /finished cooking/.test(m.text), 6000);
  });

  await check('a bag slot holds at most 5, and items stack into the next slot', async () => {
    const last = a.inbox.filter((m) => m.t === 'bag').at(-1).bag;
    for (const s of last) if (s) assert.ok(s.n <= (s.id === 'coins' ? 1e9 : 5));
  });

  await check('the bank stores and returns items', async () => {
    const bagNow = a.inbox.filter((m) => m.t === 'bag').at(-1).bag;
    a.inbox.length = 0;
    a.send({ t: 'act', x: 21, y: 10 });
    const open = await a.wait((m) => m.t === 'bank', 15000);
    assert.deepEqual(open.bank, {});
    const slot = bagNow.findIndex((s) => s && s.id === 'logs');
    const logs = count(bagNow, 'logs');
    a.inbox.length = 0;
    a.send({ t: 'dep', slot });
    const b1 = await a.wait((m) => m.t === 'bank' && m.bank.logs === logs);
    assert.ok(b1);
    await bagWhere(a, (bag) => count(bag, 'logs') === 0);
    await a.wait((m) => m.t === 'quests' && m.quests.fresh.banked === true);
    a.inbox.length = 0;
    a.send({ t: 'wd', id: 'logs', all: false });
    await bagWhere(a, (bag) => count(bag, 'logs') === Math.min(5, logs));
    a.send({ t: 'wd', id: 'nonsense' });
    a.send({ t: 'dep', slot: 99 });
  });

  await check('the quest completes with coins and XP', async () => {
    a.inbox.length = 0;
    a.send({ t: 'act', x: 20, y: 14 });
    await a.wait((m) => m.t === 'quests' && m.quests.fresh.stage === 2, 15000);
    await bagWhere(a, (bag) => count(bag, 'coins') === 25);
    await b.wait((m) => m.t === 'sys' && /completed the quest/.test(m.text));
  });

  await check('the forest trail leads to Copperdeep, and the town stops seeing you', async () => {
    a.inbox.length = 0; b.inbox.length = 0;
    a.send({ t: 'move', x: 0, y: 29 });
    const z = await a.wait((m) => m.t === 'zone', 15000);
    assert.equal(z.zone, 'copperdeep');
    await b.wait((m) => m.t === 'leave' && m.id === aId);
    const r = await b.wait((m) => m.t === 'roster' && m.list.some((p) => p.id === aId && p.zone === 'copperdeep'));
    assert.ok(r);
  });

  await check('mining a copper rock gives ore and Mining XP', async () => {
    assert.ok(copperRock, 'found the copper rock');
    a.inbox.length = 0;
    a.send({ t: 'act', x: copperRock.x, y: copperRock.y });
    await bagWhere(a, (bag) => count(bag, 'copper_ore') >= 5);
    const xp = await a.wait((m) => m.t === 'xp' && m.s === 'mining');
    assert.equal(xp.gain, 6 * XP);
  });

  await check('walking back out returns you to Hearthvale', async () => {
    a.inbox.length = 0;
    a.send({ t: 'move', x: 47, y: 15 });
    const z = await a.wait((m) => m.t === 'zone', 15000);
    assert.equal(z.zone, 'hearthvale');
    assert.ok(z.players.some((p) => p.id === bId), 'sees Bob again');
  });

  await check('the furnace smelts all the ore into copper bars', async () => {
    a.inbox.length = 0;
    a.send({ t: 'act', x: 12, y: 13 });
    await bagWhere(a, (bag) => count(bag, 'copper_ore') === 0 && count(bag, 'copper_bar') >= 5);
    await a.wait((m) => m.t === 'game' && /smelted all/.test(m.text), 6000);
  });

  await check('an oak log becomes an oak handle at the crafting bench', async () => {
    assert.ok(oak, 'found the oak');
    a.inbox.length = 0;
    a.send({ t: 'act', x: oak.x, y: oak.y });
    await bagWhere(a, (bag) => count(bag, 'oak_logs') >= 1);
    a.inbox.length = 0;
    a.send({ t: 'act', x: 17, y: 15 });
    const o = await a.wait((m) => m.t === 'makeOpen', 15000);
    assert.equal(o.station, 'bench');
    a.send({ t: 'make', id: 'oak_handle', n: 1 });
    await bagWhere(a, (bag) => count(bag, 'oak_handle') === 1);
    await a.wait((m) => m.t === 'xp' && m.s === 'crafting');
  });

  await check('the anvil makes an axe head, then joins it to the handle', async () => {
    a.inbox.length = 0;
    a.send({ t: 'act', x: 15, y: 14 });
    await a.wait((m) => m.t === 'makeOpen', 15000);
    a.send({ t: 'make', id: 'copper_axe_head', n: 1 });
    await bagWhere(a, (bag) => count(bag, 'copper_axe_head') === 1);
    a.send({ t: 'make', id: 'copper_axe', n: 1 });
    await bagWhere(a, (bag) => count(bag, 'copper_axe') === 1 && count(bag, 'oak_handle') === 0);
    a.send({ t: 'make', id: 'copper_helmet', n: 1 });
    await bagWhere(a, (bag) => count(bag, 'copper_helmet') === 1);
  });

  await check('the copper axe is used over the crude one', async () => {
    a.inbox.length = 0;
    a.send({ t: 'act', x: plainTree.x, y: plainTree.y });
    const d = await a.wait((m) => m.t === 'doing' && m.id === aId && m.a === 'chop', 15000);
    assert.equal(d.tier, 1);
    a.send({ t: 'move', x: 22, y: 19 });
  });

  await check('wearing a helmet shows on you, and others see it', async () => {
    const bagNow = a.bag;
    b.inbox.length = 0;
    a.send({ t: 'wear', slot: bagNow.findIndex((s) => s && s.id === 'copper_helmet') });
    const g = await b.wait((m) => m.t === 'gear' && m.id === aId);
    assert.equal(g.gear.head, 'copper_helmet');
    await bagWhere(a, (bag) => count(bag, 'copper_helmet') === 0);
    a.send({ t: 'wear', slot: 0 });      // coins or a tool: not wearable, nothing happens
    a.send({ t: 'unwear', s: 'nonsense' });
  });

  await check('fighting a slime: it fights back, dies, and drops slime gel', async () => {
    a.inbox.length = 0;
    a.send({ t: 'attack', id: 1 });   // the first slime in Greenmead
    await a.wait((m) => m.t === 'hit' && m.who === 'p' && m.id === aId, 20000);
    await a.wait((m) => m.t === 'mobDie' && m.id === 1, 30000);
    await bagWhere(a, (bag) => count(bag, 'slime_gel') >= 1);
    const xp = await a.wait((m) => m.t === 'xp' && m.s === 'offense');
    assert.ok(xp.gain > 0);
    await b.wait((m) => m.t === 'hit' && m.who === 'm' && m.id === 1 && m.by === aId);   // Bob saw it
    // While you keep fighting it, the slime's health only ever goes down: no silent heals mid-fight
    const hps = a.inbox.filter((m) => m.t === 'hit' && m.who === 'm' && m.id === 1).map((m) => m.hp);
    assert.ok(hps.every((hp, i) => i === 0 || hp <= hps[i - 1]), 'slime health went back up: ' + hps.join(','));
    assert.ok(!a.inbox.some((m) => m.t === 'mobHp' && m.id === 1), 'slime was reset mid-fight');
    // Health: half of Offense's XP for every point you dealt, and the same for every point you took
    const dealt = a.inbox.filter((m) => m.t === 'hit' && m.who === 'm' && m.by === aId).reduce((n, m) => n + m.dmg, 0);
    const taken = a.inbox.filter((m) => m.t === 'hit' && m.who === 'p' && m.id === aId).reduce((n, m) => n + m.dmg, 0);
    const got = (s) => a.inbox.filter((m) => m.t === 'xp' && m.s === s).reduce((n, m) => n + m.gain, 0);
    assert.equal(got('offense'), dealt * 4 * XP);
    assert.equal(got('health'), (dealt + taken) * 2 * XP);
  });

  await check('decorations flesh out every area without cutting anything off, and Mirren Lake is now Mirren Pond', async () => {
    const { ZONES, pathToObject, findPath, walkable, W: MW } = await import('../shared/map.js');
    for (const zone of Object.keys(ZONES)) {
      const m = buildMap(zone);
      const decos = m.objs.filter((o) => o.kind === 'deco');
      assert.ok(decos.length >= 10, `${zone} has decorations (${decos.length})`);
      // Same map with the solid decorations taken away: everything reachable there is still reachable
      const bare = { ...m, solid: Uint8Array.from(m.solid) };
      for (const o of m.objs) if ((o.kind === 'deco' && o.solid) || (o.kind === 'lantern' && zone !== 'copperdeep' && !zone.startsWith('deeps'))) bare.solid[o.y * MW + o.x] = 0;
      const cut = (mm) => [
        ...m.objs.filter((o) => o.act && !pathToObject(mm, m.spawn.x, m.spawn.y, o).length && !(Math.abs(o.x - m.spawn.x) <= 1 && Math.abs(o.y - m.spawn.y) <= 1)).map((o) => o.name),
        ...m.exits.filter((e) => (e.x !== m.spawn.x || e.y !== m.spawn.y) && !findPath(mm, m.spawn.x, m.spawn.y, e.x, e.y).length).map((e) => `exit ${e.x},${e.y}`),
        ...m.mobs.filter((mb) => !walkable(mm, mb.x, mb.y) || !findPath(mm, m.spawn.x, m.spawn.y, mb.x, mb.y).length).map((mb) => mb.type),
      ].join(', ');
      assert.equal(cut(m), cut(bare), `${zone}: decorations cut something off`);
      for (const d of decos) assert.ok(!m.exits.some((e) => e.x === d.x && e.y === d.y), `${zone}: decoration on an exit`);
      assert.ok(walkable(m, m.spawn.x, m.spawn.y), `${zone}: spawn is open`);
    }
    // Every decoration has art
    const art = (await import('node:fs')).readFileSync(path.join(ROOT, 'public/art-deco.js'), 'utf8');
    for (const t of new Set(Object.keys(ZONES).flatMap((z) => buildMap(z).objs.filter((o) => o.kind === 'deco').map((o) => o.type)))) assert.match(art, new RegExp(`\\n  ${t}\\(P, v\\)`), `art for ${t}`);
    assert.ok(MAP.objs.some((o) => o.kind === 'sign' && o.label === 'Mirren Pond'));
    assert.ok(!MAP.objs.some((o) => o.kind === 'sign' && /Lake/.test(o.label)));
    // The town square has lamp posts, and the chat bar has its open/close button
    assert.ok(MAP.objs.filter((o) => o.kind === 'lantern').length >= 4, 'lamp posts in Hearthvale');
    const js = await (await fetch(`http://127.0.0.1:${PORT}/client.js`)).text();
    assert.match(js, /b\.id = 'chatbtn'/);
    assert.match(js, /function drawAmbience/);
  });

  await check('combat level and the Health skill: the rules', async () => {
    const { combatLevel, maxHpFor, ignoresYou, MONSTERS, SKILL_NAME, HEALTH_XP_PER_DAMAGE, XP_PER_DAMAGE, XP_TABLE, AGGRO_GAP } = await import('../shared/game.js');
    assert.equal(SKILL_NAME.health, 'Health');
    assert.equal(HEALTH_XP_PER_DAMAGE, XP_PER_DAMAGE.offense / 2);
    assert.equal(combatLevel({}), 1);
    const all = (L) => Object.fromEntries(['offense', 'defense', 'ranged', 'magic', 'summoning', 'health'].map((k) => [k, XP_TABLE[L]]));
    assert.equal(combatLevel(all(30)), 30);
    assert.equal(combatLevel({ ...all(1), offense: XP_TABLE[30] }), 12);
    assert.equal(combatLevel({ ...all(1), magic: XP_TABLE[30] }), 12, 'any attack style counts');
    assert.ok(combatLevel({ ...all(1), woodcutting: XP_TABLE[30] }) === 1, 'gathering skills do not count');
    assert.equal(maxHpFor(1, 1), 10);
    assert.equal(maxHpFor(30, 30), 97);
    assert.ok(!ignoresYou(MONSTERS.spider, MONSTERS.spider.level + AGGRO_GAP));
    assert.ok(ignoresYou(MONSTERS.spider, MONSTERS.spider.level + AGGRO_GAP + 1));
    assert.ok(!ignoresYou(MONSTERS.cinder_wyrm, 30), 'bosses never let you be');
  });

  await check('aggressive monsters leave you alone once your combat level is well above theirs', async () => {
    const h = client();
    await h.open();
    h.send({ t: 'auth', mode: 'register', name: 'Hale', pass: 'test-pass-h' });
    const w = await h.wait((m) => m.t === 'welcome');
    assert.equal(w.players.find((p) => p.id === w.you).cb, 1, 'others see your combat level');
    h.send({ t: 'move', x: 0, y: 29 });
    await h.wait((m) => m.t === 'zone' && m.zone === 'copperdeep', 20000);
    h.send({ t: 'testHp', hp: 1000 });
    h.send({ t: 'testGive', xp: { offense: 20000, defense: 20000, health: 20000, summoning: 20000 } });   // combat 30
    h.inbox.length = 0;
    for (const [x, y] of [[13, 15], [11, 20], [10, 10]]) {
      h.send({ t: 'move', x, y });
      await sleep(3000);
    }
    assert.ok(!h.inbox.some((m) => m.t === 'hit' && m.who === 'p'), 'a spider attacked a combat level 30 player');
    // Back down to level 1 in everything: now the spiders come for you
    h.send({ t: 'testGive', xp: { offense: 0, defense: 0, health: 0, summoning: 0 } });
    let hit = null;
    for (const [x, y] of [[13, 15], [11, 20], [7, 24], [10, 10]]) {
      h.send({ t: 'move', x, y });
      hit = await h.wait((m) => m.t === 'hit' && m.who === 'p', 12000).catch(() => null);
      if (hit) break;
    }
    assert.ok(hit, 'a spider should attack a new player');
    // Taking that hit trained Health
    if (hit.dmg > 0) await h.wait((m) => m.t === 'xp' && m.s === 'health');
    await h.close();
  });

  await check("Oakwild's grey wolves leave you be until you attack one (and call no packmates)", async () => {
    const { calmIn, MONSTERS } = await import('../shared/game.js');
    assert.ok(calmIn('wolf', 'oakwild') && !calmIn('wolf', 'howlwood') && MONSTERS.wolf.aggro > 0);
    const o = client();
    await o.open();
    o.send({ t: 'auth', mode: 'register', name: 'Olwen', pass: 'test-pass-o' });
    const ow = await o.wait((m) => m.t === 'welcome');
    o.send({ t: 'testHp', hp: 1000 });
    o.send({ t: 'testGo', zone: 'oakwild', x: 30, y: 8 });
    const z = await o.wait((m) => m.t === 'zone' && m.zone === 'oakwild', 15000);
    const wolves = z.mobs.filter((mb) => mb.type === 'wolf');
    assert.ok(wolves.length >= 2, 'wolves live in Oakwild');
    o.inbox.length = 0;
    for (const wf of wolves) { o.send({ t: 'move', x: wf.x, y: wf.y + 1 }); await sleep(2500); }
    assert.ok(!o.inbox.some((m) => m.t === 'hit' && m.who === 'p'), 'an Oakwild wolf attacked a level 1 player');
    // Hit one and it fights back, alone
    o.inbox.length = 0;
    o.send({ t: 'attack', id: wolves[0].id });
    const bit = await o.wait((m) => m.t === 'hit' && m.who === 'p' && m.id === ow.you, 20000);
    assert.equal(bit.by, wolves[0].id, 'the wolf you attacked fights back');
    await sleep(2000);
    assert.ok(!o.inbox.some((m) => m.t === 'hit' && m.who === 'p' && m.by !== wolves[0].id), 'a packmate joined in');
    await o.close();
  });

  await check('a monster that gives up a long chase walks back home instead of turning on you again', async () => {
    const { MONSTERS } = await import('../shared/game.js');
    const r = client();
    await r.open();
    r.send({ t: 'auth', mode: 'register', name: 'Wolfwalk', pass: 'test-pass-ww' });
    await r.wait((m) => m.t === 'welcome');
    r.send({ t: 'testHp', hp: 1000 });
    r.send({ t: 'testGo', zone: 'howlwood', x: 31, y: 14 });
    const z = await r.wait((m) => m.t === 'zone' && m.zone === 'howlwood', 15000);
    // Where each monster stood when we arrived (within its roaming range of home)
    const mobs = new Map(z.mobs.map((mb) => [mb.id, { ...mb, sx: mb.x, sy: mb.y, chased: false }]));
    const track = () => { for (const m of r.inbox.splice(0)) if (m.t === 'mpos') for (const [id, x, y] of m.m) { const o = mobs.get(id); if (o) { o.x = x; o.y = y; } } };
    const off = (o) => Math.max(Math.abs(o.x - o.sx), Math.abs(o.y - o.sy));
    // A chaser is out of place while it is further from its start than two roaming ranges
    const strays = () => [...mobs.values()].filter((o) => { const out = off(o) > 2 * MONSTERS[o.type].roam; if (out) o.chased = true; return out; });
    // The grey wolf at (31,12) comes for a level 1 hero; lead it far from home to the south-east corner
    await r.wait((m) => m.t === 'hit' && m.who === 'p', 15000);
    r.send({ t: 'move', x: 44, y: 32 });
    let seen = false;
    for (let i = 0; i < 40; i++) { await sleep(500); track(); if (strays().length) seen = true; if (seen && !strays().length) break; }
    assert.ok(seen, 'a wolf should have chased out of its range');
    assert.deepEqual(strays().map((o) => o.type + '@' + o.x + ',' + o.y), [], 'every monster went back home');
    assert.ok([...mobs.values()].some((o) => o.chased), 'a wolf chased far from its spot');
    await r.close();
  });

  await check('eating a cooked fish heals', async () => {
    const st = a.inbox.filter((m) => m.t === 'stats').at(-1);
    assert.ok(st.hp < st.maxHp, 'took some damage first');
    a.inbox.length = 0;
    a.send({ t: 'eat', slot: a.bag.findIndex((s) => s && s.id === 'minnow') });
    await a.wait((m) => m.t === 'game' && /You eat the minnow/.test(m.text));
    const after = await a.wait((m) => m.t === 'stats');
    assert.ok(after.hp > st.hp);
    a.send({ t: 'eat', slot: 0 });   // not food: nothing happens
  });

  await check('dying in Copperdeep drops your bag; you respawn in town and can pick it back up', async () => {
    const c = client();
    await c.open();
    c.send({ t: 'auth', mode: 'register', name: 'Cara', pass: 'test-pass-c' });
    await c.wait((m) => m.t === 'welcome');
    c.send({ t: 'act', x: 20, y: 14 });   // Elder Maren: tools, so there's something in the bag
    await c.wait((m) => m.t === 'bag' && count(m.bag, 'crude_axe') === 1, 15000);
    c.send({ t: 'move', x: 0, y: 29 });
    await c.wait((m) => m.t === 'zone' && m.zone === 'copperdeep', 20000);
    c.send({ t: 'testHp', hp: 1 });
    // into spider country; spiders wander, so try each nest in turn
    let died = null;
    for (const [x, y] of [[13, 15], [11, 20], [7, 24], [10, 10]]) {
      c.send({ t: 'move', x, y });
      died = await c.wait((m) => m.t === 'died', 12000).catch(() => null);
      if (died) break;
    }
    assert.ok(died, 'a spider should have found Cara');
    assert.match(died.text, /bag lies where you fell/);
    const back = await c.wait((m) => m.t === 'zone' && m.zone === 'hearthvale');
    assert.ok(back);
    await c.wait((m) => m.t === 'bag' && m.bag.every((sl) => !sl));   // bag emptied
    const st = await c.wait((m) => m.t === 'stats' && m.hp === m.maxHp);
    assert.ok(st);
    // Go back for it
    c.inbox.length = 0;
    c.send({ t: 'move', x: 0, y: 29 });
    const z = await c.wait((m) => m.t === 'zone' && m.zone === 'copperdeep', 20000);
    assert.equal(z.graves.length, 1);
    assert.equal(z.graves[0].owner, 'Cara');
    c.send({ t: 'grave', id: z.graves[0].id });
    await c.wait((m) => m.t === 'bag' && count(m.bag, 'crude_axe') === 1, 30000);
    await c.wait((m) => m.t === 'graveGone');
    await c.close();
  });

  await check('runecrafting binds essence into runes at the right altar, and Leaf strike casts them at a slime', async () => {
    const g = client();
    await g.open();
    g.send({ t: 'auth', mode: 'register', name: 'Gus', pass: 'test-pass-g' });
    const gId = (await g.wait((m) => m.t === 'welcome')).you;
    g.send({ t: 'act', x: 20, y: 14 });   // Elder Maren hands over a pickaxe
    await g.wait((m) => m.t === 'bag' && count(m.bag, 'crude_pickaxe') === 1, 15000);
    g.send({ t: 'move', x: 0, y: 29 });
    await g.wait((m) => m.t === 'zone' && m.zone === 'copperdeep', 20000);
    g.send({ t: 'testHp', hp: 1000 });   // spiders live by the essence rocks
    const ess = MINE.objs.find((o) => o.type === 'essence');
    g.send({ t: 'act', x: ess.x, y: ess.y });
    await g.wait((m) => m.t === 'bag' && count(m.bag, 'rune_essence') >= 3, 30000);
    const stone = MINE.objs.find((o) => o.kind === 'altar');
    g.inbox.length = 0;
    g.send({ t: 'act', x: stone.x, y: stone.y });
    await g.wait((m) => m.t === 'game' && /Runecrafting level 10/.test(m.text), 20000);
    // Out to Hearthvale, west to Oakwild, and up the trail to the glade
    g.send({ t: 'move', x: 47, y: 15 });
    await g.wait((m) => m.t === 'zone' && m.zone === 'hearthvale', 20000);
    g.send({ t: 'move', x: 0, y: 16 });
    await g.wait((m) => m.t === 'zone' && m.zone === 'oakwild', 20000);
    const verdant = buildMap('oakwild').objs.find((o) => o.kind === 'altar');
    g.inbox.length = 0;
    g.send({ t: 'act', x: verdant.x, y: verdant.y });
    const bag = (await g.wait((m) => m.t === 'bag' && count(m.bag, 'leaf_rune') > 0, 30000)).bag;
    assert.equal(count(bag, 'rune_essence'), 0, 'all essence used');
    const xp = await g.wait((m) => m.t === 'xp' && m.s === 'runecrafting');
    assert.equal(xp.gain, count(bag, 'leaf_rune') * 5 * XP);

    // Magic: Frost bolt is too high a level; Leaf strike hits a slime from a distance and uses a rune.
    g.inbox.length = 0;
    g.send({ t: 'spell', id: 'frost_bolt' });
    await g.wait((m) => m.t === 'game' && /Magic level 18/.test(m.text));
    g.send({ t: 'spell', id: 'leaf_strike' });
    await g.wait((m) => m.t === 'spell' && m.spell === 'leaf_strike');
    const runes = count(bag, 'leaf_rune');
    g.send({ t: 'move', x: 47, y: 16 });
    const town = await g.wait((m) => m.t === 'zone' && m.zone === 'hearthvale', 30000);
    const slime = town.mobs.find((mb) => mb.type === 'slime');
    g.inbox.length = 0;
    g.send({ t: 'attack', id: slime.id });
    const hit = await g.wait((m) => m.t === 'hit' && m.by === gId && m.spell === 'leaf_strike', 30000);
    assert.ok(hit.dmg > 0);
    await g.wait((m) => m.t === 'bag' && count(m.bag, 'leaf_rune') < runes);
    await g.wait((m) => m.t === 'xp' && m.s === 'magic');
    await g.close();
  });

  await check('every area has a death rule, and every exit lands on open ground with a way back', async () => {
    const { ZONES, walkable, exitAt } = await import('../shared/map.js');
    const { DEATH } = await import('../shared/game.js');
    const maps = Object.fromEntries(Object.keys(ZONES).map((z) => [z, buildMap(z)]));
    for (const [z, m] of Object.entries(maps)) {
      assert.ok(DEATH[z], `${z} has a death rule`);
      assert.ok(walkable(m, m.spawn.x, m.spawn.y), `${z} spawn is open`);
      for (const e of m.exits) {
        const t = maps[e.to];
        assert.ok(t, `${z} exit leads to a real area`);
        assert.ok(walkable(t, e.tx, e.ty) && !exitAt(t, e.tx, e.ty), `${z} -> ${e.to} lands on open ground`);
        // the way back can be an exit tile, or a gate object (the Emberwall's gate into the Ashen Reach)
        assert.ok(t.exits.some((b) => b.to === z) || t.objs.some((o) => (o.act === 'gate' && o.to?.to === z) || (o.act === 'crater' && z === 'lair') || (o.act === 'deeps' && z === 'deeps1')), `${e.to} leads back to ${z}`);
      }
    }
  });

  await check('the roads lead out to Oakwild, Port Saltmere, the Emberwall and Frostspire, with two players', async () => {
    const d = client(), e = client();
    await Promise.all([d.open(), e.open()]);
    d.send({ t: 'auth', mode: 'register', name: 'Dan', pass: 'test-pass-d' });
    e.send({ t: 'auth', mode: 'register', name: 'Eve', pass: 'test-pass-e' });
    const dId = (await d.wait((m) => m.t === 'welcome')).you;
    await e.wait((m) => m.t === 'welcome');
    const go = async (c, x, y, zone) => {
      c.inbox.length = 0;
      c.send({ t: 'move', x, y });
      return c.wait((m) => m.t === 'zone' && m.zone === zone, 20000);
    };
    // Eve goes east to Port Saltmere first; Dan follows and finds her there.
    await go(e, 47, 16, 'saltmere');
    e.inbox.length = 0;
    d.send({ t: 'move', x: 47, y: 16 });
    const there = await d.wait((m) => m.t === 'zone' && m.zone === 'saltmere', 20000);
    assert.ok(there.players.some((p) => p.name === 'Eve'), 'Dan sees Eve in Port Saltmere');
    await e.wait((m) => m.t === 'join' && m.p.id === dId);
    // Then they split up: Eve to Oakwild, Dan north to the Emberwall and on to Frostspire.
    await Promise.all([
      (async () => {
        await go(e, 0, 16, 'hearthvale');
        await go(e, 0, 16, 'oakwild');
        await go(e, 47, 17, 'hearthvale');
      })(),
      (async () => {
        await go(d, 0, 17, 'hearthvale');
        await go(d, 23, 0, 'emberwall');
        await go(d, 47, 21, 'frostspire');
        await go(d, 0, 20, 'emberwall');
      })(),
    ]);
    await Promise.all([d.close(), e.close()]);
  });

  // Walk somewhere that changes area, and wait to arrive
  const goTo = async (c, x, y, zone) => {
    c.inbox.length = 0;
    c.send({ t: 'move', x, y });
    return c.wait((m) => m.t === 'zone' && m.zone === zone, 30000);
  };
  const objIn = (zone, pred) => buildMap(zone).objs.find(pred);

  await check('thieving repeats on its own, waits out a stun, and stops when you click away; stalls restock quickly', async () => {
    const { THIEVE } = await import('../shared/game.js');
    assert.ok(THIEVE.bakery.regrow <= 6 && THIEVE.fishstall.regrow <= 10, 'stalls restock in seconds');
    const t = client();
    await t.open();
    t.send({ t: 'auth', mode: 'register', name: 'Thiefy', pass: 'test-pass-th' });
    await t.wait((m) => m.t === 'welcome');
    await goTo(t, 47, 16, 'saltmere');
    const sailor = objIn('saltmere', (o) => o.type === 'sailor');
    t.inbox.length = 0;
    t.send({ t: 'act', x: sailor.x, y: sailor.y });
    // One click: several pockets picked in a row
    for (let i = 0; i < 3; i++) { await t.wait((m) => m.t === 'game' && /pick the sailor's pocket/.test(m.text), 20000); }
    // Stunned: nothing for the stun, then it carries on by itself
    t.send({ t: 'testStun', secs: 2 });
    t.inbox.length = 0;
    const t0 = Date.now();
    await t.wait((m) => m.t === 'game' && /pick the sailor's pocket/.test(m.text), 20000);
    assert.ok(Date.now() - t0 >= 1500, 'it waits out the stun before trying again');
    // Click away: it stops
    t.send({ t: 'move', x: sailor.x + 3, y: sailor.y + 2 });
    await new Promise((r) => setTimeout(r, 1500));
    t.inbox.length = 0;
    await new Promise((r) => setTimeout(r, 2500));
    assert.ok(!t.inbox.some((m) => m.t === 'game' && /pocket/.test(m.text)), 'walking away stops the thieving');
    await t.close();
  });

  // ---------- the Gelmire slimes and the Howlwood wolves (shared/creatures.js, server/creatures.js) ----------
  await check('creatures: the Gelmire (slimes 2 to 30, four elements, the Overlord) and the Howlwood (wolves, Greymaw) join the map', async () => {
    const { MONSTERS, ITEMS, RECIPES } = await import('../shared/game.js');
    const { ZONES } = await import('../shared/map.js');
    assert.ok(ZONES.gelmire && ZONES.howlwood);
    const gel = buildMap('gelmire'), howl = buildMap('howlwood');
    const slimes = gel.mobs.map((m) => MONSTERS[m.type]).filter((M) => M.family === 'slime' && !M.boss);
    assert.deepEqual([...new Set(slimes.map((M) => M.el))].sort(), ['air', 'earth', 'fire', 'water']);
    assert.equal(Math.min(...slimes.map((M) => M.level)), 2);
    assert.equal(Math.max(...slimes.map((M) => M.level)), 30);
    for (const el of ['water', 'earth', 'air', 'fire']) for (let t = 1; t <= 5; t++) {
      assert.ok(gel.mobs.some((m) => m.type === `slime_${el}_${t}`), `a tier ${t} ${el} slime lives in the Gelmire`);
      assert.ok(MONSTERS[`slime_${el}_${t}_e`], 'every slime has an elite');
    }
    assert.ok(MONSTERS.slime_fire_5.abil.includes('surge'), 'ancient slimes surge');
    assert.ok(gel.mobs.some((m) => m.type === 'slime_overlord') && MONSTERS.slime_overlord.boss);
    assert.ok(gel.objs.some((o) => o.act === 'gelwright') && gel.objs.some((o) => o.act === 'bench'));
    for (const w of ['wolf_pup', 'wolf', 'timber_wolf', 'dire_wolf', 'wolf_alpha']) assert.ok(howl.mobs.some((m) => m.type === w), w + ' lives in the Howlwood');
    assert.ok(ITEMS.prism_staff.slot === 'weapon' && RECIPES.prism_staff.in.prism_gel === 5 && RECIPES.alpha_cloak.in.wolf_fang === 4);
    // every slime can drop prism gel
    for (const [k, M] of Object.entries(MONSTERS)) if (M.family === 'slime' && k !== 'slime') assert.ok(M.drops.some((d) => d.id === 'prism_gel'), k + ' drops prism gel');
    // the ways in: Greenmead's east edge, and the west end of Oakwild's road
    assert.ok(MAP.exits.some((e) => e.to === 'gelmire') && buildMap('oakwild').exits.some((e) => e.to === 'howlwood'));
    const t = client();
    await t.open();
    t.send({ t: 'auth', mode: 'register', name: 'Roamer', pass: 'test-pass-ro' });
    await t.wait((m) => m.t === 'welcome');
    t.send({ t: 'testGo', zone: 'hearthvale', x: 45, y: 31 });
    await sleep(300);
    const z = await goTo(t, 47, 31, 'gelmire');
    assert.ok(z.mobs.some((m) => m.type.startsWith('slime_')), 'the Gelmire has its slimes');
    t.send({ t: 'testGo', zone: 'oakwild', x: 2, y: 16 });
    await sleep(300);
    const h = await goTo(t, 0, 16, 'howlwood');
    assert.ok(h.mobs.some((m) => m.type === 'wolf_alpha'));
    await t.close();
  });

  await check('tools can be worn in their own slots and work from there or the bag; the anvil and bench sort recipes into tabs', async () => {
    const { RECIPES, MAKE_CATS, recipeCategory, GEAR_SLOTS, ITEMS } = await import('../shared/game.js');
    // Every anvil and bench recipe lands in a category, and both stations get several tabs
    const cats = new Set(MAKE_CATS.map(([c]) => c));
    for (const st of ['anvil', 'bench']) {
      const mine = Object.entries(RECIPES).filter(([, r]) => r.station === st);
      for (const [id] of mine) assert.ok(cats.has(recipeCategory(id)), `${id} has a category`);
      assert.ok(new Set(mine.map(([id]) => recipeCategory(id))).size >= 4, `the ${st} has at least four tabs`);
    }
    assert.equal(recipeCategory('copper_pickaxe'), 'tools'); assert.equal(recipeCategory('hunter_hood'), 'armour');
    assert.equal(recipeCategory('copper_arrowtips'), 'ammo'); assert.equal(recipeCategory('oak_handle'), 'parts');
    const html = await (await fetch(`http://127.0.0.1:${PORT}/index.html`)).text();
    assert.match(html, /<nav id="make-tabs"/); assert.match(html, /id="make-only-box"/);
    // Axes, pickaxes and rods have a slot each
    for (const s of ['axe', 'pick', 'rod']) assert.ok(GEAR_SLOTS.includes(s));
    for (const [id, it] of Object.entries(ITEMS)) if (it.tool) assert.equal(it.slot, it.tool, `${id} can be worn`);
    const t = client();
    await t.open();
    t.send({ t: 'auth', mode: 'register', name: 'Toolbelt', pass: 'test-pass-tb' });
    await t.wait((m) => m.t === 'welcome');
    t.send({ t: 'testGive', items: { crude_axe: 1, copper_axe: 1 }, xp: { woodcutting: 2000 } });
    await t.wait((m) => m.t === 'bag' && count(m.bag, 'copper_axe') === 1);
    // Wear an axe: it leaves the bag
    const axesIn = () => t.bag.filter((s) => s && ITEMS[s.id].tool === 'axe').length;
    const before = axesIn();
    t.send({ t: 'wear', slot: t.bag.findIndex((s) => s && s.id === 'copper_axe') });
    await t.wait((m) => m.t === 'gear' && m.gear.axe === 'copper_axe');
    await t.wait((m) => m.t === 'bag' && !count(m.bag, 'copper_axe'));
    assert.equal(axesIn(), before - 1, 'wearing the axe frees a bag slot');
    // Put every other axe in the bank, so only the worn one is left
    t.send({ t: 'testGo', zone: 'hearthvale', x: 21, y: 10 });
    await t.wait((m) => m.t === 'zone' || m.t === 'you' || m.t === 'move', 4000).catch(() => {});
    while (axesIn()) {
      const i = t.bag.findIndex((s) => s && ITEMS[s.id].tool === 'axe');
      t.inbox.length = 0;
      t.send({ t: 'act', x: 21, y: 9 });
      await t.wait((m) => m.t === 'bank', 15000);
      t.send({ t: 'dep', slot: i });
      await t.wait((m) => m.t === 'bag' && !(m.bag[i] && ITEMS[m.bag[i].id].tool === 'axe'));
      t.send({ t: 'closeBank' });
    }
    // Chop with the worn copper axe: it gathers, at the copper tier
    const tree = buildMap('hearthvale').objs.find((o) => o.kind === 'tree' && o.type === 'tree' && o.x === 7 && o.y === 12);
    assert.ok(tree, 'the tree by the forge');
    t.inbox.length = 0;
    t.send({ t: 'act', x: tree.x, y: tree.y });
    const d = await t.wait((m) => m.t === 'doing' && m.a === 'chop', 15000);
    assert.equal(d.tier, 1, 'the worn copper axe is used');
    await t.wait((m) => m.t === 'xp' && m.s === 'woodcutting', 20000);
    // Take it off again: back into the bag
    t.send({ t: 'move', x: 9, y: 14 });
    t.send({ t: 'unwear', s: 'axe' });
    await t.wait((m) => m.t === 'gear' && !m.gear.axe);
    await t.wait((m) => m.t === 'bag' && count(m.bag, 'copper_axe') === 1);
    await t.close();
  });

  await check('noted items: the bank hands out notes that stack in one slot, they cannot be used, and they sell on the market; rune essence stacks to 50', async () => {
    const { ITEMS, stackOf, ROCKS, notedOf } = await import('../shared/game.js');
    assert.equal(stackOf('rune_essence'), 50, 'rune essence stacks to 50');
    assert.ok(ROCKS.essence.min >= 100 && ROCKS.essence.fall <= 0.005, 'an essence rock lasts a long while');
    assert.equal(notedOf('copper_bar'), 'copper_bar_note'); assert.equal(notedOf('coins'), null); assert.equal(notedOf('leaf_rune'), null);
    const note = ITEMS.copper_sword_note;
    assert.ok(note && !note.slot && !note.tool && note.noted === 'copper_sword', 'a note has no use of its own');
    const a = client(), b = client();
    await Promise.all([a.open(), b.open()]);
    a.send({ t: 'auth', mode: 'register', name: 'Notary', pass: 'test-pass-no' });
    b.send({ t: 'auth', mode: 'register', name: 'Buyer', pass: 'test-pass-bu' });
    await Promise.all([a.wait((m) => m.t === 'welcome'), b.wait((m) => m.t === 'welcome')]);
    a.send({ t: 'testGive', items: { copper_bar: 30, perch: 5 } });
    b.send({ t: 'testGive', items: { coins: 1000 } });
    await a.wait((m) => m.t === 'bag' && count(m.bag, 'copper_bar') === 30);
    // Bank it all, then take it out as notes: thirty bars in a single slot
    a.send({ t: 'testGo', zone: 'hearthvale', x: 21, y: 10 });
    await sleep(400);
    a.send({ t: 'act', x: 21, y: 9 });
    await a.wait((m) => m.t === 'bank', 15000);
    a.send({ t: 'depAll' });
    await a.wait((m) => m.t === 'bank' && m.bank.copper_bar === 30);
    a.send({ t: 'wd', id: 'copper_bar', all: true, noted: true });
    const nb = await a.wait((m) => m.t === 'bag' && count(m.bag, 'copper_bar_note') === 30);
    assert.equal(nb.bag.filter((x) => x && x.id === 'copper_bar_note').length, 1, 'all thirty in one slot');
    assert.equal(count(nb.bag, 'copper_bar'), 0, 'notes are not bars');
    a.send({ t: 'wd', id: 'perch', all: true, noted: true });
    await a.wait((m) => m.t === 'bag' && count(m.bag, 'perch_note') === 5);
    a.send({ t: 'wd', id: 'copper_bar', all: true });   // nothing left to take
    // A note can't be eaten or worn
    a.send({ t: 'closeBank' });
    a.send({ t: 'testHp', hp: 3 });
    await sleep(300);
    a.inbox.length = 0;
    a.send({ t: 'eat', slot: a.bag.findIndex((x) => x && x.id === 'perch_note') });
    a.send({ t: 'wear', slot: a.bag.findIndex((x) => x && x.id === 'copper_bar_note') });
    await sleep(600);
    assert.equal(count(a.bag, 'perch_note'), 5, 'the note was not eaten');
    assert.ok(!a.inbox.some((m) => m.t === 'gear'), 'nothing was worn');
    // Banking a note turns it back into the real thing
    a.send({ t: 'act', x: 21, y: 9 });
    await a.wait((m) => m.t === 'bank', 15000);
    a.send({ t: 'dep', slot: a.bag.findIndex((x) => x && x.id === 'perch_note') });
    await a.wait((m) => m.t === 'bank' && m.bank.perch === 5);
    a.send({ t: 'closeBank' });
    // List the notes on the market: they show as copper bars; a big buy comes as notes, a small one as bars
    a.send({ t: 'testGo', zone: 'saltmere', x: 23, y: 10 });
    b.send({ t: 'testGo', zone: 'saltmere', x: 22, y: 10 });
    await sleep(500);
    for (const c of [a, b]) c.send({ t: 'act', x: 23, y: 9 });
    await Promise.all([a.wait((m) => m.t === 'marketOpen', 15000), b.wait((m) => m.t === 'marketOpen', 15000)]);
    await sleep(200);
    a.send({ t: 'marketList', slot: a.bag.findIndex((x) => x && x.id === 'copper_bar_note'), n: 30, price: 10 });
    const st = await b.wait((m) => m.t === 'market' && m.listings.some((l) => l.seller === 'Notary'), 8000);
    const l = st.listings.find((x) => x.seller === 'Notary');
    assert.equal(l.item, 'copper_bar'); assert.equal(l.qty, 30);
    assert.equal(count(a.bag, 'copper_bar_note'), 0, 'the notes left the bag');
    b.send({ t: 'marketBuy', id: l.id, n: 2 });
    await b.wait((m) => m.t === 'bag' && count(m.bag, 'copper_bar') === 2);
    await sleep(200);
    b.send({ t: 'marketBuy', id: l.id, n: 28 });
    const bb = await b.wait((m) => m.t === 'bag' && count(m.bag, 'copper_bar_note') === 28);
    assert.equal(bb.bag.filter((x) => x && x.id === 'copper_bar_note').length, 1, 'the big buy came as one slot of notes');
    await Promise.all([a.close(), b.close()]);
  });

  await check('item worth follows rarity, and shops pay a third', async () => {
    const { ITEMS, VALUE, RARITY, RARITY_NAMES, SELL_RATE, sellPrice, SHOPS } = await import('../shared/game.js');
    assert.ok(Math.abs(SELL_RATE - 1 / 3) < 1e-9);
    for (const id of Object.keys(ITEMS)) {
      assert.ok(RARITY_NAMES[RARITY[id]], `${id} has a rarity`);
      if (VALUE[id]) assert.equal(sellPrice(id), Math.max(1, Math.floor(VALUE[id] / 3)), `${id} sells for a third`);
    }
    // Rarer things are worth more: boss and elite finds above everyday materials
    assert.ok(VALUE.overlord_crown > VALUE.alpha_cloak && VALUE.alpha_pelt > VALUE.wolf_pelt && VALUE.prism_gel > VALUE.slime_gel);
    assert.ok(RARITY.overlord_crown >= 3 && RARITY.copper_ore === 0 && RARITY.prism_gel >= 2);
    // Made things are worth at least their materials
    assert.ok(VALUE.copper_bar >= VALUE.copper_ore && VALUE.frost_platebody >= VALUE.frost_bar * 4);
    // Starter goods the shops stock keep their prices; notes are worth the same as the item
    assert.equal(VALUE.oak_shortbow, 30); assert.equal(VALUE.crude_axe, 6);
    for (const sh of Object.values(SHOPS)) for (const id of sh.stock) assert.ok(VALUE[id] > 0, `${id} has a shop price`);
    assert.equal(VALUE.copper_bar_note, VALUE.copper_bar); assert.equal(RARITY.copper_bar_note, RARITY.copper_bar);
  });

  await check('slimes: weaknesses, the prism staff hits extra slimes, Pell tunes it, and the bestiary counts kills and abilities', async () => {
    const t = client();
    await t.open();
    t.send({ t: 'auth', mode: 'register', name: 'Gelly', pass: 'test-pass-ge' });
    await t.wait((m) => m.t === 'welcome');
    await t.wait((m) => m.t === 'beasts');
    t.send({ t: 'testGive', items: { prism_staff: 1, earth_rune: 50, leaf_rune: 50, prism_gel: 6, coins: 1000 }, xp: { magic: 200000, defense: 200000, health: 200000 } });
    await t.wait((m) => m.t === 'bag' && count(m.bag, 'prism_staff') === 1);
    t.send({ t: 'wear', slot: t.bag.findIndex((s) => s && s.id === 'prism_staff') });
    await t.wait((m) => m.t === 'gear' && m.gear.weapon === 'prism_staff');
    t.send({ t: 'spell', id: 'earth_blast' });
    t.send({ t: 'testGo', zone: 'gelmire', x: 6, y: 25 });
    const z = await t.wait((m) => m.t === 'zone' && m.zone === 'gelmire');
    // two little slimes side by side, a few tiles away: one cast hits both
    const water = z.mobs.find((m) => m.type === 'slime_water_1'), earth = z.mobs.find((m) => m.type === 'slime_earth_1');
    t.send({ t: 'creatureTest', place: 'slime_water_1', x: 9, y: 26 });
    t.send({ t: 'creatureTest', place: 'slime_earth_1', x: 10, y: 26 });
    await sleep(150);
    t.inbox.length = 0;
    t.send({ t: 'attack', id: water.id });
    await t.wait((m) => m.t === 'hit' && m.who === 'm' && m.id === earth.id && m.by !== undefined, 6000);
    await t.wait((m) => m.t === 'game' && /weak to earth blast/.test(m.text));
    await t.wait((m) => m.t === 'game' && /shrugs off earth blast/.test(m.text));   // earth soaks up earth
    // The bestiary counts the kill
    const b = await t.wait((m) => m.t === 'beasts' && m.k.slime_water_1 >= 1, 8000);
    assert.ok(b.k.slime_water_1 >= 1);
    // Pell tunes the staff for prism gel and coins
    t.send({ t: 'testGo', zone: 'gelmire', x: 6, y: 16 });
    await sleep(300);
    t.send({ t: 'act', x: 6, y: 15 });
    const shop = await t.wait((m) => m.t === 'staffShop', 8000);
    assert.equal(shop.ups.radius, 0);
    const gel0 = count(t.bag, 'prism_gel');
    t.inbox.length = 0;
    t.send({ t: 'staffUp', k: 'radius' });
    const up = await t.wait((m) => m.t === 'staffShop');
    assert.equal(up.ups.radius, 1);
    await t.wait((m) => m.t === 'bag' && count(m.bag, 'prism_gel') === gel0 - 2);
    t.send({ t: 'staffUp', k: 'nonsense' });   // ignored
    await t.close();
    // the upgrade and the bestiary are saved
    const t2 = client();
    await t2.open();
    t2.send({ t: 'auth', mode: 'login', name: 'Gelly', pass: 'test-pass-ge' });
    const bb = await t2.wait((m) => m.t === 'beasts');
    assert.equal(bb.staff.radius, 1);
    assert.ok(bb.k.slime_water_1 >= 1);
    await t2.close();
  });

  await check('slime variants and bosses: elites and golden slimes roll on respawn, the Overlord shifts and calls its brood, wolves hunt as a pack', async () => {
    const t = client();
    await t.open();
    t.send({ t: 'auth', mode: 'register', name: 'Popper', pass: 'test-pass-po' });
    await t.wait((m) => m.t === 'welcome');
    t.send({ t: 'testGive', items: { leaf_rune: 200 }, xp: { magic: 200000, defense: 400000, health: 400000, offense: 200000 } });
    t.send({ t: 'spell', id: 'leaf_strike' });
    t.send({ t: 'testGo', zone: 'gelmire', x: 6, y: 21 });
    const z = await t.wait((m) => m.t === 'zone' && m.zone === 'gelmire');
    // A golden slime, then an elite
    const little = z.mobs.filter((m) => /^slime_(water|earth|air|fire)_1$/.test(m.type));
    for (const [force, want] of [['gold', (ty) => ty === 'golden_slime'], ['elite', (ty, was) => ty === was + '_e']]) {
      const s = little.shift();
      t.send({ t: 'creatureTest', force });
      t.inbox.length = 0;
      t.send({ t: 'attack', id: s.id });
      await t.wait((m) => m.t === 'mobDie' && m.id === s.id, 25000);
      t.send({ t: 'creatureTest', respawn: true });
      const sp = await t.wait((m) => m.t === 'mobSpawn' && m.m.id === s.id, 6000);
      assert.ok(want(sp.m.type, s.type), `respawned as ${sp.m.type}`);
      if (force === 'gold') await t.wait((m) => m.t === 'sys' && /golden slime glitters/.test(m.text));
    }
    t.send({ t: 'creatureTest', force: null });
    // The Slime Overlord: forms, brood and its gel wave
    t.send({ t: 'spell', id: null });
    t.send({ t: 'wyrmTest', near: 'slime_overlord', hp: 650 });
    const boss = (await t.wait((m) => m.t === 'wyrmTest')).mob;
    t.inbox.length = 0;
    t.send({ t: 'attack', id: boss.id });
    const keepAlive = setInterval(() => t.send({ t: 'testHp', hp: 150 }), 400);
    try {
      await t.wait((m) => m.t === 'mobForm' && m.id === boss.id && m.f === 'water', 6000);
      const kid = await t.wait((m) => m.t === 'mobSpawn' && m.m.type === 'slime_water_2', 8000);
      assert.ok(kid.m.id !== boss.id);
      await t.wait((m) => m.t === 'pulse' && m.id === boss.id, 10000);
      await t.wait((m) => m.t === 'mobForm' && m.id === boss.id && m.f === 'fire', 12000);
      await t.wait((m) => m.t === 'beasts' && m.s['slime_overlord:forms'], 4000);
    } finally { clearInterval(keepAlive); }
    // Wolves: hit one pup and its packmate joins in
    t.send({ t: 'testGo', zone: 'howlwood', x: 40, y: 16 });
    await t.wait((m) => m.t === 'zone' && m.zone === 'howlwood');
    t.send({ t: 'testHp', hp: 150 });
    t.send({ t: 'wyrmTest', near: 'wolf_pup' });
    const pup = (await t.wait((m) => m.t === 'wyrmTest' && m.mob.type === 'wolf_pup')).mob;
    t.inbox.length = 0;
    t.send({ t: 'attack', id: pup.id });
    const biters = new Set();
    await t.wait((m) => { if (m.t === 'hit' && m.who === 'p' && m.by !== pup.id) biters.add(m.by); return biters.size >= 1; }, 10000);
    await t.wait((m) => m.t === 'beasts' && m.s['wolf_pup:pack'], 4000);
    await t.close();
  });

  await check('Port Saltmere: pickpocketing, stalls, buying and selling, and the Cinder Door quest opens the Ember altar', async () => {
    const t = client();
    await t.open();
    t.send({ t: 'auth', mode: 'register', name: 'Tia', pass: 'test-pass-t' });
    const tId = (await t.wait((m) => m.t === 'welcome')).you;
    await goTo(t, 47, 16, 'saltmere');
    // Pickpocket a sailor: coins and Thieving XP
    const sailor = objIn('saltmere', (o) => o.type === 'sailor');
    t.inbox.length = 0;
    t.send({ t: 'act', x: sailor.x, y: sailor.y });
    await t.wait((m) => m.t === 'game' && /pick the sailor's pocket/.test(m.text), 20000);
    await t.wait((m) => m.t === 'xp' && m.s === 'thieving');
    assert.ok(count(t.bag, 'coins') > 0);
    // The fish stall needs a higher level
    const fishStall = objIn('saltmere', (o) => o.type === 'fishstall');
    t.send({ t: 'act', x: fishStall.x, y: fishStall.y });
    await t.wait((m) => m.t === 'game' && /Thieving level 15/.test(m.text), 20000);
    // Buy two loaves at the general store, then sell one back
    t.send({ t: 'testGive', items: { coins: 100 } });
    await t.wait((m) => m.t === 'bag' && count(m.bag, 'coins') >= 100);
    const keeper = objIn('saltmere', (o) => o.act === 'shop' && o.type === 'general');
    t.send({ t: 'act', x: keeper.x, y: keeper.y });
    await t.wait((m) => m.t === 'shopOpen' && m.shop === 'general', 20000);
    const coins0 = count(t.bag, 'coins');
    t.send({ t: 'buy', id: 'bread', n: 2 });
    await t.wait((m) => m.t === 'bag' && count(m.bag, 'bread') === 2);
    assert.equal(count(t.bag, 'coins'), coins0 - 12);
    t.send({ t: 'buy', id: 'frost_sword', n: 1 });   // not sold here: ignored
    t.send({ t: 'sell', slot: t.bag.findIndex((s) => s && s.id === 'bread') });
    await t.wait((m) => m.t === 'bag' && count(m.bag, 'bread') === 1);
    assert.equal(count(t.bag, 'coins'), coins0 - 12 + 2);
    // The quest: Hask asks for frost shards and pine logs
    const hask = objIn('saltmere', (o) => o.act === 'hask');
    t.inbox.length = 0;
    t.send({ t: 'act', x: hask.x, y: hask.y });
    await t.wait((m) => m.t === 'quests' && m.quests.cinder?.stage === 1, 20000);
    t.send({ t: 'testGive', items: { frost_shard: 3, pine_logs: 3 } });
    await t.wait((m) => m.t === 'bag' && count(m.bag, 'frost_shard') === 3);
    t.send({ t: 'act', x: hask.x, y: hask.y });
    await t.wait((m) => m.t === 'quests' && m.quests.cinder?.stage === 2, 20000);
    assert.equal(count(t.bag, 'frost_shard'), 0, 'Hask took the shards');
    // Through the cinder door to the Ember altar, and back out
    await goTo(t, 0, 16, 'hearthvale');
    await goTo(t, 23, 0, 'emberwall');
    const door = objIn('emberwall', (o) => o.kind === 'door' && !o.back);
    t.inbox.length = 0;
    t.send({ t: 'act', x: door.x, y: door.y });
    await t.wait((m) => m.t === 'pos' && m.tele && m.m.some(([id, x, y]) => id === tId && x === door.inside.x && y === door.inside.y), 30000);
    t.send({ t: 'testGive', items: { rune_essence: 4 }, xp: { runecrafting: 20000 } });
    await t.wait((m) => m.t === 'bag' && count(m.bag, 'rune_essence') === 4);
    const ember = objIn('emberwall', (o) => o.type === 'ember');
    t.send({ t: 'act', x: ember.x, y: ember.y });
    await t.wait((m) => m.t === 'bag' && count(m.bag, 'ember_rune') === 4, 20000);
    const back = objIn('emberwall', (o) => o.kind === 'door' && o.back);
    t.send({ t: 'act', x: back.x, y: back.y });
    await t.wait((m) => m.t === 'pos' && m.tele && m.m.some(([id, x, y]) => id === tId && x === door.outside.x && y === door.outside.y), 20000);
    await t.close();
  });

  await check('bag slots: dragging swaps two items, tops up a stack, refuses bad slots, and the order is saved', async () => {
    const { moveSlot } = await import('../shared/game.js');
    const bag = [{ id: 'logs', n: 4 }, { id: 'logs', n: 3 }, null, { id: 'logs', n: 5 }];
    assert.ok(moveSlot(bag, 1, 0)); assert.deepEqual(bag.slice(0, 2), [{ id: 'logs', n: 5 }, { id: 'logs', n: 2 }], 'a stack is topped up and the rest stays');
    assert.ok(moveSlot(bag, 1, 3)); assert.equal(bag[1].n, 5, 'onto a full stack: they swap');
    assert.ok(!moveSlot(bag, 2, 0) && !moveSlot(bag, 0, 0), 'an empty slot or itself: nothing');
    let s = client();
    await s.open();
    s.send({ t: 'auth', mode: 'register', name: 'Sorter', pass: 'test-pass-so' });
    await s.wait((m) => m.t === 'welcome');
    s.send({ t: 'testGive', items: { copper_sword: 1, coins: 50, bread: 2 } });
    await s.wait((m) => m.t === 'bag' && count(m.bag, 'bread') === 2);
    const before = s.bag.map((x) => x && { ...x }), i = before.findIndex((x) => x?.id === 'copper_sword'), j = before.findIndex((x) => x?.id === 'bread');
    const total = (b) => b.filter(Boolean).map((x) => x.id + x.n).sort().join();
    const move = async (a, b) => { s.inbox.length = 0; s.send({ t: 'moveSlot', a, b }); await s.wait((m) => m.t === 'bag'); };
    await move(i, j);
    assert.equal(s.bag[j].id, 'copper_sword'); assert.equal(s.bag[i].id, 'bread');
    await move(j, 27);
    assert.equal(s.bag[27].id, 'copper_sword'); assert.equal(s.bag[j], null);
    for (const [a, b] of [[0, 28], [-1, 0], [0.5, 1], ['0', 1], [0, null]]) s.send({ t: 'moveSlot', a, b });
    await move(5, 5);
    assert.equal(total(s.bag), total(before), 'nothing lost or made');
    const saved = JSON.stringify(s.bag);
    await s.close();
    s = client();
    await s.open();
    s.send({ t: 'auth', mode: 'login', name: 'Sorter', pass: 'test-pass-so' });
    assert.equal(JSON.stringify((await s.wait((m) => m.t === 'welcome')).bag), saved, 'the order is still there after logging back in');
    await s.close();
  });

  await check('bank order: dragging swaps two items, it is saved, and an emptied item gets its place back', async () => {
    const { bankIds, swapBank } = await import('../shared/game.js');
    const ids = bankIds({ bread: 1, logs: 1, coins: 1 });
    assert.deepEqual(bankIds({ coins: 1, bread: 1, logs: 1 }), ids, 'never arranged: the usual order');
    const ord = swapBank({ bread: 1, logs: 1, coins: 1 }, [], ids[0], ids[2]);
    assert.deepEqual(ord, [ids[2], ids[1], ids[0]]);
    assert.equal(swapBank({ logs: 1 }, [], 'logs', 'bread'), null, 'only things in the bank');
    let s = client();
    await s.open();
    s.send({ t: 'auth', mode: 'register', name: 'Vaulter', pass: 'test-pass-va' });
    await s.wait((m) => m.t === 'welcome');
    const have = { copper_sword: 1, coins: 50, bread: 2, slime_gel: 3 };
    s.send({ t: 'testGive', items: have });
    await s.wait((m) => m.t === 'bag' && count(m.bag, 'slime_gel') === 3);
    s.send({ t: 'bankSwap', a: 'coins', b: 'bread' });   // the bank isn't open: ignored
    s.send({ t: 'act', x: 21, y: 10 });
    await s.wait((m) => m.t === 'bank', 15000);
    s.inbox.length = 0;
    s.send({ t: 'depAll' });
    let m = await s.wait((x) => x.t === 'bank' && x.bank.coins);
    assert.deepEqual(m.order, []);
    const was = bankIds(m.bank, m.order), full = JSON.stringify(m.bank);
    const swap = async (a, b) => { s.inbox.length = 0; s.send({ t: 'bankSwap', a, b }); m = await s.wait((x) => x.t === 'bank'); return bankIds(m.bank, m.order); };
    const a = was[0], b = was.at(-1), want = [b, ...was.slice(1, -1), a];
    assert.deepEqual(await swap(a, b), want, 'first and last swapped');
    for (const [x, y] of [[a, a], [a, 'nonsense'], ['__proto__', a], [null, 3], [{}, a]]) assert.deepEqual(await swap(x, y), want, 'bad swaps do nothing');
    assert.equal(JSON.stringify(m.bank), full, 'nothing lost or made');
    s.inbox.length = 0;
    s.send({ t: 'wd', id: b, all: true });
    m = await s.wait((x) => x.t === 'bank' && !x.bank[b]);
    assert.deepEqual(bankIds(m.bank, m.order), want.slice(1));
    s.inbox.length = 0;
    s.send({ t: 'depAll' });
    m = await s.wait((x) => x.t === 'bank' && x.bank[b]);
    assert.deepEqual(bankIds(m.bank, m.order), want, 'back in its old place');
    await s.close();
    s = client();
    await s.open();
    s.send({ t: 'auth', mode: 'login', name: 'Vaulter', pass: 'test-pass-va' });
    await s.wait((x) => x.t === 'welcome');
    s.send({ t: 'act', x: 21, y: 10 });
    m = await s.wait((x) => x.t === 'bank', 15000);
    assert.deepEqual(bankIds(m.bank, m.order), want, 'still arranged after logging back in');
    await s.close();
  });

  await check('runecrafting binds one stack of 50 essence per tick, for two players at once, and stops when you walk away', async () => {
    const altar = objIn('oakwild', (o) => o.kind === 'altar');
    const two = [client(), client()];
    await Promise.all(two.map(async (c, k) => {
      await c.open();
      c.send({ t: 'auth', mode: 'register', name: 'Binder' + k, pass: 'test-pass-b' + k });
      await c.wait((m) => m.t === 'welcome');
      c.send({ t: 'testGive', items: { rune_essence: 220 } });
      await c.wait((m) => m.t === 'bag' && count(m.bag, 'rune_essence') === 220);
      c.send({ t: 'testGo', zone: 'oakwild', x: altar.x + (k ? 1 : -1), y: altar.y + 1 });
      await c.wait((m) => m.t === 'zone' && m.zone === 'oakwild');
      c.send({ t: 'testHp', hp: 1000, calm: true });
      c.inbox.length = 0;
      const at = [];
      c.ws.addEventListener('message', (e) => { if (JSON.parse(e.data).t === 'bag') at.push(Date.now()); });
      c.send({ t: 'act', x: altar.x, y: altar.y });
      const done = await c.wait((m) => m.t === 'game' && /You bind/.test(m.text), 10000);
      assert.match(done.text, /You bind 220 rune essence into 220 leaf runes/);
      const bags = c.inbox.filter((m) => m.t === 'bag').map((m) => [count(m.bag, 'rune_essence'), count(m.bag, 'leaf_rune')]);
      assert.deepEqual(bags, [[170, 50], [120, 100], [70, 150], [20, 200], [0, 220]], 'fifty at a time');
      assert.deepEqual(c.inbox.filter((m) => m.t === 'xp' && m.s === 'runecrafting').map((m) => m.gain), [250, 250, 250, 250, 100].map((n) => n * XP));
      assert.ok(at.at(-1) - at[0] >= 3 * Number(process.env.GAME_TICK_MS || 100), 'spread over ticks: ' + (at.at(-1) - at[0]) + ' ms');
      // Walking away part-way keeps the rest
      c.inbox.length = 0;
      c.send({ t: 'testGive', items: { rune_essence: 1000 } });
      await c.wait((m) => m.t === 'bag' && count(m.bag, 'rune_essence') === 1000);
      c.inbox.length = 0;
      c.send({ t: 'act', x: altar.x, y: altar.y });
      await c.wait((m) => m.t === 'bag' && count(m.bag, 'rune_essence') < 1000);
      c.send({ t: 'move', x: altar.x + (k ? 1 : -1), y: altar.y + 5 });
      const some = +(await c.wait((m) => m.t === 'game' && /You bind/.test(m.text), 5000)).text.match(/\d+/)[0];
      assert.ok(some >= 50 && some < 1000 && some % 50 === 0, 'stopped early: ' + some);
      assert.equal(count(c.bag, 'rune_essence'), 1000 - some);
    }));
    await Promise.all(two.map((c) => c.close()));
  });

  await check('Magus Corvane: two players buy summoning reagents in the port, and no summon needs rune essence', async () => {
    const { RECIPES, SHOPS, VALUE, sellPrice } = await import('../shared/game.js');
    for (const [id, r] of Object.entries(RECIPES)) if (r.station === 'obelisk') {
      assert.ok(r.in.summon_reagent && !r.in.rune_essence, id + ' takes reagents, not essence');
      assert.ok(sellPrice(id) < Object.entries(r.in).reduce((n, [k, q]) => n + VALUE[k] * q, 0), id + ' cannot be sold at a profit');
    }
    assert.deepEqual(Object.entries(SHOPS).filter(([, sh]) => sh.stock.includes('summon_reagent')).map(([k]) => k), ['reagents'], 'only Corvane sells them');
    const magus = objIn('saltmere', (o) => o.name === 'Magus Corvane'), wyrm = objIn('saltmere', (o) => o.kind === 'frostwyrm');
    assert.ok(magus && wyrm && Math.abs(wyrm.x - magus.x) <= 1 && Math.abs(wyrm.y - magus.y) <= 1, 'his wyrm is beside him');
    const two = [client(), client()];
    await Promise.all(two.map(async (c, k) => {
      await c.open();
      c.send({ t: 'auth', mode: 'register', name: 'Patron' + k, pass: 'test-pass-p' + k });
      await c.wait((m) => m.t === 'welcome');
      c.send({ t: 'testGive', items: { coins: 200 } });
      await c.wait((m) => m.t === 'bag' && count(m.bag, 'coins') >= 200);
      await goTo(c, 47, 16, 'saltmere');
      c.send({ t: 'act', x: magus.x, y: magus.y });
      await c.wait((m) => m.t === 'shopOpen' && m.shop === 'reagents', 20000);
      const coins = count(c.bag, 'coins');
      c.send({ t: 'buy', id: 'summon_reagent', n: 5 });
      await c.wait((m) => m.t === 'bag' && count(m.bag, 'summon_reagent') === 5);
      assert.equal(count(c.bag, 'coins'), coins - 5 * VALUE.summon_reagent);
    }));
    await Promise.all(two.map((c) => c.close()));
  });

  await check('summoning a sprite in the laboratory, frost-iron and pines in Frostspire, the furnace, and the ferry to the Tide altar', async () => {
    const f = client();
    await f.open();
    f.send({ t: 'auth', mode: 'register', name: 'Fin', pass: 'test-pass-f' });
    const fId = (await f.wait((m) => m.t === 'welcome')).you;
    f.send({ t: 'testHp', hp: 1000 });
    f.send({ t: 'testGive', items: { crude_pickaxe: 1, crude_axe: 1, slime_gel: 1, rune_essence: 5, summon_reagent: 1 },
      xp: { mining: 20000, woodcutting: 20000, smithing: 20000, summoning: 20000, runecrafting: 20000 } });
    await f.wait((m) => m.t === 'bag' && count(m.bag, 'slime_gel') === 1);
    // Rebuild a sprite at the summoning laboratory, then call it
    const oak = await goTo(f, 0, 16, 'oakwild');
    const stone = objIn('oakwild', (o) => o.kind === 'obelisk');
    f.send({ t: 'act', x: stone.x, y: stone.y });
    await f.wait((m) => m.t === 'makeOpen' && m.station === 'obelisk', 20000);
    f.send({ t: 'make', id: 'sprite_pouch', n: 1 });
    await f.wait((m) => m.t === 'bag' && count(m.bag, 'sprite_pouch') === 1, 10000);
    assert.equal(count(f.bag, 'summon_reagent'), 0, 'the reagent is used up');
    assert.equal(count(f.bag, 'rune_essence'), 5, 'rune essence is not');
    f.send({ t: 'summon', slot: f.bag.findIndex((s) => s && s.id === 'sprite_pouch') });
    await f.wait((m) => m.t === 'pet' && m.id === fId && m.pet === 'sprite');
    // It fights a boar alongside you
    const boar = oak.mobs.find((mb) => mb.type === 'boar');
    f.send({ t: 'attack', id: boar.id });
    await f.wait((m) => m.t === 'hit' && m.by === fId && m.pet === 'sprite', 40000);
    await f.wait((m) => m.t === 'xp' && m.s === 'summoning', 20000);
    // On to Frostspire: mine frost-iron, chop a pine
    await goTo(f, 47, 16, 'hearthvale');
    await goTo(f, 23, 0, 'emberwall');
    await goTo(f, 47, 21, 'frostspire');
    const rock = objIn('frostspire', (o) => o.type === 'frost' && o.kind === 'rock');
    f.send({ t: 'act', x: rock.x, y: rock.y });
    await f.wait((m) => m.t === 'bag' && count(m.bag, 'frost_ore') >= 2, 30000);
    const pine = objIn('frostspire', (o) => o.type === 'pine');
    f.send({ t: 'act', x: pine.x, y: pine.y });
    await f.wait((m) => m.t === 'bag' && count(m.bag, 'pine_logs') >= 1, 30000);
    // Back to town: the furnace smelts frost-iron
    await goTo(f, 0, 20, 'emberwall');
    await goTo(f, 23, 35, 'hearthvale');
    f.send({ t: 'act', x: 11, y: 13 });
    await f.wait((m) => m.t === 'bag' && count(m.bag, 'frost_bar') >= 1, 30000);
    // The ferry to Tidecall Isle, the Tide altar, and the boat back
    const ferry = objIn('hearthvale', (o) => o.act === 'ferry' && o.kind === 'folk');
    f.inbox.length = 0;
    f.send({ t: 'act', x: ferry.x, y: ferry.y });
    await f.wait((m) => m.t === 'pos' && m.tele && m.m.some(([id, x, y]) => id === fId && x === ferry.to.x && y === ferry.to.y), 30000);
    const tide = objIn('hearthvale', (o) => o.type === 'tide');
    f.send({ t: 'act', x: tide.x, y: tide.y });
    await f.wait((m) => m.t === 'bag' && count(m.bag, 'tide_rune') >= 1, 20000);
    const boat = objIn('hearthvale', (o) => o.kind === 'boat');
    f.send({ t: 'act', x: boat.x, y: boat.y });
    await f.wait((m) => m.t === 'pos' && m.tele && m.m.some(([id, x, y]) => id === fId && x === boat.to.x && y === boat.to.y), 20000);
    await f.close();
  });

  await check('stage 6: Steady Aim, shooting from range, gathering arrows, leathers, total level and ranks, with two players', async () => {
    const r = client(), t = client();
    await Promise.all([r.open(), t.open()]);
    r.send({ t: 'auth', mode: 'register', name: 'Rae', pass: 'test-pass-r' });
    t.send({ t: 'auth', mode: 'register', name: 'Tom', pass: 'test-pass-t' });
    const rId = (await r.wait((m) => m.t === 'welcome')).you;
    const tId = (await t.wait((m) => m.t === 'welcome')).you;
    r.send({ t: 'testHp', hp: 1000 }); t.send({ t: 'testHp', hp: 1000 });
    // Rae meets Fletcher Rowan, who lends a bow and arrows
    const z = await goTo(r, 0, 16, 'oakwild');
    const rowan = objIn('oakwild', (o) => o.act === 'fletcher');
    r.send({ t: 'act', x: rowan.x, y: rowan.y });
    const got = await r.wait((m) => m.t === 'bag' && count(m.bag, 'oak_shortbow') === 1 && count(m.bag, 'copper_arrows') === 40, 30000);
    assert.equal((await r.wait((m) => m.t === 'quests' && m.quests.fletch)).quests.fletch.stage, 1);
    r.send({ t: 'wear', slot: got.bag.findIndex((s) => s && s.id === 'oak_shortbow') });
    await r.wait((m) => m.t === 'gear' && m.id === rId && m.gear.weapon === 'oak_shortbow');
    r.send({ t: 'testGive', items: { copper_arrows: 200 }, xp: { ranged: 3000 } });
    // Tom arrives and sees Rae's total level on her
    const tz = await goTo(t, 0, 16, 'oakwild');
    const raeThere = tz.players.find((p) => p.id === rId);
    assert.ok(raeThere && Number.isInteger(raeThere.tl) && raeThere.tl >= 14, 'total level is shown on other players');
    // Three boars, brought down with arrows from range; Tom sees the arrows fly
    const boars = z.mobs.filter((m) => m.type === 'boar');
    for (const b of boars.slice(0, 3)) {
      r.inbox.length = 0;
      r.send({ t: 'attack', id: b.id });
      const hit = await r.wait((m) => m.t === 'hit' && m.by === rId && m.id === b.id, 30000);
      assert.equal(hit.arrow, 'copper_arrows');
      await r.wait((m) => m.t === 'mobDie' && m.id === b.id, 60000);
      await r.wait((m) => m.t === 'game' && /gather up \d+ arrow/.test(m.text), 5000);
    }
    await t.wait((m) => m.t === 'hit' && m.by === rId && m.arrow);
    assert.equal((await r.wait((m) => m.t === 'quests' && m.quests.fletch.kills === 3)).quests.fletch.kills, 3);
    r.send({ t: 'act', x: rowan.x, y: rowan.y });
    await r.wait((m) => m.t === 'quests' && m.quests.fletch.stage === 2, 30000);
    r.send({ t: 'act', x: rowan.x, y: rowan.y });
    assert.equal((await r.wait((m) => m.t === 'shopOpen', 30000)).shop, 'fletch');
    // Leathers need Ranged levels; Rae sees Tom put on his hood
    t.send({ t: 'testGive', items: { shadowscale_hood: 1, oak_shortbow: 1, copper_arrows: 50 } });
    const tb = await t.wait((m) => m.t === 'bag' && count(m.bag, 'shadowscale_hood') === 1);
    t.send({ t: 'wear', slot: tb.bag.findIndex((s) => s && s.id === 'shadowscale_hood') });
    await t.wait((m) => m.t === 'game' && /Ranged level 20/.test(m.text));
    t.send({ t: 'testGive', xp: { ranged: 20000 } });
    t.send({ t: 'wear', slot: tb.bag.findIndex((s) => s && s.id === 'shadowscale_hood') });
    await r.wait((m) => m.t === 'gear' && m.id === tId && m.gear.head === 'shadowscale_hood');
    // The leaderboard lists both, with live XP
    r.send({ t: 'ranks' });
    const rk = await r.wait((m) => m.t === 'ranks');
    const rae = rk.list.find((x) => x.name === 'Rae'), tom = rk.list.find((x) => x.name === 'Tom');
    assert.ok(rae && rae.xp.ranged > 3000 && tom && tom.xp.ranged === 20000, 'ranks carry everyone\'s XP');
    // Reef serpents in Port Saltmere: out of a blade's reach, but not an arrow's
    await goTo(t, 47, 16, 'hearthvale');
    const sz = await goTo(t, 47, 16, 'saltmere');
    const serpent = sz.mobs.find((m) => m.type === 'reef_serpent');
    t.send({ t: 'attack', id: serpent.id });
    await t.wait((m) => m.t === 'game' && /out of reach of your blade/.test(m.text));
    t.send({ t: 'wear', slot: tb.bag.findIndex((s) => s && s.id === 'oak_shortbow') });
    await t.wait((m) => m.t === 'gear' && m.id === tId && m.gear.weapon === 'oak_shortbow');
    t.send({ t: 'move', x: 42, y: 13 });
    await t.wait((m) => m.t === 'pos' && m.m.some(([id, x, y]) => id === tId && x === 42 && y === 13), 30000);
    t.send({ t: 'attack', id: serpent.id });
    const sh = await t.wait((m) => m.t === 'hit' && m.by === tId && m.id === serpent.id, 20000);
    assert.equal(sh.arrow, 'copper_arrows');
    assert.ok(sh.spec, 'an unaware monster takes a sure hit from the shadows');
    await t.wait((m) => m.t === 'hit' && m.who === 'p' && m.id === tId && m.spit, 20000);
    await Promise.all([r.close(), t.close()]);
  });

  await check('stage 6: Embers of Favour, feeding the pyres blesses you, and wisdom adds XP', async () => {
    const p = client();
    await p.open();
    p.send({ t: 'auth', mode: 'register', name: 'Pia', pass: 'test-pass-p' });
    await p.wait((m) => m.t === 'welcome');
    p.send({ t: 'testHp', hp: 1000 });
    p.send({ t: 'testGive', items: { logs: 10, oak_logs: 5, crude_axe: 1 }, xp: { pyre: 1000 } });
    await goTo(p, 23, 0, 'emberwall');
    const aunra = objIn('emberwall', (o) => o.act === 'pyre' && o.type === 'aunra');
    const vell = objIn('emberwall', (o) => o.act === 'pyre' && o.type === 'vell');
    const odran = objIn('emberwall', (o) => o.act === 'odran');
    p.send({ t: 'act', x: aunra.x, y: aunra.y });
    await p.wait((m) => m.t === 'game' && /Speak with him/.test(m.text), 30000);
    p.send({ t: 'act', x: odran.x, y: odran.y });
    await p.wait((m) => m.t === 'quests' && m.quests.pyre?.stage === 1, 30000);
    p.send({ t: 'act', x: aunra.x, y: aunra.y });
    const b1 = await p.wait((m) => m.t === 'bless' && m.bless, 30000);
    assert.equal(b1.bless.god, 'aunra');
    assert.equal(b1.bless.tier, 2, 'oak burns first and sets the strength');
    await p.wait((m) => m.t === 'quests' && m.quests.pyre.logs === 10 && m.quests.pyre.oak_logs === 5, 30000);
    p.send({ t: 'act', x: odran.x, y: odran.y });
    await p.wait((m) => m.t === 'quests' && m.quests.pyre.stage === 2, 30000);
    // Aunra's wisdom (oak strength): +10% XP on a log
    const tree = objIn('emberwall', (o) => o.kind === 'tree' && o.act === 'chop');
    p.inbox.length = 0;
    p.send({ t: 'act', x: tree.x, y: tree.y });
    const g = await p.wait((m) => m.t === 'xp' && m.s === 'woodcutting', 30000);
    assert.equal(g.gain, Math.round(6 * XP * 1.1));
    // Vell's pyre takes over the blessing
    p.send({ t: 'act', x: vell.x, y: vell.y });
    const b2 = await p.wait((m) => m.t === 'bless' && m.bless?.god === 'vell', 30000);
    assert.equal(b2.bless.tier, 1);
    await p.close();
  });

  // ---------- stage 7 (ZONE): the Ashen Reach map ----------
  await check('stage 7: the Ashen Reach map: exits, ruins chests, crater doors, and its monsters', async () => {
    const { walkable, ZONES } = await import('../shared/map.js');
    const { MONSTERS, ITEMS, RECIPES, TREES, ROCKS } = await import('../shared/game.js');
    assert.equal(ZONES.ashen, 'The Ashen Reach');
    const ash = buildMap('ashen');
    for (const x of [23, 24]) {
      const ex = ash.exits.find((e) => e.x === x && e.y === 35);
      assert.ok(ex && ex.to === 'emberwall' && ex.ty === 7, 'the south exit leads back to the Emberwall');
      assert.ok(walkable(buildMap('emberwall'), ex.tx, ex.ty));
      assert.ok(ash.objs.some((o) => o.act === 'crater' && o.x === x && o.y === 2), 'crater door');
    }
    assert.ok(walkable(ash, ash.spawn.x, ash.spawn.y));
    const chests = ash.objs.filter((o) => o.act === 'chest' && o.type === 'ruin');
    assert.equal(chests.length, 3);
    for (const c of chests) assert.ok(c.x >= 4 && c.x <= 14 && c.y >= 8 && c.y <= 16, 'chests stand in the ruins');
    const types = new Set(ash.mobs.map((m) => m.type));
    for (const t of ['ash_hound', 'drake', 'fire_demon']) { assert.ok(types.has(t) && MONSTERS[t], t); }
    for (const m of ash.mobs) assert.ok(walkable(ash, m.x, m.y), 'monsters start on open ground');
    assert.equal(MONSTERS.fire_demon.weak, 'ranged');
    const lvl = (t) => MONSTERS[t].level;
    assert.ok(lvl('ash_hound') >= 15 && lvl('fire_demon') <= 30 && lvl('ash_hound') < lvl('drake') && lvl('drake') < lvl('fire_demon'));
    // the deeper north is harder: demons live north of the drakes, drakes north of the hounds
    const avgY = (t) => { const l = ash.mobs.filter((m) => m.type === t); return l.reduce((s, m) => s + m.y, 0) / l.length; };
    assert.ok(avgY('fire_demon') < avgY('drake') && avgY('drake') < avgY('ash_hound'));
    assert.ok(ash.objs.some((o) => o.act === 'chop' && o.type === 'ashwood') && TREES.ashwood.level === 25);
    assert.ok(ash.objs.some((o) => o.act === 'mine' && o.type === 'ember') && ROCKS.ember.level === 25);
    // every ember-tier recipe makes and uses real items
    for (const [id, r] of Object.entries(RECIPES)) {
      assert.ok(ITEMS[id], id);
      for (const k of Object.keys(r.in)) assert.ok(ITEMS[k], `${id} needs ${k}`);
    }
    const gate = buildMap('emberwall').objs.filter((o) => o.act === 'gate');
    assert.equal(gate.length, 2);
    assert.ok(!buildMap('emberwall').objs.some((o) => o.label === 'Gate barred'));
  });

  await check('stage 7: the Emberwall gate warns, then lets two players into the Ashen Reach and back; smelting and smithing ember-steel', async () => {
    const z = client(), y = client();
    await Promise.all([z.open(), y.open()]);
    z.send({ t: 'auth', mode: 'register', name: 'Zed', pass: 'test-pass-z' });
    y.send({ t: 'auth', mode: 'register', name: 'Yara', pass: 'test-pass-y' });
    const zId = (await z.wait((m) => m.t === 'welcome')).you;
    const yId = (await y.wait((m) => m.t === 'welcome')).you;
    z.send({ t: 'testHp', hp: 1000 }); y.send({ t: 'testHp', hp: 1000 });
    // Smelt ember ore at the town furnace, then smith a sword at the anvil and wear it
    z.send({ t: 'testGive', items: { ember_ore: 2 }, xp: { smithing: 20000 } });
    await z.wait((m) => m.t === 'bag' && count(m.bag, 'ember_ore') === 2);
    z.send({ t: 'act', x: 11, y: 13 });
    await z.wait((m) => m.t === 'bag' && count(m.bag, 'ember_bar') === 2, 30000);
    const anvil = objIn('hearthvale', (o) => o.act === 'anvil');
    z.send({ t: 'act', x: anvil.x, y: anvil.y });
    await z.wait((m) => m.t === 'makeOpen' && m.station === 'anvil', 30000);
    z.send({ t: 'make', id: 'ember_sword', n: 1 });
    const sb = await z.wait((m) => m.t === 'bag' && count(m.bag, 'ember_sword') === 1, 10000);
    z.send({ t: 'wear', slot: sb.bag.findIndex((s) => s && s.id === 'ember_sword') });
    await z.wait((m) => m.t === 'game' && /Offense level 25/.test(m.text));
    z.send({ t: 'testGive', xp: { offense: 20000 } });
    z.send({ t: 'wear', slot: sb.bag.findIndex((s) => s && s.id === 'ember_sword') });
    await z.wait((m) => m.t === 'gear' && m.id === zId && m.gear.weapon === 'ember_sword');
    // Both walk up to the Emberwall
    await goTo(z, 23, 0, 'emberwall');
    await goTo(y, 23, 0, 'emberwall');
    // Yara, far from the gate, can't slip through by sending the message herself
    y.inbox.length = 0;
    y.send({ t: 'gate' });
    await sleep(600);
    assert.ok(!y.inbox.some((m) => m.t === 'zone'), 'the gate only opens for someone standing at it');
    // Clicking the gate brings the warning, and nothing else happens until it is confirmed
    const gate = objIn('emberwall', (o) => o.act === 'gate');
    z.inbox.length = 0;
    z.send({ t: 'act', x: gate.x, y: gate.y });
    const warn = await z.wait((m) => m.t === 'gatePrompt', 30000);
    assert.match(warn.text, /Ashen Reach/);
    assert.match(warn.text, /PvP/);
    assert.ok(!z.inbox.some((m) => m.t === 'zone'));
    z.send({ t: 'gate' });
    const za = await z.wait((m) => m.t === 'zone' && m.zone === 'ashen', 10000);
    for (const t of ['ash_hound', 'drake', 'fire_demon']) assert.ok(za.mobs.some((m) => m.type === t), `${t} in the Ashen Reach`);
    // Yara follows and sees Zed there
    y.send({ t: 'act', x: gate.x, y: gate.y });
    await y.wait((m) => m.t === 'gatePrompt', 30000);
    y.send({ t: 'gate' });
    const ya = await y.wait((m) => m.t === 'zone' && m.zone === 'ashen', 10000);
    assert.ok(ya.players.some((p) => p.id === zId), 'both players are in the Ashen Reach');
    await z.wait((m) => m.t === 'join' && m.p.id === yId);
    // The south exit leads back down to the Emberwall, just inside the gate
    const back = await goTo(z, 23, 35, 'emberwall');
    const me = back.players.find((p) => p.id === zId);
    assert.ok(me && me.x === 23 && me.y === 7);
    await Promise.all([z.close(), y.close()]);
  });

  // ---------- stage 7 (MARKET): the Port Saltmere market board ----------
  await check('stage 7: market board: list, limits, buy from a second player, offline sales, collect, cancel', async () => {
    const board = objIn('saltmere', (o) => o.act === 'market');
    assert.ok(board && board.x === 23 && board.y === 9, 'the board stands in front of the hall');
    const s = client(), u = client();
    await Promise.all([s.open(), u.open()]);
    s.send({ t: 'auth', mode: 'register', name: 'Mara', pass: 'test-pass-m' });
    await s.wait((m) => m.t === 'welcome');
    u.send({ t: 'auth', mode: 'register', name: 'Nils', pass: 'test-pass-n' });
    await u.wait((m) => m.t === 'welcome');
    s.send({ t: 'testGive', items: { oak_logs: 20, copper_sword: 1 } });
    u.send({ t: 'testGive', items: { coins: 1000 } });
    await Promise.all([goTo(s, 47, 16, 'saltmere'), goTo(u, 47, 16, 'saltmere')]);
    // Market messages away from the board do nothing
    s.send({ t: 'marketList', slot: 0, n: 1, price: 5 });
    s.send({ t: 'act', x: board.x, y: board.y });
    await s.wait((m) => m.t === 'marketOpen', 30000);
    const st0 = await s.wait((m) => m.t === 'market');
    assert.equal(st0.listings.length, 0, 'nothing listed yet');
    const slotOf = (c, id) => c.bag.findIndex((x) => x && x.id === id);
    const act = async (c, msg) => { c.send(msg); await sleep(180); };
    // Validation: bad price, coins, nonsense quantity
    s.inbox.length = 0;
    await act(s, { t: 'marketList', slot: slotOf(s, 'oak_logs'), n: 6, price: 0 });
    await s.wait((m) => m.t === 'game' && /Prices are 1 to/.test(m.text));
    await act(s, { t: 'marketList', slot: slotOf(s, 'oak_logs'), n: 6, price: 1_000_001 });
    await act(s, { t: 'marketList', slot: slotOf(s, 'oak_logs'), n: -3, price: 10 });
    await act(s, { t: 'marketList', slot: slotOf(s, 'oak_logs'), n: 1.5, price: 10 });
    assert.equal(count(s.bag, 'oak_logs'), 20, 'bad listings take nothing');
    // A real listing: the logs leave the bag
    s.inbox.length = 0;
    await act(s, { t: 'marketList', slot: slotOf(s, 'oak_logs'), n: 6, price: 15 });
    const st1 = await s.wait((m) => m.t === 'market' && m.listings.length === 1);
    const logL = st1.listings[0];
    assert.deepEqual([logL.item, logL.qty, logL.price, logL.seller, logL.mine], ['oak_logs', 6, 15, 'Mara', true]);
    assert.equal(count(s.bag, 'oak_logs'), 14);
    // Up to 10 listings each
    for (let i = 0; i < 9; i++) await act(s, { t: 'marketList', slot: slotOf(s, 'oak_logs'), n: 1, price: 100 + i });
    const st2 = await s.wait((m) => m.t === 'market' && m.listings.length === 10);
    s.inbox.length = 0;
    await act(s, { t: 'marketList', slot: slotOf(s, 'copper_sword'), n: 1, price: 50 });
    await s.wait((m) => m.t === 'game' && /at most 10 listings/.test(m.text));
    assert.equal(count(s.bag, 'copper_sword'), 1);
    assert.equal(count(s.bag, 'oak_logs'), 5);
    // Cancel the nine singles: the logs come back
    for (const l of st2.listings.filter((x) => x.qty === 1)) await act(s, { t: 'marketCancel', id: l.id });
    await s.wait((m) => m.t === 'market' && m.listings.length === 1, 5000);
    assert.equal(count(s.bag, 'oak_logs'), 14, 'cancelled listings give the items back');
    // Coins can't be listed; you can't buy your own listing
    s.send({ t: 'testGive', items: { coins: 30 } });
    await sleep(100);
    s.inbox.length = 0;
    await act(s, { t: 'marketList', slot: slotOf(s, 'coins'), n: 10, price: 1 });
    await s.wait((m) => m.t === 'game' && /can't list that/.test(m.text));
    await act(s, { t: 'marketBuy', id: logL.id, n: 1 });
    await s.wait((m) => m.t === 'game' && /your own listing/.test(m.text));
    // The seller logs out; the buyer buys while they're away
    await s.close();
    u.send({ t: 'act', x: board.x, y: board.y });
    const su = await u.wait((m) => m.t === 'market', 30000);
    const seen = su.listings.find((l) => l.id === logL.id);
    assert.ok(seen && !seen.mine && seen.seller === 'Mara', 'the buyer sees the listing');
    u.inbox.length = 0;
    await act(u, { t: 'marketBuy', id: logL.id, n: 4 });
    await u.wait((m) => m.t === 'game' && /You buy 4 oak logs from Mara for 60 coins/.test(m.text));
    assert.equal(count(u.bag, 'oak_logs'), 4);
    assert.equal(count(u.bag, 'coins'), 940);
    await act(u, { t: 'marketBuy', id: logL.id, n: 50 });   // only 2 are left
    await u.wait((m) => m.t === 'market' && !m.listings.some((l) => l.id === logL.id));
    assert.equal(count(u.bag, 'oak_logs'), 6);
    assert.equal(count(u.bag, 'coins'), 910);
    u.inbox.length = 0;
    await act(u, { t: 'marketBuy', id: logL.id, n: 1 });
    await u.wait((m) => m.t === 'game' && /listing is gone/.test(m.text));
    // (Nils lists his own logs back for a sale later, after the restart check)
    await act(u, { t: 'marketList', slot: slotOf(u, 'oak_logs'), n: 6, price: 7 });
    await u.wait((m) => m.t === 'market' && m.listings.some((l) => l.seller === 'Nils' && l.qty === 6));
    assert.equal(count(u.bag, 'oak_logs'), 0);
    await u.close();
    // Back online, the seller hears about the coins and collects them
    const s2 = client();
    await s2.open();
    s2.send({ t: 'auth', mode: 'login', name: 'Mara', pass: 'test-pass-m' });
    await s2.wait((m) => m.t === 'welcome');
    await s2.wait((m) => m.t === 'game' && /90 coins waiting/.test(m.text));
    const before = count(s2.bag, 'coins');
    s2.send({ t: 'act', x: board.x, y: board.y });
    const sm = await s2.wait((m) => m.t === 'market', 30000);
    assert.equal(sm.coins, 90);
    await act(s2, { t: 'marketCollect' });
    await s2.wait((m) => m.t === 'market' && m.coins === 0);
    assert.equal(count(s2.bag, 'coins'), before + 90);
    s2.inbox.length = 0;
    await act(s2, { t: 'marketCollect' });
    await s2.wait((m) => m.t === 'game' && /No coins are waiting/.test(m.text));
    // Walking away closes the board
    s2.send({ t: 'move', x: 23, y: 14 });
    await s2.wait((m) => m.t === 'marketClose');
    await s2.close();
  });

  // ---------- stage 7 (WYRM): Embers of the Wyrm and the Cinder Wyrm ----------
  await check('stage 7: Embers of the Wyrm: captain, noble map, ward gated by Runecrafting, three seals, crater door, and two players fell the wyrm', async () => {
    const w = client(), v = client();
    await Promise.all([w.open(), v.open()]);
    w.send({ t: 'auth', mode: 'register', name: 'Wyn', pass: 'test-pass-w' });
    const wId = (await w.wait((m) => m.t === 'welcome')).you;
    v.send({ t: 'auth', mode: 'register', name: 'Vic', pass: 'test-pass-v' });
    const vId = (await v.wait((m) => m.t === 'welcome')).you;
    w.send({ t: 'testHp', hp: 1000 });
    v.send({ t: 'testHp', hp: 1000 });
    // 1. The captain starts it; the noble needs Thieving 18 and, on the quest, gives up the old map
    await goTo(w, 47, 16, 'saltmere');
    const captain = objIn('saltmere', (o) => o.act === 'captain');
    const noble = objIn('saltmere', (o) => o.act === 'thieve' && o.type === 'noble');
    assert.ok(captain && noble, 'captain and noble stand in Port Saltmere');
    w.send({ t: 'act', x: noble.x, y: noble.y });
    await w.wait((m) => m.t === 'game' && /Thieving level 18/.test(m.text), 20000);
    w.send({ t: 'act', x: captain.x, y: captain.y });
    await w.wait((m) => m.t === 'quests' && m.quests.wyrm?.stage === 1, 20000);
    w.send({ t: 'testGive', xp: { thieving: 20000 } });
    w.send({ t: 'act', x: noble.x, y: noble.y });
    await w.wait((m) => m.t === 'quests' && m.quests.wyrm?.stage === 2, 20000);
    assert.equal(count(w.bag, 'wyrm_map'), 1, 'the old map is in the bag');
    // 2. The ward: Smithing 15 alone isn't enough, it needs Runecrafting 18 too
    w.send({ t: 'testGive', items: { frost_bar: 2, frost_rune: 10 }, xp: { smithing: 20000 } });
    await goTo(w, 0, 16, 'hearthvale');
    const anvil = MAP.objs.find((o) => o.act === 'anvil');
    w.send({ t: 'act', x: anvil.x, y: anvil.y });
    await w.wait((m) => m.t === 'makeOpen', 20000);
    w.send({ t: 'make', id: 'frost_ward', n: 1 });
    await w.wait((m) => m.t === 'game' && /Runecrafting level 18/.test(m.text));
    w.send({ t: 'testGive', xp: { runecrafting: 20000 } });
    w.send({ t: 'make', id: 'frost_ward', n: 1 });
    await w.wait((m) => m.t === 'quests' && m.quests.wyrm?.stage === 3, 10000);
    await w.wait((m) => m.t === 'bag' && count(m.bag, 'frost_ward') === 1, 5000);   // the ward is made
    // 3. The seals: a ruin chest (Thieving 25), a drake and a fire demon in the Ashen Reach
    w.send({ t: 'wyrmTest', go: { zone: 'ashen', x: 9, y: 12 } });
    await w.wait((m) => m.t === 'zone' && m.zone === 'ashen');
    const chest = objIn('ashen', (o) => o.act === 'chest');
    w.inbox.length = 0;
    w.send({ t: 'act', x: chest.x, y: chest.y });
    await w.wait((m) => m.t === 'game' && /lock clicks open/.test(m.text), 20000);
    assert.equal(count(w.bag, 'seal_chest'), 1, 'ruin seal from the chest');
    assert.ok(count(w.bag, 'coins') > 0, 'coins from the chest');
    await w.wait((m) => m.t === 'node' && m.down);
    await sleep(800);
    w.send({ t: 'act', x: chest.x, y: chest.y });
    await w.wait((m) => m.t === 'game' && /hangs open/.test(m.text), 20000);
    for (const [type, seal] of [['drake', 'seal_drake'], ['fire_demon', 'seal_demon']]) {
      w.inbox.length = 0;
      w.send({ t: 'wyrmTest', near: type, hp: 1 });
      const { mob } = await w.wait((m) => m.t === 'wyrmTest');
      w.send({ t: 'attack', id: mob.id });
      await w.wait((m) => m.t === 'mobDie' && m.id === mob.id, 20000);
      await w.wait((m) => m.t === 'bag' && count(m.bag, seal) === 1);
    }
    // 4. The crater door takes the seals and opens into the lair; Vic (already through it) follows
    w.inbox.length = 0;
    const door = objIn('ashen', (o) => o.act === 'crater');
    w.send({ t: 'act', x: door.x, y: door.y });
    await w.wait((m) => m.t === 'zone' && m.zone === 'lair', 30000);
    const q4 = await w.wait((m) => m.t === 'quests' && m.quests.wyrm?.stage === 4);
    assert.ok(q4);
    assert.ok(!['seal_drake', 'seal_demon', 'seal_chest'].some((id) => count(w.bag, id)), 'the door took the seals');
    v.send({ t: 'wyrmTest', stage: 4, go: { zone: 'lair', x: 23, y: 30 } });
    const vz = await v.wait((m) => m.t === 'zone' && m.zone === 'lair');
    assert.ok(vz.players.some((p) => p.id === wId), 'Vic sees Wyn in the lair');
    const wyrmMob = vz.mobs.find((m) => m.type === 'cinder_wyrm');
    assert.ok(wyrmMob && wyrmMob.max >= 500, 'the Cinder Wyrm waits in its lair');
    // The fight, in its last phase: fire breath (halved by Wyn's ward) and ember whelps
    v.send({ t: 'wyrmTest', near: 'cinder_wyrm' });
    w.send({ t: 'wyrmTest', near: 'cinder_wyrm', hp: 200 });
    await w.wait((m) => m.t === 'wyrmTest');
    w.send({ t: 'attack', id: wyrmMob.id });
    v.send({ t: 'attack', id: wyrmMob.id });
    await v.wait((m) => m.t === 'mobSpawn' && m.m.type === 'ember_whelp', 20000);
    const burnW = await w.wait((m) => m.t === 'hit' && m.who === 'p' && m.id === wId && m.fire, 20000);
    const burnV = await v.wait((m) => m.t === 'hit' && m.who === 'p' && m.id === vId && m.fire, 20000);
    assert.ok(burnW.dmg >= 4 && burnW.dmg <= 8, `the ward halves the breath (${burnW.dmg})`);
    assert.ok(burnV.dmg >= 8 && burnV.dmg <= 16, `no ward, full breath (${burnV.dmg})`);
    // It falls: loot for both, an announcement for everyone, and the quest is done
    w.send({ t: 'wyrmTest', near: 'cinder_wyrm', hp: 1 });
    w.send({ t: 'attack', id: wyrmMob.id });
    await v.wait((m) => m.t === 'mobDie' && m.id === wyrmMob.id, 20000);
    await v.wait((m) => m.t === 'sys' && /Cinder Wyrm has fallen to/.test(m.text));
    await w.wait((m) => m.t === 'quests' && m.quests.wyrm?.stage === 5);
    await w.wait((m) => m.t === 'bag' && count(m.bag, 'wyrmscale_blade') === 1);
    await v.wait((m) => m.t === 'bag' && count(m.bag, 'wyrmscale_helm') === 1);
    await Promise.all([w.close(), v.close()]);
  });

  await check('chat reaches everyone, cleaned and capped', async () => {
    b.send({ t: 'chat', text: 'hello\u0007 <i>world</i> ' + 'x'.repeat(300) });
    const m = await a.wait((m) => m.t === 'chat' && m.id === bId);
    assert.ok(m.text.startsWith('hello <i>world</i>'));
    assert.equal(m.text.length, 120);
  });

  await check('position is saved and restored after reconnecting', async () => {
    const before = a.inbox.filter((m) => m.t === 'pos').flatMap((m) => m.m).filter(([id]) => id === aId).at(-1)
      || b.inbox.filter((m) => m.t === 'pos').flatMap((m) => m.m).filter(([id]) => id === aId).at(-1);
    await a.close();
    await b.wait((m) => m.t === 'leave' && m.id === aId);
    const a2 = client();
    await a2.open();
    a2.send({ t: 'auth', mode: 'login', name: 'alice', pass: 'test-pass-a' });
    const w = await a2.wait((m) => m.t === 'welcome');
    const meNow = w.players.find((p) => p.id === w.you);
    assert.deepEqual([meNow.x, meNow.y], [before[1], before[2]]);
    assert.ok(count(w.bag, 'coins') >= 25, 'bag kept (quest coins plus slime drops)');
    assert.ok(w.xp.woodcutting >= 68, 'XP kept');
    assert.equal(w.quests.fresh.stage, 2, 'quest kept');
    assert.equal(w.gear.head, 'copper_helmet', 'gear kept');
    assert.ok(w.hp > 0 && w.hp <= w.maxHp, 'health kept');
    assert.ok(w.mobs.length >= 5, 'sees the slimes');
    assert.ok(count(w.bag, 'copper_axe') === 1, 'copper axe kept');
    await a2.close();
  });

  // ---------- stage 7 (agent PVP): open PvP, harsh death piles, logging out mid-fight, duels ----------
  {
    const v = client(), r = client();
    await Promise.all([v.open(), r.open()]);
    v.send({ t: 'auth', mode: 'register', name: 'Vex', pass: 'test-pass-v' });
    const wv = await v.wait((m) => m.t === 'welcome');
    r.send({ t: 'auth', mode: 'register', name: 'Wren', pass: 'test-pass-w' });
    const wr = await r.wait((m) => m.t === 'welcome');
    const vId = wv.you;
    let rId = wr.you;
    const slotOf = (c, id) => c.bag.findIndex((s) => s && s.id === id);

    await check('stage 7: players can never hurt each other in Hearthvale', async () => {
      v.send({ t: 'testGo', zone: 'hearthvale', x: 20, y: 20 });
      r.send({ t: 'testGo', zone: 'hearthvale', x: 21, y: 20 });
      await sleep(300);
      v.inbox.length = 0;
      v.send({ t: 'attackP', id: rId });
      await v.wait((m) => m.t === 'game' && /safe here/.test(m.text));
      await sleep(1500);
      assert.ok(!v.inbox.some((m) => m.t === 'hit' && m.byP), 'no player hits outside PvP areas');
    });

    await check('stage 7: two players fight in the Ashen Reach; harsh death drops bag and gear, owner-locked', async () => {
      r.send({ t: 'testGive', items: { copper_helmet: 1, logs: 3 } });
      await sleep(200);
      r.send({ t: 'wear', slot: slotOf(r, 'copper_helmet') });
      await r.wait((m) => m.t === 'gear' && m.id === rId && m.gear.head === 'copper_helmet');
      v.send({ t: 'testHp', hp: 1000 }); r.send({ t: 'testHp', hp: 1000 });
      v.send({ t: 'testGo', zone: 'ashen', x: 23, y: 33 });
      r.send({ t: 'testGo', zone: 'ashen', x: 24, y: 33 });
      await v.wait((m) => m.t === 'pvpZone' && m.on);
      v.inbox.length = 0; r.inbox.length = 0;
      v.send({ t: 'attackP', id: rId });   // still inside the 3 s arrival grace
      await v.wait((m) => m.t === 'game' && /only just arrived/.test(m.text));
      await sleep(3300);
      r.send({ t: 'testHp', hp: 2, calm: true });
      v.send({ t: 'attackP', id: rId });
      const hit = await v.wait((m) => m.t === 'hit' && m.byP && m.id === rId && m.by === vId);
      assert.ok(hit.dmg > 0);
      await v.wait((m) => m.t === 'xp' && m.s === 'offense');
      const died = await r.wait((m) => m.t === 'died', 6000);
      assert.match(died.text, /slain by Vex/);
      assert.match(died.text, /Everything you carried and wore/);
      await v.wait((m) => m.t === 'sys' && /Wren was slain by Vex/.test(m.text));
      await r.wait((m) => m.t === 'bag' && count(m.bag, 'logs') === 0, 5000);   // bag emptied
      await r.wait((m) => m.t === 'gear' && m.id === rId && !m.gear.head);
      const pile = (await v.wait((m) => m.t === 'grave' && m.g.owner === 'Wren')).g;
      assert.equal(pile.pile, true);
      assert.equal(pile.open, false);
      v.send({ t: 'grave', id: pile.id });
      await v.wait((m) => m.t === 'game' && /Only Wren can take/.test(m.text));
      await v.wait((m) => m.t === 'grave' && m.g.id === pile.id && m.g.open, 5000);
      v.send({ t: 'grave', id: pile.id });
      await v.wait((m) => m.t === 'graveGone' && m.id === pile.id);
      assert.equal(count(v.bag, 'copper_helmet'), 1, 'the killer looted the helmet');
      assert.equal(count(v.bag, 'logs'), 3, 'and the logs');
    });

    await check('stage 7: logging out mid-fight leaves the body in the Ashen Reach for 10 s', async () => {
      r.send({ t: 'testHp', hp: 1000 });
      r.send({ t: 'testGo', zone: 'ashen', x: 24, y: 33 });
      await sleep(3500);
      v.inbox.length = 0;
      v.send({ t: 'attackP', id: rId });
      await v.wait((m) => m.t === 'hit' && m.byP && m.id === rId);
      v.send({ t: 'move', x: 23, y: 33 });   // stop fighting
      await r.close();
      await v.wait((m) => m.t === 'sys' && /slip away/.test(m.text));
      await sleep(4000);
      assert.ok(!v.inbox.some((m) => m.t === 'leave' && m.id === rId), 'still there after 4 s');
      await v.wait((m) => m.t === 'leave' && m.id === rId, 9000);
    });

    const r2 = client();
    await r2.open();
    await check('stage 7: a duel in the Saltmere arena: the loser keeps everything', async () => {
      r2.send({ t: 'auth', mode: 'login', name: 'Wren', pass: 'test-pass-w' });
      rId = (await r2.wait((m) => m.t === 'welcome')).you;
      r2.send({ t: 'testGive', items: { logs: 5 } });
      v.send({ t: 'testGo', zone: 'saltmere', x: 27, y: 31 });
      r2.send({ t: 'testGo', zone: 'saltmere', x: 28, y: 31 });
      await sleep(400);
      v.send({ t: 'duel', id: rId });
      const ask = await r2.wait((m) => m.t === 'duelAsk');
      assert.equal(ask.name, 'Vex');
      r2.send({ t: 'duelAccept', id: ask.id });
      await r2.wait((m) => m.t === 'duel' && m.on);
      await v.wait((m) => m.t === 'duel' && m.on);
      r2.send({ t: 'testHp', hp: 2 });
      v.send({ t: 'attackP', id: rId });
      await v.wait((m) => m.t === 'sys' && /Vex has won a duel against Wren/.test(m.text), 8000);
      await r2.wait((m) => m.t === 'duel' && !m.on);
      assert.ok(!r2.inbox.some((m) => m.t === 'died'), 'nobody dies in a duel');
      const st = r2.inbox.filter((m) => m.t === 'stats').at(-1);
      assert.equal(st.hp, st.maxHp, 'back to full health');
      assert.equal(count(r2.bag, 'logs'), 5, 'nothing lost');
      const pos = r2.inbox.filter((m) => m.t === 'pos' && m.tele && m.m.some(([id]) => id === rId)).at(-1);
      const [, x] = pos.m.find(([id]) => id === rId);
      assert.ok(x < 30, 'outside the arena');
    });
    await check('stage 7: walking out through the gate gives up the duel', async () => {
      await sleep(3200);   // the challenge cooldown
      v.send({ t: 'duel', id: rId });
      const ask = await r2.wait((m) => m.t === 'duelAsk' && r2.inbox.filter((x) => x.t === 'duelAsk').length >= 2);
      r2.send({ t: 'duelAccept', id: ask.id });
      await v.wait((m) => m.t === 'duel' && m.on && v.inbox.filter((x) => x.t === 'duel' && x.on).length >= 2);
      r2.send({ t: 'act', x: 30, y: 30 });   // the arena gate
      await v.wait((m) => m.t === 'sys' && /Vex has won a duel against Wren \(Wren walked out\)/.test(m.text), 6000);
    });
    await v.close(); await r2.close();
  }

  // ---------- stage 8: parties, the Hearth Board, the Deeps, charms, mastery ----------
  {
    const { JOBS } = await import('../shared/game.js');
    const p1 = client(), p2 = client(), p3 = client();
    await Promise.all([p1.open(), p2.open(), p3.open()]);
    const reg = async (c, name) => { c.send({ t: 'auth', mode: 'register', name, pass: 'test-pass-' + name.toLowerCase() }); return (await c.wait((m) => m.t === 'welcome')).you; };
    const id1 = await reg(p1, 'Juno'), id2 = await reg(p2, 'Kit'), id3 = await reg(p3, 'Lark');
    const slotOf = (c, id) => c.bag.findIndex((s) => s && s.id === id);
    for (const c of [p1, p2, p3]) c.send({ t: 'testHp', hp: 1000 });

    await check('stage 8: party invite, join, party chat and the party list', async () => {
      p1.send({ t: 'partyInvite', id: id2 });
      const ask = await p2.wait((m) => m.t === 'partyAsk');
      assert.equal(ask.name, 'Juno');
      p2.send({ t: 'partyAccept', id: id1 });
      const st = await p1.wait((m) => m.t === 'party' && m.members.length === 2);
      assert.deepEqual(st.members.map((x) => x.name).sort(), ['Juno', 'Kit']);
      assert.ok(st.members.every((x) => x.zone && x.max > 0), 'members carry zone and health');
      await sleep(800);
      p1.send({ t: 'chat', text: '/p meet at the board' });
      const pc = await p2.wait((m) => m.t === 'chat' && m.party);
      assert.equal(pc.text, 'meet at the board');
      await sleep(500);
      assert.ok(!p3.inbox.some((m) => m.t === 'chat' && m.text === 'meet at the board'), 'outsiders do not hear party chat');
      // Lark can't be invited by Kit (not the leader); Juno can't invite someone already in the party
      p2.send({ t: 'partyInvite', id: id3 });
      await p2.wait((m) => m.t === 'game' && /Only the party leader/.test(m.text));
    });

    await check('stage 8: party members never hurt each other in the Ashen Reach', async () => {
      p1.send({ t: 'testGo', zone: 'ashen', x: 23, y: 30 });
      p2.send({ t: 'testGo', zone: 'ashen', x: 24, y: 30 });
      await sleep(3600);
      p1.inbox.length = 0;
      p1.send({ t: 'attackP', id: id2 });
      await p1.wait((m) => m.t === 'game' && /is in your party/.test(m.text));
      p1.send({ t: 'testGo', zone: 'hearthvale', x: 30, y: 22 });
      p2.send({ t: 'testGo', zone: 'hearthvale', x: 31, y: 22 });
      await sleep(400);
    });

    await check('stage 8: party kills share XP, and drops go to whoever did the most damage', async () => {
      // Kit hurts a slime a lot, then Juno lands the last hit: the slime gel goes to Kit
      p2.send({ t: 'wyrmTest', near: 'slime', hp: 400 });
      await p2.wait((m) => m.t === 'wyrmTest');
      const mob = p2.inbox.find((m) => m.t === 'wyrmTest').mob;
      p2.send({ t: 'attack', id: mob.id });
      await p2.wait((m) => m.t === 'hit' && m.by === id2 && m.dmg > 0);
      await sleep(1200);
      await sleep(1000);
      const kitAt = p2.inbox.filter((m) => m.t === 'pos' && m.tele).flatMap((m) => m.m).filter(([id]) => id === id2).at(-1);
      p2.send({ t: 'move', x: kitAt[1], y: kitAt[2] });   // stand still: stop hitting
      p1.send({ t: 'wyrmTest', near: 'slime', hp: 1 });
      await p1.wait((m) => m.t === 'wyrmTest');
      const mob1 = p1.inbox.find((m) => m.t === 'wyrmTest').mob;
      assert.equal(mob1.id, mob.id, 'the same slime');
      p1.inbox.length = 0; p2.inbox.length = 0;
      const gelBefore = count(p2.bag, 'slime_gel');
      p1.send({ t: 'attack', id: mob.id });
      await p1.wait((m) => m.t === 'game' && /Kit did the most damage and takes the loot/.test(m.text), 6000);
      await p2.wait((m) => m.t === 'game' && /You did the most damage/.test(m.text));
      await sleep(300);
      assert.equal(count(p2.bag, 'slime_gel'), gelBefore + 1, 'Kit got the slime gel');
      // both got the party share of XP
      assert.ok(p2.inbox.some((m) => m.t === 'xp' && m.s === 'offense'), 'Kit got a share of XP');
    });

    await check('stage 8: the Hearth Board deals three jobs, pays coins and tokens, and the bonus for all three', async () => {
      p1.inbox.length = 0;
      p1.send({ t: 'testGo', zone: 'hearthvale', x: 26, y: 13 });
      await sleep(300);
      p1.send({ t: 'act', x: 27, y: 13 });
      const b = await p1.wait((m) => m.t === 'board' && m.open, 6000);
      assert.equal(b.jobs.length, 3);
      assert.equal(b.reset, 'midnight');
      assert.ok(b.jobs.every((j) => j.n > 0 && j.coins > 0 && j.tokens > 0 && /\w/.test(j.text)));
      // Pin three known jobs the test can finish: kill a slime, chop logs, smelt a copper bar
      const slime = JOBS.findIndex((j) => j.kind === 'kill' && j.key === 'slime');
      const logs = JOBS.findIndex((j) => j.key === 'logs');
      const bars = JOBS.findIndex((j) => j.key === 'copper_bar');
      p1.send({ t: 'testBoard', jobs: [[slime, 1], [logs, 1], [bars, 1]], tokens: 0 });
      await p1.wait((m) => m.t === 'board' && m.jobs[0].n === 1 && m.tokens === 0);
      p1.send({ t: 'testGive', items: { crude_axe: 1, copper_ore: 1 } });
      p1.send({ t: 'wyrmTest', near: 'slime', hp: 1 });
      const w1 = await p1.wait((m) => m.t === 'wyrmTest' && m.mob.type === 'slime' && m.mob.hp === 1);
      p1.send({ t: 'attack', id: w1.mob.id });
      await p1.wait((m) => m.t === 'game' && /Job done: Defeat 1 slime\. The Hearth Board pays \d+ coins and 1 Hearth token/.test(m.text), 6000);
      p1.send({ t: 'act', x: plainTree.x, y: plainTree.y });
      await p1.wait((m) => m.t === 'game' && /Job done: Chop 1 logs/.test(m.text), 20000);
      const furnace = MAP.objs.find((o) => o.act === 'furnace');
      p1.send({ t: 'act', x: furnace.x, y: furnace.y });
      const last = await p1.wait((m) => m.t === 'game' && /Job done: Smelt 1 copper bar/.test(m.text), 20000);
      assert.match(last.text, /All of today's jobs are done: 2 bonus tokens/);
      const fin = await p1.wait((m) => m.t === 'board' && m.jobs.every((j) => j.paid));
      assert.equal(fin.tokens, 1 + 1 + 1 + 2);
    });

    await check('stage 8: tokens buy dyes and titles; others see what you wear; it is saved', async () => {
      p1.send({ t: 'testBoard', tokens: 20 });
      p1.send({ t: 'testGo', zone: 'hearthvale', x: 26, y: 13 });
      await sleep(300);
      p1.send({ t: 'act', x: 27, y: 13 });
      await p1.wait((m) => m.t === 'board' && m.open && m.tokens === 20, 6000);
      p1.inbox.length = 0;
      p1.send({ t: 'boardBuy', id: 'dye_crimson' });
      const after = await p1.wait((m) => m.t === 'board' && m.owned.includes('dye_crimson'));
      assert.equal(after.tokens, 15);
      p1.send({ t: 'boardBuy', id: 'fol_fox' });
      const after2 = await p1.wait((m) => m.t === 'board' && m.owned.includes('fol_fox'));
      assert.equal(after2.tokens, 0);
      p1.send({ t: 'boardBuy', id: 'title_friend' });
      await p1.wait((m) => m.t === 'game' && /costs 4 Hearth tokens\. You have 0/.test(m.text));
      p2.inbox.length = 0;
      p1.send({ t: 'cosmetic', kind: 'dye', id: 'dye_crimson' });
      const seen = await p2.wait((m) => m.t === 'cos' && m.id === id1);
      assert.equal(seen.cos.dye, 'dye_crimson');
      p1.send({ t: 'cosmetic', kind: 'dye', id: 'dye_frost' });   // not owned: refused
      p1.send({ t: 'cosmetic', kind: 'title', id: 'title_lamp' });   // not owned: refused
      await sleep(400);
      assert.ok(!p2.inbox.some((m) => m.t === 'cos' && (m.cos.dye === 'dye_frost' || m.cos.title === 'title_lamp')));
      // Log out and back in: still owned and worn
      await p1.close();
      const again = client();
      await again.open();
      again.send({ t: 'auth', mode: 'login', name: 'Juno', pass: 'test-pass-juno' });
      const wb = await again.wait((m) => m.t === 'welcome');
      const me1 = wb.players.find((x) => x.name === 'Juno');
      assert.equal(me1.cos.dye, 'dye_crimson');
      const bs = await again.wait((m) => m.t === 'board');
      assert.ok(bs.owned.includes('dye_crimson') && bs.owned.includes('fol_fox'));
      Object.assign(p1, again);   // carry on with the new connection as Juno
    });

    await check('stage 8: mastery: XP counts past 30, stars every 50,000, and the level-30 title can be worn', async () => {
      const { XP_TABLE } = await import('../shared/game.js');
      p3.send({ t: 'testGive', items: { crude_axe: 1 }, xp: { woodcutting: XP_TABLE[30] + 50000 - 1 } });
      p3.send({ t: 'testGo', zone: 'hearthvale', x: 22, y: 18 });
      await sleep(300);
      p3.inbox.length = 0;
      p3.send({ t: 'act', x: plainTree.x, y: plainTree.y });
      const star = await p3.wait((m) => m.t === 'star' && m.s === 'woodcutting', 20000);
      assert.equal(star.stars, 1);
      await p2.wait((m) => m.t === 'sys' && /Lark earned mastery star 1 in Woodcutting/.test(m.text));
      p3.send({ t: 'move', x: 22, y: 18 });
      p2.inbox.length = 0;
      p3.send({ t: 'cosmetic', kind: 'title', id: 'm_woodcutting' });
      const c = await p3.wait((m) => m.t === 'board' && m.title === 'm_woodcutting');
      assert.ok(c);
      p3.send({ t: 'cosmetic', kind: 'title', id: 'm_mining' });   // not level 30 in Mining: refused
      await sleep(400);
      assert.ok(!p3.inbox.some((m) => m.t === 'board' && m.title === 'm_mining'));
    });

    await check('stage 8: the Copperdeep tunnel mouth opens onto the Deeps; glowcaps and deep crystal', async () => {
      p3.send({ t: 'testGo', zone: 'copperdeep', x: 7, y: 17 });
      await sleep(300);
      p3.inbox.length = 0;
      p3.send({ t: 'act', x: 4, y: 15 });
      await p3.wait((m) => m.t === 'zone' && m.zone === 'deeps1', 8000);
      const cap = objIn('deeps1', (o) => o.act === 'pick');
      p3.send({ t: 'act', x: cap.x, y: cap.y });
      await p3.wait((m) => m.t === 'game' && /You pick \d+ glowcaps?/.test(m.text), 20000);
      assert.ok(count(p3.bag, 'glowcap') >= 2);
      p3.send({ t: 'act', x: cap.x, y: cap.y });
      await p3.wait((m) => m.t === 'game' && /Only tiny buttons/.test(m.text), 6000);
      // Down the west tunnel to the second floor, then mine deep crystal (Mining 28)
      const ex = buildMap('deeps1').exits.find((e) => e.to === 'deeps2' && e.y === 17);
      await goTo(p3, ex.x, ex.y, 'deeps2');
      const rock = objIn('deeps2', (o) => o.type === 'deepcrystal');
      p3.send({ t: 'testGive', items: { crude_pickaxe: 1 } });
      p3.send({ t: 'act', x: rock.x, y: rock.y });
      await p3.wait((m) => m.t === 'game' && /Mining level 28/.test(m.text), 20000);
      p3.send({ t: 'testGive', xp: { mining: 19000 } });
      await sleep(200);
      p3.send({ t: 'act', x: rock.x, y: rock.y });
      await p3.wait((m) => m.t === 'game' && /You mine some deep crystal/.test(m.text), 20000);
      p3.send({ t: 'move', x: rock.x, y: rock.y + 2 });
    });

    await check('stage 8: the Gloam Warden pulses, falls, gives charms, and charms go in the charm slot', async () => {
      // Lark joins the party first: the Deeps are private, so only party members share a copy
      p1.send({ t: 'partyInvite', id: id3 });
      const ask3 = await p3.wait((m) => m.t === 'partyAsk');   // Juno logged in again earlier, so use the id from the ask
      p3.send({ t: 'partyAccept', id: ask3.id });
      await p1.wait((m) => m.t === 'party' && m.members.length === 3);
      p3.send({ t: 'testHp', hp: 1000 });
      p2.send({ t: 'testHp', hp: 1000 });
      p3.send({ t: 'testGo', zone: 'deeps3', x: 44, y: 17 });
      p2.send({ t: 'testGo', zone: 'deeps3', x: 44, y: 18 });
      await sleep(400);
      p3.inbox.length = 0; p2.inbox.length = 0;
      p3.send({ t: 'wyrmTest', near: 'gloam_warden', hp: 500 });
      const wt = await p3.wait((m) => m.t === 'wyrmTest' && m.mob.type === 'gloam_warden');
      p2.send({ t: 'wyrmTest', near: 'gloam_warden', hp: 500 });
      p3.send({ t: 'attack', id: wt.mob.id });
      p2.send({ t: 'attack', id: wt.mob.id });
      await p3.wait((m) => m.t === 'pulse', 9000);
      await p3.wait((m) => m.t === 'hit' && m.who === 'p' && m.id === id3 && m.gloam);
      p3.send({ t: 'wyrmTest', near: 'gloam_warden', hp: 1 });
      await p3.wait((m) => m.t === 'sys' && /The Gloam Warden has fallen to/.test(m.text), 8000);
      await sleep(300);
      const charm = ['charm_root', 'charm_keen', 'charm_cinder'].find((id) => count(p3.bag, id));
      assert.ok(charm, 'Lark got a charm');
      assert.ok(['charm_root', 'charm_keen', 'charm_cinder'].some((id) => count(p2.bag, id)), 'Kit, close by, got one too');
      p3.send({ t: 'wear', slot: slotOf(p3, charm) });
      await p3.wait((m) => m.t === 'gear' && m.id === id3 && m.gear.charm === charm);
    });

    await check('stage 8: the Deeps are private: each party gets its own copy, and outsiders get their own', async () => {
      p3.send({ t: 'partyLeave' });
      await p3.wait((m) => m.t === 'game' && /You leave the party/.test(m.text));
      p3.inbox.length = 0; p2.inbox.length = 0; p1.inbox.length = 0;
      p3.send({ t: 'testGo', zone: 'deeps1', x: 44, y: 17 });
      const z3 = await p3.wait((m) => m.t === 'zone' && m.zone === 'deeps1');
      await sleep(300);
      p2.send({ t: 'testGo', zone: 'deeps1', x: 44, y: 18 });
      const z2 = await p2.wait((m) => m.t === 'zone' && m.zone === 'deeps1');
      assert.ok(!z2.players.some((q) => q.id === id3), 'Lark, out of the party, is in another copy');
      const ids3 = new Set(z3.mobs.map((m) => m.id));
      assert.ok(z2.mobs.length && z2.mobs.every((m) => !ids3.has(m.id)), 'each copy has its own monsters');
      p1.send({ t: 'testGo', zone: 'deeps1', x: 43, y: 17 });
      const z1 = await p1.wait((m) => m.t === 'zone' && m.zone === 'deeps1');
      assert.ok(z1.players.some((q) => q.id === id2), 'Juno joins Kit in the party copy');
      await sleep(500);
      assert.ok(!p3.inbox.some((m) => m.t === 'join'), 'Lark never sees them arrive');
      p1.send({ t: 'testGo', zone: 'hearthvale', x: 30, y: 22 });
      p2.send({ t: 'testGo', zone: 'hearthvale', x: 31, y: 22 });
      p3.send({ t: 'testGo', zone: 'hearthvale', x: 32, y: 22 });
      await sleep(400);
    });

    await check('stage 8: leaving a party breaks up a party of two; the music sampler is served, and every area has a tune', async () => {
      p2.send({ t: 'partyLeave' });
      await p2.wait((m) => m.t === 'game' && /You leave the party/.test(m.text));
      await p1.wait((m) => m.t === 'party' && m.members.length === 0, 6000);
      const r = await fetch(`http://127.0.0.1:${PORT}/music-demo.html`);
      assert.equal(r.status, 200);
      const r2 = await fetch(`http://127.0.0.1:${PORT}/music.js`);
      assert.equal(r2.status, 200);
      // Music in the game: each area maps to a tune that exists
      const mu = await import(new URL('../public/music.js', import.meta.url));
      assert.equal(mu.tuneFor('deeps2'), 'deeps');
      assert.equal(mu.tuneFor('lair'), 'ashen');
      assert.equal(mu.tuneFor('hearthvale'), 'town');
      for (const z of Object.keys((await import('../shared/map.js')).ZONES)) assert.ok(mu.TUNES[mu.tuneFor(z)], 'a tune for ' + z);
    });
    await Promise.all([p1.close(), p2.close(), p3.close()]);
  }

  await check('the side panel can be hidden (bag button and B key), and the hero is the Knight', async () => {
    const js = await (await fetch(`http://127.0.0.1:${PORT}/client.js`)).text();
    assert.match(js, /function setPanel\(open\)/);
    assert.match(js, /e\.key === 'b' \|\| e\.key === 'B'\) setPanel\(!panelOpen\)/);
    assert.match(js, /function showTab\(name\) \{\n  setPanel\(true\);/, 'opening a tab brings the panel back');
    const css = await (await fetch(`http://127.0.0.1:${PORT}/style.css`)).text();
    assert.match(css, /#panel\[hidden\] \{ display: none; \}/);
    const hero = await (await fetch(`http://127.0.0.1:${PORT}/hero.js`)).text();
    assert.match(hero, /export let HERO_BUILD = 'k1'/);
    assert.match(hero, /k1: \{ view: 'front', cel: true/);
  });

  await check('the minimap and world map: bubbles beside the minimap, buttons in the bottom-right corner, a steady side panel', async () => {
    const { ZONES } = await import('../shared/map.js');
    const get = async (f) => (await fetch(`http://127.0.0.1:${PORT}/${f}`)).text();
    const html = await get('index.html'), js = await get('client.js'), css = await get('style.css'), wm = await get('worldmap.js'), mm = await get('minimap.js');
    // The minimap sits in the top-right with the health and special bubbles and the map button beside it
    assert.match(html, /<div id="hud">\s*<div id="orbs">[\s\S]*class="orb hp"[\s\S]*class="orb sp"[\s\S]*id="mapbtn"[\s\S]*<div id="minimap"><canvas id="minicv"/);
    assert.match(html, /<div id="corner"><\/div>/);
    assert.match(mm, /export function zoneImage\(m/); assert.match(mm, /export function drawMinimap\(/);
    assert.match(js, /paintMinimap\(now\)/, 'the minimap is drawn every frame or so');
    assert.match(js, /minicv\.addEventListener\('mousedown'[\s\S]{0,400}send\(\{ t: 'move'/, 'clicking the minimap walks you there');
    assert.match(js, /e\.key === 'm' \|\| e\.key === 'M'\) openWorldMap\(\)/, 'M opens the world map');
    // Bag, music, volume and log out, in that order, in the bottom-right corner
    for (const [id, n] of [['panelbtn', 1], ['musicbtn', 2], ['mute', 3], ['logoutbtn', 4]]) {
      const at = js.indexOf(`b.id = '${id}'`);
      assert.ok(at > 0, id);
      assert.match(js.slice(at, at + 900), new RegExp(`cornerAdd\\(b, ${n}\\)`), `${id} goes in the corner, place ${n}`);
    }
    assert.match(css, /#corner \{ position: absolute; right: 8px; bottom: 8px;/);
    // The side panel keeps one size whatever tab is open
    const panel = css.match(/#panel \{\n  position: absolute;[^}]*\}/)[0];
    assert.match(panel, /height: min\(470px/); assert.doesNotMatch(panel, /fit-content/);
    // The chat button's icon sits dead centre
    assert.match(js, /b\.innerHTML = ICON_CHAT/);
    assert.match(css, /#chatbtn, #corner button, #mapbtn \{ padding: 0; display: grid; place-items: center;/);
    // Every area has its write-up and its own spot on the world map
    const spots = new Set();
    for (const z of Object.keys(ZONES)) {
      const m = wm.match(new RegExp(`\\n  ${z}: \\{ at: \\[(\\d+), (\\d+)\\][^\\n]*\\n    about: '`));
      assert.ok(m, `${z} is on the world map with a write-up`);
      assert.ok(!spots.has(m[1] + ',' + m[2]), `${z} has a spot of its own`); spots.add(m[1] + ',' + m[2]);
    }
  });

  await check('phones and tablets: no page zoom, tap and long-press, a drawer for the side panel', async () => {
    const get = async (f) => (await fetch(`http://127.0.0.1:${PORT}/${f}`)).text();
    const html = await get('index.html'), js = await get('client.js'), css = await get('style.css');
    assert.match(html, /<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content">/);
    assert.match(css, /#view, #minicv \{ touch-action: none; \}/, 'no browser panning or zooming on the world or the minimap');
    // Taps on the world and minimap are handled on pointerup; the mouse events a browser makes up afterwards are ignored
    assert.match(js, /view\.addEventListener\('mousedown', \(e\) => \{\n  if \(e\.button !== 0 \|\| me === null \|\| touchEcho\(e\)\) return;/);
    assert.match(js, /minicv\.addEventListener\('mousedown', \(e\) => \{\n  if \(e\.button !== 0 \|\| me === null \|\| touchEcho\(e\)\) return;/);
    assert.match(js, /const LONG_PRESS_MS = \d+;/);
    assert.match(js, /new MouseEvent\('contextmenu'/, 'a long-press opens the same menus as a right-click');
    assert.match(js, /vv\?\.addEventListener\('resize', fitViewport\)/, 'the game shrinks above the on-screen keyboard');
    // The phone layout: the media query in the CSS matches the one in the client, and the panel is a drawer with a close button
    const mq = js.match(/const COMPACT = matchMedia\('([^']+)'\)/)[1];
    assert.ok(css.includes(`@media ${mq} {`), 'the same phone media query in client.js and style.css');
    assert.match(css, /#panel-x \{ display: none; \}/);
    assert.match(js, /x\.id = 'panel-x'/);
    // Every bank item can be taken out in full without a shift key
    assert.match(js, /'Take out all that fit'/);
    // Clicking the open tab minimizes the panel to its tab names; any tab opens it again
    assert.match(js, /if \(b\.classList\.contains\('on'\) && !panelMin\) \{ setPanelMin\(true\);/);
    assert.match(js, /function showTab\(name\) \{\n  setPanel\(true\);\n  setPanelMin\(false\);/);
    assert.match(css, /#app #panel\.min \.tabs-body \{ display: none; \}/);
    // Phones get a smaller UI (last in the file, so it wins), but nothing a finger taps is under 32 px
    const small = css.slice(css.indexOf('/* ---------- Phones: a smaller UI'));
    assert.ok(small.length > 100 && small.startsWith(`/* ---------- Phones`) && small.includes(`@media ${mq} {`), 'the smaller phone block is at the end of the CSS');
    assert.match(small, /#app #minimap \{ width: 100px;/);
    assert.match(small, /#app #panel \{ height: min\(44%, 380px\);/);
    for (const sel of ['#corner button', '#mapbtn', '#chatbtn', '.tabrow button', '#orbs .orb']) {
      const rule = small.split('\n').find((l) => l.includes(sel) && /(min-)?height: \d+px/.test(l));
      assert.ok(rule && +rule.match(/(?:min-)?height: (\d+)px/)[1] >= 32, `${sel} stays at least 32 px on phones`);
    }
  });

  await check('inspecting a player shows their gear and skills; logging out removes you; the townsfolk face front', async () => {
    const a = client(), b2 = client();
    await Promise.all([a.open(), b2.open()]);
    const reg = async (c, name) => { c.send({ t: 'auth', mode: 'register', name, pass: 'test-pass-' + name.toLowerCase() }); return (await c.wait((m) => m.t === 'welcome')).you; };
    const ida = await reg(a, 'Quill'), idb = await reg(b2, 'Rook');
    a.send({ t: 'testGive', items: { copper_helmet: 1 } });
    await a.wait((m) => m.t === 'bag' && m.bag.some((s) => s && s.id === 'copper_helmet'));
    a.send({ t: 'wear', slot: a.bag.findIndex((s) => s && s.id === 'copper_helmet') });
    await a.wait((m) => m.t === 'gear' || (m.t === 'bag' && !m.bag.some((s) => s && s.id === 'copper_helmet')));
    b2.send({ t: 'inspect', id: ida });
    const ins = await b2.wait((m) => m.t === 'inspect');
    assert.equal(ins.id, ida); assert.equal(ins.name, 'Quill');
    assert.equal(ins.gear.head, 'copper_helmet');
    assert.ok(ins.xp && typeof ins.maxHp === 'number', 'skills and health come along');
    b2.send({ t: 'inspect', id: 'nope' });   // junk is ignored
    // Logging out (the client just closes its connection) tells everyone else
    await a.close();
    await b2.wait((m) => m.t === 'sys' && /Quill has left/.test(m.text));
    const js = await (await fetch(`http://127.0.0.1:${PORT}/client.js`)).text();
    assert.match(js, /b\.id = 'logoutbtn'/);
    assert.match(js, /\['Inspect ' \+ pl\.name, \(\) => send\(\{ t: 'inspect', id: pl\.id \}\)\]/);
    const folk = await (await fetch(`http://127.0.0.1:${PORT}/art-folk.js`)).text();
    assert.match(folk, /painter\(CW, CH, \{ cel: true \}\)/, 'folk use the Knight shading');
    assert.equal((await fetch(`http://127.0.0.1:${PORT}/preview-folk.html`)).status, 200);
    await b2.close();
    void idb;
  });

  await check('saves survive a server restart', async () => {
    await b.close();
    await stopServer(server);
    server = await startServer();
    const b2 = client();
    await b2.open();
    b2.send({ t: 'auth', mode: 'login', name: 'Bob', pass: 'test-pass-b' });
    const w = await b2.wait((m) => m.t === 'welcome');
    assert.equal(w.players[0].name, 'Bob');
    await b2.close();
  });

  // ---------- stage 7 (MARKET): listings and waiting coins survive a restart ----------
  await check('stage 7: market listings survive a server restart and sell to an offline seller', async () => {
    const board = objIn('saltmere', (o) => o.act === 'market');
    const s = client();
    await s.open();
    s.send({ t: 'auth', mode: 'login', name: 'Mara', pass: 'test-pass-m' });
    await s.wait((m) => m.t === 'welcome');
    s.send({ t: 'act', x: board.x, y: board.y });
    const st = await s.wait((m) => m.t === 'market', 30000);
    const nils = st.listings.find((l) => l.seller === 'Nils');
    assert.ok(nils && nils.qty === 6 && nils.price === 7, 'the listing is still there after the restart');
    s.send({ t: 'marketBuy', id: nils.id, n: 6 });
    await s.wait((m) => m.t === 'game' && /You buy 6 oak logs from Nils for 42 coins/.test(m.text));
    await s.close();
    const u = client();
    await u.open();
    u.send({ t: 'auth', mode: 'login', name: 'Nils', pass: 'test-pass-n' });
    await u.wait((m) => m.t === 'welcome');
    await u.wait((m) => m.t === 'game' && /42 coins waiting/.test(m.text));
    await u.close();
  });

  await check('logging in twice kicks the older session', async () => {
    const c1 = client(), c2 = client();
    await Promise.all([c1.open(), c2.open()]);
    c1.send({ t: 'auth', mode: 'login', name: 'Bob', pass: 'test-pass-b' });
    await c1.wait((m) => m.t === 'welcome');
    c2.send({ t: 'auth', mode: 'login', name: 'Bob', pass: 'test-pass-b' });
    await c2.wait((m) => m.t === 'welcome');
    await c1.wait((m) => m.t === 'kicked');
    await c2.close();
  });
} finally {
  await stopServer(server);
  rmSync(dir, { recursive: true, force: true });
}

for (const [s, n] of results) console.log(`${s}  ${n}`);
const failed = results.filter(([s]) => s === 'FAIL').length;
console.log(failed ? `\n${failed} failed` : `\nAll ${results.length} checks passed`);
process.exit(failed ? 1 : 0);
