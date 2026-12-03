import { useMemo, useState } from 'react';
import type {
  DrillRow,
  Granularity,
  NetworkFilter,
  RechargeData,
  TabId,
} from '../types/recharge';
import {
  computeOverviewData,
  type DriverSlice,
  type StripMetrics,
} from '../lib/aggregation';
import { K, N, arrow, chg, dcls, fmtFullDay, pct } from '../lib/dateAndFormat';
import { ChartCanvas, type ChartSeriesInput } from './ChartCanvas';

interface OverviewTabProps {
  data: RechargeData;
  d0: number;
  from: number;
  to: number;
  gran: Granularity;
  net: NetworkFilter;
  stripMetrics: StripMetrics;
  themeKey: string;
  onNavigateTab: (tab: TabId, drillId?: number | null) => void;
}

function DeltaText({ val }: { val: number | null }) {
  const cls = dcls(val);
  const colorClass =
    cls === 'up'
      ? 'text-[var(--good)]'
      : cls === 'down'
        ? 'text-[var(--bad)]'
        : 'text-[var(--ink-2)]';
  return (
    <span className={colorClass}>
      {arrow(val)}
      {pct(val)}
    </span>
  );
}

interface DriverCardProps {
  title: string;
  subtitle: string;
  slice: DriverSlice | null;
  missingLabel: string;
  targetTab: TabId;
  onNavigateTab: (tab: TabId, drillId?: number | null) => void;
  clickableRows?: boolean;
}

function DriverCard({
  title,
  subtitle,
  slice,
  missingLabel,
  targetTab,
  onNavigateTab,
  clickableRows = false,
}: DriverCardProps) {
  const topRows: DrillRow[] = slice ? slice.rows.slice(0, 6) : [];
  const totalVal = slice?.totalValue ?? 0;
  const maxVal = topRows.length ? Math.max(...topRows.map((r) => r.a), 1) : 1;

  return (
    <section className="bg-[var(--panel)] border border-[var(--rule)] rounded-[10px] p-4 grid gap-3 content-start min-w-0">
      <div className="flex items-start justify-between gap-2">
        <div className="grid gap-0.5 min-w-0">
          <h3 className="font-display font-semibold text-[17px] m-0 text-[var(--ink)]">
            {title}
          </h3>
          <span className="text-[12.5px] text-[var(--ink-3)]">{subtitle}</span>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab(targetTab, null)}
          className="text-[13px] font-medium text-[var(--accent)] bg-transparent border-0 p-0 cursor-pointer hover:underline whitespace-nowrap shrink-0"
        >
          View all ›
        </button>
      </div>

      {!slice || topRows.length === 0 ? (
        <p className="text-[13px] text-[var(--ink-3)] m-0 py-2">
          Load <b>{missingLabel}</b> to see this breakdown.
        </p>
      ) : (
        <div className="overflow-x-auto border border-[var(--rule)] rounded-lg">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                <th className="bg-[var(--panel)] font-semibold text-[11.5px] text-[var(--ink-2)] px-2.5 py-1.5 border-b border-[var(--rule)] text-left">
                  Name
                </th>
                <th className="bg-[var(--panel)] font-semibold text-[11.5px] text-[var(--ink-2)] px-2.5 py-1.5 border-b border-[var(--rule)] text-right">
                  Value
                </th>
                <th className="bg-[var(--panel)] font-semibold text-[11.5px] text-[var(--ink-2)] px-2.5 py-1.5 border-b border-[var(--rule)] text-right">
                  Share
                </th>
                <th className="bg-[var(--panel)] font-semibold text-[11.5px] text-[var(--ink-2)] px-2.5 py-1.5 border-b border-[var(--rule)] text-right">
                  Δ LY
                </th>
              </tr>
            </thead>
            <tbody>
              {topRows.map((r) => {
                const share = totalVal ? (r.a / totalVal) * 100 : 0;
                const dl = chg(r.a, r.la);
                return (
                  <tr
                    key={r.id}
                    tabIndex={clickableRows ? 0 : undefined}
                    onClick={clickableRows ? () => onNavigateTab(targetTab, r.id) : undefined}
                    onKeyDown={
                      clickableRows
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onNavigateTab(targetTab, r.id);
                            }
                          }
                        : undefined
                    }
                    className={
                      clickableRows
                        ? 'cursor-pointer hover:bg-[var(--hover)] focus-visible:bg-[var(--hover)] transition-colors'
                        : 'hover:bg-[var(--hover)] transition-colors'
                    }
                  >
                    <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-left max-w-[160px] truncate">
                      {r.name}
                    </td>
                    <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                      {K(r.a)}
                    </td>
                    <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                      {share.toFixed(1)}%
                      <span
                        className="inline-block h-1.5 rounded-sm bg-[var(--accent)] opacity-55 align-middle ml-1.5"
                        style={{ width: `${Math.max(2, (r.a / maxVal) * 28)}px` }}
                        aria-hidden="true"
                      />
                    </td>
                    <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                      <DeltaText val={dl} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function OverviewTab({
  data,
  d0,
  from,
  to,
  gran,
  net,
  stripMetrics,
  themeKey,
  onNavigateTab,
}: OverviewTabProps) {
  const [trendMetric, setTrendMetric] = useState<'a' | 'q'>('a');

  const overview = useMemo(
    () => computeOverviewData(data, d0, from, to, gran, net),
    [data, d0, from, to, gran, net]
  );

  const chartDatasets = useMemo<ChartSeriesInput[]>(() => {
    const sets: ChartSeriesInput[] = [
      {
        label: trendMetric === 'a' ? 'Current period (K)' : 'Current period (recharges)',
        data: trendMetric === 'a' ? overview.currentValueSeries : overview.currentCountSeries,
        colorIndex: 0,
      },
    ];
    if (overview.hasLySeries) {
      sets.push({
        label: 'Same period LY (-52 wks)',
        data: trendMetric === 'a' ? overview.lyValueSeries : overview.lyCountSeries,
        colorIndex: 1,
        dash: [5, 4],
      });
    }
    return sets;
  }, [overview, trendMetric]);

  const spanDays = Math.max(1, to - from + 1);
  const netLabel = net === 'mobile' ? 'Mobile' : net === 'fixed' ? 'Fixed (FBB+FWB)' : 'All networks';
  const topCat = overview.topCategories?.rows[0];
  const topCatShare =
    topCat && overview.topCategories?.totalValue
      ? `${((topCat.a / overview.topCategories.totalValue) * 100).toFixed(1)}%`
      : null;
  const topChan = overview.topChannels?.rows[0];
  const topChanShare =
    topChan && overview.topChannels?.totalValue
      ? `${((topChan.a / overview.topChannels.totalValue) * 100).toFixed(1)}%`
      : null;

  const totalNetVal = overview.networkSplit.reduce((s, r) => s + r.a, 0);
  const totalNetQty = overview.networkSplit.reduce((s, r) => s + r.q, 0);
  const totalNetPa = overview.networkSplit.reduce((s, r) => s + r.pa, 0);
  const totalNetLa = overview.networkSplit.reduce((s, r) => s + r.la, 0);

  return (
    <div className="grid gap-4">
      {/* Executive Summary Narrative & Period vs LY Trend */}
      <section className="bg-[var(--panel)] border border-[var(--rule)] rounded-[10px] p-4 sm:px-5 grid gap-3.5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="grid gap-0.5">
            <h2 className="font-display font-semibold text-[19px] m-0 text-[var(--ink)]">
              Executive summary
            </h2>
            <p className="text-[13px] text-[var(--ink-2)] m-0">
              {fmtFullDay(d0, from)} – {fmtFullDay(d0, to)} · {spanDays} day{spanDays === 1 ? '' : 's'} · {netLabel}
            </p>
          </div>

          {overview.hasRechSeries && (
            <div className="inline-flex border border-[var(--rule)] rounded-md overflow-hidden">
              <button
                type="button"
                aria-pressed={trendMetric === 'a'}
                onClick={() => setTrendMetric('a')}
                className={`text-[13px] px-2.5 py-1 border-0 cursor-pointer whitespace-nowrap transition-colors ${
                  trendMetric === 'a'
                    ? 'bg-[var(--accent)] text-[var(--panel)]'
                    : 'bg-transparent text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                Value
              </button>
              <button
                type="button"
                aria-pressed={trendMetric === 'q'}
                onClick={() => setTrendMetric('q')}
                className={`text-[13px] px-2.5 py-1 border-0 cursor-pointer whitespace-nowrap transition-colors ${
                  trendMetric === 'q'
                    ? 'bg-[var(--accent)] text-[var(--panel)]'
                    : 'bg-transparent text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                Recharges
              </button>
            </div>
          )}
        </div>

        {/* Deterministic Executive Readout */}
        {overview.hasRechSeries && (
          <div className="border-t border-b border-[var(--rule)] py-2.5 grid gap-1 text-[14px] text-[var(--ink)]">
            <p className="m-0">
              Total recharge value reached <b className="tabular-nums">{K(stripMetrics.value)}</b> across{' '}
              <b className="tabular-nums">{N(stripMetrics.count)}</b> recharges (averaging{' '}
              <b className="tabular-nums">K{stripMetrics.avgRech.toFixed(2)}</b> per transaction and{' '}
              <b className="tabular-nums">{K(stripMetrics.avgDailyValue)}</b>/day),{' '}
              <DeltaText val={stripMetrics.valuePrior} /> vs prior period and{' '}
              <DeltaText val={stripMetrics.valueLy} /> vs 52 weeks earlier.
            </p>
            {(topCat || topChan || overview.subsAvgPerDay != null) && (
              <p className="m-0 text-[var(--ink-2)]">
                {topCat && topCatShare && (
                  <>
                    Leading bundle category is <b>{topCat.name}</b> ({topCatShare} of bundle spend).{' '}
                  </>
                )}
                {topChan && topChanShare && (
                  <>
                    Top recharge channel is <b>{topChan.name}</b> ({topChanShare} of channel value).{' '}
                  </>
                )}
                {overview.subsAvgPerDay != null && overview.avgRpsPerDay != null && (
                  <>
                    An average of <b className="tabular-nums">{N(overview.subsAvgPerDay)}</b> unique subscribers recharged daily ({overview.avgRpsPerDay.toFixed(2)} recharges/sub/day).
                  </>
                )}
              </p>
            )}
          </div>
        )}

        {overview.hasRechSeries ? (
          <>
            <ChartCanvas
              type="line"
              labels={overview.labels}
              datasets={chartDatasets}
              yFormat={trendMetric === 'a' ? K : N}
              ariaLabel="Recharge trend compared to 52 weeks earlier"
              themeKey={themeKey}
            />
            <p className="text-[12.5px] text-[var(--ink-3)] m-0">
              {overview.hasLySeries
                ? 'Dashed line aligns the same period 52 weeks earlier (364 days) so weekdays and fortnightly pay cycles line up.'
                : 'No data 52 weeks earlier for this window to overlay a year-over-year baseline.'}
            </p>
          </>
        ) : (
          <p className="text-[13.5px] text-[var(--ink-2)] m-0 py-4">
            Load the <b>RECHARGE</b> export to display the overall revenue and volume trend.
          </p>
        )}
      </section>

      {/* Three-Column Executive Drivers */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <DriverCard
          title="Top plan categories"
          subtitle="Bundle revenue share"
          slice={overview.topCategories}
          missingLabel="BUNDLES"
          targetTab="plans"
          onNavigateTab={onNavigateTab}
          clickableRows
        />
        <DriverCard
          title="Channel mix"
          subtitle="Top-up source share"
          slice={overview.topChannels}
          missingLabel="RECHARGE_CHANNEL"
          targetTab="channels"
          onNavigateTab={onNavigateTab}
          clickableRows
        />
        <DriverCard
          title="Card denominations"
          subtitle={net === 'fixed' ? 'Physical cards (mobile only)' : 'Physical recharge cards'}
          slice={overview.topCards}
          missingLabel="RECHARGE_BY_CARD_VALUE"
          targetTab="amounts"
          onNavigateTab={onNavigateTab}
        />
      </div>

      {/* Network Breakdown */}
      {overview.networkSplit.length > 0 && (
        <section className="bg-[var(--panel)] border border-[var(--rule)] rounded-[10px] p-4 sm:px-5 grid gap-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="grid gap-0.5">
              <h3 className="font-display font-semibold text-[17px] m-0 text-[var(--ink)]">
                Network mix
              </h3>
              <span className="text-[12.5px] text-[var(--ink-3)]">
                All networks in selected period ({fmtFullDay(d0, from)} – {fmtFullDay(d0, to)})
              </span>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('freq', null)}
              className="text-[13px] font-medium text-[var(--accent)] bg-transparent border-0 p-0 cursor-pointer hover:underline whitespace-nowrap shrink-0"
            >
              Frequency profile ›
            </button>
          </div>

          <div className="overflow-x-auto border border-[var(--rule)] rounded-lg">
            <table className="w-full border-collapse text-[13.5px] min-w-[580px]">
              <thead>
                <tr>
                  <th className="bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] px-2.5 py-2 border-b border-[var(--rule)] text-left">
                    Network
                  </th>
                  <th className="bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] px-2.5 py-2 border-b border-[var(--rule)] text-right">
                    Value
                  </th>
                  <th className="bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] px-2.5 py-2 border-b border-[var(--rule)] text-right">
                    Share
                  </th>
                  <th className="bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] px-2.5 py-2 border-b border-[var(--rule)] text-right">
                    Recharges
                  </th>
                  <th className="bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] px-2.5 py-2 border-b border-[var(--rule)] text-right">
                    Avg K
                  </th>
                  <th className="bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] px-2.5 py-2 border-b border-[var(--rule)] text-right">
                    Δ prior
                  </th>
                  <th className="bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] px-2.5 py-2 border-b border-[var(--rule)] text-right">
                    Δ LY
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-[var(--accent-soft)] font-semibold">
                  <td className="px-2.5 py-2 border-b border-[var(--rule)] text-left">
                    Total ({overview.networkSplit.length})
                  </td>
                  <td className="px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums">
                    {K(totalNetVal)}
                  </td>
                  <td className="px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums">
                    100%
                  </td>
                  <td className="px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums">
                    {N(totalNetQty)}
                  </td>
                  <td className="px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums">
                    {totalNetQty ? (totalNetVal / totalNetQty).toFixed(2) : '–'}
                  </td>
                  <td className="px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums">
                    <DeltaText val={chg(totalNetVal, totalNetPa)} />
                  </td>
                  <td className="px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums">
                    <DeltaText val={chg(totalNetVal, totalNetLa)} />
                  </td>
                </tr>
                {overview.networkSplit.map((r) => {
                  const sh = totalNetVal ? (r.a / totalNetVal) * 100 : 0;
                  return (
                    <tr key={r.id} className="hover:bg-[var(--hover)] transition-colors">
                      <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-left">
                        {r.name}
                      </td>
                      <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums">
                        {K(r.a)}
                      </td>
                      <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums">
                        {sh.toFixed(1)}%
                      </td>
                      <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums">
                        {N(r.q)}
                      </td>
                      <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums">
                        {r.q ? (r.a / r.q).toFixed(2) : '–'}
                      </td>
                      <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums">
                        <DeltaText val={chg(r.a, r.pa)} />
                      </td>
                      <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums">
                        <DeltaText val={chg(r.a, r.la)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
