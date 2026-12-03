import type { Granularity, PresetKey } from '../types/recharge';

export const DAY_MS = 86_400_000;
export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const MON_IDX: Record<string, number> = {
  january: 1, jan: 1, '1': 1, '01': 1,
  february: 2, feb: 2, '2': 2, '02': 2,
  march: 3, mar: 3, '3': 3, '03': 3,
  april: 4, apr: 4, '4': 4, '04': 4,
  may: 5, '5': 5, '05': 5,
  june: 6, jun: 6, '6': 6, '06': 6,
  july: 7, jul: 7, '7': 7, '07': 7,
  august: 8, aug: 8, '8': 8, '08': 8,
  september: 9, sep: 9, sept: 9, '9': 9, '09': 9,
  october: 10, oct: 10, '10': 10,
  november: 11, nov: 11, '11': 11,
  december: 12, dec: 12, '12': 12,
};

export function dt(d0: number, i: number): Date {
  return new Date(d0 + i * DAY_MS);
}

export function iso(d0: number, i: number): string {
  return dt(d0, i).toISOString().slice(0, 10);
}

export function fromIso(d0: number, s: string): number {
  return Math.round((Date.parse(`${s}T00:00:00Z`) - d0) / DAY_MS);
}

export function dow(d0: number, i: number): number {
  return dt(d0, i).getUTCDay();
}

export function ym(d0: number, i: number): number {
  const d = dt(d0, i);
  return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1;
}

export function fmtDay(d0: number, i: number): string {
  const d = dt(d0, i);
  return `${String(d.getUTCDate()).padStart(2, '0')} ${MON[d.getUTCMonth()]} ${String(d.getUTCFullYear()).slice(2)}`;
}

export function fmtFullDay(d0: number, i: number): string {
  return fmtDay(d0, i).replace(/ (\d\d)$/, ' 20$1');
}

export function bkey(d0: number, i: number, gran: Granularity): number {
  if (gran === 'day') return i;
  if (gran === 'week') return i - ((dow(d0, i) + 6) % 7);
  return ym(d0, i);
}

export function blabel(d0: number, k: number, gran: Granularity): string {
  if (gran === 'month') {
    return `${MON[(k % 100) - 1]} ${String(Math.floor(k / 100)).slice(2)}`;
  }
  if (gran === 'week') {
    return `Wk ${fmtDay(d0, k)}`;
  }
  return fmtDay(d0, k);
}

export function buckets(d0: number, from: number, to: number, gran: Granularity): number[] {
  const out: number[] = [];
  let last: number | null = null;
  for (let i = from; i <= to; i++) {
    const k = bkey(d0, i, gran);
    if (k !== last) {
      out.push(k);
      last = k;
    }
  }
  return out;
}

export function computePresetRange(
  preset: PresetKey,
  d0: number,
  last: number,
  currentGran: Granularity
): { from: number; to: number; gran: Granularity } {
  const t = last;
  const d = dt(d0, t);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const at = (yy: number, mm: number, dd: number) => Math.round((Date.UTC(yy, mm, dd) - d0) / DAY_MS);

  let from = Math.max(0, t - 27);
  let to = t;
  let gran = currentGran;

  if (preset === '7') {
    from = Math.max(0, t - 6);
    to = t;
    gran = 'day';
  } else if (preset === '28') {
    from = Math.max(0, t - 27);
    to = t;
    gran = 'day';
  } else if (preset === 'mtd') {
    from = Math.max(0, at(y, m, 1));
    to = t;
  } else if (preset === 'lm') {
    from = Math.max(0, at(y, m - 1, 1));
    to = Math.max(from, at(y, m, 0));
  } else if (preset === 'ytd') {
    from = Math.max(0, at(y, 0, 1));
    to = t;
    if (gran === 'day') gran = 'month';
  } else if (preset === 'py') {
    from = Math.max(0, at(y - 1, 0, 1));
    to = Math.min(t, Math.max(from, at(y - 1, 11, 31)));
    if (gran === 'day') gran = 'month';
  } else if (preset === 'ppy') {
    from = Math.max(0, at(y - 2, 0, 1));
    to = Math.min(t, Math.max(from, at(y - 2, 11, 31)));
    if (gran === 'day') gran = 'month';
  } else if (preset === 'all') {
    from = 0;
    to = t;
    if (gran === 'day') gran = 'month';
  }

  return { from, to, gran };
}

export function K(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e6) return `K${(v / 1e6).toFixed(2)}M`;
  if (a >= 1e3) return `K${(v / 1e3).toFixed(1)}k`;
  return `K${v.toFixed(0)}`;
}

export function N(v: number): string {
  return Math.round(v).toLocaleString('en-US');
}

export function pct(v: number | null): string {
  if (v == null || !isFinite(v)) return '–';
  return `${v > 0 ? '+' : ''}${(v * 100).toFixed(1)}%`;
}

export function dcls(v: number | null): 'up' | 'down' | '' {
  if (v == null || !isFinite(v) || Math.abs(v) < 0.0005) return '';
  return v > 0 ? 'up' : 'down';
}

export function arrow(v: number | null): string {
  if (v == null || !isFinite(v) || Math.abs(v) < 0.0005) return '';
  return v > 0 ? '▲ ' : '▼ ';
}

export function chg(a: number, b: number): number | null {
  return b && isFinite(b) ? a / b - 1 : null;
}
