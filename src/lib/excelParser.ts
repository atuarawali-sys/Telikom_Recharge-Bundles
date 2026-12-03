import * as XLSX from 'xlsx';
import type { RechargeData } from '../types/recharge';
import { DAY_MS, MON_IDX } from './dateAndFormat';

type ExportType = 'chan' | 'card' | 'bund' | 'subsD' | 'subsM' | 'rech';

interface ParsedSheet {
  H: string[];
  rows: (string | number | null)[][];
  c: (name: string) => number;
  name: string;
}

export interface ParseResult {
  out: RechargeData;
  d0: number;
  skipped: string[];
  names: string[];
  loadedCount: number;
}

export async function parseExcelFiles(
  files: File[],
  onProgress?: (msg: string) => void
): Promise<ParseResult> {
  const found: Partial<Record<ExportType, ParsedSheet>> = {};
  const skipped: string[] = [];
  let minY = 9999;

  for (const f of files) {
    onProgress?.(`Reading ${f.name}…`);
    await new Promise((r) => setTimeout(r, 15));

    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    if (!firstSheet) {
      skipped.push(f.name);
      continue;
    }

    const A = XLSX.utils.sheet_to_json<(string | number | null)[]>(firstSheet, {
      header: 1,
      raw: true,
      defval: null,
    });

    const hi = A.findIndex(
      (r) => Array.isArray(r) && r.some((c) => c != null && String(c).trim() === 'Date - Year')
    );
    if (hi < 0) {
      skipped.push(f.name);
      continue;
    }

    const H = A[hi].map((c) => (c == null ? '' : String(c).trim()));
    const type: ExportType | null = H.includes('L2Channel')
      ? 'chan'
      : H.includes('Card Value')
        ? 'card'
        : H.includes('BundleCategory')
          ? 'bund'
          : H.includes('Daily Total')
            ? 'subsD'
            : H.includes('Monthly Total')
              ? 'subsM'
              : H.includes('QTY') && H.includes('Sum of AMT')
                ? 'rech'
                : null;

    if (!type) {
      skipped.push(f.name);
      continue;
    }

    const yc = H.indexOf('Date - Year');
    const rows = A.slice(hi + 1).filter((r) => r && r[yc] != null && !isNaN(Number(r[yc])));
    for (const r of rows) {
      minY = Math.min(minY, Number(r[yc]));
    }

    found[type] = {
      H,
      rows,
      c: (n: string) => H.indexOf(n),
      name: f.name,
    };
  }

  const foundEntries = Object.values(found).filter((x): x is ParsedSheet => Boolean(x));
  if (!foundEntries.length) {
    throw new Error(
      'None of the selected files matched a recognized recharge export (no "Date - Year" header row found).'
    );
  }

  const d0 = Date.UTC(minY, 0, 1);

  const dayOf = (r: (string | number | null)[], c: (n: string) => number): number | null => {
    const y = Number(r[c('Date - Year')]);
    const m = MON_IDX[String(r[c('Date - Month')] ?? '').trim().toLowerCase()];
    const dd = parseInt(String(r[c('Day with Date')] ?? ''), 10);
    if (!m || !dd || !isFinite(y)) return null;
    return Math.round((Date.UTC(y, m - 1, dd) - d0) / DAY_MS);
  };

  const num = (v: string | number | null | undefined): number | null => {
    if (v == null || v === '') return null;
    const x = typeof v === 'number' ? v : parseFloat(String(v).replace(/,/g, ''));
    return isFinite(x) ? x : null;
  };

  const NETI: Record<string, number> = { Mob: 0, Mobile: 0, FBB: 1, FWB: 2 };

  const sumInto = (map: Map<string, number[]>, key: string, vals: number[]) => {
    const o = map.get(key);
    if (o) {
      for (let i = 0; i < vals.length; i++) o[i] += vals[i];
    } else {
      map.set(key, vals.slice());
    }
  };

  const out: RechargeData = {};

  if (found.rech) {
    const F = found.rech;
    const c = F.c;
    const m = new Map<string, number[]>();
    for (const r of F.rows) {
      const a = num(r[c('Sum of AMT')]);
      if (a == null) continue;
      const n = NETI[String(r[c('Network')] ?? '').trim()];
      if (n == null) continue;
      const d = dayOf(r, c);
      if (d == null) continue;
      sumInto(m, `${d}|${n}`, [a, num(r[c('QTY')]) || 0]);
    }
    out.rech = {
      nets: ['Mobile', 'FBB', 'FWB'],
      rows: [...m].map(([k, v]) => {
        const [d, n] = k.split('|');
        return [+d, +n, Math.round(v[0] * 100) / 100, v[1]];
      }),
    };
  }

  if (found.chan) {
    const F = found.chan;
    const c = F.c;
    const m = new Map<string, number[]>();
    const pk = new Map<string, number>();
    const l3: { l2: string; l3: string }[] = [];
    for (const r of F.rows) {
      const a = num(r[c('Sum of AMT')]);
      if (a == null || a === 0) continue;
      const d = dayOf(r, c);
      if (d == null) continue;
      const l2Val = String(r[c('L2Channel')] ?? '');
      const l3Val = String(r[c('L3Channel')] ?? '');
      const key = `${l2Val}\u0001${l3Val}`;
      let p = pk.get(key);
      if (p == null) {
        p = l3.length;
        pk.set(key, p);
        l3.push({ l2: l2Val, l3: l3Val });
      }
      const n = NETI[String(r[c('Network')] ?? '').trim()] ?? 3;
      sumInto(m, `${d}|${p}|${n}`, [a]);
    }
    out.chan = {
      nets: ['Mobile', 'FBB', 'FWB', 'Other'],
      l3,
      rows: [...m].map(([k, v]) => {
        const [d, p, n] = k.split('|');
        return [+d, +p, +n, Math.round(v[0] * 100) / 100];
      }),
    };
  }

  if (found.card) {
    const F = found.card;
    const c = F.c;
    const m = new Map<string, number[]>();
    const vals: number[] = [];
    const types: string[] = [];
    for (const r of F.rows) {
      const a = num(r[c('Amt')]);
      const cv = num(r[c('Card Value')]);
      if (a == null || cv == null) continue;
      const d = dayOf(r, c);
      if (d == null) continue;
      let vi = vals.indexOf(cv);
      if (vi < 0) {
        vals.push(cv);
        vi = vals.length - 1;
      }
      const tn = String(r[c('RechargeCard')] ?? '');
      let ti = types.indexOf(tn);
      if (ti < 0) {
        types.push(tn);
        ti = types.length - 1;
      }
      sumInto(m, `${d}|${vi}|${ti}`, [a, num(r[c('Qty')]) || 0]);
    }
    const rawRows: [number, number, number, number, number][] = [...m].map(([k, v]) => {
      const [d, vi, ti] = k.split('|');
      return [+d, +vi, +ti, Math.round(v[0] * 100) / 100, v[1]];
    });
    const order = vals.map((v, i) => [v, i] as const).sort((x, y) => x[0] - y[0]);
    const remap = new Map(order.map(([, i], j) => [i, j]));
    rawRows.forEach((r) => {
      r[1] = remap.get(r[1]) ?? r[1];
    });
    out.card = {
      values: order.map((x) => x[0]),
      types,
      rows: rawRows,
    };
  }

  if (found.bund) {
    const F = found.bund;
    const c = F.c;
    const m = new Map<string, number[]>();
    const cats: string[] = [];
    const pk = new Map<string, number>();
    const plans: { c: number; n: string; net: number }[] = [];
    for (const r of F.rows) {
      const a = num(r[c('Amt')]);
      if (a == null) continue;
      const d = dayOf(r, c);
      if (d == null) continue;
      const cat = String(r[c('BundleCategory')] ?? '');
      let ci = cats.indexOf(cat);
      if (ci < 0) {
        cats.push(cat);
        ci = cats.length - 1;
      }
      const netRaw = String(r[c('Network')] ?? '').trim();
      const net = netRaw === 'Fixed' || netRaw === 'FBB' || netRaw === 'FWB' ? 1 : 0;
      const bundleName = String(r[c('Bundle')] ?? '');
      const key = `${ci}\u0001${bundleName}\u0001${net}`;
      let p = pk.get(key);
      if (p == null) {
        p = plans.length;
        pk.set(key, p);
        plans.push({ c: ci, n: bundleName, net });
      }
      sumInto(m, `${d}|${p}`, [a, num(r[c('Qty')]) || 0]);
    }
    out.bund = {
      cats,
      plans,
      rows: [...m].map(([k, v]) => {
        const [d, p] = k.split('|');
        return [+d, +p, Math.round(v[0] * 100) / 100, v[1]];
      }),
    };
  }

  if (found.subsD || found.subsM) {
    out.subs = { daily: [], monthly: [] };
    if (found.subsD) {
      const F = found.subsD;
      const c = F.c;
      const m = new Map<string, number[]>();
      for (const r of F.rows) {
        const v = num(r[c('Daily Total')]);
        const n = NETI[String(r[c('Network')] ?? '').trim()];
        if (v == null || n == null) continue;
        const d = dayOf(r, c);
        if (d == null) continue;
        sumInto(m, `${d}|${n}`, [v]);
      }
      out.subs.daily = [...m].map(([k, v]) => {
        const [d, n] = k.split('|');
        return [+d, +n, v[0]];
      });
    }
    if (found.subsM) {
      const F = found.subsM;
      const c = F.c;
      const m = new Map<string, number[]>();
      for (const r of F.rows) {
        const v = num(r[c('Monthly Total')]);
        const n = NETI[String(r[c('Network')] ?? '').trim()];
        const mo = MON_IDX[String(r[c('Date - Month')] ?? '').trim().toLowerCase()];
        const yr = Number(r[c('Date - Year')]);
        if (v == null || n == null || !mo || !isFinite(yr)) continue;
        sumInto(m, `${yr * 100 + mo}|${n}`, [v]);
      }
      out.subs.monthly = [...m].map(([k, v]) => {
        const [ymk, n] = k.split('|');
        return [+ymk, +n, v[0]];
      });
    }
  }

  return {
    out,
    d0,
    skipped,
    names: foundEntries.map((f) => f.name),
    loadedCount: files.length - skipped.length,
  };
}
