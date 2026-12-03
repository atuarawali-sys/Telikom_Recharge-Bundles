import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Moon, Sun, Upload } from 'lucide-react';
import type {
  Granularity,
  MetricMode,
  NetworkFilter,
  PresetKey,
  RechargeData,
  SortState,
  TabId,
} from './types/recharge';
import {
  computePresetRange,
  dt,
  fmtFullDay,
  fromIso,
  iso,
} from './lib/dateAndFormat';
import { getLastDayIndex, idbClear, idbGet, idbPut, tryLoadHostedJson } from './lib/storage';
import { parseExcelFiles } from './lib/excelParser';
import { computeStripMetrics } from './lib/aggregation';
import { buildSampleDataset } from './lib/sampleData';
import { SummaryStrip } from './components/SummaryStrip';
import { OverviewTab } from './components/OverviewTab';
import { EntityExplorerTab } from './components/EntityExplorerTab';
import { FrequencyTab } from './components/FrequencyTab';
import { EmptyState } from './components/EmptyState';

const NEEDS: Record<Exclude<TabId, 'overview'>, [keyof RechargeData, string]> = {
  plans: ['bund', 'BUNDLES'],
  amounts: ['card', 'RECHARGE_BY_CARD_VALUE'],
  channels: ['chan', 'RECHARGE_CHANNEL'],
  freq: ['rech', 'RECHARGE'],
};

const TABS: { id: TabId; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'plans', label: 'Plans' },
  { id: 'amounts', label: 'Amounts' },
  { id: 'channels', label: 'Channels' },
  { id: 'freq', label: 'Recharge frequency' },
];

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<RechargeData | null>(null);
  const [d0, setD0] = useState<number>(() => Date.UTC(2022, 0, 1));
  const [lastDay, setLastDay] = useState<number>(1796);
  const [isSample, setIsSample] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [preset, setPreset] = useState<PresetKey>('28');
  const [from, setFrom] = useState<number>(1769);
  const [to, setTo] = useState<number>(1796);
  const [gran, setGran] = useState<Granularity>('day');
  const [net, setNet] = useState<NetworkFilter>('mobile');

  const [tab, setTab] = useState<TabId>('overview');
  const [metric, setMetric] = useState<MetricMode>('a');
  const [drill, setDrill] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [cardType, setCardType] = useState<number>(-1);
  const [sort, setSort] = useState<SortState>({ k: 'a', dir: -1 });

  const [themePref, setThemePref] = useState<'system' | 'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('recharge-explorer-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage errors
    }
    return 'system';
  });
  const [resolvedDark, setResolvedDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  // Sync theme attributes on <html> and track effective dark mode for ChartCanvas
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const isDark = themePref === 'dark' || (themePref === 'system' && mq.matches);
      setResolvedDark(isDark);
      const root = document.documentElement;
      if (themePref === 'system') {
        root.removeAttribute('data-theme');
      } else {
        root.setAttribute('data-theme', themePref);
      }
      root.classList.toggle('dark', isDark);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [themePref]);

  const toggleTheme = () => {
    const next: 'light' | 'dark' = resolvedDark ? 'light' : 'dark';
    setThemePref(next);
    try {
      localStorage.setItem('recharge-explorer-theme', next);
    } catch {
      // ignore
    }
  };

  const applyDataset = useCallback(
    (nextOut: RechargeData, nextD0: number, msg: string, sampleFlag = false) => {
      const normalized: RechargeData = {
        ...nextOut,
        rech: nextOut.rech ?? { nets: ['Mobile', 'FBB', 'FWB'], rows: [] },
        subs: nextOut.subs ?? { daily: [], monthly: [] },
      };
      const last = getLastDayIndex(normalized);
      const nextFrom = Math.max(0, last - 27);

      setD0(nextD0);
      setLastDay(last);
      setData(normalized);
      setIsSample(sampleFlag);
      setFrom(nextFrom);
      setTo(last);
      setPreset('28');
      setGran('day');
      setDrill(null);
      setSearch('');
      setCardType(-1);
      setSort({ k: 'a', dir: -1 });
      setErrorMsg('');

      const have = (
        [
          ['rech', 'Recharge'],
          ['chan', 'Channels'],
          ['card', 'Card values'],
          ['bund', 'Bundles'],
        ] as const
      )
        .filter(([k]) => Boolean(normalized[k]?.rows?.length))
        .map(([, label]) => label);
      const subsLabel =
        normalized.subs &&
        (normalized.subs.daily.length > 0 || normalized.subs.monthly.length > 0)
          ? ' · subscriber counts'
          : '';
      const prefix = msg ? `${msg} · ` : '';
      setStatusMsg(`${prefix}Data: ${have.join(', ')}${subsLabel} · to ${fmtFullDay(nextD0, last)}`);
      setLoading(false);
    },
    []
  );

  // Initial load: hosted JSON -> IndexedDB -> EmptyState
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const hosted = await tryLoadHostedJson();
      if (cancelled) return;
      if (hosted) {
        applyDataset(hosted.data.out, hosted.data.d0, hosted.message, Boolean(hosted.data.isSample));
        return;
      }
      const cached = await idbGet();
      if (cancelled) return;
      if (cached?.out) {
        applyDataset(cached.out, cached.d0, 'Showing the files you loaded last', Boolean(cached.isSample));
        return;
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyDataset]);

  const handleFiles = async (files: File[]) => {
    if (!files.length) return;
    setErrorMsg('');
    try {
      const parsed = await parseExcelFiles(files, (msg) => setStatusMsg(msg));
      const merged: RechargeData = { ...parsed.out };
      if (data && d0 === parsed.d0 && !isSample) {
        if (!merged.rech?.rows.length && data.rech?.rows.length) merged.rech = data.rech;
        if (!merged.chan && data.chan) merged.chan = data.chan;
        if (!merged.card && data.card) merged.card = data.card;
        if (!merged.bund && data.bund) merged.bund = data.bund;
        if (data.subs) {
          merged.subs = {
            daily: merged.subs?.daily.length ? merged.subs.daily : data.subs.daily,
            monthly: merged.subs?.monthly.length ? merged.subs.monthly : data.subs.monthly,
          };
        }
      }
      const msg =
        `Loaded ${parsed.loadedCount} file${parsed.loadedCount === 1 ? '' : 's'}` +
        (parsed.skipped.length ? ` (skipped: ${parsed.skipped.join(', ')})` : '');
      applyDataset(merged, parsed.d0, msg, false);
      await idbPut({ d0: parsed.d0, out: merged, isSample: false });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse selected files.';
      setErrorMsg(`Could not read the files: ${msg}`);
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    void handleFiles(files);
    e.target.value = '';
  };

  const handleLoadSample = () => {
    const sample = buildSampleDataset();
    applyDataset(sample.out, sample.d0, 'Sample telecom dataset', true);
  };

  const handleClearData = async () => {
    await idbClear();
    setData(null);
    setIsSample(false);
    setStatusMsg('');
    setErrorMsg('');
  };

  const handlePresetChange = (nextPreset: PresetKey) => {
    setPreset(nextPreset);
    if (nextPreset === 'custom') return;
    const range = computePresetRange(nextPreset, d0, lastDay, gran);
    setFrom(range.from);
    setTo(range.to);
    setGran(range.gran);
  };

  const handleFromChange = (val: string) => {
    const v = fromIso(d0, val);
    if (isFinite(v)) {
      setFrom(Math.max(0, Math.min(v, to)));
      setPreset('custom');
    }
  };

  const handleToChange = (val: string) => {
    const v = fromIso(d0, val);
    if (isFinite(v)) {
      setTo(Math.min(lastDay, Math.max(v, from)));
      setPreset('custom');
    }
  };

  const handleTabChange = (nextTab: TabId, drillId: number | null = null) => {
    setTab(nextTab);
    setDrill(drillId);
    setSearch('');
    setSort({ k: 'a', dir: -1 });
    setMetric(nextTab === 'freq' ? 'rps' : 'a');
  };

  const lastYearNum = dt(d0, lastDay).getUTCFullYear();
  const minYearNum = dt(d0, 0).getUTCFullYear();
  const minIso = iso(d0, 0);
  const maxIso = iso(d0, lastDay);

  const stripMetrics = useMemo(() => {
    if (!data) return null;
    return computeStripMetrics(data, d0, from, to, gran, net);
  }, [data, d0, from, to, gran, net]);

  const activeNeed = tab === 'overview' ? null : NEEDS[tab];
  const hasTabData = useMemo(() => {
    if (!data) return false;
    if (tab === 'overview') {
      return Boolean(
        (data.rech?.rows.length ?? 0) > 0 ||
          (data.bund?.rows.length ?? 0) > 0 ||
          (data.chan?.rows.length ?? 0) > 0 ||
          (data.card?.rows.length ?? 0) > 0
      );
    }
    if (!activeNeed) return false;
    const slice = data[activeNeed[0]];
    if (!slice) return false;
    if (activeNeed[0] === 'rech') {
      return (data.rech?.rows.length ?? 0) > 0;
    }
    return true;
  }, [data, tab, activeNeed]);

  const themeKey = resolvedDark ? 'dark' : 'light';

  return (
    <div className="min-h-screen flex flex-col">
      <input
        ref={fileInputRef}
        id="files-upload"
        type="file"
        multiple
        accept=".xlsx,.xls,.csv"
        onChange={handleFileInputChange}
        className="sr-only"
      />

      {/* Sticky Top Header */}
      <header className="sticky top-0 z-20 bg-[var(--panel)] border-b border-[var(--rule)]">
        <div className="max-w-[1180px] mx-auto px-4 py-2.5 flex items-center justify-between gap-4">
          <span className="font-display font-bold text-[20px] tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0">
            Recharge Explorer
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium border border-[var(--rule)] bg-[var(--bg)] text-[var(--ink)] rounded-md px-3 py-1.5 cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              Load Excel files
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={resolvedDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={resolvedDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center w-8 h-8 border border-[var(--rule)] bg-[var(--bg)] text-[var(--ink-2)] rounded-md cursor-pointer hover:border-[var(--accent)] hover:text-[var(--ink)] transition-colors shrink-0"
            >
              {resolvedDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1180px] w-full mx-auto px-4 py-4 pb-16 grid gap-4">
        {/* Global Filter Toolbar (shown when data is loaded) */}
        {data && (
          <section
            aria-label="Period and network filters"
            className="bg-[var(--panel)] border border-[var(--rule)] rounded-lg px-3.5 py-2.5 flex flex-wrap items-center gap-x-5 gap-y-2.5"
          >
            <div className="flex items-center gap-2 flex-wrap">
              <label
                htmlFor="preset"
                className="text-[12px] font-medium text-[var(--ink-2)] tracking-[0.02em]"
              >
                Period
              </label>
              <select
                id="preset"
                value={preset}
                onChange={(e) => handlePresetChange(e.target.value as PresetKey)}
                className="text-[13.5px] text-[var(--ink)] bg-[var(--bg)] border border-[var(--rule)] rounded-md px-2 py-1"
              >
                <option value="7">Last 7 days</option>
                <option value="28">Last 4 weeks</option>
                <option value="mtd">Month to date</option>
                <option value="lm">Last full month</option>
                <option value="ytd">Year to date</option>
                {lastYearNum - 1 >= minYearNum && (
                  <option value="py">{lastYearNum - 1}</option>
                )}
                {lastYearNum - 2 >= minYearNum && (
                  <option value="ppy">{lastYearNum - 2}</option>
                )}
                <option value="all">All ({minYearNum} to date)</option>
                <option value="custom">Custom</option>
              </select>
              <input
                type="date"
                aria-label="From date"
                value={iso(d0, from)}
                min={minIso}
                max={maxIso}
                onChange={(e) => handleFromChange(e.target.value)}
                className="text-[13.5px] text-[var(--ink)] bg-[var(--bg)] border border-[var(--rule)] rounded-md px-2 py-1 tabular-nums"
              />
              <input
                type="date"
                aria-label="To date"
                value={iso(d0, to)}
                min={minIso}
                max={maxIso}
                onChange={(e) => handleToChange(e.target.value)}
                className="text-[13.5px] text-[var(--ink)] bg-[var(--bg)] border border-[var(--rule)] rounded-md px-2 py-1 tabular-nums"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[12px] font-medium text-[var(--ink-2)] tracking-[0.02em]">
                View by
              </span>
              <div className="inline-flex border border-[var(--rule)] rounded-md overflow-hidden">
                {(['day', 'week', 'month'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={gran === g}
                    onClick={() => setGran(g)}
                    className={`text-[13px] px-2.5 py-1 border-0 cursor-pointer capitalize whitespace-nowrap transition-colors ${
                      gran === g
                        ? 'bg-[var(--accent)] text-[var(--panel)]'
                        : 'bg-transparent text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor="net"
                className="text-[12px] font-medium text-[var(--ink-2)] tracking-[0.02em]"
              >
                Network
              </label>
              <select
                id="net"
                value={net}
                onChange={(e) => setNet(e.target.value as NetworkFilter)}
                className="text-[13.5px] text-[var(--ink)] bg-[var(--bg)] border border-[var(--rule)] rounded-md px-2 py-1"
              >
                <option value="mobile">Mobile</option>
                <option value="fixed">Fixed (FBB+FWB)</option>
                <option value="all">All</option>
              </select>
            </div>
          </section>
        )}

        {loading && (
          <p className="font-mono-data text-[13px] text-[var(--ink-2)] m-0">
            Loading recharge data…
          </p>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="bg-[var(--panel)] border border-[var(--bad)] text-[var(--bad)] rounded-lg px-4 py-2.5 text-[13.5px]"
          >
            {errorMsg}
          </div>
        )}

        {!loading && !data && (
          <EmptyState onFilesSelected={(f) => void handleFiles(f)} onLoadSample={handleLoadSample} />
        )}

        {data && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="status" className="text-[12.5px] text-[var(--ink-3)] m-0">
                {statusMsg}
              </p>
              <button
                type="button"
                onClick={() => void handleClearData()}
                className="text-[12.5px] text-[var(--ink-2)] hover:text-[var(--accent)] underline bg-transparent border-0 p-0 cursor-pointer whitespace-nowrap"
              >
                {isSample ? 'Exit sample data' : 'Clear saved data'}
              </button>
            </div>

            {stripMetrics && <SummaryStrip metrics={stripMetrics} />}

            <nav aria-label="Explorer sections" className="flex gap-1 border-b border-[var(--rule)] overflow-x-auto">
              <div role="tablist" className="flex gap-1">
                {TABS.map((t) => {
                  const selected = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      id={`tab-${t.id}`}
                      aria-selected={selected}
                      onClick={() => handleTabChange(t.id)}
                      className={`font-semibold text-[14.5px] bg-transparent border-0 border-b-2 px-3.5 py-2 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                        selected
                          ? 'text-[var(--ink)] border-b-[var(--accent)]'
                          : 'text-[var(--ink-2)] border-b-transparent hover:text-[var(--ink)]'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            </nav>

            {!hasTabData ? (
              <section className="bg-[var(--panel)] border border-[var(--rule)] rounded-[10px] p-5 grid gap-2">
                <h2 className="font-display font-semibold text-[19px] m-0 text-[var(--ink)]">
                  No data for this tab yet
                </h2>
                <p className="m-0 text-[var(--ink-2)]">
                  Load the <b>{activeNeed?.[1] ?? 'RECHARGE'}</b> export to see this tab.
                </p>
              </section>
            ) : tab === 'overview' && stripMetrics ? (
              <OverviewTab
                data={data}
                d0={d0}
                from={from}
                to={to}
                gran={gran}
                net={net}
                stripMetrics={stripMetrics}
                themeKey={themeKey}
                onNavigateTab={handleTabChange}
              />
            ) : tab === 'freq' ? (
              <FrequencyTab
                data={data}
                d0={d0}
                from={from}
                to={to}
                gran={gran}
                net={net}
                metric={metric}
                onMetricChange={setMetric}
                themeKey={themeKey}
              />
            ) : (
              <EntityExplorerTab
                tab={tab as Exclude<TabId, 'freq' | 'overview'>}
                data={data}
                d0={d0}
                from={from}
                to={to}
                gran={gran}
                net={net}
                metric={metric}
                onMetricChange={setMetric}
                drill={drill}
                onDrillChange={setDrill}
                search={search}
                onSearchChange={setSearch}
                cardType={cardType}
                onCardTypeChange={setCardType}
                sort={sort}
                onSortChange={setSort}
                themeKey={themeKey}
              />
            )}

            <p className="text-[12.5px] text-[var(--ink-3)] m-0">
              CBS and OCS combined, values in Kina. Δ prior = vs the same number of days immediately before. Δ LY = vs the same days 52 weeks earlier, so weekdays and pay cycles line up. Click a row to drill in, and click a column header to sort.
            </p>
          </>
        )}
      </main>
    </div>
  );
}
