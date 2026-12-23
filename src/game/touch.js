// Phone/tablet controls. They feed the same key and mouse handlers as desktop.
export const isTouch = typeof window !== 'undefined'
  && (window.matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch'));

const LOOK_SPEED = 2.2;

export function createTouchControls({ player, canvas }) {
  if (!isTouch) return;
  document.body.classList.add('is-touch');
  const root = document.createElement('div');
  root.id = 'touch';
  root.hidden = true;
  root.innerHTML = `
    <div class="t-stick"><i></i></div>
    <div class="t-slots">${[1, 2, 3, 4].map((n) => `<button data-tap="Digit${n}">${n}<small>${['GUN', 'PISTOL', 'KNIFE', 'NADE'][n - 1]}</small></button>`).join('')}</div>
    <div class="t-top"><button data-pause>II</button><button data-tap="KeyB">BUY</button><button data-hold="Tab">SCORE</button></div>
    <button class="t-fire" data-mouse="0">FIRE</button>
    <button class="t-aim" data-mouse="2">AIM</button>
    <button class="t-jump" data-hold="Space">JUMP</button>
    <button class="t-crouch" data-toggle="KeyC">DUCK</button>
    <button class="t-reload" data-tap="KeyR">RELOAD</button>
    <button class="t-use" data-hold="KeyE">USE</button>
    <div class="t-rotate">Turn your phone sideways</div>`;
  document.body.append(root);

  const stick = root.querySelector('.t-stick');
  const knob = stick.firstElementChild;
  const pointers = new Map(); // pointerId -> what that finger is doing

  const key = (type, code) => document.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
  const mouse = (type, button) => (type === 'mousedown' ? canvas : window).dispatchEvent(new MouseEvent(type, { button, bubbles: true }));

  function move(x, y) { // x, y in -1..1
    const want = { KeyW: y < -0.3, KeyS: y > 0.3, KeyA: x < -0.3, KeyD: x > 0.3, ShiftLeft: y < -0.92 };
    for (const [code, on] of Object.entries(want)) on ? player.keys.add(code) : player.keys.delete(code);
    knob.style.transform = `translate(${x * 40}px, ${y * 40}px)`;
  }

  function release(id) {
    const p = pointers.get(id);
    if (!p) return;
    pointers.delete(id);
    p.el?.classList.remove('is-down');
    if (p.kind === 'stick') move(0, 0);
    if (p.kind === 'mouse') mouse('mouseup', p.button);
    if (p.kind === 'hold') key('keyup', p.code);
  }

  root.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    const el = e.target.closest('button, .t-stick');
    const p = { kind: 'look', x: e.clientX, y: e.clientY, el };
    if (el === stick) {
      p.kind = 'stick';
      const r = stick.getBoundingClientRect();
      p.x = r.left + r.width / 2;
      p.y = r.top + r.height / 2;
    }
    pointers.set(e.pointerId, p);
    try { root.setPointerCapture(e.pointerId); } catch { /* finger already lifted */ }
    el?.classList.add('is-down');
    if (!el || el === stick) return;
    const d = el.dataset;
    if (d.mouse) { p.kind = 'mouse'; p.button = Number(d.mouse); mouse('mousedown', p.button); }
    else if (d.hold) { p.kind = 'hold'; p.code = d.hold; key('keydown', p.code); }
    else {
      p.kind = 'button';
      if (d.tap) { key('keydown', d.tap); key('keyup', d.tap); }
      else if (d.toggle) {
        const on = !player.keys.has(d.toggle);
        on ? player.keys.add(d.toggle) : player.keys.delete(d.toggle);
        el.classList.toggle('is-on', on);
      }
      else if ('pause' in d) player.releaseLock();
    }
  });

  root.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    if (p.kind === 'stick') {
      let x = (e.clientX - p.x) / 50;
      let y = (e.clientY - p.y) / 50;
      const len = Math.max(1, Math.hypot(x, y));
      move(x / len, y / len);
    } else if (p.kind === 'look' || p.kind === 'mouse') { // drag while firing also aims
      player.handleMouseMove({ movementX: (e.clientX - p.x) * LOOK_SPEED, movementY: (e.clientY - p.y) * LOOK_SPEED });
      p.x = e.clientX;
      p.y = e.clientY;
    }
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(type, (e) => release(e.pointerId));
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('visibilitychange', () => { if (document.hidden && player.locked) player.releaseLock(); });

  return {
    setActive(on) {
      root.hidden = !on;
      if (on) return;
      [...pointers.keys()].forEach(release);
      root.querySelector('.t-crouch').classList.remove('is-on');
    },
  };
}
