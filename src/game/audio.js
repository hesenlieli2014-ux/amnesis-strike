export class AudioController {
  constructor() {
    this.context = null;
    this.master = null;
    this.manifest = null;
    this.buffers = new Map(); // key -> AudioBuffer[]
    this.loading = new Map(); // file -> Promise
    this.base = '/assets/sounds/';
    this.volume = 80;
  }

  setVolume(volume) {
    this.volume = Math.min(100, Math.max(0, Number(volume) || 0));
    if (this.master) this.master.gain.value = 0.625 * (this.volume / 100);
  }

  ensureContext() {
    if (!this.context) {
      const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContextClass) return false;
      this.context = new AudioContextClass();
      this.master = this.context.createGain();
      let volume = this.volume;
      try {
        const saved = localStorage.getItem('amnesis-volume');
        if (saved !== null) volume = Number(saved);
      } catch { /* default */ }
      this.volume = Math.min(100, Math.max(0, Number.isFinite(volume) ? volume : 80));
      this.master.gain.value = 0.625 * (this.volume / 100);
      this.master.connect(this.context.destination);
    }
    if (this.context.state === 'suspended') this.context.resume();
    return true;
  }

  async loadManifest() {
    if (this.manifest) return this.manifest;
    try {
      const res = await fetch(this.base + 'manifest.json');
      if (!res.ok) throw new Error('manifest ' + res.status);
      this.manifest = await res.json();
    } catch (e) {
      console.warn('[audio] manifest load failed, using procedural fallback', e);
      this.manifest = {};
    }
    return this.manifest;
  }

  async _loadFile(file) {
    if (this.loading.has(file)) return this.loading.get(file);
    const p = (async () => {
      const res = await fetch(this.base + file);
      if (!res.ok) throw new Error('sound ' + file + ' ' + res.status);
      const arr = await res.arrayBuffer();
      const buf = await this.context.decodeAudioData(arr.slice(0));
      return buf;
    })().catch((e) => {
      console.warn('[audio] load failed', file, e);
      return null;
    });
    this.loading.set(file, p);
    return p;
  }

  async prime(keys = []) {
    if (!this.ensureContext()) return;
    await this.loadManifest();
    const files = [];
    for (const k of keys) {
      const list = this.manifest?.[k];
      if (Array.isArray(list)) files.push(...list);
    }
    // load a handful; rest lazy
    await Promise.all(files.slice(0, 30).map((f) => this._loadFile(f)));
  }

  async play(name, { volume = 0.7, rate = 1, detune = 0 } = {}) {
    if (!this.ensureContext()) return false;
    await this.loadManifest();
    const list = this.manifest?.[name];
    if (!Array.isArray(list) || list.length === 0) return false;
    const file = list[Math.floor(Math.random() * list.length)];
    let buf = this.buffers.get(file);
    if (!buf) {
      buf = await this._loadFile(file);
      if (buf) this.buffers.set(file, buf);
    }
    if (!buf) return false;
    const src = this.context.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    if (detune) src.detune.value = detune;
    const gain = this.context.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(this.master);
    src.start();
    return true;
  }

  // --- procedural fallbacks (kept for when manifest is missing) ---
  shot() {
    // try real sound externally; this is fallback
    if (!this.ensureContext()) return;
    const now = this.context.currentTime;
    const length = Math.floor(this.context.sampleRate * 0.11);
    const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      const decay = Math.pow(1 - i / length, 3.4);
      data[i] = (Math.random() * 2 - 1) * decay;
    }
    const noise = this.context.createBufferSource();
    noise.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.1);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.68, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    noise.connect(filter).connect(gain).connect(this.master);
    noise.start(now);
    const body = this.context.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(115, now);
    body.frequency.exponentialRampToValueAtTime(52, now + 0.075);
    const bodyGain = this.context.createGain();
    bodyGain.gain.setValueAtTime(0.42, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
    body.connect(bodyGain).connect(this.master);
    body.start(now);
    body.stop(now + 0.09);
  }

  click(pitch = 1) {
    if (!this.ensureContext()) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    oscillator.type = 'square';
    oscillator.frequency.setValueAtTime(190 * pitch, now);
    oscillator.frequency.exponentialRampToValueAtTime(90 * pitch, now + 0.04);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.055);
  }

  impact() {
    if (!this.ensureContext()) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(680, now);
    oscillator.frequency.exponentialRampToValueAtTime(260, now + 0.045);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + 0.055);
  }
}
