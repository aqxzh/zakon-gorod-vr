/* Мост приложения: то, чего нет у страницы внутри приложения, берём у телефона.
   vr.js видит только window.ZGNative и не знает, iPhone это или Android. */
import { Capacitor, SystemBars } from '@capacitor/core';
import { SpeechRecognition as SR } from '@capacitor-community/speech-recognition';
import { TextToSpeech as TTS } from '@capacitor-community/text-to-speech';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { ScreenOrientation } from '@capacitor/screen-orientation';

const sleep = ms => new Promise(r => setTimeout(r, ms)), quiet = p => Promise.resolve(p).catch(() => {});
let sess = 0, act = null, lastStop = 0, ready = null;

function listeners() {
  return ready || (ready = Promise.all([
    SR.addListener('partialResults', d => { if (act && d.matches && d.matches[0]) { act.beat = Date.now(); act.cb.part(d.matches[0]); } }),
    /* «остановлено» приходит раньше последнего результата — даём ему долететь */
    SR.addListener('listeningState', d => { if (act && d.status === 'stopped') { const a = act; setTimeout(() => finish(a, 'end'), 900); } }),
  ]));
}
function finish(a, why) { if (act !== a) return; act = null; lastStop = Date.now(); clearInterval(a.poll); a.cb.end(why); }

async function hear(cb) {
  stopHear(); const id = ++sess;
  try {
    let p = await SR.checkPermissions();
    if (p.speechRecognition !== 'granted') p = await SR.requestPermissions();
    if (id !== sess) return;
    if (p.speechRecognition !== 'granted') return cb.end('denied');
    await listeners();
    const rest = 650 - (Date.now() - lastStop); if (rest > 0) await sleep(rest);      /* iPhone не любит запуск сразу после остановки */
    if (id !== sess) return;
    const a = act = { cb, beat: Date.now() };
    await SR.start({ language: 'ru-RU', maxResults: 5, partialResults: true, popup: false });
    /* на Android тишина заканчивает слух без всякого события — проверяем сами */
    a.poll = setInterval(async () => { if (act !== a) return clearInterval(a.poll); const s = await SR.isListening().catch(() => ({ listening: false })); if (!s.listening && Date.now() - a.beat > 1500) finish(a, 'end'); }, 1000);
  } catch (e) { if (id === sess) { act = null; lastStop = Date.now(); cb.end(/permission|denied/i.test(String(e && e.message)) ? 'denied' : 'err'); } }
}
/* на Android stop() не отвечает, поэтому ответа не ждём */
function stopHear() { sess++; if (!act) return; clearInterval(act.poll); act = null; lastStop = Date.now(); quiet(SR.stop()); }

if (Capacitor.isNativePlatform()) {
  window.ZGNative = {
    platform: Capacitor.getPlatform(), hear, stopHear,
    say: (t, rate, vol) => TTS.speak({ text: t, lang: 'ru-RU', rate: rate || 1.0, pitch: 1.0, volume: vol || 1.0, category: 'playback' }),
    hush: () => quiet(TTS.stop()),
    awake: v => quiet(v ? KeepAwake.keepAwake() : KeepAwake.allowSleep()),
    landscape: v => { quiet(v ? SystemBars.hide() : SystemBars.show()); return quiet(v ? ScreenOrientation.lock({ orientation: 'landscape' }) : ScreenOrientation.unlock()); },
  };
}
