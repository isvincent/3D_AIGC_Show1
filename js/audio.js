// =========================================================
// 音訊模組：Tone.js 合成鐘聲、介面音效、風扇/冷氣環境音
// 另含 Web Speech API 中文語音朗讀
// =========================================================
const A = {
  ready: false,
  enabled: true,
  tts: true,
  nodes: {},
};

function T() { return window.Tone; }

export async function initAudio() {
  if (A.ready || !T()) return A.ready;
  try {
    await T().start();
    const Tone = T();
    const master = new Tone.Volume(-6).toDestination();
    const reverb = new Tone.Reverb({ decay: 2.2, wet: 0.25 }).connect(master);

    // 鐘聲：FM 合成近似校園電子鐘
    A.nodes.bell = new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 3.01, modulationIndex: 12,
      envelope: { attack: 0.002, decay: 1.6, sustain: 0, release: 1.6 },
      modulationEnvelope: { attack: 0.002, decay: 0.6, sustain: 0, release: 0.5 },
      volume: -10,
    }).connect(reverb);

    // 介面點擊
    A.nodes.click = new Tone.MembraneSynth({ pitchDecay: 0.008, octaves: 4, envelope: { attack: 0.001, decay: 0.12, sustain: 0 }, volume: -18 }).connect(master);
    // 提示音 / 答對答錯
    A.nodes.chime = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.01, decay: 0.3, sustain: 0.1, release: 0.6 }, volume: -12 }).connect(reverb);
    // 鍵盤打字
    A.nodes.key = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.03, sustain: 0 }, volume: -26 }).connect(master);
    // 門、物件移動
    A.nodes.thud = new Tone.MembraneSynth({ pitchDecay: 0.05, octaves: 2, envelope: { attack: 0.001, decay: 0.3, sustain: 0 }, volume: -14 }).connect(master);

    // 風扇環境音（褐噪 + 低通）
    const fanFilter = new Tone.AutoFilter({ frequency: 2.2, baseFrequency: 180, octaves: 1.2, depth: 0.4 }).connect(master).start();
    A.nodes.fan = new Tone.Noise('brown').connect(fanFilter);
    A.nodes.fan.volume.value = -34;
    // 冷氣環境音
    const acFilter = new Tone.Filter(600, 'lowpass').connect(master);
    A.nodes.ac = new Tone.Noise('pink').connect(acFilter);
    A.nodes.ac.volume.value = -38;

    A.master = master;
    A.ready = true;
  } catch (e) {
    console.warn('Audio init failed', e);
  }
  return A.ready;
}

export function setSound(on) {
  A.enabled = on;
  if (A.master) A.master.mute = !on;
  if (!on) stopSpeak();
}
export const soundOn = () => A.enabled;
export function setTTS(on) { A.tts = on; if (!on) stopSpeak(); }
export const ttsOn = () => A.tts;

function ok() { return A.ready && A.enabled; }

export function sfx(name) {
  if (!ok()) return;
  const Tone = T();
  const now = Tone.now();
  try {
    switch (name) {
      case 'click': A.nodes.click.triggerAttackRelease('C5', '32n', now); break;
      case 'pop': A.nodes.chime.triggerAttackRelease(['E5'], '16n', now); break;
      case 'slide': A.nodes.chime.triggerAttackRelease(['G4', 'C5'], '16n', now); break;
      case 'right':
        A.nodes.chime.triggerAttackRelease(['C5', 'E5'], '16n', now);
        A.nodes.chime.triggerAttackRelease(['G5', 'C6'], '8n', now + 0.12); break;
      case 'wrong': A.nodes.chime.triggerAttackRelease(['D#4', 'A3'], '8n', now); break;
      case 'key':
        for (let i = 0; i < 6; i++) A.nodes.key.triggerAttackRelease('64n', now + i * 0.09 + Math.random() * 0.03);
        break;
      case 'door': A.nodes.thud.triggerAttackRelease('A1', '8n', now); break;
      case 'drag': A.nodes.thud.triggerAttackRelease('E2', '16n', now); break;
      case 'switch': A.nodes.click.triggerAttackRelease('G6', '64n', now); break;
      case 'robot':
        ['C6', 'E6', 'G6', 'B6'].forEach((n, i) => A.nodes.chime.triggerAttackRelease(n, '32n', now + i * 0.06)); break;
      case 'hand': A.nodes.chime.triggerAttackRelease(['A5'], '32n', now); break;
    }
  } catch (e) { /* 忽略音效錯誤 */ }
}

// 校園鐘聲（西敏寺鐘聲旋律，傳統公版旋律）
export function bell() {
  if (!ok()) return 0;
  const Tone = T();
  const seq = [['E5', 'C5', 'D5', 'G4'], ['G4', 'D5', 'E5', 'C5']];
  let t = Tone.now() + 0.05;
  const step = 0.62;
  for (let r = 0; r < 2; r++) for (const s of seq) for (const n of s) { A.nodes.bell.triggerAttackRelease(n, 1.2, t); t += step; }
  return (t - Tone.now()) * 1000;
}

export function setAmbient(name, on) {
  if (!A.ready) return;
  const n = A.nodes[name];
  if (!n) return;
  try {
    if (on && n.state !== 'started') n.start();
    if (!on && n.state === 'started') n.stop();
  } catch (e) { /* noop */ }
}

// ---------- 語音朗讀 ----------
let zhVoice = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const vs = speechSynthesis.getVoices();
  zhVoice = vs.find(v => /zh[-_]TW/i.test(v.lang)) || vs.find(v => /zh/i.test(v.lang)) || null;
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}

export function speak(text, { rate = 1.05, pitch = 1, onend } = {}) {
  if (!A.tts || !A.enabled || !('speechSynthesis' in window)) { onend && setTimeout(onend, Math.max(2500, text.length * 180)); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[『』「」➔]/g, ' '));
  u.lang = 'zh-TW';
  if (zhVoice) u.voice = zhVoice;
  u.rate = rate; u.pitch = pitch;
  if (onend) { u.onend = onend; u.onerror = onend; }
  speechSynthesis.speak(u);
}
export function stopSpeak() { if ('speechSynthesis' in window) speechSynthesis.cancel(); }
