'use strict';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ---------- reglas de nombres (equivalentes a la versión VB.NET) ----------

const BOX_LABELS = { f1: 'Box Nº1', f2: 'Box Nº2', f3: 'Box Nº3', f4: 'Box Nº4', desde: 'Desde', hasta: 'Hasta' };

const TYPES = {
  Uncut: { box: true, labels: BOX_LABELS },
  Cut: { box: true, labels: BOX_LABELS },
  'Special Photos': { fields: ['desde', 'hasta'], labels: { desde: 'Nº Foto', hasta: 'Metraje' } },
  SRK: { fields: ['f1', 'desde', 'hasta'], labels: { f1: 'Nº Foto', desde: 'Desde', hasta: 'Hasta' } },
  RTS: { fields: ['f1', 'f2', 'desde', 'hasta'], labels: { f1: 'Nº Foto', f2: 'Wet / Dry', desde: 'Desde', hasta: 'Hasta' } },
};

const DEFAULTS = { sondaje: '', tipo: 'Uncut', nbox: '1', f1: '', f2: '', f3: '', f4: '', desde: '', hasta: '' };
const VALUE_KEYS = Object.keys(DEFAULTS);

const num = (v) => {
  const s = String(v).trim().replace(',', '.');
  const n = Number(s);
  return s !== '' && Number.isFinite(n) ? n : null;
};
const int = (v) => {
  const n = num(v);
  return n !== null && Number.isInteger(n) && n >= 0 ? n : null;
};
const fix2 = (n) => n.toFixed(2);
const pad = (n, w) => String(n).padStart(w, '0');
const normExt = (file) => {
  const m = /\.[^.]+$/.exec(file);
  const ext = m ? m[0].toLowerCase() : '';
  return ext === '.jpeg' ? '.jpg' : ext;
};

function visibleFields(v) {
  const t = TYPES[v.tipo];
  if (t.box) {
    const n = Number(v.nbox) || 1;
    return ['nbox', ...['f1', 'f2', 'f3', 'f4'].slice(0, n), 'desde', 'hasta'];
  }
  return t.fields;
}

// Devuelve { name } (sin extensión) o { error }.
function buildName(v) {
  const sondaje = v.sondaje.trim();
  if (!sondaje) return { error: 'Escribe el sondaje.' };
  const desde = num(v.desde);
  const hasta = num(v.hasta);
  const bad = (what) => ({ error: `${what} no es un número válido.` });

  switch (v.tipo) {
    case 'Uncut':
    case 'Cut': {
      const nbox = Number(v.nbox) || 1;
      const first = int(v.f1);
      if (first === null) return bad('Box Nº1');
      const last = nbox === 1 ? first : int(v[`f${nbox}`]);
      if (last === null) return bad(`Box Nº${nbox}`);
      if (desde === null) return bad('Desde');
      if (hasta === null) return bad('Hasta');
      if (hasta <= desde) return { error: 'Hasta debe ser mayor que Desde.' };
      return { name: `${sondaje}_Box_${pad(first, 3)}_to_${pad(last, 3)}_(${fix2(desde)} to ${fix2(hasta)}m)_${v.tipo.toLowerCase()}` };
    }
    case 'Special Photos': {
      const foto = int(v.desde);
      if (foto === null) return bad('Nº Foto');
      if (hasta === null) return bad('Metraje');
      return { name: `${sondaje}_${fix2(hasta)}m-${pad(foto, 2)}_sp` };
    }
    case 'SRK': {
      const foto = int(v.f1);
      if (foto === null) return bad('Nº Foto');
      if (desde === null) return bad('Desde');
      if (hasta === null) return bad('Hasta');
      if (hasta <= desde) return { error: 'Hasta debe ser mayor que Desde.' };
      return { name: `${sondaje}_${fix2(desde)}-${fix2(hasta)}m-${pad(foto, 2)}_SRK` };
    }
    case 'RTS': {
      const foto = int(v.f1);
      const wetDry = v.f2.trim();
      if (foto === null) return bad('Nº Foto');
      if (!wetDry) return { error: 'Indica Wet o Dry.' };
      if (desde === null) return bad('Desde');
      if (hasta === null) return bad('Hasta');
      if (hasta <= desde) return { error: 'Hasta debe ser mayor que Desde.' };
      return { name: `${sondaje} ${pad(foto, 2)} ${fix2(desde)}-${fix2(hasta)}m ${wetDry}` };
    }
    default:
      return { error: 'Tipo no soportado.' };
  }
}

// Valores que quedan en pantalla después de renombrar una foto. Devuelve { values, focus }.
function advance(v) {
  const next = { ...v };
  switch (v.tipo) {
    case 'Uncut':
    case 'Cut': {
      const n = Number(v.nbox) || 1;
      const base = int(v.f1) + n;
      next.f1 = pad(base, 3);
      next.f2 = pad(base + 1, 3);
      next.f3 = pad(base + 2, 3);
      next.f4 = pad(base + 3, 3);
      next.desde = fix2(num(v.hasta));
      next.hasta = '';
      return { values: next, focus: 'hasta' };
    }
    case 'Special Photos':
      next.desde = pad(int(v.desde) + 1, 2);
      return { values: next, focus: 'hasta' };
    case 'SRK':
      next.f1 = pad(int(v.f1) + 1, 2);
      return { values: next, focus: 'hasta' };
    case 'RTS':
      next.f1 = pad(int(v.f1) + 1, 2);
      next.desde = '';
      next.hasta = '';
      return { values: next, focus: 'desde' };
    default:
      return { values: next, focus: 'hasta' };
  }
}

// Esc: reinicia los valores del tipo actual, como en la versión original.
function resetForType(v) {
  const next = { ...v };
  if (v.tipo === 'Special Photos') {
    next.desde = '01';
    next.hasta = '';
  } else if (v.tipo === 'SRK') {
    const h = num(v.hasta);
    next.desde = h === null ? '' : fix2(h);
    next.hasta = '';
    next.f1 = '01';
  } else {
    return null;
  }
  return next;
}

// Campo que guarda el "Nº Foto" según el tipo (null si el tipo no tiene contador).
function photoCounterKey(tipo) {
  if (tipo === 'Special Photos') return 'desde';
  if (tipo === 'SRK' || tipo === 'RTS') return 'f1';
  return null;
}

// ---------- estado ----------

const state = {
  dir: '',
  destDir: '',
  files: [],
  values: { ...DEFAULTS },
  history: [], // { from, to, finalName, file, snapshot }
  renamedCount: 0,
  busy: false,
};

const api = async (url, body) => {
  const res = await fetch(url, body === undefined ? {} : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
};

// ---------- interfaz ----------

let toastTimer;
function toast(message, isError = false) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.toggle('error', isError);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), isError ? 5000 : 2200);
}

const fieldEl = (key) => $(`[data-key="${key}"]`);
const focusField = (key) => {
  const el = fieldEl(key);
  if (el) {
    el.focus();
    el.select?.();
  }
};

let saveTimer;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    api('/api/config', { origen: state.dir, destino: state.destDir, values: state.values }).catch(() => {});
  }, 400);
}

const imageUrl = (name) => `/api/image?dir=${encodeURIComponent(state.dir)}&name=${encodeURIComponent(name)}`;
const canPreview = (name) => !/\.rw2$/i.test(name);

function renderFields() {
  const v = state.values;
  const type = TYPES[v.tipo];
  const shown = new Set(visibleFields(v));
  for (const label of $$('[data-field]')) {
    const key = label.dataset.field;
    label.hidden = !shown.has(key);
    const text = type.labels[key];
    if (text) $('span', label).textContent = text;
  }
  for (const el of $$('[data-key]')) {
    if (el.value !== v[el.dataset.key]) el.value = v[el.dataset.key];
  }
}

function renderViewer() {
  const photo = $('#photo');
  const empty = $('#empty');
  const file = state.files[0];

  if (!file) {
    photo.hidden = true;
    photo.removeAttribute('src');
    empty.hidden = false;
    $('strong', empty).textContent = state.dir ? 'No hay fotos en esta carpeta' : 'Elige una carpeta de origen';
    $('span', empty).textContent = state.dir
      ? 'Formatos: jpg, jpeg, png, bmp, gif y rw2.'
      : 'Las fotos aparecerán aquí, de a una, en orden alfabético.';
  } else if (!canPreview(file)) {
    photo.hidden = true;
    photo.removeAttribute('src');
    empty.hidden = false;
    $('strong', empty).textContent = file;
    $('span', empty).textContent = 'Vista previa no disponible para archivos RW2; igual se puede renombrar.';
  } else {
    empty.hidden = true;
    photo.hidden = false;
    photo.src = imageUrl(file);
  }
  setZoom(1);

  const strip = $('#strip');
  strip.replaceChildren();
  for (const name of state.files.slice(1, 7)) {
    const box = document.createElement('div');
    box.className = 'thumb';
    if (canPreview(name)) {
      const img = new Image();
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = name;
      img.src = imageUrl(name);
      box.append(img);
    } else {
      box.classList.add('noprev');
      box.textContent = 'RW2';
    }
    const cap = document.createElement('span');
    cap.textContent = name;
    box.append(cap);
    strip.append(box);
  }
}

function renderStatus() {
  const left = state.files.length;
  const total = left + state.renamedCount;
  $('#progressText').textContent = !state.dir
    ? 'Sin carpeta de origen'
    : left
      ? `${state.renamedCount + 1} de ${total} · quedan ${left}`
      : state.renamedCount ? `Listo: ${state.renamedCount} fotos renombradas` : 'Sin fotos';
  $('#progressBar').style.width = total ? `${(state.renamedCount / total) * 100}%` : '0';

  $('#currentName').textContent = state.files[0] || '—';
  const result = buildName(state.values);
  const newEl = $('#newName');
  const hint = $('#hint');
  const ext = state.files[0] ? normExt(state.files[0]) : '';

  newEl.classList.toggle('invalid', Boolean(result.error));
  newEl.textContent = result.name ? result.name + ext : '—';
  hint.classList.toggle('error', false);

  let reason = result.error || '';
  if (!reason && !state.files[0]) reason = state.dir ? 'No quedan fotos por renombrar.' : 'Elige la carpeta de origen.';
  if (!reason && !state.destDir.trim()) reason = 'Elige la carpeta de destino.';
  hint.textContent = reason;
  $('#renameBtn').disabled = Boolean(reason) || state.busy;
  $('#undoBtn').disabled = !state.history.length || state.busy;

  const list = $('#historyList');
  list.replaceChildren();
  if (!state.history.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'Todavía no hay cambios en esta sesión.';
    list.append(li);
  }
  for (const h of state.history.slice(0, 8)) {
    const li = document.createElement('li');
    li.textContent = h.finalName;
    li.title = `${h.file} → ${h.finalName}`;
    list.append(li);
  }
}

function renderAll() {
  renderFields();
  renderViewer();
  renderStatus();
}

// ---------- zoom ----------

const ZOOM_MIN = 1;
const ZOOM_MAX = 12;

// x, y: esquina superior izquierda de la foto dentro del visor; fw, fh: tamaño ajustado (zoom 1).
const view = { zoom: 1, x: 0, y: 0, fw: 0, fh: 0 };

const clampAxis = (pos, size, room) => (size >= room
  ? Math.min(0, Math.max(room - size, pos))
  : Math.min(room - size, Math.max(0, pos)));

function applyView() {
  const photo = $('#photo');
  photo.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.zoom})`;
  $('#stage').classList.toggle('zoomed', view.zoom > 1);
  $('#zoomReset').textContent = `${Math.round(view.zoom * 100)}%`;
  $('#zoomOut').disabled = view.zoom <= ZOOM_MIN;
  $('#zoomIn').disabled = view.zoom >= ZOOM_MAX;
}

function clampView() {
  const stage = $('#stage');
  view.x = clampAxis(view.x, view.fw * view.zoom, stage.clientWidth);
  view.y = clampAxis(view.y, view.fh * view.zoom, stage.clientHeight);
}

// Ajusta la foto al visor (zoom 1) y conserva el zoom actual si el visor cambia de tamaño.
function layoutPhoto() {
  const stage = $('#stage');
  const photo = $('#photo');
  if (photo.hidden || !photo.naturalWidth) return;
  const ratio = photo.naturalWidth / photo.naturalHeight;
  view.fw = Math.min(stage.clientWidth, stage.clientHeight * ratio);
  view.fh = view.fw / ratio;
  photo.style.width = `${view.fw}px`;
  photo.style.height = `${view.fh}px`;
  if (view.zoom === 1) {
    view.x = (stage.clientWidth - view.fw) / 2;
    view.y = (stage.clientHeight - view.fh) / 2;
  } else {
    clampView();
  }
  applyView();
}

// `anchor` son coordenadas de pantalla (clientX/Y): el punto de la foto bajo ese lugar no se mueve.
function setZoom(level, anchor) {
  const stage = $('#stage');
  const next = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(level * 100) / 100));
  const rect = stage.getBoundingClientRect();
  const px = (anchor ? anchor.x : rect.left + rect.width / 2) - rect.left;
  const py = (anchor ? anchor.y : rect.top + rect.height / 2) - rect.top;

  // Punto de la foto (en píxeles ajustados) que está bajo el cursor antes de cambiar la escala.
  const u = (px - view.x) / view.zoom;
  const v = (py - view.y) / view.zoom;
  view.zoom = next;
  view.x = px - u * next;
  view.y = py - v * next;

  if (next === 1) layoutPhoto();
  else {
    clampView();
    applyView();
  }
}

// Sin `anchor`, el zoom se centra en el medio del visor (botones y teclado).
function zoomBy(factor, anchor) {
  if ($('#photo').hidden) return;
  setZoom(view.zoom * factor, anchor);
}

// ---------- acciones ----------

async function scan() {
  if (!state.dir.trim()) return;
  try {
    const data = await api('/api/scan', { dir: state.dir });
    state.dir = data.dir;
    state.files = data.files;
    $('#origen').value = state.dir;
    renderViewer();
    renderStatus();
    scheduleSave();
  } catch (e) {
    state.files = [];
    renderViewer();
    renderStatus();
    toast(e.message, true);
  }
}

async function renameCurrent() {
  if (state.busy || $('#renameBtn').disabled) return;
  const file = state.files[0];
  const result = buildName(state.values);
  if (!file || result.error) return;

  state.busy = true;
  renderStatus();
  const snapshot = { ...state.values };
  try {
    const res = await api('/api/rename', { dir: state.dir, name: file, destDir: state.destDir.trim(), base: result.name });
    state.history.unshift({ from: res.from, to: res.to, finalName: res.finalName, file, snapshot });
    state.files.shift();
    state.renamedCount += 1;
    state.counterArmed = true; // la próxima tecla 0-9 reinicia Nº Foto a 01
    const next = advance(snapshot);
    state.values = next.values;
    renderFields();
    focusField(next.focus);
    scheduleSave();
    toast(`Renombrada: ${res.finalName}`);
  } catch (e) {
    toast(e.message, true);
  } finally {
    state.busy = false;
    renderViewer();
    renderStatus();
  }
}

async function undoLast() {
  if (state.busy || !state.history.length) return;
  const last = state.history[0];
  state.busy = true;
  renderStatus();
  try {
    await api('/api/undo', { from: last.from, to: last.to });
    state.history.shift();
    state.renamedCount = Math.max(0, state.renamedCount - 1);
    state.counterArmed = false;
    state.values = { ...last.snapshot };
    const data = await api('/api/scan', { dir: state.dir });
    state.files = data.files;
    // La foto restaurada vuelve a ser la actual aunque el orden alfabético la ponga en otro lugar.
    const at = state.files.indexOf(last.file);
    if (at > 0) state.files.unshift(...state.files.splice(at, 1));
    renderFields();
    scheduleSave();
    toast(`Deshecho: ${last.file}`);
  } catch (e) {
    toast(e.message, true);
  } finally {
    state.busy = false;
    renderViewer();
    renderStatus();
  }
}

// ---------- selector de carpetas ----------

function pickFolder(title, startPath) {
  const dlg = $('#browser');
  const list = $('#browserList');
  const pathInput = $('#browserPath');
  let current = '';
  let parent = null;

  $('#browserTitle').textContent = title;

  async function load(p) {
    try {
      const data = await api(`/api/browse?path=${encodeURIComponent(p)}`);
      current = data.path;
      parent = data.parent;
      pathInput.value = current;
      list.replaceChildren();
      if (!data.dirs.length) {
        const li = document.createElement('li');
        li.className = 'muted';
        li.textContent = current ? 'Sin subcarpetas.' : 'Sin unidades disponibles.';
        list.append(li);
      }
      for (const d of data.dirs) {
        const li = document.createElement('li');
        li.textContent = d;
        li.addEventListener('click', () => load(current ? joinPath(current, d) : d));
        list.append(li);
      }
      $('#browserUp').disabled = parent === null;
      $('#browserPick').disabled = !current;
    } catch (e) {
      toast(e.message, true);
      if (p) load(''); // ruta inválida: se muestran las unidades para poder elegir otra
    }
  }

  return new Promise((resolve) => {
    const cleanup = (value) => {
      dlg.close();
      $('#browserUp').onclick = $('#browserCancel').onclick = $('#browserPick').onclick = pathInput.onkeydown = null;
      resolve(value);
    };
    $('#browserUp').onclick = () => parent !== null && load(parent);
    $('#browserCancel').onclick = () => cleanup(null);
    $('#browserPick').onclick = () => current && cleanup(current);
    pathInput.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        load(pathInput.value.trim());
      }
    };
    dlg.addEventListener('cancel', () => resolve(null), { once: true });
    if (dlg.open) dlg.close();
    dlg.showModal();
    load(startPath || '');
  });
}

const joinPath = (base, name) => (/[\\/]$/.test(base) ? base + name : `${base}${base.includes('/') && !base.includes('\\') ? '/' : '\\'}${name}`);

// ---------- eventos ----------

function bind() {
  for (const el of $$('[data-key]')) {
    el.addEventListener('input', () => {
      const key = el.dataset.key;
      state.values[key] = el.value;
      // Al cambiar Box Nº1 o la cantidad de cajas, se proponen las siguientes consecutivas.
      if (key === 'f1' || key === 'nbox') {
        if (TYPES[state.values.tipo].box) {
          const first = int(state.values.f1);
          if (first !== null) {
            state.values.f2 = pad(first + 1, 3);
            state.values.f3 = pad(first + 2, 3);
            state.values.f4 = pad(first + 3, 3);
          }
        }
      }
      if (key === 'tipo' || key === 'nbox' || key === 'f1') renderFields();
      renderStatus();
      scheduleSave();
    });

    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && el.dataset.key !== 'sondaje' && el.tagName === 'INPUT') {
        e.preventDefault();
        renameCurrent();
      } else if (/^[0-9]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey && state.counterArmed) {
        // Tras renombrar, cualquier dígito (0-9) reinicia Nº Foto a 01, igual que Esc,
        // sin tocar los demás campos; el dígito se escribe con normalidad.
        const counter = photoCounterKey(state.values.tipo);
        if (counter && el.dataset.key !== counter) {
          state.counterArmed = false;
          if (state.values[counter] !== '01') {
            state.values[counter] = '01';
            renderFields();
            renderStatus();
            scheduleSave();
          }
        }
      } else if (e.key === 'Escape') {
        state.counterArmed = false;
        const reset = resetForType(state.values);
        if (reset) {
          e.preventDefault();
          state.values = reset;
          renderFields();
          renderStatus();
          scheduleSave();
          focusField('hasta');
        }
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undoLast();
    }
  });

  fieldEl('tipo').addEventListener('change', () => {
    const t = state.values.tipo;
    // Valores iniciales al cambiar de tipo, como hacía la versión original.
    if (t === 'Special Photos') {
      state.values.desde = '01';
      state.values.hasta = '';
    } else if (t === 'SRK') {
      state.values.f1 = '01';
      state.values.desde = '';
    } else if (t === 'RTS' && !state.values.f1) {
      state.values.f1 = '01';
    }
    renderFields();
    renderStatus();
    scheduleSave();
  });

  $('#renameBtn').addEventListener('click', renameCurrent);
  $('#undoBtn').addEventListener('click', undoLast);

  for (const [id, key, title] of [['origen', 'dir', 'Carpeta de origen'], ['destino', 'destDir', 'Carpeta de destino']]) {
    const input = $(`#${id}`);
    input.addEventListener('input', () => {
      state[key] = input.value;
      renderStatus();
      scheduleSave();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (key === 'dir') scan();
      }
    });
    if (key === 'dir') input.addEventListener('change', scan);
    $(`#${id}Btn`).addEventListener('click', async () => {
      const chosen = await pickFolder(title, state[key]);
      if (!chosen) return;
      state[key] = chosen;
      input.value = chosen;
      if (key === 'dir') {
        state.renamedCount = 0;
        state.history = [];
        await scan();
        focusField(state.values.sondaje ? 'hasta' : 'sondaje');
      } else {
        renderStatus();
        scheduleSave();
      }
    });
  }

  $('#photo').addEventListener('load', layoutPhoto);
  new ResizeObserver(layoutPhoto).observe($('#stage'));

  $('#zoomIn').addEventListener('click', () => zoomBy(1.25));
  $('#zoomOut').addEventListener('click', () => zoomBy(1 / 1.25));
  $('#zoomReset').addEventListener('click', () => setZoom(1));

  const stage = $('#stage');
  // La rueda acerca o aleja justo donde está el puntero (también el gesto de pellizco del touchpad).
  stage.addEventListener('wheel', (e) => {
    if ($('#photo').hidden) return;
    e.preventDefault();
    const factor = Math.exp(-Math.max(-200, Math.min(200, e.deltaY)) * 0.002);
    zoomBy(factor, { x: e.clientX, y: e.clientY });
  }, { passive: false });

  stage.addEventListener('dblclick', (e) => {
    if ($('#photo').hidden) return;
    if (view.zoom > 1) setZoom(1);
    else setZoom(3, { x: e.clientX, y: e.clientY });
  });

  // Con zoom, arrastrar mueve la foto.
  let drag = null;
  stage.addEventListener('pointerdown', (e) => {
    if (view.zoom <= 1 || e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, left: view.x, top: view.y };
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('dragging');
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag) return;
    view.x = drag.left + (e.clientX - drag.x);
    view.y = drag.top + (e.clientY - drag.y);
    clampView();
    applyView();
  });
  const endDrag = () => {
    drag = null;
    stage.classList.remove('dragging');
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  // Atajos + / − / 0 solo fuera de los campos de texto, para no interferir al escribir.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
    if (typing) return;
    if (e.key === '+' || e.key === '=') zoomBy(1.25);
    else if (e.key === '-') zoomBy(1 / 1.25);
    else if (e.key === '0') setZoom(1);
  });

  $('#themeBtn').addEventListener('click', () => {
    const root = document.documentElement;
    const dark = root.dataset.theme
      ? root.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch { /* sin almacenamiento */ }
  });
}

async function init() {
  try {
    const saved = localStorage.getItem('theme');
    if (saved) document.documentElement.dataset.theme = saved;
  } catch { /* sin almacenamiento */ }

  bind();

  try {
    const cfg = await api('/api/config');
    state.dir = cfg.origen || '';
    state.destDir = cfg.destino || '';
    for (const k of VALUE_KEYS) {
      if (typeof cfg.values?.[k] === 'string') state.values[k] = cfg.values[k];
    }
    if (!TYPES[state.values.tipo]) state.values.tipo = DEFAULTS.tipo;
  } catch { /* primera ejecución */ }

  $('#origen').value = state.dir;
  $('#destino').value = state.destDir;
  renderAll();
  if (state.dir) await scan();
  focusField(state.values.sondaje ? 'hasta' : 'sondaje');
}

init();
