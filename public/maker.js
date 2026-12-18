// The hero maker: shown right after creating a hero, and at the looking glass in the town square.
// Pick a body (man or woman), skin, hair style, hair colour and tunic, with a turning preview.
// openMaker({ stage, look, gear, fresh, onDone(look), onCancel() })
import { heroSprite } from '/hero.js';
import { viewOf } from '/shared/facing.js';
import { SKINS, HAIR_COLOURS, TUNICS, HAIRSTYLES, decodeLook, encodeLook, randomLook } from '/shared/looks.js';

const DIRS = ['down', 'left', 'up', 'right'];
let box = null, timer = null;

export function closeMaker() {
  if (timer) clearInterval(timer);
  timer = null;
  if (box) box.remove();
  box = null;
}

export function makerOpen() { return !!box; }

export function openMaker({ stage, look, gear = {}, fresh = false, onDone, onCancel }) {
  closeMaker();
  let L = decodeLook(fresh ? randomLook() : look);
  if (!L.custom) L = { ...L, custom: true };
  let dir = 0, frame = 0, walking = true;
  const wear = { ...gear, head: undefined, weapon: undefined };

  box = document.createElement('div');
  box.id = 'makerwin';
  box.innerHTML = `<header><h2>${fresh ? 'Make your hero' : 'Looking glass'}</h2>${fresh ? '' : '<button type="button" class="mk-x" aria-label="Close">&times;</button>'}</header>
    <div class="mk-body">
      <div class="mk-left">
        <canvas class="mk-view" width="180" height="300"></canvas>
        <div class="mk-turn"><button type="button" data-turn="-1" aria-label="Turn left">&#9664;</button><button type="button" class="mk-walk">Walk</button><button type="button" data-turn="1" aria-label="Turn right">&#9654;</button></div>
        <button type="button" class="mk-dice">&#127922; Random</button>
      </div>
      <div class="mk-right">
        <h3>Body</h3><div class="mk-sex"></div>
        <h3>Skin</h3><div class="mk-sw mk-skin"></div>
        <h3>Hair style</h3><div class="mk-styles"></div>
        <h3>Hair colour</h3><div class="mk-sw mk-hair"></div>
        <h3>Tunic</h3><div class="mk-sw mk-tunic"></div>
      </div>
    </div>
    <footer>${fresh ? '<span>You can change this later at the looking glass in the town square.</span>' : '<button type="button" class="mk-cancel alt">Cancel</button>'}<button type="button" class="mk-done">Done</button></footer>`;
  stage.append(box);
  const q = (s) => box.querySelector(s);
  const view = q('.mk-view'), vctx = view.getContext('2d');

  function draw() {
    const d = DIRS[dir], img = heroSprite(encodeLook(L), walking ? [0, 1, 0, 2][frame] : 0, wear, null, undefined, d), v = viewOf(d);
    vctx.setTransform(1, 0, 0, 1, 0, 0);
    vctx.clearRect(0, 0, view.width, view.height);
    vctx.imageSmoothingEnabled = false;
    const z = 7, h = (img.height / 2) * z;
    vctx.translate(view.width / 2, view.height - 4 - h);
    if (v.mirror) vctx.scale(-1, 1);
    vctx.drawImage(img, -8 * z, 0, 16 * z, h);
  }
  const swatch = (parent, list, key, colour) => {
    parent.replaceChildren();
    list.forEach((it, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.title = it.name || ''; b.setAttribute('aria-label', it.name || `Colour ${i + 1}`);
      const c = colour(it);
      b.style.background = `linear-gradient(135deg, ${c[2]}, ${c[1]} 55%, ${c[0]})`;
      if (it.wild) b.classList.add('wild');
      if (L[key] === i) b.classList.add('on');
      b.addEventListener('click', () => { L[key] = i; render(); });
      parent.append(b);
    });
  };
  function render() {
    const sex = q('.mk-sex'); sex.replaceChildren();
    for (const [i, name] of [[0, 'Man'], [1, 'Woman']]) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = name;
      if (L.sex === i) b.className = 'on';
      b.addEventListener('click', () => {
        if (L.sex === i) return;
        // keep the same place in the other list of styles
        const mine = HAIRSTYLES.map((s, k) => k).filter((k) => HAIRSTYLES[k].sex === (L.sex ? 'f' : 'm'));
        const theirs = HAIRSTYLES.map((s, k) => k).filter((k) => HAIRSTYLES[k].sex === (i ? 'f' : 'm'));
        L.sex = i; L.style = theirs[Math.min(Math.max(0, mine.indexOf(L.style)), theirs.length - 1)];
        render();
      });
      sex.append(b);
    }
    swatch(q('.mk-skin'), SKINS, 'skin', (s) => s.c);
    swatch(q('.mk-hair'), HAIR_COLOURS, 'hair', (s) => s.c);
    swatch(q('.mk-tunic'), TUNICS.map((c, i) => ({ c, name: `Tunic ${i + 1}` })), 'tunic', (s) => s.c);
    const st = q('.mk-styles'); st.replaceChildren();
    for (const anime of [false, true]) {
      const h = document.createElement('small'); h.textContent = anime ? 'Anime' : 'Classic'; st.append(h);
      const row = document.createElement('div');
      HAIRSTYLES.forEach((s, i) => {
        if (s.sex !== (L.sex ? 'f' : 'm') || !!s.anime !== anime) return;
        const b = document.createElement('button'); b.type = 'button'; b.textContent = s.name;
        if (L.style === i) b.className = 'on';
        b.addEventListener('click', () => { L.style = i; render(); });
        row.append(b);
      });
      st.append(row);
    }
    draw();
  }
  box.querySelectorAll('[data-turn]').forEach((b) => b.addEventListener('click', () => { dir = (dir + Number(b.dataset.turn) + 4) % 4; draw(); }));
  q('.mk-walk').addEventListener('click', () => { walking = !walking; q('.mk-walk').classList.toggle('on', walking); draw(); });
  q('.mk-walk').classList.toggle('on', walking);
  q('.mk-dice').addEventListener('click', () => { L = { ...decodeLook(randomLook()) }; render(); });
  q('.mk-done').addEventListener('click', () => { const look = encodeLook(L); closeMaker(); onDone(look); });
  const cancel = () => { closeMaker(); onCancel && onCancel(); };
  q('.mk-x')?.addEventListener('click', cancel);
  q('.mk-cancel')?.addEventListener('click', cancel);
  timer = setInterval(() => { if (walking) { frame = (frame + 1) % 4; draw(); } }, 220);
  render();
}
