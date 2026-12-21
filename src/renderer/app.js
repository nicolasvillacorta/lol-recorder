// `api` lo expone preload.js como global (window.api)
const $ = (s) => document.querySelector(s);

const TYPES = {
  kill: { label: 'Asesinatos', color: 'var(--kill)' },
  death: { label: 'Muertes', color: 'var(--death)' },
  assist: { label: 'Asistencias', color: 'var(--assist)' },
  highlight: { label: 'Destacados', color: 'var(--highlight)' },
  objective: { label: 'Objetivos', color: 'var(--objective)' },
  structure: { label: 'Estructuras', color: 'var(--structure)' },
};
const MODES = {
  CLASSIC: 'Grieta del Invocador', ARAM: 'ARAM', CHERRY: 'Arena', URF: 'URF', ARURF: 'ARURF',
  ONEFORALL: 'Uno para todos', NEXUSBLITZ: 'Nexus Blitz', ULTBOOK: 'Libro de definitivas',
  PRACTICETOOL: 'Herramienta de práctica', TUTORIAL: 'Tutorial', SWIFTPLAY: 'Partida rápida', STRAWBERRY: 'Enjambre',
};

let recordings = [];
let current = null;
let status = { state: 'idle' };
let ddVersion = null;
const active = new Set(Object.keys(TYPES));

const video = $('#video');
const EMPTY_HTML = $('#empty').innerHTML;

// ---------- utilidades ----------
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmt(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const mm = h ? String(m).padStart(2, '0') : m;
  return (h ? h + ':' : '') + mm + ':' + String(s).padStart(2, '0');
}
function fmtDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('es', { day: '2-digit', month: 'short' }) + ' · ' + d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
}
function fmtSize(b) {
  return b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : Math.round(b / 1e6) + ' MB';
}
function resultBadge(r) {
  if (r.manual || r.recovered) return `<span class="badge manual">${r.recovered ? 'Recuperada' : 'Manual'}</span>`;
  if (r.result === 'Win') return '<span class="badge win">Victoria</span>';
  if (r.result === 'Lose') return '<span class="badge lose">Derrota</span>';
  return '';
}
const SCREEN_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>';
function iconHtml(r) {
  if (r.manual || r.recovered) return SCREEN_ICON;
  const initials = esc((r.champion || '?').slice(0, 2));
  if (ddVersion && r.championKey) {
    const url = `https://ddragon.leagueoflegends.com/cdn/${ddVersion}/img/champion/${encodeURIComponent(r.championKey)}.png`;
    return `<img src="${url}" alt="" data-fallback="${initials}">`;
  }
  return initials;
}
document.addEventListener('error', (e) => {
  const img = e.target;
  if (img.tagName === 'IMG' && img.dataset.fallback !== undefined) img.replaceWith(document.createTextNode(img.dataset.fallback));
}, true);

// ---------- biblioteca ----------
let modeFilter = 'all';
let resultFilter = '';

const ICONS = {
  all: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/></svg>',
  CLASSIC: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
  ARAM: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17h18M5 17V9M19 17V9M3 9c4-4 14-4 18 0"/></svg>',
  CHERRY: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/></svg>',
  other: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9h12a3 3 0 0 1 3 3v3a3 3 0 0 1-5.4 1.8L14 15h-4l-1.6 1.8A3 3 0 0 1 3 15v-3a3 3 0 0 1 3-3z"/><path d="M8 11v3M6.5 12.5h3"/></svg>',
  manual: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
};
const groupOf = (r) => (r.manual || r.recovered ? 'manual' : r.gameMode || 'other');
const groupLabel = (g) => (g === 'all' ? 'Todas' : g === 'manual' ? 'Manuales' : g === 'other' ? 'Otros' : MODES[g] || g);

async function loadLibrary() {
  try {
    recordings = await api.listRecordings();
  } catch (err) {
    // No mostrar "no hay nada" cuando en realidad no se pudo leer la carpeta
    recordings = [];
    renderModes();
    renderList();
    $('#lib-count').textContent = '';
    if (current) closePlayer();
    $('#empty').innerHTML = `<h3>No se pudieron leer las grabaciones</h3><p>${esc(err && err.message ? err.message : err)}</p><p class="muted">Revisá la carpeta en <b>Ajustes</b> o tocá <b>Abrir carpeta</b>.</p>`;
    $('#empty').hidden = false;
    return;
  }
  $('#empty').innerHTML = EMPTY_HTML;
  if (modeFilter !== 'all' && !recordings.some((r) => groupOf(r) === modeFilter)) modeFilter = 'all';
  renderModes();
  renderList();
  if (current && !recordings.find((r) => r.id === current.id)) closePlayer();
  if (!current && recordings.length) select(recordings[0].id, false);
  $('#empty').hidden = !!current;
}

function renderModes() {
  const counts = new Map();
  for (const r of recordings) counts.set(groupOf(r), (counts.get(groupOf(r)) || 0) + 1);
  // Modos con partidas, de más a menos; "Manuales" siempre al final
  const groups = [...counts.keys()].filter((g) => g !== 'manual').sort((a, b) => counts.get(b) - counts.get(a));
  if (counts.has('manual')) groups.push('manual');
  const items = [['all', recordings.length], ...groups.map((g) => [g, counts.get(g)])];
  $('#modes').innerHTML = items
    .map(([g, n]) => `<li><button type="button" class="mode" data-mode="${esc(g)}"${g === modeFilter ? ' aria-current="true"' : ''}>${ICONS[g] || ICONS.other}<span class="label">${esc(groupLabel(g))}</span><span class="count">${n}</span></button></li>`)
    .join('');
}

$('#modes').addEventListener('click', (e) => {
  const b = e.target.closest('.mode');
  if (!b) return;
  modeFilter = b.dataset.mode;
  renderModes();
  renderList();
  $(`#modes .mode[data-mode="${CSS.escape(modeFilter)}"]`)?.focus();
});

function filtered() {
  const q = $('#q').value.trim().toLowerCase();
  return recordings.filter((r) =>
    (modeFilter === 'all' || groupOf(r) === modeFilter) &&
    (!resultFilter || r.result === resultFilter) &&
    (!q || String(r.champion || '').toLowerCase().includes(q)));
}

function resultCell(r) {
  if (r.manual || r.recovered) return `<span class="res other">${r.recovered ? 'Recuperada' : 'Manual'}</span>`;
  if (r.result === 'Win') return '<span class="res win">Victoria</span>';
  if (r.result === 'Lose') return '<span class="res lose">Derrota</span>';
  return '<span class="res other">Sin resultado</span>';
}

function renderList() {
  const focusedId = document.activeElement && document.activeElement.closest('#list .row-open')?.dataset.id;
  const rows = filtered();
  $('#lib-count').textContent = recordings.length ? (rows.length === recordings.length ? `${rows.length} ${rows.length === 1 ? "partida" : "partidas"}` : `${rows.length} de ${recordings.length}`) : '';
  $('#no-match').hidden = !(recordings.length && !rows.length);
  $('#list').innerHTML = rows
    .map((r) => {
      const isCurrent = current && current.id === r.id;
      const plain = r.manual || r.recovered;
      return `<tr class="${isCurrent ? 'active' : ''}">
        <td><button type="button" class="row-open" data-id="${esc(r.id)}"${isCurrent ? ' aria-current="true"' : ''}><span class="champ-icon">${iconHtml(r)}</span>${esc(r.champion)}</button></td>
        <td>${resultCell(r)}</td>
        <td class="num">${plain ? '' : `${r.kills}/${r.deaths}/${r.assists}`}</td>
        <td>${plain ? '' : esc(MODES[r.gameMode] || r.gameMode || '')}</td>
        <td class="num">${fmt(r.duration)}</td>
        <td class="num">${fmtDate(r.createdAt)}</td>
        <td class="num">${fmtSize(r.size)}</td>
      </tr>`;
    })
    .join('');
  // El innerHTML nuevo borra el foco: devolverlo a la misma fila
  if (focusedId) {
    const again = [...document.querySelectorAll('#list .row-open')].find((c) => c.dataset.id === focusedId);
    if (again) again.focus();
  }
}

$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('.row-open');
  if (b) select(b.dataset.id, true);
});
$('#q').addEventListener('input', renderList);
$('#result-filter').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  resultFilter = b.dataset.result;
  document.querySelectorAll('#result-filter button').forEach((x) => {
    x.classList.toggle('on', x === b);
    x.setAttribute('aria-pressed', String(x === b));
  });
  renderList();
});
$('#btn-panel').addEventListener('click', () => {
  const collapsed = $('.stage').classList.toggle('collapsed');
  $('#btn-panel').setAttribute('aria-expanded', String(!collapsed));
  if (current) renderScale(duration());
});
window.addEventListener('resize', () => current && renderScale(duration()));

// ---------- reproductor ----------
function select(id, autoplay) {
  const r = recordings.find((x) => x.id === id);
  if (!r) return;
  current = r;
  $('#empty').hidden = true;
  $('#player').hidden = false;
  $('#p-title').innerHTML = `${esc(r.champion)} ${resultBadge(r)}`;
  const parts = [];
  if (!r.manual && !r.recovered) {
    parts.push(`${r.kills}/${r.deaths}/${r.assists} KDA`, `${r.cs} CS`);
    if (r.gameMode) parts.push(MODES[r.gameMode] || r.gameMode);
  }
  parts.push(fmtDate(r.createdAt), fmt(r.duration));
  if (r.hasAudio === false) parts.push('sin audio');
  $('#p-sub').textContent = parts.join(' · ');
  video.src = r.videoUrl;
  video.playbackRate = Number($('#speeds .on').dataset.speed);
  if (autoplay) video.play().catch(() => {});
  renderList();
  renderFilters();
  renderEvents();
}

function closePlayer() {
  current = null;
  video.removeAttribute('src');
  video.load();
  $('#player').hidden = true;
  $('#empty').hidden = false;
}

const duration = () => (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : current ? current.duration : 0);
const visibleEvents = () => (current ? current.events.filter((e) => active.has(e.type)) : []);

function renderFilters() {
  const counts = {};
  for (const e of current.events) counts[e.type] = (counts[e.type] || 0) + 1;
  $('#filters').innerHTML = Object.entries(TYPES)
    .filter(([k]) => counts[k])
    .map(([k, t]) => `<button type="button" class="chip ${active.has(k) ? 'on' : ''}" data-type="${k}" aria-pressed="${active.has(k)}"><span class="sw" style="background:${t.color}"></span>${t.label} ${counts[k]}</button>`)
    .join('');
}

$('#filters').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  const k = chip.dataset.type;
  active.has(k) ? active.delete(k) : active.add(k);
  renderFilters();
  renderEvents();
});

// Marcas de minuto en la línea de tiempo y etiquetas cada pocos minutos
function renderScale(dur) {
  if (!dur) { $('#tl-ticks').innerHTML = ''; $('#tl-scale').innerHTML = ''; return; }
  const min = dur / 60;
  // Etiquetas separadas al menos 56 px, según el ancho real de la barra
  const pxPerMin = ($('#timeline').clientWidth || 600) / min;
  const step = [1, 2, 5, 10, 15, 30].find((m) => m * pxPerMin >= 56) || 30; // minutos entre etiquetas
  let ticks = '', labels = '<span style="left:0">0:00</span>';
  for (let m = 1; m * 60 < dur; m++) {
    const left = ((m * 60) / dur) * 100;
    const major = m % step === 0;
    ticks += `<div class="tick${major ? ' major' : ''}" style="left:${left}%"></div>`;
    if (major && left < 96) labels += `<span style="left:${left}%">${m}:00</span>`;
  }
  $('#tl-ticks').innerHTML = ticks;
  $('#tl-scale').innerHTML = labels;
}

function renderEvents() {
  const evs = visibleEvents();
  const dur = duration();
  renderScale(dur);
  $('#tl-markers').innerHTML = dur
    ? evs.map((e, i) => `<div class="marker" data-i="${i}" title="${fmt(e.t)} — ${esc(e.label)}" style="left:${(e.t / dur) * 100}%;background:${TYPES[e.type].color}"></div>`).join('')
    : '';
  $('#event-list').innerHTML = evs.length
    ? evs.map((e, i) => `<button class="ev" data-i="${i}"><span class="sw" style="background:${TYPES[e.type].color}"></span><span class="t">${fmt(e.t)}</span><span>${esc(e.label)}</span></button>`).join('')
    : `<p class="muted">${current.manual || current.recovered ? 'Las grabaciones manuales no tienen eventos.' : 'No hay eventos para los filtros elegidos.'}</p>`;
  updateNow();
}

// Saltar unos segundos antes del evento para ver la jugada completa
function jumpTo(e) {
  video.currentTime = Math.max(0, e.t - 6);
  video.play().catch(() => {});
}

$('#tl-markers').addEventListener('click', (ev) => {
  const m = ev.target.closest('.marker');
  if (!m) return;
  ev.stopPropagation();
  jumpTo(visibleEvents()[Number(m.dataset.i)]);
});
$('#event-list').addEventListener('click', (ev) => {
  const b = ev.target.closest('.ev');
  if (b) jumpTo(visibleEvents()[Number(b.dataset.i)]);
});
$('#timeline').addEventListener('click', (ev) => {
  const rect = ev.currentTarget.getBoundingClientRect();
  video.currentTime = ((ev.clientX - rect.left) / rect.width) * duration();
});

function updateNow() {
  const dur = duration();
  $('#tl-progress').style.width = dur ? `${(video.currentTime / dur) * 100}%` : '0';
  const t = video.currentTime;
  document.querySelectorAll('.ev').forEach((el) => {
    const e = visibleEvents()[Number(el.dataset.i)];
    el.classList.toggle('now', !!e && t >= e.t - 6 && t <= e.t + 4);
  });
}
video.addEventListener('timeupdate', updateNow);
video.addEventListener('loadedmetadata', renderEvents);

function stepEvent(dir) {
  const t = video.currentTime;
  const evs = visibleEvents();
  const target = dir > 0 ? evs.find((e) => e.t - 6 > t + 0.5) : [...evs].reverse().find((e) => e.t - 6 < t - 1.5);
  if (target) jumpTo(target);
}
$('#btn-next').onclick = () => stepEvent(1);
$('#btn-prev').onclick = () => stepEvent(-1);

$('#speeds').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  document.querySelectorAll('#speeds button').forEach((x) => {
    x.classList.toggle('on', x === b);
    x.setAttribute('aria-pressed', String(x === b));
  });
  video.playbackRate = Number(b.dataset.speed);
});

$('#btn-show').onclick = () => current && api.showInFolder(current.id);
$('#btn-delete').onclick = async () => {
  if (!current) return;
  if (!confirm(`¿Mover a la Papelera la grabación de ${current.champion} (${fmtDate(current.createdAt)})?`)) return;
  const id = current.id;
  closePlayer();
  await api.deleteRecording(id);
};

document.addEventListener('keydown', (e) => {
  if (!current || e.target.closest('input, select, textarea, dialog')) return;
  const k = e.key.toLowerCase();
  // Espacio sobre un botón con foco lo pulsa, no pausa el video
  if (k === ' ' && e.target.closest('button, a, summary')) return;
  if (k === ' ') { e.preventDefault(); video.paused ? video.play() : video.pause(); }
  else if (k === 'arrowleft') { e.preventDefault(); video.currentTime -= 5; }
  else if (k === 'arrowright') { e.preventDefault(); video.currentTime += 5; }
  else if (k === 'j') video.currentTime -= 10;
  else if (k === 'l') video.currentTime += 10;
  else if (k === 'n') stepEvent(1);
  else if (k === 'p') stepEvent(-1);
  else if (k === 'f') document.fullscreenElement ? document.exitFullscreen() : video.requestFullscreen();
});

// ---------- estado de grabación ----------
function renderStatus() {
  const el = $('#status');
  el.className = 'rec-card ' + status.state;
  document.body.dataset.rec = status.state; // la luz REC del logo lee este estado
  let text = 'Esperando partida…';
  if (status.state === 'starting') text = 'Iniciando grabación…';
  else if (status.state === 'saving') text = 'Guardando grabación…';
  else if (status.state === 'recording') {
    const elapsed = fmt((Date.now() - status.startedAt) / 1000);
    text = status.manual ? `Grabando pantalla · ${elapsed}` : `Grabando${status.champion ? ' · ' + status.champion : ''} · ${elapsed}`;
  }
  $('#status-text').textContent = text;
  const btn = $('#btn-manual');
  const recManual = status.manual && (status.state === 'recording' || status.state === 'starting');
  btn.textContent = recManual ? 'Detener' : 'Grabar ahora';
  btn.classList.toggle('rec', recManual);
  btn.disabled = (status.state !== 'idle' && !recManual) || status.state === 'starting';
  btn.title = btn.disabled && !recManual ? 'Ya se está grabando una partida' : '';
  const err = $('#error');
  err.hidden = !status.error;
  err.textContent = status.error || '';
}
api.onStatus((s) => { status = s; renderStatus(); renderUpdate(); });
setInterval(() => status.state === 'recording' && renderStatus(), 1000);

$('#btn-manual').onclick = () => (status.manual ? api.stopManual() : api.startManual());
$('#btn-folder').onclick = () => api.openFolder();

// ---------- ajustes ----------
const FIELDS = ['outputDir', 'height', 'fps', 'quality', 'monitor', 'systemAudio', 'startWithWindows', 'closeToTray', 'micDeviceId', 'micVolume', 'encoder', 'captureMethod', 'ffmpegPath'];

async function fillMics(selected) {
  const sel = $('#s-micDeviceId');
  try {
    // Pedir el micrófono una vez para que Chromium muestre los nombres de los dispositivos
    const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
    tmp.getTracks().forEach((t) => t.stop());
  } catch { /* sin micrófono */ }
  const devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
  sel.innerHTML = '<option value="">Sin micrófono</option>' + devices.map((d) => `<option value="${esc(d.deviceId)}">${esc(d.label || 'Micrófono')}</option>`).join('');
  sel.value = devices.some((d) => d.deviceId === selected) ? selected : '';
}

$('#btn-settings').onclick = async () => {
  const s = await api.getSettings();
  for (const f of FIELDS) {
    const el = $('#s-' + f);
    if (el.type === 'checkbox') el.checked = !!s[f];
    else if (f !== 'micDeviceId') el.value = String(s[f] ?? '');
  }
  $('#s-info').textContent = status.encoder ? `Última grabación: ${status.encoder} · ${status.method}` : '';
  $('#settings').showModal();
  fillMics(s.micDeviceId);
};

$('#s-choose').onclick = async () => {
  const dir = await api.chooseFolder();
  if (dir) $('#s-outputDir').value = dir;
};

$('#settings').addEventListener('close', async () => {
  if ($('#settings').returnValue !== 'save') return;
  const patch = {};
  for (const f of FIELDS) {
    const el = $('#s-' + f);
    patch[f] = el.type === 'checkbox' ? el.checked : el.value;
  }
  for (const f of ['height', 'fps', 'monitor', 'micVolume']) patch[f] = Number(patch[f]);
  patch.ffmpegPath = patch.ffmpegPath.trim();
  await api.saveSettings(patch);
  loadLibrary();
});

// ---------- inicio ----------
// ---------- actualizaciones ----------
let update = { state: 'idle' };
function renderUpdate() {
  const btn = $('#btn-update');
  btn.hidden = update.state !== 'ready';
  if (btn.hidden) return;
  const busy = status && (status.state === 'recording' || status.state === 'starting' || status.state === 'saving');
  btn.disabled = !!busy;
  $('#update-text').textContent = `Actualizar a v${update.version}`;
  btn.title = busy
    ? 'Se puede actualizar cuando termine la grabación'
    : `Instala la versión ${update.version} y vuelve a abrir LoL Recorder (tenés la ${update.current})`;
}
$('#btn-update').onclick = async () => {
  $('#update-text').textContent = 'Instalando…';
  $('#btn-update').disabled = true;
  if (!(await api.installUpdate())) renderUpdate();
};
api.onUpdate((u) => { update = u; renderUpdate(); });
api.getUpdate().then((u) => {
  update = u;
  $('#app-version').textContent = `Versión ${u.current}`;
  renderUpdate();
});

api.onLibraryChanged(loadLibrary);
api.getStatus().then((s) => { status = s; renderStatus(); });
loadLibrary();
fetch('https://ddragon.leagueoflegends.com/api/versions.json')
  .then((r) => r.json())
  .then((v) => { ddVersion = v[0]; renderList(); })
  .catch(() => { /* sin internet: se muestran iniciales */ });
