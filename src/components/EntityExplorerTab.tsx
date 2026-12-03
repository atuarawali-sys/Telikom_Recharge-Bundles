import { useMemo } from 'react';
import type {
  Granularity,
  MetricMode,
  NetworkFilter,
  RechargeData,
  SortState,
  TabId,
} from '../types/recharge';
import { computeEntityBreakdown, netOK } from '../lib/aggregation';
import { K, N } from '../lib/dateAndFormat';
import { ChartCanvas } from './ChartCanvas';
import { DrillTable } from './DrillTable';

interface EntityExplorerTabProps {
  tab: Exclude<TabId, 'freq'>;
  data: RechargeData;
  d0: number;
  from: number;
  to: number;
  gran: Granularity;
  net: NetworkFilter;
  metric: MetricMode;
  onMetricChange: (m: MetricMode) => void;
  drill: number | null;
  onDrillChange: (id: number | null) => void;
  search: string;
  onSearchChange: (q: string) => void;
  cardType: number;
  onCardTypeChange: (ct: number) => void;
  sort: SortState;
  onSortChange: (s: SortState) => void;
  themeKey: string;
}

export function EntityExplorerTab({
  tab,
  data,
  d0,
  from,
  to,
  gran,
  net,
  metric,
  onMetricChange,
  drill,
  onDrillChange,
  search,
  onSearchChange,
  cardType,
  onCardTypeChange,
  sort,
  onSortChange,
  themeKey,
}: EntityExplorerTabProps) {
  const qLower = search.trim().toLowerCase();

  const viewConfig = useMemo(() => {
    if (tab === 'plans') {
      const bund = data.bund;
      if (!bund) return null;

      if (drill == null && !qLower) {
        const breakdown = computeEntityBreakdown({
          rawRows: bund.rows,
          from,
          to,
          d0,
          gran,
          metric,
          vals: [2, 3],
          hasQty: true,
          ent: (r) => {
            const p = bund.plans[r[1]];
            return p && netOK.plan(p.net, net) ? p.c : null;
          },
          nameOf: (id) => bund.cats[id] ?? String(id),
        });
        return {
          title: 'Plans by category',
          crumbs: 'All categories',
          hasCrumbReset: false,
          hasQty: true,
          nameLabel: 'Bundle category',
          onRowClick: (id: number) => {
            onDrillChange(id);
            onSortChange({ k: 'a', dir: -1 });
          },
          emptyNote: '',
          breakdown,
          exportName: 'recharge-plan-categories',
        };
      }

      const breakdown = computeEntityBreakdown({
        rawRows: bund.rows,
        from,
        to,
        d0,
        gran,
        metric,
        vals: [2, 3],
        hasQty: true,
        ent: (r) => {
          const p = bund.plans[r[1]];
          if (!p || !netOK.plan(p.net, net)) return null;
          const matchesCat = drill == null || p.c === drill;
          const matchesQuery =
            !qLower ||
            p.n.toLowerCase().includes(qLower) ||
            (bund.cats[p.c] ?? '').toLowerCase().includes(qLower);
          return matchesCat && matchesQuery ? r[1] : null;
        },
        nameOf: (id) => bund.plans[id]?.n ?? String(id),
        subOf: (id) => {
          const p = bund.plans[id];
          if (!p) return '';
          const catPart = drill == null ? (bund.cats[p.c] ?? '') : '';
          const netPart = net === 'all' ? (p.net ? ' · Fixed' : ' · Mobile') : '';
          return `${catPart}${netPart}`.trim();
        },
      });

      return {
        title: drill != null ? `${bund.cats[drill] ?? ''} plans` : `Plans matching "${search}"`,
        crumbs: drill != null ? (bund.cats[drill] ?? '') : 'Search',
        hasCrumbReset: true,
        hasQty: true,
        nameLabel: 'Plan',
        onRowClick: undefined,
        emptyNote: '',
        breakdown,
        exportName: drill != null ? `plans-${bund.cats[drill] ?? 'detail'}` : 'plans-search',
      };
    }

    if (tab === 'amounts') {
      const card = data.card;
      if (!card) return null;

      const breakdown = computeEntityBreakdown({
        rawRows: card.rows,
        from,
        to,
        d0,
        gran,
        metric,
        vals: [3, 4],
        hasQty: true,
        ent: (r) => (cardType < 0 || r[2] === cardType ? r[1] : null),
        nameOf: (id) => `K${card.values[id]} card`,
      });

      return {
        title: 'Recharge amounts by card value',
        crumbs: 'Physical recharge cards (RaitKad / TopKad)',
        hasCrumbReset: false,
        hasQty: true,
        nameLabel: 'Card value',
        onRowClick: undefined,
        emptyNote:
          net === 'fixed'
            ? 'Recharge cards are mobile only, so the network filter does not apply here.'
            : 'Cards make up about 60% of mobile recharge value. The rest is e-top-up through USSD, banks and EVD (see Channels).',
        breakdown,
        exportName: 'recharge-card-amounts',
      };
    }

    // channels
    const chan = data.chan;
    if (!chan) return null;
    const l2Names = [...new Set(chan.l3.map((x) => x.l2))];

    if (drill == null) {
      const breakdown = computeEntityBreakdown({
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

      return {
        title: 'Recharge by channel',
        crumbs: 'All channels',
        hasCrumbReset: false,
        hasQty: false,
        nameLabel: 'Channel',
        onRowClick: (id: number) => {
          onDrillChange(id);
          onSortChange({ k: 'a', dir: -1 });
        },
        emptyNote: 'The channel file has value only, no count.',
        breakdown,
        exportName: 'recharge-channels',
      };
    }

    const activeL2 = l2Names[drill] ?? '';
    const breakdown = computeEntityBreakdown({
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
        return item && item.l2 === activeL2 ? r[1] : null;
      },
      nameOf: (id) => chan.l3[id]?.l3 ?? String(id),
    });

    return {
      title: `${activeL2} sub-channels`,
      crumbs: activeL2,
      hasCrumbReset: true,
      hasQty: false,
      nameLabel: 'Sub-channel',
      onRowClick: undefined,
      emptyNote: '',
      breakdown,
      exportName: `channels-${activeL2.toLowerCase().replace(/\s+/g, '-')}`,
    };
  }, [tab, data, d0, from, to, gran, net, metric, drill, qLower, search, cardType, onDrillChange, onSortChange]);

  if (!viewConfig) return null;

  const { breakdown, hasQty, title, crumbs, hasCrumbReset, nameLabel, onRowClick, emptyNote, exportName } =
    viewConfig;
  const activeMetricIdx = metric === 'q' && hasQty ? 1 : 0;

  return (
    <section className="bg-[var(--panel)] border border-[var(--rule)] rounded-[10px] p-4 sm:px-5 grid gap-3.5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid gap-0.5">
          <h2 className="font-display font-semibold text-[19px] m-0 text-[var(--ink)]">{title}</h2>
          <div className="flex items-center gap-1.5 text-[13.5px] flex-wrap text-[var(--ink-2)]">
            {hasCrumbReset ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onDrillChange(null);
                    onSearchChange('');
                  }}
                  className="bg-transparent border-0 text-[var(--accent)] cursor-pointer p-0 underline hover:opacity-80"
                >
                  {tab === 'plans' ? 'All categories' : 'All channels'}
                </button>
                <span aria-hidden="true">›</span>
                <span>{crumbs}</span>
              </>
            ) : (
              <span>{crumbs}</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {tab === 'plans' && (
            <input
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search plans (e.g. 5GB, MOA)"
              aria-label="Search plans"
              className="text-[13.5px] text-[var(--ink)] bg-[var(--bg)] border border-[var(--rule)] rounded-md px-2.5 py-1 min-w-[200px]"
            />
          )}

          {tab === 'amounts' && data.card && (
            <select
              value={cardType}
              onChange={(e) => onCardTypeChange(Number(e.target.value))}
              aria-label="Card type"
              className="text-[13.5px] text-[var(--ink)] bg-[var(--bg)] border border-[var(--rule)] rounded-md px-2 py-1"
            >
              <option value={-1}>All cards</option>
              {data.card.types.map((t, idx) => (
                <option key={t} value={idx}>
                  {t}
                </option>
              ))}
            </select>
          )}

          {hasQty && (
            <div className="inline-flex border border-[var(--rule)] rounded-md overflow-hidden">
              <button
                type="button"
                aria-pressed={metric !== 'q'}
                onClick={() => onMetricChange('a')}
                className={`text-[13px] px-2.5 py-1 border-0 cursor-pointer whitespace-nowrap transition-colors ${
                  metric !== 'q'
                    ? 'bg-[var(--accent)] text-[var(--panel)]'
                    : 'bg-transparent text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                Value
              </button>
              <button
                type="button"
                aria-pressed={metric === 'q'}
                onClick={() => onMetricChange('q')}
                className={`text-[13px] px-2.5 py-1 border-0 cursor-pointer whitespace-nowrap transition-colors ${
                  metric === 'q'
                    ? 'bg-[var(--accent)] text-[var(--panel)]'
                    : 'bg-transparent text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                Count
              </button>
            </div>
          )}
        </div>
      </div>

      <ChartCanvas
        type="line"
        labels={breakdown.labels}
        datasets={breakdown.series}
        yFormat={activeMetricIdx ? N : K}
        ariaLabel={`${title} over time`}
        themeKey={themeKey}
      />

      {(breakdown.rows.length > 6 || emptyNote) && (
        <p className="text-[12.5px] text-[var(--ink-3)] m-0">
          {breakdown.rows.length > 6
            ? `Chart shows the top 6 by ${activeMetricIdx ? 'count' : 'value'} in the period. All ${breakdown.rows.length} are in the table.`
            : ''}{' '}
          {emptyNote}
        </p>
      )}

      <DrillTable
        rows={breakdown.rows}
        hasQty={hasQty}
        nameLabel={nameLabel}
        sort={sort}
        onSortChange={onSortChange}
        onRowClick={onRowClick}
        topIds={breakdown.topIds}
        exportFileName={exportName}
      />
    </section>
  );
}
