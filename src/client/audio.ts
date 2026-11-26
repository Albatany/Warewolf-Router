// Bunyi disintesis di perangkat (orisinal, tanpa berkas, tanpa internet).
import { useEffect, useRef } from 'react';
import type { Sound } from '../shared/narrative';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

export function unlockAudio(): boolean {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    if (!master) { master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination); }
    return true;
  } catch { return false; }
}

function noise(dur: number) {
  const c = ctx!;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  return src;
}

function env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

function tone(freq: number, t: number, peak: number, decay: number, type: OscillatorType = 'sine', to?: number) {
  const c = ctx!;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + decay);
  env(g, t, peak, 0.005, decay);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + decay + 0.05);
}

function splash(t: number, peak = 0.5) {
  const c = ctx!;
  const n = noise(0.6);
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(500, t);
  f.frequency.exponentialRampToValueAtTime(2400, t + 0.35);
  f.Q.value = 0.8;
  const g = c.createGain();
  env(g, t, peak, 0.04, 0.5);
  n.connect(f).connect(g).connect(master!);
  n.start(t);
  n.stop(t + 0.6);
}

const SOUNDS: Record<Exclude<Sound, null>, (t: number) => void> = {
  // satu dayung terakhir, lalu tetes air
  dayung: (t) => {
    tone(110, t, 0.25, 0.18, 'sine', 70);
    splash(t + 0.02, 0.45);
    [0.55, 0.78, 1.05].forEach((d, i) => tone(1500 + i * 260, t + d, 0.06, 0.12, 'sine', 900));
  },
  // kentongan bambu: tok-tok-tok, dua kali
  kentongan: (t) => {
    [0, 0.22, 0.44, 0.95, 1.17, 1.39].forEach((d) => { tone(820, t + d, 0.5, 0.11, 'triangle'); tone(1640, t + d, 0.12, 0.06); });
  },
  lonceng: (t) => { tone(660, t, 0.25, 1.6); tone(1320, t, 0.08, 1.1); tone(990, t + 0.01, 0.05, 0.9); },
  surat: (t) => { splash(t, 0.12); tone(180, t + 0.05, 0.2, 0.15, 'sine', 120); },
  putusan: (t) => { [0, 0.5].forEach((d) => { tone(96, t + d, 0.6, 0.6, 'sine', 60); splash(t + d, 0.08); }); },
  akhir: (t) => { [392, 440, 523, 587, 659].forEach((f, i) => tone(f, t + i * 0.28, 0.18, 0.9, 'triangle')); },
};

export function playSound(name: Sound) {
  if (!name || !ctx || !master) return;
  // Pencatat opsional untuk uji otomatis (tidak aktif kecuali halaman uji mendefinisikannya).
  (window as unknown as { __mdsSoundLog?: string[] }).__mdsSoundLog?.push(name);
  if (ctx.state !== 'running') return;
  SOUNDS[name](ctx.currentTime + 0.03);
}

/** Narator suara memakai suara Bahasa Indonesia yang terpasang di perangkat (bila ada). */
export function localIndonesianVoice(): SpeechSynthesisVoice | null {
  if (!('speechSynthesis' in window)) return null;
  return speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith('id') && v.localService) ?? null;
}

export function speak(text: string) {
  const v = localIndonesianVoice();
  if (!v || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v;
  u.lang = v.lang;
  u.rate = 0.95;
  speechSynthesis.speak(u);
}

/**
 * Satu bunyi per peristiwa. Snapshot pertama sesudah tersambung hanya menjadi patokan,
 * jadi membuka ulang tab tidak mengulang bunyi lama.
 */
export function useCue(key: string | null, seq: number | null, enabled: boolean, onCue: () => void) {
  const base = useRef<string | null>(null);
  useEffect(() => {
    if (!key || seq == null) return;
    const store = `mds-cue-${key}`;
    let last = -1;
    try { last = Number(sessionStorage.getItem(store) ?? -1); } catch { /* mode privat */ }
    const first = base.current !== key;
    base.current = key;
    if (seq <= last) return;
    try { sessionStorage.setItem(store, String(seq)); } catch { /* abaikan */ }
    if (first) return; // patokan awal: jangan bunyikan fase yang sudah berjalan
    if (enabled) onCue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, seq, enabled]);
}
