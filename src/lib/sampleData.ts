import type { RechargeData, StoredDataset } from '../types/recharge';
import { DAY_MS } from './dateAndFormat';

// Deterministic PRNG for consistent sample dataset generation
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildSampleDataset(): StoredDataset {
  const rand = mulberry32(20261202);
  const d0 = Date.UTC(2024, 0, 1);
  const endUtc = Date.UTC(2026, 11, 2);
  const totalDays = Math.round((endUtc - d0) / DAY_MS) + 1;
  const subsDailyStart = Math.round((Date.UTC(2026, 0, 1) - d0) / DAY_MS);

  const cats = ['Data Bundles', 'Combo MOA Plans', 'Voice Packs', 'Social & Streaming', 'Fixed Broadband'];
  const plans = [
    { c: 0, n: '5GB 7-Day Data', net: 0, avg: 15, weight: 28 },
    { c: 0, n: '2GB 3-Day Data', net: 0, avg: 8, weight: 22 },
    { c: 0, n: '15GB 30-Day Data', net: 0, avg: 45, weight: 16 },
    { c: 0, n: '500MB Daily Pass', net: 0, avg: 3, weight: 19 },
    { c: 1, n: 'MOA 10 Weekly Combo', net: 0, avg: 10, weight: 26 },
    { c: 1, n: 'MOA 25 Super Combo', net: 0, avg: 25, weight: 18 },
    { c: 1, n: 'MOA 50 Monthly Max', net: 0, avg: 50, weight: 11 },
    { c: 2, n: 'Talk 5 On-Net', net: 0, avg: 5, weight: 13 },
    { c: 2, n: 'Talk 15 All-Net', net: 0, avg: 15, weight: 9 },
    { c: 3, n: 'TikTok & YouTube 7D', net: 0, avg: 7, weight: 12 },
    { c: 3, n: 'Night Owl 10GB', net: 0, avg: 6, weight: 8 },
    { c: 4, n: 'FBB Home 100GB', net: 1, avg: 95, weight: 5 },
    { c: 4, n: 'FWB Business 250GB', net: 1, avg: 180, weight: 3 },
  ];

  const cardValues = [3, 5, 10, 20, 50, 100];
  const cardWeights = [22, 30, 25, 14, 6, 3];
  const cardTypes = ['RaitKad', 'TopKad'];

  const l3 = [
    { l2: 'Physical Cards', l3: 'RaitKad Scratch', net: 0, w: 34 },
    { l2: 'Physical Cards', l3: 'TopKad Voucher', net: 0, w: 23 },
    { l2: 'Electronic (EVD)', l3: 'Dealer EVD POS', net: 0, w: 18 },
    { l2: 'Electronic (EVD)', l3: 'Street Agent App', net: 0, w: 8 },
    { l2: 'Digital Banking', l3: 'BSP Mobile Banking', net: 0, w: 9 },
    { l2: 'Digital Banking', l3: 'Kina Bank Direct', net: 0, w: 4 },
    { l2: 'Self-Care & USSD', l3: '*123# USSD Menu', net: 0, w: 6 },
    { l2: 'Self-Care & USSD', l3: 'MyTelco App', net: 0, w: 4 },
    { l2: 'Fixed Retail', l3: 'FBB Counter Top-Up', net: 1, w: 5 },
    { l2: 'Fixed Retail', l3: 'FWB Corporate Portal', net: 2, w: 3 },
  ];

  const rechRows: [number, number, number, number][] = [];
  const chanRows: [number, number, number, number][] = [];
  const cardRows: [number, number, number, number, number][] = [];
  const bundRows: [number, number, number, number][] = [];
  const subsDaily: [number, number, number][] = [];
  const monthlySubSets = new Map<string, number>();

  for (let d = 0; d < totalDays; d++) {
    const dtObj = new Date(d0 + d * DAY_MS);
    const wd = dtObj.getUTCDay();
    const dom = dtObj.getUTCDate();
    const yr = dtObj.getUTCFullYear();
    const mo = dtObj.getUTCMonth() + 1;

    // Payday fortnightly peaks around 15th & 28th-30th + Friday boost + steady YoY growth
    const growth = 1 + (d / totalDays) * 0.16;
    const wdFactor = wd === 5 ? 1.18 : wd === 6 ? 1.1 : wd === 0 ? 0.91 : wd === 1 ? 0.96 : 1.0;
    const payCycle =
      dom === 14 || dom === 15 || dom === 28 || dom === 29 || dom === 30
        ? 1.24
        : dom === 1 || dom === 16
          ? 1.12
          : 0.97;
    const noise = 0.94 + rand() * 0.12;
    const mult = growth * wdFactor * payCycle * noise;

    // Mobile recharge totals (~K480k/day baseline)
    const mobAmt = Math.round(485000 * mult * 100) / 100;
    const mobAvg = 11.4 + (rand() - 0.5) * 0.8;
    const mobQty = Math.round(mobAmt / mobAvg);
    rechRows.push([d, 0, mobAmt, mobQty]);

    // FBB & FWB totals
    const fbbAmt = Math.round(28500 * mult * (0.9 + rand() * 0.2) * 100) / 100;
    const fbbQty = Math.max(10, Math.round(fbbAmt / 84));
    rechRows.push([d, 1, fbbAmt, fbbQty]);

    const fwbAmt = Math.round(16200 * mult * (0.9 + rand() * 0.2) * 100) / 100;
    const fwbQty = Math.max(5, Math.round(fwbAmt / 145));
    rechRows.push([d, 2, fwbAmt, fwbQty]);

    // Channels
    const mobChanTotalWeight = l3.filter((x) => x.net === 0).reduce((s, x) => s + x.w, 0);
    l3.forEach((ch, idx) => {
      if (ch.net === 0) {
        const share = (ch.w / mobChanTotalWeight) * (0.92 + rand() * 0.16);
        chanRows.push([d, idx, 0, Math.round(mobAmt * share * 100) / 100]);
      } else if (ch.net === 1) {
        chanRows.push([d, idx, 1, Math.round(fbbAmt * (0.95 + rand() * 0.1) * 100) / 100]);
      } else {
        chanRows.push([d, idx, 2, Math.round(fwbAmt * (0.95 + rand() * 0.1) * 100) / 100]);
      }
    });

    // Cards (~58% of mobile recharge)
    const cardTotalAmt = mobAmt * 0.58;
    const cardTotalW = cardValues.reduce((s, v, idx) => s + v * cardWeights[idx], 0);
    cardValues.forEach((val, vi) => {
      const share = (val * cardWeights[vi]) / cardTotalW;
      const amtAll = cardTotalAmt * share * (0.92 + rand() * 0.16);
      const raitShare = vi <= 2 ? 0.68 : 0.42;
      const a0 = Math.round(amtAll * raitShare * 100) / 100;
      const q0 = Math.max(1, Math.round(a0 / val));
      const a1 = Math.round(amtAll * (1 - raitShare) * 100) / 100;
      const q1 = Math.max(1, Math.round(a1 / val));
      cardRows.push([d, vi, 0, q0 * val, q0]);
      cardRows.push([d, vi, 1, q1 * val, q1]);
    });

    // Bundles
    const mobPlanW = plans.filter((p) => p.net === 0).reduce((s, p) => s + p.weight * p.avg, 0);
    plans.forEach((p, pid) => {
      if (p.net === 0) {
        const share = (p.weight * p.avg) / mobPlanW;
        const rawAmt = mobAmt * 0.84 * share * (0.88 + rand() * 0.24);
        const q = Math.max(1, Math.round(rawAmt / p.avg));
        bundRows.push([d, pid, Math.round(q * p.avg * 100) / 100, q]);
      } else {
        const base = p.c === 4 && p.n.includes('FBB') ? fbbAmt : fwbAmt;
        const q = Math.max(1, Math.round((base * 0.9) / p.avg));
        bundRows.push([d, pid, Math.round(q * p.avg * 100) / 100, q]);
      }
    });

    // Subscribers recharging
    if (d >= subsDailyStart) {
      const mobSubs = Math.round(mobQty / (1.28 + (rand() - 0.5) * 0.08));
      const fbbSubs = Math.max(5, Math.round(fbbQty / 1.05));
      const fwbSubs = Math.max(3, Math.round(fwbQty / 1.02));
      subsDaily.push([d, 0, mobSubs]);
      subsDaily.push([d, 1, fbbSubs]);
      subsDaily.push([d, 2, fwbSubs]);
    }

    const ymKey = yr * 100 + mo;
    monthlySubSets.set(`${ymKey}|0`, (monthlySubSets.get(`${ymKey}|0`) ?? 0) + mobQty);
    monthlySubSets.set(`${ymKey}|1`, (monthlySubSets.get(`${ymKey}|1`) ?? 0) + fbbQty);
    monthlySubSets.set(`${ymKey}|2`, (monthlySubSets.get(`${ymKey}|2`) ?? 0) + fwbQty);
    monthlySubSets.set(`${ymKey}|days`, (monthlySubSets.get(`${ymKey}|days`) ?? 0) + 1);
  }

  const subsMonthly: [number, number, number][] = [];
  for (const [k, qtySum] of monthlySubSets.entries()) {
    const [ymStr, nStr] = k.split('|');
    if (nStr === 'days') continue;
    const netIdx = Number(nStr);
    const daysInBucket = monthlySubSets.get(`${ymStr}|days`) ?? 30;
    const monthFrac = Math.min(1, daysInBucket / 30);
    const baseFreq = netIdx === 0 ? 1.2 + monthFrac * 4.4 + (rand() - 0.5) * 0.3 : 1.0 + monthFrac * 0.35;
    subsMonthly.push([Number(ymStr), netIdx, Math.max(20, Math.round(qtySum / baseFreq))]);
  }

  const out: RechargeData = {
    rech: { nets: ['Mobile', 'FBB', 'FWB'], rows: rechRows },
    chan: {
      nets: ['Mobile', 'FBB', 'FWB', 'Other'],
      l3: l3.map(({ l2, l3: l3Name }) => ({ l2, l3: l3Name })),
      rows: chanRows,
    },
    card: { values: cardValues, types: cardTypes, rows: cardRows },
    bund: {
      cats,
      plans: plans.map(({ c, n, net }) => ({ c, n, net })),
      rows: bundRows,
    },
    subs: {
      daily: subsDaily,
      monthly: subsMonthly,
    },
  };

  return { d0, out, isSample: true };
}
