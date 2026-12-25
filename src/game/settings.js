// Player options shared by the main menu and the in-game settings panel.
export const SETTINGS_KEY = 'amnesis-settings';

export const DEFAULTS = {
  volume: 80,
  resolution: 'normal',
  sensitivity: 1,
  fov: 76,
  invertY: false,
  viewBob: true,
  crosshairColor: '#d6ff43',
  crosshairScale: 1,
  crosshairOpacity: 1,
  crosshairLines: true,
  crosshairGap: 7,
  crosshairLength: 7,
  crosshairThickness: 2,
  crosshairDot: true,
  crosshairDotSize: 2,
  crosshairCircle: false,
  crosshairCircleRadius: 9,
  crosshairOutline: true,
  crosshairDynamic: true,
  damageFlash: true,
  showHints: true,
  showFps: false,
};

const clamp = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

export function sanitize(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    volume: Math.round(clamp(src.volume, 0, 100, DEFAULTS.volume)),
    sensitivity: clamp(src.sensitivity, 0.2, 3, DEFAULTS.sensitivity),
    resolution: ['low', 'normal', 'high'].includes(src.resolution) ? src.resolution : 'normal',
    fov: Math.round(clamp(src.fov, 60, 110, DEFAULTS.fov)),
    invertY: src.invertY === true,
    viewBob: src.viewBob !== false,
    crosshairColor: /^#[0-9a-f]{6}$/i.test(src.crosshairColor) ? src.crosshairColor.toLowerCase() : DEFAULTS.crosshairColor,
    crosshairScale: clamp(src.crosshairScale, 0.5, 2, DEFAULTS.crosshairScale),
    crosshairOpacity: clamp(src.crosshairOpacity, 0.2, 1, DEFAULTS.crosshairOpacity),
    crosshairLines: src.crosshairLines !== false,
    crosshairGap: clamp(src.crosshairGap, 0, 20, DEFAULTS.crosshairGap),
    crosshairLength: clamp(src.crosshairLength, 2, 20, DEFAULTS.crosshairLength),
    crosshairThickness: clamp(src.crosshairThickness, 1, 6, DEFAULTS.crosshairThickness),
    crosshairDot: src.crosshairDot !== false,
    crosshairDotSize: clamp(src.crosshairDotSize, 1, 8, DEFAULTS.crosshairDotSize),
    crosshairCircle: src.crosshairCircle === true,
    crosshairCircleRadius: clamp(src.crosshairCircleRadius, 3, 20, DEFAULTS.crosshairCircleRadius),
    crosshairOutline: src.crosshairOutline !== false,
    crosshairDynamic: src.crosshairDynamic !== false,
    damageFlash: src.damageFlash !== false,
    showHints: src.showHints !== false,
    showFps: src.showFps === true,
  };
}

export function loadSettings() {
  let raw = {};
  try { raw = JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { /* fresh profile */ }
  // Keep the old standalone volume key working for existing players.
  if (raw.volume === undefined) {
    try {
      const legacy = localStorage.getItem('amnesis-volume');
      if (legacy !== null) raw.volume = Number(legacy);
    } catch { /* storage blocked */ }
  }
  return sanitize(raw);
}

export function saveSettings(settings) {
  const clean = sanitize(settings);
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(clean));
    localStorage.setItem('amnesis-volume', String(clean.volume));
  } catch { /* storage blocked */ }
  return clean;
}

const FORMAT = {
  volume: (v) => `${Math.round(v)}%`,
  sensitivity: (v) => `${Number(v).toFixed(2)}x`,
  fov: (v) => `${Math.round(v)}°`,
  crosshairScale: (v) => `${Number(v).toFixed(1)}x`,
  crosshairOpacity: (v) => `${Math.round(v * 100)}%`,
  crosshairGap: (v) => `${Number(v).toFixed(1)}px`,
  crosshairLength: (v) => `${Number(v).toFixed(1)}px`,
  crosshairThickness: (v) => `${Number(v).toFixed(1)}px`,
  crosshairDotSize: (v) => `${Number(v).toFixed(1)}px`,
  crosshairCircleRadius: (v) => `${Math.round(v)}px`,
};

export function settingsMarkup() {
  return `
    <div class="settings-group">
      <h3>Video</h3>
      <label class="setting-row"><span>Resolution</span>
        <select data-setting="resolution"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select>
      </label>
    </div>
    <div class="settings-group">
      <h3>Audio</h3>
      <label class="setting-row">
        <span>Master volume</span>
        <input type="range" min="0" max="100" step="1" data-setting="volume">
        <output data-output="volume"></output>
      </label>
    </div>
    <div class="settings-group">
      <h3>Controls</h3>
      <label class="setting-row">
        <span>Mouse sensitivity</span>
        <input type="range" min="0.2" max="3" step="0.05" data-setting="sensitivity">
        <output data-output="sensitivity"></output>
      </label>
      <label class="setting-row">
        <span>Field of view</span>
        <input type="range" min="60" max="110" step="1" data-setting="fov">
        <output data-output="fov"></output>
      </label>
      <label class="setting-row">
        <span>Invert Y axis</span>
        <input type="checkbox" data-setting="invertY">
      </label>
      <label class="setting-row">
        <span>View bob</span>
        <input type="checkbox" data-setting="viewBob">
      </label>
    </div>
    <div class="settings-group">
      <h3>Crosshair</h3>
      <label class="setting-row">
        <span>Color</span>
        <input type="color" data-setting="crosshairColor">
      </label>
      <label class="setting-row">
        <span>Overall size</span>
        <input type="range" min="0.5" max="2" step="0.1" data-setting="crosshairScale">
        <output data-output="crosshairScale"></output>
      </label>
      <label class="setting-row">
        <span>Opacity</span>
        <input type="range" min="0.2" max="1" step="0.05" data-setting="crosshairOpacity">
        <output data-output="crosshairOpacity"></output>
      </label>
      <label class="setting-row">
        <span>Lines</span>
        <input type="checkbox" data-setting="crosshairLines">
      </label>
      <label class="setting-row">
        <span>Line gap</span>
        <input type="range" min="0" max="20" step="0.5" data-setting="crosshairGap">
        <output data-output="crosshairGap"></output>
      </label>
      <label class="setting-row">
        <span>Line length</span>
        <input type="range" min="2" max="20" step="0.5" data-setting="crosshairLength">
        <output data-output="crosshairLength"></output>
      </label>
      <label class="setting-row">
        <span>Line thickness</span>
        <input type="range" min="1" max="6" step="0.5" data-setting="crosshairThickness">
        <output data-output="crosshairThickness"></output>
      </label>
      <label class="setting-row">
        <span>Center dot</span>
        <input type="checkbox" data-setting="crosshairDot">
      </label>
      <label class="setting-row">
        <span>Dot size</span>
        <input type="range" min="1" max="8" step="0.5" data-setting="crosshairDotSize">
        <output data-output="crosshairDotSize"></output>
      </label>
      <label class="setting-row">
        <span>Circle</span>
        <input type="checkbox" data-setting="crosshairCircle">
      </label>
      <label class="setting-row">
        <span>Circle radius</span>
        <input type="range" min="3" max="20" step="1" data-setting="crosshairCircleRadius">
        <output data-output="crosshairCircleRadius"></output>
      </label>
      <label class="setting-row">
        <span>Outline</span>
        <input type="checkbox" data-setting="crosshairOutline">
      </label>
      <label class="setting-row">
        <span>Kick with recoil</span>
        <input type="checkbox" data-setting="crosshairDynamic">
      </label>
    </div>
    <div class="settings-group">
      <h3>HUD &amp; Feedback</h3>
      <label class="setting-row">
        <span>Damage flash</span>
        <input type="checkbox" data-setting="damageFlash">
      </label>
      <label class="setting-row">
        <span>HUD hints</span>
        <input type="checkbox" data-setting="showHints">
      </label>
      <label class="setting-row">
        <span>Show FPS</span>
        <input type="checkbox" data-setting="showFps">
      </label>
    </div>
    <div class="settings-actions">
      <button type="button" data-reset-settings>RESET DEFAULTS</button>
    </div>`;
}

// Wires any container holding settingsMarkup(). onChange(key, value, all) fires on every change.
export function bindSettingsForm(root, onChange) {
  const readValue = (el) => {
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'range') return Number(el.value);
    return el.value;
  };
  const sync = () => {
    const settings = loadSettings();
    for (const el of root.querySelectorAll('[data-setting]')) {
      const key = el.dataset.setting;
      if (!(key in settings)) continue;
      if (el.type === 'checkbox') el.checked = Boolean(settings[key]);
      else el.value = settings[key];
    }
    for (const out of root.querySelectorAll('[data-output]')) {
      const key = out.dataset.output;
      const format = FORMAT[key];
      out.textContent = format ? format(loadSettings()[key]) : '';
    }
  };
  const onInput = (event) => {
    const el = event.target.closest?.('[data-setting]');
    if (!el) return;
    const key = el.dataset.setting;
    const next = loadSettings();
    next[key] = readValue(el);
    const saved = saveSettings(next);
    sync();
    onChange?.(key, saved[key], saved);
  };
  const onClick = (event) => {
    if (!event.target.closest?.('[data-reset-settings]')) return;
    const saved = saveSettings({ ...DEFAULTS });
    sync();
    onChange?.(null, null, saved);
  };
  root.addEventListener('input', onInput);
  root.addEventListener('click', onClick);
  sync();
  return {
    sync,
    destroy() {
      root.removeEventListener('input', onInput);
      root.removeEventListener('click', onClick);
    },
  };
}
