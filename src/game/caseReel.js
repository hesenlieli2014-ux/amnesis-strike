// Full-screen case opening: spinning reel, tick per card, then the reveal.
import { fillThumbs } from './thumbs.js';
import './case.css';

let audio;
function beep(freq, length, volume = 0.06) {
  try {
    audio ||= new AudioContext();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + length);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + length);
  } catch { /* no sound */ }
}

export async function openReel(o) {
  const box = document.createElement('div');
  box.className = 'cr';
  box.innerHTML = `<h2>${o.title}</h2><div class="cr-window"><div class="cr-strip">${o.items.map(o.card).join('')}</div></div><div class="cr-result">Loading...</div>`;
  document.body.append(box);
  const view = box.querySelector('.cr-window');
  const strip = box.querySelector('.cr-strip');
  const result = box.querySelector('.cr-result');
  await fillThumbs(strip);
  result.textContent = '';

  const target = strip.children[o.winIndex];
  const step = strip.children[1].offsetLeft - strip.children[0].offsetLeft;
  // Stop somewhere inside the winning card, not always dead centre.
  const end = target.offsetLeft + target.offsetWidth * (0.1 + Math.random() * 0.8) - view.clientWidth / 2;
  // 6 seconds, fast start and a long crawl to the stop.
  const spin = strip.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-end}px)` }], { duration: 6000, easing: 'cubic-bezier(.075,.82,.165,1)', fill: 'forwards' });
  let last = -1;
  const tick = () => {
    const x = -new DOMMatrix(getComputedStyle(strip).transform).m41;
    const at = Math.floor((x + view.clientWidth / 2) / step);
    if (at !== last) { last = at; beep(900, 0.03); }
    if (spin.playState !== 'finished') requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  spin.onfinish = reveal;

  function reveal() {
    [523, 659, 784].forEach((f, i) => setTimeout(() => beep(f, 0.4, 0.09), i * 90));
    box.style.setProperty('--win', o.color);
    box.classList.add('done');
    result.innerHTML = `${o.card(o.items[o.winIndex])}<p>${o.note}</p><button data-a="equip">Equip</button><button data-a="again" ${o.canAgain() ? '' : 'disabled'}>Open again (${o.price} CR)</button><button data-a="close">Close</button>`;
    fillThumbs(result);
  }
  box.onclick = (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (!a) return;
    if (a === 'equip') { o.equip(); e.target.textContent = 'Equipped'; e.target.disabled = true; return; }
    box.remove();
    if (a === 'again') o.again();
  };
}
