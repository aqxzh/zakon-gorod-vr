'use strict';
/* ═══════════ РЕЖИМ ОЧКОВ ═══════════
   Город в картонных очках: телефон набок, по картинке на каждый глаз.
   Город не строится заново: это тот же город сайта (window.city). Очки ведут его по тем же уровням,
   что и сайт: город → квартал → здание → этаж-галерея → карточка закона, теми же перелётами.

   Порядок в файле: настройки → вход и выход → голова (датчики) → картинка на два глаза →
   панели → место в городе → экраны → взгляд → голос → джойстик → кадр. */
var VR = (() => {
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wrapA = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
  const plural = (n, a, b, c) => { const d = n % 10, h = n % 100; return d === 1 && h !== 11 ? a : d > 1 && d < 5 && (h < 12 || h > 14) ? b : c; };
  const zak = n => `${n} ${plural(n, 'закон', 'закона', 'законов')}`;

  /* ——— настройки: хранятся на телефоне ——— */
  const KEY = 'gorod-vr', DEF = { depth: 1, gap: 0, near: 1, dwell: 3, lens: true, voice: true, sound: true, quiet: false, seen: false, taught: false, taught2: false, fly: true, sfx: true, fit: false, blink: true };
  let C = { ...DEF };
  try { C = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) {}
  if (!C.v7) { C.v7 = 1; C.dwell = 3; C.voice = C.sound = true; C.quiet = false; }      /* взгляд 3 секунды, микрофон включён */
  if (!C.v11) { C.v11 = 1; C.taught2 = false; }
  if (!C.v19) { C.v19 = 1; C.v18 = 1; C.fly = true; }      /* перелёты вернулись — короче и мягче */                                          /* новый сайт — обучение один раз заново */
  if (!C.v25) { C.v25 = 1; C.blink = true; }      /* окна мигают, как на новом сайте, только мягче */
  if (!C.v23) { C.v23 = 1; C.sfx = true; C.fit = false; }      /* тихие звуки и проверка «удобно ли глазам» — один раз при входе */
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} };
  const DEPTH = [0, .5, 1], DEPTHN = ['нет', 'слабый', 'средний'], NEARD = [2.8, 2.2, 1.75], NEARN = ['дальше', 'обычно', 'ближе'], DWELLS = [2, 2.5, 3, 3.5];

  const UA = navigator.userAgent, ANDROID = /Android/i.test(UA), IOS = /iPhone|iPad|iPod/i.test(UA) || (/Mac/i.test(UA) && navigator.maxTouchPoints > 1);
  const TOUCH = matchMedia('(pointer: coarse)').matches || ANDROID || IOS;
  const N = () => window.ZGNative || null;
  /* ——— тихие звуки: всё рисуется самим телефоном (Web Audio), файлов и интернета не нужно ———
     щелчок — когда кружок взгляда заполнился, мягкий «шшух» — в перелёте, тихий тон — прилетели.
     На iPhone звуки молчат, если включён бесшумный режим (переключатель сбоку). */
  const SFX = { ac: null, out: null, noise: null, last: {} };
  function sfxUnlock() {
    try {
      if (!SFX.ac) {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
        SFX.ac = new A(); SFX.out = SFX.ac.createGain(); SFX.out.gain.value = .55;
        const lp = SFX.ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; SFX.out.connect(lp); lp.connect(SFX.ac.destination);
        const n = SFX.ac.sampleRate * 2, b = SFX.ac.createBuffer(1, n, SFX.ac.sampleRate), d = b.getChannelData(0); let x = 0;
        for (let i = 0; i < n; i++) { x = x * .97 + (Math.random() * 2 - 1) * .03; d[i] = x * 6; }      /* «розовый» шум — мягче белого */
        SFX.noise = b;
      }
      if (SFX.ac.state !== 'running') SFX.ac.resume();
      const o = SFX.ac.createOscillator(), g = SFX.ac.createGain(); g.gain.value = 0; o.connect(g); g.connect(SFX.out); o.start(); o.stop(SFX.ac.currentTime + .02);   /* iOS: звук «разблокирован» касанием */
    } catch (e) {}
  }
  document.addEventListener('visibilitychange', () => { try { if (!document.hidden && on && SFX.ac && SFX.ac.state !== 'running') SFX.ac.resume().catch(() => {}); } catch (e) {} });      /* после звонка или сворачивания */
  function tone(f0, f1, at, len, vol, type) {
    const a = SFX.ac, o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f0, at); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, at + len);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .008); g.gain.exponentialRampToValueAtTime(.0005, at + len);
    o.connect(g); g.connect(SFX.out); o.start(at); o.stop(at + len + .05);
  }
  function whoosh(at, len, vol) {
    const a = SFX.ac, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = SFX.noise; f.type = 'bandpass'; f.Q.value = .9;
    f.frequency.setValueAtTime(260, at); f.frequency.exponentialRampToValueAtTime(900, at + len * .45); f.frequency.exponentialRampToValueAtTime(320, at + len);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + len * .4); g.gain.linearRampToValueAtTime(0, at + len);
    s.connect(f); f.connect(g); g.connect(SFX.out); s.start(at, Math.random()); s.stop(at + len + .05);
  }
  function sfx(k, len) {
    if (!C.sfx || !SFX.ac || SFX.ac.state !== 'running' || document.hidden) return;
    const now = SFX.ac.currentTime; if (now - (SFX.last[k] || -9) < (k === 'hover' ? .09 : .15)) return; SFX.last[k] = now; SFX.cnt = (SFX.cnt || 0) + 1; SFX.lastK = k;
    try {
      if (k === 'hover') tone(1900, 1900, now, .035, .018);
      else if (k === 'pick') { tone(740, 740, now, .09, .055, 'triangle'); tone(1110, 1110, now + .055, .13, .04, 'triangle'); }
      else if (k === 'back') { tone(880, 880, now, .09, .045, 'triangle'); tone(620, 620, now + .055, .13, .035, 'triangle'); }
      else if (k === 'fly') whoosh(now, Math.max(.6, len || 1.2), .07);
      else if (k === 'swish') whoosh(now, .5, .045);
      else if (k === 'land') { tone(523, 523, now, .45, .022); tone(784, 784, now + .04, .5, .016); }
    } catch (e) {}
  }
                 /* мост приложения: речь, озвучка, экран */
  const D2R = Math.PI / 180, stage = $('stage');

  /* «Проверка телефона»: что реально выходит на этом телефоне — кадры, чёткость, датчик, голос */
  const DG = { n: 0, s: 0, worst: 0, fps: 0, ms: 0, w: 0, ev: 0, rate: 0, t: 0, tris: 0, calls: 0, gpu: '', samples: 0, slow: 0 };
  function diagFrame(dt) {
    DG.n++; DG.s += dt; DG.worst = Math.max(DG.worst, dt); DG.t += dt;
    if (DG.t >= 1) { DG.fps = DG.n / DG.s; DG.ms = DG.s / DG.n * 1000; DG.w = DG.worst * 1000; DG.rate = DG.ev / DG.t; DG.n = DG.s = DG.worst = DG.ev = DG.t = 0; if (DG.fps < 40) DG.slow++; return true; }
    return false;
  }
  function diagGpu() {
    if (DG.gpu) return; try { const gl = R3.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); DG.gpu = String(x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).replace(/ANGLE \(|\)$/g, '').slice(0, 48); DG.samples = gl.getParameter(gl.MAX_SAMPLES) || 0; DG.gl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext; } catch (e) { DG.gpu = '—'; }
  }
  const STANDALONE = () => !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches);
  let vpMeta = null;
  /* на iPhone картинка должна занять и место у «чёлки», иначе Safari оставляет поля */
  function viewportCover(v) { const m = document.querySelector('meta[name=viewport]'); if (!m) return; if (v) { vpMeta = m.content; if (!/viewport-fit/.test(vpMeta)) m.content = vpMeta + ',viewport-fit=cover'; } else if (vpMeta != null) { m.content = vpMeta; vpMeta = null; } }
  let on = false, T = null, R3 = null, CT = null, t0 = 0, clock = 0, NOW = 0, T0 = performance.now();
  const api = { on: false };

  /* ═══ вход и выход ═══ */
  function ask() {
    if (!window.cityReady) return;
    const no = $('vrs-n'), hasV = canHear();
    $('vrs-v').checked = C.voice && hasV; $('vrs-v').disabled = !hasV;
    if (!hasV) $('vrs-vn').textContent = IOS ? 'В этом браузере голоса нет: откройте сайт в Safari или поставьте приложение.' : 'В этом браузере голоса нет: откройте сайт в Chrome или поставьте приложение.';
    no.hidden = true;
    if (!TOUCH) { no.hidden = false; no.textContent = 'Вы на компьютере — это режим для проверки: голова — мышь с зажатой кнопкой, выбор — взгляд или щелчок, выход — Esc.'; }
    else if (!window.isSecureContext) { no.hidden = false; no.textContent = 'Сайт открыт без https — телефон не даст ему датчик поворота и микрофон. Откройте его по адресу https://'; }
    else if (IOS && !STANDALONE() && !N()) { no.hidden = false; no.textContent = 'На iPhone полосы Safari мешают картинке. Лучше так: «Поделиться» → «На экран «Домой»», и открывать город с этой иконки — тогда на весь экран.'; }
    if (C.seen && (no.hidden || C.iosOk)) return enter();
    if (IOS && !STANDALONE()) C.iosOk = true;      /* совет про экран «Домой» показываем один раз */
    $('vrs').hidden = false; $('vrs-go').focus();
  }
  const sheetOff = () => { $('vrs').hidden = true; };
  $('vrs-x').onclick = $('vrs-c').onclick = sheetOff;
  $('vrs').addEventListener('pointerdown', e => { if (e.target === $('vrs')) sheetOff(); });
  $('vrs-go').onclick = () => { if (!$('vrs-v').disabled) C.voice = C.sound = $('vrs-v').checked; C.seen = true; save(); sheetOff(); enter(); };
  $('vr-x').onclick = e => { e.stopPropagation(); exit(); };

  function full() {
    if (N()) return;                                        /* в приложении полосы прячет сам телефон */
    /* на весь экран — страницу, а не холст: полноэкранному элементу браузер запрещает поворот */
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
    if (on || !window.cityReady) return false;
    /* всё, что требует касания (полный экран, датчики, микрофон, звук), просим сразу, пока оно «свежее» */
    if (TOUCH) full();
    viewportCover(true);
    motionAsk(); voiceUnlock(); sfxUnlock();
    CT = window.city; T = CT.THREE; R3 = CT.R3; data();
    try { CT.closeCard(); CT.closeReg(); } catch (e) {}
    ['hits', 'tip', 'spot'].forEach(id => { const e = $(id); if (e) e.hidden = true; });
    $('c').dispatchEvent(new PointerEvent('pointerleave'));      /* сайт забывает, где была мышь */
    on = api.on = true; CT.pause = true; document.body.classList.add('vr'); t0 = performance.now(); clock = 0;
    lockSide(); awake(true);
    buildUI(); soften(true); resize(); calib.reset();
    place = null; hist = []; list = null; law = null; fltDir = null; worldFade = 1; fadeTo = 0; FL = null; P.turn = 0; P.zoom = 1;
    V.intro = {}; V.tell = null; V.hello = null; V.wantTell = 0; V.want = C.voice && canHear();
    setPlace({ k: 'city' }, true);
    if (!C.fit) { show({ s: 'city' }); hist = []; show({ s: 'fit', first: 1 }); hist = []; } else if (C.taught2) show({ s: 'city' }); else show({ s: 'tour', i: 0 });
    const nt = $('vr-note');
    if (!TOUCH) { nt.textContent = 'Мышь с зажатой кнопкой — повернуть голову · щелчок — выбрать · Esc — выйти'; nt.hidden = false; setTimeout(() => { nt.hidden = true; }, 7000); }
    voiceStart(); last = performance.now(); requestAnimationFrame(loop);
    return true;
  }
  function exit() {
    if (!on) return;
    const lastLaw = law;
    on = api.on = false; voiceStop(); awake(false); viewportCover(false);
    if (N()) N().landscape(false);
    try { if (document.fullscreenElement) document.exitFullscreen(); if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
    usedFS = false;
    soften(false); dropUI();
    document.body.classList.remove('vr'); stage.style.cssText = ''; $('vr-note').hidden = true;
    R3.setRenderTarget(null); R3.autoClear = true; R3.setScissorTest(false);
    CT.setHover(null); CT.setHi(null); CT.G.hot = null; CT.G.sheets.forEach(s => s.g.scale.setScalar(1));
    CT.pause = false;
    /* сайт остаётся там, где человек был в очках; открытый закон — на своём этаже */
    const S = CT.S0;
    if (lastLaw != null) { const l = LAW[lastLaw]; CT.goFloor(l.m, l._sub.j, lastLaw); }
    else if (S.level === 'building' && S.b) CT.buildLabels(S.b);
    dispatchEvent(new Event('resize'));                    /* сайт заново подстраивает холст и камеру */
    if (CT.G.on) setTimeout(() => { try { CT.snapCity(); } catch (e) {} }, 60);
  }
  document.addEventListener('fullscreenchange', () => {
    if (!on || document.fullscreenElement || !usedFS) return;
    usedFS = false;
    /* запрос микрофона сам сбрасывает полный экран — это не выход. Вернёмся в него по касанию */
    if (performance.now() - t0 > 15000) exit();
  });
  document.addEventListener('visibilitychange', () => { if (!on) return; if (document.hidden) voicePause(); else { awake(true); voiceResume(); } });
  /* этот файл грузится раньше сайта, поэтому его обработчики идут первыми: в очках размер холста ведём мы */
  addEventListener('resize', e => { if (on) { e.stopImmediatePropagation(); resize(); } });
  addEventListener('orientationchange', () => { if (on) setTimeout(resize, 250); });

  /* ——— щадящая картинка: меньше людей и машин, ровный фон в галерее; при выходе всё возвращаем ——— */
  let keep = null;
  function soften(v) {
    const G = CT.G;
    if (v) {
      const W = CT.WINM, gm = W.glass.material;
      keep = { bg: G.bg.visible, gbg: G.scene.background, np: CT.LIFE.nPeople, nc: CT.LIFE.nCars, fs: gm.fragmentShader, halo: W.halo.visible };
      G.bg.visible = false; G.scene.background = new T.Color(); galBg();
      /* мелочь, которую в очках не разглядеть, убираем: люди, машины, пар; теней нет — телефону вдвое легче, картинка чётче */
      keep.hid = []; const hide = o => { if (o && o.isObject3D && o.visible) { o.visible = false; keep.hid.push(o); } else if (o && typeof o === 'object' && !o.isObject3D) Object.values(o).forEach(hide); };
      [CT.LIFE.mesh, CT.LIFE.pm, CT.LIFE.steam, CT.LIFE.sm].forEach(hide);
      keep.sh = []; CT.scene.traverse(o => { if (o.isLight && o.castShadow) { o.castShadow = false; keep.sh.push(o); } });
      keep.hfs = W.halo.material.fragmentShader; winLook();
      /* выноски сайта (коды ведомств, названия кварталов) — это слой страницы поверх 3D, в очках его не видно: не считаем их зря.
         Узор материалов (камень, плитка, трава) в очках проще — телефон рисует город дважды, для каждого глаза */
      if (CT.SIGN) { keep.sig = CT.SIGN.on; CT.SIGN.on = false; }
      if (CT.UP && CT.UP.uTexOn) { keep.tex = CT.UP.uTexOn.value; CT.UP.uTexOn.value = Math.min(1, keep.tex); }
    } else if (keep) {
      const W = CT.WINM, gm = W.glass.material; gm.fragmentShader = keep.fs; gm.needsUpdate = true; W.halo.visible = keep.halo; W.halo.material.fragmentShader = keep.hfs; W.halo.material.needsUpdate = true;
      if (CT.SIGN && keep.sig != null) CT.SIGN.on = keep.sig; if (CT.UP && keep.tex != null) CT.UP.uTexOn.value = keep.tex;
      keep.hid.forEach(o => { o.visible = true; }); keep.sh.forEach(o => { o.castShadow = true; }); R3.shadowMap.needsUpdate = true;
      G.bg.visible = keep.bg; G.scene.background = keep.gbg; keep = null;
    }
  }
  /* окна в очках. «Мигание: да» — как на новом сайте: проблемные окна раз в 1,5 с плавно разгораются красным или оранжевым
     и снова темнеют, со свечением вокруг. Но мягче: окно не гаснет совсем, свечение вдвое слабее и меньше — в линзах это
     смотрится спокойно и не режет глаза. «Мигание: нет» — ровный цвет без свечения.
     Обычные окна вечером — серые, а не жёлтые: так проблемные видно сразу */
  function winLook() {
    if (!keep || keep.fs == null) return;
    const W = CT.WINM, gm = W.glass.material, hm = W.halo.material;
    let fs = keep.fs.replace('mix(vec3(.86,.60,.30),vec3(.98,.80,.50),s)', 'mix(vec3(.46,.45,.42),vec3(.58,.57,.52),s)');
    if (C.blink) fs = fs.replace('float br=blink(vP.y);', 'float br=.3+.7*blink(vP.y);');
    else fs = fs.replace('float br=blink(vP.y);', 'float br=.35;').replace('float br=.5+.5*sin(uT*1.7+vP.y*3.9);', 'float br=.35;')
      .replace('mix(vC*.2,mix(hot(vC),core(vC),br*(1.-smoothstep(.05,.62,length(vU)))),br)', 'vC*.8').replace('mix(vC*.86,mix(vC,vec3(1.,.82,.7),.16)*1.12,br)', 'vC*.8');
    gm.fragmentShader = fs; gm.needsUpdate = true;
    hm.fragmentShader = keep.hfs.replace('a*br*(1.-vD*.85)', 'a*br*.5*(1.-vD*.85)'); hm.needsUpdate = true;
    W.halo.visible = !!C.blink && keep.halo !== false && keep.hfs.indexOf('blink') >= 0;
  }
  const blinkNow = () => { const u = CT.WINM.un && CT.WINM.un.uB; if (!u) return .5; const b = .5 - .5 * Math.cos(Math.PI * 2 * u.value / 1.5); return b * b * (3 - 2 * b); };
  const galBg = () => { if (CT.G.scene.background && CT.G.scene.background.isColor) CT.G.scene.background.set(CT.dark ? '#262b34' : '#cfd3da'); };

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
    if (on) DG.ev++;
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
    ui.menuYaw = 0; ui.yaw = 0; if (ui.main) { ui.main.yaw = 0; put(ui.main); } cap.yaw = 0;
  }

  /* ═══ картинка на два глаза ═══
     Каждый глаз рисуется в свой буфер, затем буфер ложится на экран с изгибом, обратным изгибу линз.
     Размер экрана браузер не сообщает, но у телефонов 1 css-пиксель ≈ 0,162 мм — этого достаточно,
     остальное поправляется в «Помощь» → «Глаза и свет». */
  const LENS = { sep: 64, scr: 39, k1: .34, k2: .55 };        /* очки Cardboard v2 */
  const E = { rt: [null, null], cam: null, w: 0, h: 0, b: [null, null], rs: 1, scene: null, ortho: null, mesh: [null, null] };
  const bend = r2 => C.lens ? 1 + LENS.k1 * r2 + LENS.k2 * r2 * r2 : 1;
  function resize() {
    if (!on) return;
    const iw = innerWidth, ih = innerHeight, side = cssTurn === 90 || cssTurn === 270;
    const w = side ? ih : iw, h = side ? iw : ih;
    stage.style.width = w + 'px'; stage.style.height = h + 'px';
    stage.style.transform = cssTurn === 90 ? `translate(${iw}px,0) rotate(90deg)` : cssTurn === 270 ? `translate(0,${ih}px) rotate(270deg)` : cssTurn === 180 ? `translate(${iw}px,${ih}px) rotate(180deg)` : 'none';
    E.w = w; E.h = h;
    R3.setPixelRatio(Math.min(devicePixelRatio || 1, 3)); R3.setSize(w, h, false);
    optics();
  }
  /* сколько миллиметров в одном css-пикселе. Если ошибиться хоть на 2 %, картинки разъезжаются шире линз
     и глазам приходится расходиться в стороны — отсюда «косят глаза». У iPhone плотность экрана известна точно */
  function pxMM(w) {
    const sw = Math.min(screen.width, screen.height), sh = Math.max(screen.width, screen.height), dpr = Math.round((devicePixelRatio || 1) * 100) / 100;
    if (IOS && !/iPad/.test(UA) && sw < 500) {
      if (dpr >= 3) { if (sw === 375 && sh === 812) return 25.4 * 3 / 467; if (sw === 360 && sh === 780) return 25.4 * 3 / 476; if (sw === 414 && sh === 736) return 25.4 / 401 * (1080 / 414); return 25.4 * 3 / 460; }
      if (dpr >= 2) return 25.4 * 2 / 326;
    }
    return Math.min(.162, 142 / w);
  }
  function optics() {
    const w = E.w, h = E.h, mm = pxMM(w), W2 = w * mm / 2, Hm = h * mm, f = LENS.scr, sep = Math.min((LENS.sep + C.gap) / 2, W2 - 8), MAX = 1.15;
    const ext = d => Math.min(MAX, d / f * bend((d / f) * (d / f)));
    const inn = ext(sep), out = ext(W2 - sep), ver = ext(Hm / 2);
    const pr = R3.getPixelRatio(), ppt = f / mm * pr * E.rs;
    if (!E.scene) { E.scene = new T.Scene(); E.ortho = new T.Camera(); E.cam = new T.PerspectiveCamera(); E.ui = new T.PerspectiveCamera(); }
    for (let e = 0; e < 2; e++) {
      const b = { l: e ? -inn : -out, r: e ? out : inn, b: -ver, t: ver }; E.b[e] = b;
      const rw = Math.max(64, Math.round((b.r - b.l) * ppt)), rh = Math.max(64, Math.round((b.t - b.b) * ppt)), old = E.rt[e];
      if (!old || old.width !== rw || old.height !== rh) {
        if (old) old.dispose();
        E.rt[e] = new T.WebGLRenderTarget(rw, rh, { minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: true, stencilBuffer: false, samples: 4 });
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
        const m = new T.ShaderMaterial({ uniforms: { t: { value: E.rt[e].texture }, k: { value: 1 } }, depthTest: false, depthWrite: false, toneMapped: false, side: T.DoubleSide,
          vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
          /* край картинки мягко уходит в чёрное — без резкой рамки; днём светлый город чуть приглушён, чтобы не слепил */
          fragmentShader: 'uniform sampler2D t; uniform float k; varying vec2 v; void main(){ vec2 d = min(v, 1.0 - v); float e = smoothstep(0.0, 0.035, min(d.x, d.y)); gl_FragColor = vec4(texture2D(t, clamp(v, 0.0, 1.0)).rgb * e * k, 1.0);\n#include <colorspace_fragment>\n}' });
        E.mesh[e] = new T.Mesh(g, m); E.mesh[e].frustumCulled = false; E.scene.add(E.mesh[e]);
      }
    }
  }

  /* где стоит человек: берётся из камеры сайта (view), только ближе и ниже, чтобы голову держать прямо.
     base — куда повёрнут «стул» (как камера сайта), turn — поворот джойстиком, zoom — «ближе/дальше» */
  const P = { x: 0, y: 0, z: 0, base: 0, turn: 0, zoom: 1, sep: 1, gal: false, ke: .62, elm: 28, elc: 22, K: [[50, 1.05], [100, .84], [170, .78], [205, .62], [300, .6], [559, .24]], orb: 0 };
  let place = null, worldFade = 0, fadeTo = 0, fadeCb = null, fadeV = 3;
  let fN = 0;
  function pose() {
    const G = CT.G;
    if (G.on) { P.gal = true; P.x = P.y = 0; P.z = -(G.R || 6) * (G.sheets.some(s => s.y < 0) ? .12 : .3); P.base = P.turn; P.sep = .064; return; }      /* в галерее стоим ближе к листам: так их легче читать */
    P.gal = false; const v = CT.view;
    /* приподнятый вид сайта становится пологим: центр того, что видно, — чуть ниже линии взгляда */
    /* над городом стоим ближе (город крупнее), у здания — как раньше */
    const ec = clamp((v.dist - 300) / 259, 0, 1), el = clamp(v.pitch * P.ke, 9 * D2R, (P.elm + (P.elc - P.elm) * ec * ec * (3 - 2 * ec)) * D2R), d = v.dist * kdOf(v.dist) * P.zoom + (P.corr || 0), cp = Math.cos(el);
    P.x = v.tx + d * Math.sin(v.yaw) * cp; P.y = v.ty + d * Math.sin(el); P.z = v.tz + d * Math.cos(v.yaw) * cp;
    P.base = v.yaw + P.turn; P.d = d; P.el = el;
    P.sep = clamp(d * .0065, .1, 3.3);                       /* объём: с высоты глаза «шире», иначе город плоский */
  }
  /* во сколько раз ближе камеры сайта: здание — целиком, вместе с подписями этажей; квартал — целиком, с запасом по бокам (в очках поле зрения шире);
     над городом — ближе, чтобы город был крупным. Между ними — плавно, поэтому и перелёты плавные */
  function kdOf(x) { const K = P.K; if (x <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (x <= K[i][0]) { const a = K[i - 1], b = K[i], t = (x - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t * t * (3 - 2 * t); } return K[K.length - 1][1]; }
  const eyeSep = () => P.sep;

  /* рисуем: город (или галерею этажа) на каждый глаз, сверху — карточки и меню */
  function render() {
    const q = tmpQ.setFromAxisAngle(YA, P.base).multiply(H.q), s = eyeSep(), rx = tmpV.set(1, 0, 0).applyQuaternion(q).clone();
    const world = P.gal ? CT.G.scene : CT.scene, c = E.cam, near = P.gal ? .05 : clamp(P.d * .02, .4, 6), far = P.gal ? 200 : 6000;
    const u = E.ui, un = .05;
    c.quaternion.copy(q); u.quaternion.copy(H.q); u.position.set(0, 0, 0);
    if (++fN % 20 === 0 && !P.gal) R3.shadowMap.needsUpdate = true;
    R3.autoClear = false;
    for (let e = 0; e < 2; e++) {
      const b = E.b[e], o = (e ? .5 : -.5) * s * DEPTH[C.depth], ou = (e ? .5 : -.5) * .064 * DEPTH[C.depth];
      c.position.set(P.x + rx.x * o, P.y + rx.y * o, P.z + rx.z * o);
      c.projectionMatrix.makePerspective(b.l * near, b.r * near, b.t * near, b.b * near, near, far); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld();
      R3.setRenderTarget(E.rt[e]); R3.clear(); R3.render(world, c); if (!e) { DG.tris = R3.info.render.triangles; DG.calls = R3.info.render.calls; }
      const rxu = tmpV.set(1, 0, 0).applyQuaternion(H.q); u.position.set(rxu.x * ou, rxu.y * ou, rxu.z * ou);
      u.projectionMatrix.makePerspective(b.l * un, b.r * un, b.t * un, b.b * un, un, 100); u.projectionMatrixInverse.copy(u.projectionMatrix).invert(); u.updateMatrixWorld();
      R3.clearDepth(); R3.render(OV, u);
    }
    E.mesh.forEach(m => { m.material.uniforms.k.value = CT.dark ? .9 : .76; });
    R3.setRenderTarget(null); R3.autoClear = true; R3.render(E.scene, E.ortho);
  }
  /* камера сайта смотрит туда же, куда голова: так выбор зданий, этажей и листов работает тем же кодом, что и мышью */
  function aimSite() {
    const q = tmpQ.setFromAxisAngle(YA, P.base).multiply(H.q);
    const c = P.gal ? CT.G.cam : CT.cam; c.position.set(P.x, P.y, P.z); c.quaternion.copy(q); c.updateMatrixWorld();
  }
  const mid = () => [innerWidth / 2, innerHeight / 2];
  /* ═══ панели ═══
     Текст рисуется на холсте и висит в городе плоскостью. Размеры — в точках холста:
     карточка шириной 52°, обычный текст — 2,2°, мельче 1,8° не бывает. */
  const PW = 1024, PAD = 46, M_PX = 2 * 2.2 * Math.tan(26 * D2R) / PW;
  const FF = '"IBM Plex Sans", system-ui, -apple-system, Roboto, sans-serif';
  /* палитра сайта: тёмная панель как шапка сайта, кнопки как его кнопки, синий — его акцент */
  const COL = { bg: '#1e252e', bd: '#3a4552', tx: '#f1f3f5', sub: '#a9b3be', btn: '#29323d', btnB: '#3a4552', btnT: '#f1f3f5', pri: '#2f4a68', priB: '#4f6f95', on: '#8fb0d3', off: '#232a33', offT: '#6d7783', soft: '#252d37',
    r: ['#d4dee6', '#f4a95e', '#ff9187', '#ff9187'] };      /* цвета окон сайта: светлое, оранжевое, красное */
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
  /* как на сайте: плоские тёмные плашки с тонкой рамкой и почти прямыми углами, без бликов.
     Подписи и плашка внизу — с синей полосой слева, как подписи этажей на сайте */
  const GLS = {                                           /* непрозрачно: прозрачные только метки «Сюда» на земле */
    panel: { f: '#1e252e', b: '#3a4552' },
    btn: { f: '#29323d', b: '#46525f' },
    pri: { f: '#2f4a68', b: '#5d7ea6' },
    on: { f: '#8fb0d3', b: '#d6e4f2', t: '#141a21' },
    off: { f: '#20262e', b: '#2c343e' },
    soft: { f: '#252d37', b: '#333d49' },
    cap: { f: '#1e252e', b: '#3a4552', acc: '#8fb0d3' },
    lab: { f: '#1e252e', b: '#3a4552', acc: '#8fb0d3' },
  };
  function glass(g, x, y, w, h, r, k) {
    const K = GLS[k || 'btn']; r = Math.min(r, h < 100 ? 5 : 8); rr(g, x, y, w, h, r); g.fillStyle = K.f; g.fill();
    if (K.acc) { g.save(); g.clip(); g.fillStyle = K.acc; g.fillRect(x, y, 9, h); g.restore(); rr(g, x, y, w, h, r); }
    g.lineWidth = K.lw || 2.5; g.strokeStyle = K.b; g.stroke();
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  /* описание панели → раскладка → холст */
  function layout(sp) {
    const W = sp.w || PW, iw = W - PAD * 2, ops = [], hits = [], texts = []; let y = sp.pad == null ? 40 : sp.pad;
    const para = (t, s, w, c, max, x, width) => { const ls = wrapT(t, s, w, width || iw, max), lh = Math.round(s * 1.26); ls.forEach((l, i) => { const yy = y + i * lh + s * .86; ops.push(g => { g.font = font(s, w); g.fillStyle = c; g.textAlign = 'left'; g.fillText(l, x == null ? PAD : x, yy); }); }); texts.push(ls.join(' ')); y += ls.length * lh; };
    const btn = (b, x, yy, w, h, s) => {
      let size = s || 42; const fits = z => { meas.font = font(z, 600); return meas.measureText(b.t).width <= w - (s && s < 37 ? 14 : 24); }; if (!b.two) while (size > (s && s < 37 ? 32 : 35) && !fits(size)) size--; const ls = wrapT(b.t, size, 600, w - (s && s < 37 ? 14 : 24), b.two || !fits(size) ? 2 : 1), lh = size * 1.14;
      ops.push(g => {
        glass(g, x + 2, yy + 2, w - 4, h - 4, Math.min(24, h / 2 - 2), b.off ? 'off' : b.on ? 'on' : b.pri ? 'pri' : 'btn');
        g.font = font(size, 600); g.textAlign = 'center'; g.fillStyle = b.off ? '#69737f' : b.on ? GLS.on.t : COL.btnT;
        ls.forEach((l, i) => g.fillText(l, x + w / 2, yy + h / 2 + (i - (ls.length - 1) / 2) * lh + size * .35));
      });
      texts.push(ls.join(' ')); if (!b.off) hits.push({ x, y: yy, w, h, b });
    };
    for (const b of sp.b) {
      if (!b) continue;
      if (b.k === 'kick') para(b.t, 38, 600, b.c || COL.sub, b.max || 1);
      else if (b.k === 'title') { para(b.t, b.s || 60, 600, COL.tx, b.max || 4); y += 8; }
      else if (b.k === 'line') para(b.t, b.fit ? (z => { for (meas.font = font(z, b.w); z > b.fit && meas.measureText(b.t).width > iw;) meas.font = font(--z, b.w); return z; })(b.s) : b.s || 42, b.w || 400, b.c || COL.tx, b.max || 3);
      else if (b.k === 'kv') { meas.font = font(40, 400); const kw = 246; const y1 = y; ops.push(g => { g.font = font(40, 400); g.fillStyle = COL.sub; g.textAlign = 'left'; g.fillText(b.n, PAD, y1 + 40 * .86); }); texts.push(b.n); para(b.t, 40, 600, b.c || COL.tx, b.max || 2, PAD + kw, iw - kw); y += 6; }
      else if (b.k === 'gap') y += b.h;
      else if (b.k === 'bar') {                          /* сколько красных, жёлтых и обычных окон — одной полосой и словами */
        const tot = b.v.reduce((a, v) => a + v, 0) || 1, y1 = y + 8, cl = [COL.r[3], COL.r[1], '#dfe4ea'], nm = ['Замечания, проверка', 'Смежные акты', 'Без замечаний'], sh = b.v.filter(Boolean).length > 2 ? ['Замечания', 'Смежные', 'Без замечаний'] : nm;
        const it = b.v.map((v, i) => ({ v, c: cl[i], t: `${sh[i]} ${v}` })).filter(x => x.v);
        if (b.sm) { ops.push(g => { let x = PAD; it.forEach(q => { const w = Math.max(12, iw * q.v / tot - 4); g.fillStyle = q.c; g.fillRect(x, y1, Math.min(w, PAD + iw - x), 12); x += iw * q.v / tot; }); }); y += 28; continue; }
        ops.push(g => { let x = PAD; it.forEach((q, i) => { const w = Math.max(14, iw * q.v / tot - 4); g.fillStyle = q.c; g.fillRect(x, y1, Math.min(w, PAD + iw - x), 18); x += iw * q.v / tot; }); let tx = PAD, z = 38; const wd = () => { g.font = font(z, 600); return it.reduce((a, q) => a + g.measureText(q.t).width + 58, -30); }; while (z > 31 && wd() > iw) z--; g.font = font(z, 600); g.textAlign = 'left'; it.forEach(q => { g.fillStyle = q.c; g.beginPath(); g.arc(tx + 10, y1 + 51, 9, 0, 6.2832); g.fill(); g.fillStyle = COL.tx; g.fillText(q.t, tx + 26, y1 + 64); tx += g.measureText(q.t).width + 58; }); });
        it.forEach((q, i) => texts.push(q.t, `${nm[b.v.indexOf(q.v)]} ${q.v}`)); y += 84;
      } else if (b.k === 'hint') { y += 4; ops.push((y0 => g => { g.fillStyle = COL.r[0]; g.beginPath(); g.arc(PAD + 8, y0 + 22, 7, 0, 6.2832); g.fill(); })(y)); para(b.t, 36, 400, COL.sub, 2, PAD + 28, iw - 28); }
      else if (b.k === 'prob') {
        const y1 = y, ls = wrapT(b.t, 44, 600, iw - 56, 2), l2 = b.s ? wrapT(b.s, 40, 400, iw - 56, b.max || 3) : [], hh = 26 + 46 + ls.length * 56 + l2.length * 50 + 20;
        ops.push(g => { glass(g, PAD - 10, y1, iw + 20, hh, 18, 'soft'); g.fillStyle = b.c; g.fillRect(PAD - 10, y1 + 18, 9, hh - 36);
          let yy = y1 + 26 + 32; g.textAlign = 'left'; g.font = font(38, 600); g.fillStyle = b.c; g.fillText(b.h, PAD + 24, yy); yy += 54;
          g.font = font(44, 600); g.fillStyle = COL.tx; ls.forEach(l => { g.fillText(l, PAD + 24, yy); yy += 56; }); g.font = font(40, 400); g.fillStyle = '#dfe4ea'; l2.forEach(l => { g.fillText(l, PAD + 24, yy - 4); yy += 50; }); });
        texts.push(b.h, ls.join(' '), l2.join(' ')); y += hh;
      } else if (b.k === 'row') {
        const two = !b.one, rw = iw - (b.r == null ? 30 : 78); let fs = 42; if (!two) for (meas.font = font(fs, 600); fs > 35 && meas.measureText(b.t).width > rw;) meas.font = font(--fs, 600); const ls = wrapT(b.t, fs, 600, rw, two ? 2 : 1), h = two ? 122 : 92, y1 = y, rk = b.r;
        ops.push(g => { glass(g, PAD - 8, y1 + 2, iw + 16, h - 4, 20, 'btn');
          const tx0 = rk == null ? PAD + 18 : PAD + 62; if (rk != null) { const cx = PAD + 24, cy = y1 + h / 2; g.beginPath(); g.arc(cx, cy, rk >= 2 ? 20 : 11, 0, 6.2832); g.fillStyle = COL.r[rk]; g.fill(); if (rk >= 2) { g.fillStyle = COL.bg; g.font = font(32, 600); g.textAlign = 'center'; g.fillText('!', cx, cy + 11); } }
          g.font = font(fs, 600); g.fillStyle = COL.btnT; g.textAlign = 'left'; ls.forEach((l, i) => g.fillText(l, tx0, y1 + h / 2 + (i - (ls.length - 1) / 2) * 50 + 15)); });
        texts.push(ls.join(' ')); hits.push({ x: PAD - 10, y: y1, w: iw + 20, h, b }); y += h + 12;
      } else if (b.k === 'btns') {
        const n = b.l.length, sm = b.s && b.s < 37, gp = sm ? 12 : 16, h = b.h || 96, av = iw + 20 - gp * (n - 1), wt = b.l.map(x => sm ? (meas.font = font(b.s, 600), meas.measureText(x.t).width) : x.fr || 1), tot = wt.reduce((a, v) => a + v, 0); let x = PAD - 10;
        b.l.forEach((q, i) => { const w = sm ? wt[i] + (av - tot) / n : av * wt[i] / tot;   /* в узкой панели место делим по длине слов */ btn(q, x, y, w, h, b.s); x += w + gp; }); y += h + 14;
      } else if (b.k === 'chips') {                       /* статус и состояние — как цветные метки на карточке сайта */
        const y1 = y, hh = 60; let x = PAD; meas.font = font(34, 600); const its = b.l.map(c => { const w = meas.measureText(c.t).width + (c.dot ? 74 : 44), o = { ...c, x, w }; x += w + 14; return o; });
        ops.push(g => { its.forEach(c => { rr(g, c.x, y1, c.w, hh, 5); g.fillStyle = '#252d37'; g.fill(); g.lineWidth = 3; g.strokeStyle = c.c; g.stroke(); let tx = c.x + 22; if (c.dot) { g.fillStyle = c.c; g.fillRect(c.x + 22, y1 + hh / 2 - 9, 18, 18); tx += 30; } g.font = font(34, 600); g.fillStyle = COL.tx; g.textAlign = 'left'; g.fillText(c.t, tx, y1 + hh / 2 + 12); }); });
        its.forEach(c => texts.push(c.t)); y += hh + 10;
      } else if (b.k === 'set') {
        const h = 92, y1 = y, sq = 104;
        ops.push(g => { g.font = font(42, 600); g.fillStyle = COL.tx; g.textAlign = 'left'; g.fillText(b.n, PAD, y1 + h / 2 + 15); g.textAlign = 'center'; g.font = font(40, 400); g.fillText(b.v, W - PAD + 10 - sq - 132, y1 + h / 2 + 14); });
        texts.push(b.n, b.v); const xr = W - PAD + 10 - sq; btn({ ...b.inc, t: '+' }, xr, y1, sq, h, 54); btn({ ...b.dec, t: '−' }, xr - sq - 264, y1, sq, h, 54); y += h + 12;
      }
    }
    return { W, H: Math.round(y + (sp.pad == null ? 28 : sp.pad)), ops, hits, texts };
  }
  /* плоскость с холстом; pitch и yaw — куда повесить, в радианах от «прямо» */
  /* перерисовать открытую карточку на месте (для живых цифр), не пересоздавая её */
  function repaint(p, sp) {
    const L = layout(sp), cv = p.me.material.map.image; if (L.W !== cv.width || L.H !== cv.height) return;
    const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); glass(g, 2, 2, L.W - 4, L.H - 4, 30, 'panel'); L.ops.forEach(f => f(g));
    p.me.material.map.needsUpdate = true; p.L = L; p.hits = L.hits; p.texts = L.texts;
  }
  function panel(sp, yaw, pitch, dist) {
    const L = layout(sp), c = document.createElement('canvas'); c.width = L.W; c.height = L.H;
    const g = c.getContext('2d'); g.textBaseline = 'alphabetic';
    if (!sp.clear) glass(g, 2, 2, L.W - 4, L.H - 4, 30, sp.glass || 'panel');
    L.ops.forEach(f => f(g));
    const tx = new T.CanvasTexture(c); tx.anisotropy = Math.min(8, R3.capabilities.getMaxAnisotropy()); tx.colorSpace = T.SRGBColorSpace;
    const w = L.W * M_PX, h = L.H * M_PX, me = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tx, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    me.frustumCulled = false; me.renderOrder = sp.order || 1010;
    const p = { sp, me, w, h, yaw, pitch, d: dist, L, hits: L.hits, texts: L.texts, a: 0, dead: false }; ui.g.add(me); put(p); return p;
  }
  function put(p) { const cp = Math.cos(p.pitch); p.me.position.set(-Math.sin(p.yaw) * cp * p.d, Math.sin(p.pitch) * p.d, -Math.cos(p.yaw) * cp * p.d); p.me.rotation.set(p.pitch, p.yaw, 0, 'YXZ'); }
  function kill(p) { if (!p) return; ui.g.remove(p.me); p.me.geometry.dispose(); p.me.material.map.dispose(); p.me.material.dispose(); }
  /* луч взгляда → точка на панели (в точках холста) */
  function onPanel(p, yaw, pitch) {
    const cp = Math.cos(pitch); tmpV.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    if (p.ry) {                                           /* панель повёрнута как соседняя (кнопки у меню): пересекаем луч с её плоскостью */
      const q = p.me.quaternion, n = new T.Vector3(0, 0, 1).applyQuaternion(q), den = tmpV.dot(n); if (den > -1e-4) return null;
      const t = p.me.position.dot(n) / den; if (t < .05) return null;
      const h = tmpV.clone().multiplyScalar(t).sub(p.me.position).applyQuaternion(q.clone().invert());
      return { x: (h.x + p.w / 2) / M_PX, y: (p.h / 2 - h.y) / M_PX };
    }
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
    'Помощь': g => { g.beginPath(); g.arc(0, 0, 25, 0, 6.2832); g.stroke(); g.font = font(36, 600); g.textAlign = 'center'; g.fillText('?', 0, 13); },
  };
  const MTIP = { search: 'Найти закон по теме или ведомству', filters: 'Отобрать законы: по кварталу и по состоянию', eyes: 'Если двоится, мелко или устали глаза', home: 'Вернуться к виду на весь город', help: 'Глаза и свет, обучение, выход' };
  const MENU = [['Поиск', 'search'], ['Фильтры', 'filters'], ['Главная', 'home'], ['Помощь', 'help']];
  /* меню под ногами: пять кнопок и строка «слышу / не слышу» */
  function menuSpec() {
    const W = 1080, cw = 210, gp = 14, mw = 126, x0 = (W - cw * 4 - gp * 3 - 30 - mw) / 2, ops = [], hits = [], texts = [], mic = micState(), to = backTo();
    /* «Назад» — всегда на одном месте и говорит, куда вернёт */
    if (to) { meas.font = font(44, 600); const t = '‹ Назад: ' + to, w = Math.min(W - 20, Math.max(560, meas.measureText(t).width + 110)), x = (W - w) / 2; hits.push({ x, y: 2, w, h: 80, b: { id: 'back', t: 'Назад', go: back } }); texts.push(t);
      ops.push(g => { glass(g, x + 2, 4, w - 4, 76, 38, 'pri'); g.font = font(44, 600); g.textAlign = 'center'; g.fillStyle = COL.btnT; g.fillText(t, W / 2, 57); }); }
    /* меню — одна тёмная полоса, как шапка сайта; кнопки в ней как кнопки сайта */
    ops.push(g => glass(g, x0 - 12, 88, cw * 4 + gp * 3 + 30 + mw + 24, 136, 34, 'panel'));
    MENU.forEach(([t, s], i) => { const x = x0 + i * (cw + gp); hits.push({ x, y: 96, w: cw, h: 126, b: { id: 'm:' + s, t, tip: MTIP[s], go: () => menuGo(s) } }); texts.push(t);
      ops.push(g => { glass(g, x + 2, 98, cw - 4, 122, 26, 'btn'); g.save(); g.translate(x + cw / 2, 135); g.scale(.92, .92); g.strokeStyle = g.fillStyle = COL.btnT; g.lineWidth = 5; g.lineJoin = g.lineCap = 'round'; ICON[t](g); g.restore(); g.font = font(40, 600); g.textAlign = 'center'; g.fillStyle = COL.btnT; g.fillText(t, x + cw / 2, 207); }); });
    /* микрофон справа: горит — город слушает и отвечает, перечёркнут — молчит и не слушает */
    const mx = x0 + cw * 4 + gp * 3 + 30; hits.push({ x: mx, y: 96, w: mw, h: 126, b: { id: 'voice', t: 'Микрофон', go: voiceToggle, get tip() { return V.tell ? 'Замолчать' : { on: 'Выключить голос', off: 'Включить голос', nap: 'Разбудить микрофон', no: 'Разрешите микрофон в телефоне' }[micState()]; } } });
    ops.push(g => { const on1 = mic === 'on', c = on1 ? '#ffffff' : 'rgba(255,255,255,.6)'; glass(g, mx + 2, 98, mw - 4, 122, 26, on1 ? 'pri' : 'btn');
      g.save(); g.translate(mx + mw / 2, 157); g.strokeStyle = g.fillStyle = c; g.lineWidth = 6; g.lineCap = 'round'; rr(g, -12, -38, 24, 46, 12); g.fill(); g.beginPath(); g.arc(0, -6, 23, .12, Math.PI - .12); g.stroke(); g.beginPath(); g.moveTo(0, 18); g.lineTo(0, 33); g.moveTo(-14, 35); g.lineTo(14, 35); g.stroke();
      if (mic === 'off' || mic === 'no') { g.strokeStyle = 'rgba(20,26,34,.9)'; g.lineWidth = 15; g.beginPath(); g.moveTo(-32, -34); g.lineTo(32, 36); g.stroke(); g.strokeStyle = COL.r[3]; g.lineWidth = 7; g.beginPath(); g.moveTo(-32, -34); g.lineTo(32, 36); g.stroke(); } g.restore(); });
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
      const c = document.createElement('canvas'); c.width = L.W; c.height = L.H; const tx = new T.CanvasTexture(c); tx.anisotropy = 4; tx.colorSpace = T.SRGBColorSpace;
      const w = L.W * M_PX, h = L.H * M_PX, me = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tx, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
      me.frustumCulled = false; me.renderOrder = 1008; ui.g.add(me); ui.menu = { me, w, h, yaw: 0, pitch: ui.menuP, d: 2.2, c, a: 1 };
    }
    const m = ui.menu, g = m.c.getContext('2d'); g.clearRect(0, 0, m.c.width, m.c.height); L.ops.forEach(f => f(g)); m.hits = L.hits; m.texts = L.texts; m.me.material.map.needsUpdate = true; put(m);
  }

  /* строка-подпись: то, что говорится вслух и не написано на карточке, а также «слышу: …» */
  function caption(t, sec, dim) {
    if (cap.p) { cap.p.dead = true; ui.dying.push(cap.p); cap.p = null; } cap.t = t || ''; if (!t) return;
    meas.font = font(40, 600); const w = Math.min(PW, Math.max(420, meas.measureText(t).width + 100));
    cap.p = panel({ w, pad: 20, order: 1012, glass: dim ? 'panel' : 'cap', b: [{ k: 'line', t, s: 40, w: 600, c: dim ? COL.sub : COL.tx, max: 2 }] }, ui.main ? ui.main.yaw : H.yaw, -21.5 * D2R, 2.15); cap.left = sec || 3.5;
    /* без карточки подпись висит над городом, где пусто, а не поверх зданий */
    if (!ui.main || ui.main.low) { const p = cap.p, top = ui.main ? Math.atan(Math.tan(ui.main.pitch) + ui.main.h / 2 / ui.main.d) : 7 * D2R; p.pitch = Math.atan(Math.tan(top + 2 * D2R) + p.h / 2 / p.d); put(p); }
  }
  const note = t => caption(t, 5);                          /* голосом — только по просьбе, см. tell() */


  function texDot(fn, n) { const c = document.createElement('canvas'); c.width = c.height = n; fn(c.getContext('2d'), n); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; }
  const flatMat = o => new T.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, ...o });
  function ring(r0, r1, col, op) { const g = new T.RingGeometry(r0, r1, 72, 1, Math.PI / 2, -Math.PI * 2), m = new T.Mesh(g, flatMat({ color: col, opacity: op, side: T.DoubleSide })); m.frustumCulled = false; return m; }
  const part = (m, v) => m.geometry.setDrawRange(0, Math.round(72 * clamp(v, 0, 1)) * 6);
  let OV = null;                                            /* слой карточек и меню: рисуется поверх города */
  function buildUI() {
    QX = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); ZA = new T.Vector3(0, 0, 1); YA = new T.Vector3(0, 1, 0); tmpV = new T.Vector3(); tmpQ = new T.Quaternion();
    H.q = null; H.raw = null; H.my = H.mp = 0; H.yaw0 = null; H.flat = true; H.side = false; H.ang = 0; cssTurn = turnWant = 0;
    OV = new T.Scene();
    ui.g = new T.Group(); ui.h = new T.Group(); ui.dying = []; ui.side = []; ui.pills = []; P.orb = 0; ui.lifting = 0; FL = null; H.body = 0; ui.main = null; ui.menu = null; ui.menuYaw = 0; ui.menuP = -40 * D2R; cap.p = null;
    OV.add(ui.g); OV.add(ui.h);
    /* затемнение города под карточкой и при переходах */
    ui.dim = new T.Mesh(new T.PlaneGeometry(8, 8), flatMat({ color: 0x05090e, opacity: 1 })); ui.dim.position.z = -1; ui.dim.renderOrder = 1000; ui.dim.frustumCulled = false; ui.h.add(ui.dim);
    /* в полёте края поля зрения темнеют — так меньше укачивает */
    ui.vig = new T.Mesh(new T.PlaneGeometry(3.2, 3.2), flatMat({ map: texDot((g, n) => { const a = g.createRadialGradient(n / 2, n / 2, n * .12, n / 2, n / 2, n * .4); a.addColorStop(0, 'rgba(4,8,12,0)'); a.addColorStop(1, 'rgba(4,8,12,1)'); g.fillStyle = a; g.fillRect(0, 0, n, n); }, 256), opacity: 0 })); ui.vig.position.z = -1; ui.vig.renderOrder = 1001; ui.vig.frustumCulled = false; ui.vig.visible = false; ui.h.add(ui.vig);
    ui.hov = new T.Mesh(new T.PlaneGeometry(1, 1), flatMat({ color: 0xffffff, opacity: 1 })); ui.hov.renderOrder = 1011; ui.hov.visible = false; ui.hov.frustumCulled = false; ui.g.add(ui.hov);
    /* точка взгляда и кружок внизу */
    const c = ui.ret = new T.Group(); ui.h.add(c); const u = D2R;
    const back = new T.Mesh(new T.CircleGeometry(.55 * u, 24), flatMat({ color: 0x1e252e, opacity: .8 })), dot = new T.Mesh(new T.CircleGeometry(.32 * u, 24), flatMat({ color: 0xf1f3f5 }));
    back.renderOrder = 1020; dot.renderOrder = 1021; c.add(back, dot);
    ui.r0 = ring(.95 * u, 1.5 * u, 0x1e252e, .75); ui.r0.renderOrder = 1020; ui.r1 = ring(1.05 * u, 1.4 * u, 0x8fb0d3, 1); ui.r1.renderOrder = 1021; c.add(ui.r0, ui.r1);
    ui.low = new T.Group(); ui.low.position.y = -Math.tan(14 * u); c.add(ui.low);
    const lb = new T.Mesh(new T.CircleGeometry(2.25 * u, 48), flatMat({ color: 0x141a22, opacity: .72 })), lt = ring(1.45 * u, 1.95 * u, 0xffffff, .25); ui.r2 = ring(1.45 * u, 1.95 * u, 0x8fb0d3, 1);
    lb.renderOrder = 1022; lt.renderOrder = 1023; ui.r2.renderOrder = 1024; ui.low.add(lb, lt, ui.r2);
    const lc = document.createElement('canvas'); lc.width = 880; lc.height = 186; ui.lc = lc; const lx = new T.CanvasTexture(lc); lx.colorSpace = T.SRGBColorSpace;
    ui.lab = new T.Mesh(new T.PlaneGeometry(880 / 22 * u, 186 / 22 * u), flatMat({ map: lx })); ui.lab.position.y = -6.7 * u; ui.lab.renderOrder = 1023; ui.low.add(ui.lab);
    [back, dot, lb, lt, ui.lab].forEach(m => { m.frustumCulled = false; }); ui.retD = 2.2;
    /* рамка вокруг этажа, на который смотрят (здание подсвечивает сам сайт — кольцом на земле) */
    ui.w = new T.Group(); CT.scene.add(ui.w);
    ui.box = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1)), new T.LineBasicMaterial({ color: 0x2f4a68, transparent: true, opacity: .95, fog: false, depthTest: false })); ui.box.renderOrder = 990; ui.box.visible = false; ui.w.add(ui.box);
    /* крестик для «Удобно глазам?»: стоит далеко, как город, — если картинки сдвинуты не так, он двоится */
    ui.fitX = new T.Group(); ui.fitX.visible = false; ui.g.add(ui.fitX);
    { const a = 2.7 * D2R, t = .2 * D2R, L = [[a * 2, t], [t, a * 2]];
      L.forEach(([w, h]) => { const o = new T.Mesh(new T.PlaneGeometry(w + t * 2.2, h + t * 2.2), flatMat({ color: 0x141a22, opacity: .9 })), m = new T.Mesh(new T.PlaneGeometry(w, h), flatMat({ color: 0xf1f3f5 })); o.renderOrder = 1012; m.renderOrder = 1013; m.position.z = o.position.z = 0; ui.fitX.add(o, m); });
      const r = ring(a * .62, a * .62 + t, 0x8fb0d3, 1); r.renderOrder = 1013; ui.fitX.add(r);
      ui.fitX.traverse(o => { o.frustumCulled = false; }); }
    drawMenu(); padsOn(); signsOn();
  }
  function fitFrame() {
    const p = ui.main, v = !!(p && cur && cur.s === 'fit' && !p.dead); ui.fitX.visible = v; if (!v) return;
    const D = 40, pt = Math.atan(Math.tan(p.pitch) + p.h / 2 / p.d) + 6 * D2R, cp = Math.cos(pt);
    ui.fitX.position.set(-Math.sin(p.yaw) * cp * D, Math.sin(pt) * D, -Math.cos(p.yaw) * cp * D); ui.fitX.rotation.set(pt, p.yaw, 0, 'YXZ'); ui.fitX.scale.setScalar(D);
    ui.fitX.children.forEach(m => { m.material.opacity = (m.material.userData.op || (m.material.userData.op = m.material.opacity)) * Math.min(1, p.a); });
  }
  function dropUI() {
    pillsOff(); signsOff();
    [ui.g, ui.h, ui.w].forEach(g => { if (!g) return; if (g.parent) g.parent.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) { if (m.map) m.map.dispose(); m.dispose(); } }); });
    ui.g = ui.h = ui.w = ui.main = ui.menu = null; cap.p = null; ui.dying = []; ui.side = []; OV = null; PADS = [];
    numbersOff();
    E.rt.forEach((r, i) => { if (r) r.dispose(); E.rt[i] = null; E.mesh[i] && (E.mesh[i].geometry.dispose(), E.mesh[i].material.dispose()); E.mesh[i] = null; }); E.scene = null;
  }

  /* ═══ данные города в виде, удобном для экранов и голоса ═══
     Те же 348 законов и 22 ведомства, что на сайте: сфера сайта — квартал, подсфера — этаж. */
  let LAW = [], TOWERS = [], DIRS = [], TMAP = {};
  function data() {
    if (TOWERS.length) return;
    const D = CT.DATA;
    DIRS = Object.entries(CT.SECTORS).map(([id, s]) => ({ id, name: s.name, color: s.color, towers: [], n: 0 }));
    for (const m of D.ministries) {
      const d = DIRS.find(x => x.id === CT.sectorOf(m.id)), t = { mk: m.id, m: { name: m.name, short: m.short }, dir: d, subs: [], n: 0, risky: 0, warn: 0 };
      t.b = CT.blds.find(b => b.min.id === m.id);
      m.subs.forEach((s, j) => t.subs.push({ id: s.id, name: s.name, laws: s.laws.slice(), n: s.laws.length, j, tower: t, risky: 0, warn: 0 }));
      TOWERS.push(t); TMAP[m.id] = t; if (d) d.towers.push(t);
    }
    for (const l0 of D.laws) {
      const t = TMAP[l0.m], so = t && t.subs.find(x => x.id === l0.s), l = { ...l0, issues: l0.issues || [], fixes: l0.fixes || [] }; l._sub = so || null; LAW[l.id] = l;
      if (!so) continue; t.n++; if (l.risk >= 2) { t.risky++; so.risky++; } else if (l.risk === 1) { t.warn++; so.warn++; }
    }
    DIRS.forEach(d => { d.n = d.towers.reduce((a, t) => a + t.n, 0); });
  }
  const probT = t => t.risky + t.warn;                     /* «проблемных», как на сайте: всё, что не «без замечаний» */
  const probW = n => n ? `проблемных: ${n}` : 'замечаний нет';
  const vedN = n => `${n} ${plural(n, 'ведомство', 'ведомства', 'ведомств')}`, flN = n => `${n} ${plural(n, 'этаж', 'этажа', 'этажей')}`;
  const bldOf = t => t.b || (t.b = CT.blds.find(b => b.min.id === t.mk));

  /* ═══ место в городе: те же уровни и перелёты, что на сайте ═══ */
  const opened = pl => !!(pl && (pl.k === 'in' || pl.k === 'house' && !pl.plain));
  const samePlace = (a, b) => !!(a && b && a.k === b.k && a.d === b.d && a.t === b.t && a.f === b.f && !!a.plain === !!b.plain);
  function fade(cb, v) { if (on && !fadeTo) sfx('swish'); fadeTo = 1; fadeV = v || 3; fadeCb = cb; }
  let FL = null, quick = false;
  function nav(pl, q) {
    P.orb = 0;      /* квартал и здание — всегда спереди, как на сайте: обойти можно уже на месте */
    if (pl.k === 'city') CT.goCity(); else if (pl.k === 'dir') CT.goSector(pl.d.id);
    else if (pl.k === 'house') { CT.goBuilding(pl.t.mk); CT.hideLabels(); }
    else if (pl.k === 'in') { CT.goFloor(pl.t.mk, pl.f); CT.G.goalYaw = CT.G.yaw = 0; numbers(); galBg(); }
    CT.setHover(null); CT.setHi(null); orbFix();
    /* перелёт короче, чем на сайте; если надо развернуться (смотрели сбоку или сзади) — чуть дольше, чтобы поворот был плавным */
    if (CT.flight && CT.flight.d > .05) { const dy = Math.abs(wrapA(CT.flight.b.yaw - CT.flight.a.yaw)); CT.flight.d = FLY_S + .6 * Math.max(0, dy - .5) / Math.PI; if (!q) sfx('fly', CT.flight.d); }
  }
  const FLY_S = 1.15;
  /* город не квадратный: сбоку он длиннее. Чтобы с любой стороны он выглядел как при входе,
     отходим настолько, насколько ближний край стал ближе */
  function extPts() {
    if (!place) return null;
    if (place.k === 'city') return CT.LAYOUT.board;
    if (place.k === 'dir') return place.d.towers.flatMap(t => { const b = bldOf(t), p = b.g.position, r = Math.max(b.w, b.d) / 2; return [[p.x - r, p.z - r], [p.x + r, p.z - r], [p.x - r, p.z + r], [p.x + r, p.z + r]]; });
    if (place.k === 'house' && !place.plain) { const b = bldOf(place.t), p = b.g.position, r = Math.max(b.w, b.d) / 2; return [[p.x - r, p.z - r], [p.x + r, p.z - r], [p.x - r, p.z + r], [p.x + r, p.z + r]]; }
    return null;
  }
  function corrFrame(dt) {
    let want = 0; const pts = P.orb && !P.gal ? extPts() : null;
    if (pts) { const v = CT.view, ext = y => { const sx = Math.sin(y), sz = Math.cos(y); let m = -1e9; for (const q of pts) m = Math.max(m, (q[0] - v.tx) * sx + (q[1] - v.tz) * sz); return m; }; want = Math.max(0, ext(v.yaw) - ext(v.yaw - P.orb)) * 1.25; }
    P.corr = (P.corr || 0) + (want - (P.corr || 0)) * Math.min(1, dt * 3);
  }
  /* ═══ обойти город: смотреть с четырёх сторон ═══
     Сторона запоминается: если смотрели на город сзади, то и в квартал, и к зданию прилетим с той же стороны. */
  const Q4 = Math.PI / 2;
  function orbFix() { const f = CT.flight; if (!f || !P.orb) return; f.b.yaw = f.a.yaw + wrapA(f.b.yaw + P.orb - f.a.yaw); CT.goal.yaw = f.b.yaw; }
  const sideN = () => ((Math.round(P.orb / Q4) % 4) + 4) % 4 + 1;
  const orbOk = () => !!(place && place.k !== 'in' && !ui.modal && !FL && !ui.lifting && !fadeTo && cur && /^(city|dir|house)$/.test(cur.s));
  function orbit(k) {
    if (!place || place.k === 'in') return note('На этаже листы и так вокруг вас');
    if (FL || ui.lifting || fadeTo) return;
    if (ui.modal) back();
    const v = CT.view, to = { tx: v.tx, ty: v.ty, tz: v.tz, pitch: v.pitch, dist: v.dist, yaw: v.yaw + k * Q4 };
    P.orb += k * Q4; P.turn = 0; pillsOff(); ui.box.visible = false;
    const what = place.k === 'city' ? 'Город' : place.k === 'dir' ? 'Квартал' : 'Здание', msg = `${what}: сторона ${sideN()} из 4`;
    if (!C.fly || quick) { fade(() => { CT.fly(to, 1); settle(); arrive(); caption(msg, 2.5); }, 2.4); return; }
    /* по дуге вокруг середины, как будто обходишь макет на столе; край поля зрения притушен, чтобы не укачивало */
    CT.fly(to, Math.abs(k) > 1 ? 1500 : 1150); sfx('fly', Math.abs(k) > 1 ? 1.5 : 1.15); FL = { pl: place, t: 0, orbit: 1 }; caption(msg, 2.2);
  }
  /* ——— метки на земле вокруг города, квартала и здания: посмотрели на метку — перешли на ту сторону, как в игре ———
     Метка стоит там, куда вы попадёте: справа, слева и на дальней стороне. Видна сквозь здания, не мигает. */
  let PADS = [];
  function padTex(k) {
    /* стеклянный кружок со стрелкой и подпись «Сюда» */
    const c = document.createElement('canvas'); c.width = 256; c.height = 300; const g = c.getContext('2d'), cx = 128, cy = 112, R = 88;
    g.beginPath(); g.arc(cx, cy, R, 0, 6.2832); g.fillStyle = 'rgba(20,26,34,.62)'; g.fill();
    const gr = g.createLinearGradient(0, cy - R, 0, cy + R); gr.addColorStop(0, 'rgba(255,255,255,.34)'); gr.addColorStop(.5, 'rgba(255,255,255,.08)'); gr.addColorStop(1, 'rgba(255,255,255,.14)'); g.fillStyle = gr; g.fill();
    g.lineWidth = 6; g.strokeStyle = 'rgba(255,255,255,.85)'; g.stroke();
    g.save(); g.translate(cx, cy); g.strokeStyle = '#ffffff'; g.fillStyle = '#ffffff'; g.lineWidth = 13; g.lineCap = 'round'; g.lineJoin = 'round';
    if (k === 2) { g.beginPath(); g.arc(0, 6, 32, Math.PI * .95, Math.PI * 2.25, false); g.stroke(); g.beginPath(); g.moveTo(-48, 0); g.lineTo(-32, 28); g.lineTo(-10, 4); g.closePath(); g.fill(); }
    else { const s = k; g.beginPath(); g.moveTo(-36 * s, 0); g.lineTo(34 * s, 0); g.stroke(); g.beginPath(); g.moveTo(48 * s, 0); g.lineTo(16 * s, -28); g.lineTo(16 * s, 28); g.closePath(); g.fill(); }
    g.restore();
    g.font = font(46, 600); g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10; g.fillStyle = '#ffffff'; g.fillText('Сюда', cx, 268);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function padsOn() {
    PADS = [-1, 1, 2].map(k => {
      const g = new T.Group(), m = o => new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, ...o });
      const disc = new T.Mesh(new T.CircleGeometry(1, 48), m({ color: 0xffffff, opacity: .16 })), rim = new T.Mesh(new T.RingGeometry(1, 1.12, 48), m({ color: 0xffffff, opacity: .7 }));
      disc.rotation.x = rim.rotation.x = -Math.PI / 2; rim.position.y = .02; disc.renderOrder = rim.renderOrder = 994;
      const sp = new T.Sprite(new T.SpriteMaterial({ map: padTex(k), depthTest: false, depthWrite: false, fog: false, toneMapped: false, transparent: true })); sp.center.set(.5, .12); sp.renderOrder = 996; sp.scale.set(2.6, 3.05, 1); sp.position.y = .5;
      g.add(disc, rim, sp); g.k = k; g.sp = sp; g.disc = disc; g.rim = rim; g.a = 0; g.z = 1; g.visible = false; ui.w.add(g); return g;
    });
  }
  /* насколько далеко от середины ставить метки */
  function padR() {
    if (!place) return 0; const v = CT.view;
    if (place.k === 'city') { let r = 0; for (const p of CT.LAYOUT.board) r = Math.max(r, Math.abs(p[0] - v.tx), Math.abs(p[1] - v.tz)); return r * .86; }
    if (place.k === 'dir') { let r = 0; for (const t of place.d.towers) { const b = bldOf(t); r = Math.max(r, Math.hypot(b.g.position.x - v.tx, b.g.position.z - v.tz) + Math.max(b.w, b.d) / 2); } return r + 6; }
    const b = bldOf(place.t); return Math.max(b.w, b.d) * .62 + 7;
  }
  function padsFrame(dt) {
    if (!PADS.length) return; const ok = orbOk(), v = CT.view, R = ok ? padR() : 0, dh = (P.d || 100) * Math.cos(P.el || .4);
    for (const g of PADS) {
      g.a += ((ok ? 1 : 0) - g.a) * Math.min(1, dt * 5); g.visible = g.a > .02; if (!g.visible) continue;
      /* дальняя — за серединой; боковые — на земле слева и справа впереди, чуть повернуть голову */
      if (g.k === 2) { const yw = v.yaw + Math.PI; g.position.set(v.tx + R * Math.sin(yw), .35, v.tz + R * Math.cos(yw)); }
      else { const a = P.base - g.k * 37 * D2R, r = dh * (place.k === 'house' ? .62 : .78);      /* у здания — ближе, под подписями этажей */ g.position.set(P.x - Math.sin(a) * r, .35, P.z - Math.cos(a) * r); }
      /* в покое метка небольшая; под взглядом плавно вырастает */
      const s = Math.hypot(g.position.x - P.x, g.position.y - P.y, g.position.z - P.z) * Math.tan(2.2 * D2R), hot = G.now && G.now.pad === g.k;
      g.z += ((hot ? 1.7 : 1) - g.z) * Math.min(1, dt * 9);
      g.scale.setScalar(s); g.sp.scale.set(2.6 * g.z, 3.05 * g.z, 1); g.disc.scale.setScalar(.8 + .25 * g.z); g.rim.scale.setScalar(.8 + .25 * g.z);
      g.disc.material.opacity = (.12 + .1 * (g.z - 1)) * g.a; g.sp.material.opacity = (.86 + .14 * (g.z - 1) / .7) * g.a; g.rim.material.opacity = .7 * g.a;
    }
  }
  /* взгляд на метку: и на табличку, и на кружок на земле */
  function padLook(gd) {
    if (!orbOk()) return null; let best = null;
    for (const g of PADS) {
      if (g.a < .6) continue; const s = g.scale.x * Math.max(g.z, 1.45), top = tmpV.set(g.position.x, g.position.y + g.scale.x * (.5 + 3.05 * g.z * .38), g.position.z);      /* ловится легко, даже пока метка маленькая */
      for (const [pt, rad] of [[top, 1.9], [g.position, 1.5]]) { const d = pt.clone().sub(new T.Vector3(P.x, P.y, P.z)), dist = d.length(), a = d.normalize().angleTo(gd), lim = Math.atan(s * rad / dist);
        if (a < lim && (!best || a < best.a)) best = { a, g, dist }; }
    }
    if (!best) return null; const k = best.g.k, what = place.k === 'city' ? 'город' : place.k === 'dir' ? 'квартал' : 'здание', n = ((sideN() - 1 + (k === 2 ? 2 : k)) % 4 + 4) % 4 + 1;
    return { key: 'p:' + k, pad: k, rep: 1, label: k === 2 ? `Обойти на ту сторону` : k < 0 ? 'Обойти слева' : 'Обойти справа', sub: `Посмотреть на ${what} со стороны ${n} из 4`, subc: COL.sub, go: () => orbit(k), wd: best.dist };
  }

  /* досмотреть перелёт сайта сразу: для «без полёта» и для входа в очки */
  function settle() { for (let i = 0; i < 44 && (CT.flight || i < 6); i++) CT.step(.05); }
  function floorView(t, f) {
    const b = bldOf(t), g = new T.Vector3(b.bx, b.fy(f, 1) + b.fh / 2, b.bz); b.g.localToWorld(g);
    return { tx: g.x, ty: g.y, tz: g.z, yaw: b.g.rotation.y + .42 + P.orb, pitch: 20 * D2R, dist: 66 };
  }
  function setPlace(pl, now) {
    if (samePlace(place, pl)) return; const was = place; place = pl; FL = null; pillsOff(); ui.box.visible = false;
    const q = now || quick || !C.fly;
    const go = () => { P.turn = 0; P.zoom = 1; nav(pl, q || pl.k === 'in'); if (q || pl.k === 'in') settle(); arrive(); };
    if (now) { go(); return; }
    if (pl.k === 'in') {
      if (was && was.k === 'in' && was.t === pl.t) return fade(go, 2.4);                 /* соседний этаж того же здания */
      /* в этаж — подлетаем к нему так же, как потом улетим обратно, и шторка открывает галерею */
      if (!q && !CT.G.on && CT.S0.level === 'building' && CT.S0.b && CT.S0.b.min.id === pl.t.mk) { P.turn = 0; P.zoom = 1; CT.fly(floorView(pl.t, pl.f), FLY_S * 1000); sfx('fly', FLY_S); FL = { pl, t: 0, then: () => fade(go, 4) }; return; }
      return fade(go, 2.4);
    }
    if (CT.G.on || q) return fade(() => { P.turn = 0; P.zoom = 1; nav(pl, q); if (q) { settle(); arrive(); } else FL = { pl, t: 0 }; }, 2.4);
    P.turn = 0; P.zoom = 1; nav(pl); FL = { pl, t: 0 };
  }
  /* прилетели: подписи этажей у здания, номера листов, плашка с названием */
  function arrive() {
    const was = FL; FL = null; pillsOn(); if (was && was.orbit) ui.mv = 0;
    /* плашка над галереей встаёт по высоте листов, когда галерея уже построена */
    if (ui.main && ui.main.low && place && place.k === 'in') { pose(); ui.main.bot = plaqueBot({ hall: 1 }); ui.main.pitch = Math.atan(Math.tan(ui.main.bot) + ui.main.h / 2 / ui.main.d); put(ui.main); }
    if (cur) sides();
    G.calm = 2.5; G.off = null; G.offT = 0;
  }
  function flyFrame(dt) {
    if (!FL) return; FL.t += dt;
    if (!CT.flight && FL.t > .12) { const th = FL.then; FL = null; if (th) { FL = { pl: place, t: 0, wait: 1 }; th(); } else { sfx('land'); arrive(); } }
  }
  function skipFlight() { if (!FL) return; if (FL.wait) return; settle(); flyFrame(1); }

  /* ——— подписи этажей у раскрытого здания: как на сайте, столбиком справа ——— */
  function pillsOff() { (ui.pills || []).forEach(p => { p.dead = true; if (ui.dying) ui.dying.push(p); }); ui.pills = []; }
  function pillsOn() {
    pillsOff(); if (!place || place.k !== 'house' || !ui.g) return;
    pose(); const t = place.t, b = bldOf(t), v = new T.Vector3(), yp = [];
    const dirOf = p => { v.copy(p).sub(new T.Vector3(P.x, P.y, P.z)).applyAxisAngle(YA, -P.base).normalize(); return { yaw: Math.atan2(-v.x, -v.z), pitch: Math.asin(clamp(v.y, -1, 1)) }; };
    let right = 9;
    t.subs.forEach((so, i) => {
      const F = b.floors[i].F, y = b.fy(i) + b.fh / 2; let best = null;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const a = dirOf(b.g.localToWorld(new T.Vector3(F.x + sx * F.w / 2, y, F.z + sz * F.d / 2))); if (!best || a.yaw < best.yaw) best = a; }
      right = Math.min(right, best.yaw); yp.push(dirOf(b.g.localToWorld(new T.Vector3(F.x, y, F.z))).pitch);
    });
    const d = 2.2, n = t.subs.length, ps = t.subs.map((so, i) => {
      const ls = so.laws.map(id => LAW[id]), pr = ls.filter(l => l.risk > 0).length;
      return panel({ w: 580, pad: 10, order: 1009, glass: 'lab', b: [{ k: 'line', t: so.name, s: 31, w: 600, max: 2 }, { k: 'line', t: `Этаж ${i + 1}. ${zak(ls.length)}, ${pr ? pr + ' ' + plural(pr, 'проблемный', 'проблемных', 'проблемных') : 'без замечаний'}`, s: 27, fit: 22, c: pr ? COL.r[3] : COL.sub, max: 1 }] }, 0, 0, d);
    });
    const half = ps[0].w / 2 / d, yaw = right - 2.5 * D2R - Math.atan(half);
    /* снизу вверх, без наложений; если столбик выше поля зрения — сдвигаем вниз целиком */
    const ang = p => Math.atan(p.h / d) + .7 * D2R; let top = -1e9;
    ps.forEach((p, i) => { const want = yp[i]; p.pitch = Math.max(want, top + ang(p) / 2 + (i ? ang(ps[i - 1]) / 2 : 0)); top = p.pitch; });
    /* столбик не заходит на плашку с названием здания */
    const lim = (ui.main && ui.main.low && ui.main.bot != null ? ui.main.bot : 12 * D2R) - 2 * D2R - ang(ps[n - 1]) / 2, over = ps[n - 1].pitch - lim; if (over > 0) ps.forEach(p => { p.pitch -= over; });
    ps.forEach((p, i) => { p.yaw = yaw; put(p); p.hits = [{ x: 0, y: 0, w: p.L.W, h: p.L.H, b: { id: 'f' + i, t: t.subs[i].name, f: i, go: () => openFloor(t, i), tip: '' } }]; p.pill = 1; });
    ui.pills = ps;
  }
  /* ——— номера листов на этаже: те же, что в голосе («лист номер 5») ——— */
  let NUMS = [];
  function numbersOff() { NUMS.forEach(m => { if (m.parent) m.parent.remove(m); m.geometry.dispose(); if (m.material.map) m.material.map.dispose(); m.material.dispose(); }); NUMS = []; }
  function numbers() {
    numbersOff(); if (!CT.G.on) return;
    CT.G.sheets.forEach((s, i) => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), tx = String(i + 1);
      g.beginPath(); g.arc(64, 64, 60, 0, 6.2832); g.fillStyle = '#23272d'; g.fill(); g.lineWidth = 6; g.strokeStyle = '#ffffff'; g.stroke();
      g.font = font(tx.length > 1 ? 58 : 66, 600); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.fillText(tx, 64, tx.length > 1 ? 84 : 87);
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
      const m = new T.Mesh(new T.CircleGeometry(.25, 40), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
      m.position.set(-1.72 / 2 + .06, 2.44 / 2 - .02, .04); m.renderOrder = 6; s.g.add(m); NUMS.push(m);
    });
  }
  /* верх галереи — над ним ставим плашку с названием этажа */
  const galTop = () => { const G = CT.G; let y = 0; G.sheets.forEach(s => { y = Math.max(y, s.y + 2.44 / 2); }); return Math.atan(y / (G.R + P.z - .4)); };

  /* ——— день и ночь — та же кнопка, что на сайте ——— */
  function setDay(day) {
    if (day !== CT.dark) return note(day ? 'Уже день' : 'Уже вечер'); if (FL || ui.lifting) return;
    fade(() => { CT.setTheme(!day, true); galBg(); if (cur.s === 'eyes') show(cur, 'same'); note(day ? 'День' : 'Вечер'); }, 2.5);
  }

  /* соседи: слева и справа — соседний квартал, здание или этаж */
  const secC = d => { const l = CT.LAYOUT.lab[d.id]; return { x: l[0], z: l[1] }; };
  const rxOf = c => c.x * Math.cos(P.base) - c.z * Math.sin(P.base);
  const ring5 = () => DIRS.slice().sort((a, b) => { const p = secC(a), q = secC(b); return Math.atan2(p.x, p.z) - Math.atan2(q.x, q.z); });
  function nextDir(d, k) { const a = ring5(), i = a.indexOf(d); return a[(i + k + a.length) % a.length]; }
  function neighbours() {
    if (!place) return []; let a;
    if (place.k === 'in') return [place.f > 0 ? { side: -1, f: place.f - 1 } : null, place.f < place.t.subs.length - 1 ? { side: 1, f: place.f + 1 } : null].filter(Boolean);
    const cOf = x => x.t ? bldOf(x.t).g.position : secC(x.d);
    if (place.k === 'dir') a = [{ d: nextDir(place.d, -1) }, { d: nextDir(place.d, 1) }];
    else if (place.k === 'house' && !place.plain) {
      const t = place.t, ts = t.dir.towers.slice().sort((x, y) => rxOf(bldOf(x).g.position) - rxOf(bldOf(y).g.position)), i = ts.indexOf(t);
      a = [i > 0 ? { t: ts[i - 1] } : { d: nextDir(t.dir, -1) }, i < ts.length - 1 ? { t: ts[i + 1] } : { d: nextDir(t.dir, 1) }];
      if (a[0].d && a[1].d && a[0].d === a[1].d) a.pop();
    } else return [];
    if (a.length > 1 && rxOf(cOf(a[0])) > rxOf(cOf(a[1]))) a.reverse(); a.forEach((x, i) => { x.side = i ? 1 : -1; }); return a;
  }
  const goNb = n => n.f != null ? openFloor(place.t, n.f) : n.t ? openHouse(n.t) : show({ s: 'dir', d: n.d });
  function sideGo(k) { const a = neighbours(); if (!a.length) { const t = G.now && G.now.t; return t ? openHouse(t) : show({ s: 'dir', d: DIRS[0] }); } goNb(a.find(x => x.side === k) || a[0]); }
  function sides() {
    ui.side.forEach(p => { p.dead = true; ui.dying.push(p); }); ui.side = []; if (!ui.main || !ui.main.low || ui.modal || FL || ui.lifting || !cur || !/^(dir|house|in)$/.test(cur.s)) return;
    neighbours().forEach(n => {
      const nm = n.f != null ? place.t.subs[n.f].name : n.t ? n.t.m.short : n.d.name, go = () => goNb(n), zs = (z => { while (z > 28 && (meas.font = font(z, 600), nm.split(/\s+/).some(x => meas.measureText(x).width > 310 - PAD * 2))) z--; return z; })(35);
      const p = panel({ w: 310, pad: 16, order: 1009, b: [{ k: 'line', t: nm, s: zs, w: 600, max: 4 }, { k: 'line', t: n.f != null ? (n.side < 0 ? `▼ этаж ${n.f + 1}` : `этаж ${n.f + 1} ▲`) : n.side < 0 ? (n.t ? '‹ здание' : '‹ квартал') : (n.t ? 'здание ›' : 'квартал ›'), s: 33, c: COL.sub }] }, 0, 0, ui.main.d);
      p.off = -n.side * (Math.atan(ui.main.w / 2 / ui.main.d) + Math.atan(p.w / 2 / p.d) + 3.5 * D2R); p.yaw = ui.main.yaw + p.off; p.pitch = Math.atan(Math.tan(ui.main.bot) + p.h / 2 / p.d); put(p);
      p.hits = [{ x: 0, y: 0, w: p.L.W, h: p.L.H, b: { id: n.side < 0 ? 'left' : 'right', t: nm, go, tip: n.f != null ? 'Соседний этаж' : n.t ? 'Перелететь к этому зданию' : 'Перелететь в этот квартал' } }]; ui.side.push(p);
    });
  }

  /* ——— выноски, как на новом сайте: код ведомства у здания и название квартала у края города ———
     Точка на земле, тонкая линия вверх и подпись. Размер постоянный для глаза, за зданиями прячется (как на сайте).
     Кнопка сайта «Подписи» действует и здесь */
  const SG = { g: null, codes: [], secs: [], dark: null, on: 0 };
  function signTex(lines, sec) {
    const dark = CT.dark, ink = dark ? '#eceef1' : '#23272d', mut = dark ? '#a7aeb8' : '#626871', halo = dark ? 'rgba(22,26,33,.95)' : 'rgba(250,250,248,.95)';
    const c = document.createElement('canvas'), g = c.getContext('2d'), F = [[sec ? 34 : 46, 600, sec ? .09 : .05, ink], [30, 400, 0, mut]];
    const wOf = (t, f) => { g.font = font(f[0], f[1]); let w = 0; for (const ch of t) w += g.measureText(ch).width + f[0] * f[2]; return w; };
    const W = Math.ceil(Math.max(...lines.map((t, i) => wOf(t, F[i])))) + 40, H = sec ? 112 : 76; c.width = W; c.height = H;
    let y = sec ? 44 : 54;
    lines.forEach((t, i) => { const f = F[i]; g.font = font(f[0], f[1]); g.lineJoin = 'round'; let x = 16;
      for (const ch of t) { g.lineWidth = 9; g.strokeStyle = halo; g.strokeText(ch, x, y); g.fillStyle = f[3]; g.fillText(ch, x, y); x += g.measureText(ch).width + f[0] * f[2]; } y += 46; });
    if (!sec) { g.fillStyle = ink; g.globalAlpha = .62; g.fillRect(0, H - 5, W, 2.5); }
    const tx = new T.CanvasTexture(c); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 4; return { tx, a: W / H };
  }
  function signsOff() { if (SG.g) { SG.g.parent && SG.g.parent.remove(SG.g); SG.g.traverse(o => { if (o.material) { o.material.map && o.material.map.dispose(); o.material.dispose(); } if (o.geometry) o.geometry.dispose(); }); } SG.g = null; SG.codes = []; SG.secs = []; }
  function signsOn() {
    signsOff(); const S = CT.SIGN; if (!S || !S.list) return; SG.g = new T.Group(); SG.g.renderOrder = 980; CT.scene.add(SG.g); SG.dark = CT.dark;
    const mk = (lines, sec, col) => {
      const t = signTex(lines, sec), sp = new T.Sprite(new T.SpriteMaterial({ map: t.tx, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
      sp.center.set(sec ? .04 : 0, 0); sp.renderOrder = 982; sp.a = t.a; sp.lines = lines; sp.sec = sec;
      const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(6), 3));
      const ln = new T.Line(lg, new T.LineBasicMaterial({ color: col || (CT.dark ? '#eceef1' : '#23272d'), transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); ln.renderOrder = 981; ln.frustumCulled = false;
      const dot = new T.Mesh(new T.RingGeometry(.55, 1, 20).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: col || (CT.dark ? '#eceef1' : '#23272d'), transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, side: T.DoubleSide })); dot.renderOrder = 981;
      SG.g.add(sp, ln, dot); return { sp, ln, dot, o: 0 };
    };
    for (const s of S.list) SG.codes.push({ ...mk([s.t], 0), s });
    for (const q of S.q || []) { const d = CT.SECTORS[q.k], n = CT.DATA.laws.filter(l => CT.sectorOf(l.m) === q.k).length; SG.secs.push({ ...mk([d.name.toUpperCase(), zak(n)], 1, d.color), q }); }
  }
  const _sa = { x: 0, z: 0 };
  function signsFrame(dt) {
    if (!SG.g) return; if (SG.dark !== CT.dark) return signsOn();
    const S0 = CT.S0, lv = (S0.level === 'city' || S0.level === 'sector') && !S0.spot && !P.gal && !(place && (place.k === 'house' || place.k === 'in')), want = lv && (keep ? keep.sig !== false : true) ? 1 : 0;
    SG.on += (want - SG.on) * Math.min(1, dt * 5); SG.g.visible = SG.on > .01; if (!SG.g.visible) return;
    const eye = new T.Vector3(P.x, P.y, P.z), A = new T.Vector3(), put3 = (it, x, z, up, hDeg, op) => {
      A.set(x, .32, z); const d = A.distanceTo(eye), hh = d * Math.tan(hDeg * D2R), L = d * Math.tan(up * D2R);
      it.sp.position.set(x, .32 + L, z); it.sp.scale.set(hh * it.sp.a, hh, 1);
      const p = it.ln.geometry.attributes.position; p.setXYZ(0, x, .32, z); p.setXYZ(1, x, .32 + L, z); p.needsUpdate = true;
      it.dot.position.set(x, .34, z); it.dot.scale.setScalar(d * Math.tan(.32 * D2R));
      it.o += (op - it.o) * Math.min(1, dt * 8); const o = it.o * SG.on; it.sp.material.opacity = o; it.ln.material.opacity = o * .62; it.dot.material.opacity = o; it.sp.visible = it.ln.visible = it.dot.visible = o > .01;
    };
    const SX = CT.SIGNX || {};
    for (const it of SG.codes) {
      const s = it.s, b = s.b, r = b.g.rotation.y, Sd = s.side, hz = Sd % 2 ? b.w / 2 : b.d / 2, an = r + Sd * Math.PI / 2, off = Sd === 0 ? (SX[b.id] || 0) : 0;
      _sa.x = b.g.position.x + Math.sin(an) * hz + Math.cos(an) * off; _sa.z = b.g.position.z + Math.cos(an) * hz - Math.sin(an) * off;
      put3(it, _sa.x, _sa.z, 1.6, 2.5, s.f * s.v * (1 - b.sink) * (1 - .75 * CT.DIM[b.sec].value));
    }
    for (const it of SG.secs) { const q = it.q; put3(it, q.x, q.z, 2.6, 5.2, S0.level === 'city' && q.k !== S0.sec ? 1 - .7 * CT.DIM[q.k].value : 0); }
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
    if (s.s === 'filters' && how !== 'back' && how !== 'same') fltDir = place && place.k === 'dir' ? place.d.id : place && place.t ? place.t.dir.id : null;      /* фильтры открываются на той сфере, где вы стоите */
    stopTell(); if (pl) setPlace(pl, pl.k === 'city' && !place);
    if (ui.main) { ui.main.dead = true; ui.dying.push(ui.main); ui.main = null; } ui.side.forEach(p => { p.dead = true; ui.dying.push(p); }); ui.side = [];
    ui.modal = false;
    if (v.b) {
      const hy = H.q ? H.yaw : 0, y = how === 'same' && ui.yaw != null ? ui.yaw : v.low ? 0 : hy; ui.yaw = y; ui.modal = !v.low;
      ui.main = panel(v.low && s.s !== 'guide' ? { b: v.b, w: v.w || 680, pad: 20 } : { b: v.b }, y, (v.low ? 16 : 4) * D2R, NEARD[C.near]);
      if (v.low && s.s !== 'guide') { ui.main.d *= 1.1; put(ui.main); }            /* плашка района и дома — вспомогательная, поэтому меньше карточек */
      if (how === 'same') ui.main.a = .6;
      /* очень высокую карточку отодвигаем, чтобы не задирать голову: вся она помещается в 46° */
      const far = ui.main.h / 2 / Math.tan(23 * D2R); if (far > ui.main.d) { ui.main.d = far; put(ui.main); }
      /* плашку с названием ставим над тем, что видно, — как заголовок сайта; она не заслоняет здания и листы */
      if (v.low) { ui.main.bot = plaqueBot(v); ui.main.pitch = Math.atan(Math.tan(ui.main.bot) + ui.main.h / 2 / ui.main.d); put(ui.main); }
    }
    if (ui.main && v.fit) { ui.main.pitch = -9 * D2R; put(ui.main); }      /* карточка пониже — крестик над ней на уровне глаз */
    if (ui.main) ui.main.low = !!v.low;
    caption(FL ? flyName(FL.pl) : v.cap || '', FL ? 1.6 : v.cap ? 6 : 0); sides();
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
  const flyName = pl => pl.k === 'in' ? pl.t.subs[pl.f].name : pl.t ? pl.t.m.short : pl.d ? pl.d.name : 'Главная';
  /* нижний край плашки: над кварталом и зданием — чуть выше взгляда, в галерее — над верхним рядом листов */
  const plaqueBot = v => v.hall && CT.G.on && place && place.k === 'in' ? galTop() + 3 * D2R : (v.hall ? 21 : 12) * D2R;
  function home() { hist = []; cur = null; list = null; show({ s: 'city' }); hist = []; }
  const B = (id, t, go, o) => ({ id, t, go, ...(o || {}) });
  const bk = o => B('back', 'Назад', back, o);

  const FLT = {
    bad: { n: 'Проблемные законы', f: l => l.risk > 0 }, '3': { n: 'Требуют проверки', f: l => l.risk === 3 }, '2': { n: 'Есть замечания', f: l => l.risk === 2 }, '1': { n: 'Есть смежные акты', f: l => l.risk === 1 }, red: { n: 'Замечания и проверка', f: l => l.risk >= 2 },
    overlap: { n: 'Коллизии норм', f: l => (l.issues || []).some(i => i.kind === 'overlap') }, dup: { n: 'Дубли и похожие', f: l => (l.issues || []).some(i => i.kind === 'dup' || i.kind === 'template') },
    old: { n: 'Заменены или утратили силу', f: l => (l.issues || []).some(i => /replaced|repealed/.test(i.kind)) || l.st === 'repealed' }, '0': { n: 'Без замечаний', f: l => l.risk === 0 }, all: { n: 'Все законы', f: () => true },
    once: { n: 'Разовые, уже сработали', f: l => (l.issues || []).some(i => i.kind === 'onetime') }, doubt: { n: 'Статус под вопросом', f: l => (l.issues || []).some(i => i.kind === 'probable') },
  };
  const inDir = (l, d) => !d || (l._sub && l._sub.tower.dir.id === d);
  /* Связь держится: сфера → ведомство → подсфера → закон. Что открыто, в том и ищем, пока не сказано «везде» */
  const subById = id => { for (const t of TOWERS) { const x = t.subs.find(z => z.id === id); if (x) return x; } return null; };
  function scope() {
    if (!cur || !place || cur.s === 'city') return {}; if (cur.s === 'list' && cur.l.sc) return cur.l.sc; if (cur.s === 'filters') return fltDir ? { d: fltDir } : {};
    return law != null && /^(law|more)$/.test(cur.s) ? { so: LAW[law]._sub.id } : place.k === 'in' ? { so: place.t.subs[place.f].id } : place.k === 'house' ? { m: place.t.mk } : place.k === 'dir' ? { d: place.d.id } : {};
  }
  /* подняться до названного уровня: «все НПА этой сферы» можно сказать и стоя на этаже */
  function scopeAt(lv) {
    const z = scope(); if (!lv) return z; const so = z.so && subById(z.so), t = so ? so.tower : z.m ? TMAP[z.m] : null;
    return lv === 'so' ? z : lv === 'm' ? (t ? { m: t.mk } : z) : t ? { d: t.dir.id } : z;
  }
  const scoped = i => i.m || i.d || i.so || i.q || i.wide ? i : { ...i, ...scopeAt(i.lv) };
  function filterList(f, m, d, q, so) {
    const i = { act: 'filter', f, m, d: d || (m || q || so || cur.s !== 'filters' ? null : fltDir), q, so }; let r = pick3(i); V.q = i;
    if (!r.ids.length && f === '3') { i.f = f = 'bad'; r = pick3(i); }
    const t = (FLT[f] || FLT.all).n + (r.where ? ' · ' + r.where : '');
    if (!r.ids.length) { const all = q ? pick3({ ...i, f: 'all' }) : null; if (all && all.ids.length) { openList(all.ids, `По теме ${all.where} таких нет`, false); list.note = 'Показываю все'; return show(cur, 'same'); } return note(`${t}: ничего нет`); }
    openList(r.ids, t, f !== 'all'); list.sc = { m: i.m || undefined, d: i.d || undefined, so: i.so || undefined }; if (!i.m && !i.d && !i.so) list.sc = null;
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
    city: ['Зачем этот город', 'Это 348 законов Казахстана. Здание — ведомство, этаж — подсфера, окно и лист — закон. Красные окна сразу показывают, где законы устарели или повторяются.'],
    red: ['Красное окно', 'К закону есть замечания или его пора проверить: заменён, утратил силу, записан дважды, срок вышел.', 'Показать такие', () => filterList('red')],
    orange: ['Оранжевое окно', 'У закона есть смежные акты: законы на близкую тему, которые лучше читать вместе.', 'Показать такие', () => filterList('1')],
    white: ['Светлое окно', 'По названию замечаний нет. Сам текст закона ещё не проверялся.', 'Показать такие', () => filterList('0')],
    window: ['Окно — это закон', 'Красное — замечания или проверка. Оранжевое — смежные акты. Светлое — замечаний нет. На этаже законы лежат листами.'],
    pre: ['Почему «предварительно»', 'Выводы сделал ИИ по названиям законов, без текста. Точный статус нужно сверить в «Әділет».'],
    source: ['Откуда данные', '348 названий из открытого перечня «Әділет». Связи и замечания нашёл ИИ, их нужно проверять.'],
    coll: ['Что такое коллизия', PLAIN.overlap, 'Показать коллизии', () => filterList('overlap')],
    dup: ['Что такое дубль', 'Закон записан дважды или почти повторяет другой. Такие можно объединить.', 'Показать дубли', () => filterList('dup')],
    replaced: ['Заменён новым актом', PLAIN.replaced, 'Показать такие', () => filterList('old')],
    repealed: ['Утратил силу', PLAIN.repealed, 'Показать такие', () => filterList('old')],
    related: ['Смежный закон', PLAIN.related], onetime: ['Разовый закон', PLAIN.onetime, 'Показать такие', () => filterList('once')],
    probable: ['Статус под вопросом', PLAIN.probable, 'Показать такие', () => filterList('doubt')],
    out: ['Вне министерств', 'Президент, Парламент, суды, прокуратура, КНБ, Нацбанк. Они не министерства, поэтому собраны в отдельное здание.', 'Открыть здание', () => openHouse(TMAP.GOS)],
    number: ['Табличка у здания', 'Шильдик с кодом ведомства, как на сайте. Посмотрите на здание — внизу появится, сколько в нём законов и сколько проблемных.'],
    ring: ['Кружок', 'Пока вы держите взгляд, кружок заполняется. Заполнился — открылось. Отвели взгляд — отменилось.'],
    height: ['Этажи здания', 'Сколько у ведомства подсфер, столько у здания этажей.', 'Больше всего законов', () => run({ act: 'rank', obj: 'min', by: 'n', ord: 'max' })],
    floor: ['Этажи', 'Каждый этаж — подсфера ведомства. Например, у МВД свои этажи у полиции и у миграции. Посмотрите на этаж, и его законы встанут листами.'],
    road: ['Цвет квартала', 'Цвет — это сфера: экономика, социальная сфера, инфраструктура, безопасность, государство и право.'],
    house: ['Здание — это ведомство', 'Посмотрите на здание — оно раскроется по этажам, как на сайте. Этаж — подсфера.'],
    dir: ['Квартал — это сфера', 'Город разделён на пять кварталов. В каждом стоят здания ведомств этой сферы.'],
  };
  const lawsOf = t => t.subs.flatMap(x => x.laws), num = (ids, f) => ids.filter(id => FLT[f].f(LAW[id])).length;
  const bar3 = (ids, sm) => { const a = num(ids, 'red'), b = num(ids, '1'); return { k: 'bar', v: [a, b, ids.length - a - b], sm }; };
  const say3 = ids => { const p = num(ids, 'bad'); return p ? `Проблемных ${p}` : `Без замечаний ${ids.length}`; };
  const card = a => show({ s: 'ans', a });
  const ALLIDS = () => LAW.filter(l => l._sub).map(l => l.id);

  function rank(i) {
    V.q = i; const max = i.ord !== 'min', f = i.f, B1 = (x) => ({ r3: num(x.ids, 'red'), r2: num(x.ids, '1'), n: x.ids.length });
    if (i.obj === 'law') {
      const sc = id => LAW[id].risk * 10 + (LAW[id].issues || []).length, ids = ALLIDS().filter(id => (!i.m || LAW[id].m === i.m) && (!i.d || LAW[id]._sub.tower.dir.id === i.d) && (!i.so || LAW[id]._sub.id === i.so)).filter(id => max ? LAW[id].risk > 0 : LAW[id].risk === 0).sort((a, b) => max ? sc(b) - sc(a) : a - b);
      const w = i.so ? subById(i.so).name : i.m ? TMAP[i.m].m.short : i.d ? DIRS.find(d => d.id === i.d).name : '';
      if (!ids.length) return note((w ? w + ': ' : '') + (max ? 'замечаний нет' : 'законов без замечаний нет')); return openList(ids, (max ? 'Самые проблемные законы' : 'Законы без замечаний') + (w ? ' · ' + w : ''), true);
    }
    let a = (i.obj === 'dir' ? DIRS.map(d => ({ nm: d.name, ids: d.towers.flatMap(lawsOf), go: () => show({ s: 'dir', d }) })) : TOWERS.filter(t => !i.d || t.dir.id === i.d).map(t => ({ nm: t.m.short, ids: lawsOf(t), go: () => openHouse(t) }))).map(x => ({ ...x, ...B1(x), fv: f ? num(x.ids, f) : 0 }));
    const val = x => i.by === 'n' ? [x.n_] : i.by === 'f' ? [x.fv] : i.by === 'share' ? [(x.r3 + x.r2) / x.ids.length, x.r3] : [x.r3 + x.r2, x.r3]; a.forEach(x => { x.n_ = x.ids.length; });
    a.sort((x, y) => { const p = val(x), q = val(y); for (let k = 0; k < p.length; k++) if (p[k] !== q[k]) return (q[k] - p[k]) * (max ? 1 : -1); return y.n_ - x.n_; });
    const clean = a.filter(x => !x.r3 && !x.r2).length, pct = x => Math.round((x.r3 + x.r2) / x.ids.length * 100);
    const vt = x => i.by === 'n' ? zak(x.n_) : i.by === 'f' ? `${x.fv} из ${x.n_}` : i.by === 'share' ? pct(x) + '%' : x.r3 + x.r2 ? `проблемных ${x.r3 + x.r2} из ${x.n_}` : 'замечаний нет';
    const T1 = i.by === 'n' ? (max ? 'Больше всего законов' : 'Меньше всего законов') : i.by === 'f' ? (max ? 'Больше всего: ' : 'Меньше всего: ') + FLT[f].n.toLowerCase() : i.by === 'share' ? (max ? 'Самая большая доля проблем' : 'Самая малая доля проблем') : max ? 'Больше всего проблем' : 'Меньше всего проблем';
    const ln = i.by === 'bad' ? (max ? 'Сколько проблемных законов' : clean > 1 ? `Без замечаний: ${clean}` : 'Сколько проблемных законов') : i.by === 'share' ? 'Какая часть законов проблемная' : null;
    card({ title: T1, lines: ln ? [ln] : [], rows: a.slice(0, 4).map(x => ({ t: `${x.nm} · ${vt(x)}`, r: i.by === 'n' ? null : x.r3 ? 3 : x.r2 ? 1 : 0, go: x.go })), btns: [B('inv', 'Наоборот', () => rank({ ...i, ord: max ? 'min' : 'max' }), { tip: 'Показать другой конец списка' })], say: `${T1}: ${a[0].nm}, ${vt(a[0])}` });
    if (max && i.by === 'bad' && i.obj !== 'dir') V.top = TOWERS.find(t => t.m.short === a[0].nm);
  }
  function countQ(i) {
    V.q = i; if (i.obj === 'min') return card({ title: `${TOWERS.length} ${plural(TOWERS.length, 'здание', 'здания', 'зданий')}`, lines: ['21 министерство и одно здание для Президента, Парламента, судов и других органов.'], btns: [B('mins', 'Показать', () => show({ s: 'mins', p: 0 }))], say: `${TOWERS.length} ${plural(TOWERS.length, 'здание', 'здания', 'зданий')}. 21 министерство и одно здание для Президента, Парламента, судов и других органов` });
    if (i.obj === 'dir') return card({ title: `${DIRS.length} кварталов`, lines: [DIRS.map(d => d.name).join(', ') + '.'], say: `${DIRS.length} кварталов` });
    const r = pick3(i), w = r.where; card({ title: zak(r.ids.length), lines: [FLT[i.f].n + (w ? ' · ' + w : '')], bar: i.f === 'all' && r.ids.length ? bar3(r.ids) : null, btns: r.ids.length ? [B('go', 'Показать', () => filterList(i.f, i.m, i.d, i.q, i.so), { pri: 1 })] : [], say: `${zak(r.ids.length)}. ${FLT[i.f].n}${w ? ', ' + w : ''}` });
  }
  /* законы по состоянию, ведомству, сфере и теме — в любом сочетании */
  function pick3(i) {
    const F = FLT[i.f] || FLT.all; let ids = ALLIDS().filter(id => F.f(LAW[id]) && (!i.m || LAW[id].m === i.m) && (!i.d || LAW[id]._sub.tower.dir.id === i.d) && (!i.so || LAW[id]._sub.id === i.so)), w = [];
    if (i.q) { const s = VRVoice.search(LAW, i.q).map(x => x.id); ids = s.filter(id => ids.includes(id)); w.push('«' + cut(i.q, 4) + '»'); }
    else if (i.f === 'bad' || i.f === '3' || i.f === 'red') ids.sort((a, b) => LAW[b].risk - LAW[a].risk || a - b);
    if (i.m) w.push(TMAP[i.m].m.short); if (i.d) w.push(DIRS.find(d => d.id === i.d).name); if (i.so) w.push(subById(i.so).name); return { ids, where: w.join(' · ') };
  }
  function compare(ids) {
    const ts = ids.map(k => TMAP[k]).filter(Boolean); if (ts.length < 2) return note('Назовите два ведомства: «сравни Минюст и МВД»');
    const r = ts.map(t => ({ t, ids: lawsOf(t), a: probT(t), b: t.risky })).sort((x, y) => y.a - x.a || y.b - x.b), eq = r[0].a === r[1].a && r[0].b === r[1].b, T1 = eq ? 'Проблем поровну' : `Проблем больше: ${r[0].t.m.short}`;
    card({ title: T1, blocks: r.flatMap(x => [{ k: 'line', t: `${x.t.m.short} · ${zak(x.ids.length)}`, w: 600, max: 1 }, bar3(x.ids), { k: 'gap', h: 14 }]), btns: r.slice(0, 2).map((x, k) => B('c' + k, x.t.m.short, () => openHouse(x.t))), say: T1 });
  }
  function reasons(ids) { return ['old', 'dup', 'overlap', 'once', 'doubt'].map(f => ({ f, n: num(ids, f) })).filter(x => x.n).sort((a, b) => b.n - a.n); }
  function topSucc(ids) { const c = {}; ids.forEach(id => { const s = LAW[id].succ; if (s) c[s] = (c[s] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0] || null; }
  function minWhy(mk) {
    const t = TMAP[mk] || V.top || TOWERS.slice().sort((a, b) => b.risky - a.risky)[0], ids = lawsOf(t), rs = reasons(ids), sc = topSucc(ids);
    if (!rs.length) return card({ place: t, kick: t.m.short, title: 'Здесь порядок', lines: ['Замечаний по названиям законов нет.'], say: 'Здесь порядок. Замечаний по названиям законов нет' });
    const ln = `Главная причина: ${WHYN[rs[0].f]} — ${rs[0].n} из ${ids.length}.`;
    card({ place: t, kick: t.m.short, title: 'Откуда здесь проблемы', lines: [ln, sc && sc[1] > 2 ? `«${sc[0]}» один заменил сразу ${sc[1]}.` : null], rows: rs.slice(0, 3).map(x => ({ t: `${FLT[x.f].n} · ${x.n}`, one: 1, go: () => filterList(x.f, t.mk) })), say: ln.replace(/ —/, ',') });
  }
  function first(m, d, so) {
    const ids = pick3({ f: 'all', m, d, so }).ids, A = [['old', 'Убрать заменённые'], ['dup', 'Объединить похожие'], ['once', 'Убрать разовые'], ['overlap', 'Развести коллизии'], ['doubt', 'Уточнить статус']].map(([f, t]) => ({ f, t, n: num(ids, f) })).filter(x => x.n);
    if (!A.length) return note('Здесь исправлять нечего: замечаний нет'); A.sort((a, b) => (b.f === 'old') - (a.f === 'old') || b.n - a.n);
    card({ kick: so ? subById(so).name : m ? TMAP[m].m.short : d ? DIRS.find(x => x.id === d).name : 'Что делать с проблемами', title: 'С чего начать', lines: ['Сначала самое простое и массовое. Выберите шаг:'], rows: A.slice(0, 4).map(x => ({ t: `${x.t} · ${x.n}`, one: 1, go: () => filterList(x.f, m, d, '', so) })), say: `С чего начать. ${A[0].t}, ${A[0].n}` });
  }
  function summary() {
    const ids = ALLIDS(), top = TOWERS.slice().sort((a, b) => probT(b) - probT(a))[0], clean = TOWERS.filter(t => !t.risky && !t.warn).length;
    card({ title: 'Общая картина', blocks: [{ k: 'line', t: zak(ids.length) + ', ' + TOWERS.length + ' здания', w: 600 }, { k: 'gap', h: 6 }, bar3(ids), { k: 'gap', h: 14 }, { k: 'line', t: `Больше всего проблемных: ${top.m.short}, ${probT(top)} из ${top.n}.`, max: 2 }, { k: 'line', t: `Замечаний нет совсем у ${clean} ведомств.`, max: 2 }], btns: [B('bad', 'Где проблемы', () => rank({ act: 'rank', obj: 'min', by: 'bad', ord: 'max' }))], say: `Общая картина. ${zak(ids.length)}. Проблемных ${num(ids, 'bad')}. Больше всего: ${top.m.short}` });
  }
  function gloss(k) { const g = GL[k] || GL.city; card({ kick: 'Что это значит', title: g[0], lines: [g[1]], big: 1, btns: g[2] ? [B('go', g[2], g[3])] : [], say: g[0] + '. ' + g[1].split(/(?<=\.)\s/).slice(0, 2).join(' ') }); }
  const dirCount = d => `${vedN(d.towers.length)}, ${zak(d.n)}, ${probW(d.towers.reduce((a, t) => a + probT(t), 0))}`;
  const IDEAS = [['Где больше всего проблем?', 'Где порядок?', 'У кого больше всего законов?', 'Какая общая картина?', 'Найди коллизии'], ['Что значит красное окно?', 'Почему «предварительно»?', 'Самый проблемный квартал', 'Сравни Минфин и Минюст', 'Найди про пенсии']];
  /* экскурсия: шесть остановок, на каждой — одна мысль */
  function guideStep(n) {
    const ids = ALLIDS(), top = TOWERS.slice().sort((a, b) => probT(b) - probT(a))[0], tl = lawsOf(top), sc = topSucc(tl), ok = TOWERS.filter(t => !t.risky && !t.warn).sort((a, b) => b.n - a.n)[0], ex = sc && tl.find(id => LAW[id].succ === sc[0] && LAW[id].t.length < 70), ov = num(ids, 'overlap');
    return [
      { p: null, t: 'Весь город', l: `Здесь ${zak(ids.length)}. Здание — ведомство, этаж — подсфера, лист — закон. Проблемных ${num(ids, 'bad')}.` },
      { p: top, t: 'Самое проблемное здание', l: `${top.m.short}: проблемных ${probT(top)} из ${top.n}. Красных окон здесь больше всего.` },
      { p: top, t: 'Почему так вышло', l: sc ? `«${sc[0]}» заменил ${sc[1]} законов, а старые остались в перечне.` : 'Законы заменили новыми, а старые остались в перечне.', b: ex != null ? ['Пример', () => openLaw(ex)] : null },
      { p: null, t: 'Чем это плохо', l: `Старый закон могут применить по ошибке. А ещё ${ov} законов пересекаются с другими, и непонятно, какому следовать.`, b: ['Коллизии', () => filterList('overlap')] },
      { p: ok, t: 'А здесь порядок', l: `${ok.m.short}: ${zak(ok.n)}, замечаний нет.` },
      { p: null, t: 'Конец экскурсии', l: 'Это всё главное. Теперь выберите любое здание или квартал.', end: 1 },
    ][n];
  }
  const PER = 4;

  const SCREENS = {
    city: () => { law = null; list = null; return { low: true, w: 900, b: [{ k: 'line', t: 'Город законов Казахстана', s: 42, w: 600, max: 1 }, { k: 'line', t: `${zak(ALLIDS().length)}. Вердикты — анализ ИИ`, s: 32, c: COL.sub, max: 1 }, bar3(ALLIDS())] }; },
    /* плашки — те же заголовки, что у сайта над городом */
    dir: s => { const d = s.d; law = null; return { low: true, dir: d, b: [{ k: 'line', t: d.name, s: 41, w: 600, max: 1, fit: 35 }, { k: 'line', t: dirCount(d), s: 33, c: COL.sub, max: 1, fit: 28 }] }; },
    house: s => {
      const t = s.t, all = lawsOf(t); law = null;
      if (!list || list.t !== t) list = { ids: all, title: t.m.short, i: -1, t };
      return { place: t, low: true, w: 820, b: [{ k: 'line', t: t.m.name, s: 38, w: 600, max: 2 }, { k: 'line', t: `${zak(t.n)}, ${flN(t.subs.length)}, ${probW(probT(t))}`, s: 33, c: COL.sub, max: 1, fit: 28 }] };
    },
    in: s => { const t = s.t, so = t.subs[s.f], pr = so.risky + so.warn; law = null; list = { ids: so.laws, title: so.name, i: -1, t }; return { hall: t, f: s.f, low: true, w: 760, b: [{ k: 'line', t: t.m.short, s: 30, c: COL.sub, max: 1 }, { k: 'line', t: so.name, s: 40, w: 600, max: 2 }, { k: 'line', t: `Этаж ${s.f + 1} из ${t.subs.length}. ${zak(so.n)}, ${probW(pr)}`, s: 32, c: pr ? COL.r[3] : COL.sub, max: 1, fit: 27 }] }; },
    ans: s => { const a = s.a; law = a.keep ? law : null; if (a.rows) list = null;
      return { place: a.place, b: [a.kick ? { k: 'kick', t: a.kick } : null, { k: 'title', t: a.title, max: 3, s: 56 }, ...(a.lines || []).filter(Boolean).map(t => ({ k: 'line', t, s: a.big ? 46 : 42, max: 6 })), a.bar || null, ...(a.blocks || []), { k: 'gap', h: 14 }, ...(a.rows || []).map((x, i) => ({ k: 'row', one: 1, id: 'r' + i, t: x.t, r: x.r, go: x.go })), { k: 'btns', l: [...(a.btns || []), bk()] }], say: a.say }; },
    guide: s => { const g = guideStep(s.i), last = s.i === 5; law = null;
      return { low: !!g.p, city: !g.p, place: g.p, b: [{ k: 'kick', t: `Экскурсия · ${s.i + 1} из 6` }, { k: 'title', t: g.t, s: 54, max: 2 }, { k: 'line', t: g.l, s: 44, max: 5 }, { k: 'gap', h: 14 }, { k: 'btns', l: [last ? B('go', 'В город', home, { pri: 1 }) : B('go', 'Дальше', () => show({ s: 'guide', i: s.i + 1 }, 'same'), { pri: 1 }), g.b ? B('ex', g.b[0], g.b[1]) : null, last ? null : B('stop', 'Закончить', home)].filter(Boolean) }], say: `${g.t}. ${g.l}` }; },
    ideas: s => { const p = s.p || 0; return { b: [{ k: 'title', t: 'Что можно спросить', s: 52 }, { k: 'line', t: V.want ? 'Скажите вслух или посмотрите на вопрос.' : 'Посмотрите на вопрос.', s: 40, c: COL.sub }, { k: 'gap', h: 8 }, ...IDEAS[p].map((q, i) => ({ k: 'row', one: 1, id: 'i' + i, t: q, go: () => ask1(q) })), { k: 'btns', l: [B('pn', p ? 'Раньше' : 'Ещё вопросы', () => show({ s: 'ideas', p: 1 - p }, 'same'), { rep: 1 }), bk()] }], say: 'Что можно спросить' }; },
    list: s => {
      const L = s.l, n = L.ids.length, pages = Math.ceil(n / PER), p = s.p = clamp(s.p, 0, pages - 1); list = L; law = null;
      const b = [{ k: 'title', t: L.title, max: 2, s: 52 }, { k: 'line', t: `${zak(n)}${L.pre ? ', предварительно' : ''}${L.part ? ', похожие' : ''}${L.note ? '. ' + L.note : ''}`, c: COL.sub, max: 1, s: 40 }, { k: 'gap', h: 12 }];
      L.ids.slice(p * PER, p * PER + PER).forEach((id, k) => b.push({ k: 'row', id: 'l' + id, t: `${p * PER + k + 1}. ${LAW[id].t}`, r: LAW[id].risk, go: () => openLaw(id) }));
      b.push({ k: 'btns', l: [pages > 1 ? B('pp', 'Раньше', () => turn(-1), { off: !p, rep: 1 }) : null, pages > 1 ? B('pn', `Ещё  ${p + 1}/${pages}`, () => turn(1), { off: p >= pages - 1, rep: 1 }) : null, bk()].filter(Boolean) });
      return { b, say: s.p ? '' : `${L.title}. ${zak(n)}${L.pre ? ', предварительно' : ''}${L.part ? ', похожие' : ''}` };
    },
    law: s => {
      const l = LAW[s.id], t = l._sub.tower, so = l._sub, is = l.issues[0], more = l.issues.length - 1; law = s.id;
      const long = l.t.length > 110, pos = list && list.i >= 0 && list.ids.length > 1 ? `${list.title} · ${list.i + 1} из ${list.ids.length}` : `${CT.KIND[l.k] || 'Закон'}, № ${l.id} в перечне`;
      const st = CT.STAT[l.st] || l.st, sc = l.st === 'active' ? COL.r[0] : /replaced|repealed/.test(l.st) ? COL.r[3] : COL.r[1];
      return { place: t, b: [{ k: 'kick', t: pos, max: 1 }, { k: 'title', t: l.t, max: long ? 3 : 4, s: long ? 44 : 52 },
        { k: 'chips', l: [{ t: st, c: sc }, { t: CT.RISK[l.risk], c: COL.r[l.risk], dot: 1 }] }, { k: 'gap', h: 8 },
        { k: 'kv', n: 'Ведомство', t: t.m.name, max: 2 }, { k: 'kv', n: 'Подсфера', t: so.name, max: 1 }, { k: 'kv', n: 'Этаж', t: `${so.j + 1} из ${t.subs.length}${list && list.i >= 0 && list.ids === so.laws ? ` · лист ${list.i + 1}` : ''}`, max: 1 }, { k: 'gap', h: 10 },
        { k: 'prob', h: is ? `Замечания: ${l.issues.length}` : 'Замечаний нет', t: is ? is.title + (more > 0 ? ` и ещё ${more}` : '') : 'По названию закон ни с чем не пересекается', s: is ? `${CT.SEV[is.sev] || ''}${CT.SEV[is.sev] ? '. ' : ''}${PLAIN[is.kind] || is.text}` : 'Текст закона ещё не проверяли.', c: COL.r[l.risk], max: 3 }, { k: 'gap', h: 16 },
        { k: 'btns', s: 40, l: [tb({ fr: 1.15 }), B('more', 'Подробнее', () => show({ s: 'more', id: s.id, p: 0 }), { fr: 1.15 }), B('next', 'Следующий', () => step(1), { rep: 1, fr: 1.15 }), bk({ fr: .85 })] },
        ],
        say: `${cut(l.t, 9)}. ${is ? is.title + '. ' + (CT.SEV[is.sev] || 'предварительно') : 'Замечаний нет'}` };
    },
    more: s => {
      const l = LAW[s.id], t = l._sub.tower; law = s.id;
      const parts = []; l.issues.forEach(i => parts.push({ k: 'why', h: i.title, a: `${CT.SEV[i.sev] ? CT.SEV[i.sev][0].toUpperCase() + CT.SEV[i.sev].slice(1) : 'Предварительно'}${CT.IK[i.kind] && CT.IK[i.kind] !== i.title.toLowerCase() ? ' · ' + CT.IK[i.kind] : ''}. ${PLAIN[i.kind] || ''}`, t: i.text, o: i.other != null && LAW[i.other] && LAW[i.other]._sub ? i.other : null }));
      if (l.succ) parts.push({ k: 'name', h: 'Чем заменён', t: l.succ });
      if (s.fix || !l.issues.length) l.fixes.forEach(f => parts.push({ k: 'fix', h: 'Что предлагается', a: 'Сейчас: ' + f.now, t: f.prop }));
      if (l.tags) parts.push({ k: 'name', h: 'Темы', t: String(l.tags).split(/\s+/).join(', ') });
      parts.push({ k: 'name', h: 'Полное название', t: l.t });
      if (s.at) { s.p = Math.max(0, parts.findIndex(x => x.k === s.at)); s.at = null; }
      const p = s.p = clamp(s.p, 0, parts.length - 1), x = parts[p];
      return { place: t, b: [{ k: 'kick', t: cut(l.t, 8), max: 1 }, { k: 'title', t: x.h, max: 2, s: 50 }, x.a ? { k: 'line', t: x.a, s: 42, max: 4 } : null, x.a ? { k: 'gap', h: 10 } : null, { k: 'line', t: x.t, s: x.t.length > 260 || x.a ? 40 : 44, c: x.a ? COL.sub : COL.tx, max: x.a ? 6 : 11 }, { k: 'gap', h: 16 },
        { k: 'btns', l: [B('pn', p < parts.length - 1 ? `Дальше  ${p + 1}/${parts.length}` : 'Сначала', () => show({ s: 'more', id: s.id, fix: s.fix, p: p < parts.length - 1 ? p + 1 : 0 }, 'same'), { rep: 1, off: parts.length < 2 }), x.o != null ? B('oth', 'Тот закон', () => { list = { ids: [s.id, x.o], title: 'Связанные законы', i: 1 }; show({ s: 'law', id: x.o }); }, { tip: 'Открыть связанный акт' }) : null, bk()].filter(Boolean) }],
        say: x.k === 'why' && x.a ? x.h + '. ' + x.a : x.h, read: x.t };
    },
    search: () => ({ b: [{ k: 'title', t: 'Поиск' }, { k: 'line', t: INTRO.search, max: 2 }, { k: 'gap', h: 14 },
      ...[['Пенсии', 'Пособия'], ['Жильё', 'Здоровье'], ['Дети', 'Бизнес'], ['Транспорт', 'Страхование']].map(r => ({ k: 'btns', l: r.map(x => B('q' + x, x, () => find(x))) })),
      { k: 'btns', l: [B('mins', 'Ведомства', () => show({ s: 'mins', p: 0 }), { fr: 1.4 }), bk()] }], say: V.want ? 'Поиск. Скажите: найди про пенсии' : 'Поиск. Выберите тему взглядом' }),
    mins: s => {
      const ts = (s.d ? s.d.towers : TOWERS).slice().sort((a, b) => b.n - a.n), per = 5, pages = Math.ceil(ts.length / per), p = s.p = clamp(s.p, 0, pages - 1);
      return { b: [{ k: 'title', t: s.d ? s.d.name : 'Ведомства', max: 2, s: 52 }, ...(s.d ? [{ k: 'line', t: zak(s.d.n), c: COL.sub, s: 40 }] : []), { k: 'gap', h: 10 }, ...ts.slice(p * per, p * per + per).map(t => ({ k: 'row', one: 1, id: 't' + t.mk, t: `${t.m.short} · ${t.n}`, r: t.risky ? 3 : t.warn ? 1 : 0, go: () => openHouse(t) })),
        { k: 'btns', l: [pages > 1 ? B('pp', 'Раньше', () => turn(-1), { off: !p, rep: 1 }) : null, pages > 1 ? B('pn', `Ещё  ${p + 1}/${pages}`, () => turn(1), { off: p >= pages - 1, rep: 1 }) : null, bk()].filter(Boolean) }], say: p ? '' : s.d ? `${s.d.name}. ${zak(s.d.n)}` : 'Ведомства' };
    },
    filters: () => {
      const n = k => LAW.filter(l => l._sub && FLT[k].f(l) && inDir(l, fltDir)).length, F = k => B('f' + k, `${FLT[k].n} · ${n(k)}`, () => filterList(k), { off: !n(k), tip: { bad: 'Всё, что не «без замечаний»: красные и оранжевые окна', 3: 'Заменены, утратили силу или записаны дважды', 2: 'Похожи на другие или статус неясен', 1: 'Есть законы на близкую тему', overlap: 'Два закона об одном и том же', dup: 'Почти одинаковые законы', 0: 'По названию всё в порядке' }[k] });
      const D = d => B('d' + d.id, d.name, () => { fltDir = fltDir === d.id ? null : d.id; show(cur, 'same'); }, { on: fltDir === d.id, two: 1, rep: 1 });
      return { b: [{ k: 'title', t: 'Фильтры', s: 50 }, { k: 'line', t: INTRO.filters, s: 38, c: COL.sub }, { k: 'gap', h: 4 }, { k: 'btns', s: 36, h: 94, l: DIRS.slice(0, 3).map(D) }, { k: 'btns', s: 36, h: 94, l: DIRS.slice(3).map(D) }, { k: 'line', t: 'Теперь состояние законов', s: 38, c: COL.sub }, { k: 'gap', h: 4 },
        { k: 'btns', s: 36, h: 92, l: [F('bad'), F('3')] }, { k: 'btns', s: 36, h: 92, l: [F('2'), F('1')] }, { k: 'btns', s: 36, h: 92, l: [F('overlap'), F('0')] }, { k: 'btns', s: 38, h: 92, l: [B('bytheme', 'По подсфере', () => show({ s: 'mins', p: 0 }), { tip: 'Выбрать ведомство, потом его подсферу' }), bk()] }], say: 'Какие законы показать' };
    },
    /* «Удобно глазам?» — один раз при входе и в «Глаза»: крестик далеко, как город. Двоится или тянет — сдвигаем картинки */
    fit: s => {
      const gv = C.gap ? (C.gap < 0 ? 'ближе на ' : 'шире на ') + Math.abs(C.gap) + ' мм' : 'как обычно';
      const done = () => { C.fit = true; save(); if (s.first) { if (C.taught2) home(); else show({ s: 'tour', i: 0 }); } else back(); };
      return { fit: 1, b: [{ k: 'title', t: 'Удобно глазам?' },
        { k: 'line', t: 'Посмотрите на крестик над карточкой. Он должен быть один и смотреться спокойно.', s: 40, c: COL.tx, max: 3 },
        { k: 'line', t: 'Двоится или глаза тянет в стороны — «Ближе». Тянет к носу — «Шире».', s: 36, c: COL.sub, max: 3 },
        { k: 'line', t: 'Картинки: ' + gv, s: 36, c: COL.sub, max: 1 }, { k: 'gap', h: 8 },
        { k: 'btns', l: [B('fit-', 'Ближе', () => { C.gap = Math.max(-10, C.gap - 2); tune(); }, { rep: 1, off: C.gap <= -10, tip: 'Свести картинки ближе друг к другу' }), B('fit+', 'Шире', () => { C.gap = Math.min(10, C.gap + 2); tune(); }, { rep: 1, off: C.gap >= 10, tip: 'Развести картинки шире' })] },
        { k: 'btns', l: [B('fitd', C.depth ? 'Меньше объёма' : 'Объём выключен', () => { C.depth = Math.max(0, C.depth - 1); tune(); }, { rep: 1, off: !C.depth, tip: 'Город станет площе, глазам легче' }), B('fitok', 'Удобно', done, { pri: 1 })] }],
        say: 'Посмотрите на крестик. Если двоится, сдвиньте картинки' };
    },
    eyes: () => {
      const ET = { Картинки: 'Сводит две картинки в одну, если двоится', Объём: 'Насколько город кажется объёмным', Карточки: 'Ближе — крупнее текст, дальше — спокойнее глазам', Взгляд: 'Сколько держать взгляд, чтобы открылось' };
      const S = (n, v, dec, inc, a, b) => ({ k: 'set', n, v, dec: B('-' + n, '−', () => { dec(); tune(); }, { off: a, rep: 1, tip: ET[n] }), inc: B('+' + n, '+', () => { inc(); tune(); }, { off: b, rep: 1, tip: ET[n] }) });
      return { b: [{ k: 'title', t: 'Глаза' }, { k: 'line', t: INTRO.eyes, s: 40, c: COL.sub, max: 2 }, { k: 'gap', h: 14 },
        S('Картинки', C.gap ? (C.gap > 0 ? 'врозь ' : 'вместе ') + Math.abs(C.gap) : 'обычно', () => { C.gap = Math.max(-10, C.gap - 2); }, () => { C.gap = Math.min(10, C.gap + 2); }, C.gap <= -10, C.gap >= 10),
        S('Объём', DEPTHN[C.depth], () => { C.depth--; }, () => { C.depth++; }, C.depth <= 0, C.depth >= 2),
        S('Карточки', NEARN[C.near], () => { C.near--; }, () => { C.near++; }, C.near <= 0, C.near >= 2),
        S('Взгляд', String(C.dwell).replace('.', ',') + ' с', () => { C.dwell = DWELLS[DWELLS.indexOf(C.dwell) - 1]; }, () => { C.dwell = DWELLS[DWELLS.indexOf(C.dwell) + 1]; }, C.dwell <= 2, C.dwell >= 3.5),
        { k: 'gap', h: 6 }, { k: 'btns', l: [B('lens', C.lens ? 'Линзы: да' : 'Линзы: нет', () => { C.lens = !C.lens; tune(); }, { rep: 1 }), B('fly', C.fly ? 'Полёт: да' : 'Полёт: нет', () => { C.fly = !C.fly; tune(); }, { rep: 1, tip: 'Плавно перелетать или сразу оказаться на месте' }), B('blink', C.blink ? 'Мигать: да' : 'Мигать: нет', () => { C.blink = !C.blink; winLook(); tune(); }, { rep: 1, tip: 'Проблемные окна мягко разгораются и темнеют, как на сайте' }), B('sfx', C.sfx ? 'Звуки: да' : 'Звуки: нет', () => { C.sfx = !C.sfx; tune(); if (C.sfx) { sfxUnlock(); sfx('pick'); } }, { rep: 1, tip: 'Тихий щелчок при выборе и шорох в перелёте' })] }, { k: 'btns', l: [B('fitgo', 'Проверить, удобно ли глазам', () => show({ s: 'fit' }), { tip: 'Крестик вдали: один он или двоится' })] }, { k: 'btns', l: [B('day', CT.dark ? 'Сделать день' : 'Сделать вечер', () => setDay(CT.dark), { rep: 1, tip: 'Светлый или вечерний город, как кнопка на сайте' }), B('def', 'Сбросить', () => { ['depth', 'gap', 'near', 'dwell', 'lens', 'fly', 'sfx', 'blink'].forEach(k => { C[k] = DEF[k]; }); tune(); }, { rep: 1 }), bk()] }],
        say: 'Глаза. Если двоится, меняйте картинки' };
    },
    help: () => ({ b: [{ k: 'title', t: 'Помощь' }, { k: 'line', t: INTRO.help, s: 40, c: COL.sub, max: 2 }, { k: 'gap', h: 6 }, { k: 'line', t: 'Голосом назовите здание, этаж или тему. Скажите «расскажи», и я расскажу. «Обойди город» — посмотреть с другой стороны.', s: 38, max: 3 }, { k: 'gap', h: 14 },
      { k: 'btns', l: [B('tour', 'Обучение', () => show({ s: 'tour', i: 0 })), B('guide', 'Экскурсия', () => show({ s: 'guide', i: 0 }), { tip: 'Шесть остановок с рассказом' })] }, { k: 'btns', l: [B('eyes', 'Глаза и свет', () => show({ s: 'eyes' }), { tip: 'Если двоится или мелко. Там же день и ночь' }), B('cen', 'Выровнять', () => { recenter(); home(); }, { tip: 'Если карточки уехали вбок' })] }, { k: 'btns', l: [B('diag', 'Проверка телефона', () => show({ s: 'diag' }), { tip: 'Кадры, чёткость, датчик — для снимка экрана' }), B('exit', 'Выйти из очков', exit, { pri: 1 })] }, { k: 'btns', l: [bk()] }] }),
    diag: () => {
      diagGpu(); const ok = COL.r[0], warn = COL.r[1], bad = COL.r[3], f = Math.round(DG.fps), w = Math.round(DG.w), sens = H.raw ? Math.round(DG.rate) : 0;
      const side = !H.raw ? 'датчика нет' : H.flat ? 'лежит плашмя' : H.side ? (H.ang > 0 ? 'набок, верх влево' : 'набок, верх вправо') : 'стоит прямо';
      const mode = N() ? 'приложение' : STANDALONE() ? 'с экрана «Домой»' : IOS ? 'Safari' : /Chrome/.test(UA) ? 'Chrome' : 'браузер', ios = (UA.match(/OS (\d+)_(\d+)/) || []).slice(1).join('.');
      const rt = E.rt[0] ? `${E.rt[0].width}×${E.rt[0].height}` : '—';
      return { b: [{ k: 'title', t: 'Проверка телефона', s: 46 }, { k: 'line', t: 'Сделайте снимок экрана и пришлите — по цифрам я подстрою очки под ваш телефон.', s: 32, c: COL.sub, max: 2 }, { k: 'gap', h: 4 },
        { k: 'kv', n: 'Плавность', t: `${f} кадров/с, худший кадр ${w} мс`, c: f >= 50 ? ok : f >= 30 ? warn : bad, max: 1 },
        { k: 'kv', n: 'Чёткость', t: `${Math.round(E.rs * 100)}%, ${rt} на глаз`, c: E.rs >= .95 ? ok : warn, max: 1 },
        { k: 'kv', n: 'Нагрузка', t: `${Math.round(DG.tris / 1000)} тыс. треуг., ${DG.calls} вызовов`, max: 1 },
        { k: 'kv', n: 'Экран', t: `${innerWidth}×${innerHeight}, ×${(devicePixelRatio || 1).toFixed(1)}, ${screen.width}×${screen.height}`, max: 1 },
        { k: 'kv', n: 'Видео', t: `${DG.gpu}${DG.gl2 ? '' : ', WebGL1'}, сглаж. ${DG.samples}`, max: 1 },
        { k: 'kv', n: 'Датчик', t: H.raw ? `${sens} раз/с, ${side}` : 'не отвечает', c: sens >= 30 ? ok : sens ? warn : bad, max: 1 },
        { k: 'kv', n: 'Открыто', t: `${mode}${ios ? ', iOS ' + ios : ''}${document.fullscreenElement ? ', весь экран' : ''}`, max: 1 },
        { k: 'kv', n: 'Голос', t: { on: 'слушает', off: 'выключен', nap: 'спит', no: 'нет доступа к микрофону' }[micState()] + (canHear() ? '' : ', распознавания нет'), max: 1 },
        { k: 'gap', h: 10 }, { k: 'btns', l: [B('dgx', 'Готово', () => back(), { fr: 1 })] }], say: 'Проверка телефона' };
    },
    menu: () => ({ b: [{ k: 'title', t: 'Меню' }, ...[MENU.slice(0, 2), MENU.slice(2, 4)].map(r => ({ k: 'btns', l: r.map(([t, s]) => B('mm' + s, t, () => menuGo(s))) })), { k: 'btns', l: [B('mmeyes', 'Глаза и свет', () => show({ s: 'eyes' })), bk()] }], say: 'Меню' }),
    tour: s => {
      const v = V.want, S = [
        ['Что это за город', 'Это законы Казахстана, как на сайте. Квартал — сфера, здание — ведомство, этаж — подсфера, лист — закон.', 'Так сразу видно, где законы устарели, повторяются или спорят друг с другом.'],
        ['Выбирайте взглядом', 'Наведите точку на квартал, здание, этаж или кнопку и подержите. Внизу заполнится кружок — и откроется.'],
        ['Что значат цвета', 'Красное окно — замечания или проверка. Оранжевое — смежные акты. Светлое — замечаний нет.', 'На этаже законы лежат листами с номерами: «открой лист 3».'],
        ['Обойти город', 'Город можно смотреть с четырёх сторон. Вокруг него на земле синие метки «Сюда». Посмотрите на метку — и окажетесь на той стороне.', 'Или скажите «обойди город», «посмотри с другой стороны».'],
        ['Меню и голос', 'Опустите взгляд — там меню. Справа микрофон: ' + (v ? 'он включён, просто говорите.' : 'включите его и говорите.'), 'Например: «покажи Минздрав», «второй этаж», «лист 3», «назад», «расскажи». Если двоится: «Помощь», потом «Глаза и свет».']], n = S.length, i = clamp(s.i, 0, n - 1), last = i === n - 1;
      const end = () => { C.taught = C.taught2 = true; save(); home(); };
      return { b: [{ k: 'kick', t: `Шаг ${i + 1} из ${n}` }, { k: 'title', t: S[i][0] }, { k: 'line', t: S[i][1], s: 46, max: 4 }, S[i][2] ? { k: 'gap', h: 8 } : null, S[i][2] ? { k: 'line', t: S[i][2], s: 42, c: COL.sub, max: 3 } : null, { k: 'gap', h: 24 },
        { k: 'btns', l: last ? [B('skip', 'В город', end, { pri: 1 })] : [B('go', 'Дальше', () => show({ s: 'tour', i: i + 1 }, 'same'), { pri: 1, fr: 1.4 }), B('skip', 'Пропустить', end)] }], say: `${S[i][0]}. ${S[i][1]}` };
    },
  };
  function tune() { save(); optics(); show(cur, 'same'); }
  function menuGo(s) { if (s === 'home') home(); else if (cur.s !== s) show({ s }); }
  function openHouse(t) { list = null; show({ s: 'house', t }); }
  /* «все НПА»: сфера — всей сферы, ведомство — ведомства, этаж — этажа, закон — он сам и связанные с ним */
  function allScope(lv) {
    const sc = scopeAt(lv); if (!lv && law != null && /^(law|more)$/.test(cur.s)) { const rel = [...new Set((LAW[law].issues || []).map(x => x.other).filter(x => x != null && LAW[x] && LAW[x]._sub))]; if (rel.length) { openList([law, ...rel], 'Этот закон и связанные с ним'); list.sc = sc; return; } const so = LAW[law]._sub; openList(so.laws, so.name); list.sc = sc; list.note = 'Связанных нет, вот подсфера'; return show(cur, 'same'); }
    V.q = { act: 'filter', f: 'all', ...sc }; return filterList('all', sc.m, sc.d, '', sc.so);
  }
  /* что сейчас пронумеровано перед человеком */
  function items() {
    if (cur.s === 'list') return cur.l; if (cur.s === 'in') { const so = cur.t.subs[cur.f]; return { ids: so.laws, title: so.name, t: cur.t }; }
    if (law != null && /^(law|more)$/.test(cur.s)) { if (list && list.ids.includes(law)) return list; const so = LAW[law]._sub; return { ids: so.laws, title: so.name }; } return null;
  }
  function allHere() { if (cur.s !== 'in') return allOf(place.t); const so = place.t.subs[place.f]; openList(so.laws, so.name); list.t = place.t; }
  function allOf(t) { openList(lawsOf(t), t.m.short); list.t = t; }
  function openFloor(t, f) { show({ s: 'in', t, f }); }
  function openLaw(id) {
    const t = LAW[id]._sub.tower; if (!list || !list.ids.includes(id)) { const so = LAW[id]._sub; list = { ids: so.laws, title: so.name, t, i: -1 }; }      /* номера те же, что на листах этажа */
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


  /* ═══ взгляд ═══
     Куда смотрит голова, туда смотрит и камера сайта; дальше — те же выборы, что мышью:
     квартал и здание в городе, этаж у раскрытого здания, лист в галерее этажа. */
  const G = { key: null, hold: 0, lost: 0, cool: 1, from: null, t: null };
  const subOf = t => ({ sub: `${zak(t.n)} · ${probW(probT(t))}`, subc: probT(t) ? COL.r[3] : COL.sub });
  function distTo(p) { return Math.hypot(p.x - P.x, p.y - P.y, p.z - P.z); }
  function hitUI(p) { if (!p || p.dead || ((FL || ui.lifting) && p !== ui.menu)) return null; const q = onPanel(p, H.yaw, H.pitch); if (!q) return null; const L = p.L || { W: p.c.width, H: p.c.height }; if (q.x < -30 || q.y < -30 || q.x > L.W + 30 || q.y > L.H + 30) return null; return { p, hit: p.hits.find(h => { const m = h.b.id === 'back' && p === ui.menu ? 24 : 6; return q.x > h.x - m && q.x < h.x + h.w + m && q.y > h.y - m && q.y < h.y + h.h + Math.min(m, 6); }) || null }; }
  function look() {
    for (const p of [ui.main, ui.menu, ...ui.side, ...ui.pills]) { const r = hitUI(p); if (r) return r.hit ? { key: 'u:' + r.hit.b.id, b: r.hit.b, go: r.hit.b.go, p, hit: r.hit, d: p.d, rep: r.hit.b.rep, f: r.hit.b.f, pill: p.pill } : { none: 1, d: p.d }; }
    if (cur && cur.s === 'fit' && ui.fitX && ui.fitX.visible) return { none: 1, d: 40 };      /* точка взгляда — на глубине крестика, чтобы не двоилась сама */
    if (ui.modal || worldFade > .3 || FL || ui.lifting || !place) return { none: 1, d: ui.main ? ui.main.d : 2.2 };
    aimSite(); const [x, y] = mid(), S = CT.S0;
    { const pd = padLook(tmpV.set(0, 0, -1).applyQuaternion(CT.cam.quaternion).clone()); if (pd) return pd; }      /* метки на земле — раньше зданий: они видны сквозь них */
    if (P.gal) {                                         /* галерея: лист под взглядом подаётся вперёд, как под мышью на сайте */
      const s = CT.pickSheet(x, y); if (!s) return { none: 1, wd: (CT.G.R || 6) * .9 };
      const id = s.law.id, l = LAW[id], L = items(), k = L ? L.ids.indexOf(id) : -1;
      return { key: 'l:' + id, law: id, sheet: s, label: (k >= 0 ? `${k + 1}. ` : '') + l.t, sub: l.issues.length ? l.issues[0].title : 'Замечаний нет', subc: COL.r[l.risk], go: () => { if (L) list = { ...L, i: k }; openLaw(id); }, wd: s.R - s.h * .38, docm: 1 };
    }
    if (S.level === 'building' && place.k === 'house' && S.b) {
      const f = CT.pickFloor(x, y), t = place.t; if (f < 0) return { none: 1, wd: distTo(S.b.g.position) };
      const so = t.subs[f]; return { key: 'f:' + f, f, label: so.name, sub: `Этаж ${f + 1} · ${zak(so.n)} · ${probW(so.risky + so.warn)}`, subc: so.risky + so.warn ? COL.r[3] : COL.sub, go: () => openFloor(t, f), wd: distTo(S.b.g.position) };
    }
    if (S.level !== 'city' && S.level !== 'sector') return { none: 1, wd: 300 };
    let b = CT.pickBld(x, y); const k = b ? b.sec : CT.pickSec(x, y);
    if (S.level === 'sector' && b && b.sec !== S.sec) b = null;
    if (b) { const t = TMAP[b.min.id]; return { key: 'h:' + t.mk, t, bld: b, label: t.m.name, ...subOf(t), go: () => openHouse(t), wd: distTo(b.g.position) }; }
    if (k && k !== S.sec) { const d = DIRS.find(z => z.id === k); return { key: 'd:' + k, sec: k, label: d.name, sub: dirCount(d), subc: COL.sub, go: () => show({ s: 'dir', d }), wd: distTo(new T.Vector3(secC(d).x, 0, secC(d).z)) }; }
    return { none: 1, wd: P.d || 300 };
  }
  /* подсветка: кольцо у здания и цвет квартала — сайтом; этаж — рамкой; лист — сайт подаёт вперёд */
  function hilite(t) {
    CT.setHover(t && t.bld || null); CT.setHi(t && t.sec || null); CT.G.hot = t && t.sheet || null;
    const f = t && t.f != null && place && place.k === 'house' && CT.S0.b ? t.f : null; ui.box.visible = f != null;
    if (f != null) { const b = CT.S0.b, B = b.floors[f].box, dy = b.fy(f), c = new T.Vector3((B[0] + B[3]) / 2, (B[1] + B[4]) / 2 + dy, (B[2] + B[5]) / 2); b.g.localToWorld(c); ui.box.position.copy(c); b.g.getWorldQuaternion(ui.box.quaternion); ui.box.scale.set(B[3] - B[0] + .5, B[4] - B[1] + .3, B[5] - B[2] + .5); }
  }
  const smoothK = k => 1 - (1 - k) * (1 - k);
  function gaze(dt) {
    const t = look(); G.now = t;
    /* Прилетели — сначала можно спокойно оглядеться. То, на что взгляд упал сам, не открывается, пока его не отвели и не посмотрели снова */
    if (FL || ui.lifting || fadeTo || worldFade > .3) { G.calm = 2.5; G.off = null; G.offT = 0; }
    const far = t.key && !t.p; if (G.calm > 0) { G.calm -= dt; if (far) G.off = t.key; } else if (G.off) { if (t.key === G.off) { G.offOut = 0; if ((G.offT = (G.offT || 0) + dt) > 4.5 && !G.offSaid) { G.offSaid = 1; caption('Чтобы открыть, отведите взгляд и посмотрите снова', 3.5); } } else if ((G.offOut = (G.offOut || 0) + dt) > .3) { G.off = null; G.offT = 0; } }
    const rest = far && (G.calm > 0 || t.key === G.off);
    hilite(t);
    /* кнопка под взглядом чуть подаётся вперёд и увеличивается: поверх неё — её же увеличенная копия */
    if (t.hit && (t.hit !== ui.hovHit)) { ui.hovHit = t.hit; ui.hovK = 0; const p = t.p, r = t.hit, W = p.me.material.map.image.width, Hh = p.me.material.map.image.height, u0 = r.x / W, u1 = (r.x + r.w) / W, v0 = 1 - (r.y + r.h) / Hh, v1 = 1 - r.y / Hh, uv = ui.hov.geometry.attributes.uv;
      uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0); uv.needsUpdate = true; ui.hov.material.map = p.me.material.map; ui.hov.material.needsUpdate = true; }
    if (!t.hit) ui.hovHit = null; ui.hovK = Math.min(1, (ui.hovK || 0) + dt * 7); const hk = 1 + .1 * smoothK(ui.hovK);
    ui.hov.visible = !!t.hit; if (t.hit) { const p = t.p, r = t.hit; ui.hov.material.opacity = p.me.material.opacity; ui.hov.scale.set(r.w * M_PX * hk, r.h * M_PX * hk, 1); ui.hov.position.set((r.x + r.w / 2) * M_PX - p.w / 2, p.h / 2 - (r.y + r.h / 2) * M_PX, .008).applyEuler(p.me.rotation).add(p.me.position); ui.hov.rotation.copy(p.me.rotation); }
    /* точка взгляда висит на той же глубине, что и предмет, — иначе она двоится */
    const s = eyeSep() / .064, want = t.d ? t.d * .98 : clamp((t.wd || 600) / s, 2.4, 60); ui.retD += (want - ui.retD) * Math.min(1, dt * 9);
    ui.ret.position.z = -ui.retD; ui.ret.scale.setScalar(ui.retD);
    /* пока телефон вставляют в очки, ничего само не открывается */
    const idle = clock < 2.5 || (H.raw && !H.side); if (idle) { G.from = H.dir.clone(); G.wait = 0; }
    G.cool = Math.max(0, G.cool - dt);
    if (G.from && H.dir.angleTo(G.from) > 2.5 * D2R) G.from = null; /* карточка открылась прямо под взглядом — ждём, пока человек шевельнёт головой: само ничего не нажимается */ if (!G.from) G.wait = 0;
    if (t.key && t.key === G.key) { G.lost = 0; if (rest) G.hold = 0; else if (!idle && !G.cool && !G.from) G.hold += dt; }
    else if (G.key && (G.lost += dt) < .18) { /* моргание и дрожь не сбрасывают кружок */ }
    else { G.key = t.key || null; G.hold = 0; G.lost = 0; G.t = t.key ? t : null; if (t.key && (t.p || /^p:/.test(t.key)) && !idle) sfx('hover'); if (t.key) label(t.mute ? '' : t.p ? t.b.tip || '' : t.label || '', t.p ? '' : t.sub, t.subc); }
    if (t.key === G.key && t.key) G.t = t;
    /* строки списка и листы сначала дают себя прочитать, и только потом заполняется кружок */
    const lead = G.t && (G.t.docm || (G.t.b && G.t.b.k === 'row')) ? .5 : .2, need = G.key === 'u:back' || G.t && G.t.rep ? Math.min(C.dwell, 1.5) : C.dwell, pr = G.key ? clamp((G.hold - lead) / (need - lead), 0, 1) : 0, vis = pr > 0;
    G.pr = pr; ui.low.position.y = Math.tan((H.pitch < -22 * D2R ? 14.5 : -14) * D2R);   /* над меню — сверху, иначе снизу */
    ui.low.visible = vis && !(G.t && (G.t.pill || G.t.docm && G.t.mute)); ui.r0.visible = ui.r1.visible = vis; if (vis) { part(ui.r1, pr); part(ui.r2, pr); }
    if (pr >= 1) fire();
  }
  function fire() { const t = G.t; G.hold = 0; G.cool = .9; G.from = t && t.rep ? null : H.dir.clone(); G.wait = 0; ui.low.visible = ui.r1.visible = false; if (t && t.go) { sfx(t.key === 'u:back' ? 'back' : 'pick'); t.go(); } }
  function label(t, sub, subc) {
    const g = ui.lc.getContext('2d'), W = 880; g.clearRect(0, 0, W, 186); ui.lab.visible = !!t; if (!t) return;
    const ls = wrapT(t, 40, 600, W - 70, 2); g.font = font(40, 600); let w = Math.max(...ls.map(l => g.measureText(l).width)); if (sub) { g.font = font(36, 600); w = Math.min(W - 6, Math.max(w, g.measureText(sub).width)); } w += 56; w = Math.min(w, W - 4); const h = ls.length * 50 + 24 + (sub ? 46 : 0);
    glass(g, (W - w) / 2 + 2, 4, w - 4, h - 4, 26, 'lab'); g.textAlign = 'center'; g.font = font(40, 600); g.fillStyle = COL.tx; ls.forEach((l, i) => g.fillText(l, W / 2, 50 + i * 50)); if (sub) { g.font = font(36, 600); g.fillStyle = subc || COL.sub; g.fillText(sub, W / 2, 50 + ls.length * 50 - 4, W - 70); } ui.lab.material.map.needsUpdate = true;
  }
  function tapNow() { sfxUnlock(); if (FL) return skipFlight(); if (ui.lifting) return; const t = G.now; if (t && t.key) { G.t = t; fire(); } else if (V.st === 'sleep') voiceWake(); }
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

  const ctxNow = () => ({ laws: LAW, list: /^(list|mins|search|ans|ideas)$/.test(cur.s), law: law != null, min: place && (place.k === 'house' || place.k === 'in') && cur.s !== 'city' ? place.t.mk : null, inside: !!(place && place.k === 'in'), subs: SUBS(), items: !!items(), q: V.q && V.q.act });
  /* название ведомства так, как оно написано на сайте («Промышленность и строительство») — сразу это здание */
  /* «обойди город», «с другой стороны», «посмотри сзади», «обойди слева» */
  const orbitOf = a => { const n = VRVoice.norm(a); if (!/обой|облет|облёт|сторон|сзади|разверн|с тыла/.test(n) || /^(найди|поиск|закон)/.test(n)) return null;
    if (/(друг|обратн|противоположн)[а-я]* сторон|сзади|с тыла|разверн/.test(n)) return { act: 'orbit', k: 2 };
    if (/обой|облет|облёт|(следующ|соседн)[а-я]* сторон/.test(n)) return { act: 'orbit', k: /лев|налев|влев|против/.test(n) ? -1 : 1 };
    return null; };
  const exactMin = a => { const n = VRVoice.norm(a).replace(/^(покажи|открой|перейди|лети|полетели|давай)( (в|к|на))? /, ''); const t = TOWERS.find(x => VRVoice.norm(x.m.short) === n || VRVoice.norm(x.m.name) === n); return t ? { act: 'min', id: t.mk } : null; };
  /* телефон даёт несколько вариантов услышанного — берём тот, в котором больше смысла */
  function best(alts) {
    const ctx = ctxNow(); let top = null;
    alts.forEach((a, k) => { const i = (/провер[а-я]* телефон|диагностик/.test(VRVoice.norm(a)) ? { act: 'diag' } : null) || orbitOf(a) || exactMin(a) || VRVoice.parse(a, ctx); let sc = i.act === 'none' ? (i.maybe && i.maybe.length ? .3 : 0) : i.act === 'find' ? (VRVoice.search(LAW, i.q).length ? 2 : .4) : i.near ? 1.6 : 3; sc -= k * .25; if (!top || sc > top.sc) top = { i, a, sc }; }); return top;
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
  function turnBy(deg) { if (FL) return; fade(() => { P.turn += deg * D2R; pillsOn(); }, 5); }
  /* «ближе» и «дальше»: та же точка, только шагом, через мягкую шторку */
  function stepTo(d) {
    if (FL) return; if (d < 0 && ui.modal) return back(); if (ui.modal) back();
    if (P.gal) return note(d > 0 ? 'Листы и так рядом' : 'Скажите «назад», чтобы выйти из этажа');
    const z = clamp(P.zoom * (d > 0 ? .72 : 1.38), .45, 1.9); if (Math.abs(z - P.zoom) < .01) return note(d > 0 ? 'Ближе нельзя' : 'Дальше нельзя');
    fade(() => { P.zoom = z; pillsOn(); }, 3); caption(d > 0 ? 'Подходим ближе' : 'Отходим дальше', 2);
  }
  function run(i, txt) {
    const a = i.act; if (/^(filter|count|rank)$/.test(a)) V.fq = null; if (i.tell && /^(min|dir|find|sum|gloss|minwhy|rank|count|why|cmp)$/.test(a)) V.wantTell = 1;
    if (a === 'exit') return exit(); if (a === 'home') return home(); if (a === 'back') return back();
    if (a === 'next') return step(1, i.law); if (a === 'prev') return step(-1, true);
    if (a === 'menu') return show({ s: 'menu' }); if (a === 'help' || a === 'eyes' || a === 'filters' || a === 'search') return cur.s === a ? tell() : show({ s: a });
    if (a === 'tour') return show({ s: 'tour', i: 0 });
    if (a === 'min') { const t = TMAP[i.id]; if (!t) return note('Такого здания в городе нет');
      /* «а у минфина?» — тот же вопрос, другое ведомство */
      if (V.q && /^(а|и|ну а) (у|в|во|что|как|насчет|по|если)/.test(VRVoice.norm(txt || '')) && /^(count|filter)$/.test(V.q.act)) return run({ ...V.q, m: i.id, d: null, so: null, q: '' }, ''); if (!i.list) return openHouse(t); openHouse(t); allOf(t); return; }
    if (a === 'dir') { const d = DIRS.find(x => x.id === i.id); if (!d) return; return i.list ? filterList('all', null, d.id) : show({ s: 'dir', d }); }
    if (a === 'rank') { /* в доме и на этаже «самое проблемное» — это закон, а не ведомство */
      const sc = i.wide ? {} : scopeAt(i.lv), tx = VRVoice.norm(txt || ''); if (i.obj === 'law') return rank(scoped(i)); if (i.obj === 'min' && !i.m && !i.d) { if ((sc.m || sc.so) && i.by === 'bad' && !/ведомств|министерств|дом( |$)|дома|здани|орган|(^| )(кто|кого|где|у)( |$)/.test(tx)) return rank({ ...i, obj: 'law', ...sc }); if (sc.d) return rank({ ...i, d: sc.d }); } return rank(i); }
    if (a === 'count') return countQ(i.obj === 'law' ? scoped(i) : i); if (a === 'cmp') return compare(i.ids); if (a === 'sum') return summary(); if (a === 'first') { const z = scoped(i); return first(z.m, z.d, z.so); } if (a === 'gloss') return gloss(i.k);
    if (a === 'guide') return show({ s: 'guide', i: 0 }); if (a === 'ideas') return show({ s: 'ideas', p: 0 }); if (a === 'minwhy') return minWhy(i.m); if (a === 'other') return other();
    if (a === 'invert') return V.q && V.q.act === 'rank' ? rank({ ...V.q, ord: V.q.ord === 'min' ? 'max' : 'min' }) : V.q && V.q.act === 'filter' ? filterList(V.q.f === '0' ? 'bad' : '0', V.q.m, V.q.d, V.q.q, V.q.so) : rank({ act: 'rank', obj: 'min', by: 'bad', ord: 'min' });
    if (a === 'showcount') return V.q ? (V.q.obj === 'law' ? filterList(V.q.f, V.q.m, V.q.d, V.q.q, V.q.so) : show({ s: 'mins', p: 0 })) : filterList('all');
    if (a === 'why') { if (law == null) return minWhy(null); const is = LAW[law].issues || []; return is.length ? show({ s: 'more', id: law, at: 'why', p: 0 }) : note('По названию замечаний нет'); }
    if (a === 'succ') { const l = LAW[law], n = l.succ && LAW.find(x => x.t === l.succ && x._sub); return l.succ ? card({ keep: 1, kick: cut(l.t, 8), title: 'Вместо него', lines: [l.succ + '.', n ? null : 'Самого этого акта в перечне нет.'], btns: n ? [B('go', 'Открыть', () => openLaw(n.id), { pri: 1 })] : [], say: `Вместо него: ${l.succ}` }) : note('Замены для этого закона не указано'); }
    if (a === 'same') { if (law == null) return note('Сначала откройте закон'); const so = LAW[law]._sub; return openList(so.laws, so.name); }
    if (a === 'alive') return note({ active: 'Числится действующим. Точно — в «Әділет»', replaced: 'Заменён новым, предварительно', repealed: 'Утратил силу, предварительно', onetime: 'Разовый, уже сработал, предварительно', probable: 'Неясно, нужно сверить в «Әділет»' }[LAW[law].st] || 'Статус неизвестен');
    if (a === 'owner') return note(LAW[law]._sub.tower.m.name);
    if (a === 'nodata') return note('Этого в данных нет: только названия и связи законов');
    if (a === 'random') { const z = pick3({ f: 'bad', ...(i.wide ? {} : scope()) }).ids, ids = z.length ? z : ALLIDS().filter(id => LAW[id].risk > 0); list = { ids, title: 'Проблемные законы', i: 0 }; return openLaw(ids[Math.floor(Math.random() * ids.length)]); }
    if (a === 'talk') return note({ hi: 'Здравствуйте! Посмотрите на здание или назовите тему', thx: 'Пожалуйста!', who: 'Я голос этого города. Отвечаю по его законам', how: 'Хорошо. Спросите что-нибудь о законах', sorry: 'Простите. Скажите другими словами', hear: 'Слышу вас хорошо' }[i.k]);
    if (a === 'turn') return turnBy(i.d === 6 ? 180 : i.d * 45); if (a === 'move') return stepTo(i.d);
    if (a === 'loud') { if (i.v) C.vol = clamp((C.vol || .9) + i.v * .25, .3, 1); if (i.r) C.rate = clamp((C.rate || 1.06) + i.r * .18, .7, 1.5); save(); return note(i.v > 0 ? 'Говорю громче' : i.v < 0 ? 'Говорю тише' : i.r > 0 ? 'Говорю быстрее' : 'Говорю медленнее'); }
    if (a === 'hush') { hush(); stopTell(); caption('Молчу', 2, true); return again(250); }
    if (a === 'filter' && i.q && /^((смежн|красн|оранжев|желт|светл|проблемн)[а-я]* ?)+((акт|окн|закон|лист)[а-я]*)?$/.test(VRVoice.norm(i.q))) i = { ...i, q: '' };      /* «смежные акты» — это цвет окна, а не тема поиска */
    if (a === 'filter') { const z = scoped(i); if (z.wide) fltDir = null; if (i.f === 'all' && !i.m && !i.d && !i.q && !i.wide) return allScope(i.lv); return filterList(z.f, z.m, z.d, z.q, z.so); }
    if (a === 'wide') { fltDir = null; const q = V.q; if (V.fq) return find(V.fq); return q && /^(filter|count|rank)$/.test(q.act) ? run({ ...q, m: null, d: null, so: null, wide: true }, '') : filterList('all'); }
    if (a === 'sheets') { if (law != null && cur.s !== 'in') { const so = LAW[law]._sub; return openFloor(so.tower, so.j); } if (place.k === 'in') return cur.s === 'in' ? note('Листы перед вами. Назовите номер') : openFloor(place.t, place.f); return note(place.k === 'house' ? 'Сначала выберите этаж: листы лежат на этажах' : 'Сначала выберите здание и этаж'); }
    if (a === 'find') {
      const r = VRVoice.search(LAW, i.q).filter(x => LAW[x.id]._sub); if (!r.length && i.weak) return answer({ i: { act: 'none' }, a: txt || i.q }); V.fq = i.q;
      /* сначала ищем там, где стоим: на этаже, в доме, в районе */
      const sc = i.wide ? {} : scope(); if (sc.so || sc.m || sc.d) { const here = new Set(pick3({ f: 'all', ...sc }).ids), h = r.filter(x => here.has(x.id) && !x.part); if (h.length) { const ids = h.map(x => x.id), w = pick3({ f: 'all', ...sc }).where, more = r.filter(x => !x.part).length - h.length; if (h.length === 1 || h[0].exact && !h[1].exact) { const so = sc.so && subById(sc.so); list = so ? { ids: so.laws, title: so.name, i: 0, t: so.tower } : { ids, title: `Поиск: ${cut(i.q, 5)}`, i: 0 }; return openLaw(ids[0]); } openList(ids, `${cut(i.q, 5)} · ${w}`); list.sc = sc; if (more) { list.note = `Ещё ${more} не здесь, скажите «везде»`; show(cur, 'same'); } return; } }
      return find(i.q);
    }
    if (a === 'pick') {
      /* номер листа на этаже или строки в списке — как написано на самом листе */
      const rows = ui.main ? ui.main.hits.filter(h => h.b.k === 'row') : [], L = items(); if (!L && rows.length) { const h = i.i < 0 ? rows[rows.length + i.i] : rows[i.i - 1]; return h ? h.b.go() : note('Такой строки нет'); }
      if (!L) return note(place.k === 'house' ? 'Сначала назовите подсферу, там листы с номерами' : 'Сначала выберите ведомство и подсферу');
      const k = i.i < 0 ? L.ids.length + i.i : i.i - 1; if (!(k >= 0 && k < L.ids.length)) return note(`Здесь всего ${L.ids.length} ${plural(L.ids.length, 'лист', 'листа', 'листов')}`); list = { ...L, i: k }; return openLaw(L.ids[k]);
    }
    if (a === 'more') return law != null ? (cur.s === 'more' ? press('pn') : show({ s: 'more', id: law, at: 'fix', fix: 1, p: 0 })) : note('Сначала откройте закон');
    if (a === 'read' || a === 'repeat' || a === 'tell') return V.tell ? null : tell();
    if (a === 'orbit') return orbit(i.k);
    if (a === 'diag') return show({ s: 'diag' });
    if (a === 'theme') return setDay(i.v === 'flip' ? CT.dark : i.v === 'day');
    if (a === 'floors' || a === 'enter') { const t = i.m ? TMAP[i.m] : place.t || (G.now && G.now.t); if (!t) return note('Посмотрите на здание или назовите его'); return cur.s === 'house' && cur.t === t ? note('Этажи подписаны справа от здания') : openHouse(t); }
    if (a === 'lift') { const t = i.m ? TMAP[i.m] : place.t; if (!t) return note('Сначала подлетите к зданию'); const n = t.subs.length; if (i.top) { const g = i.top < 0 ? -i.top - 1 : n - i.top; return g >= 0 && g < n ? openFloor(t, g) : note(`Здесь этажей: ${n}`); } const f = i.n != null ? (i.n < 0 ? n - 1 : i.n - 1) : place.k === 'in' ? place.f + i.d : 0; if (f < 0) return note('Это первый этаж'); if (f >= n) return note(i.n != null ? `Здесь этажей: ${n}` : 'Это последний этаж'); return openFloor(t, f); }
    if (a === 'out') return back();
    if (a === 'sub') { const x = SUBS().find(z => z.id === i.id); return openFloor(TMAP[x.m], x.j); }
    if (a === 'side') return sideGo(i.d);
    if (a === 'where') { const t = G.now; if (cur.s !== 'city' && cur.s !== 'house' && cur.s !== 'guide' && cur.s !== 'dir' && cur.s !== 'in') return note(ui.main ? ui.main.texts[0] : 'Вы на главной'); if (t && t.label) return note(cut(t.label, 10)); return note(place.k === 'in' ? `${place.t.m.short}, этаж ${place.f + 1}: ${place.t.subs[place.f].name}` : place.t ? place.t.m.short : place.d ? place.d.name : 'Вы над городом'); }
    if (a === 'open') { if (V.maybe && now2() - V.maybe.t < 9000) { const m = V.maybe.a; V.maybe = null; return run(m, ''); } const t = G.now; if (t && t.key) { G.t = t; return fire(); } if (cur.s === 'tour') return step(1); if (cur.s === 'list') return step(1, true); if (cur.s === 'house' || cur.s === 'in') return allHere(); if (cur.s === 'law') return press('more'); if (cur.s === 'ans' || cur.s === 'ideas') { const h = ui.main.hits.find(x => x.b.k === 'row') || ui.main.hits[0]; return h.b.go(); } if (cur.s === 'guide') return step(1); return note('Посмотрите на здание и скажите «открой»'); }
    if (a === 'blinkoff' || a === 'blinkon') { C.blink = a === 'blinkon'; save(); winLook(); if (cur && cur.s === 'eyes') show(cur, 'same'); return caption(C.blink ? 'Окна мигают' : 'Окна не мигают', 3); }
    if (a === 'sfxoff') { C.sfx = false; save(); if (cur && /^(eyes|fit)$/.test(cur.s)) show(cur, 'same'); return caption('Звуки выключены', 3); }
    if (a === 'sfxon') { C.sfx = true; save(); sfxUnlock(); sfx('pick'); if (cur && /^(eyes|fit)$/.test(cur.s)) show(cur, 'same'); return caption('Звуки включены', 3); }
    if (a === 'fit') return cur && cur.s === 'fit' ? tell() : show({ s: 'fit' });
    if (a === 'mute') { C.sound = false; save(); stopTell(); hush(); return caption('Озвучка выключена', 3); }
    if (a === 'unmute') { C.sound = true; C.quiet = false; save(); return note('Озвучка включена'); }
    if (a === 'center') { recenter(); return caption('Вид выровнен', 2); }
    if (a === 'depth' || a === 'near') { const k = a, v = clamp(C[k] + i.d, 0, 2); if (v === C[k]) return note('Дальше некуда'); C[k] = v; save(); optics(); show(cur, 'same'); return note(a === 'depth' ? 'Объём: ' + DEPTHN[v] : 'Карточки: ' + NEARN[v]); }
  }
  /* ответ вслух: коротко и теми же словами, что на экране */
  let ruVoice = null;
  function pickVoice() { try { const vs = speechSynthesis.getVoices().filter(v => /^ru/i.test(v.lang)); ruVoice = vs.find(v => /enhanced|premium|natural/i.test(v.name)) || vs.find(v => /milena|katya|irina|google/i.test(v.name)) || vs[0] || null; } catch (e) {} }
  if (window.speechSynthesis) { pickVoice(); try { speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch (e) {} }
  const INTRO = { city: 'Посмотрите на здание или на квартал — и перелетим туда.', search: 'Можно искать по темам или по ведомствам.', filters: 'Выберите квартал и состояние законов.', eyes: 'Если двоится, меняйте «Картинки», пока не сойдётся.', help: 'Здесь обучение, экскурсия и выход.' };
  const TITLES = { city: 'Главная', search: 'Поиск', filters: 'Фильтры', eyes: 'Глаза', help: 'Помощь', fit: 'Удобно глазам' };
  /* первый раз — с пояснением или числом, потом — только название. Возврат к дому и обновление карточки — молча */
  function greet(s, how) {
    if (C.quiet || !C.sound || how === 'same') return null; const id = s.s + (s.d ? s.d.id : s.t ? s.t.mk : '') + (s.f == null ? '' : s.f), again1 = V.intro[id]; V.intro[id] = 1;
    if (s.s === 'dir') return again1 ? s.d.name + '.' : `${s.d.name}. ${dirCount(s.d)}.`;
    if (s.s === 'in') { const so = s.t.subs[s.f]; const first = !V.intro.sheets; V.intro.sheets = 1; return again1 ? so.name + '.' : `Этаж ${s.f + 1}. ${so.name}. ${zak(so.n)}.` + (first ? ' Посмотрите на лист или назовите его номер.' : ''); }
    if (s.s === 'house') return again1 || how === 'back' ? null : `${s.t.m.short}. ${zak(s.t.n)}, ${flN(s.t.subs.length)}.`;
    return INTRO[s.s] ? TITLES[s.s] + '.' + (again1 ? '' : ' ' + INTRO[s.s]) : null;
  }
  const tb = o => B('tell', 'Рассказать', tell, { pri: 1, rep: 1, ...(o || {}) });
  /* ——— «Рассказать»: о том, что сейчас перед глазами. Каждая фраза видна строкой внизу ——— */
  function story() {
    const s = cur.s, dot = x => String(x).replace(/\s*·\s*/g, ', ').replace(/[.\s]*$/, '.');
    if (s === 'city') { const ids = ALLIDS(); return ['Это город законов Казахстана.', 'Каждое здание — ведомство, этаж — подсфера, окно — закон.', `Всего здесь ${zak(ids.length)}.`, `Красные окна — замечания или проверка. Таких ${num(ids, 'red')}.`, `Оранжевые — смежные акты. Их ${num(ids, '1')}.`]; }
    if (s === 'dir') { const d = cur.d, ids = d.towers.flatMap(lawsOf), top = d.towers.slice().sort((a, b) => probT(b) - probT(a))[0], n = num(ids, 'bad'); return [`Квартал «${d.name}».`, `Здесь ${vedN(d.towers.length)} и ${zak(ids.length)}.`, n ? `Проблемных ${n}.` : 'Замечаний нет.', probT(top) ? `Больше всего у ведомства ${top.m.short}: ${probT(top)}.` : null]; }
    if (s === 'house') { const t = cur.t, ids = lawsOf(t), a = num(ids, 'bad'), rs = reasons(ids); return [dot(t.m.name), `Здесь ${zak(ids.length)} на ${t.subs.length} ${plural(t.subs.length, 'этаже', 'этажах', 'этажах')}.`, a ? `Проблемных ${a}.` : 'Замечаний нет.', rs.length ? `Чаще всего они ${WHYN[rs[0].f]}. Таких ${rs[0].n}.` : null, `Этажи: ${t.subs.slice(0, 4).map(x => x.name.toLowerCase()).join('; ')}.`]; }
    if (s === 'in') { const so = cur.t.subs[cur.f], a = so.laws.filter(id => LAW[id].risk > 0), k = a.length ? so.laws.indexOf(a[0]) + 1 : 0; return [`Этаж ${cur.f + 1}, подсфера «${so.name}».`, `Здесь ${zak(so.n)}.`, a.length ? `Проблемных ${a.length}.` : 'Замечаний нет.', a.length ? dot(`Например, лист ${k}: ` + cut(LAW[a[0]].t, 10)) : null]; }
    if (s === 'law') { const l = LAW[cur.id], is = (l.issues || [])[0]; return [dot(cut(l.t, 18)), dot(l._sub.tower.m.name), dot(CT.STAT[l.st] || ''), is ? dot(is.title) : 'Замечаний нет.', is ? PLAIN[is.kind] || is.text : 'По названию закон ни с чем не пересекается.', is ? 'Это вывод ИИ по названию, его нужно сверить.' : null]; }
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
    /* левый стик вбок — обойти город слева или справа */
    const sx = DZ(g.axes[0]); if (Math.abs(sx) > .7 && !J.orb) { J.orb = 1; J.used = 1; orbit(sx > 0 ? 1 : -1); } else if (Math.abs(sx) < .3) J.orb = 0;
    if (cur.s !== 'city' && DZ(g.axes[1]) > .6) { if ((J.bk = (J.bk || 0) + 1) === 14) { J.used = 1; back(); } } else J.bk = 0;
    J.b = g.buttons.map(b => b.pressed);
    J.mx = DZ(g.axes[0]); J.my = DZ(g.axes[1]); J.up = std ? (g.buttons[7] ? g.buttons[7].value : 0) - (g.buttons[6] ? g.buttons[6].value : 0) : 0;
    /* правый стик поворачивает шагом через мягкое затемнение: плавное вращение всего мира укачивает */
    const r = DZ(g.axes[2]); if (Math.abs(r) > .6 && !J.turn && !fadeTo && !FL) { J.turn = 1; const s = -Math.sign(r) * 30 * D2R; fade(() => { P.turn += s; pillsOn(); }, 9); } else if (Math.abs(r) < .3) J.turn = 0;
  }
  function move(dt) {
    const want = FL && !FL.wait ? .5 : 0; ui.vig.material.opacity += (want - ui.vig.material.opacity) * Math.min(1, dt * 4); ui.vig.visible = ui.vig.material.opacity > .02;
  }

  /* ═══ касания, мышь, клавиши ═══ */
  let drag = null;
  const own = e => { if (!on) return false; if (e.target && (e.target.id === 'vr-x')) return false; e.stopImmediatePropagation(); return true; };
  stage.addEventListener('pointerdown', e => { if (!own(e)) return; drag = { x: e.clientX, y: e.clientY, m: 0 }; }, true);
  stage.addEventListener('pointermove', e => { if (!own(e) || !drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy); if (!H.raw && drag.m > 4) { H.my += dx * .0042; H.mp = clamp(H.mp + dy * .0042, -1.35, 1.35); } }, true);
  stage.addEventListener('pointerup', e => { if (!own(e)) return; const d = drag; drag = null; if (d && d.m < 9) { if (TOUCH && !document.fullscreenElement) full(); tapNow(); } }, true);
  stage.addEventListener('pointercancel', e => { if (own(e)) drag = null; }, true);
  ['wheel', 'pointerleave', 'contextmenu', 'touchstart', 'touchmove'].forEach(n => stage.addEventListener(n, e => { if (own(e) && e.cancelable && n !== 'touchstart') e.preventDefault(); }, { capture: true, passive: false }));
  addEventListener('keydown', e => {
    if (!on && e.key === 'Escape' && !$('vrs').hidden) { e.stopImmediatePropagation(); sheetOff(); return; }
    if (!on || e.ctrlKey || e.metaKey || e.altKey) return; e.stopImmediatePropagation(); const k = e.key;
    if (k === 'Escape') exit(); else if (k === 'Enter' || k === ' ') { e.preventDefault(); tapNow(); } else if (k === 'Backspace') { e.preventDefault(); back(); }
    else if (/^Arrow/.test(k) && !H.raw) { e.preventDefault(); H.my += k === 'ArrowLeft' ? .07 : k === 'ArrowRight' ? -.07 : 0; H.mp = clamp(H.mp + (k === 'ArrowUp' ? .07 : k === 'ArrowDown' ? -.07 : 0), -1.35, 1.35); }
  }, true);

  /* ═══ кадр ═══ */
  function uiFrame(dt) {
    fitFrame();
    flyFrame(dt);
    H.body = (H.body || 0) + (H.yaw - (H.body || 0)) * Math.min(1, dt / 5);      /* куда человек в среднем повёрнут телом */
    /* представиться или рассказать — когда уже прилетели */
    if (!FL && !ui.lifting && worldFade < .1 && clock > 2.6 && (!ui.main || ui.main.a > .6)) { if (V.wantTell) { if (!V.tell) tell(); } else if (V.hello) { const g = V.hello; V.hello = null; if (cur.s === 'city') caption(g, 6); say(g); } }
    /* переход: город мягко гаснет и загорается уже на новом месте; карточка при этом не дёргается */
    if (worldFade !== fadeTo) { worldFade = fadeTo ? Math.min(1, worldFade + dt * fadeV) : Math.max(0, worldFade - dt * fadeV * .75); if (worldFade >= 1 && fadeTo) { const cb = fadeCb; fadeCb = null; if (cb) cb(); fadeTo = 0; } }
    /* в перелёте город на середине пути слегка притухает — так полёт легче для глаз */
    const fp = FL && !FL.wait && CT.flight ? clamp(CT.flight.t, 0, 1) : -1, fd = fp < 0 ? 0 : .3 * Math.sin(Math.PI * fp);
    const want = Math.max(ui.modal && !FL && !ui.lifting ? .62 : 0, worldFade, fd); ui.dimA = (ui.dimA == null ? want : ui.dimA) + (want - (ui.dimA == null ? want : ui.dimA)) * Math.min(1, dt * 6); ui.dim.material.opacity = Math.max(worldFade * worldFade * (3 - 2 * worldFade), ui.dimA);      /* шторка с плавным началом и концом */ ui.dim.visible = ui.dim.material.opacity > .01;
    /* в полёте карточки нет; плашка бледнеет, пока смотрят на здание или лист, и не мешает подписи */
    const faint = G.now && !G.now.p && !G.now.mute && G.now.label && (G.pr || 0) > 0;
    for (const p of [ui.main, cap.p, ...ui.side, ...ui.pills]) if (p) { p.a = (FL || ui.lifting || (p.pill && worldFade > .3)) && p !== cap.p ? 0 : Math.min(1, p.a + dt * (p === cap.p ? 4 : 2.4)); p.k = (p.k == null ? 1 : p.k) + ((faint && (p.low || p.off) ? .1 : 1) - (p.k == null ? 1 : p.k)) * Math.min(1, dt * 9); p.me.material.opacity = p.a * p.k; }
    ui.dying = ui.dying.filter(p => { p.a -= dt * 7; p.me.material.opacity = Math.max(0, p.a); if (p.a <= 0) { kill(p); return false; } return true; });
    if (cap.p && (cap.left -= dt) <= 0) { cap.p.dead = true; ui.dying.push(cap.p); cap.p = null; cap.t = ''; }
    /* меню у ног: над городом — ниже, чтобы не закрывать кварталы */
    const mp = (P.gal ? -38 : place && place.k === 'house' ? -40 : -44) * D2R; if (Math.abs(mp - ui.menuP) > 1e-4) { ui.menuP += (mp - ui.menuP) * Math.min(1, dt * 3); if (Math.abs(mp - ui.menuP) < 1e-3) ui.menuP = mp; ui.menu.pitch = ui.menuP; put(ui.menu); }
    /* отвернулись надолго — карточка и меню плавно подъезжают следом */
    const off = wrapA(H.yaw - ui.menuYaw), lowLook = H.pitch < -19 * D2R; if (Math.abs(off) > 30 * D2R && !lowLook) ui.mv = 1; else if (Math.abs(off) < 3 * D2R || lowLook) ui.mv = 0;
    if (ui.mv) ui.menuYaw += off * Math.min(1, dt * 2.5); if (Math.abs(wrapA(ui.menu.yaw - ui.menuYaw)) > 1e-4) { ui.menu.yaw = ui.menuYaw; put(ui.menu); }
    for (const p of ui.side) if (ui.main && Math.abs(p.yaw - ui.main.yaw - p.off) > 1e-4) { p.yaw = ui.main.yaw + p.off; put(p); }
    if (ui.main && !FL && !ui.main.low) { const o = wrapA(H.yaw - ui.main.yaw); if (Math.abs(o) > 48 * D2R) ui.pt = (ui.pt || 0) + dt; else if (!ui.pm) ui.pt = 0; if (ui.pt > 1.1) ui.pm = 1; if (ui.pm) { ui.main.yaw += o * Math.min(1, dt * 2.5); ui.yaw = ui.main.yaw; put(ui.main); if (Math.abs(o) < 3 * D2R) { ui.pm = 0; ui.pt = 0; } } }
  }
  /* сайт живёт как обычно (люди, машины, раскрытие этажей), только смотрим мы его глазами */
  function world(dt) {
    CT.step(dt); CT.WINM.d1.visible = CT.WINM.d2.visible = false;      /* без мигающих точек над окнами */
    corrFrame(dt); pose(); padsFrame(dt); signsFrame(dt);
    const G2 = CT.G; if (G2.on) { G2.goalYaw = G2.yaw = 0; G2.grp.rotation.y = 0; const vz = -(G2.R || 6) * (G2.sheets.some(s => s.y < 0) ? .12 : .3);
      for (const s of G2.sheets) { if (s.glow) s.glow.material.opacity = C.blink ? .42 + .4 * blinkNow() : .72;      /* без мигания подсветки */
        /* лист под взглядом подаётся к вам и становится крупнее — так его можно прочитать */
        const p = s.g.position, dz = p.z - vz, k = 1 - .24 * s.h; p.set(p.x * k, p.y, vz + dz * k); s.g.scale.setScalar(1 + .14 * s.h); } }
    pose(); ui.h.quaternion.copy(H.q);
  }
  /* если телефон не успевает, понижаем чёткость, а не плавность */
  const Q = { n: 0, s: 0 };
  /* держим плавность около 60 кадров: тормозит — чуть снижаем чёткость, запас есть — возвращаем (не чаще раза в 1,5 с) */
  function perf(dt) {
    if (api.fixed || clock < 4) return; Q.n++; Q.s += dt; if (Q.n < 90) return; const a = Q.s / Q.n; Q.n = Q.s = 0;
    if (a > .024 && E.rs > .72) { E.rs = Math.max(.72, +(E.rs - .07).toFixed(2)); optics(); Q.good = 0; }
    else if (a < .0175 && E.rs < 1) { if (++Q.good >= 3) { E.rs = Math.min(1, +(E.rs + .05).toFixed(2)); optics(); Q.good = 0; } }
    else Q.good = 0;
  }
  function frame(dt) {
    if (!on) return; clock += dt; NOW = (performance.now() - T0) / 1000;
    if (diagFrame(dt) && cur && cur.s === 'diag' && ui.main && !ui.main.dead) repaint(ui.main, { b: SCREENS.diag().b });
    head(dt); pad(); if (!on) return; world(dt); move(dt); uiFrame(dt); gaze(dt); if (!on) return; voiceBeat(); if (!api.skip) render(); perf(dt);
    if (!api.warned && TOUCH && !H.raw && clock > 3 && !api.fixed) { api.warned = 1; caption('Датчик поворота молчит. Ведите пальцем по экрану.', 6); }
    /* Safari с полосами сдвигает картинку относительно линз — подсказываем один раз */
    if (!api.bars && IOS && !STANDALONE() && !N() && clock > 4 && Math.min(innerWidth, innerHeight) < Math.min(screen.width, screen.height) - 12) { api.bars = 1; caption('Полосы Safari сдвигают картинку. Откройте город с экрана «Домой» — будет на весь экран.', 7); }
  }
  let last = 0;
  function loop(now) { if (!on) return; const ms = now - last; last = now; if (!api.hold) frame(Math.min(.05, Math.max(0, ms / 1000))); requestAnimationFrame(loop); }
  return Object.assign(api, { SG, snd: () => ({ st: SFX.ac ? SFX.ac.state : 'none', n: SFX.cnt || 0, k: SFX.lastK || '' }), scr: () => cur && cur.s, list: () => list, flying: () => !!FL || !!ui.lifting, px: M_PX, open: openLaw, frame, ask, enter, exit, heard, run, ui, H, P, G, V, E, C, cap, J, optics, recenter, pose, aim: aimSite, look, data: () => ({ LAW, TOWERS, DIRS, TMAP }),
    state: () => ({ cur, hist: hist.length, list, law, place, worldFade, modal: ui.modal, say: ui.say, level: CT.S0.level, gal: P.gal, texts: (ui.main ? ui.main.texts : []).concat(ui.pills.flatMap(p => p.texts), cap.t ? [cap.t] : []), hits: ui.main ? ui.main.hits.map(h => h.b.id) : [], menu: ui.menu ? ui.menu.texts : [] }) });
})();
