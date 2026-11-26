// Narasi publik. Hanya memakai informasi yang boleh diketahui semua orang.
import type { Announcement, Outcome, Phase, Seat } from './engine';
import { LOCATION_NAME, type Mode } from './roles';

export type Sound = 'dayung' | 'kentongan' | 'surat' | 'putusan' | 'akhir' | 'lonceng' | null;

export interface Narration { title: string; line: string; extra: string[]; sound: Sound }

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} dan ${names[names.length - 1]}`;
}

/** Urutan giliran: "A, lalu B" atau "A, B, lalu C". */
export function joinTurns(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')}, lalu ${names[names.length - 1]}`;
}

export interface NarrateInput {
  phase: Phase;
  round: number;
  mode: Mode;
  announce: Announcement | null;
  candidates: Seat[] | null;
  outcome: Outcome | null;
  nick: (s: Seat) => string;
}

export function narrate(x: NarrateInput): Narration {
  const n = x.nick;
  const a = x.announce;
  switch (x.phase) {
    case 'deal':
      return { title: 'Kartu dibagikan', line: 'Tahan segel di HP untuk mengintip kartumu. Jangan perlihatkan ke siapa pun.', extra: [], sound: 'lonceng' };
    case 'senja':
      return { title: 'Malam pun tiba', line: 'Malam pun tiba. Tutup pintu kalian.', extra: [], sound: 'dayung' };
    case 'malam':
      return {
        title: `Malam ke-${x.round}`,
        line: x.mode === 'jejak'
          ? 'Pilih ke mana kamu pergi malam ini, atau tetap di rumah. Yang punya tugas, kerjakan diam-diam.'
          : 'Yang punya tugas, kerjakan diam-diam. Yang lain, tutup lenteranya.',
        extra: [], sound: null,
      };
    case 'fajar': {
      if (!a || a.kind !== 'dawn') return { title: 'Fajar', line: 'Hari mulai terang.', extra: [], sound: 'kentongan' };
      const line = a.victims.length
        ? `Pagi ini, ${joinNames(a.victims.map(n))} tidak menjawab panggilan.`
        : 'Pagi ini, semua warga menjawab panggilan.';
      const extra: string[] = [];
      if (a.trail && 'hidden' in a.trail) extra.push('Kabut tebal menutup jejak pagi ini.');
      else if (a.trail) extra.push(`Semalam, ${a.trail.count === 0 ? 'tak seorang pun' : `${a.trail.count} orang`} singgah di ${LOCATION_NAME[a.trail.loc]}.`);
      for (const w of a.wills) extra.push(`Wasiat ${n(w.seat)}: “${w.text}”`);
      return { title: `Fajar hari ke-${x.round}`, line, extra, sound: 'kentongan' };
    }
    case 'ramalan':
      return { title: 'Sebelum balai dibuka', line: 'Diam sejenak. Ingat-ingat siapa ke mana semalam.', extra: [], sound: null };
    case 'musyawarah':
      return { title: 'Musyawarah di balai', line: 'Letakkan HP. Sekarang waktunya bicara.', extra: [], sound: 'lonceng' };
    case 'voting':
      return { title: 'Voting', line: 'Pilih satu nama di HP masing-masing, lalu kunci. Boleh abstain.', extra: [], sound: null };
    case 'seri': {
      const tie = a && a.kind === 'tie' ? a.tie : x.candidates ?? [];
      return { title: 'Suara seri', line: `${joinNames(tie.map(n))} sama kuat. Masing-masing dapat giliran membela diri.`, extra: countsLine(a, n), sound: 'surat' };
    }
    case 'pembelaan': {
      const c = x.candidates ?? [];
      return { title: 'Pembelaan', line: `Giliran membela diri: ${joinTurns(c.map(n))}. Yang lain dengarkan dulu.`, extra: [], sound: null };
    }
    case 'votingUlang': {
      const c = x.candidates ?? [];
      return { title: 'Voting ulang', line: `Pilih di antara ${joinNames(c.map(n))}, atau abstain.`, extra: [], sound: null };
    }
    case 'putusan': {
      if (!a || a.kind !== 'verdict') return { title: 'Putusan', line: '', extra: [], sound: 'putusan' };
      let line = '';
      if (a.result === 'eliminated' && a.eliminated != null) line = `Balai memutuskan: ${n(a.eliminated)} meninggalkan kampung.`;
      else if (a.result === 'tie') line = 'Suara masih seri. Tak ada yang disingkirkan hari ini.';
      else line = a.revote ? 'Semua abstain. Tak ada yang disingkirkan hari ini.' : 'Semua abstain. Hari ditutup tanpa keputusan.';
      const extra = countsLine(a, n);
      if (a.also.length) extra.push(`${joinNames(a.also.map(n))} ikut gugur bersamanya.`);
      for (const w of a.wills) extra.push(`Wasiat ${n(w.seat)}: “${w.text}”`);
      return { title: 'Putusan balai', line, extra, sound: 'putusan' };
    }
    case 'akhir': {
      const o = x.outcome;
      const title = !o ? 'Selesai' : o.winner === 'kampung' ? 'Kampung menang' : o.winner === 'serigala' ? 'Serigala menang' : o.winner === 'seri' ? 'Seri' : 'Pertandingan dibatalkan';
      return { title, line: o?.reason ?? '', extra: [], sound: 'akhir' };
    }
  }
}

function countsLine(a: Announcement | null, n: (s: Seat) => string): string[] {
  if (!a || (a.kind !== 'tie' && a.kind !== 'verdict')) return [];
  if (!a.counts.length) return [`Abstain: ${a.abstain}.`];
  return [`${a.counts.map((c) => `${n(c.seat)} ${c.n}`).join(' · ')} · abstain ${a.abstain}`];
}

export const PHASE_LABEL: Record<Phase, string> = {
  deal: 'Pembagian kartu', senja: 'Senja', malam: 'Malam', fajar: 'Fajar', ramalan: 'Jendela ramalan',
  musyawarah: 'Musyawarah', voting: 'Voting', seri: 'Seri', pembelaan: 'Pembelaan', votingUlang: 'Voting ulang',
  putusan: 'Putusan', akhir: 'Akhir',
};
