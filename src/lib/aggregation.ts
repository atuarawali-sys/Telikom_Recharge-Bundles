import type {
  DrillRow,
  Granularity,
  MetricMode,
  NetworkFilter,
  RechargeData,
} from '../types/recharge';
import { bkey, blabel, buckets, chg, dow, dt } from './dateAndFormat';

export const netOK = {
  rech: (n: number, net: NetworkFilter) => net === 'all' || (net === 'mobile' ? n === 0 : n > 0),
  chan: (n: number, net: NetworkFilter) =>
    net === 'all' || (net === 'mobile' ? n === 0 : n === 1 || n === 2),
  plan: (n: number, net: NetworkFilter) => net === 'all' || (net === 'mobile' ? n === 0 : n === 1),
  subs: (n: number, net: NetworkFilter) => net === 'all' || (net === 'mobile' ? n === 0 : n > 0),
};

export function priorRange(from: number, to: number): [number, number] {
  const span = to - from + 1;
  return from - span < 0 ? [1, 0] : [from - span, from - 1];
}

export function lastYearRange(from: number, to: number): [number, number] {
  return from - 364 < 0 ? [1, 0] : [from - 364, to - 364];
}

export function aggregateRows<R extends readonly number[]>(
  rows: R[],
  f: number,
  t: number,
  d0: number,
  gran: Granularity,
  ent: (r: R) => number | null,
  vals: number[],
  withSeries: boolean
): {
  tot: Map<number, number[]>;
  ser: Map<number, Map<number, number[]>> | null;
} {
  const tot = new Map<number, number[]>();
  const ser = withSeries ? new Map<number, Map<number, number[]>>() : null;

  for (const r of rows) {
    const d = r[0];
    if (d < f || d > t) continue;
    const e = ent(r);
    if (e == null) continue;

    let o = tot.get(e);
    if (!o) {
      o = vals.map(() => 0);
      tot.set(e, o);
    }
    for (let j = 0; j < vals.length; j++) {
      o[j] += r[vals[j]];
    }

    if (ser) {
      const k = bkey(d0, d, gran);
      let m = ser.get(e);
      if (!m) {
        m = new Map<number, number[]>();
        ser.set(e, m);
      }
      let s = m.get(k);
      if (!s) {
        s = vals.map(() => 0);
        m.set(k, s);
      }
      for (let j = 0; j < vals.length; j++) {
        s[j] += r[vals[j]];
      }
    }
  }

  return { tot, ser };
}

export interface StripMetrics {
  value: number;
  valuePrior: number | null;
  valueLy: number | null;
  count: number;
  countPrior: number | null;
  countLy: number | null;
  avgRech: number;
  avgRechPrior: number | null;
  avgRechLy: number | null;
  avgDailyValue: number;
  subsPerDay: number | null;
  subsPrior: number | null;
  subsLy: number | null;
}

export function computeStripMetrics(
  data: RechargeData,
  d0: number,
  from: number,
  to: number,
  gran: Granularity,
  net: NetworkFilter
): StripMetrics {
  const rechRows = data.rech?.rows ?? [];
  const subsDaily = data.subs?.daily ?? [];
  const ent = (r: [number, number, number, number]) => (netOK.rech(r[1], net) ? 0 : null);
  const [pf, pt] = priorRange(from, to);
  const [lf, lt] = lastYearRange(from, to);

  const cur = aggregateRows(rechRows, from, to, d0, gran, ent, [2, 3], false).tot.get(0) ?? [0, 0];
  const pr = aggregateRows(rechRows, pf, pt, d0, gran, ent, [2, 3], false).tot.get(0) ?? [NaN, NaN];
  const ly = aggregateRows(rechRows, lf, lt, d0, gran, ent, [2, 3], false).tot.get(0) ?? [NaN, NaN];

  const subsAvg = (f: number, t: number): number | null => {
    if (f > t) return null;
    const m = new Map<number, number>();
    for (const r of subsDaily) {
      if (r[0] < f || r[0] > t || !netOK.subs(r[1], net)) continue;
      m.set(r[0], (m.get(r[0]) ?? 0) + r[2]);
    }
    let s = 0;
    let n = 0;
    for (const v of m.values()) {
      s += v;
      n++;
    }
    return n ? s / n : null;
  };

  const sc = subsAvg(from, to);
  const sp = subsAvg(pf, pt);
  const sl = subsAvg(lf, lt);
  const span = Math.max(1, to - from + 1);

  const avgCur = cur[1] ? cur[0] / cur[1] : NaN;
  const avgPr = pr[1] ? pr[0] / pr[1] : NaN;
  const avgLy = ly[1] ? ly[0] / ly[1] : NaN;

  return {
    value: cur[0],
    valuePrior: chg(cur[0], pr[0]),
    valueLy: chg(cur[0], ly[0]),
    count: cur[1],
    countPrior: chg(cur[1], pr[1]),
    countLy: chg(cur[1], ly[1]),
    avgRech: cur[1] ? cur[0] / cur[1] : 0,
    avgRechPrior: chg(avgCur, avgPr),
    avgRechLy: chg(avgCur, avgLy),
    avgDailyValue: cur[0] / span,
    subsPerDay: sc,
    subsPrior: sc != null && sp != null ? chg(sc, sp) : null,
    subsLy: sc != null && sl != null ? chg(sc, sl) : null,
  };
}

export interface ChartSeriesItem {
  id: number;
  label: string;
  colorIndex: number;
  data: number[];
}

export interface EntityBreakdown {
  rows: DrillRow[];
  labels: string[];
  series: ChartSeriesItem[];
  topIds: Map<number, number>; // id -> colorIndex (0..5)
}

export function computeEntityBreakdown<R extends readonly number[]>(params: {
  rawRows: R[];
  from: number;
  to: number;
  d0: number;
  gran: Granularity;
  metric: MetricMode;
  vals: number[];
  hasQty: boolean;
  ent: (r: R) => number | null;
  nameOf: (id: number) => string;
  subOf?: (id: number) => string;
}): EntityBreakdown {
  const { rawRows, from, to, d0, gran, metric, vals, hasQty, ent, nameOf, subOf } = params;
  const [pf, pt] = priorRange(from, to);
  const [lf, lt] = lastYearRange(from, to);

  const cur = aggregateRows(rawRows, from, to, d0, gran, ent, vals, true);
  const pr = aggregateRows(rawRows, pf, pt, d0, gran, ent, vals, false).tot;
  const ly = aggregateRows(rawRows, lf, lt, d0, gran, ent, vals, false).tot;

  const rows: DrillRow[] = [...cur.tot.entries()]
    .map(([id, v]) => ({
      id,
      name: nameOf(id),
      sub: subOf ? subOf(id) : '',
      a: v[0],
      q: hasQty ? v[1] : 0,
      pa: (pr.get(id) ?? [0])[0],
      la: (ly.get(id) ?? [0])[0],
    }))
    .filter((r) => r.a !== 0 || r.q !== 0);

  const metricIdx = metric === 'q' && hasQty ? 1 : 0;
  const top = rows
    .slice()
    .sort((x, y) => (metricIdx ? y.q - x.q : y.a - x.a))
    .slice(0, 6);

  const topIds = new Map<number, number>(top.map((r, i) => [r.id, i]));
  const bk = buckets(d0, from, to, gran);
  const labels = bk.map((k) => blabel(d0, k, gran));

  const series: ChartSeriesItem[] = top.map((r, i) => ({
    id: r.id,
    label: r.name,
    colorIndex: i,
    data: bk.map((k) => {
      const s = cur.ser?.get(r.id)?.get(k);
      return s ? s[metricIdx] : 0;
    }),
  }));

  return { rows, labels, series, topIds };
}

export interface FrequencyRow {
  k: number;
  label: string;
  a: number;
  q: number;
  avg: number;
  subs: number | null;
  rps: number | null;
  vps: number | null;
  n: number;
  basis: string;
}

export interface FrequencySummary {
  rows: FrequencyRow[];
  hasRps: boolean;
  weekdayHasSubs: boolean;
  weekdayOrder: number[];
  weekdayData: {
    rps: (number | null)[];
    a: number[];
    q: number[];
  };
  domData: number[];
}

export function computeFrequencyData(
  data: RechargeData,
  d0: number,
  from: number,
  to: number,
  gran: Granularity,
  net: NetworkFilter
): FrequencySummary {
  const rechRows = data.rech?.rows ?? [];
  const subsDaily = data.subs?.daily ?? [];
  const subsMonthly = data.subs?.monthly ?? [];
  const bk = buckets(d0, from, to, gran);

  const byB = new Map<number, { a: number; q: number; days: Set<number> }>();
  const byDay = new Map<number, { a: number; q: number }>();

  for (const r of rechRows) {
    if (r[0] < from || r[0] > to || !netOK.rech(r[1], net)) continue;
    const k = bkey(d0, r[0], gran);
    const o = byB.get(k) ?? { a: 0, q: 0, days: new Set<number>() };
    o.a += r[2];
    o.q += r[3];
    o.days.add(r[0]);
    byB.set(k, o);

    const dd = byDay.get(r[0]) ?? { a: 0, q: 0 };
    dd.a += r[2];
    dd.q += r[3];
    byDay.set(r[0], dd);
  }

  const subsD = new Map<number, number>();
  for (const r of subsDaily) {
    if (r[0] < from || r[0] > to || !netOK.subs(r[1], net)) continue;
    subsD.set(r[0], (subsD.get(r[0]) ?? 0) + r[2]);
  }

  const subsM = new Map<number, number>();
  for (const r of subsMonthly) {
    if (!netOK.subs(r[1], net)) continue;
    subsM.set(r[0], (subsM.get(r[0]) ?? 0) + r[2]);
  }

  const rows: FrequencyRow[] = bk.map((k) => {
    const o = byB.get(k) ?? { a: 0, q: 0, days: new Set<number>() };
    let subs: number | null = null;
    let rps: number | null = null;
    let basis = '';

    if (gran === 'month') {
      subs = subsM.get(k) ?? null;
      rps = subs ? o.q / subs : null;
      basis = 'per month';
    } else {
      let s = 0;
      let n = 0;
      let qq = 0;
      let aa = 0;
      for (const d of o.days) {
        if (subsD.has(d)) {
          s += subsD.get(d)!;
          qq += byDay.get(d)?.q ?? 0;
          aa += byDay.get(d)?.a ?? 0;
          n++;
        }
      }
      if (n) {
        subs = s / n;
        rps = qq / s;
      }
      basis = gran === 'week' ? 'avg per day' : 'per day';
      return {
        k,
        label: blabel(d0, k, gran),
        a: o.a,
        q: o.q,
        avg: o.q ? o.a / o.q : 0,
        subs,
        rps,
        vps: s ? aa / s : null,
        n: o.days.size,
        basis,
      };
    }

    return {
      k,
      label: blabel(d0, k, gran),
      a: o.a,
      q: o.q,
      avg: o.q ? o.a / o.q : 0,
      subs,
      rps,
      vps: subs ? o.a / subs : null,
      n: o.days.size,
      basis,
    };
  });

  const wd = Array.from({ length: 7 }, () => ({ a: 0, q: 0, n: 0, s: 0, sn: 0 }));
  const dm = Array.from({ length: 31 }, () => ({ a: 0, q: 0, n: 0 }));

  for (const [d, o] of byDay) {
    const w = wd[dow(d0, d)];
    w.a += o.a;
    w.q += o.q;
    w.n++;
    if (subsD.has(d)) {
      w.s += o.q / subsD.get(d)!;
      w.sn++;
    }
    const m = dm[dt(d0, d).getUTCDate() - 1];
    m.a += o.a;
    m.q += o.q;
    m.n++;
  }

  const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
  const weekdayHasSubs = wd.some((w) => w.sn > 0);

  return {
    rows,
    hasRps: rows.some((r) => r.rps != null),
    weekdayHasSubs,
    weekdayOrder,
    weekdayData: {
      rps: weekdayOrder.map((i) => (wd[i].sn ? Number((wd[i].s / wd[i].sn).toFixed(3)) : null)),
      a: weekdayOrder.map((i) => (wd[i].n ? wd[i].a / wd[i].n : 0)),
      q: weekdayOrder.map((i) => (wd[i].n ? wd[i].q / wd[i].n : 0)),
    },
    domData: dm.map((x) => (x.n ? x.q / x.n : 0)),
  };
}

export interface NetworkSplitRow {
  id: number;
  name: string;
  a: number;
  q: number;
  pa: number;
  la: number;
}

export interface DriverSlice {
  rows: DrillRow[];
  totalValue: number;
  totalCount: number;
}

export interface OverviewData {
  labels: string[];
  hasRechSeries: boolean;
  hasLySeries: boolean;
  currentValueSeries: number[];
  lyValueSeries: (number | null)[];
  currentCountSeries: number[];
  lyCountSeries: (number | null)[];
  topCategories: DriverSlice | null;
  topChannels: DriverSlice | null;
  topCards: DriverSlice | null;
  networkSplit: NetworkSplitRow[];
  subsAvgPerDay: number | null;
  avgRpsPerDay: number | null;
}

export function computeOverviewData(
  data: RechargeData,
  d0: number,
  from: number,
  to: number,
  gran: Granularity,
  net: NetworkFilter
): OverviewData {
  const bk = buckets(d0, from, to, gran);
  const labels = bk.map((k) => blabel(d0, k, gran));
  const rechRows = data.rech?.rows ?? [];

  const curMap = new Map<number, [number, number]>();
  for (const r of rechRows) {
    if (r[0] < from || r[0] > to || !netOK.rech(r[1], net)) continue;
    const k = bkey(d0, r[0], gran);
    const prev = curMap.get(k);
    if (prev) {
      prev[0] += r[2];
      prev[1] += r[3];
    } else {
      curMap.set(k, [r[2], r[3]]);
    }
  }

  const [lf, lt] = lastYearRange(from, to);
  const lyMap = new Map<number, [number, number]>();
  let hasLyData = false;
  if (lf <= lt) {
    for (const r of rechRows) {
      if (r[0] < lf || r[0] > lt || !netOK.rech(r[1], net)) continue;
      hasLyData = true;
      const mappedKey = bkey(d0, r[0] + 364, gran);
      const prev = lyMap.get(mappedKey);
      if (prev) {
        prev[0] += r[2];
        prev[1] += r[3];
      } else {
        lyMap.set(mappedKey, [r[2], r[3]]);
      }
    }
  }

  const currentValueSeries = bk.map((k) => curMap.get(k)?.[0] ?? 0);
  const currentCountSeries = bk.map((k) => curMap.get(k)?.[1] ?? 0);
  const lyValueSeries = bk.map((k) => (hasLyData ? (lyMap.get(k)?.[0] ?? 0) : null));
  const lyCountSeries = bk.map((k) => (hasLyData ? (lyMap.get(k)?.[1] ?? 0) : null));

  let topCategories: DriverSlice | null = null;
  if (data.bund && data.bund.rows.length > 0) {
    const bund = data.bund;
    const bd = computeEntityBreakdown({
      rawRows: bund.rows,
      from,
      to,
      d0,
      gran,
      metric: 'a',
      vals: [2, 3],
      hasQty: true,
      ent: (r) => {
        const p = bund.plans[r[1]];
        return p && netOK.plan(p.net, net) ? p.c : null;
      },
      nameOf: (id) => bund.cats[id] ?? String(id),
    });
    const sorted = bd.rows.slice().sort((x, y) => y.a - x.a);
    topCategories = {
      rows: sorted,
      totalValue: sorted.reduce((s, r) => s + r.a, 0),
      totalCount: sorted.reduce((s, r) => s + r.q, 0),
    };
  }

  let topChannels: DriverSlice | null = null;
  if (data.chan && data.chan.rows.length > 0) {
    const chan = data.chan;
    const l2Names = [...new Set(chan.l3.map((x) => x.l2))];
    const bd = computeEntityBreakdown({
      rawRows: chan.rows,
      from,
      to,
      d0,
      gran,
      metric: 'a',
      vals: [3],
      hasQty: false,
      ent: (r) => {
        if (!netOK.chan(r[2], net)) return null;
        const item = chan.l3[r[1]];
        return item ? l2Names.indexOf(item.l2) : null;
      },
      nameOf: (id) => l2Names[id] ?? String(id),
    });
    const sorted = bd.rows.slice().sort((x, y) => y.a - x.a);
    topChannels = {
      rows: sorted,
      totalValue: sorted.reduce((s, r) => s + r.a, 0),
      totalCount: 0,
    };
  }

  let topCards: DriverSlice | null = null;
  if (data.card && data.card.rows.length > 0) {
    const card = data.card;
    const bd = computeEntityBreakdown({
      rawRows: card.rows,
      from,
      to,
      d0,
      gran,
      metric: 'a',
      vals: [3, 4],
      hasQty: true,
      ent: (r) => r[1],
      nameOf: (id) => `K${card.values[id]} card`,
    });
    const sorted = bd.rows.slice().sort((x, y) => y.a - x.a);
    topCards = {
      rows: sorted,
      totalValue: sorted.reduce((s, r) => s + r.a, 0),
      totalCount: sorted.reduce((s, r) => s + r.q, 0),
    };
  }

  // Network split across Mobile, FBB, FWB for executive visibility
  const [pf, pt] = priorRange(from, to);
  const netNames = data.rech?.nets ?? ['Mobile', 'FBB', 'FWB'];
  const netCur = aggregateRows(rechRows, from, to, d0, gran, (r) => r[1], [2, 3], false).tot;
  const netPr = aggregateRows(rechRows, pf, pt, d0, gran, (r) => r[1], [2, 3], false).tot;
  const netLy = aggregateRows(rechRows, lf, lt, d0, gran, (r) => r[1], [2, 3], false).tot;

  const networkSplit: NetworkSplitRow[] = [...netCur.entries()]
    .map(([id, v]) => ({
      id,
      name: netNames[id] ?? `Network ${id}`,
      a: v[0],
      q: v[1],
      pa: (netPr.get(id) ?? [0])[0],
      la: (netLy.get(id) ?? [0])[0],
    }))
    .filter((r) => r.a !== 0 || r.q !== 0)
    .sort((x, y) => y.a - x.a);

  // Average subscribers recharging per day and recharges/sub/day in window
  const subsDaily = data.subs?.daily ?? [];
  const subsByDay = new Map<number, number>();
  for (const r of subsDaily) {
    if (r[0] < from || r[0] > to || !netOK.subs(r[1], net)) continue;
    subsByDay.set(r[0], (subsByDay.get(r[0]) ?? 0) + r[2]);
  }
  const rechQtyByDay = new Map<number, number>();
  for (const r of rechRows) {
    if (r[0] < from || r[0] > to || !netOK.rech(r[1], net)) continue;
    rechQtyByDay.set(r[0], (rechQtyByDay.get(r[0]) ?? 0) + r[3]);
  }

  let subsSum = 0;
  let subsDays = 0;
  let coveredQty = 0;
  for (const [dayIdx, sCount] of subsByDay.entries()) {
    subsSum += sCount;
    subsDays++;
    coveredQty += rechQtyByDay.get(dayIdx) ?? 0;
  }

  return {
    labels,
    hasRechSeries: rechRows.length > 0,
    hasLySeries: hasLyData,
    currentValueSeries,
    lyValueSeries,
    currentCountSeries,
    lyCountSeries,
    topCategories,
    topChannels,
    topCards,
    networkSplit,
    subsAvgPerDay: subsDays ? subsSum / subsDays : null,
    avgRpsPerDay: subsSum > 0 ? coveredQty / subsSum : null,
  };
}
