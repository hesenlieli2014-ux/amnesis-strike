import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { WEAPONS, WEAPON_ORDER } from './game/weaponDefs.js';
import { preview } from './game/thumbs.js';

const $ = (id) => document.getElementById(id);
const SIZE = 1024;
for (const w of WEAPON_ORDER) if (WEAPONS[w].class !== 'grenade') $('weapon').add(new Option(WEAPONS[w].name, w));

const canvas = (size = SIZE) => Object.assign(document.createElement('canvas'), { width: size, height: size });
const loader = new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath('/libs/draco/').setDecoderConfig({ type: 'js' }));

// The weapon's own texture, from its biggest part.
const bases = {};
function base(w) {
  return bases[w] ||= loader.loadAsync(WEAPONS[w].model).then((gltf) => {
    let image, most = 0;
    gltf.scene.traverse((o) => {
      const map = o.isMesh && [o.material].flat()[0].map;
      if (map && o.geometry.attributes.position.count > most) { most = o.geometry.attributes.position.count; image = map.image; }
    });
    const ctx = canvas().getContext('2d');
    ctx.fillStyle = '#888';
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (image) ctx.drawImage(image, 0, 0, SIZE, SIZE);
    return ctx.getImageData(0, 0, SIZE, SIZE).data;
  });
}

let seed = 1;
let picture = null; // the admin's own image, used instead of a pattern
function paint(ctx) {
  if (picture) { ctx.drawImage(picture, 0, 0, SIZE, SIZE); return; }
  let n = seed; // the same seed gives the same shapes while colours change
  const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
  const colors = [$('c1').value, $('c2').value, $('c3').value];
  const step = Number($('size').value) * 24;
  const pattern = $('pattern').value;
  ctx.fillStyle = colors[0];
  if (pattern === 'gradient') {
    ctx.fillStyle = ctx.createLinearGradient(0, 0, SIZE, SIZE);
    colors.forEach((c, i) => ctx.fillStyle.addColorStop(i / 2, c));
  }
  ctx.fillRect(0, 0, SIZE, SIZE);
  if (pattern === 'stripes') {
    ctx.translate(SIZE / 2, SIZE / 2);
    ctx.rotate(Math.PI / 4);
    for (let x = -SIZE, i = 0; x < SIZE; x += step, i++) { ctx.fillStyle = colors[i % 3]; ctx.fillRect(x, -SIZE, step + 1, SIZE * 2); }
    ctx.resetTransform();
  }
  if (pattern === 'camo' || pattern === 'splatter') {
    const camo = pattern === 'camo';
    const count = Math.round((camo ? 500000 : 900000) / (step * step)) + 40;
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = colors[1 + (i % 2)];
      const x = random() * SIZE, y = random() * SIZE;
      for (let j = 0; j < (camo ? 6 : 1); j++) {
        ctx.beginPath();
        ctx.arc(x + (random() - 0.5) * step * (camo ? 1.5 : 0), y + (random() - 0.5) * step * (camo ? 1.5 : 0), random() * step * 0.5 + 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// Pattern or picture, shaded by the original texture so edges and screws still show.
async function build() {
  const original = await base($('weapon').value);
  const out = canvas();
  const ctx = out.getContext('2d');
  paint(ctx);
  const image = ctx.getImageData(0, 0, SIZE, SIZE);
  const lum = (i) => original[i] * 0.3 + original[i + 1] * 0.6 + original[i + 2] * 0.1;
  let mean = 0;
  for (let i = 0; i < original.length; i += 4) mean += lum(i);
  mean /= SIZE * SIZE;
  const detail = Number($('detail').value) / 100;
  for (let i = 0; i < original.length; i += 4) {
    const shade = 1 - detail + detail * Math.min(1.8, lum(i) / (mean || 1));
    for (let c = 0; c < 3; c++) image.data[i + c] *= shade;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return out.toDataURL('image/webp', 0.9);
}

let timer, latest = 0;
function refresh() {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    const turn = ++latest;
    try {
      const shot = await preview($('weapon').value, await build());
      if (turn === latest) $('preview').src = shot;
    } catch { $('msg').textContent = 'The preview could not be drawn.'; }
  }, 150);
}
for (const id of ['weapon', 'pattern', 'c1', 'c2', 'c3', 'size', 'detail']) $(id).oninput = refresh;
$('shuffle').onclick = () => { seed = 1 + Math.floor(Math.random() * 1e6); refresh(); };
$('file').onchange = async () => {
  const file = $('file').files[0];
  picture = file ? await createImageBitmap(file).catch(() => null) : null;
  refresh();
};

async function call(method, query = '', body) {
  const res = await fetch(`/api/skins${query}`, { method, cache: 'no-store', headers: method === 'GET' ? {} : { 'x-admin-key': $('key').value.trim() }, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

async function list() {
  const skins = await call('GET');
  $('list').replaceChildren(...skins.map((s) => {
    const row = document.createElement('li');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Delete';
    remove.onclick = () => call('DELETE', `?id=${s.id}`).then(list).catch((err) => { $('msg').textContent = err.message; });
    row.append(`${WEAPONS[s.weapon]?.name} | ${s.name} (${s.tier})`, remove);
    return row;
  }));
}

$('f').onsubmit = async (e) => {
  e.preventDefault();
  try {
    await call('POST', '', { weapon: $('weapon').value, name: $('name').value.trim(), tier: $('tier').value, color: await build() });
    $('msg').textContent = 'Saved. Reload the game or Store to see it.';
    await list();
  } catch (err) { $('msg').textContent = err.message; }
};

list().catch(() => {});
refresh();
