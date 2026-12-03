import { useMemo, useState } from 'react';
import type { Granularity, MetricMode, NetworkFilter, RechargeData } from '../types/recharge';
import { computeFrequencyData } from '../lib/aggregation';
import { K, N, WD } from '../lib/dateAndFormat';
import { ChartCanvas } from './ChartCanvas';

interface FrequencyTabProps {
  data: RechargeData;
  d0: number;
  from: number;
  to: number;
  gran: Granularity;
  net: NetworkFilter;
  metric: MetricMode;
  onMetricChange: (m: MetricMode) => void;
  themeKey: string;
}

export function FrequencyTab({
  data,
  d0,
  from,
  to,
  gran,
  net,
  metric,
  onMetricChange,
  themeKey,
}: FrequencyTabProps) {
  const [toast, setToast] = useState('');

  const freq = useMemo(
    () => computeFrequencyData(data, d0, from, to, gran, net),
    [data, d0, from, to, gran, net]
  );

  const activeMode: 'rps' | 'q' | 'a' = metric === 'q' || metric === 'a' ? metric : 'rps';
  const rows = freq.rows;
  const incompleteLatestMonth = gran === 'month' && rows.length > 0 && rows[rows.length - 1].n < 28;

  const mainDatasets = useMemo(() => {
    const label =
      activeMode === 'rps' ? 'Recharges per sub' : activeMode === 'q' ? 'Recharges' : 'Value';
    const lastIdx = rows.length - 1;
    const seriesData = rows.map((r, idx) => {
      if (activeMode === 'rps') {
        if (r.rps == null) return null;
        if (gran === 'month' && r.n < 28 && idx === lastIdx) return null;
        return Number(r.rps.toFixed(3));
      }
      return activeMode === 'q' ? r.q : r.a;
    });
    return [{ label, data: seriesData, colorIndex: 0 }];
  }, [rows, activeMode, gran]);

  const weekdayDatasets = useMemo(() => {
    if (freq.weekdayHasSubs && activeMode === 'rps') {
      return [{ label: 'Recharges per sub', data: freq.weekdayData.rps, colorIndex: 0 }];
    }
    if (activeMode === 'a') {
      return [{ label: 'Avg value per day', data: freq.weekdayData.a, colorIndex: 0 }];
    }
    return [{ label: 'Avg recharges per day', data: freq.weekdayData.q, colorIndex: 0 }];
  }, [freq, activeMode]);

  const domLabels = useMemo(() => Array.from({ length: 31 }, (_, i) => i + 1), []);
  const domDatasets = useMemo(
    () => [{ label: 'Avg recharges per day', data: freq.domData, colorIndex: 2 }],
    [freq]
  );

  const subsNote =
    gran === 'month'
      ? 'Recharges per sub = recharges in the month ÷ unique subscribers who recharged that month.'
      : 'Recharges per sub = recharges ÷ unique subscribers recharging that day. Switch to Month for monthly subscriber totals.';

  const bucketColName = gran === 'day' ? 'Date' : gran === 'week' ? 'Week starting' : 'Month';

  const buildMatrix = () => {
    const headers = [
      bucketColName,
      'Value',
      'Recharges',
      'Avg K',
      `Subs recharging${gran === 'week' ? ' (avg/day)' : ''}`,
      'Recharges / sub',
      'Value / sub',
    ];
    const body = rows
      .slice()
      .reverse()
      .map((r) => [
        r.label,
        K(r.a),
        N(r.q),
        r.avg.toFixed(2),
        r.subs != null ? N(r.subs) : '–',
        r.rps != null ? r.rps.toFixed(2) : '–',
        r.vps != null ? `K${r.vps.toFixed(2)}` : '–',
      ]);
    return [headers, ...body];
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const handleCopy = async () => {
    const tsv = buildMatrix()
      .map((r) => r.join('\t'))
      .join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      showToast('Copied. Paste into Excel or Word.');
    } catch {
      showToast('Copy blocked here. Use Download CSV instead.');
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildMatrix()
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recharge-frequency-${gran}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV downloaded.');
  };

  return (
    <section className="bg-[var(--panel)] border border-[var(--rule)] rounded-[10px] p-4 sm:px-5 grid gap-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display font-semibold text-[19px] m-0 text-[var(--ink)]">
          Recharge frequency by {gran}
        </h2>

        <div className="inline-flex border border-[var(--rule)] rounded-md overflow-hidden">
          <button
            type="button"
            aria-pressed={activeMode === 'rps'}
            onClick={() => onMetricChange('rps')}
            className={`text-[13px] px-2.5 py-1 border-0 cursor-pointer whitespace-nowrap transition-colors ${
              activeMode === 'rps'
                ? 'bg-[var(--accent)] text-[var(--panel)]'
                : 'bg-transparent text-[var(--ink-2)] hover:text-[var(--ink)]'
            }`}
          >
            Recharges per sub
          </button>
          <button
            type="button"
            aria-pressed={activeMode === 'q'}
            onClick={() => onMetricChange('q')}
            className={`text-[13px] px-2.5 py-1 border-0 cursor-pointer whitespace-nowrap transition-colors ${
              activeMode === 'q'
                ? 'bg-[var(--accent)] text-[var(--panel)]'
                : 'bg-transparent text-[var(--ink-2)] hover:text-[var(--ink)]'
            }`}
          >
            Recharges
          </button>
          <button
            type="button"
            aria-pressed={activeMode === 'a'}
            onClick={() => onMetricChange('a')}
            className={`text-[13px] px-2.5 py-1 border-0 cursor-pointer whitespace-nowrap transition-colors ${
              activeMode === 'a'
                ? 'bg-[var(--accent)] text-[var(--panel)]'
                : 'bg-transparent text-[var(--ink-2)] hover:text-[var(--ink)]'
            }`}
          >
            Value
          </button>
        </div>
      </div>

      <div className="relative">
        {activeMode === 'rps' && !freq.hasRps && (
          <p className="text-[12.5px] text-[var(--ink-3)] absolute inset-x-0 top-[40%] text-center z-10 pointer-events-none px-4">
            No subscriber counts for this period at this view. Switch to Month, or pick dates with daily subscriber counts.
          </p>
        )}
        <ChartCanvas
          type="line"
          labels={rows.map((r) => r.label)}
          datasets={mainDatasets}
          yFormat={
            activeMode === 'rps'
              ? (v) => (v == null ? '–' : Number(v).toFixed(2))
              : activeMode === 'q'
                ? N
                : K
          }
          beginAtZero={activeMode !== 'rps'}
          ariaLabel="Recharge frequency over time"
          themeKey={themeKey}
        />
      </div>

      <p className="text-[12.5px] text-[var(--ink-3)] m-0">
        {subsNote}
        {activeMode === 'rps' && incompleteLatestMonth
          ? ' The latest month is incomplete, so it is left off the chart (it stays in the table).'
          : ''}
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="grid gap-2 min-w-0">
          <h3 className="font-display font-semibold text-[16px] m-0 text-[var(--ink)]">
            By weekday (avg per day in period)
          </h3>
          <ChartCanvas
            type="bar"
            labels={freq.weekdayOrder.map((i) => WD[i])}
            datasets={weekdayDatasets}
            yFormat={
              activeMode === 'a'
                ? K
                : activeMode === 'rps' && freq.weekdayHasSubs
                  ? (v) => Number(v).toFixed(3)
                  : N
            }
            beginAtZero={!(activeMode === 'rps' && freq.weekdayHasSubs)}
            ariaLabel="Weekday profile"
            themeKey={themeKey}
            className="h-[230px]"
          />
        </div>

        <div className="grid gap-2 min-w-0">
          <h3 className="font-display font-semibold text-[16px] m-0 text-[var(--ink)]">
            By day of month (avg recharges per day)
          </h3>
          <ChartCanvas
            type="bar"
            labels={domLabels}
            datasets={domDatasets}
            yFormat={N}
            ariaLabel="Day of month profile"
            themeKey={themeKey}
            className="h-[230px]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <span className="text-[12.5px] text-[var(--ink-3)]">One row per {gran}.</span>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleCopy}
            className="text-[13px] border border-[var(--rule)] bg-[var(--bg)] text-[var(--ink)] rounded-md px-2.5 py-1 cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap shrink-0"
          >
            Copy table
          </button>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="text-[13px] border border-[var(--rule)] bg-[var(--bg)] text-[var(--ink)] rounded-md px-2.5 py-1 cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap shrink-0"
          >
            Download CSV
          </button>
          {toast && (
            <span role="status" className="text-[12.5px] text-[var(--good)]">
              {toast}
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto max-h-[520px] overflow-y-auto border border-[var(--rule)] rounded-lg">
        <table className="w-full border-collapse text-[13.5px] min-w-[640px]">
          <thead>
            <tr>
              <th className="sticky top-0 bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] tracking-[0.02em] px-2.5 py-2 border-b border-[var(--rule)] text-left whitespace-nowrap">
                {bucketColName}
              </th>
              <th className="sticky top-0 bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] tracking-[0.02em] px-2.5 py-2 border-b border-[var(--rule)] text-right whitespace-nowrap">
                Value
              </th>
              <th className="sticky top-0 bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] tracking-[0.02em] px-2.5 py-2 border-b border-[var(--rule)] text-right whitespace-nowrap">
                Recharges
              </th>
              <th className="sticky top-0 bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] tracking-[0.02em] px-2.5 py-2 border-b border-[var(--rule)] text-right whitespace-nowrap">
                Avg K
              </th>
              <th className="sticky top-0 bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] tracking-[0.02em] px-2.5 py-2 border-b border-[var(--rule)] text-right whitespace-nowrap">
                Subs recharging{gran === 'week' ? ' (avg/day)' : ''}
              </th>
              <th className="sticky top-0 bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] tracking-[0.02em] px-2.5 py-2 border-b border-[var(--rule)] text-right whitespace-nowrap">
                Recharges / sub
              </th>
              <th className="sticky top-0 bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] tracking-[0.02em] px-2.5 py-2 border-b border-[var(--rule)] text-right whitespace-nowrap">
                Value / sub
              </th>
            </tr>
          </thead>
          <tbody>
            {rows
              .slice()
              .reverse()
              .map((r) => (
                <tr key={r.k} className="hover:bg-[var(--hover)] transition-colors">
                  <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-left whitespace-nowrap">
                    {r.label}
                    {r.n > 0 && gran !== 'day' && r.n < (gran === 'week' ? 7 : 28) && (
                      <span className="text-[12.5px] text-[var(--ink-3)] ml-1.5">
                        ({r.n} days)
                      </span>
                    )}
                  </td>
                  <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                    {K(r.a)}
                  </td>
                  <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                    {N(r.q)}
                  </td>
                  <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                    {r.avg.toFixed(2)}
                  </td>
                  <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                    {r.subs != null ? N(r.subs) : '–'}
                  </td>
                  <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                    {r.rps != null ? r.rps.toFixed(2) : '–'}
                  </td>
                  <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                    {r.vps != null ? `K${r.vps.toFixed(2)}` : '–'}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
