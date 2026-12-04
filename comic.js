// The Awakening. No libraries: one loop reads the scroll and moves only the scene on screen, and it sleeps when
// nothing moves. Holding a button plays a scene; scrolling past it plays it too, and scrolling back rewinds it.
(() => {
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const part = (p, a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));
  const rand = (a, b) => a + Math.random() * (b - a);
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

  // ---------- Hold a button to play a scene; letting go rewinds it. Scrolling on plays it too ----------
  function hold(section, ms, paint, done) {
    const btn = $('.hold', section);
    let held = 0, scrolled = 0, down = false, full = false, last = 0, raf = 0;
    const show = () => {
      if (full) return;
      const v = Math.max(held, scrolled);
      btn.style.setProperty('--c', v); paint(v);
      if (v === 1) { full = btn.hidden = true; down = false; done(true); }
    };
    const tick = (now) => {
      held = part(held + Math.min(50, now - last) / ms * (down ? 1 : -1.5), 0, 1); last = now; raf = 0;
      show();
      if (!full && (down || held)) raf = requestAnimationFrame(tick);
    };
    const press = () => { down = true; last = performance.now(); raf ||= requestAnimationFrame(tick); };
    const lift = () => { down = false; };
    btn.addEventListener('pointerdown', press);
    for (const e of ['pointerup', 'pointerleave', 'pointercancel', 'blur', 'keyup']) btn.addEventListener(e, lift);
    btn.addEventListener('keydown', (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (!e.repeat) press(); });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    return (p) => {                                             // called with the scene's scroll position
      if (p < 0.03 && full) { full = btn.hidden = false; held = 0; done(false); }
      scrolled = part(p, 0.3, 0.85); show();
    };
  }

  // ---------- The cave's rings of ice (the nearest is a mirrored copy of the one behind it), and its snow ----------
  const ice = $$('.arch').pop(), copy = ice.cloneNode(true); copy.classList.add('flip'); ice.after(copy);
  const arches = $$('.arch'), distance = [2.59, 1.84, 1.42, 1];
  const flakes = document.createElement('canvas'), pen = flakes.getContext('2d');
  flakes.width = 550; flakes.height = 600; pen.fillStyle = '#f6efdf';
  for (let i = 0; i < 34; i++) { pen.beginPath(); pen.arc(rand(6, 544), rand(6, 594), rand(0.8, 3.6), 0, 7); pen.fill(); }
  $('#cave').style.setProperty('--snow', `url(${flakes.toDataURL()})`);

  // ---------- Scenes ----------
  const scenes = {
    cover(p, el) {
      $('.mask', el).style.transform = `scale(${Math.exp(part(p, 0.04, 0.95) * 3)})`;
      const t = part(p, 0.02, 0.4);
      for (const x of $$('h1, .hint', el)) { x.style.transform = `translateY(${t * 60}%)`; x.style.opacity = 1 - t; }
    },
    cave(p, el) {
      const t = part(p, 0, 0.8), walked = t * 1.6, step = t * 12, sway = Math.sin(step * Math.PI);
      arches.forEach((a, i) => {
        const away = distance[i] - walked;
        a.style.transform = `scale(${(i ? 1 : 1.2) / Math.max(away, 0.05)})`; a.style.visibility = away < 0.27 ? 'hidden' : '';
      });
      $('.far', el).style.transform = `scale(${2 / (3.6 - walked)})`;
      $('.man', el).style.transform = `translateY(${-Math.abs(sway) * 1.2}%) rotate(${sway * 0.6}deg) scale(${Math.exp(part(p, 0.8, 0.99) * 3.6)})`;
      $('.dark', el).style.opacity = Math.max(1 - part(p, 0, 0.07), part(p, 0.95, 1));
      if (this.step !== (this.step = Math.floor(step))) air(0.16, 1.6, 420);
    },
    eyes(p, el) {
      $$('.strip', el).forEach((s, i) => { s.style.transform = `translateX(${(1 - part(p, 0, 0.28)) * (i ? -110 : 110)}%)`; });
      const open = p > 0.4;
      if (open && !this.open) { tone(260, 50, 0.5, 0.6, 'triangle'); air(0.2, 0.6, 1800); }
      $('.stage', el).classList.toggle('on', this.open = open);
    },
    pick(p, el) {
      if (p > 0.8 && !$('.picked', el)) pick($('.tub', el));
      if (p < 0.02) pick();
    },
    drink: (p) => drink(p),
    power: (p) => power(p),
  };

  const slab = $('.slab'), gulp = $('.gulp'), face = $('.face'), bolts = $('.bolts');
  function pick(tub) {
    slab.classList.toggle('picked', !!tub);
    for (const t of $$('.tub')) t.classList.toggle('on', t === tub);
    $('#picked').textContent = tub ? tub.dataset.name + '.' : 'Pick one.';
    $('#scoop').textContent = tub ? `One scoop of\n${tub.dataset.name}.` : 'One scoop.';
    if (tub) $('#mine').src = $('img', tub).src;
    if (tub) { tone(180, 720, 0.18, 0.3, 'triangle'); air(0.35, 0.4, 900); }
  }
  for (const t of $$('.tub')) t.onclick = () => pick(t);
  $('.rays').innerHTML = `<path d="${Array.from({ length: 72 }, (_, i) => {       // manga focus lines, pointing at the tub
    const a = i / 72 * 6.283 + rand(-0.03, 0.03), w = rand(0.008, 0.026), at = (b, r) => `${(Math.cos(b) * r).toFixed(1)} ${(Math.sin(b) * r).toFixed(1)}`;
    return `M${at(a, rand(40, 62))}L${at(a - w, 145)} ${at(a + w, 145)}Z`;
  }).join('')}"/>`;

  const words = $$('.sfx', gulp);
  const drink = hold($('#drink'), 2100, (v) => {
    gulp.dataset.f = v > 0 ? 1 : 0;
    $('#scoop').classList.toggle('on', !v);
    words.forEach((w, i) => {
      const said = v > 0.2 + i * 0.27;
      if (said && !w.classList.contains('on')) { tone(170, 430, 0.1, 0.5); setTimeout(tone, 110, 400, 150, 0.1, 0.35); }
      w.classList.toggle('on', said);
    });
  }, (full) => {
    if (full) { gulp.dataset.f = 2; tone(160, 45, 0.9, 0.7, 'triangle'); }
    $('#hits').classList.toggle('on', full);
  });
  gulp.dataset.f = face.dataset.f = 0;

  function bolt(x, y, angle, length, fat) {                     // a zigzag that starts fat and ends in a point
    const left = [], right = [];
    for (let i = 0; i <= 8; i++) {
      const r = length * (i + (i % 8 && rand(-0.4, 0.4))) / 8, kink = i % 8 && (i % 2 ? 1 : -1) * length * rand(0.015, 0.06), half = fat * (1 - i / 8) / 2;
      const at = (side) => [x + Math.cos(angle) * r - Math.sin(angle) * side, y + Math.sin(angle) * r + Math.cos(angle) * side].map(Math.round);
      left.push(at(kink + half)); right.unshift(at(kink - half));
    }
    return `<path d="M${[...left, ...right].join('L')}Z"/>`;
  }
  let beat = 0;
  const power = hold($('#power'), 3000, (v) => {
    const now = performance.now(), w = innerWidth, h = innerHeight, shake = calm ? 0 : v * 9;
    face.dataset.f = v < 0.3 ? 0 : v < 0.64 ? 1 : 2;
    if (v && now - beat < (calm ? 500 : 75)) return;            // drawn lightning flickers, it doesn't glide
    beat = now;
    face.style.transform = `translate(${rand(-shake, shake)}px, ${rand(-shake, shake)}px) scale(${1 + v * 0.14})`;
    bolts.setAttribute('viewBox', `0 0 ${w} ${h}`);
    bolts.innerHTML = Array.from({ length: Math.round(v * 9) }, (_, i) =>         // from one eye, then the other
      bolt(w / 2 + (i % 2 ? -1 : 1) * h * 0.07, h * 0.37, rand(0, 6.283), Math.max(w, h) * v * rand(0.35, 0.9), h * v * rand(0.015, 0.05))).join('');
    if (v) { air(0.07, v * 0.5, 2600); tone(60 + v * 110, 50 + v * 100, 0.1, v * 0.2, 'sawtooth'); }
  }, (full) => {
    $('#power .stage').classList.toggle('on', full);
    if (full) { tone(240, 30, 1.8, 0.8, 'triangle'); air(1.4, 1.2, 500); }
  });

  // ---------- The loop ----------
  const list = $$('section[style]').map((el) => ({ el, p: 0, caps: $$('.cap[data-on]', el).map((c) => [c, ...c.dataset.on.split(' ')]) }));
  let raf = 0, last = 0;
  function frame(now) {
    const ease = calm ? 1 : 1 - Math.exp(-Math.min(50, now - last) / 85);          // softens the steps of a mouse wheel
    let moving = false; last = now;
    for (const s of list) {
      const r = s.el.getBoundingClientRect(), below = r.top > innerHeight;
      if (r.bottom < 0 || (below && !s.p)) continue;
      const to = below ? 0 : part(-r.top, 0, r.height - s.el.firstElementChild.offsetHeight);
      s.p = below || Math.abs(to - s.p) < 0.0004 ? to : s.p + (to - s.p) * ease;
      moving ||= s.p !== to;
      scenes[s.el.id](s.p, s.el);
      for (const [c, a, b] of s.caps) c.classList.toggle('on', s.p >= a && s.p <= b);
    }
    raf = moving ? requestAnimationFrame(frame) : 0;
  }
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  addEventListener('scroll', wake, { passive: true }); addEventListener('resize', wake); wake();
})();
