import type { StripMetrics } from '../lib/aggregation';
import { K, N, arrow, dcls, pct } from '../lib/dateAndFormat';

interface SummaryStripProps {
  metrics: StripMetrics;
}

interface KpiCardProps {
  label: string;
  value: string;
  prior: number | null;
  ly: number | null;
  emptyNote?: string;
}

function DeltaSpan({ val }: { val: number | null }) {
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

function KpiCard({ label, value, prior, ly, emptyNote }: KpiCardProps) {
  return (
    <div className="bg-[var(--panel)] border border-[var(--rule)] rounded-lg px-3.5 py-3 grid gap-0.5 min-w-0">
      <span className="text-[12px] text-[var(--ink-2)] tracking-[0.02em] font-medium">
        {label}
      </span>
      <span className="font-display font-bold text-[24px] leading-[1.2] tabular-nums text-[var(--ink)]">
        {value}
      </span>
      {emptyNote ? (
        <span className="text-[12.5px] text-[var(--ink-2)] tabular-nums">{emptyNote}</span>
      ) : (
        <span className="text-[12.5px] text-[var(--ink-2)] tabular-nums">
          <DeltaSpan val={prior} /> prior · <DeltaSpan val={ly} /> LY
        </span>
      )}
    </div>
  );
}

export function SummaryStrip({ metrics }: SummaryStripProps) {
  return (
    <section aria-label="Key metrics" className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
      <KpiCard
        label="Recharge value"
        value={K(metrics.value)}
        prior={metrics.valuePrior}
        ly={metrics.valueLy}
      />
      <KpiCard
        label="Recharges"
        value={N(metrics.count)}
        prior={metrics.countPrior}
        ly={metrics.countLy}
      />
      <KpiCard
        label="Avg recharge"
        value={`K${metrics.avgRech.toFixed(2)}`}
        prior={metrics.avgRechPrior}
        ly={metrics.avgRechLy}
      />
      <KpiCard
        label="Avg daily value"
        value={K(metrics.avgDailyValue)}
        prior={metrics.valuePrior}
        ly={metrics.valueLy}
      />
      {metrics.subsPerDay != null ? (
        <KpiCard
          label="Subs recharging / day"
          value={N(metrics.subsPerDay)}
          prior={metrics.subsPrior}
          ly={metrics.subsLy}
        />
      ) : (
        <KpiCard
          label="Subs recharging / day"
          value="–"
          prior={null}
          ly={null}
          emptyNote="Daily subscriber counts unavailable for period"
        />
      )}
    </section>
  );
}
