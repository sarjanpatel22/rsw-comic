// The Awakening. One loop reads the scroll and moves only what is on screen; it slows down when nobody scrolls.
// Holding a button plays a scene. Scrolling past it plays it too, and scrolling back rewinds it.
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const part = (p, a = 0, b = 1) => Math.min(1, Math.max(0, (p - a) / (b - a))), smooth = (p, a, b) => { const t = part(p, a, b); return t * t * (3 - 2 * t); };
  const rand = (a, b) => a + Math.random() * (b - a), near = (a, b, dt, speed = 8) => a + (b - a) * (1 - Math.exp(-dt * speed));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Sound: made on the spot, so there are no files to load. Off until asked for ----------
  let ac, out, noise, loud = false;
  const play = (src, len, vol, ...chain) => {
    const gain = ac.createGain(), t = ac.currentTime;
    gain.gain.setValueAtTime(vol, t); gain.gain.exponentialRampToValueAtTime(0.001, t + len);
    [src, ...chain, gain, out].reduce((a, b) => a.connect(b)); src.start(t); src.stop(t + len);
  };
  const tone = (from, to, len, vol, type = 'sine') => {
    if (!loud) return;
    const o = ac.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(from, ac.currentTime); o.frequency.exponentialRampToValueAtTime(to, ac.currentTime + len);
    play(o, len, vol);
  };
  const air = (len, vol, freq) => {
    if (!loud) return;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter();
    s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; play(s, len, vol, f);
  };
  const beats = {}, every = (name, ms, fn) => { const t = performance.now(); if (t - (beats[name] || 0) > ms) { beats[name] = t; fn(); } };
  const button = $('.sound');
  button.onclick = () => {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      out = ac.createDynamicsCompressor(); out.connect(ac.destination);               // keeps the loud scenes from crackling
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      noise.getChannelData(0).forEach((_, i, d) => { d[i] = rand(-1, 1); });
    }
    loud = !loud; ac[loud ? 'resume' : 'suspend']();
    button.textContent = loud ? 'Sound on' : 'Sound off'; button.setAttribute('aria-pressed', loud);
    tone(220, 440, 0.15, 0.2);
  };

  // ---------- The 3D canvas moves to whichever scene is on screen ----------
  const cv = document.createElement('canvas'); cv.id = 'ink'; cv.setAttribute('aria-hidden', 'true');
  let I = null;
  const start = () => {
    try { I = Ink(cv); } catch (e) { console.warn(e); }
    document.documentElement.classList.toggle('flat', !I);
    if (I && (navigator.deviceMemory <= 3 || navigator.hardwareConcurrency <= 4)) I.quality = 0.7;
  };
  start();
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); I = null; document.documentElement.classList.add('flat'); wake(); });      // phones do this to sleeping tabs
  cv.addEventListener('webglcontextrestored', () => { start(); pictures(); });

  // ---------- Hold a round button; with a mouse it follows the pointer and you can press anywhere ----------
  function hold(el, seconds, free) {                             // free: touching the picture itself works too
    const btn = $('.hold', el), stage = btn.parentNode, h = { x: 0.6, y: 0.6, down: false, full: false, mouse: false };
    let held = 0, bx, by;
    const press = () => { if (!h.full) { h.down = true; wake(); } }, lift = () => { if (h.down) { h.down = false; wake(); } };
    const track = (e) => { const r = stage.getBoundingClientRect(); h.x = (e.clientX - r.left) / r.width; h.y = (e.clientY - r.top) / r.height; h.mouse = e.pointerType === 'mouse'; wake(); };
    const mine = (e) => free || e.pointerType === 'mouse' || btn.contains(e.target);
    stage.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || h.down) track(e); });
    stage.addEventListener('pointerdown', (e) => { if (mine(e) && !e.button) { track(e); press(); } else h.mouse = false; });
    for (const e of ['pointerup', 'pointercancel', 'blur']) addEventListener(e, lift);
    for (const e of ['blur', 'keyup', 'lostpointercapture']) btn.addEventListener(e, lift);
    btn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) press(); } });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    h.step = (p, dt) => {                                       // returns how far the scene has played, 0 to 1
      if (p < 0.03 && h.full) { h.full = btn.hidden = false; held = 0; }
      held = part(held + dt / seconds * (h.down ? 1 : -1.5));
      const v = h.full ? 1 : Math.max(held, part(p, 0.35, 0.85));
      btn.style.setProperty('--c', v);
      if (v === 1 && seconds < 99) { h.full = btn.hidden = true; h.down = false; }
      if (h.mouse) { bx = near(bx ?? h.x, h.x, dt, 14); by = near(by ?? h.y, h.y, dt, 14); }
      btn.classList.toggle('follow', h.mouse);
      btn.style.transform = h.mouse ? `translate(${bx * stage.clientWidth}px, ${by * stage.clientHeight}px) translate(-50%, -50%)` : '';
      h.busy = !h.full && (h.down || held > 0 || (h.mouse && Math.abs(bx - h.x) + Math.abs(by - h.y) > 0.002));
      return v;
    };
    return h;
  }
  const slide = (el, p, a, b) => { el.style.transform = `translateY(${110 - part(p, a, b) * 240}vh)`; };         // a panel that passes by

  // ---------- The colour you pick stays with him to the end ----------
  const inks = ['#289ee6', '#ffcc1a', '#73cc38'];
  let chosen = -1;
  function pick(i, tell = true) {
    chosen = i; const c = Math.max(0, i), name = $$('.jar')[c].dataset.name;
    document.documentElement.style.setProperty('--pick', inks[c]);
    for (const img of $$('[data-tint]')) img.src = `img/${img.dataset.tint}-${c}.avif`;
    $('#picked').textContent = i < 0 ? 'Choose your power.' : name + '.';
    $('#scoop').textContent = `One scoop of ${name}.`;
    if (i >= 0 && tell) { tone(180, 720, 0.18, 0.3, 'triangle'); air(0.35, 0.4, 900); }
  }
  let hover = -1;
  $$('.jar').forEach((b, i) => {
    b.onclick = () => { pick(i); wake(); };
    b.onpointerenter = (e) => { if (e.pointerType === 'mouse') { hover = i; wake(); } };
    b.onpointerleave = () => { hover = -1; wake(); };
  });

  // ---------- Scenes: each gets its progress p (0 to 1) and returns true while something in it is alive ----------
  const rub = hold($('#ice'), 1e9, true), pour = hold($('#pour'), 2.6), rise = hold($('#rise'), 3), hand = $('.hand');
  let hx = 0.62, hy = 0.5, found = false;
  const turnUp = (on) => { found = on; $('#ice .hold').textContent = on ? 'Scroll down' : 'Hold & move'; $$('#ice .cap').forEach((c, i) => c.classList.toggle('on', on === !!i)); };
  $('#ice .hold').onclick = () => found && $('#step').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  const lift = [0, 0, 0], spin = [0.3, 0, -0.3];
  const scenes = {
    ice(p, el, t, dt, moving) {
      rub.step(0, dt);
      const s = part(p, 0.08, 0.8), tall = innerHeight > innerWidth, auto = !rub.down && s > 0 && s < 1;
      const x = rub.down || (rub.mouse && !auto) ? rub.x : 0.5 + Math.sin(s * 19) * (tall ? 0.27 : 0.15) + (s ? 0 : tall ? 0.2 : 0.14);
      const y = rub.down || (rub.mouse && !auto) ? rub.y : 0.28 + s * 0.46 + (s ? 0 : 0.26);
      hx = near(hx, x, dt, 12); hy = near(hy, y, dt, 12);
      const hard = rub.down || (auto && moving);
      hand.classList.toggle('on', hard);
      hand.style.transform = `translate(${hx * innerWidth - hand.clientWidth * 0.35}px, ${hy * el.firstElementChild.clientHeight - hand.clientHeight * 0.4}px) rotate(${(0.5 - hx) * 12}deg) scale(${hard ? 1.06 : 1})`;
      if (hard) every('rub', 90, () => air(0.12, 0.35, 2400));
      if (p > 0.05) this.left = true;
      else if (!p && this.left) { this.left = false; turnUp(false); if (I) I.clear(); }                         // back at the top: frozen over again
      if (I) {
        const bare = I.wipe(hx, 1 - hy, hard ? 1 : 0, dt, part(p, 0.7, 0.86));
        if (bare > 0.55 && !found) { turnUp(true); tone(220, 38, 1.4, 0.8, 'triangle'); air(0.9, 0.7, 300); }
        I.wall(0.55 + 0.45 * Math.sin(t * 2.4));
      }
      $('.stage', el).classList.toggle('on', found);
      return true;
    },
    hall(p, el, t, dt, moving, below) {
      const step = smooth(p, 0.46, 0.96) * 9, sway = Math.sin(step * Math.PI), come = smooth(p, 0.42, 0.68);
      if (I) I.hall({ flood: p > 0.1 ? 2 : (1 - below) * 0.55 + part(p, 0, 0.1) * 0.8, open: p > 0.2 ? 2 : part(p, 0.04, 0.2) * 1.35, walk: smooth(p, 0.1, 1) * 0.97, rise: 1 - smooth(p, 0.12, 0.42), turn: come * -0.45, time: t });
      slide($('.eyes', el), p, 0.26, 0.62); slide($('.foot', el), p, 0.56, 0.92);
      $('.back', el).style.transform = `translateY(${112 - come * 88 - Math.abs(sway) * 1.2}vh) rotate(${sway * 0.5}deg)`;
      if (this.step !== (this.step = Math.floor(step))) air(0.16, 1.6, 420);
      return p > 0.2;
    },
    choose(p, el, t, dt) {
      if (p > 0.86 && chosen < 0) pick(0);
      if (p < 0.02 && chosen >= 0) pick(-1);
      if (!I) return false;
      for (let i = 0; i < 3; i++) {
        lift[i] = near(lift[i], chosen === i ? 1 : hover === i ? 0.45 : 0, dt, 7);
        spin[i] = near(spin[i], chosen === i ? Math.sin(t * 0.9) * 0.35 : (1 - i) * 0.3 * (1 - p) + (hover === i ? 0.2 : 0), dt, 5);
      }
      const h = el.firstElementChild.clientHeight;
      I.shelf({ time: t, lift, spin }).forEach((s, i) => {
        const b = $$('.jar')[i], size = h * s.h * 4.2; b.style.cssText = `left:${s.x * 100}%;top:${s.y * 100}%;width:${size * 0.8}px;height:${size}px`;
      });
      return true;
    },
    pour(p, el, t, dt) {
      const v = pour.step(p, dt), on = v > 0.04 && v < 1, top = 975 - part(v, 0.1, 1) * 425, wave = on ? 9 : 3;
      $('.panel', el).classList.toggle('poured', v > 0.04);
      let d = `M350 1000V${top}`; for (let x = 350; x <= 650; x += 20) d += `L${x} ${(top + Math.sin(x * 0.045 + t * 7) * wave).toFixed(1)}`;
      $('.drink', el).setAttribute('d', d + 'V1000Z');
      let a = '', b = ''; if (on) for (let y = 366; y < Math.min(top + 20, 950); y += 34) { const w = 11 + Math.sin(y * 0.09 - t * 22) * 4, x = 501 + Math.sin(y * 0.02 + t * 5) * 3; a += `${a ? 'L' : 'M'}${(x - w).toFixed(1)} ${y}`; b = `L${(x + w).toFixed(1)} ${y}` + b; }
      $('.fall', el).setAttribute('d', a && a + b + 'Z');
      if (on) every('pour', 80, () => air(0.12, 0.4, 4200));
      return on || pour.busy;
    },
    gulp(p, el, t) {
      if (I) I.hall({ walk: 0.02 + p * 0.1, rise: 1.1 - p * 1.1, turn: -0.35, lit: I.PAPER, gloom: 0, empty: true, time: t });
      slide($('.close', el), p, 0, 0.6);
      $('.tint', el).style.clipPath = `inset(${100 - smooth(p, 0.28, 0.72) * 100}% 0 0 0)`;
      $$('.sfx', el).forEach((w, i) => {
        const said = p > 0.14 + i * 0.13 && p < 0.62;
        if (said && !w.classList.contains('on')) { tone(170, 430, 0.1, 0.5); setTimeout(tone, 110, 400, 150, 0.1, 0.35); }
        w.classList.toggle('on', said);
      });
      return false;
    },
    rise(p, el, t, dt) {
      const v = rise.step(p, dt), stage = $('.stage', el);
      if (I) I.beam(smooth(v, 0, 1), t);
      slide($('.eyes', el), p, -0.16, 0.52);
      const shake = calm || rise.full ? 0 : v * 5;
      $('.him', el).style.transform = `translate(${rand(-shake, shake)}px, ${104 - smooth(v, 0, 0.9) * 98 + Math.sin(t * 1.5) * 1.1 * v}vh) scale(${0.8 + v * 0.2})`;
      if (rise.full && !stage.classList.contains('on')) { tone(240, 30, 1.8, 0.8, 'triangle'); air(1.4, 1.2, 500); }
      stage.classList.toggle('on', rise.full);
      if (v && !rise.full) every('rise', 90, () => { air(0.07, v * 0.5, 2600); tone(60 + v * 110, 50 + v * 100, 0.1, v * 0.2, 'sawtooth'); });
      return v > 0;
    },
    title(p, el, t) {
      if (I) I.sky({ p: smooth(p, 0.28, 0.72), time: t, shut: part(p, 0.9, 1) * 1.35 });
      $$('#title h1 b').forEach((b, i) => {
        const k = part(p, 0.02 + i * 0.018, 0.16 + i * 0.018);
        b.style.clipPath = k < 1 ? `inset(${i % 2 ? 0 : 100 - Math.ceil(k * 5) * 20}% -10% ${i % 2 ? 100 - Math.ceil(k * 5) * 20 : 0}% -10%)` : 'none';
      });
      $('h1', el).style.transform = `translateY(${-smooth(p, 0.28, 0.62) * 110}vh)`;
      $('.him', el).style.transform = `translateY(${108 - smooth(p, 0.5, 0.74) * 92}vh)`;
      $('.him', el).style.opacity = 1 - part(p, 0.93, 0.99);
      const on = p > 0.76 && p < 0.95, stage = $('.stage', el);
      if (on && !stage.classList.contains('on')) { tone(200, 34, 1.4, 0.8, 'triangle'); air(0.8, 0.8, 420); }
      stage.classList.toggle('on', on);
      return true;
    },
  };
  const word = $('#title h1'), small = word.firstElementChild, letters = word.lastChild.textContent.trim();
  word.lastChild.remove(); word.setAttribute('aria-label', 'The Awakening');
  small.after(...[...letters].map((c) => Object.assign(document.createElement('b'), { textContent: c })));
  $('.snow').innerHTML = `<path d="M0 150C180 110 330 60 560 96S930 170 1130 108 1480 70 1600 120V420H0Z"/>` + Array.from({ length: 90 }, (_, i) => {
    const x = (i * 97.3) % 1600, y = 175 + (i * 53) % 190, w = 14 + (i * 31) % 44; return `<path d="M${x} ${y}q${w / 2}-7 ${w} 0" fill="none"/>`; }).join('');
  pick(-1, false);
  let wide;
  const pictures = () => { wide = innerWidth; if (I) for (const c of $$('[data-still]')) I.still(c, () => (c.dataset.still === 'stone' ? I.stone() : I.hall({ walk: 0.12, lit: I.PAPER, sky: I.PAPER, gloom: 0.25, empty: true }))); wake(); };

  // ---------- The loop ----------
  const list = $$('main > section:not(#end)').map((el) => ({
    el, p: 0, run: scenes[el.id], gl: ['ice', 'hall', 'choose', 'gulp', 'rise', 'title'].includes(el.id),
    caps: $$('.cap[data-on]', el).map((c) => [c, ...c.dataset.on.split(' ')]), drift: $$('[data-drift]', el), boxes: $$('.cap', el),
  }));
  let raf = 0, timer = 0, last = 0, pace = 16, steady = 0, lastY = 0, pull = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000), ease = calm ? 1 : 1 - Math.exp(-dt * 11);                     // softens the steps of a mouse wheel
    if (steady++ > 3) pace += (Math.min(now - last, 60) - pace) * 0.04;
    if (pace > 23 && I && I.quality > 0.5) { I.quality = Math.max(0.5, I.quality * 0.75); pace = 16; }                                            // weak phone: fewer dots, same picture
    last = now; raf = 0; pull = near(pull, Math.max(-14, Math.min(14, (scrollY - lastY) * 0.35)), dt, 14); lastY = scrollY;
    let moving = Math.abs(pull) > 0.2, alive = false, owner = null;
    for (const s of list) {
      const r = s.el.getBoundingClientRect(), below = r.top > innerHeight;
      if (r.bottom < 0 || (below && !s.p)) continue;
      const to = below ? 0 : s.run ? part(-r.top, 0, r.height - s.el.firstElementChild.offsetHeight) : part(innerHeight - r.top, 0, innerHeight + r.height);
      s.p = below || Math.abs(to - s.p) < 0.0003 ? to : s.p + (to - s.p) * ease;
      const going = s.p !== to; moving ||= going;
      if (below) { s.p = 0; continue; }
      if (s.gl && !owner) { owner = s.el; if (cv.parentNode !== s.el.firstElementChild) s.el.firstElementChild.prepend(cv); }
      const keep = I; if (s.gl && owner !== s.el) I = null;                                                        // its neighbour still has the canvas
      if (s.run && scenes[s.el.id](s.p, s.el, now / 1000, dt, going, Math.max(0, r.top / innerHeight))) alive = true;
      I = keep;
      for (const x of s.drift) x.style.transform = `translateY(${((0.5 - s.p) * x.dataset.drift).toFixed(2)}${x.tagName === 'image' ? '%' : 'vh'})`;
      for (const [c, a, b] of s.caps) c.classList.toggle('on', s.p >= a && s.p <= b);
      for (const b of s.boxes) b.style.setProperty('--v', pull.toFixed(1));
    }
    $('.mark').style.transform = `translateY(${scrollY / (document.documentElement.scrollHeight - innerHeight) * 88}vh)`;
    moving ||= [rub, pour, rise].some((h) => h.busy);
    clearTimeout(timer);
    if (moving) raf = requestAnimationFrame(frame);
    else { steady = 0; if (alive && !calm) timer = setTimeout(() => { raf ||= requestAnimationFrame((t) => { last = t - 70; frame(t); }); }, 70); }   // drawn on twos
  }
  function wake() { if (!raf) { clearTimeout(timer); steady = 0; last = performance.now() - 8; raf = requestAnimationFrame(frame); } }
  addEventListener('scroll', wake, { passive: true }); addEventListener('resize', () => (innerWidth === wide ? wake() : pictures())); addEventListener('ink', pictures); pictures();
})();
