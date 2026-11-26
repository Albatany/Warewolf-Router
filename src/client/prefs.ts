// Preferensi per perangkat (hanya kenyamanan lokal; aman bila penyimpanan diblokir).
import { useEffect, useState } from 'react';

export interface Prefs { reduceMotion: boolean; light: boolean; narrator: boolean }
const KEY = 'mds-prefs';
const DEFAULT: Prefs = { reduceMotion: false, light: false, narrator: false };

function read(): Prefs {
  try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULT; }
}

export function usePrefs(): [Prefs, (p: Partial<Prefs>) => void] {
  const [p, setP] = useState<Prefs>(read);
  useEffect(() => {
    const os = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    document.documentElement.classList.toggle('reduce-motion', p.reduceMotion || p.light || os);
    document.documentElement.classList.toggle('light-mode', p.light);
  }, [p]);
  const update = (x: Partial<Prefs>) => setP((old) => {
    const n = { ...old, ...x };
    try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* abaikan */ }
    return n;
  });
  return [p, update];
}

export function osReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
