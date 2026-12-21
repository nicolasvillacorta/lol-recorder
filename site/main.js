// Reproductor de ejemplo: el cabezal recorre una partida de 31:40 y marca cada evento al pasar.
(() => {
  const GAME = 31 * 60 + 40; // duración de la partida de ejemplo, en segundos
  const LOOP_MS = 16000; // cuánto tarda el cabezal en recorrerla
  const EVENTS = [
    { t: 3 * 60 + 12, type: 'kill', label: 'Primera sangre' },
    { t: 6 * 60 + 40, type: 'assist', label: 'Asistencia en la bot' },
    { t: 8 * 60 + 5, type: 'obj', label: 'Dragón infernal' },
    { t: 9 * 60 + 50, type: 'death', label: 'Te emboscaron en el río' },
    { t: 12 * 60 + 30, type: 'struct', label: 'Primera torre' },
    { t: 14 * 60 + 32, type: 'kill', label: 'Triple asesinato', tall: true },
    { t: 15 * 60 + 10, type: 'obj', label: 'Larvas del Vacío' },
    { t: 17 * 60 + 48, type: 'assist', label: 'Pelea en el medio' },
    { t: 19 * 60 + 20, type: 'obj', label: 'Atakhan' },
    { t: 21 * 60 + 2, type: 'death', label: 'Muerte en la jungla' },
    { t: 22 * 60 + 45, type: 'kill', label: 'Doble asesinato' },
    { t: 24 * 60 + 30, type: 'obj', label: 'Barón Nashor', tall: true },
    { t: 26 * 60 + 15, type: 'struct', label: 'Inhibidor destruido' },
    { t: 28 * 60 + 40, type: 'kill', label: '¡Ace de tu equipo!', tall: true },
    { t: 31 * 60 + 25, type: 'struct', label: 'Victoria' },
  ];
  const COLOR = {
    kill: 'var(--k-kill)', death: 'var(--k-death)', assist: 'var(--k-assist)',
    obj: 'var(--k-obj)', struct: 'var(--k-struct)',
  };
  const NAME = { kill: 'Asesinato', death: 'Muerte', assist: 'Asistencia', obj: 'Objetivo', struct: 'Estructura' };

  const $ = (id) => document.getElementById(id);
  const marksEl = $('track-marks');
  const head = $('track-head');
  const fill = $('track-fill');
  const time = $('readout-time');
  const label = $('readout-label');
  if (!marksEl) return;

  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  const buttons = EVENTS.map((e, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mark' + (e.tall ? ' tall' : '');
    b.style.left = `${(e.t / GAME) * 100}%`;
    b.style.setProperty('--c', COLOR[e.type]);
    b.setAttribute('aria-label', `${fmt(e.t)}, ${NAME[e.type]}: ${e.label}`);
    b.addEventListener('click', () => seek(e.t - 2, i));
    marksEl.appendChild(b);
    return b;
  });

  let pos = 0; // segundo de juego actual
  let shown = -1;
  let last = 0;
  let holdUntil = 0;
  let visible = true;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function show(i) {
    if (i === shown) return;
    shown = i;
    if (i < 0) {
      label.textContent = 'Empieza la partida';
      label.style.color = '';
      return;
    }
    const e = EVENTS[i];
    label.textContent = e.label;
    label.style.color = COLOR[e.type];
    label.classList.remove('flash');
    void label.offsetWidth;
    label.classList.add('flash');
  }

  function render() {
    const pct = (pos / GAME) * 100;
    head.style.left = pct + '%';
    fill.style.width = pct + '%';
    time.textContent = fmt(pos);
    let current = -1;
    EVENTS.forEach((e, i) => {
      const hit = e.t <= pos;
      buttons[i].classList.toggle('hit', hit);
      if (hit) current = i;
    });
    show(current);
  }

  function seek(t, i) {
    pos = Math.max(0, t);
    holdUntil = performance.now() + 3500;
    render();
    if (i !== undefined) show(i);
  }

  function frame(now) {
    if (!last) last = now;
    const dt = now - last;
    last = now;
    if (visible && now > holdUntil) {
      pos += (dt / LOOP_MS) * GAME;
      if (pos > GAME + 2) pos = 0;
      render();
    }
    requestAnimationFrame(frame);
  }

  // Clic en la pista (fuera de un marcador): saltar a ese punto
  $('track').addEventListener('click', (ev) => {
    if (ev.target.closest('.mark')) return;
    const r = ev.currentTarget.getBoundingClientRect();
    seek(((ev.clientX - r.left) / r.width) * GAME);
  });

  if (reduce) {
    pos = 14 * 60 + 40; // estado fijo: después del triple asesinato
    render();
  } else {
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; }, { threshold: 0.15 }).observe($('deck'));
    requestAnimationFrame(frame);
  }

  // Borde del encabezado al hacer scroll
  const top = document.querySelector('.top');
  const onScroll = () => top.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();
