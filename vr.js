'use strict';
/* ═══════════ РЕЖИМ ОЧКОВ ═══════════
   Город в картонных очках: телефон набок, по картинке на каждый глаз.
   Город не строится заново — берётся сцена прогулки (WK.parts), поэтому данные, дома и окна те же.

   Порядок в файле: настройки → вход и выход → голова (датчики) → картинка на два глаза →
   панели → экраны → взгляд → голос → джойстик → кадр. */
VR = (() => {
  /* ——— настройки: хранятся на телефоне ——— */
  const KEY = 'gorod-vr', DEF = { depth: 1, gap: 0, near: 1, dwell: 3, lens: true, voice: true, sound: true, quiet: false, seen: false, taught: false, taught2: false, fly: true };
  let C = { ...DEF };
  try { C = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) {}
  if (!C.v7) { C.v7 = 1; C.dwell = 3; C.voice = C.sound = true; C.quiet = false; }      /* с седьмой версии: взгляд 3 секунды, микрофон включён */
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} };
  const DEPTH = [0, .5, 1], DEPTHN = ['нет', 'слабый', 'средний'], NEARD = [2.8, 2.2, 1.75], NEARN = ['дальше', 'обычно', 'ближе'], DWELLS = [2, 2.5, 3, 3.5];

  const UA = navigator.userAgent, ANDROID = /Android/i.test(UA), IOS = /iPhone|iPad|iPod/i.test(UA) || (/Mac/i.test(UA) && navigator.maxTouchPoints > 1);
  const TOUCH = matchMedia('(pointer: coarse)').matches || ANDROID || IOS;
  const N = () => window.ZGNative || null;                 /* мост приложения: речь, озвучка, экран */
  const D2R = Math.PI / 180, walk = $('walk'), cv3 = $('cv3');

  let on = false, T = null, rdr = null, R = null, scn = null, prev = null, t0 = 0, clock = 0, keep = null;
  const api = { on: false };

  /* ═══ вход и выход ═══ */
  function ask() {
    const no = $('vrs-n'), hasV = canHear();
    $('vrs-v').checked = C.voice && hasV; $('vrs-v').disabled = !hasV;
    if (!hasV) $('vrs-vn').textContent = IOS ? 'В этом браузере голоса нет: откройте сайт в Safari или поставьте приложение.' : 'В этом браузере голоса нет: откройте сайт в Chrome или поставьте приложение.';
    no.hidden = true;
    if (!TOUCH) { no.hidden = false; no.textContent = 'Вы на компьютере — это режим для проверки: голова — мышь с зажатой кнопкой, выбор — взгляд или щелчок, выход — Esc.'; }
    else if (!window.isSecureContext) { no.hidden = false; no.textContent = 'Сайт открыт без https — телефон не даст ему датчик поворота и микрофон. Откройте его по адресу https://'; }
    if (C.seen && no.hidden) return enter();
    $('vrs').classList.add('on');
  }
  $('vrs-x').onclick = () => $('vrs').classList.remove('on');
  $('vrs').onclick = e => { if (e.target === $('vrs')) $('vrs').classList.remove('on'); };
  $('vrs-go').onclick = () => { if (!$('vrs-v').disabled) C.voice = C.sound = $('vrs-v').checked; C.seen = true; save(); $('vrs').classList.remove('on'); enter(); };
  $('vr-x').onclick = e => { e.stopPropagation(); exit(); };

  function full() {
    if (N()) return;                                        /* в приложении полосы прячет сам телефон */
    /* на весь экран — страницу, а не сам город: полноэкранному элементу браузер запрещает поворот */
    const el = document.documentElement; try {
      const f = el.requestFullscreen || el.webkitRequestFullscreen; if (!f || document.fullscreenElement) return;
      const p = f.call(el, { navigationUI: 'hide' });
      if (p && p.then) p.then(() => { usedFS = true; lockSide(); }).catch(() => {}); else { usedFS = true; lockSide(); }
    } catch (e) {}
  }
  let usedFS = false, wake = null;
  function lockSide() {
    if (N()) { N().landscape(true); return; }
    try { const p = screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape'); if (p && p.catch) p.catch(() => {}); } catch (e) {}
  }
  async function awake(v) {
    if (N()) { N().awake(v); return; }
    try { if (v) { if (navigator.wakeLock && (!wake || wake.released)) wake = await navigator.wakeLock.request('screen'); } else if (wake) { await wake.release(); wake = null; } } catch (e) {}
  }

  function enter() {
    if (on) return false;
    /* всё, что требует касания (полный экран, датчики, микрофон, звук), просим сразу, пока оно «свежее» */
    if (TOUCH) full();
    motionAsk(); voiceUnlock();
    closeDos(); ['about', 'help', 'zones', 'vrs'].forEach(id => $(id).classList.remove('on'));
    if (WK.tour.on) WK.tourStop();
    prev = { view: st.view, home: HOME, cur: st.cur };
    if (st.view !== 'walk') { setView('walk'); if (st.view !== 'walk') { if (document.fullscreenElement) document.exitFullscreen(); return false; } }
    WK.leaveIn();
    R = WK.parts(); T = R.T; rdr = R.rdr; scn = R.scn;
    on = api.on = true; document.body.classList.add('vr'); t0 = performance.now(); clock = 0;
    lockSide(); awake(true);
    soften(true); buildUI(); resize(); calib.reset();
    place = null; hist = []; list = null; law = null; fltDir = null; worldFade = 1; fadeTo = 0;
    V.intro = {}; V.tell = null; V.hello = null; V.wantTell = 0; V.want = C.voice && canHear();
    setPlace({ k: 'city' }, true);
    if (C.taught2) show({ s: 'city' }); else show({ s: 'tour', i: 0 });
    const nt = $('vr-note');
    if (!TOUCH) { nt.textContent = 'Мышь с зажатой кнопкой — повернуть голову · щелчок — выбрать · Esc — выйти'; nt.hidden = false; setTimeout(() => { nt.hidden = true; }, 7000); }
    voiceStart();
    return true;
  }
  function exit() {
    if (!on) return;
    const last = law != null ? law : prev.cur;
    on = api.on = false; voiceStop(); awake(false);
    if (N()) N().landscape(false);
    try { if (document.fullscreenElement) document.exitFullscreen(); if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
    usedFS = false;
    moDrop(); soften(false); dropUI();
    document.body.classList.remove('vr'); walk.style.cssText = ''; $('vr-note').hidden = true;
    rdr.setRenderTarget(null); rdr.autoClear = true; rdr.setScissorTest(false);
    /* возвращаем человека туда, откуда он вошёл; закон, который он открыл последним, остаётся выбранным */
    st.cur = prev.home ? null : last;
    if (prev.home) { setView('map'); goCity(); HOME = true; $('home').classList.remove('off'); document.body.classList.add('home-on'); fit(); fitCity(); st.cur = last; }
    else { WK.size(); fit(); WK.mark(last); if (prev.view !== 'walk') setView(prev.view); }
    WK.size(); curChip();
  }
  document.addEventListener('fullscreenchange', () => {
    if (!on || document.fullscreenElement || !usedFS) return;
    usedFS = false;
    /* запрос микрофона сам сбрасывает полный экран — это не выход. Вернёмся в него по касанию */
    if (performance.now() - t0 > 15000) exit();
  });
  document.addEventListener('visibilitychange', () => { if (!on) return; if (document.hidden) voicePause(); else { awake(true); voiceResume(); } });
  addEventListener('resize', () => { if (on) resize(); });
  addEventListener('orientationchange', () => { if (on) setTimeout(resize, 250); });

  /* ——— щадящая картинка: убираем зерно, ореолы, звёзды и резкие блики; при выходе возвращаем ——— */
  function soften(v) {
    if (v) {
      keep = { mats: [], fog: scn.fog.density, exp: rdr.toneMappingExposure, cast: R.sunL && R.sunL.castShadow, glow: R.win.g.visible, stars: R.stars && R.stars.visible, mark: WK.state.markId, pr: rdr.getPixelRatio() };
      const seen = new Set();
      R.city.traverse(o => {
        const m = o.material; if (!m || Array.isArray(m) || seen.has(m)) return; seen.add(m);
        const was = { m, map: m.map, shininess: m.shininess, env: m.envMapIntensity, op: m.opacity }; keep.mats.push(was);
        if (m.map && (m.map === R.texStone || m.map === R.texGround)) { m.map = null; m.needsUpdate = true; }
        if (m.shininess > 20) m.shininess = 14;
        if (m.envMapIntensity) m.envMapIntensity *= .5;
        if (m.blending === T.AdditiveBlending) m.opacity *= .45;
      });
      WK.mark(null); R.win.g.visible = false; const sky = scn.children.find(o => o.material && o.material.uniforms && o.material.uniforms.sunC); if (sky) { keep.sky = sky.material.uniforms.sunC.value; keep.sun = keep.sky.clone(); keep.sky.multiplyScalar(.3); } if (R.stars) R.stars.visible = false; if (R.sunL) R.sunL.castShadow = false; rdr.toneMappingExposure = DARK ? .95 : .66;   /* днём город белый: в линзах это слепит, поэтому приглушаем */
    } else if (keep) {
      keep.mats.forEach(k => { const m = k.m; if (m.map !== k.map) { m.map = k.map; m.needsUpdate = true; } if (k.shininess != null) m.shininess = k.shininess; if (k.env != null) m.envMapIntensity = k.env; m.opacity = k.op; });
      if (keep.sky) keep.sky.copy(keep.sun);
      scn.fog.density = keep.fog; rdr.toneMappingExposure = keep.exp; if (R.sunL) R.sunL.castShadow = keep.cast; R.win.g.visible = keep.glow; if (R.stars) R.stars.visible = keep.stars;
      rdr.setPixelRatio(keep.pr); keep = null;
    }
  }

  /* ═══ голова ═══
     Датчик телефона → поворот головы. Мелкая дрожь гасится сильно, быстрый поворот — почти никак,
     поэтому вид и не дрожит, и не отстаёт. */
  const H = { q: null, raw: null, seen: 0, yaw0: null, my: 0, mp: 0, flat: true, ang: 0, yaw: 0, pitch: 0, dir: null };
  const calib = { reset() { H.yaw0 = null; } };
  let cssTurn = 0, turnWant = 0, turnT = 0;
  function pageAngle() { const a = typeof window.orientation === 'number' ? window.orientation : screen.orientation && screen.orientation.angle; return ((a || 0) % 360 + 360) % 360; }
  function motionAsk() {
    const E = window.DeviceOrientationEvent;
    if (E && E.requestPermission) E.requestPermission().then(r => { if (r !== 'granted' && on) note('Телефон не дал датчик поворота. Разрешите «Движение и ориентация» и войдите снова.'); }).catch(() => {});
  }
  addEventListener('deviceorientation', e => {
    if (!on || !T || e.beta == null || e.gamma == null) return;
    const a = (e.alpha || 0) * D2R, b = e.beta * D2R, g = e.gamma * D2R;
    /* где верх относительно корпуса: так узнаём, каким боком лежит телефон, даже если поворот экрана заблокирован */
    const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b);
    H.flat = Math.hypot(ux, uy) < .45;
    if (Math.abs(ux) > .55) H.ang = ux > 0 ? 90 : -90;
    else if (!H.ang) H.ang = innerWidth > innerHeight ? (pageAngle() === 270 ? -90 : 90) : 90;
    H.side = Math.abs(ux) > .55;
    const want = ((H.ang - pageAngle()) % 360 + 360) % 360;
    if (want !== turnWant) { turnWant = want; turnT = performance.now(); }
    const q = new T.Quaternion().setFromEuler(new T.Euler(b, a, -g, 'YXZ'));
    q.multiply(QX).multiply(new T.Quaternion().setFromAxisAngle(ZA, -H.ang * D2R));
    H.raw = q; H.seen = performance.now();
  });
  let QX = null, ZA = null, YA = null, tmpV = null, tmpQ = null;
  function ypOf(q) { tmpV.set(0, 0, -1).applyQuaternion(q); return { yaw: Math.atan2(-tmpV.x, -tmpV.z), pitch: Math.asin(clamp(tmpV.y, -1, 1)) }; }
  function head(dt) {
    if (turnWant !== cssTurn && performance.now() - turnT > 500 && !H.flat) { cssTurn = turnWant; resize(); }
    if (H.raw) {
      if (H.yaw0 == null) { const y = ypOf(H.raw); if (!H.flat) { H.yaw0 = y.yaw; H.q = null; } }
      tmpQ.setFromAxisAngle(YA, -(H.yaw0 || 0)).multiply(H.raw);
      if (!H.q) H.q = tmpQ.clone();
      else { const d = H.q.angleTo(tmpQ); H.q.slerp(tmpQ, 1 - Math.exp(-dt * Math.min(130, 8 + 3000 * d))); }
    } else {
      H.q = H.q || new T.Quaternion(); H.q.setFromEuler(new T.Euler(H.mp, H.my, 0, 'YXZ'));
    }
    const y = ypOf(H.q); H.yaw = y.yaw; H.pitch = y.pitch; H.dir = tmpV.clone();
  }
  function recenter() {
    if (H.raw) { H.yaw0 = null; } else { H.my = 0; H.mp = 0; }
    ui.menuYaw = 0; ui.yaw = 0; if (ui.main) ui.main.yaw = 0; cap.yaw = 0;
  }

  /* ═══ картинка на два глаза ═══
     Каждый глаз рисуется в свой буфер, затем буфер ложится на экран с изгибом, обратным изгибу линз.
     Размер экрана браузер не сообщает, но у телефонов 1 css-пиксель ≈ 0,162 мм — этого достаточно,
     остальное поправляется в «Помощь» → «Глаза и свет». */
  const LENS = { sep: 64, scr: 39, k1: .34, k2: .55 };        /* очки Cardboard v2 */
  const E = { rt: [null, null], cam: null, w: 0, h: 0, b: [null, null], rs: .85, scene: null, ortho: null, mesh: [null, null] };
  const bend = r2 => C.lens ? 1 + LENS.k1 * r2 + LENS.k2 * r2 * r2 : 1;
  function resize() {
    if (!on) return;
    const iw = innerWidth, ih = innerHeight, side = cssTurn === 90 || cssTurn === 270;
    const w = side ? ih : iw, h = side ? iw : ih;
    walk.style.width = w + 'px'; walk.style.height = h + 'px';
    walk.style.transform = cssTurn === 90 ? `translate(${iw}px,0) rotate(90deg)` : cssTurn === 270 ? `translate(0,${ih}px) rotate(270deg)` : cssTurn === 180 ? `translate(${iw}px,${ih}px) rotate(180deg)` : 'none';
    E.w = w; E.h = h;
    rdr.setPixelRatio(Math.min(devicePixelRatio || 1, 2.5)); rdr.setSize(w, h, false);
    optics();
  }
  function optics() {
    const w = E.w, h = E.h, mm = Math.min(.162, 142 / w), W2 = w * mm / 2, Hm = h * mm, f = LENS.scr, sep = Math.min((LENS.sep + C.gap) / 2, W2 - 8), MAX = 1.15;
    const ext = d => Math.min(MAX, d / f * bend((d / f) * (d / f)));
    const inn = ext(sep), out = ext(W2 - sep), ver = ext(Hm / 2);
    const pr = rdr.getPixelRatio(), ppt = f / mm * pr * E.rs;
    if (!E.scene) { E.scene = new T.Scene(); E.ortho = new T.Camera(); E.cam = new T.PerspectiveCamera(); }
    for (let e = 0; e < 2; e++) {
      const b = { l: e ? -inn : -out, r: e ? out : inn, b: -ver, t: ver }; E.b[e] = b;
      const rw = Math.round((b.r - b.l) * ppt), rh = Math.round((b.t - b.b) * ppt), old = E.rt[e];
      if (!old || old.width !== rw || old.height !== rh) {
        if (old) old.dispose();
        const o = { minFilter: T.LinearFilter, magFilter: T.LinearFilter, format: T.RGBAFormat, depthBuffer: true, stencilBuffer: false };
        E.rt[e] = rdr.capabilities.isWebGL2 ? new T.WebGLMultisampleRenderTarget(rw, rh, o) : new T.WebGLRenderTarget(rw, rh, o);
      }
      /* сетка глаза: где точка экрана — там и откуда её взять в буфере */
      const n = 32, pos = [], uv = [], ix = [], cx = e ? W2 + sep : W2 - sep;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const X = (e ? W2 : 0) + W2 * i / n, Y = Hm * j / n, tx = (X - cx) / f, ty = (Y - Hm / 2) / f, k = bend(tx * tx + ty * ty);
        pos.push(X / W2 - 1, Y / Hm * 2 - 1, 0); uv.push((tx * k - b.l) / (b.r - b.l), (ty * k - b.b) / (b.t - b.b));
        if (i < n && j < n) { const a = j * (n + 1) + i; ix.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      if (E.mesh[e]) { E.mesh[e].geometry.dispose(); E.mesh[e].geometry = g; E.mesh[e].material.uniforms.t.value = E.rt[e].texture; }
      else {
        const m = new T.ShaderMaterial({ uniforms: { t: { value: E.rt[e].texture } }, depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide,
          vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
          /* край картинки мягко уходит в чёрное — без резкой рамки на границе поля зрения */
          fragmentShader: 'uniform sampler2D t; varying vec2 v; void main(){ vec2 d = min(v, 1.0 - v); float k = smoothstep(0.0, 0.035, min(d.x, d.y)); gl_FragColor = vec4(texture2D(t, clamp(v, 0.0, 1.0)).rgb * k, 1.0); }' });
        E.mesh[e] = new T.Mesh(g, m); E.mesh[e].frustumCulled = false; E.scene.add(E.mesh[e]);
      }
    }
  }

  const P = { x: 0, y: 420, z: 0, base: 0, vx: 0, vz: 0, vy: 0 };      /* где стоит человек; base — куда повёрнут «стул» */
  let place = null, worldFade = 0, fadeTo = 0, fadeCb = null, fadeV = 3;
  /* расстояние между глазами в единицах города: на улице — как у человека, с высоты — больше, иначе город плоский */
  const eyeSep = () => .34 * Math.pow(Math.max(1, P.y / 9), .65);

  function render() {
    const q = tmpQ.setFromAxisAngle(YA, P.base).multiply(H.q), s = eyeSep(), k = s / .064, rx = tmpV.set(1, 0, 0).applyQuaternion(q).clone();
    ui.g.position.set(P.x, P.y, P.z); ui.g.scale.setScalar(k); ui.g.quaternion.setFromAxisAngle(YA, P.base);
    ui.h.position.set(P.x, P.y, P.z); ui.h.quaternion.copy(q); ui.h.scale.setScalar(k);
    const c = E.cam, near = Math.min(1.2, k * .4), far = 9000; c.quaternion.copy(q); rdr.autoClear = true;
    for (let e = 0; e < 2; e++) {
      const b = E.b[e], o = (e ? .5 : -.5) * s * DEPTH[C.depth];
      c.position.set(P.x + rx.x * o, P.y + rx.y * o, P.z + rx.z * o);
      c.projectionMatrix.makePerspective(b.l * near, b.r * near, b.t * near, b.b * near, near, far); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      rdr.setRenderTarget(E.rt[e]); rdr.render(scn, c);
    }
    rdr.setRenderTarget(null); rdr.render(E.scene, E.ortho);
  }

  /* ═══ панели ═══
     Текст рисуется на холсте и висит в городе плоскостью. Размеры — в точках холста:
     карточка шириной 52°, обычный текст — 2,2°, мельче 1,8° не бывает. */
  const PW = 1024, PAD = 46, M_PX = 2 * 2.2 * Math.tan(26 * D2R) / PW;
  const FF = '"Golos Text", system-ui, -apple-system, Roboto, sans-serif';
  const COL = { bg: '#101a26', bd: '#33475c', tx: '#f1ede2', sub: '#bccad8', btn: '#213a54', btnT: '#f4f1e8', pri: '#2b608f', off: '#18242f',
    r: ['#8fe0b8', '#a9cff5', '#ffc766', '#ff9a90'] };
  const ui = { g: null, h: null, main: null, menu: null, menuYaw: 0, yaw: 0, texts: [], hov: null };
  const cap = { p: null, t: '', yaw: 0, left: 0 };

  const meas = document.createElement('canvas').getContext('2d');
  const font = (s, w) => `${w || 400} ${s}px ${FF}`;
  function wrapT(t, s, w, width, max) {
    meas.font = font(s, w); const out = []; let ln = '';
    for (const x of String(t).split(/\s+/)) { const y = ln ? ln + ' ' + x : x; if (ln && meas.measureText(y).width > width) { out.push(ln); ln = x; } else ln = y; }
    if (ln) out.push(ln);
    if (max && out.length > max) { out.length = max; let l = out[max - 1]; while (l && meas.measureText(l + '…').width > width) l = l.replace(/\s*\S$/, ''); out[max - 1] = l + '…'; }
    return out;
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  /* описание панели → раскладка → холст */
  function layout(sp) {
    const W = sp.w || PW, iw = W - PAD * 2, ops = [], hits = [], texts = []; let y = sp.pad == null ? 40 : sp.pad;
    const para = (t, s, w, c, max, x, width) => { const ls = wrapT(t, s, w, width || iw, max), lh = Math.round(s * 1.26); ls.forEach((l, i) => { const yy = y + i * lh + s * .86; ops.push(g => { g.font = font(s, w); g.fillStyle = c; g.textAlign = 'left'; g.fillText(l, x == null ? PAD : x, yy); }); }); texts.push(ls.join(' ')); y += ls.length * lh; };
    const btn = (b, x, yy, w, h, s) => {
      let size = s || 42; const fits = z => { meas.font = font(z, 600); return meas.measureText(b.t).width <= w - (s && s < 37 ? 14 : 24); }; if (!b.two) while (size > (s && s < 37 ? 32 : 35) && !fits(size)) size--; const ls = wrapT(b.t, size, 600, w - (s && s < 37 ? 14 : 24), b.two || !fits(size) ? 2 : 1), lh = size * 1.14;
      ops.push(g => {
        rr(g, x, yy, w, h, 20); g.fillStyle = b.off ? COL.off : b.on || b.pri ? COL.pri : COL.btn; g.fill();
        if (b.on) { g.lineWidth = 5; g.strokeStyle = '#d8e8f7'; g.stroke(); }
        g.font = font(size, 600); g.textAlign = 'center'; g.fillStyle = b.off ? '#8796a5' : COL.btnT;
        ls.forEach((l, i) => g.fillText(l, x + w / 2, yy + h / 2 + (i - (ls.length - 1) / 2) * lh + size * .35));
      });
      texts.push(ls.join(' ')); if (!b.off) hits.push({ x, y: yy, w, h, b });
    };
    for (const b of sp.b) {
      if (!b) continue;
      if (b.k === 'kick') para(b.t, 38, 600, b.c || COL.sub, b.max || 1);
      else if (b.k === 'title') { para(b.t, b.s || 60, 600, COL.tx, b.max || 4); y += 8; }
      else if (b.k === 'line') para(b.t, b.fit ? (z => { for (meas.font = font(z, b.w); z > b.fit && meas.measureText(b.t).width > iw;) meas.font = font(--z, b.w); return z; })(b.s) : b.s || 42, b.w || 400, b.c || COL.tx, b.max || 3);
      else if (b.k === 'kv') { meas.font = font(40, 400); const kw = 246; const y1 = y; ops.push(g => { g.font = font(40, 400); g.fillStyle = COL.sub; g.textAlign = 'left'; g.fillText(b.n, PAD, y1 + 40 * .86); }); texts.push(b.n); para(b.t, 40, 600, COL.tx, b.max || 2, PAD + kw, iw - kw); y += 6; }
      else if (b.k === 'gap') y += b.h;
      else if (b.k === 'bar') {                          /* сколько красных, жёлтых и обычных окон — одной полосой и словами */
        const tot = b.v.reduce((a, v) => a + v, 0) || 1, y1 = y + 8, cl = [COL.r[3], COL.r[2], '#dfe4ea'], nm = ['К проверке', 'С замечаниями', 'Без проблем'], sh = b.v.filter(Boolean).length > 2 ? ['К проверке', 'Замечания', 'Без проблем'] : nm;
        const it = b.v.map((v, i) => ({ v, c: cl[i], t: `${sh[i]} ${v}` })).filter(x => x.v);
        if (b.sm) { ops.push(g => { let x = PAD; it.forEach(q => { const w = Math.max(12, iw * q.v / tot - 4); g.fillStyle = q.c; g.fillRect(x, y1, Math.min(w, PAD + iw - x), 12); x += iw * q.v / tot; }); }); y += 28; continue; }
        ops.push(g => { let x = PAD; it.forEach((q, i) => { const w = Math.max(14, iw * q.v / tot - 4); g.fillStyle = q.c; g.fillRect(x, y1, Math.min(w, PAD + iw - x), 18); x += iw * q.v / tot; }); let tx = PAD, z = 38; const wd = () => { g.font = font(z, 600); return it.reduce((a, q) => a + g.measureText(q.t).width + 58, -30); }; while (z > 31 && wd() > iw) z--; g.font = font(z, 600); g.textAlign = 'left'; it.forEach(q => { g.fillStyle = q.c; g.beginPath(); g.arc(tx + 10, y1 + 51, 9, 0, 6.2832); g.fill(); g.fillStyle = COL.tx; g.fillText(q.t, tx + 26, y1 + 64); tx += g.measureText(q.t).width + 58; }); });
        it.forEach((q, i) => texts.push(q.t, `${nm[b.v.indexOf(q.v)]} ${q.v}`)); y += 84;
      } else if (b.k === 'hint') { y += 4; ops.push((y0 => g => { g.fillStyle = COL.r[0]; g.beginPath(); g.arc(PAD + 8, y0 + 22, 7, 0, 6.2832); g.fill(); })(y)); para(b.t, 36, 400, COL.sub, 2, PAD + 28, iw - 28); }
      else if (b.k === 'prob') {
        const y1 = y, ls = wrapT(b.t, 44, 600, iw - 56, 2), l2 = b.s ? wrapT(b.s, 40, 400, iw - 56, b.max || 3) : [], hh = 26 + 46 + ls.length * 56 + l2.length * 50 + 20;
        ops.push(g => { rr(g, PAD - 10, y1, iw + 20, hh, 18); g.fillStyle = '#1a2836'; g.fill(); g.fillStyle = b.c; g.fillRect(PAD - 10, y1 + 18, 9, hh - 36);
          let yy = y1 + 26 + 32; g.textAlign = 'left'; g.font = font(38, 600); g.fillStyle = b.c; g.fillText(b.h, PAD + 24, yy); yy += 54;
          g.font = font(44, 600); g.fillStyle = COL.tx; ls.forEach(l => { g.fillText(l, PAD + 24, yy); yy += 56; }); g.font = font(40, 400); g.fillStyle = '#dfe4ea'; l2.forEach(l => { g.fillText(l, PAD + 24, yy - 4); yy += 50; }); });
        texts.push(b.h, ls.join(' '), l2.join(' ')); y += hh;
      } else if (b.k === 'row') {
        const two = !b.one, rw = iw - (b.r == null ? 30 : 78); let fs = 42; if (!two) for (meas.font = font(fs, 600); fs > 35 && meas.measureText(b.t).width > rw;) meas.font = font(--fs, 600); const ls = wrapT(b.t, fs, 600, rw, two ? 2 : 1), h = two ? 122 : 92, y1 = y, rk = b.r;
        ops.push(g => { rr(g, PAD - 10, y1, iw + 20, h, 18); g.fillStyle = COL.btn; g.fill();
          const tx0 = rk == null ? PAD + 18 : PAD + 62; if (rk != null) { const cx = PAD + 24, cy = y1 + h / 2; g.beginPath(); g.arc(cx, cy, rk >= 2 ? 20 : 11, 0, 6.2832); g.fillStyle = COL.r[rk]; g.fill(); if (rk >= 2) { g.fillStyle = COL.bg; g.font = font(32, 700); g.textAlign = 'center'; g.fillText('!', cx, cy + 11); } }
          g.font = font(fs, 600); g.fillStyle = COL.btnT; g.textAlign = 'left'; ls.forEach((l, i) => g.fillText(l, tx0, y1 + h / 2 + (i - (ls.length - 1) / 2) * 50 + 15)); });
        texts.push(ls.join(' ')); hits.push({ x: PAD - 10, y: y1, w: iw + 20, h, b }); y += h + 12;
      } else if (b.k === 'btns') {
        const n = b.l.length, sm = b.s && b.s < 37, gp = sm ? 12 : 16, h = b.h || 96, av = iw + 20 - gp * (n - 1), wt = b.l.map(x => sm ? (meas.font = font(b.s, 600), meas.measureText(x.t).width) : x.fr || 1), tot = wt.reduce((a, v) => a + v, 0); let x = PAD - 10;
        b.l.forEach((q, i) => { const w = sm ? wt[i] + (av - tot) / n : av * wt[i] / tot;   /* в узкой панели место делим по длине слов */ btn(q, x, y, w, h, b.s); x += w + gp; }); y += h + 14;
      } else if (b.k === 'set') {
        const h = 92, y1 = y, sq = 104;
        ops.push(g => { g.font = font(42, 600); g.fillStyle = COL.tx; g.textAlign = 'left'; g.fillText(b.n, PAD, y1 + h / 2 + 15); g.textAlign = 'center'; g.font = font(40, 400); g.fillText(b.v, W - PAD + 10 - sq - 132, y1 + h / 2 + 14); });
        texts.push(b.n, b.v); const xr = W - PAD + 10 - sq; btn({ ...b.inc, t: '+' }, xr, y1, sq, h, 54); btn({ ...b.dec, t: '−' }, xr - sq - 264, y1, sq, h, 54); y += h + 12;
      }
    }
    return { W, H: Math.round(y + (sp.pad == null ? 28 : sp.pad)), ops, hits, texts };
  }
  /* плоскость с холстом; pitch и yaw — куда повесить, в радианах от «прямо» */
  function panel(sp, yaw, pitch, dist) {
    const L = layout(sp), c = document.createElement('canvas'); c.width = L.W; c.height = L.H;
    const g = c.getContext('2d'); g.textBaseline = 'alphabetic';
    if (!sp.clear) { rr(g, 2, 2, L.W - 4, L.H - 4, 34); g.fillStyle = sp.bg || COL.bg; g.fill(); g.lineWidth = 3; g.strokeStyle = COL.bd; g.stroke(); }
    L.ops.forEach(f => f(g));
    const tx = new T.CanvasTexture(c); tx.anisotropy = Math.min(8, rdr.capabilities.getMaxAnisotropy());
    const w = L.W * M_PX, h = L.H * M_PX, me = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tx, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    me.frustumCulled = false; me.renderOrder = sp.order || 1010;
    const p = { sp, me, w, h, yaw, pitch, d: dist, L, hits: L.hits, texts: L.texts, a: 0, dead: false }; ui.g.add(me); put(p); return p;
  }
  function put(p) { const cp = Math.cos(p.pitch); p.me.position.set(-Math.sin(p.yaw) * cp * p.d, Math.sin(p.pitch) * p.d, -Math.cos(p.yaw) * cp * p.d); p.me.rotation.set(p.pitch, p.yaw, 0, 'YXZ'); }
  function kill(p) { if (!p) return; ui.g.remove(p.me); p.me.geometry.dispose(); p.me.material.map.dispose(); p.me.material.dispose(); }
  /* луч взгляда → точка на панели (в точках холста) */
  function onPanel(p, yaw, pitch) {
    const cp = Math.cos(pitch); tmpV.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    const cy = Math.cos(-p.yaw), sy = Math.sin(-p.yaw), x1 = tmpV.x * cy + tmpV.z * sy, z1 = -tmpV.x * sy + tmpV.z * cy;
    const c2 = Math.cos(-p.pitch), s2 = Math.sin(-p.pitch), y2 = tmpV.y * c2 - z1 * s2, z2 = tmpV.y * s2 + z1 * c2;
    if (z2 > -.05) return null;
    return { x: (x1 / -z2 * p.d + p.w / 2) / M_PX, y: (p.h / 2 - y2 / -z2 * p.d) / M_PX };
  }

  const ICON = {
    'Поиск': g => { g.beginPath(); g.arc(-4, -4, 17, 0, 6.2832); g.moveTo(9, 9); g.lineTo(23, 23); g.stroke(); },
    'Фильтры': g => { g.beginPath(); g.moveTo(-24, -20); g.lineTo(24, -20); g.lineTo(6, 3); g.lineTo(6, 22); g.lineTo(-6, 16); g.lineTo(-6, 3); g.closePath(); g.stroke(); },
    'Глаза': g => { g.beginPath(); g.moveTo(-27, 0); g.quadraticCurveTo(0, -30, 27, 0); g.quadraticCurveTo(0, 30, -27, 0); g.closePath(); g.stroke(); g.beginPath(); g.arc(0, 0, 8, 0, 6.2832); g.fill(); },
    'Главная': g => { g.beginPath(); g.moveTo(-25, 0); g.lineTo(0, -23); g.lineTo(25, 0); g.moveTo(-17, -5); g.lineTo(-17, 21); g.lineTo(17, 21); g.lineTo(17, -5); g.stroke(); },
    'Помощь': g => { g.beginPath(); g.arc(0, 0, 25, 0, 6.2832); g.stroke(); g.font = font(36, 700); g.textAlign = 'center'; g.fillText('?', 0, 13); },
  };
  const MTIP = { search: 'Найти закон по теме или министерству', filters: 'Отобрать законы: по сфере и по состоянию', eyes: 'Если двоится, мелко или устали глаза', home: 'Вернуться к виду на весь город', help: 'Что можно спросить и как выйти' };
  const MENU = [['Поиск', 'search'], ['Фильтры', 'filters'], ['Главная', 'home'], ['Помощь', 'help']];
  /* меню под ногами: пять кнопок и строка «слышу / не слышу» */
  function menuSpec() {
    const W = 1080, cw = 210, gp = 14, mw = 126, x0 = (W - cw * 4 - gp * 3 - 30 - mw) / 2, ops = [], hits = [], texts = [], mic = micState(), to = backTo();
    /* «Назад» — всегда на одном месте и говорит, куда вернёт */
    if (to) { meas.font = font(44, 600); const t = '‹ Назад: ' + to, w = Math.min(W - 20, Math.max(560, meas.measureText(t).width + 110)), x = (W - w) / 2; hits.push({ x, y: 2, w, h: 80, b: { id: 'back', t: 'Назад', go: back } }); texts.push(t);
      ops.push(g => { rr(g, x, 2, w, 80, 40); g.fillStyle = COL.pri; g.fill(); g.font = font(44, 600); g.textAlign = 'center'; g.fillStyle = COL.btnT; g.fillText(t, W / 2, 57); }); }
    MENU.forEach(([t, s], i) => { const x = x0 + i * (cw + gp); hits.push({ x, y: 96, w: cw, h: 126, b: { id: 'm:' + s, t, tip: MTIP[s], go: () => menuGo(s) } }); texts.push(t);
      ops.push(g => { rr(g, x, 96, cw, 126, 22); g.fillStyle = COL.btn; g.fill(); g.save(); g.translate(x + cw / 2, 135); g.scale(.92, .92); g.strokeStyle = g.fillStyle = COL.btnT; g.lineWidth = 5; g.lineJoin = g.lineCap = 'round'; ICON[t](g); g.restore(); g.font = font(40, 600); g.textAlign = 'center'; g.fillStyle = COL.btnT; g.fillText(t, x + cw / 2, 207); }); });
    /* микрофон справа: горит — город слушает и отвечает, перечёркнут — молчит и не слушает */
    const mx = x0 + cw * 4 + gp * 3 + 30; hits.push({ x: mx, y: 96, w: mw, h: 126, b: { id: 'voice', t: 'Микрофон', go: voiceToggle, get tip() { return V.tell ? 'Замолчать' : { on: 'Выключить голос', off: 'Включить голос', nap: 'Разбудить микрофон', no: 'Разрешите микрофон в телефоне' }[micState()]; } } });
    ops.push(g => { const on1 = mic === 'on', c = on1 ? '#ffffff' : '#8796a5'; g.beginPath(); g.arc(mx + mw / 2, 159, 60, 0, 6.2832); g.fillStyle = on1 ? COL.pri : COL.btn; g.fill(); g.lineWidth = 4; g.strokeStyle = on1 ? '#8fc4f2' : COL.bd; g.stroke();
      g.save(); g.translate(mx + mw / 2, 157); g.strokeStyle = g.fillStyle = c; g.lineWidth = 6; g.lineCap = 'round'; rr(g, -12, -38, 24, 46, 12); g.fill(); g.beginPath(); g.arc(0, -6, 23, .12, Math.PI - .12); g.stroke(); g.beginPath(); g.moveTo(0, 18); g.lineTo(0, 33); g.moveTo(-14, 35); g.lineTo(14, 35); g.stroke();
      if (mic === 'off' || mic === 'no') { g.strokeStyle = COL.btn; g.lineWidth = 15; g.beginPath(); g.moveTo(-32, -34); g.lineTo(32, 36); g.stroke(); g.strokeStyle = COL.r[3]; g.lineWidth = 7; g.beginPath(); g.moveTo(-32, -34); g.lineTo(32, 36); g.stroke(); } g.restore(); });
    return { W, H: 226, ops, hits, texts };
  }
  /* on — слушает, nap — заснул от тишины (Android), no — нет разрешения, off — выключен человеком */
  function micState() { return canHear() ? (!V.want ? 'off' : V.st === 'denied' ? 'no' : V.st === 'sleep' ? 'nap' : 'on') : C.sound ? 'on' : 'off'; }
  /* куда вернёт «Назад» — коротко, словами */
  function backTo() {
    if (!cur || cur.s === 'city' || cur.s === 'tour') return null; const h = hist[hist.length - 1]; if (!h) return 'Главная'; const c = x => x.length > 34 ? cut(x, 3) + '…' : x;
    return c(h.s === 'dir' ? h.d.name : h.s === 'house' ? h.t.m.short : h.s === 'in' ? h.t.subs[h.f].name : h.s === 'law' || h.s === 'more' ? 'закон' : h.s === 'list' ? 'список' : h.s === 'mins' ? 'ведомства' : h.s === 'guide' ? 'экскурсия' : TITLES[h.s] || (h.s === 'city' ? 'Главная' : 'ответ'));
  }
  function drawMenu() {
    const L = menuSpec();
    if (!ui.menu) {
      const c = document.createElement('canvas'); c.width = L.W; c.height = L.H; const tx = new T.CanvasTexture(c); tx.anisotropy = 4;
      const w = L.W * M_PX, h = L.H * M_PX, me = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tx, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
      me.frustumCulled = false; me.renderOrder = 1008; ui.g.add(me); ui.menu = { me, w, h, yaw: 0, pitch: -30.4 * D2R, d: 2.2, c, a: 1 };
    }
    const m = ui.menu, g = m.c.getContext('2d'); g.clearRect(0, 0, m.c.width, m.c.height); L.ops.forEach(f => f(g)); m.hits = L.hits; m.texts = L.texts; m.me.material.map.needsUpdate = true; put(m);
  }

  /* строка-подпись: то, что говорится вслух и не написано на карточке, а также «слышу: …» */
  function caption(t, sec, dim) {
    if (cap.p) { cap.p.dead = true; ui.dying.push(cap.p); cap.p = null; } cap.t = t || ''; if (!t) return;
    meas.font = font(40, 600); const w = Math.min(PW, Math.max(420, meas.measureText(t).width + 100));
    cap.p = panel({ w, pad: 20, order: 1012, bg: dim ? '#18222d' : '#1b3247', b: [{ k: 'line', t, s: 40, w: 600, c: dim ? COL.sub : COL.tx, max: 2 }] }, ui.main ? ui.main.yaw : H.yaw, -21.5 * D2R, 2.15); cap.left = sec || 3.5;
  }
  const note = t => caption(t, 5);                          /* голосом — только по просьбе, см. tell() */

  function texDot(fn, n) { const c = document.createElement('canvas'); c.width = c.height = n; fn(c.getContext('2d'), n); return new T.CanvasTexture(c); }
  const flatMat = o => new T.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, ...o });
  function ring(r0, r1, col, op) { const g = new T.RingGeometry(r0, r1, 72, 1, Math.PI / 2, -Math.PI * 2), m = new T.Mesh(g, flatMat({ color: col, opacity: op, side: T.DoubleSide })); m.frustumCulled = false; return m; }
  const part = (m, v) => m.geometry.setDrawRange(0, Math.round(72 * clamp(v, 0, 1)) * 6);
  function buildUI() {
    QX = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); ZA = new T.Vector3(0, 0, 1); YA = new T.Vector3(0, 1, 0); tmpV = new T.Vector3(); tmpQ = new T.Quaternion();
    H.q = null; H.raw = null; H.my = H.mp = 0; H.yaw0 = null; H.flat = true; H.side = false; H.ang = 0; cssTurn = turnWant = 0;
    ui.g = new T.Group(); ui.h = new T.Group(); ui.dying = []; ui.side = []; ui.lifting = 0; MO = null; FL = null; H.body = 0; ui.main = null; ui.menu = null; ui.menuYaw = 0; cap.p = null;
    scn.add(ui.g); scn.add(ui.h);
    /* затемнение города под карточкой и при переходах */
    ui.dim = new T.Mesh(new T.PlaneGeometry(8, 8), flatMat({ color: 0x05090e, opacity: 1 })); ui.dim.position.z = -1; ui.dim.renderOrder = 1000; ui.dim.frustumCulled = false; ui.h.add(ui.dim);
    /* при ходьбе джойстиком края поля зрения темнеют — так меньше укачивает */
    ui.vig = new T.Mesh(new T.PlaneGeometry(3.2, 3.2), flatMat({ map: texDot((g, n) => { const a = g.createRadialGradient(n / 2, n / 2, n * .12, n / 2, n / 2, n * .4); a.addColorStop(0, 'rgba(4,8,12,0)'); a.addColorStop(1, 'rgba(4,8,12,1)'); g.fillStyle = a; g.fillRect(0, 0, n, n); }, 256), opacity: 0 })); ui.vig.position.z = -1; ui.vig.renderOrder = 1001; ui.vig.frustumCulled = false; ui.h.add(ui.vig);
    /* город за раскрытым домом притушен, как на карте сайта; после этой шторки глубина начинается заново — дом не прячется за городом */
    ui.veil = new T.Mesh(new T.PlaneGeometry(12, 12), flatMat({ color: 0x0a0e13, opacity: 0 })); ui.veil.position.z = -1; ui.veil.renderOrder = 905; ui.veil.frustumCulled = false; ui.veil.visible = false; ui.veil.onAfterRender = () => { rdr.state.buffers.depth.setMask(true); rdr.clearDepth(); }; ui.h.add(ui.veil);
    ui.hov = new T.Mesh(new T.PlaneGeometry(1, 1), flatMat({ color: 0xffffff, opacity: .14 })); ui.hov.renderOrder = 1011; ui.hov.visible = false; ui.hov.frustumCulled = false; ui.g.add(ui.hov);
    /* точка взгляда и кружок внизу */
    const c = ui.ret = new T.Group(); ui.h.add(c); const u = D2R;
    const back = new T.Mesh(new T.CircleGeometry(.55 * u, 24), flatMat({ color: 0x0a0f15, opacity: .75 })), dot = new T.Mesh(new T.CircleGeometry(.32 * u, 24), flatMat({ color: 0xf4efe2 }));
    back.renderOrder = 1020; dot.renderOrder = 1021; c.add(back, dot);
    ui.r0 = ring(.95 * u, 1.5 * u, 0x0a0f15, .7); ui.r0.renderOrder = 1020; ui.r1 = ring(1.05 * u, 1.4 * u, 0xf4efe2, 1); ui.r1.renderOrder = 1021; c.add(ui.r0, ui.r1);
    ui.low = new T.Group(); ui.low.position.y = -Math.tan(14 * u); c.add(ui.low);
    const lb = new T.Mesh(new T.CircleGeometry(2.25 * u, 48), flatMat({ color: 0x0a0f15, opacity: .85 })), lt = ring(1.45 * u, 1.95 * u, 0x5d7186, 1); ui.r2 = ring(1.45 * u, 1.95 * u, 0xffd98a, 1);
    lb.renderOrder = 1022; lt.renderOrder = 1023; ui.r2.renderOrder = 1024; ui.low.add(lb, lt, ui.r2);
    const lc = document.createElement('canvas'); lc.width = 880; lc.height = 186; ui.lc = lc; ui.lab = new T.Mesh(new T.PlaneGeometry(880 / 22 * u, 186 / 22 * u), flatMat({ map: new T.CanvasTexture(lc) })); ui.lab.position.y = -6.7 * u; ui.lab.renderOrder = 1023; ui.low.add(ui.lab);
    [back, dot, lb, lt, ui.lab].forEach(m => { m.frustumCulled = false; }); ui.retD = 2.2;
    /* подсветка дома и окна, на которые смотрят */
    ui.w = new T.Group(); scn.add(ui.w);
    ui.box = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), new T.LineBasicMaterial({ color: 0xffe9b8, transparent: true, opacity: .9, fog: false })); ui.box.visible = false;
    const ft = texDot((g, n) => { g.strokeStyle = '#fff'; g.lineWidth = n * .07; g.strokeRect(n * .06, n * .06, n * .88, n * .88); }, 128);
    const fm = () => new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ft, transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false, side: T.DoubleSide }));
    ui.fr = fm(); ui.cur = fm(); ui.cur.material.color.set(0xffd98a); ui.fr.renderOrder = ui.cur.renderOrder = 890; ui.fr.visible = ui.cur.visible = false; ui.w.add(ui.box, ui.fr, ui.cur);
    /* названия районов над кварталами — видны с высоты */
    ui.tags = DIRS.map(d => {
      const c2 = document.createElement('canvas'), g = c2.getContext('2d'); g.font = font(44, 600); const w = Math.ceil(g.measureText(d.name).width) + 84; c2.width = w; c2.height = 84;
      rr(g, 2, 2, w - 4, 80, 40); g.fillStyle = COL.bg; g.fill(); g.lineWidth = 3; g.strokeStyle = HU(d); g.stroke(); g.beginPath(); g.arc(36, 42, 11, 0, 6.2832); g.fillStyle = HU(d); g.fill(); g.font = font(44, 600); g.fillStyle = COL.tx; g.fillText(d.name, 58, 58);
      const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c2), transparent: true, fog: false, depthTest: false, toneMapped: false })), v = d.R + d.QD * .5;
      s.position.set(d.ca * v - d.sa * d.uC, (m => m + (m > 450 ? 92 : 135))(Math.max(...d.towers.map(t => t.h + t.ch))), d.sa * v + d.ca * d.uC); s.renderOrder = 900; s.userData = { d, w, h: 84 }; ui.w.add(s); return s;
    });
    /* цифра над домом: красная — сколько законов пора проверить, жёлтая — с замечаниями, галочка — всё чисто */
    ui.pins = TOWERS.map(t => {
      const c3 = document.createElement('canvas'); c3.width = c3.height = 96; const g = c3.getContext('2d'), v = t.risky || t.warn; g.beginPath(); g.arc(48, 48, 42, 0, 6.2832); g.fillStyle = t.risky ? COL.r[3] : t.warn ? COL.r[2] : '#1d3b34'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#0a0f15'; g.stroke();
      if (v) { g.font = font(54, 700); g.textAlign = 'center'; g.fillStyle = '#10161e'; g.fillText(v, 48, 67); } else { g.strokeStyle = COL.r[0]; g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(30, 50); g.lineTo(43, 63); g.lineTo(67, 35); g.stroke(); }
      const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c3), transparent: true, fog: false, toneMapped: false })); s.position.set(t.x, t.h + t.ch + 44, t.z); s.renderOrder = 880; s.userData = { t }; ui.w.add(s); return s;
    });
    ui.names = TOWERS.map(t => {
      const c2 = document.createElement('canvas'), g = c2.getContext('2d'); g.font = font(40, 600); const w = Math.ceil(g.measureText(t.m.short).width) + 44; c2.width = w; c2.height = 70;
      rr(g, 2, 2, w - 4, 66, 22); g.fillStyle = COL.bg; g.fill(); g.lineWidth = 3; g.strokeStyle = COL.bd; g.stroke(); g.font = font(40, 600); g.fillStyle = COL.tx; g.textAlign = 'center'; g.fillText(t.m.short, w / 2, 49);
      const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c2), transparent: true, fog: false, depthTest: false, toneMapped: false })); s.renderOrder = 895; s.visible = false; s.userData = { t, w, h: 70 }; ui.w.add(s); return s;
    });
    drawMenu();
  }
  function dropUI() {
    [ui.g, ui.h, ui.w].forEach(g => { if (!g) return; scn.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) { if (m.map) m.map.dispose(); m.dispose(); } }); });
    ui.g = ui.h = ui.w = ui.main = ui.menu = null; cap.p = null; ui.dying = [];
    E.rt.forEach((r, i) => { if (r) r.dispose(); E.rt[i] = null; E.mesh[i] && (E.mesh[i].geometry.dispose(), E.mesh[i].material.dispose()); E.mesh[i] = null; }); E.scene = null;
  }

  /* ═══ места: где стоит человек ═══ */
  /* окно закона так, как оно нарисовано на фасаде (f = 0 — к улице) */
  function winAt(t, id) {
    const l = LAW[id], i = l._sub.wr0 + Math.floor(l._q / t.wcols); return winCell(t, i, l._q % t.wcols, t._vr ? t._vr.f : 0);
  }
  function winCell(t, i, c, f) {
    const a = Q4[f], b = Q4[(f + 1) & 3], n = [[0, -1], [1, 0], [0, 1], [-1, 0]][f], fr = (c + .5) / t.wcols, y0 = Math.min(t.h * .15, 22), fh = (t.h - y0) / t.wrows;
    const p = loc(t, (a[0] + (b[0] - a[0]) * fr) * t.w / 2 + n[0] * 1.2, (a[1] + (b[1] - a[1]) * fr) * t.d / 2 + n[1] * 1.2);
    return { x: p[0], y: y0 + (i + .5) * fh, z: p[1], nx: n[0] * t.cr - n[1] * t.sr, nz: n[0] * t.sr + n[1] * t.cr, w: (f & 1 ? t.d : t.w) / t.wcols * .72, h: fh * .86 };
  }
  function cityPose() { const a = -Math.PI / 2 + .35, r = RMAXR * 1.12; return { x: Math.cos(a) * r, z: Math.sin(a) * r, y: 430, yaw: a + Math.PI }; }
  /* напротив фасада, чтобы дом был виден целиком без запрокидывания головы. У части домов окна со
     стороны улицы закрыты колоннами или стеклянной стеной, поэтому сторону выбираем сами:
     ту, где видно больше окон-законов и есть куда отойти. Считаем один раз на дом */
  function facePose(t, f) {
    const n = [[0, -1], [1, 0], [0, 1], [-1, 0]][f], nx = n[0] * t.cr - n[1] * t.sr, nz = n[0] * t.sr + n[1] * t.cr, fw = f & 1 ? t.d : t.w, hf = (f & 1 ? t.w : t.d) / 2;
    const want = clamp(t.h * 1.02, 165, 530), c0 = loc(t, n[0] * hf + (f & 1 ? 0 : fw * .18), n[1] * hf + (f & 1 ? fw * .18 : 0));
    let free = want; for (let o = 34; o < want; o += 30) { const k = WK.clearRay(c0[0] + nx * o, c0[1] + nz * o, nx, nz, want - o + 30); if (k >= want - o) { free = want; break; } if (o + k > 90) { free = o + k; break; } free = 60; }
    const d = free >= want ? want : Math.max(80, free - 24);
    return { x: c0[0] + nx * d, z: c0[1] + nz * d, y: clamp(t.h * .34, 60, 200), yaw: Math.atan2(-nz, -nx), d, room: d / want };
  }
  function housePose(t) {
    if (t._vr) return t._vr;
    const rc = new T.Raycaster(), o = new T.Vector3(), v = new T.Vector3(), glass = R.city.children.filter(m => m.isMesh && m.material.isMeshStandardMaterial); let best = null;
    const ids = t.subs.flatMap(x => x.laws), walls = [t._3.far, ...TOWERS.filter(o => o !== t && Math.hypot(o.x - t.x, o.z - t.z) < 900).map(o => o._3.far)], ev = Math.ceil(ids.length / 14);
    for (const f of [0, 2, 1, 3]) {
      const p = facePose(t, f); o.set(p.x, p.y, p.z); let ok = 0, n = 0;
      ids.forEach((id, i) => { if (i % ev) return; n++; const l = LAW[id], w = winCell(t, l._sub.wr0 + Math.floor(l._q / t.wcols), l._q % t.wcols, f); v.set(w.x, w.y, w.z).sub(o); const L = v.length(); rc.set(o, v.normalize()); rc.near = 1; rc.far = L - 2.5; if (!rc.intersectObjects(walls, false).length && !rc.intersectObjects(glass, false).length) ok++; });
      p.f = f; p.seen = ok / n; p.score = p.seen * 1.6 + Math.min(1, p.room) * .6 + (f ? 0 : .08); if (!best || p.score > best.score) best = p;
    }
    return t._vr = best;
  }
  /* откуда смотреть на раскрытое здание: с угла, чтобы видеть две стены, и там, где его ничто не загораживает */
  const topOf = t => t.h + t.ch + openGap(t) * (t.subs.length - 1), tanD = a => Math.tan(a * D2R);
  function openPose(t) {
    if (t._op) return t._op; const h = housePose(t), H2 = topOf(t), y = H2 * tanD(-BOTP) / (tanD(-BOTP) + tanD(TOPP)); let best = null;
    for (const o of [34, -34, 46, -46, 22, -22, 60, -60, 8, -8, 80, -80, 115, -115, 146, -146, 180]) {
      const a = h.yaw + o * D2R, dx = Math.cos(a), dz = Math.sin(a), hw = Math.max(...Q4.map(q => { const c = loc(t, q[0] * t.w / 2, q[1] * t.d / 2); return Math.abs(-(c[0] - t.x) * dz + (c[1] - t.z) * dx); })), D = Math.max(H2 / (tanD(TOPP) - tanD(BOTP)), hw / tanD(7.5), 300); let k = Math.abs(Math.abs(o) - 34) / 110;
      for (const q of TOWERS) if (q !== t) { const x = q.x - t.x, z = q.z - t.z, al = -(x * dx + z * dz), la = Math.abs(-x * dz + z * dx), R0 = Math.max(q.w, q.d) * .62; if (al > 0 && al < D + R0 + 60 && la < R0 + 45) k += q.h > y * .5 ? 1 : .4; if (Math.abs(al - D) < R0 + 70 && la < R0 + 70) k += 6; }
      if (!best || k < best.k) best = { k, yaw: a, hw, D, y, ang: Math.atan(hw / D) / D2R };
    }
    return t._op = best;
  }
  function viewPose(t) { const o = openPose(t); return { x: t.x - Math.cos(o.yaw) * o.D, z: t.z - Math.sin(o.yaw) * o.D, y: o.y, yaw: o.yaw - TX * D2R, D: o.D }; }
  /* у этажа: ближе и чуть выше его крыши */
  const roofOf = (t, f) => { const yb = Math.min(t.h * .15, 22), so = t.subs[f]; return (f === t.subs.length - 1 ? t.h : yb + (so.wr0 + so.wrows) * (t.h - yb) / t.wrows) + openGap(t) * f; };
  function floorPose(t, f) { const o = openPose(t), D = clamp(o.hw / tanD(9), 230, Math.max(260, o.D * .8)), L = sheetLay(t.subs[f].laws.length); return { x: t.x - Math.cos(o.yaw) * D, z: t.z - Math.sin(o.yaw) * D, y: roofOf(t, f) - D * tanD(L.base(L.rows - 1)), yaw: o.yaw, D }; }
  /* названия районов не должны наезжать друг на друга: дальние поднимаем выше */
  function spreadTags() {
    const a = ui.tags.map(s => { const dx = s.position.x - P.x, dz = s.position.z - P.z, d = Math.hypot(dx, dz), y = s.userData.y0 = s.userData.y0 || s.position.y; s.position.y = y; return { s, d, yaw: Math.atan2(dz, dx), w: s.userData.w / 25 / 2 * D2R, p: Math.atan2(y - P.y, d) }; }).sort((x, y) => x.d - y.d);
    a.forEach((t, i) => { for (let k = 0; k < 4; k++) { const c = a.slice(0, i).find(o => Math.abs(wrapA(o.yaw - t.yaw)) < o.w + t.w + .02 && Math.abs(o.p - t.p) < 4.6 * D2R); if (!c) break; t.p = c.p + 4.8 * D2R; } t.s.position.y = P.y + Math.tan(t.p) * t.d; });
  }
  /* имена домов в районе: висят над крышами и расходятся по высоте, если тесно */
  function spreadNames(d) {
    const a = ui.names.filter(s => s.userData.t.dir === d).map(s => { const t = s.userData.t, dx = t.x - P.x, dz = t.z - P.z, D = Math.hypot(dx, dz), y = t.h + t.ch + 44 + D * .045; s.position.set(t.x, y, t.z); return { s, D, yaw: Math.atan2(dz, dx), w: s.userData.w / 50 * D2R, p: Math.atan2(y - P.y, D) }; }).sort((x, y) => x.p - y.p);
    a.forEach((t, i) => { for (let k = 0; k < 6; k++) { const c = a.slice(0, i).find(o => Math.abs(wrapA(o.yaw - t.yaw)) < o.w + t.w + .015 && Math.abs(o.p - t.p) < 3.3 * D2R); if (!c) break; t.p = c.p + 3.4 * D2R; } t.s.position.y = P.y + Math.tan(t.p) * t.D; });
  }
  const opened = pl => !!(pl && (pl.k === 'in' || pl.k === 'house' && !pl.plain));
  const samePlace = (a, b) => a && b && a.k === b.k && !a.plain === !b.plain && a.t === b.t && a.d === b.d && a.f === b.f;
  function stand(p) { P.x = p.x; P.y = p.y; P.z = p.z; P.vx = P.vz = P.vy = 0; P.base = -p.yaw - Math.PI / 2 - (H.q ? H.yaw : 0); }
  function fade(cb, v) { fadeTo = 1; fadeV = v || 3; fadeCb = cb; }
  /* район целиком: стоим над площадью, лицом к его домам */
  function dirPose(d) { const v = d.R - 430, x = d.ca * v - d.sa * d.uC * .6, z = d.sa * v + d.ca * d.uC * .6, c = dirMid(d); return { x, z, y: 165, yaw: Math.atan2(c.z - z, c.x - x) }; }
  const dirMid = d => { const v = d.R + d.QD * .5; return { x: d.ca * v - d.sa * d.uC, z: d.sa * v + d.ca * d.uC }; };
  const poseOf = pl => pl.k === 'city' ? cityPose() : pl.k === 'dir' ? dirPose(pl.d) : pl.plain ? housePose(pl.t) : pl.k === 'in' ? floorPose(pl.t, pl.f) : viewPose(pl.t), fogOf = pl => pl.k === 'city' ? (DARK ? .0001 : .00007) : pl.k === 'dir' ? (DARK ? .00015 : .0001) : (DARK ? .00026 : .00018);
  /* ——— перелёт ———
     Сначала плавно вверх, потом над крышами, потом мягко вниз. Город при этом разворачивается медленно,
     а края поля зрения темнеют: так в очках меньше укачивает. Высоту подбираем так, чтобы не задеть ни один дом */
  let FL = null, quick = false;
  const soft = u => u * u * u * (u * (u * 6 - 15) + 10);
  /* ход без рывков: мягкий разгон, ровная середина, мягкая остановка. Середина не «стреляет», поэтому можно лететь быстрее */
  const glide = (u, a) => { const V = 1 / (1 - a), s = x => x * x * x - x * x * x * x / 2; u = clamp(u, 0, 1); return u < a ? V * a * s(u / a) : u > 1 - a ? 1 - V * a * s((1 - u) / a) : V * (u - a / 2); };
  const flyAt = (f, u) => { const e = glide(u, .4); if (f.slide) return { x: lerp(f.a.x, f.b.x, e), z: lerp(f.a.z, f.b.z, e), y: lerp(f.a.y, f.b.y, e) }; const h = glide((u - .05) / .9, .42); return { x: lerp(f.a.x, f.b.x, h), z: lerp(f.a.z, f.b.z, h), y: lerp(f.a.y, f.b.y, e) + f.up * (1 - Math.pow(2 * e - 1, 4)) }; };
  function clearPath(f) {
    for (let k = 1; k < 60; k++) { const p = flyAt(f, k / 60); for (const t of TOWERS) { const dx = p.x - t.x, dz = p.z - t.z; if (p.y < t.h + t.ch + 30 && Math.abs(dx * t.cr + dz * t.sr) < t.w / 2 + 34 && Math.abs(-dx * t.sr + dz * t.cr) < t.d / 2 + 34) return false; } } return true;
  }
  function flyTo(pl, pose) {
    const dist = Math.hypot(pose.x - P.x, pose.z - P.z), front = clamp(H.body || 0, -1.2, 1.2), b1 = -pose.yaw - Math.PI / 2 - front, dB = wrapA(b1 - P.base);
    const f = { pl, pose, front, a: { x: P.x, y: P.y, z: P.z, base: P.base, fog: scn.fog.density }, b: { x: pose.x, y: pose.y, z: pose.z }, dB, fog: fogOf(pl), up: clamp(dist * .12, 18, 130), t: 0 };
    for (let g = 0; g < 24 && !clearPath(f); g++) f.up += 32;
    f.dur = Math.max(clamp(1.35 + (dist + f.up * 1.5) / 620, 2.2, 3.9), Math.abs(dB) / D2R * 1.67 / 62); P.vx = P.vz = P.vy = 0; FL = f;
  }
  /* от дома к этажу и обратно: короткий плавный ход по прямой */
  function slideTo(pl, pose) {
    const front = MO.front || 0, dB = wrapA(-pose.yaw - Math.PI / 2 - front - P.base), dist = Math.hypot(pose.x - P.x, pose.z - P.z, pose.y - P.y);
    FL = { pl, pose, front, slide: 1, a: { x: P.x, y: P.y, z: P.z, base: P.base, fog: scn.fog.density }, b: { x: pose.x, y: pose.y, z: pose.z }, dB, fog: fogOf(pl), up: 0, t: 0, dur: clamp(.8 + dist / 520, 1, 1.7) }; P.vx = P.vz = P.vy = 0;
  }
  function flyStep(dt) {
    const f = FL; f.t += dt; if (!MO && opened(f.pl) && f.t > f.dur * .74) moOpen(f.pl.t, f.pl.k === 'in' ? f.pl.f : -1);      /* подлетаем — и здание уже раскрывается */
    const u = clamp(f.t / f.dur, 0, 1), e = glide(u, .4), p = flyAt(f, u); f.v = Math.sin(Math.PI * u);
    P.x = p.x; P.y = p.y; P.z = p.z; P.base = f.a.base + f.dB * glide(u, .4); scn.fog.density = lerp(f.a.fog, f.fog, e); if (u >= 1) land();
  }
  function land() { const f = FL; if (!f) return; FL = null; P.x = f.pose.x; P.y = f.pose.y; P.z = f.pose.z; P.base = f.a.base + f.dB; P.vx = P.vz = P.vy = 0; arrive(f.pl, f.front); if (f.then) slideTo(place, poseOf(place)); }
  function arrive(pl, front) {
    scn.fog.density = fogOf(pl); ui.cur.visible = false; if (pl.k === 'city' || pl.k === 'dir') spreadTags(); if (pl.k === 'dir') spreadNames(pl.d);
    /* карточка и меню оказываются там же, где новый дом, — прямо перед глазами */
    ui.menuYaw = front; ui.yaw = front; if (ui.main) { ui.main.yaw = front; ui.main.a = Math.min(ui.main.a, .02); put(ui.main); } if (opened(pl)) { if (!MO || MO.out || MO.t !== pl.t) moOpen(pl.t, pl.k === 'in' ? pl.f : -1, arrive.now); MO.front = front; } arrive.now = 0; if (cap.p) { cap.p.yaw = front; put(cap.p); } sides(); G.from = H.dir ? H.dir.clone() : null;
  }
  /* ——— здание раскрывается по этажам, как на сайте ———
     Не макет, а тот самый дом, который стоит в городе, на своём месте: город вокруг гаснет, этажи расходятся,
     слева — темы. Выбрали тему — подлетаем к её этажу, всё, что выше, растворяется, и на этаже встают листы-законы */
  let MO = null;
  const MD = 7, TOPP = 16, BOTP = -20, TX = 11, PPD = 18, INK = ['#1d7a55', '#2b5f9e', '#9a5b00', '#b3261e'], STW = ['Без замечаний', 'Есть смежный', 'Есть замечание', 'Пора проверить'];
  const tan = a => Math.tan(a * D2R);
  const moMat = o => new T.MeshBasicMaterial({ transparent: true, fog: false, toneMapped: false, ...o });
  function moMesh(g, m, ord, par) { const x = new T.Mesh(g, m); x.renderOrder = ord; x.frustumCulled = false; (par || MO.root).add(x); return x; }
  function moTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.anisotropy = Math.min(8, rdr.capabilities.getMaxAnisotropy()); return t; }
  /* подпись-пилюля; одна строка, длинные названия чуть мельче, а не в две строки */
  const cssv = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
  function moPill(lines, o) {
    const K = { bg: cssv('--card') || (DARK ? '#161d2a' : '#ffffff'), ink: cssv('--ink'), sub: cssv('--ink2'), r3: cssv('--r3') }, fnt = (l, z) => l.it ? `italic 500 ${z}px ${cssv('--serif') || 'Georgia, serif'}` : font(z, l.w || 600);
    const pd = o.pd || 26, ms = document.createElement('canvas').getContext('2d'), parts = l => l.p || [[l.t, l.c]], L = lines.map(l => { let z = l.s; const w = () => { ms.font = fnt(l, z); return parts(l).reduce((a, q) => a + ms.measureText(q[0]).width, 0); }; while (z > (l.min || z) && w() > o.max) z--; return { ...l, s: z, wd: w() }; }), w = Math.ceil(Math.max(...L.map(l => l.wd)) + pd * 2 + (o.dot ? 34 : 0)), h = Math.ceil(L.reduce((a, l) => a + l.s * 1.28, 0) + (o.pv || 20));
    const tx = moTex(w, h, g => { rr(g, 2, 2, w - 4, h - 4, L.length > 1 ? 24 : Math.min(h / 2 - 2, 40)); g.fillStyle = K.bg; g.fill(); g.lineWidth = 2.5; g.strokeStyle = DARK ? '#34445a' : '#c3ccd8'; g.stroke(); let y = (o.pv || 20) / 2; if (o.dot) { g.beginPath(); g.arc(pd + 6, y + L[0].s * .64, 10, 0, 6.2832); g.fillStyle = o.dot; g.fill(); }
      L.forEach(l => { let x = pd + (o.dot ? 34 : 0); g.textAlign = 'left'; g.font = fnt(l, l.s); parts(l).forEach(q => { g.fillStyle = K[q[1]] || q[1] || K.ink; g.fillText(q[0], x, y + l.s * .98); x += g.measureText(q[0]).width; }); y += l.s * 1.28; }); });
    const u = D2R / PPD, m = moMesh(new T.PlaneGeometry(w * u, h * u), moMat({ map: tx, opacity: 0, depthTest: false, depthWrite: false }), 950); m.userData = { w: w / PPD, h: h / PPD, u, txt: lines.map(l => parts(l).map(q => q[0]).join('')).join(' | ') }; return m;
  }
  /* вторая строка подписи — слово в слово как на карте сайта: «6 НПА · 1 к проверке» */
  const npa = (a, r) => ({ s: 32, min: 26, w: 500, p: [[a.toUpperCase(), 'sub'], ...(r ? [[' · ', 'sub'], [`${r} К ПРОВЕРКЕ`, 'r3']] : [])] });
  const subsN = n => n + ' ' + plural(n, 'подсфера', 'подсферы', 'подсфер');
  /* повесить подпись: ax — край по горизонтали в градусах, rt — это правый край */
  function pinAt(m, yawD, pitD, rt, d) { const D = d || MD, q = m.userData; m.scale.setScalar(D); m.position.set(D * tan(yawD) - (rt ? q.w / 2 * D2R * D : 0), D * tan(pitD), -D); q.x = rt ? yawD - q.w / 2 : yawD; q.y = pitD; }
  function paper(l, full) {
    const pal = PAL(), cs = linesOf(l).split('|').filter(Boolean), W = full ? 300 : 168, H = full ? 372 : 224, f = W * .17;
    let cutT = false; const tx = moTex(W, H, (g, w, h) => {
      g.beginPath(); g.moveTo(2, 2); g.lineTo(w - f, 2); g.lineTo(w - 2, f); g.lineTo(w - 2, h - 2); g.lineTo(2, h - 2); g.closePath(); g.fillStyle = DARK ? '#e9edf2' : '#ffffff'; g.fill(); g.lineWidth = 2; g.strokeStyle = DARK ? '#b9c4cf' : '#b4bfca'; g.stroke(); g.beginPath(); g.moveTo(w - f, 2); g.lineTo(w - 2, f); g.lineTo(w - f, f); g.closePath(); g.fillStyle = pal.pap2; g.fill();
      if (!full) { g.fillStyle = pal.pline; g.fillRect(w * .15, h * .2, w * .36, h * .065); for (let i = 0; i < 4; i++) { g.fillStyle = cs[i] || pal.pline; g.fillRect(w * .15, h * (.38 + i * .14), w * (cs[i] ? .7 : i === 3 ? .42 : .6), h * (cs[i] ? .075 : .055)); } return; }
      const iw = w - 40, fit = z => { meas.font = font(z, 600); return l.t.split(/\s+/).every(x => meas.measureText(x).width <= iw); }; let z = 34; while (z > 23 && (!fit(z) || wrapT(l.t, z, 600, iw).length * z * 1.2 > h - 130)) z--;
      const mx = Math.floor((h - 130) / (z * 1.2)), all = wrapT(l.t, z, 600, iw), ls = wrapT(l.t, z, 600, iw, mx); cutT = all.length > mx; g.font = font(z, 600); g.fillStyle = '#17202b'; g.textAlign = 'left'; ls.forEach((x, i) => g.fillText(x, 20, 54 + z * .8 + i * z * 1.2));
      g.fillStyle = INK[l.risk]; g.fillRect(20, h - 62, w - 40, l.risk > 1 ? 9 : 4); g.font = font(29, 600); g.fillText(STW[l.risk], 20, h - 20);
    }); tx.cutT = cutT; return tx;
  }
  /* как разложить листы: сколько рядов и где их основания, в градусах от взгляда прямо */
  function sheetLay(n) {
    const full = n <= 10, rows = full ? (n <= 4 ? 1 : 2) : 3, cols = Math.ceil(n / rows), aw = full ? (cols > 4 ? 10.4 : cols > 3 ? 11.8 : rows > 1 ? 12.2 : 13.6) : Math.min(7.4, 52 / cols - 1), ah = aw * (full ? 1.24 : 1.333), sx = aw + (full ? 1.2 : 1), sy = ah + (full ? 1.5 : 1.3), mid = rows > 1 ? 3 : 0;
    return { n, full, rows, cols, aw, ah, sx, sy, mid, base: r => mid + ((rows - 1) / 2 - r) * sy - ah / 2 };
  }
  const rootAt = (g, p) => { g.position.set(p.x, p.y, p.z); g.rotation.y = -p.yaw - Math.PI / 2; g.scale.setScalar(p.D / MD); };
  /* спрятать или вернуть обычный дом, пока на его месте стоит раскрытый */
  function realHide(t, hide) {
    t._3.far.visible = !hide; if (t._3.near) t._3.near.visible = !hide; if (t._3.sign) t._3.sign.visible = !hide; const W = R.win, Z = realHide.z || (realHide.z = new T.Matrix4().makeScale(0, 0, 0));
    for (const [im, ar] of [[W.n, W.cn], [W.w, W.cw], [W.r, W.cr]]) { const a = im.instanceMatrix.array; let ch = 0; for (let i = 0; i < ar.length; i++) if (ar[i].t === t) { if (hide) { ar[i].m = Array.from(a.slice(i * 16, i * 16 + 16)); Z.toArray(a, i * 16); } else if (ar[i].m) { a.set(ar[i].m, i * 16); ar[i].m = null; } ch = 1; } if (ch) im.instanceMatrix.needsUpdate = true; }
  }
  function moOpen(t, f, now) {
    moDrop(); const S = WK.split(t), n = t.subs.length, gap = openGap(t), op = openPose(t), vp = viewPose(t);
    MO = { t, f: -1, g: new T.Group(), root: new T.Group(), fl: [], tags: [], docs: [], sheet: null, a: now ? 1 : 0, o: now ? 1 : 0, k: 0, tv: now ? 1 : 0, gap, op, vp, front: ui.menuYaw }; scn.add(MO.g); scn.add(MO.root); rootAt(MO.root, vp);
    const pal = PAL(), wc = new T.Color(R.win.n.material.color), geo = B => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(B.c, 3)); return g; };
    S.parts.forEach((pt, j) => {
      const g = new T.Group(), ms = [], add = (ge, m) => { m.transparent = true; ms.push(m); moMesh(ge, m, 920 + j, g); }; MO.g.add(g);
      for (const k of ['m', 'glass', 'metal', 'lamp']) if (pt[k].p.length) add(geo(pt[k]), S.mats[k].clone());
      /* окна: обычные, жёлтые, красные. Горят ровно, без мигания */
      const Wn = { p: [], n: [], c: [] }, cl = [wc, wc, new T.Color('#f2a51e'), new T.Color('#f0453b')];
      pt.wins.forEach(w => { const ux = w.nz, uz = -w.nx, c = cl[w.r]; for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) { const x0 = ((a + .055) / 3 - .5) * w.ww, x1 = ((a + .945) / 3 - .5) * w.ww, y0 = w.y + ((b + .06) / 2 - .5) * w.wh, y1 = w.y + ((b + .94) / 2 - .5) * w.wh, q = (x, y) => Wn.p.push(w.x + ux * x, y, w.z + uz * x); q(x0, y0); q(x1, y0); q(x1, y1); q(x0, y0); q(x1, y1); q(x0, y1); for (let z = 0; z < 6; z++) { Wn.n.push(w.nx, 0, w.nz); Wn.c.push(c.r, c.g, c.b); } } });
      if (Wn.p.length) add(geo(Wn), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }));
      const so = j < n ? t.subs[j] : null; let e = null; if (so) { e = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(t.w + 5, pt.hi - pt.lo, t.d + 5)), new T.LineBasicMaterial({ color: 0xffd98a, transparent: true, fog: false })); e.position.set(t.x, (pt.hi + pt.lo) / 2, t.z); e.rotation.y = -t.rot; e.renderOrder = 940; e.visible = false; e.frustumCulled = false; g.add(e); }
      MO.fl.push({ g, ms, e, so, j: Math.min(j, n - 1), roof: j === n, mid: (pt.lo + pt.hi) / 2, h: 0, op: 1 });
      if (!so) return; const dot = so.risky ? cssv('--r3') : HU(t.dir), one = { t: so.name, s: 38, min: 30, it: 1 }, p = moPill([one], { dot, max: 540, pd: 22, pv: n > 6 ? 8 : 18 }), p2 = moPill([one, npa(so.n + ' НПА', so.risky)], { dot, max: 540, pd: 22, pv: 18 }); p2.renderOrder = 952; p.userData.so = so; p.userData.p2 = p2; MO.tags.push(p);
    });
    MO.head = moPill([...wrapT(t.m.name, 42, 600, 820, 2).map(x => ({ t: x, s: 42 })), npa(`${t.abbr} · ${t.n} НПА · ${subsN(n)}`, t.risky)], { dot: HU(t.dir), max: 900, pd: 30, pv: 24 });
    realHide(t, true); moAim(f, now); moFrame(0);
  }
  /* какая тема раскрыта: −1 — весь дом */
  function moAim(f, now) {
    if (!MO || MO.f === f && MO.f0 != null) return; MO.f0 = 1; MO.f = f; if (f >= 0) MO.lf = f; if (MO.sheet) { if (now || MO.k < .02) killSheet(MO.sheet); else { MO.sheet.out = 1; (MO.old = MO.old || []).push(MO.sheet); } MO.sheet = null; MO.docs = []; }
    if (f >= 0) { moSheet(f); if (now) { MO.k = 1; MO.sheet.t = 9; } } else if (now) MO.k = 0;
  }
  function moSheet(f) {
    const t = MO.t, so = t.subs[f], n = so.laws.length, L = sheetLay(n), { rows, cols, aw, ah, sx, full } = L, pal = PAL(), fp = floorPose(t, f), sh = { g: new T.Group(), docs: [], pills: [], t: 0, f, all: [], slab: new T.Group() }; scn.add(sh.g); rootAt(sh.g, fp); sh.g.add(sh.slab); MO.sheet = sh;
    /* площадка — продолжение крыши этажа; второй ряд листов стоит на полке выше */
    const M = c => moMat({ color: new T.Color(c) }), col = pal.plaza, ST = .95, zOf = r => MD + (rows - 1 - r) * ST, yOf = r => zOf(r) * tan(L.base(r)), y0 = yOf(rows - 1), hw = MD * tan(cols * sx / 2 + 1.4);
    for (let r = 0; r < rows; r++) { const y = yOf(r), h = r === rows - 1 ? .13 : .07, w = hw * zOf(r) / MD, b = moMesh(new T.BoxGeometry(w * 2, h, ST), [M(shade(col, -.3)), M(shade(col, -.3)), M(col), M(shade(col, -.4)), M(shade(col, -.24)), M(col)], 928 + r, sh.slab); b.position.set(0, y - h / 2, -zOf(r)); sh.all.push(b); }
    so.laws.forEach((id, k) => {
      const l = LAW[id], r = Math.floor(k / cols), m = r === rows - 1 ? n - cols * (rows - 1) : cols, yw = (k % cols - (m - 1) / 2) * sx, p = L.base(r), z = zOf(r) - .1, w = z * D2R * aw, h = z * D2R * ah, tx = paper(l, full), y = yOf(r);
      const d = moMesh(new T.PlaneGeometry(w, h), moMat({ map: tx, opacity: 0, side: T.DoubleSide }), 936 + r, sh.g); d.geometry.translate(0, h / 2, 0); d.position.set(z * tan(yw), y + .015, -z); d.rotation.y = -yw * D2R * .6;
      const e = new T.Mesh(new T.PlaneGeometry(w * 1.06, h * 1.05), moMat({ color: 0xffd98a, depthWrite: false })); e.position.set(0, h / 2, -.012); e.renderOrder = 935; e.visible = false; d.add(e);
      const el = moMesh(new T.CircleGeometry(w * .46, 28), moMat({ color: l.risk === 3 ? 0xc23a30 : 0x1d2732, opacity: 0, depthWrite: false }), 934, sh.slab); el.rotation.x = -Math.PI / 2; el.scale.y = .5; el.position.set(z * tan(yw), y + .006, -z + .08);
      d.userData = { law: id, e, el, k, yw, y: p + ah / 2, aw, ah, full: full && !tx.cutT }; sh.docs.push(d); sh.all.push(d, el);
    });
    const put1 = m => { sh.g.add(m); sh.all.push(m); return m; };
    pinAt(put1(moPill([{ t: so.name, s: 46, min: 36, it: 1 }, npa(`${t.abbr} · ${n} НПА`, so.risky)], { dot: so.risky ? cssv('--r3') : HU(t.dir), max: 900, pd: 30, pv: 24 })), 0, L.mid + rows * L.sy / 2 + 4.6, false, MD);
    /* соседние темы: ниже и выше. В самых больших темах ещё «Списком» — названия на мелких листах не помещаются */
    const py = L.base(rows - 1) - 5.4, pl = (tx, x, rt, id, go) => { const m = put1(moPill([{ t: tx, s: 35, min: 28, it: 1 }], { max: 440, pd: 24, pv: 20 })); pinAt(m, x, py, rt, MD); if (!rt) { m.userData.x = x + m.userData.w / 2; m.position.x = MD * tan(m.userData.x); } m.userData.id = id; m.userData.go = go; sh.pills.push(m); }, c = !full; 
    if (c) { const m = put1(moPill([{ t: 'Списком', s: 34 }], { max: 300, pd: 24, pv: 20 })); pinAt(m, 0, py, false, MD); m.userData.id = 'all'; m.userData.go = allHere; sh.pills.push(m); }
    if (f > 0) pl('▼ ' + t.subs[f - 1].name, c ? -7 : -.8, true, 'down', () => openFloor(t, f - 1)); if (f < t.subs.length - 1) pl(t.subs[f + 1].name + ' ▲', c ? 7 : .8, false, 'up', () => openFloor(t, f + 1));
    MO.docs = sh.docs;
  }
  function moFree(o) { o.traverse(x => { if (x.geometry) x.geometry.dispose(); (Array.isArray(x.material) ? x.material : [x.material]).forEach(m => { if (m) { if (m.map) m.map.dispose(); m.dispose(); } }); }); if (o.parent) o.parent.remove(o); }
  function killSheet(s) { moFree(s.g); }
  function moDrop() { if (MO) { const m = MO; MO = null; realHide(m.t, false); [m.g, m.root].forEach(moFree); [m.sheet, ...(m.old || [])].forEach(s => s && killSheet(s)); } if (ui.veil) ui.veil.material.opacity = 0; }
  function moClose(now) { if (!MO) return; if (now) moDrop(); else MO.out = 1; }
  function moFrame(dt) {
    if (!MO) { ui.veil.visible = false; return; } const m = MO, ez = (a, b, r) => a + (b - a) * Math.min(1, dt * r), n = m.t.subs.length;
    /* закрывается так же, как открылось: этажи сходятся, город загорается */
    if (m.out) { m.o = Math.max(0, m.o - dt / .6); m.a = m.o > .25 ? m.a : Math.max(0, m.a - dt * 3); if (m.a <= 0) return moDrop(); } else { m.a = Math.min(1, m.a + dt * 1.7); if (m.a > .3) m.o = Math.min(1, m.o + dt / 1.1); }
    const o = soft(m.o), floor = m.f >= 0 && !m.out ? 1 : 0; m.k = clamp(m.k + (floor ? 1 : -1) * dt / .8, 0, 1); const k = soft(m.k), sel = m.lf == null ? n : m.lf, mv = FL && !m.out;
    m.yaw = wrapA(-(m.f >= 0 ? m.op.yaw : m.vp.yaw) - Math.PI / 2 - P.base); ui.veil.visible = true; ui.veil.material.color.set(DARK ? '#0a0e13' : PAL().bg2); ui.veil.material.opacity = m.a * (DARK ? .8 : .78);
    const hov = G.now && G.now.so, hd = G.now && G.now.docm, hp = G.now && G.now.pill;
    for (const q of m.fl) { q.g.position.y = m.gap * q.j * o; const op = q.j > sel || q.roof && sel === q.j ? 1 - k : 1; q.g.visible = op > .01; q.h = ez(q.h, q.so && hov === q.so && m.k < .1 ? 1 : 0, 10); if (q.e) { q.e.visible = q.h > .05; q.e.material.opacity = q.h; } for (const x of q.ms) { x.opacity = op; x.depthWrite = op > .95; if (x.emissive) x.color.setScalar(1 + (DARK ? .4 : .45) * o * m.a);      /* раскрытый дом светлее остальных, как на карте */
      if (x.emissive) x.emissive.setRGB(.1 * q.h, .085 * q.h, .05 * q.h); } }
    /* подписи тем — слева, каждая у своего этажа */
    m.tv = clamp(m.tv + (!m.out && !FL && m.f < 0 && m.k < .3 && m.o > .55 ? dt * 3 : -dt * 5), 0, 1); const show1 = m.tv;
    m.tags.forEach((p, j) => { const q = m.fl[j]; p.visible = show1 > .01; p.material.opacity = show1; pinAt(p, TX - m.op.ang - 1.2, Math.atan((q.mid + m.gap * j * o - m.vp.y) / m.vp.D) / D2R, true, MD); const u = p.userData, b = u.p2; u.hv = ez(u.hv || 0, hov === u.so ? 1 : 0, 10); p.material.opacity = show1 * (1 - u.hv); p.visible = show1 * (1 - u.hv) > .01; b.visible = show1 * u.hv > .01; b.material.opacity = show1 * u.hv; pinAt(b, TX - m.op.ang - 1.2, u.y, true, MD * .998); });
    m.head.visible = show1 > .01; m.head.material.opacity = show1; pinAt(m.head, 3, TOPP + 3.4 + m.head.userData.h / 2, false, MD);
    for (const s of [m.sheet, ...(m.old || [])]) if (s) { s.t += s.out ? -dt * 4 - (s.t > .35 ? 9 : 0) : m.out ? -dt * 6 : m.k > .35 && (!FL || FL.t > FL.dur * .62) ? dt : 0; if (s.out && s.t > .35) s.t = .35; s.t = Math.max(s.out ? -1 : 0, Math.min(s.t, 9)); const e0 = soft(clamp(s.t / .45, 0, 1)); s.g.visible = e0 > .005; s.slab.scale.set(lerp(.45, 1, e0), 1, 1); s.all.forEach(x => { const u = x.userData; if (u.law != null) { const e = s.out ? e0 : soft(clamp((s.t - .12 - u.k * .035) / .4, 0, 1)), hv = hd === x; u.hv = ez(u.hv || 0, hv ? 1 : 0, 10); x.visible = e > .01; x.material.opacity = e; x.scale.setScalar((.6 + .4 * e) * (1 + .1 * u.hv)); u.e.visible = e > .97 && (u.hv > .05 || (law === u.law && cur && cur.s === 'law')); u.e.material.opacity = Math.max(u.hv, law === u.law ? 1 : 0); u.el.material.opacity = e * (LAW[u.law].risk === 3 ? .5 : .3); } else if (Array.isArray(x.material)) x.material.forEach(y => { y.opacity = e0; y.depthWrite = e0 > .95; }); else if (u.w) { x.material.opacity = e0; if (u.go) { u.hv = ez(u.hv || 0, hp === x ? 1 : 0, 10); x.scale.setScalar(MD * (1 + .06 * u.hv)); } } }); }
    if (m.old) m.old = m.old.filter(s => s.t > 0 || (killSheet(s), false));
    ui.lifting = !m.out && (m.a < .9 || m.o < .9 || mv || (floor ? m.k < .98 || m.sheet.t < .5 : m.k > .02)) ? 1 : 0;
  }
  /* куда смотрят. Промах прощаем: за тему считается вся полоса от подписи до стены */
  function moLook() {
    const y = -wrapA(H.yaw - MO.yaw) / D2R, p = H.pitch / D2R, none = { none: 1, wd: MO.vp.D };
    if (MO.f < 0) {
      let b = null; MO.tags.forEach(g => { const u = g.userData, d = Math.abs(p - u.y); if (y > u.x - u.w / 2 - 1 && y < TX + MO.op.ang + 1 && (!b || d < b.d)) b = { d, so: u.so }; }); const step2 = MO.tags.length > 1 ? Math.abs(MO.tags[1].userData.y - MO.tags[0].userData.y) / 2 + .2 : 8;
      if (!b || b.d > Math.max(2, step2)) return none; const so = b.so; return { key: 'f:' + so.id, so, label: '', go: () => openFloor(so.tower, so.j), wd: MO.vp.D };
    }
    const wd = floorPose(MO.t, MO.f).D; none.wd = wd; let b = null; for (const m of MO.sheet.pills) { const u = m.userData; if (Math.abs(y - u.x) < u.w / 2 + .5 && Math.abs(p - u.y) < u.h / 2 + .8) return { key: 'p:' + u.id, pill: m, label: '', go: u.go, wd }; }
    MO.docs.forEach(m => { const u = m.userData, dx = Math.abs(y - u.yw), dy = Math.abs(p - u.y); if (dx < u.aw / 2 + .6 && dy < u.ah / 2 + .6 && (!b || dx + dy < b.s)) b = { s: dx + dy, m, u }; });
    if (!b) return none; const id = b.u.law, l = LAW[id]; return { key: 'l:' + id, law: id, docm: b.m, label: l.t, mute: b.u.full, sub: (l.issues || []).length ? l.issues[0].title : 'Замечаний нет', subc: COL.r[l.risk], go: () => openLaw(id), wd };
  }
  /* день и ночь: город перекрашивается за мягким затемнением, человек остаётся на месте */
  function setDay(day) {
    if (day !== DARK) return note(day ? 'Уже день' : 'Уже ночь'); if (FL || ui.lifting) return;
    fade(() => {
      const inn = MO && !MO.out ? { t: MO.t, f: MO.f } : null; moDrop(); [ui.g, ui.h, ui.w].forEach(g => scn.remove(g)); soften(false);
      setTheme(day ? 'light' : 'dark'); papers.clear(); recolor(); rebuild(); WK.rebuild();
      R = WK.parts(); scn = R.scn; [ui.g, ui.h, ui.w].forEach(g => scn.add(g)); soften(true); if (place) scn.fog.density = fogOf(place); if (inn) moOpen(inn.t, inn.f, true);
      if (cur.s === 'eyes') show(cur, 'same'); note(day ? 'День' : 'Ночь');
    }, 2);
  }

  function setPlace(pl, now) {
    if (samePlace(place, pl)) return; const first = !place, f = pl.k === 'in' ? pl.f : -1; place = pl;
    const same = opened(pl) && MO && MO.t === pl.t && !MO.out;
    if (same && (!FL || FL.slide) && !fadeTo) { moAim(f); const pose = poseOf(pl); if (C.fly && !quick) return slideTo(pl, pose); FL = null; return fade(() => { stand(pose); arrive(place, H.yaw); }, 3.4); }
    if (FL && !FL.slide && FL.pl.t && FL.pl.t === pl.t && opened(FL.pl) && opened(pl)) { if (MO && MO.t === pl.t && !MO.out) moAim(f); FL.pl = pl; FL.then = 1; return; }
    FL = null; ui.lifting = 0; const pose = poseOf(pl), q = quick;
    if (!now && !first && C.fly && !q) { moClose(); return flyTo(pl, pose); }
    const go = () => { if (!(MO && opened(place) && MO.t === place.t)) moDrop(); stand(pose); arrive.now = q; arrive(place, H.yaw); }; if (now) return go();
    fade(go, 3);
  }
  /* соседи: слева и справа от дома — следующий дом района, а на краю — соседний район */
  const byAng = () => DIRS.slice().sort((a, b) => wrapA(a.ang) - wrapA(b.ang));
  function nextDir(d, k) { const a = byAng(), i = a.indexOf(d); return a[(i + k + a.length) % a.length]; }
  function neighbours() {
    if (!place) return []; let a;
    if (place.k === 'dir') { const L = nextDir(place.d, -1), R2 = nextDir(place.d, 1); return [{ side: -1, d: L }, { side: 1, d: R2 }]; }
    if (place.k === 'in') return [place.f > 0 ? { side: -1, f: place.f - 1 } : null, place.f < place.t.subs.length - 1 ? { side: 1, f: place.f + 1 } : null].filter(Boolean);
    if (place.k !== 'house') return [];
    const t = place.t, d = t.dir, u = x => -x.x * d.sa + x.z * d.ca, ts = d.towers.slice().sort((x, y) => u(x) - u(y)), i = ts.indexOf(t);
    a = [i > 0 ? { t: ts[i - 1] } : { d: nextDir(d, -1) }, i < ts.length - 1 ? { t: ts[i + 1] } : { d: nextDir(d, 1) }];
    const y = housePose(t).yaw, rx = x => { const c = x.t || dirMid(x.d); return -(c.x - P.x) * Math.sin(y) + (c.z - P.z) * Math.cos(y); }; if (rx(a[0]) > rx(a[1])) a.reverse(); a[0].side = -1; a[1].side = 1; return a;
  }
  const goNb = n => n.f != null ? openFloor(place.t, n.f) : n.t ? openHouse(n.t) : show({ s: 'dir', d: n.d });
  function sideGo(k) { const a = neighbours(); if (!a.length) { const t = G.now && G.now.t; return t ? openHouse(t) : show({ s: 'dir', d: DIRS[0] }); } goNb(a.find(x => x.side === k) || a[0]); }
  function sides() {
    ui.side.forEach(kill); ui.side = []; if (!ui.main || ui.modal || FL || ui.lifting || !cur || cur.s !== 'dir') return;
    neighbours().forEach(n => { const nm = n.f != null ? place.t.subs[n.f].name : n.t ? n.t.m.short : n.d.name, go = () => goNb(n), zs = (z => { while (z > 28 && (meas.font = font(z, 600), nm.split(/\s+/).some(x => meas.measureText(x).width > 310 - PAD * 2))) z--; return z; })(35), p = panel({ w: 310, pad: 16, order: 1009, b: [{ k: 'line', t: nm, s: zs, w: 600, max: 3 }, { k: 'line', t: n.f != null ? (n.side < 0 ? '▼ ниже' : 'выше ▲') : n.side < 0 ? (n.t ? '‹ дом' : '‹ район') : (n.t ? 'дом ›' : 'район ›'), s: 35, c: COL.sub }] }, ui.main.yaw - n.side * 25.5 * D2R, -13 * D2R, ui.main.d); p.pitch = Math.atan(Math.tan(-18.5 * D2R) + p.h / 2 / p.d); put(p);
      p.off = -n.side * 25.5 * D2R; p.hits = [{ x: 0, y: 0, w: p.L.W, h: p.L.H, b: { id: n.side < 0 ? 'left' : 'right', t: nm, go, tip: n.f != null ? 'Соседняя подсфера' : n.t ? 'Перелететь к этому дому' : 'Перелететь в этот район' } }]; ui.side.push(p); });
  }

  /* ═══ экраны ═══ */
  let hist = [], cur = null, list = null, law = null, fltDir = null;
  const cut = (t, n) => { const w = String(t).replace(/[«»"]/g, '').split(/\s+/); return w.slice(0, n).join(' ').replace(/[,;(\-–]+$/, '').replace(/\s+(и|в|на|о|об|с|по|от|для|или|за|к|из)$/i, ''); };
  function show(s, how) {
    /* «Назад» — всегда на ступень выше: закон → тема → дом → район → город. Соседний дом или этаж путь не удлиняет */
    if (how !== 'back' && how !== 'same' && cur) {
      const lv = x => ({ dir: 1, house: 2, in: 3, law: 4, more: 5 })[x.s] || 0, k = lv(s), top = () => hist[hist.length - 1];
      if (k && k < 4) {
        while (hist.length && lv(top()) >= k) hist.pop(); if (!lv(cur) || lv(cur) < k) hist.push(cur);
        if (k === 3) { if (lv(top() || cur) === 2 && top()) top().t === s.t || (hist[hist.length - 1] = { s: 'house', t: s.t }); else hist.push({ s: 'house', t: s.t }); }
        if (k === 2 && top() && lv(top()) === 1 && top().d !== s.t.dir) hist[hist.length - 1] = { s: 'dir', d: s.t.dir };
      } else hist.push(cur);
      if (hist.length > 24) hist.shift();
    }
    cur = s; const v = SCREENS[s.s](s) || {};
    const pl = s.s === 'city' || v.city ? { k: 'city' } : v.dir ? { k: 'dir', d: v.dir } : v.hall ? { k: 'in', t: v.hall, f: v.f } : s.s === 'law' || s.s === 'more' ? { k: 'in', t: v.place, f: LAW[s.id]._sub.j } : v.place ? (s.s === 'guide' ? { k: 'house', t: v.place, plain: 1 } : s.s !== 'house' && place && place.t === v.place && opened(place) ? null : { k: 'house', t: v.place }) : null;
    stopTell(); if (pl) setPlace(pl, pl.k === 'city' && !place);
    if (ui.main) { ui.main.dead = true; ui.dying.push(ui.main); ui.main = null; } ui.side.forEach(p => { p.dead = true; ui.dying.push(p); }); ui.side = [];
    ui.modal = false;
    if (v.b) {
      const hy = H.q ? H.yaw : 0, y = how === 'same' && ui.yaw != null ? ui.yaw : v.low && MO && !MO.out && opened(place) && MO.t === place.t && Math.abs(wrapA(hy - MO.yaw)) < 34 * D2R ? MO.yaw : hy; ui.yaw = y; ui.modal = !v.low;
      ui.main = panel(v.low && s.s !== 'guide' ? { b: v.b, w: 680, pad: 20 } : { b: v.b }, y, (v.low ? -15.5 : 4) * D2R, NEARD[C.near]);
      if (v.low && s.s !== 'guide') { ui.main.d *= 1.1; put(ui.main); }            /* плашка района и дома — вспомогательная, поэтому меньше карточек */
      if (how === 'same') ui.main.a = .6;
      /* очень высокую карточку отодвигаем, чтобы не задирать голову: вся она помещается в 46° */
      const far = ui.main.h / 2 / Math.tan(23 * D2R); if (far > ui.main.d) { ui.main.d = far; put(ui.main); }
      /* низкую плашку ставим по нижнему краю, чтобы она не заслоняла окна */
      if (v.low) { ui.main.pitch = Math.atan(Math.tan(-18.5 * D2R) + ui.main.h / 2 / ui.main.d); put(ui.main); }
    }
    if (ui.main) ui.main.low = !!v.low;
    caption(FL && FL.slide ? '' : FL ? (FL.pl.t ? FL.pl.t.m.short : FL.pl.d ? FL.pl.d.name : 'Главная') : v.cap || '', FL ? FL.dur : v.cap ? 6 : 0); sides();
    if (how !== 'same') { G.calm = 2.5; G.off = null; G.offT = 0; }
    drawMenu(); G.cool = how === 'same' ? .55 : 1; G.from = H.dir ? H.dir.clone() : null; G.key = null; G.hold = 0;
    /* при переходе — одна короткая фраза; законы, списки и кнопки молчат */
    V.hello = greet(s, how); if (V.st === 'sleep' && V.want) { V.quiet = 0; vset('wait'); again(300); }      /* любой переход будит микрофон */
    if (s.s === 'guide') V.wantTell = 1;
  }
  function back() {
    if (!hist.length) { if (cur.s === 'city') return note('Вы на главной'); return show({ s: 'city' }, 'back'); }
    show(hist.pop(), 'back');
  }
  function home() { hist = []; cur = null; list = null; show({ s: 'city' }); hist = []; }
  const B = (id, t, go, o) => ({ id, t, go, ...(o || {}) });
  const bk = o => B('back', 'Назад', back, o);

  const FLT = {
    bad: { n: 'Проблемные законы', f: l => l.risk >= 2 }, '3': { n: 'К проверке', f: l => l.risk === 3 }, '2': { n: 'С замечаниями', f: l => l.risk === 2 },
    overlap: { n: 'Коллизии норм', f: l => (l.issues || []).some(i => i.kind === 'overlap') }, dup: { n: 'Дубли и похожие', f: l => (l.issues || []).some(i => i.kind === 'dup' || i.kind === 'template') },
    old: { n: 'Заменены или утратили силу', f: l => (l.issues || []).some(i => /replaced|repealed/.test(i.kind)) || l.st === 'repealed' }, '0': { n: 'Без проблем', f: l => l.risk < 2 }, all: { n: 'Все законы', f: () => true },
    once: { n: 'Разовые, уже сработали', f: l => (l.issues || []).some(i => i.kind === 'onetime') }, doubt: { n: 'Статус под вопросом', f: l => (l.issues || []).some(i => i.kind === 'probable') },
  };
  const inDir = (l, d) => !d || (l._sub && l._sub.tower.dir.id === d);
  function filterList(f, m, d, q) {
    const i = { act: 'filter', f, m, d: d || (m || q ? null : fltDir), q }; let r = pick3(i); V.q = i;
    if (!r.ids.length && f === '3') { i.f = f = 'bad'; r = pick3(i); }
    const t = (FLT[f] || FLT.all).n + (r.where ? ' · ' + r.where : '');
    if (!r.ids.length) { const all = q ? pick3({ ...i, f: 'all' }) : null; if (all && all.ids.length) { openList(all.ids, `По теме ${all.where} таких нет`, false); list.note = 'Показываю все'; return show(cur, 'same'); } return note(`${t}: ничего нет`); }
    openList(r.ids, t, f !== 'all');
  }
  function openList(ids, title, pre) { list = { ids, title, pre, i: -1 }; show({ s: 'list', l: list, p: 0 }); }
  /* ═══ смысл: что это, почему и что с этим делать ═══ */
  const PLAIN = {
    replaced: 'Вместо него уже действует другой закон. Старый остался в перечне, и его могут применить по ошибке.',
    repealed: 'Закон больше не действует, но остался в перечне. Его могут применить по ошибке.',
    dup: 'Закон записан в перечне дважды. Одна запись лишняя.',
    onetime: 'Закон принят на один случай или на срок и уже сработал. Среди действующих он лишний.',
    probable: 'Неясно, действует ли закон. Нужно сверить в «Әділет».',
    overlap: 'Есть другой закон о том же самом. Они могут отвечать по-разному, и непонятно, какой применять.',
    template: 'Есть почти такой же закон. Их можно объединить в один.',
    replace: 'Сам закон новый. Но рядом в перечне остался старый, который он заменил.',
    related: 'Есть закон на близкую тему. Это не ошибка, но читать их лучше вместе.',
  };
  const WHYN = { old: 'заменены или утратили силу', dup: 'похожи на другие или записаны дважды', overlap: 'пересекаются с другими', once: 'разовые, уже сработали', doubt: 'неясно, действуют ли' };
  const GL = {
    city: ['Зачем этот город', 'Это 348 законов Казахстана. Дом — ведомство, окно — закон. Красные окна сразу показывают, где законы устарели или повторяются.'],
    red: ['Красное окно', 'Закон заменён, утратил силу, записан дважды или его срок вышел. Его пора проверить.', 'Показать такие', () => filterList('3')],
    orange: ['Жёлтое окно', 'К закону есть замечание: он похож на другой, пересекается с ним или неясно, действует ли.', 'Показать такие', () => filterList('2')],
    white: ['Обычное окно', 'По названию замечаний нет. Сам текст закона ещё не проверялся.', 'Показать такие', () => filterList('0')],
    window: ['Окно — это закон', 'Красное — пора проверить. Жёлтое — есть замечание. Светлое — замечаний нет. Посмотрите на окно, и закон откроется.'],
    pre: ['Почему «предварительно»', 'Выводы сделал ИИ по названиям законов, без текста. Точный статус нужно сверить в «Әділет».'],
    source: ['Откуда данные', '348 названий из открытого перечня «Әділет». Связи и замечания нашёл ИИ, их нужно проверять.'],
    coll: ['Что такое коллизия', PLAIN.overlap, 'Показать коллизии', () => filterList('overlap')],
    dup: ['Что такое дубль', 'Закон записан дважды или почти повторяет другой. Такие можно объединить.', 'Показать дубли', () => filterList('dup')],
    replaced: ['Заменён новым актом', PLAIN.replaced, 'Показать такие', () => filterList('old')],
    repealed: ['Утратил силу', PLAIN.repealed, 'Показать такие', () => filterList('old')],
    related: ['Смежный закон', PLAIN.related], onetime: ['Разовый закон', PLAIN.onetime, 'Показать такие', () => filterList('once')],
    probable: ['Статус под вопросом', PLAIN.probable, 'Показать такие', () => filterList('doubt')],
    out: ['Вне министерств', 'Президент, Парламент, суды, прокуратура, КНБ, Нацбанк. Они не министерства, поэтому собраны в отдельный дом.', 'Открыть дом', () => openHouse(TMAP.GOS)],
    number: ['Цифра над домом', 'Красная — сколько законов пора проверить. Жёлтая — сколько с замечаниями. Галочка — замечаний нет.'],
    ring: ['Кружок', 'Пока вы держите взгляд, кружок заполняется. Заполнился — открылось. Отвели взгляд — отменилось.'],
    height: ['Высота дома', 'Чем больше законов у ведомства, тем выше дом.', 'Самые большие', () => run({ act: 'rank', obj: 'min', by: 'n', ord: 'max' })],
    floor: ['Этажи', 'Каждый этаж — подсфера ведомства. Например, у МВД свои этажи у полиции и у миграции. Посмотрите на этаж, и его законы встанут листами.'],
    road: ['Цветные дороги', 'Дорога — это сфера: экономика, социальная сфера, инфраструктура, безопасность, государство и право.'],
    house: ['Дом — это ведомство', 'Чем выше дом, тем больше у ведомства законов. Посмотрите на дом, и он откроется.'],
    dir: ['Район — это сфера', 'Город разделён на пять сфер. В каждом районе стоят дома ведомств этой сферы.'],
  };
  const lawsOf = t => t.subs.flatMap(x => x.laws), num = (ids, f) => ids.filter(id => FLT[f].f(LAW[id])).length;
  const bar3 = (ids, sm) => { const a = num(ids, '3'), b = num(ids, '2'); return { k: 'bar', v: [a, b, ids.length - a - b], sm }; };
  const say3 = ids => { const a = num(ids, '3'), b = num(ids, '2'); return a ? `К проверке ${a}` : b ? `С замечаниями ${b}` : `Без проблем ${ids.length}`; };
  const card = a => show({ s: 'ans', a });
  const ALLIDS = () => LAW.filter(l => l._sub).map(l => l.id);

  function rank(i) {
    V.q = i; const max = i.ord !== 'min', f = i.f, B1 = (x) => ({ r3: num(x.ids, '3'), r2: num(x.ids, '2'), n: x.ids.length });
    if (i.obj === 'law') {
      const sc = id => LAW[id].risk * 10 + (LAW[id].issues || []).length, ids = ALLIDS().filter(id => (!i.m || LAW[id].m === i.m) && (!i.d || LAW[id]._sub.tower.dir.id === i.d)).filter(id => max ? LAW[id].risk >= 2 : LAW[id].risk < 2).sort((a, b) => max ? sc(b) - sc(a) : a - b);
      const w = i.m ? MIN[i.m].short : i.d ? DIRS.find(d => d.id === i.d).name : '';
      if (!ids.length) return note((w ? w + ': ' : '') + (max ? 'замечаний нет' : 'законов без проблем нет')); return openList(ids, (max ? 'Самые проблемные законы' : 'Законы без проблем') + (w ? ' · ' + w : ''), true);
    }
    let a = (i.obj === 'dir' ? DIRS.map(d => ({ nm: d.name, ids: d.towers.flatMap(lawsOf), go: () => show({ s: 'dir', d }) })) : TOWERS.filter(t => !i.d || t.dir.id === i.d).map(t => ({ nm: t.m.short, ids: lawsOf(t), go: () => openHouse(t) }))).map(x => ({ ...x, ...B1(x), fv: f ? num(x.ids, f) : 0 }));
    const val = x => i.by === 'n' ? [x.n_] : i.by === 'f' ? [x.fv] : i.by === 'share' ? [x.r3 / x.ids.length, x.r3] : [x.r3, x.r2]; a.forEach(x => { x.n_ = x.ids.length; });
    a.sort((x, y) => { const p = val(x), q = val(y); for (let k = 0; k < p.length; k++) if (p[k] !== q[k]) return (q[k] - p[k]) * (max ? 1 : -1); return y.n_ - x.n_; });
    const clean = a.filter(x => !x.r3 && !x.r2).length, pct = x => Math.round(x.r3 / x.ids.length * 100);
    const vt = x => i.by === 'n' ? zak(x.n_) : i.by === 'f' ? `${x.fv} из ${x.n_}` : i.by === 'share' ? pct(x) + '%' : x.r3 ? `${x.r3} из ${x.n_}` : x.r2 ? `замечаний ${x.r2}` : 'замечаний нет';
    const T1 = i.by === 'n' ? (max ? 'Больше всего законов' : 'Меньше всего законов') : i.by === 'f' ? (max ? 'Больше всего: ' : 'Меньше всего: ') + FLT[f].n.toLowerCase() : i.by === 'share' ? (max ? 'Самая большая доля проблем' : 'Самая малая доля проблем') : max ? 'Больше всего проблем' : 'Меньше всего проблем';
    const ln = i.by === 'bad' ? (max ? 'Сколько законов пора проверить' : clean > 1 ? `Без замечаний: ${clean}` : 'Сколько законов пора проверить') : i.by === 'share' ? 'Какую часть законов пора проверить' : null;
    card({ title: T1, lines: ln ? [ln] : [], rows: a.slice(0, 4).map(x => ({ t: `${x.nm} · ${vt(x)}`, r: i.by === 'n' ? null : x.r3 ? 3 : x.r2 ? 2 : 0, go: x.go })), btns: [B('inv', 'Наоборот', () => rank({ ...i, ord: max ? 'min' : 'max' }), { tip: 'Показать другой конец списка' })], say: `${T1}: ${a[0].nm}, ${vt(a[0])}` });
    if (max && i.by === 'bad' && i.obj !== 'dir') V.top = TOWERS.find(t => t.m.short === a[0].nm);
  }
  function countQ(i) {
    V.q = i; if (i.obj === 'min') return card({ title: `${TOWERS.length} ${plural(TOWERS.length, 'дом', 'дома', 'домов')}`, lines: ['21 министерство и один дом для Президента, Парламента, судов и других органов.'], btns: [B('mins', 'Показать', () => show({ s: 'mins', p: 0 }))], say: `${TOWERS.length} ${plural(TOWERS.length, 'дом', 'дома', 'домов')}. 21 министерство и один дом для Президента, Парламента, судов и других органов` });
    if (i.obj === 'dir') return card({ title: `${DIRS.length} сфер`, lines: [DIRS.map(d => d.name).join(', ') + '.'], say: `${DIRS.length} сфер` });
    const r = pick3(i), w = r.where; card({ title: zak(r.ids.length), lines: [FLT[i.f].n + (w ? ' · ' + w : '')], bar: i.f === 'all' && r.ids.length ? bar3(r.ids) : null, btns: r.ids.length ? [B('go', 'Показать', () => filterList(i.f, i.m, i.d, i.q), { pri: 1 })] : [], say: `${zak(r.ids.length)}. ${FLT[i.f].n}${w ? ', ' + w : ''}` });
  }
  /* законы по состоянию, ведомству, сфере и теме — в любом сочетании */
  function pick3(i) {
    const F = FLT[i.f] || FLT.all; let ids = ALLIDS().filter(id => F.f(LAW[id]) && (!i.m || LAW[id].m === i.m) && (!i.d || LAW[id]._sub.tower.dir.id === i.d)), w = [];
    if (i.q) { const s = VRVoice.search(LAW, i.q).map(x => x.id); ids = s.filter(id => ids.includes(id)); w.push('«' + cut(i.q, 4) + '»'); }
    else if (i.f === 'bad' || i.f === '3') ids.sort((a, b) => LAW[b].risk - LAW[a].risk || a - b);
    if (i.m) w.push(MIN[i.m].short); if (i.d) w.push(DIRS.find(d => d.id === i.d).name); return { ids, where: w.join(' · ') };
  }
  function compare(ids) {
    const ts = ids.map(k => TMAP[k]).filter(Boolean); if (ts.length < 2) return note('Назовите два ведомства: «сравни Минюст и МВД»');
    const r = ts.map(t => ({ t, ids: lawsOf(t), a: t.risky, b: t.warn })).sort((x, y) => y.a - x.a || y.b - x.b), eq = r[0].a === r[1].a && r[0].b === r[1].b, T1 = eq ? 'Проблем поровну' : `Проблем больше: ${r[0].t.m.short}`;
    card({ title: T1, blocks: r.flatMap(x => [{ k: 'line', t: `${x.t.m.short} · ${zak(x.ids.length)}`, w: 600, max: 1 }, bar3(x.ids), { k: 'gap', h: 14 }]), btns: r.slice(0, 2).map((x, k) => B('c' + k, x.t.abbr, () => openHouse(x.t))), say: T1 });
  }
  function reasons(ids) { return ['old', 'dup', 'overlap', 'once', 'doubt'].map(f => ({ f, n: num(ids, f) })).filter(x => x.n).sort((a, b) => b.n - a.n); }
  function topSucc(ids) { const c = {}; ids.forEach(id => { const s = LAW[id].succ; if (s) c[s] = (c[s] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0] || null; }
  function minWhy(mk) {
    const t = TMAP[mk] || V.top || TOWERS.slice().sort((a, b) => b.risky - a.risky)[0], ids = lawsOf(t), rs = reasons(ids), sc = topSucc(ids);
    if (!rs.length) return card({ place: t, kick: t.m.short, title: 'Здесь порядок', lines: ['Замечаний по названиям законов нет.'], say: 'Здесь порядок. Замечаний по названиям законов нет' });
    const ln = `Главная причина: ${WHYN[rs[0].f]} — ${rs[0].n} из ${ids.length}.`;
    card({ place: t, kick: t.m.short, title: 'Откуда здесь проблемы', lines: [ln, sc && sc[1] > 2 ? `«${sc[0]}» один заменил сразу ${sc[1]}.` : null], rows: rs.slice(0, 3).map(x => ({ t: `${FLT[x.f].n} · ${x.n}`, one: 1, go: () => filterList(x.f, t.mk) })), say: ln.replace(/ —/, ',') });
  }
  function first(m) {
    const ids = m ? lawsOf(TMAP[m]) : ALLIDS(), A = [['old', 'Убрать заменённые'], ['dup', 'Объединить похожие'], ['once', 'Убрать разовые'], ['overlap', 'Развести коллизии'], ['doubt', 'Уточнить статус']].map(([f, t]) => ({ f, t, n: num(ids, f) })).filter(x => x.n);
    if (!A.length) return note('Здесь исправлять нечего: замечаний нет'); A.sort((a, b) => (b.f === 'old') - (a.f === 'old') || b.n - a.n);
    card({ kick: m ? MIN[m].short : 'Что делать с проблемами', title: 'С чего начать', lines: ['Сначала самое простое и массовое. Выберите шаг:'], rows: A.slice(0, 4).map(x => ({ t: `${x.t} · ${x.n}`, one: 1, go: () => filterList(x.f, m) })), say: `С чего начать. ${A[0].t}, ${A[0].n}` });
  }
  function summary() {
    const ids = ALLIDS(), top = TOWERS.slice().sort((a, b) => b.risky - a.risky)[0], clean = TOWERS.filter(t => !t.risky && !t.warn).length;
    card({ title: 'Общая картина', blocks: [{ k: 'line', t: zak(ids.length) + ', ' + TOWERS.length + ' дома', w: 600 }, { k: 'gap', h: 6 }, bar3(ids), { k: 'gap', h: 14 }, { k: 'line', t: `Больше всего проблем: ${top.m.short}, ${top.risky} из ${top.n}.`, max: 2 }, { k: 'line', t: `Замечаний нет совсем у ${clean} ведомств.`, max: 2 }], btns: [B('bad', 'Где проблемы', () => rank({ act: 'rank', obj: 'min', by: 'bad', ord: 'max' }))], say: `Общая картина. ${zak(ids.length)}. К проверке ${num(ids, '3')}. Больше всего проблем: ${top.m.short}` });
  }
  function gloss(k) { const g = GL[k] || GL.city; card({ kick: 'Что это значит', title: g[0], lines: [g[1]], big: 1, btns: g[2] ? [B('go', g[2], g[3])] : [], say: g[0] + '. ' + g[1].split(/(?<=\.)\s/).slice(0, 2).join(' ') }); }
  const dirCount = d => `${d.towers.length} ${plural(d.towers.length, 'ведомство', 'ведомства', 'ведомств')}, ${zak(d.n)}`;
  const IDEAS = [['Где больше всего проблем?', 'Где порядок?', 'У кого больше всего законов?', 'Какая общая картина?', 'Найди коллизии'], ['Что значит красное окно?', 'Почему «предварительно»?', 'Самая проблемная сфера', 'Сравни Минфин и Минюст', 'Найди про пенсии']];
  /* экскурсия: шесть остановок, на каждой — одна мысль */
  function guideStep(n) {
    const ids = ALLIDS(), top = TOWERS.slice().sort((a, b) => b.risky - a.risky)[0], tl = lawsOf(top), sc = topSucc(tl), ok = TOWERS.filter(t => !t.risky && !t.warn).sort((a, b) => b.n - a.n)[0], ex = sc && tl.find(id => LAW[id].succ === sc[0] && LAW[id].t.length < 70), ov = num(ids, 'overlap');
    return [
      { p: null, t: 'Весь город', l: `Здесь ${zak(ids.length)}. Дом — ведомство, окно — закон. Пора проверить ${num(ids, '3')}.` },
      { p: top, t: 'Самый проблемный дом', l: `${top.m.short}: пора проверить ${top.risky} из ${top.n}. Красных окон здесь больше всего.` },
      { p: top, t: 'Почему так вышло', l: sc ? `«${sc[0]}» заменил ${sc[1]} законов, а старые остались в перечне.` : 'Законы заменили новыми, а старые остались в перечне.', b: ex != null ? ['Пример', () => openLaw(ex)] : null },
      { p: null, t: 'Чем это плохо', l: `Старый закон могут применить по ошибке. А ещё ${ov} законов пересекаются с другими, и непонятно, какому следовать.`, b: ['Коллизии', () => filterList('overlap')] },
      { p: ok, t: 'А здесь порядок', l: `${ok.m.short}: ${zak(ok.n)}, замечаний нет.` },
      { p: null, t: 'Конец экскурсии', l: 'Это всё главное. Теперь выберите любой дом или район.', end: 1 },
    ][n];
  }
  const PER = 4;

  const SCREENS = {
    city: () => { law = null; list = null; return {}; },
    dir: s => { const d = s.d, ids = d.towers.flatMap(lawsOf); law = null; return { low: true, dir: d, b: [{ k: 'line', t: d.name, s: 41, w: 600, max: 1, fit: 35 }, { k: 'line', t: dirCount(d), s: 35, c: COL.sub, max: 1 }] }; },
    house: s => {
      const t = s.t, all = lawsOf(t), bad = all.filter(id => LAW[id].risk >= 2).sort((a, b) => LAW[b].risk - LAW[a].risk); law = null;
      if (!list || list.t !== t) list = { ids: all, title: t.m.short, i: -1, t };
      return { place: t };
    },
    in: s => { const t = s.t, so = t.subs[s.f]; law = null; list = { ids: so.laws, title: so.name, i: -1, t }; return { hall: t, f: s.f }; },
    ans: s => { const a = s.a; law = a.keep ? law : null; if (a.rows) list = null;
      return { place: a.place, b: [a.kick ? { k: 'kick', t: a.kick } : null, { k: 'title', t: a.title, max: 3, s: 56 }, ...(a.lines || []).filter(Boolean).map(t => ({ k: 'line', t, s: a.big ? 46 : 42, max: 6 })), a.bar || null, ...(a.blocks || []), { k: 'gap', h: 14 }, ...(a.rows || []).map((x, i) => ({ k: 'row', one: 1, id: 'r' + i, t: x.t, r: x.r, go: x.go })), { k: 'btns', l: [...(a.btns || []), bk()] }], say: a.say }; },
    guide: s => { const g = guideStep(s.i), last = s.i === 5; law = null;
      return { low: !!g.p, city: !g.p, place: g.p, b: [{ k: 'kick', t: `Экскурсия · ${s.i + 1} из 6` }, { k: 'title', t: g.t, s: 54, max: 2 }, { k: 'line', t: g.l, s: 44, max: 5 }, { k: 'gap', h: 14 }, { k: 'btns', l: [last ? B('go', 'В город', home, { pri: 1 }) : B('go', 'Дальше', () => show({ s: 'guide', i: s.i + 1 }, 'same'), { pri: 1 }), g.b ? B('ex', g.b[0], g.b[1]) : null, last ? null : B('stop', 'Закончить', home)].filter(Boolean) }], say: `${g.t}. ${g.l}` }; },
    ideas: s => { const p = s.p || 0; return { b: [{ k: 'title', t: 'Что можно спросить', s: 52 }, { k: 'line', t: V.want ? 'Скажите вслух или посмотрите на вопрос.' : 'Посмотрите на вопрос.', s: 40, c: COL.sub }, { k: 'gap', h: 8 }, ...IDEAS[p].map((q, i) => ({ k: 'row', one: 1, id: 'i' + i, t: q, go: () => ask1(q) })), { k: 'btns', l: [B('pn', p ? 'Раньше' : 'Ещё вопросы', () => show({ s: 'ideas', p: 1 - p }, 'same'), { rep: 1 }), bk()] }], say: 'Что можно спросить' }; },
    list: s => {
      const L = s.l, n = L.ids.length, pages = Math.ceil(n / PER), p = s.p = clamp(s.p, 0, pages - 1); list = L; law = null;
      const b = [{ k: 'title', t: L.title, max: 2, s: 52 }, { k: 'line', t: `${zak(n)}${L.pre ? ', предварительно' : ''}${L.part ? ', похожие' : ''}${L.note ? '. ' + L.note : ''}`, c: COL.sub, max: 1, s: 40 }, { k: 'gap', h: 12 }];
      L.ids.slice(p * PER, p * PER + PER).forEach(id => b.push({ k: 'row', id: 'l' + id, t: LAW[id].t, r: LAW[id].risk, go: () => openLaw(id) }));
      b.push({ k: 'btns', l: [pages > 1 ? B('pp', 'Раньше', () => turn(-1), { off: !p, rep: 1 }) : null, pages > 1 ? B('pn', `Ещё  ${p + 1}/${pages}`, () => turn(1), { off: p >= pages - 1, rep: 1 }) : null, bk()].filter(Boolean) });
      return { b, say: s.p ? '' : `${L.title}. ${zak(n)}${L.pre ? ', предварительно' : ''}${L.part ? ', похожие' : ''}` };
    },
    law: s => {
      const l = LAW[s.id], t = l._sub.tower, is = (l.issues || [])[0], more = (l.issues || []).length - 1; law = s.id;
      const bad = l.risk >= 2, head = is ? (bad ? 'Проблема · предварительно' : 'Замечание · предварительно') : 'Предварительно';
      const long = l.t.length > 70, pos = list && list.i >= 0 && list.ids.length > 1 ? `${list.title} · ${list.i + 1} из ${list.ids.length}` : 'Закон';
      return { place: t, b: [{ k: 'kick', t: pos, max: 1 }, { k: 'title', t: l.t, max: long ? 3 : 4, s: long ? 46 : 56 }, { k: 'gap', h: 4 }, { k: 'kv', n: 'Ведомство', t: long ? t.m.short : t.m.name, max: 2 }, { k: 'kv', n: 'Сфера', t: long ? t.dir.name : t.dir.name + ' · ' + l._sub.name, max: 2 }, { k: 'gap', h: 10 },
        { k: 'prob', h: head, t: is ? is.title + (more > 0 ? ` и ещё ${more}` : '') : 'Замечаний нет', s: is ? PLAIN[is.kind] || is.text : 'По названию закон ни с чем не пересекается. Текст ещё не проверяли.', c: COL.r[l.risk], max: 3 }, { k: 'gap', h: 16 },
        { k: 'btns', s: 40, l: [tb({ fr: 1.15 }), B('more', 'Подробнее', () => show({ s: 'more', id: s.id, p: 0 }), { fr: 1.15 }), B('next', 'Следующий', () => step(1), { rep: 1, fr: 1.15 }), bk({ fr: .85 })] },
        ],
        say: `${cut(l.t, 9)}. ${is ? is.title + (bad ? '. Проблема, предварительно' : '. Замечание, предварительно') : 'Замечаний нет. Предварительно'}` };
    },
    more: s => {
      const l = LAW[s.id], t = l._sub.tower; law = s.id;
      const parts = []; (l.issues || []).forEach(i => parts.push({ k: 'why', h: i.title + ' · предварительно', a: PLAIN[i.kind] || '', t: i.text, o: i.other != null && LAW[i.other] && LAW[i.other]._sub ? i.other : null })); if (s.fix) (l.fixes || []).forEach(f => parts.push({ k: 'fix', h: 'Что предлагается', t: f.prop })); parts.push({ k: 'name', h: 'Полное название', t: l.t });
      if (s.at) { s.p = Math.max(0, parts.findIndex(x => x.k === s.at)); s.at = null; }
      const p = s.p = clamp(s.p, 0, parts.length - 1), x = parts[p];
      return { place: t, b: [{ k: 'kick', t: cut(l.t, 8), max: 1 }, { k: 'title', t: x.h, max: 2, s: 50 }, x.a ? { k: 'line', t: x.a, s: 44, max: 4 } : null, x.a ? { k: 'gap', h: 10 } : null, { k: 'line', t: x.t, s: x.t.length > 260 || x.a ? 40 : 44, c: x.a ? COL.sub : COL.tx, max: x.a ? 6 : 11 }, { k: 'gap', h: 16 },
        { k: 'btns', l: [B('pn', p < parts.length - 1 ? `Дальше  ${p + 1}/${parts.length}` : 'Сначала', () => show({ s: 'more', id: s.id, fix: s.fix, p: p < parts.length - 1 ? p + 1 : 0 }, 'same'), { rep: 1, off: parts.length < 2 }), x.o != null ? B('oth', 'Тот закон', () => { list = { ids: [s.id, x.o], title: 'Связанные законы', i: 1 }; show({ s: 'law', id: x.o }); }, { tip: 'Открыть связанный закон' }) : null, bk()].filter(Boolean) }],
        say: x.k === 'why' && x.a ? x.a : x.h.replace(' · ', ', '), read: x.t };
    },
    search: () => ({ b: [{ k: 'title', t: 'Поиск' }, { k: 'line', t: INTRO.search, max: 2 }, { k: 'gap', h: 14 },
      ...[['Пенсии', 'Пособия'], ['Жильё', 'Здоровье'], ['Дети', 'Бизнес'], ['Транспорт', 'Страхование']].map(r => ({ k: 'btns', l: r.map(x => B('q' + x, x, () => find(x))) })),
      { k: 'btns', l: [B('mins', 'Министерства', () => show({ s: 'mins', p: 0 }), { fr: 1.4 }), bk()] }], say: V.want ? 'Поиск. Скажите: найди про пенсии' : 'Поиск. Выберите тему взглядом' }),
    mins: s => {
      const ts = (s.d ? s.d.towers : TOWERS).slice().sort((a, b) => b.n - a.n), per = 5, pages = Math.ceil(ts.length / per), p = s.p = clamp(s.p, 0, pages - 1);
      return { b: [{ k: 'title', t: s.d ? s.d.name : 'Министерства', max: 2, s: 52 }, ...(s.d ? [{ k: 'line', t: zak(s.d.n), c: COL.sub, s: 40 }] : []), { k: 'gap', h: 10 }, ...ts.slice(p * per, p * per + per).map(t => ({ k: 'row', one: 1, id: 't' + t.mk, t: t.m.short + ' · ' + t.n, r: t.risky ? 3 : t.warn ? 2 : 0, go: () => openHouse(t) })),
        { k: 'btns', l: [pages > 1 ? B('pp', 'Раньше', () => turn(-1), { off: !p, rep: 1 }) : null, pages > 1 ? B('pn', `Ещё  ${p + 1}/${pages}`, () => turn(1), { off: p >= pages - 1, rep: 1 }) : null, bk()].filter(Boolean) }], say: p ? '' : s.d ? `${s.d.name}. ${zak(s.d.n)}` : 'Министерства' };
    },
    filters: () => {
      const n = k => LAW.filter(l => l._sub && FLT[k].f(l) && inDir(l, fltDir)).length, F = k => B('f' + k, `${FLT[k].n} · ${n(k)}`, () => filterList(k), { off: !n(k), tip: { 3: 'Заменены, утратили силу или записаны дважды', 2: 'Похожи на другие или статус неясен', overlap: 'Два закона об одном и том же', dup: 'Почти одинаковые законы', 0: 'По названию всё в порядке' }[k] });
      const D = d => B('d' + d.id, d.name, () => { fltDir = fltDir === d.id ? null : d.id; show(cur, 'same'); }, { on: fltDir === d.id, two: 1, rep: 1 });
      return { b: [{ k: 'title', t: 'Фильтры', s: 50 }, { k: 'line', t: INTRO.filters, s: 38, c: COL.sub }, { k: 'gap', h: 4 }, { k: 'btns', s: 36, h: 94, l: DIRS.slice(0, 3).map(D) }, { k: 'btns', s: 36, h: 94, l: DIRS.slice(3).map(D) }, { k: 'line', t: 'Теперь состояние', s: 38, c: COL.sub }, { k: 'gap', h: 4 },
        { k: 'btns', s: 38, h: 92, l: [F('3'), F('2')] }, { k: 'btns', s: 38, h: 92, l: [F('overlap'), F('dup')] }, { k: 'btns', s: 38, h: 92, l: [F('0'), B('bytheme', 'По подсфере', () => show({ s: 'mins', p: 0 }), { tip: 'Выбрать ведомство, потом его подсферу' }), bk()] }], say: 'Какие законы показать' };
    },
    eyes: () => {
      const ET = { Картинки: 'Сводит две картинки в одну, если двоится', Объём: 'Насколько город кажется объёмным', Карточки: 'Ближе — крупнее текст, дальше — спокойнее глазам', Взгляд: 'Сколько держать взгляд, чтобы открылось' };
      const S = (n, v, dec, inc, a, b) => ({ k: 'set', n, v, dec: B('-' + n, '−', () => { dec(); tune(); }, { off: a, rep: 1, tip: ET[n] }), inc: B('+' + n, '+', () => { inc(); tune(); }, { off: b, rep: 1, tip: ET[n] }) });
      return { b: [{ k: 'title', t: 'Глаза' }, { k: 'line', t: INTRO.eyes, s: 40, c: COL.sub, max: 2 }, { k: 'gap', h: 14 },
        S('Картинки', C.gap ? (C.gap > 0 ? 'врозь ' : 'вместе ') + Math.abs(C.gap) : 'обычно', () => { C.gap = Math.max(-10, C.gap - 2); }, () => { C.gap = Math.min(10, C.gap + 2); }, C.gap <= -10, C.gap >= 10),
        S('Объём', DEPTHN[C.depth], () => { C.depth--; }, () => { C.depth++; }, C.depth <= 0, C.depth >= 2),
        S('Карточки', NEARN[C.near], () => { C.near--; }, () => { C.near++; }, C.near <= 0, C.near >= 2),
        S('Взгляд', String(C.dwell).replace('.', ',') + ' с', () => { C.dwell = DWELLS[DWELLS.indexOf(C.dwell) - 1]; }, () => { C.dwell = DWELLS[DWELLS.indexOf(C.dwell) + 1]; }, C.dwell <= 2, C.dwell >= 3.5),
        { k: 'gap', h: 6 }, { k: 'btns', l: [B('lens', C.lens ? 'Линзы: да' : 'Линзы: нет', () => { C.lens = !C.lens; tune(); }, { rep: 1 }), B('fly', C.fly ? 'Полёт: да' : 'Полёт: нет', () => { C.fly = !C.fly; tune(); }, { rep: 1, tip: 'Плавно перелетать или сразу оказаться на месте' })] }, { k: 'btns', l: [B('day', DARK ? 'Сделать день' : 'Сделать ночь', () => setDay(DARK), { rep: 1, tip: 'Светлый или тёмный город' }), B('def', 'Сбросить', () => { ['depth', 'gap', 'near', 'dwell', 'lens', 'fly'].forEach(k => { C[k] = DEF[k]; }); tune(); }, { rep: 1 }), bk()] }],
        say: 'Глаза. Если двоится, меняйте картинки' };
    },
    help: () => ({ b: [{ k: 'title', t: 'Помощь' }, { k: 'line', t: INTRO.help, s: 40, c: COL.sub, max: 2 }, { k: 'gap', h: 6 }, { k: 'line', t: 'Голосом назовите дом или тему. Скажите «расскажи», и я расскажу.', s: 40, max: 2 }, { k: 'gap', h: 14 },
      { k: 'btns', l: [B('tour', 'Обучение', () => show({ s: 'tour', i: 0 })), B('guide', 'Экскурсия', () => show({ s: 'guide', i: 0 }), { tip: 'Шесть остановок с рассказом' })] }, { k: 'btns', l: [B('eyes', 'Глаза и свет', () => show({ s: 'eyes' }), { tip: 'Если двоится или мелко. Там же день и ночь' }), B('cen', 'Выровнять', () => { recenter(); home(); }, { tip: 'Если карточки уехали вбок' })] }, { k: 'btns', l: [B('exit', 'Выйти из очков', exit, { pri: 1, fr: 1.5 }), bk()] }] }),
    menu: () => ({ b: [{ k: 'title', t: 'Меню' }, ...[MENU.slice(0, 2), MENU.slice(2, 4)].map(r => ({ k: 'btns', l: r.map(([t, s]) => B('mm' + s, t, () => menuGo(s))) })), { k: 'btns', l: [B('mmeyes', 'Глаза и свет', () => show({ s: 'eyes' })), bk()] }], say: 'Меню' }),
    tour: s => {
      const v = V.want, S = [
        ['Что это за город', 'Это законы Казахстана. Дом — ведомство, окно — закон.', 'Так сразу видно, где законы устарели, повторяются или спорят друг с другом.'],
        ['Выбирайте взглядом', 'Наведите точку на дом, окно или кнопку и подержите. Внизу заполнится кружок — и откроется.'],
        ['Что значат цвета', 'Красное окно — закон пора проверить. Жёлтое — есть замечание. Светлое — замечаний нет.', 'Цифра над домом — сколько законов пора проверить.'],
        ['Меню и голос', 'Опустите взгляд — там меню. Справа микрофон: ' + (v ? 'он включён, просто говорите.' : 'включите его и говорите.'), 'Например: «покажи Минздрав», «назад», «расскажи». Если двоится: «Помощь», потом «Глаза и свет».']], n = S.length, i = clamp(s.i, 0, n - 1), last = i === n - 1;
      const end = () => { C.taught = C.taught2 = true; save(); home(); };
      return { b: [{ k: 'kick', t: `Шаг ${i + 1} из ${n}` }, { k: 'title', t: S[i][0] }, { k: 'line', t: S[i][1], s: 46, max: 4 }, S[i][2] ? { k: 'gap', h: 8 } : null, S[i][2] ? { k: 'line', t: S[i][2], s: 42, c: COL.sub, max: 3 } : null, { k: 'gap', h: 24 },
        { k: 'btns', l: last ? [B('skip', 'В город', end, { pri: 1 })] : [B('go', 'Дальше', () => show({ s: 'tour', i: i + 1 }, 'same'), { pri: 1, fr: 1.4 }), B('skip', 'Пропустить', end)] }], say: `${S[i][0]}. ${S[i][1]}` };
    },
  };
  function tune() { save(); optics(); show(cur, 'same'); }
  function menuGo(s) { if (s === 'home') home(); else if (cur.s !== s) show({ s }); }
  function openHouse(t) { list = null; show({ s: 'house', t }); }
  function allHere() { if (cur.s !== 'in') return allOf(place.t); const so = place.t.subs[place.f]; openList(so.laws, so.name); list.t = place.t; }
  function allOf(t) { openList(lawsOf(t), t.m.short); list.t = t; }
  function openFloor(t, f) { show({ s: 'in', t, f }); }
  function openLaw(id) {
    const t = LAW[id]._sub.tower; if (!list || !list.ids.includes(id)) list = { ids: t.subs.flatMap(x => x.laws), title: t.m.short, t, i: -1 };
    list.i = list.ids.indexOf(id); show({ s: 'law', id }, cur && (cur.s === 'law' || cur.s === 'more') ? 'back' : '');   /* листание законов не копит «Назад» */
  }
  function turn(d) {
    const per = cur.s === 'mins' ? 5 : PER, n = cur.s === 'mins' ? (cur.d ? cur.d.towers.length : TOWERS.length) : cur.l.ids.length, pages = Math.ceil(n / per);
    if (cur.p + d < 0) return note('Это начало списка'); if (cur.p + d >= pages) return note('Это конец списка'); show({ ...cur, p: cur.p + d }, 'same');
  }
  function step(d, wantLaw) {
    if (cur.s === 'tour') { if (d > 0) { if (cur.i < 3) show({ s: 'tour', i: cur.i + 1 }, 'same'); else press('skip'); } else if (cur.i) show({ s: 'tour', i: cur.i - 1 }, 'same'); return; }
    if (cur.s === 'dir') return sideGo(d); if (cur.s === 'in' && !wantLaw) return run({ act: 'lift', d });
    if (cur.s === 'guide') return d > 0 ? (cur.i < 5 ? show({ s: 'guide', i: cur.i + 1 }, 'same') : home()) : cur.i ? show({ s: 'guide', i: cur.i - 1 }, 'same') : note('Это первая остановка');
    if (cur.s === 'ideas') return press('pn');
    if (cur.s === 'mins') return turn(d);
    if (cur.s === 'list' && !wantLaw) return turn(d);
    if (cur.s === 'more') { if (d > 0 && !wantLaw) return press('pn'); }
    if (!list || !list.ids.length) list = { ids: LAW.filter(l => l._sub).map(l => l.id), title: 'Все законы', i: -1 };
    const i = list.i + d; if (i >= list.ids.length) return note('Это последний закон в списке'); if (i < 0) return note('Это первый закон в списке'); quick = true; openLaw(list.ids[i]); quick = false;
  }
  function find(q) {
    const r = VRVoice.search(LAW, q).filter(x => LAW[x.id]._sub); if (!r.length) return note(`Не нашла: «${cut(q, 5)}»`);
    const ids = r.map(x => x.id), t = `Поиск: ${cut(q, 5)}`;
    if (r.length === 1 && !r[0].part || (r[0].exact && !(r[1] && r[1].exact))) { list = { ids, title: t, i: 0 }; return openLaw(ids[0]); }
    openList(ids, t); if (r[0].part) { list.part = true; show(cur, 'same'); }
  }
  const press = id => { const h = ui.main && ui.main.hits.find(x => x.b.id === id); if (h) { h.b.go(); return true; } return false; };

  /* ═══ взгляд ═══ */
  const G = { key: null, hold: 0, lost: 0, cool: 1, from: null, t: null };
  function rayBox(o, d, t, grow) {                       /* пересечение с корпусом дома; ряд и столбец — по нарисованным окнам */
    const dx = o.x - t.x, dz = o.z - t.z, or = [dx * t.cr + dz * t.sr, -dx * t.sr + dz * t.cr, o.y], dv = [d.x * t.cr + d.z * t.sr, -d.x * t.sr + d.z * t.cr, d.y];
    const g = grow || 0, lo = [-t.w / 2 - g, -t.d / 2 - g, 0], hi = [t.w / 2 + g, t.d / 2 + g, t.h + g]; let a = -1e9, b = 1e9, ax = -1;
    for (let i = 0; i < 3; i++) { if (Math.abs(dv[i]) < 1e-9) { if (or[i] < lo[i] || or[i] > hi[i]) return null; continue; } let p = (lo[i] - or[i]) / dv[i], q = (hi[i] - or[i]) / dv[i]; if (p > q) { const s = p; p = q; q = s; } if (p > a) { a = p; ax = i; } if (q < b) b = q; if (a > b) return null; }
    if (a < 0 || ax < 0) return null;
    const r = { t, d: a, law: -1 }; if (ax === 2) return r;
    const u = or[0] + dv[0] * a, v = or[1] + dv[1] * a, y = or[2] + dv[2] * a, f = ax === 1 ? (v < 0 ? 0 : 2) : (u > 0 ? 1 : 3), fr = f === 0 ? (u + t.w / 2) / t.w : f === 2 ? (t.w / 2 - u) / t.w : f === 1 ? (v + t.d / 2) / t.d : (t.d / 2 - v) / t.d;
    const y0 = Math.min(t.h * .15, 22), c = clamp(Math.floor(fr * t.wcols), 0, t.wcols - 1), i = Math.floor((y - y0) / ((t.h - y0) / t.wrows)); if (i < 0 || i >= t.wrows) return r;
    for (const so of t.subs) if (i >= so.wr0 && i < so.wr0 + so.wrows) { const q = (i - so.wr0) * t.wcols + c; if (q < so.laws.length) { r.law = so.laws[q]; r.cell = winCell(t, i, c, f); } break; }
    return r;
  }
  const subOf = t => ({ sub: `${zak(t.n)} · ${t.risky ? 'к проверке ' + t.risky : t.warn ? 'с замечаниями ' + t.warn : 'замечаний нет'}`, subc: COL.r[t.risky ? 3 : t.warn ? 2 : 0] });
  function hitUI(p) { if (!p || p.dead || ((FL || ui.lifting) && p !== ui.menu)) return null; const q = onPanel(p, H.yaw, H.pitch); if (!q) return null; const L = p.L || { W: p.c.width, H: p.c.height }; if (q.x < -30 || q.y < -30 || q.x > L.W + 30 || q.y > L.H + 30) return null; return { p, hit: p.hits.find(h => { const m = h.b.id === 'back' && p === ui.menu ? 24 : 6; return q.x > h.x - m && q.x < h.x + h.w + m && q.y > h.y - m && q.y < h.y + h.h + Math.min(m, 6); }) || null }; }
  function look() {
    for (const p of [ui.main, ui.menu, ...ui.side]) { const r = hitUI(p); if (r) return r.hit ? { key: 'u:' + r.hit.b.id, b: r.hit.b, go: r.hit.b.go, p, hit: r.hit, d: p.d, rep: r.hit.b.rep } : { none: 1, d: p.d }; }
    if (ui.modal || worldFade > .3 || FL || ui.lifting) return { none: 1, d: ui.main ? ui.main.d : 2.2 };
    const q = tmpQ.setFromAxisAngle(YA, P.base).multiply(H.q).clone(), o = P;
    if (opened(place)) { const m = MO && !MO.out ? moLook() : null; if (!m || !m.none || place.k === 'in') return m || { none: 1, wd: 300 }; }
    const cast = (dx, dy) => { const d = new T.Vector3(dx, dy, -1).normalize().applyQuaternion(q); let b = null; for (const t of TOWERS) { if (opened(place) && t === place.t) continue; const h = rayBox(o, d, t); if (h && (!b || h.d < b.d)) b = h; } return b; };
    let h = cast(0, 0);
    const wide = place && (place.k === 'city' || place.k === 'dir');
    if (!h && wide) for (const [x, y] of [[.03, 0], [-.03, 0], [0, .03], [0, -.03]]) { h = cast(x, y); if (h) break; }   /* издалека дома мелкие — прощаем промах в 1,7° */
    if (wide) {
      if (h) return { key: 'h:' + h.t.mk, t: h.t, label: h.t.m.short, ...subOf(h.t), go: () => openHouse(h.t), wd: h.d };
      const fw = new T.Vector3(0, 0, -1).applyQuaternion(q); for (const s of ui.tags) { if (!s.visible) continue; const v = s.position.clone().sub(tmpV.set(P.x, P.y, P.z)), di = v.length(); v.normalize(); const an = Math.acos(clamp(v.dot(fw), -1, 1)); if (an < 2.6 * D2R) return { key: 'd:' + s.userData.d.id, label: s.userData.d.name, sub: 'Перелететь в этот район', go: () => show({ s: 'dir', d: s.userData.d }), wd: di }; }
      return { none: 1, wd: 900 };
    }
    if (h && h.law >= 0 && h.d < 1200 && !opened(place)) return { key: 'l:' + h.law, law: h.law, cell: h.cell, label: LAW[h.law].t, sub: (LAW[h.law].issues || []).length ? LAW[h.law].issues[0].title : 'Замечаний нет', subc: COL.r[LAW[h.law].risk], go: () => openLaw(h.law), wd: h.d, risk: LAW[h.law].risk };
    if (h && place && h.t !== place.t) return { key: 'h:' + h.t.mk, t: h.t, label: h.t.m.short, ...subOf(h.t), go: () => openHouse(h.t), wd: h.d };
    return { none: 1, wd: h ? h.d : 600 };
  }
  function gaze(dt) {
    const t = look(); G.now = t;
    /* Прилетели — сначала можно спокойно оглядеться. То, на что взгляд упал сам, не открывается, пока его не отвели и не посмотрели снова */
    if (FL || ui.lifting || fadeTo || worldFade > .3) { G.calm = 2.5; G.off = null; G.offT = 0; }
    const far = t.key && !t.p; if (G.calm > 0) { G.calm -= dt; if (far) G.off = t.key; } else if (G.off) { if (t.key === G.off) { G.offOut = 0; if ((G.offT = (G.offT || 0) + dt) > 4.5 && !G.offSaid) { G.offSaid = 1; caption('Чтобы открыть, отведите взгляд и посмотрите снова', 3.5); } } else if ((G.offOut = (G.offOut || 0) + dt) > .3) { G.off = null; G.offT = 0; } }
    const rest = far && (G.calm > 0 || t.key === G.off);
    ui.box.visible = !!t.t; if (t.t) { const b = t.t; ui.box.position.set(b.x, b.h / 2, b.z); ui.box.rotation.y = -b.rot; ui.box.scale.set(b.w * 1.04, b.h * 1.02, b.d * 1.04); }
    ui.fr.visible = !!t.cell; if (t.cell) { const c = t.cell; ui.fr.position.set(c.x, c.y, c.z); ui.fr.rotation.y = Math.atan2(c.nx, c.nz); ui.fr.scale.set(c.w * 1.15, c.h * 1.1, 1); }
    ui.hov.visible = !!t.hit; if (t.hit) { const p = t.p, r = t.hit; ui.hov.scale.set(r.w * M_PX, r.h * M_PX, 1); ui.hov.position.set((r.x + r.w / 2) * M_PX - p.w / 2, p.h / 2 - (r.y + r.h / 2) * M_PX, .002).applyEuler(p.me.rotation).add(p.me.position); ui.hov.rotation.copy(p.me.rotation); }
    /* точка взгляда висит на той же глубине, что и предмет, — иначе она двоится */
    const s = eyeSep() / .064, want = t.d ? t.d * .98 : clamp((t.wd || 600) / s, 2.4, 60); ui.retD += (want - ui.retD) * Math.min(1, dt * 9);
    ui.ret.position.z = -ui.retD; ui.ret.scale.setScalar(ui.retD);
    /* пока телефон вставляют в очки, ничего само не открывается */
    const idle = clock < 2.5 || (H.raw && !H.side); if (idle) { G.from = H.dir.clone(); G.wait = 0; }
    G.cool = Math.max(0, G.cool - dt);
    if (G.from && H.dir.angleTo(G.from) > 2.5 * D2R) G.from = null; /* карточка открылась прямо под взглядом — ждём, пока человек шевельнёт головой: само ничего не нажимается */ if (!G.from) G.wait = 0;
    if (t.key && t.key === G.key) { G.lost = 0; if (rest) G.hold = 0; else if (!idle && !G.cool && !G.from) G.hold += dt; }
    else if (G.key && (G.lost += dt) < .18) { /* моргание и дрожь не сбрасывают кружок */ }
    else { G.key = t.key || null; G.hold = 0; G.lost = 0; G.t = t.key ? t : null; if (t.key) label(t.mute ? '' : t.p ? t.b.tip || '' : t.label || '', t.p ? '' : t.sub, t.subc); }
    if (t.key === G.key && t.key) G.t = t;
    /* строки списка и окна сначала дают себя прочитать, и только потом заполняется кружок */
    const lead = G.t && (G.t.cell || G.t.docm || (G.t.b && G.t.b.k === 'row')) ? .5 : .2, need = G.key === 'u:back' || G.t && G.t.rep ? Math.min(C.dwell, 1.5) : C.dwell, pr = G.key ? clamp((G.hold - lead) / (need - lead), 0, 1) : 0, vis = pr > 0;
    G.pr = pr; ui.low.position.y = Math.tan((H.pitch < -22 * D2R ? 14.5 : -14) * D2R);   /* над меню — сверху, иначе снизу */
    ui.low.visible = vis && !(G.t && (G.t.so || G.t.pill || G.t.docm && G.t.mute)); ui.r0.visible = ui.r1.visible = vis; if (vis) { part(ui.r1, pr); part(ui.r2, pr); }
    if (pr >= 1) fire();
  }
  function fire() { const t = G.t; G.hold = 0; G.cool = .9; G.from = t && t.rep ? null : H.dir.clone(); G.wait = 0; ui.low.visible = ui.r1.visible = false; if (t && t.go) t.go(); }
  function label(t, sub, subc) {
    const g = ui.lc.getContext('2d'), W = 880; g.clearRect(0, 0, W, 186); ui.lab.visible = !!t; if (!t) return;
    const ls = wrapT(t, 40, 600, W - 70, 2); g.font = font(40, 600); let w = Math.max(...ls.map(l => g.measureText(l).width)); if (sub) { g.font = font(36, 600); w = Math.max(w, g.measureText(sub).width); } w += 56; const h = ls.length * 50 + 24 + (sub ? 46 : 0);
    rr(g, (W - w) / 2, 2, w, h, 24); g.fillStyle = '#0a0f15'; g.fill(); g.lineWidth = 3; g.strokeStyle = COL.bd; g.stroke(); g.textAlign = 'center'; g.font = font(40, 600); g.fillStyle = COL.tx; ls.forEach((l, i) => g.fillText(l, W / 2, 50 + i * 50)); if (sub) { g.font = font(36, 600); g.fillStyle = subc || COL.sub; g.fillText(sub, W / 2, 50 + ls.length * 50 - 4); } ui.lab.material.map.needsUpdate = true;
  }
  function tapNow() { if (FL) return fade(land, 4); if (ui.lifting) return; const t = G.now; if (t && t.key) { G.t = t; fire(); } else if (V.st === 'sleep') voiceWake(); }

  /* ═══ голос ═══
     Слушает, пока человек в очках. Пока говорит сама — не слушает, чтобы не услышать себя.
     На Android каждый новый запуск слуха пищит, поэтому после долгой тишины голос засыпает
     и просыпается от любого перехода, взгляда на микрофон, кнопки очков или △ на джойстике. */
  const V = { st: 'off', want: false, rec: null, talk: false, quiet: 0, last: '', lastT: 0, part: '', timer: 0, err: 0, id: 0, beat: 0 };
  const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
  function canHear() { return !!(N() && N().hear) || !!(SR() && !N()); }
  const vset = s => { V.st = s; if (on && ui.menu) { const l = micState(); if (l !== V.lab) { V.lab = l; drawMenu(); } } };
  function voiceUnlock() { try { if (!N() && window.speechSynthesis) { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (e) {} }
  function voiceStart() { V.want = C.voice && canHear(); V.quiet = 0; V.err = 0; V.talk = false; V.lab = null; vset('off'); if (V.want) listen(); drawMenu(); }
  function voiceStop() { V.want = false; V.id++; unhear(); hush(); V.st = 'off'; V.pend = null; clearTimeout(V.timer); clearTimeout(V.pt); }
  function voicePause() { V.id++; unhear(); hush(); }
  function voiceResume() { if (V.want && V.st !== 'sleep' && V.st !== 'denied') listen(); }
  function voiceWake() { V.want = true; V.quiet = 0; C.voice = true; save(); caption('Слушаю', 2); vset('wait'); listen(); }
  function voiceToggle() {
    if (V.tell) return stopTell();
    if (!canHear()) { C.sound = !C.sound; save(); if (!C.sound) hush(); drawMenu(); return caption(C.sound ? 'Голос включён' : 'Голос выключен', 3); }
    if (!V.want || V.st === 'sleep' || V.st === 'net' || V.st === 'denied') { C.sound = true; voiceWake(); return caption('Голос включён. Говорите', 3); }
    C.voice = C.sound = V.want = false; save(); hush(); V.id++; unhear(); vset('off'); drawMenu(); caption('Голос выключен', 3);
  }
  function unhear() { clearTimeout(V.timer); V.part = ''; const r = V.rec; V.rec = null; if (!r) return; try { r.stopNow(); } catch (e) {} }
  function again(ms) { const id = V.id; clearTimeout(V.re); V.re = setTimeout(() => { if (on && id === V.id && V.want && !V.talk && V.st !== 'sleep' && V.st !== 'denied' && !document.hidden) listen(); }, ms); }
  function listen() {
    if (!on || !V.want || V.talk) return; unhear(); const id = ++V.id; let got = false; V.beat = performance.now();
    const ok = () => id === V.id && on;
    const part2 = t => { if (!ok() || !t) return; got = true; V.quiet = 0; V.beat = performance.now(); if (t === V.part) return; V.part = t; caption('Слышу: ' + cut(t, 9), 3, true); clearTimeout(V.timer); V.timer = setTimeout(() => { if (ok()) done([V.part]); }, VRVoice.unfinished(t) ? 2600 : 1250); };
    const done = (alts, fin) => { if (!ok()) return; clearTimeout(V.timer); V.part = ''; V.id++; unhear(); heard(alts, fin); if (!V.talk) again(250); };
    const end = why => { if (!ok()) return; clearTimeout(V.timer); if (V.part) return done([V.part]); V.rec = null;
      if (why === 'denied') { vset('denied'); caption('Нет доступа к микрофону. Работают взгляд и джойстик.', 5); return; }
      if (why === 'net') { vset('net'); again(5000); return; }
      if (!got) V.quiet++; if (ANDROID && V.quiet >= 6) { vset('sleep'); return; }
      again(why === 'err' ? Math.min(6000, 600 * ++V.err) : 300); };
    try {
      if (N()) { V.rec = { stopNow: () => N().stopHear() }; N().hear({ part: part2, done, end }); vset('listen'); return; }
      const r = new (SR())(); r.lang = 'ru-RU'; r.continuous = !ANDROID; r.interimResults = true; r.maxAlternatives = 5;
      r.onstart = () => { if (ok()) { V.err = 0; vset('listen'); } };
      r.onresult = e => { const x = e.results[e.results.length - 1]; if (!x) return; if (x.isFinal && String(x[0].transcript).trim()) done(Array.from(x).map(a => a.transcript), true); else part2(Array.from(e.results).slice(e.resultIndex).map(a => a[0].transcript).join(' ').trim()); };
      r.onerror = e => { const c = e.error; if (c === 'not-allowed' || c === 'service-not-allowed') end('denied'); else if (c === 'network') end('net'); else if (c !== 'no-speech' && c !== 'aborted') end('err'); };
      r.onend = () => end('end');
      V.rec = { stopNow: () => { r.onend = r.onerror = r.onresult = null; r.abort(); } }; r.start();
    } catch (e) { end('err'); }
  }
  /* на iPhone слух иногда молча зависает: если долго нет ни звука, запускаем заново */
  function voiceBeat() { if (V.want && V.rec && !V.talk && !ANDROID && performance.now() - V.beat > 25000) listen(); }

  const ctxNow = () => ({ laws: LAW, list: /^(list|mins|search|ans|ideas)$/.test(cur.s), law: law != null, min: place && (place.k === 'house' || place.k === 'in') && cur.s !== 'city' ? place.t.mk : null, inside: !!(place && place.k === 'in'), subs: SUBS(), q: V.q && V.q.act });
  /* телефон даёт несколько вариантов услышанного — берём тот, в котором больше смысла */
  function best(alts) {
    const ctx = ctxNow(); let top = null;
    alts.forEach((a, k) => { const i = VRVoice.parse(a, ctx); let sc = i.act === 'none' ? (i.maybe && i.maybe.length ? .3 : 0) : i.act === 'find' ? (VRVoice.search(LAW, i.q).length ? 2 : .4) : i.near ? 1.6 : 3; sc -= k * .25; if (!top || sc > top.sc) top = { i, a, sc }; }); return top;
  }
  function heard(alts, fin) {
    const now = performance.now(); alts = alts.filter(Boolean); if (!alts.length) return;
    const joined = V.pend && now - V.pendT < 8000; if (joined) { const p = V.pend; alts = alts.map(a => p + ' ' + a).concat(alts); } V.pend = null; clearTimeout(V.pt);
    const txt0 = alts[0]; if (txt0 === V.last && now - V.lastT < 300) return; V.last = txt0; V.lastT = now; V.said = txt0;
    /* «покажи…» и пауза: ждём продолжения, а не отвечаем наугад */
    if (fin && !joined && VRVoice.unfinished(txt0)) { V.pend = txt0; V.pendT = now; caption(`Слушаю дальше: «${cut(txt0, 6)}…»`, 5, true); V.pt = setTimeout(() => { if (on && V.pend) { V.pend = null; answer(best(alts)); } }, 5000); return; }
    answer(best(alts));
  }
  function answer(b) {
    const i = V.intent = b.i; if (i.act !== 'none') return run(i, b.a);
    const n = VRVoice.norm(b.a).split(' ').length; if (n > 10) return caption('Слышу: ' + cut(b.a, 8), 2, true);      /* разговор рядом, не нам */
    V.maybe = i.maybe && i.maybe[0] ? { a: i.maybe[0].a, t: now2() } : null;
    note(V.maybe ? `Не поняла. Может, «${i.maybe[0].n}»? Скажите «да»` : 'Не поняла. Скажите иначе');
  }
  const now2 = () => performance.now();
  let SB = null; const SUBS = () => SB || (SB = TOWERS.flatMap(t => t.subs.map(x => ({ id: x.id, m: t.mk, j: x.j, name: x.name }))));
  const ask1 = q => answer(best([q]));
  function other() {
    if (law == null) return note('Сначала откройте закон'); const ids = [...new Set((LAW[law].issues || []).map(x => x.other).filter(x => x != null && LAW[x] && LAW[x]._sub))];
    if (!ids.length) return note('Связанных законов здесь нет'); if (ids.length > 1) return openList(ids, 'Связанные законы');
    const src = law; list = { ids: [src, ids[0]], title: 'Связанные законы', i: 1 }; show({ s: 'law', id: ids[0] });
  }
  function turnBy(deg) { if (FL) return; fade(() => { P.base += deg * D2R; }, 5); }
  function stepTo(d) {
    if (FL) return; if (d < 0 && (opened(place) || ui.modal)) return back(); if (opened(place)) return note('Посмотрите на подсферу слева от дома'); if (ui.modal) back(); const t = place && place.k === 'house' ? place.t : null, y = P.base + H.yaw, fx = -Math.sin(y), fz = -Math.cos(y), L = t ? Math.hypot(P.x - t.x, P.z - t.z) : 0, k = t ? (d > 0 ? Math.min(L * .3, L - t.w * .5 - 90) : L * .35) : 340;
    if (k < 20) return note('Ближе нельзя'); fade(() => { const n = WK.collide(P.x + fx * k * d, P.z + fz * k * d); P.x = n[0]; P.z = n[1]; }, 3); caption(d > 0 ? 'Подходим ближе' : 'Отходим дальше', 2);
  }
  function run(i, txt) {
    const a = i.act; if (i.tell && /^(min|dir|find|sum|gloss|minwhy|rank|count|why|cmp)$/.test(a)) V.wantTell = 1;
    if (a === 'exit') return exit(); if (a === 'home') return home(); if (a === 'back') return back();
    if (a === 'next') return step(1, i.law); if (a === 'prev') return step(-1, true);
    if (a === 'menu') return show({ s: 'menu' }); if (a === 'help' || a === 'eyes' || a === 'filters' || a === 'search') return cur.s === a ? tell() : show({ s: a });
    if (a === 'tour') return show({ s: 'tour', i: 0 });
    if (a === 'min') { const t = TMAP[i.id]; if (!t) return note('Такого дома в городе нет');
      /* «а у минфина?» — тот же вопрос, другое ведомство */
      if (V.q && /^(а|и|ну а) (у|в|во|что|как|насчет|по|если)/.test(VRVoice.norm(txt || '')) && /^(count|filter)$/.test(V.q.act)) return run({ ...V.q, m: i.id, d: null, q: '' }, ''); if (!i.list) return openHouse(t); openHouse(t); allOf(t); return; }
    if (a === 'dir') { const d = DIRS.find(x => x.id === i.id); return d && show({ s: 'dir', d }); }
    if (a === 'rank') return rank(i); if (a === 'count') return countQ(i); if (a === 'cmp') return compare(i.ids); if (a === 'sum') return summary(); if (a === 'first') return first(i.m); if (a === 'gloss') return gloss(i.k);
    if (a === 'guide') return show({ s: 'guide', i: 0 }); if (a === 'ideas') return show({ s: 'ideas', p: 0 }); if (a === 'minwhy') return minWhy(i.m); if (a === 'other') return other();
    if (a === 'invert') return V.q && V.q.act === 'rank' ? rank({ ...V.q, ord: V.q.ord === 'min' ? 'max' : 'min' }) : V.q && V.q.act === 'filter' ? filterList(V.q.f === '0' ? 'bad' : '0', V.q.m, V.q.d, V.q.q) : rank({ act: 'rank', obj: 'min', by: 'bad', ord: 'min' });
    if (a === 'showcount') return V.q ? (V.q.obj === 'law' ? filterList(V.q.f, V.q.m, V.q.d, V.q.q) : show({ s: 'mins', p: 0 })) : filterList('all');
    if (a === 'why') { if (law == null) return minWhy(null); const is = LAW[law].issues || []; return is.length ? show({ s: 'more', id: law, at: 'why', p: 0 }) : note('По названию замечаний нет'); }
    if (a === 'succ') { const l = LAW[law], n = l.succ && LAW.find(x => x.t === l.succ && x._sub); return l.succ ? card({ keep: 1, kick: cut(l.t, 8), title: 'Вместо него', lines: [l.succ + '.', n ? null : 'Самого этого акта в перечне нет.'], btns: n ? [B('go', 'Открыть', () => openLaw(n.id), { pri: 1 })] : [], say: `Вместо него: ${l.succ}` }) : note('Замены для этого закона не указано'); }
    if (a === 'same') { if (law == null) return note('Сначала откройте закон'); const so = LAW[law]._sub; return openList(so.laws, so.name); }
    if (a === 'alive') return note({ active: 'Числится действующим. Точно — в «Әділет»', replaced: 'Заменён новым, предварительно', repealed: 'Утратил силу, предварительно', onetime: 'Разовый, уже сработал, предварительно', probable: 'Неясно, нужно сверить в «Әділет»' }[LAW[law].st] || 'Статус неизвестен');
    if (a === 'owner') return note(LAW[law]._sub.tower.m.name);
    if (a === 'nodata') return note('Этого в данных нет: только названия и связи законов');
    if (a === 'random') { const ids = ALLIDS().filter(id => LAW[id].risk >= 2); list = { ids, title: 'Проблемные законы', i: 0 }; return openLaw(ids[Math.floor(Math.random() * ids.length)]); }
    if (a === 'talk') return note({ hi: 'Здравствуйте! Посмотрите на дом или назовите тему', thx: 'Пожалуйста!', who: 'Я голос этого города. Отвечаю по его законам', how: 'Хорошо. Спросите что-нибудь о законах', sorry: 'Простите. Скажите другими словами', hear: 'Слышу вас хорошо' }[i.k]);
    if (a === 'turn') return turnBy(i.d === 6 ? 180 : i.d * 45); if (a === 'move') return stepTo(i.d);
    if (a === 'loud') { if (i.v) C.vol = clamp((C.vol || .9) + i.v * .25, .3, 1); if (i.r) C.rate = clamp((C.rate || 1.06) + i.r * .18, .7, 1.5); save(); return note(i.v > 0 ? 'Говорю громче' : i.v < 0 ? 'Говорю тише' : i.r > 0 ? 'Говорю быстрее' : 'Говорю медленнее'); }
    if (a === 'hush') { hush(); stopTell(); caption('Молчу', 2, true); return again(250); }
    if (a === 'filter') { if (i.f === 'all') { if (cur.s === 'house' || cur.s === 'in') return allHere(); fltDir = null; return filterList('all'); } return filterList(i.f, i.m, i.d, i.q); }
    if (a === 'find') { const r = VRVoice.search(LAW, i.q); if (!r.length && i.weak) return answer({ i: { act: 'none' }, a: txt || i.q }); return find(i.q); }
    if (a === 'pick') { const rows = ui.main ? ui.main.hits.filter(h => h.b.k === 'row') : [], h = i.i < 0 ? rows[rows.length - 1] : rows[i.i - 1]; return h ? h.b.go() : note('Такой строки нет'); }
    if (a === 'more') return law != null ? (cur.s === 'more' ? press('pn') : show({ s: 'more', id: law, at: 'fix', fix: 1, p: 0 })) : note('Сначала откройте закон');
    if (a === 'read' || a === 'repeat' || a === 'tell') return V.tell ? null : tell();
    if (a === 'theme') return setDay(i.v === 'flip' ? DARK : i.v === 'day');
    if (a === 'floors' || a === 'enter') { const t = i.m ? TMAP[i.m] : place.t || (G.now && G.now.t); if (!t) return note('Посмотрите на дом или назовите его'); return cur.s === 'house' && cur.t === t ? note('Подсферы слева от дома') : openHouse(t); }
    if (a === 'lift') { const t = i.m ? TMAP[i.m] : place.t; if (!t) return note('Сначала подлетите к дому'); const n = t.subs.length, f = i.n != null ? (i.n < 0 ? n - 1 : i.n - 1) : place.k === 'in' ? place.f + i.d : 0; if (f < 0) return note('Это первый этаж'); if (f >= n) return note(i.n != null ? `Здесь этажей: ${n}` : 'Это последний этаж'); return openFloor(t, f); }
    if (a === 'out') return back();
    if (a === 'sub') { const x = SUBS().find(z => z.id === i.id); return openFloor(TMAP[x.m], x.j); }
    if (a === 'side') return sideGo(i.d);
    if (a === 'where') { const t = G.now; if (cur.s !== 'city' && cur.s !== 'house' && cur.s !== 'guide' && cur.s !== 'dir' && cur.s !== 'in') return note(ui.main ? ui.main.texts[0] : 'Вы на главной'); if (t && t.label) return note(cut(t.label, 10)); return note(place.k === 'in' ? `${place.t.m.short}, ${place.t.subs[place.f].name}` : place.t ? place.t.m.short : place.d ? place.d.name : 'Вы над городом'); }
    if (a === 'open') { if (V.maybe && now2() - V.maybe.t < 9000) { const m = V.maybe.a; V.maybe = null; return run(m, ''); } const t = G.now; if (t && t.key) { G.t = t; return fire(); } if (cur.s === 'tour') return step(1); if (cur.s === 'list') return step(1, true); if (cur.s === 'house' || cur.s === 'in') return allHere(); if (cur.s === 'law') return press('more'); if (cur.s === 'ans' || cur.s === 'ideas') { const h = ui.main.hits.find(x => x.b.k === 'row') || ui.main.hits[0]; return h.b.go(); } if (cur.s === 'guide') return step(1); return note('Посмотрите на дом и скажите «открой»'); }
    if (a === 'mute') { C.sound = false; save(); stopTell(); hush(); return caption('Озвучка выключена', 3); }
    if (a === 'unmute') { C.sound = true; C.quiet = false; save(); return note('Озвучка включена'); }
    if (a === 'center') { recenter(); return caption('Вид выровнен', 2); }
    if (a === 'depth' || a === 'near') { const k = a, v = clamp(C[k] + i.d, 0, 2); if (v === C[k]) return note('Дальше некуда'); C[k] = v; save(); optics(); show(cur, 'same'); return note(a === 'depth' ? 'Объём: ' + DEPTHN[v] : 'Карточки: ' + NEARN[v]); }
  }
  /* ответ вслух: коротко и теми же словами, что на экране */
  let ruVoice = null;
  function pickVoice() { try { const vs = speechSynthesis.getVoices().filter(v => /^ru/i.test(v.lang)); ruVoice = vs.find(v => /enhanced|premium|natural/i.test(v.name)) || vs.find(v => /milena|katya|irina|google/i.test(v.name)) || vs[0] || null; } catch (e) {} }
  if (window.speechSynthesis) { pickVoice(); try { speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch (e) {} }
  const INTRO = { city: 'Посмотрите на дом или на район — и перелетим туда.', search: 'Можно искать по темам или по министерствам.', filters: 'Выберите сферу и состояние законов.', eyes: 'Если двоится, меняйте «Картинки», пока не сойдётся.', help: 'Здесь обучение, экскурсия и выход.' };
  const TITLES = { city: 'Главная', search: 'Поиск', filters: 'Фильтры', eyes: 'Глаза', help: 'Помощь' };
  /* первый раз — с пояснением или числом, потом — только название. Возврат к дому и обновление карточки — молча */
  function greet(s, how) {
    if (C.quiet || !C.sound || how === 'same') return null; const id = s.s + (s.d ? s.d.id : s.t ? s.t.mk : '') + (s.f == null ? '' : s.f), again1 = V.intro[id]; V.intro[id] = 1;
    if (s.s === 'dir') return again1 ? s.d.name + '.' : `${s.d.name}. ${dirCount(s.d)}.`;
    if (s.s === 'in') { const so = s.t.subs[s.f]; const first = !V.intro.sheets; V.intro.sheets = 1; return again1 ? so.name + '.' : `${so.name}. ${zak(so.n)}.` + (first ? ' Посмотрите на лист, и закон откроется.' : ''); }
    if (s.s === 'house') return again1 || how === 'back' ? null : `${s.t.m.short}. ${zak(s.t.n)}.`;
    return INTRO[s.s] ? TITLES[s.s] + '.' + (again1 ? '' : ' ' + INTRO[s.s]) : null;
  }
  const tb = o => B('tell', 'Рассказать', tell, { pri: 1, rep: 1, ...(o || {}) });
  /* ——— «Рассказать»: о том, что сейчас перед глазами. Каждая фраза видна строкой внизу ——— */
  function story() {
    const s = cur.s, dot = x => String(x).replace(/\s*·\s*/g, ', ').replace(/[.\s]*$/, '.');
    if (s === 'city') { const ids = ALLIDS(); return ['Это город законов Казахстана.', 'Каждый дом — ведомство, каждое окно — закон.', `Всего здесь ${zak(ids.length)}.`, `Красные окна — законы, которые пора проверить. Их ${num(ids, '3')}.`, 'Цифра над домом показывает, сколько таких внутри.']; }
    if (s === 'dir') { const d = cur.d, ids = d.towers.flatMap(lawsOf), top = d.towers.slice().sort((a, b) => b.risky - a.risky)[0], n = num(ids, '3'); return [`Район «${d.name}».`, `Здесь ${d.towers.length} ${plural(d.towers.length, 'ведомство', 'ведомства', 'ведомств')} и ${zak(ids.length)}.`, n ? `Проверить пора ${n}.` : 'Срочно проверять нечего.', top.risky ? `Больше всего таких здесь: ${top.m.short}, ${top.risky}.` : null]; }
    if (s === 'house') { const t = cur.t, ids = lawsOf(t), a = num(ids, '3'), b = num(ids, '2'), rs = reasons(ids); return [dot(t.m.name), `Здесь ${zak(ids.length)}.`, a ? `Проверить пора ${a}.` : b ? `С замечаниями ${b}.` : 'Замечаний нет.', rs.length ? `Чаще всего они ${WHYN[rs[0].f]}. Таких ${rs[0].n}.` : null, `Подсферы: ${t.subs.slice(0, 4).map(x => x.name.toLowerCase()).join('; ')}.`]; }
    if (s === 'in') { const so = cur.t.subs[cur.f], a = so.laws.filter(id => LAW[id].risk === 3), b = so.laws.filter(id => LAW[id].risk === 2).length; return [`Подсфера «${so.name}».`, `Здесь ${zak(so.n)}.`, a.length ? `Проверить пора ${a.length}.` : b ? `С замечаниями ${b}.` : 'Замечаний нет.', a.length ? dot('Например: ' + cut(LAW[a[0]].t, 11)) : null]; }
    if (s === 'law') { const l = LAW[cur.id], is = (l.issues || [])[0]; return [dot(cut(l.t, 18)), dot(l._sub.tower.m.name), is ? dot(is.title) : 'Замечаний нет.', is ? PLAIN[is.kind] || is.text : 'По названию закон ни с чем не пересекается.', is ? 'Это предварительный вывод.' : null]; }
    if (s === 'list') { const L = cur.l; return [dot(L.title), `Здесь ${zak(L.ids.length)}.`, 'Первые из них:', ...L.ids.slice(cur.p * PER, cur.p * PER + 3).map(id => dot(cut(LAW[id].t, 11)))]; }
    if (INTRO[s]) return [TITLES[s] + '.', INTRO[s]];
    if (s === 'guide') { const g = guideStep(cur.i); return [g.t + '.', g.l]; }
    /* остальные карточки читаем как написано, без кнопок */
    const btn = new Set(ui.main ? ui.main.hits.filter(h => h.b.k !== 'row').map(h => h.b.t) : []); return (ui.main ? ui.main.texts : []).filter(t => t && !btn.has(t) && !/^[−+‹›]$/.test(t)).slice(0, 7).map(dot);
  }
  /* фраза целиком должна помещаться в две строки подписи */
  function pieces(list) {
    const out = []; list.filter(Boolean).forEach(t => String(t).split(/(?<=[.!?;])\s+/).forEach(x => { while (x.length > 84) { let k = x.lastIndexOf(', ', 84); if (k < 30) k = x.lastIndexOf(' ', 84); out.push(x.slice(0, k + 1).trim()); x = x.slice(k + 1).trim(); } if (x) out.push(x); })); return out;
  }
  function tell() {
    if (V.tell) return stopTell(); const q = pieces(story()); if (!q.length) return; V.wantTell = 0; V.tell = { q, i: 0 }; drawMenu(); tellNext();
  }
  function tellNext() { const t = V.tell; if (!t || !on) return; if (t.i >= t.q.length) return stopTell(); const x = t.q[t.i++]; caption(x, 60); say(x, () => { if (V.tell === t) setTimeout(() => { if (V.tell === t) tellNext(); }, 180); }); }
  function stopTell() { V.wantTell = 0; V.hello = null; if (!V.tell) { if (V.talk) { hush(); again(220); } return; } V.tell = null; hush(); caption(''); if (ui.menu) drawMenu(); again(220); }
  let sayId = 0;
  function hush() { sayId++; V.talk = false; try { if (N()) N().hush(); else if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} }
  function say(t, cb) {
    if (!t) return; t = String(t).replace(/[«»]/g, '').replace(/\s*·\s*/g, ', '); api.said = t;
    if (!C.sound || !(N() ? N().say : window.speechSynthesis)) { const id = ++sayId; if (V.want && !V.rec) again(200); if (cb) setTimeout(() => { if (id === sayId) cb(); }, 1100 + t.length * 62); return; }
    hush(); const id = ++sayId; V.talk = true; V.id++; unhear(); vset(V.st === 'sleep' ? 'sleep' : V.st === 'denied' ? 'denied' : 'wait');
    const fin = () => { if (id !== sayId) return; sayId++; V.talk = false; if (!on) return; vset(V.st); if (cb) cb(); else again(220); };
    setTimeout(fin, 2500 + t.length * 110);                /* если телефон не сообщит об окончании — не молчать вечно */
    try { if (N()) return void N().say(t, C.rate, C.vol).then(fin, fin); const u = new SpeechSynthesisUtterance(t); u.lang = 'ru-RU'; if (ruVoice) u.voice = ruVoice; u.rate = C.rate || 1.06; u.volume = C.vol || .9; u.onend = u.onerror = fin; api._u = u; speechSynthesis.speak(u); } catch (e) { fin(); }
  }

  /* ═══ джойстик PS5 (и любой другой со стандартной раскладкой) ═══ */
  const J = { b: [], turn: 0, seen: false };
  const DZ = v => { const a = Math.abs(v || 0); return a < .16 ? 0 : Math.sign(v) * (a - .16) / .84; };
  function pad() {
    let g = null; try { for (const x of navigator.getGamepads ? navigator.getGamepads() : []) if (x && x.connected && (!g || x.mapping === 'standard')) g = x; } catch (e) {}
    J.mx = J.my = J.up = 0; if (!g) return;
    if (!J.seen) { J.seen = true; caption('Джойстик подключён', 3); }
    /* часть браузеров на Android отдаёт кнопки DualSense в своём порядке */
    const std = g.mapping === 'standard', id = std ? { x: 0, o: 1, s: 2, t: 3 } : { x: 1, o: 2, s: 0, t: 3 }, p = i => !!(g.buttons[i] && g.buttons[i].pressed), hit = i => p(i) && !J.b[i];
    if (hit(id.x)) { J.used = 1; const t = G.now; if (t && t.key) { G.t = t; fire(); } else if (cur.s === 'tour') step(1); }
    else if (hit(id.o)) back(); else if (hit(id.s) || hit(5) || hit(15)) step(1); else if (hit(4) || hit(14)) step(-1);
    else if (hit(id.t)) { if (canHear()) voiceWake(); } else if (hit(9)) { if (cur.s === 'menu') back(); else show({ s: 'menu' }); } else if (hit(8)) recenter();
    if (cur.s === 'in' && !ui.lifting && !fadeTo) { const u = hit(7) || hit(12) ? 1 : hit(6) || hit(13) ? -1 : 0; if (u) { J.used = 1; run({ act: 'lift', d: u }); } }   /* этаж выше и ниже: L2/R2 и стрелки */
    /* левый стик на себя — назад, пока открыт дом или карточка (в городе он просто везёт назад) */
    if (cur.s !== 'city' && (opened(place) || ui.modal) && DZ(g.axes[1]) > .6) { if ((J.bk = (J.bk || 0) + 1) === 14) { J.used = 1; back(); } } else J.bk = 0;
    J.b = g.buttons.map(b => b.pressed);
    J.mx = DZ(g.axes[0]); J.my = DZ(g.axes[1]); J.up = std ? (g.buttons[7] ? g.buttons[7].value : 0) - (g.buttons[6] ? g.buttons[6].value : 0) : 0;
    /* правый стик поворачивает шагом через мягкое затемнение: плавное вращение всего мира укачивает */
    const r = DZ(g.axes[2]); if (Math.abs(r) > .6 && !J.turn && !fadeTo && !FL) { J.turn = 1; const s = -Math.sign(r) * 30 * D2R; fade(() => { P.base += s; }, 9); } else if (Math.abs(r) < .3) J.turn = 0;
  }
  function move(dt) {
    if (FL) { ui.vig.material.opacity += ((FL.v || 0) * .72 - ui.vig.material.opacity) * Math.min(1, dt * 4); ui.vig.visible = ui.vig.material.opacity > .02; return; }
    if (opened(place)) { ui.vig.visible = false; P.vx = P.vz = P.vy = 0; return; }
    const free = !ui.modal && worldFade < .3, sp = clamp(P.y * .6, 40, 260), y = P.base + H.yaw, fx = -Math.sin(y), fz = -Math.cos(y);
    const mx = free ? J.mx || 0 : 0, my = free ? -(J.my || 0) : 0, e = Math.min(1, dt * 3.2);
    P.vx += ((fx * my - fz * mx) * sp - P.vx) * e; P.vz += ((fz * my + fx * mx) * sp - P.vz) * e; P.vy += ((free ? J.up || 0 : 0) * sp * .6 - P.vy) * e;
    const v = Math.hypot(P.vx, P.vz, P.vy); if (v > .4) { const n = WK.collide(P.x + P.vx * dt, P.z + P.vz * dt); P.x = n[0]; P.z = n[1]; P.y = clamp(P.y + P.vy * dt, 9, 620); }
    ui.vig.material.opacity += (clamp(v / sp, 0, 1) * .85 - ui.vig.material.opacity) * Math.min(1, dt * 5); ui.vig.visible = ui.vig.material.opacity > .02;
    if (v > 1 && place && place.k === 'house' && (cur.s === 'house' || cur.s === 'guide') && Math.hypot(P.x - place.t.x, P.z - place.t.z) > place.t.h * 1.12 + 420) { place = { k: 'free' }; cur = { s: 'city' }; hist = []; ui.main.dead = true; ui.dying.push(ui.main); ui.main = null; }
  }

  /* ═══ касания, мышь, клавиши ═══ */
  let drag = null;
  const own = e => { if (!on) return false; if (e.target && (e.target.id === 'vr-x')) return false; e.stopImmediatePropagation(); return true; };
  walk.addEventListener('pointerdown', e => { if (!own(e)) return; drag = { x: e.clientX, y: e.clientY, m: 0 }; }, true);
  walk.addEventListener('pointermove', e => { if (!own(e) || !drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy); if (!H.raw && drag.m > 4) { H.my += dx * .0042; H.mp = clamp(H.mp + dy * .0042, -1.35, 1.35); } }, true);
  walk.addEventListener('pointerup', e => { if (!own(e)) return; const d = drag; drag = null; if (d && d.m < 9) { if (TOUCH && !document.fullscreenElement) full(); tapNow(); } }, true);
  walk.addEventListener('pointercancel', e => { if (own(e)) drag = null; }, true);
  ['wheel', 'pointerleave', 'contextmenu', 'touchstart', 'touchmove'].forEach(n => walk.addEventListener(n, e => { if (own(e) && e.cancelable && n !== 'touchstart') e.preventDefault(); }, { capture: true, passive: false }));
  addEventListener('keydown', e => {
    if (!on || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); const k = e.key;
    if (k === 'Escape') exit(); else if (k === 'Enter' || k === ' ') { e.preventDefault(); tapNow(); } else if (k === 'Backspace') { e.preventDefault(); back(); }
    else if (/^Arrow/.test(k) && !H.raw) { e.preventDefault(); H.my += k === 'ArrowLeft' ? .07 : k === 'ArrowRight' ? -.07 : 0; H.mp = clamp(H.mp + (k === 'ArrowUp' ? .07 : k === 'ArrowDown' ? -.07 : 0), -1.35, 1.35); }
  }, true);

  /* ═══ кадр ═══ */
  const col = { c: null };
  function anim(dt) {
    const W = R.win, c = col.c || (col.c = new T.Color());
    /* окна «дышат»: один мягкий вдох за три секунды, без вспышек и без ореола */
    const tint = (im, arr, a, b) => { for (let i = 0; i < arr.length; i++) { const p = .5 + .5 * Math.sin(clock * 2.1 + arr[i].ph), v = .42 + .5 * p; im.setColorAt(i, c.setRGB(lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v))); } if (im.instanceColor) im.instanceColor.needsUpdate = true; };
    if ((anim.n = (anim.n || 0) + 1) % 2 && !(MO && MO.a >= 1)) { tint(W.w, W.cw, W.o0, W.o1); tint(W.r, W.cr, W.r0, W.r1); }
    for (const t of TOWERS) if (t._3.near && !(MO && MO.t === t)) t._3.near.visible = Math.hypot(P.x - t.x, P.z - t.z) < 620;
    if (R.carMesh && place && place.k !== 'city') {
      const o = anim.o || (anim.o = new T.Object3D());
      for (const k of R.cars) { k.s += k.v * dt * k.dir * .6; if (k.s > k.d.L - 30) { k.s = k.d.L - 30; k.dir = -1; } else if (k.s < R0 + 20) { k.s = R0 + 20; k.dir = 1; }
        o.position.set(k.d.ca * k.s - k.d.sa * k.lane, .6, k.d.sa * k.s + k.d.ca * k.lane); o.rotation.set(0, -k.d.ang + (k.dir > 0 ? 0 : Math.PI), 0); o.scale.set(k.long ? 36 : 24, k.long ? 13 : 8.4, 10); o.updateMatrix(); R.carMesh.setMatrixAt(k.i, o.matrix); }
      R.carMesh.instanceMatrix.needsUpdate = true;
    }
    const inDir2 = place && place.k === 'dir' ? place.d : null, far = !!(place && (place.k === 'city' || inDir2) && (!ui.modal || FL));
    for (const s of ui.names) { s.visible = !!inDir2 && !FL && !ui.modal && s.userData.t.dir === inDir2; if (s.visible) { const d = Math.hypot(s.position.x - P.x, s.position.y - P.y, s.position.z - P.z), u = d * Math.tan(D2R) / 25; s.scale.set(s.userData.w * u, s.userData.h * u, 1); } }
    for (const s of ui.pins) { s.visible = far; if (far) { const d = Math.hypot(s.position.x - P.x, s.position.y - P.y, s.position.z - P.z), u = Math.max(26, d * Math.tan(2.5 * D2R)); s.scale.set(u, u, 1); } }
    for (const s of ui.tags) { s.visible = far && s.userData.d !== inDir2; if (far) { const d = Math.hypot(s.position.x - P.x, s.position.y - P.y, s.position.z - P.z), u = d * Math.tan(D2R) / 25; s.scale.set(s.userData.w * u, s.userData.h * u, 1); } }
  }
  function uiFrame(dt) {
    if (FL) flyStep(dt); moFrame(dt);
    H.body = (H.body || 0) + (H.yaw - (H.body || 0)) * Math.min(1, dt / 5);      /* куда человек в среднем повёрнут телом */
    /* представиться или рассказать — когда уже прилетели */
    if (!FL && !ui.lifting && worldFade < .1 && clock > 2.6 && (!ui.main || ui.main.a > .6)) { if (V.wantTell) { if (!V.tell) tell(); } else if (V.hello) { const g = V.hello; V.hello = null; if (cur.s === 'city') caption(g, 6); say(g); } }
    /* переход: город мягко гаснет и загорается уже на новом месте; карточка при этом не дёргается */
    if (worldFade !== fadeTo) { worldFade = fadeTo ? Math.min(1, worldFade + dt * fadeV) : Math.max(0, worldFade - dt * fadeV * .75); if (worldFade >= 1 && fadeTo) { const cb = fadeCb; fadeCb = null; if (cb) cb(); fadeTo = 0; } }
    const want = Math.max(ui.modal && !FL && !ui.lifting ? .62 : 0, worldFade); ui.dimA = (ui.dimA == null ? want : ui.dimA) + (want - (ui.dimA == null ? want : ui.dimA)) * Math.min(1, dt * 6); ui.dim.material.opacity = Math.max(worldFade, ui.dimA); ui.dim.visible = ui.dim.material.opacity > .01;
    /* в полёте карточки нет; у дома плашка бледнеет, пока смотрят на окно, и не мешает подписи */
    const faint = G.now && !G.now.p && !G.now.mute && G.now.label && (G.pr || 0) > 0;
    for (const p of [ui.main, cap.p, ...ui.side]) if (p) { p.a = (FL || ui.lifting) && p !== cap.p ? 0 : Math.min(1, p.a + dt * (p === cap.p ? 4 : 2.4)); p.k = (p.k == null ? 1 : p.k) + ((faint && (p.low || p.off) ? .1 : 1) - (p.k == null ? 1 : p.k)) * Math.min(1, dt * 9); p.me.material.opacity = p.a * p.k; }
    ui.dying = ui.dying.filter(p => { p.a -= dt * 7; p.me.material.opacity = Math.max(0, p.a); if (p.a <= 0) { kill(p); return false; } return true; });
    if (cap.p && (cap.left -= dt) <= 0) { cap.p.dead = true; ui.dying.push(cap.p); cap.p = null; cap.t = ''; }
    /* отвернулись надолго — карточка и меню плавно подъезжают следом */
    const off = wrapA(H.yaw - ui.menuYaw), lowLook = H.pitch < -19 * D2R; if (Math.abs(off) > 30 * D2R && !lowLook) ui.mv = 1; else if (Math.abs(off) < 3 * D2R || lowLook) ui.mv = 0;
    if (ui.mv) ui.menuYaw += off * Math.min(1, dt * 2.5); if (Math.abs(wrapA(ui.menu.yaw - ui.menuYaw)) > 1e-4) { ui.menu.yaw = ui.menuYaw; put(ui.menu); }
    for (const p of ui.side) if (ui.main && Math.abs(p.yaw - ui.main.yaw - p.off) > 1e-4) { p.yaw = ui.main.yaw + p.off; put(p); }
    if (ui.main && !FL) { const o = wrapA(H.yaw - ui.main.yaw); if (Math.abs(o) > 48 * D2R) ui.pt = (ui.pt || 0) + dt; else if (!ui.pm) ui.pt = 0; if (ui.pt > 1.1) ui.pm = 1; if (ui.pm) { ui.main.yaw += o * Math.min(1, dt * 2.5); ui.yaw = ui.main.yaw; put(ui.main); if (Math.abs(o) < 3 * D2R) { ui.pm = 0; ui.pt = 0; } } }
  }
  /* если телефон не успевает, понижаем чёткость, а не плавность */
  const Q = { n: 0, s: 0 };
  function perf(dt) { if (api.fixed || clock < 4) return; Q.n++; Q.s += dt; if (Q.n < 90) return; const a = Q.s / Q.n; Q.n = Q.s = 0; if (a > .024 && E.rs > .5) { E.rs = Math.max(.5, E.rs - .12); optics(); } }
  function frame(dt) {
    if (!on) return; clock += dt; NOW = (performance.now() - T0) / 1000;
    head(dt); pad(); if (!on) return; move(dt); uiFrame(dt); anim(dt); gaze(dt); if (!on) return; voiceBeat(); if (!api.skip) render(); perf(dt);
    if (!api.warned && TOUCH && !H.raw && clock > 3 && !api.fixed) { api.warned = 1; caption('Датчик поворота молчит. Ведите пальцем по экрану.', 6); }
  }
  return Object.assign(api, { mo: () => MO, flying: () => !!FL || !!ui.lifting, px: M_PX, open: openLaw, frame, ask, enter, exit, heard, run, ui, H, P, G, V, E, C, cap, J, optics, recenter, state: () => ({ cur, hist: hist.length, list, law, place, worldFade, modal: ui.modal, say: ui.say, texts: (ui.main ? ui.main.texts : []).concat(MO && !MO.out ? [MO.f < 0 ? `${MO.t.m.short}. ${zak(MO.t.n)}` : `${MO.t.subs[MO.f].name}. ${zak(MO.t.subs[MO.f].n)}`] : [], cap.t ? [cap.t] : []), hits: ui.main ? ui.main.hits.map(h => h.b.id) : [] }) });
})();
