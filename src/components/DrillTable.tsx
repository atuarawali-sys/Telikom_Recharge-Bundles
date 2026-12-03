import { useMemo, useState } from 'react';
import type { DrillRow, SortKey, SortState } from '../types/recharge';
import { K, N, arrow, chg, dcls, pct } from '../lib/dateAndFormat';

const SERIES_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];

interface DrillTableProps {
  rows: DrillRow[];
  hasQty: boolean;
  nameLabel: string;
  sort: SortState;
  onSortChange: (next: SortState) => void;
  onRowClick?: (id: number) => void;
  topIds: Map<number, number>;
  exportFileName: string;
}

export function DrillTable({
  rows,
  hasQty,
  nameLabel,
  sort,
  onSortChange,
  onRowClick,
  topIds,
  exportFileName,
}: DrillTableProps) {
  const [toast, setToast] = useState('');

  const tot = useMemo(
    () =>
      rows.reduce(
        (s, r) => ({
          a: s.a + r.a,
          q: s.q + r.q,
          pa: s.pa + r.pa,
          la: s.la + r.la,
        }),
        { a: 0, q: 0, pa: 0, la: 0 }
      ),
    [rows]
  );

  const sortedRows = useMemo(() => {
    const k = sort.k;
    const dir = sort.dir;
    const val = (r: DrillRow): string | number => {
      if (k === 'name') return r.name.toLowerCase();
      if (k === 'avg') return r.q ? r.a / r.q : 0;
      if (k === 'dp') return chg(r.a, r.pa) ?? -9;
      if (k === 'dl') return chg(r.a, r.la) ?? -9;
      if (k === 'sh') return r.a;
      return r[k];
    };
    return rows.slice().sort((x, y) => {
      const vx = val(x);
      const vy = val(y);
      return (vx > vy ? 1 : vx < vy ? -1 : 0) * dir;
    });
  }, [rows, sort]);

  const maxA = useMemo(() => Math.max(...rows.map((r) => r.a), 1), [rows]);

  const handleSort = (k: SortKey) => {
    onSortChange({
      k,
      dir: sort.k === k ? (sort.dir === 1 ? -1 : 1) : k === 'name' ? 1 : -1,
    });
  };

  const renderHeaderCell = (key: SortKey, label: string, alignLeft = false) => {
    const active = sort.k === key;
    return (
      <th
        key={key}
        onClick={() => handleSort(key)}
        aria-sort={active ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}
        className={`sticky top-0 bg-[var(--panel)] font-semibold text-[12px] text-[var(--ink-2)] tracking-[0.02em] px-2.5 py-2 border-b border-[var(--rule)] cursor-pointer select-none whitespace-nowrap ${
          alignLeft ? 'text-left' : 'text-right'
        }`}
      >
        {label}
        {active ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}
      </th>
    );
  };

  const buildRowsMatrix = (): string[][] => {
    const headers = [nameLabel, 'Value', 'Share'];
    if (hasQty) headers.push('Count', 'Avg K');
    headers.push('Δ prior', 'Δ LY');

    const totRow = [
      `Total (${rows.length})`,
      K(tot.a),
      '100%',
      ...(hasQty ? [N(tot.q), tot.q ? (tot.a / tot.q).toFixed(2) : '–'] : []),
      pct(chg(tot.a, tot.pa)),
      pct(chg(tot.a, tot.la)),
    ];

    const bodyRows = sortedRows.map((r) => {
      const sh = tot.a ? `${((r.a / tot.a) * 100).toFixed(1)}%` : '0.0%';
      return [
        r.sub ? `${r.name} (${r.sub})` : r.name,
        K(r.a),
        sh,
        ...(hasQty ? [N(r.q), r.q ? (r.a / r.q).toFixed(2) : '–'] : []),
        pct(chg(r.a, r.pa)),
        pct(chg(r.a, r.la)),
      ];
    });

    return [headers, totRow, ...bodyRows];
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  const handleCopy = async () => {
    const tsv = buildRowsMatrix()
      .map((row) => row.join('\t'))
      .join('\n');
    try {
      await navigator.clipboard.writeText(tsv);
      showToast('Copied. Paste into Excel or Word.');
    } catch {
      showToast('Copy blocked here. Use Download CSV instead.');
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildRowsMatrix()
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${exportFileName}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV downloaded.');
  };

  const totDp = chg(tot.a, tot.pa);
  const totDl = chg(tot.a, tot.la);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12.5px] text-[var(--ink-3)]">
          {onRowClick ? 'Click a row to drill down. Click a column header to sort.' : 'Click a column header to sort.'}
        </span>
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
              {renderHeaderCell('name', nameLabel, true)}
              {renderHeaderCell('a', 'Value')}
              {renderHeaderCell('sh', 'Share')}
              {hasQty && renderHeaderCell('q', 'Count')}
              {hasQty && renderHeaderCell('avg', 'Avg K')}
              {renderHeaderCell('dp', 'Δ prior')}
              {renderHeaderCell('dl', 'Δ LY')}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-[var(--accent-soft)] font-semibold">
              <td className="px-2.5 py-2 border-b border-[var(--rule)] text-left whitespace-nowrap">
                Total ({rows.length})
              </td>
              <td className="px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                {K(tot.a)}
              </td>
              <td className="px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                100%
              </td>
              {hasQty && (
                <>
                  <td className="px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                    {N(tot.q)}
                  </td>
                  <td className="px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                    {tot.q ? (tot.a / tot.q).toFixed(2) : '–'}
                  </td>
                </>
              )}
              <td
                className={`px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap ${
                  dcls(totDp) === 'up'
                    ? 'text-[var(--good)]'
                    : dcls(totDp) === 'down'
                      ? 'text-[var(--bad)]'
                      : ''
                }`}
              >
                {arrow(totDp)}
                {pct(totDp)}
              </td>
              <td
                className={`px-2.5 py-2 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap ${
                  dcls(totDl) === 'up'
                    ? 'text-[var(--good)]'
                    : dcls(totDl) === 'down'
                      ? 'text-[var(--bad)]'
                      : ''
                }`}
              >
                {arrow(totDl)}
                {pct(totDl)}
              </td>
            </tr>

            {sortedRows.map((r) => {
              const sh = tot.a ? r.a / tot.a : 0;
              const dp = chg(r.a, r.pa);
              const dl = chg(r.a, r.la);
              const colorIdx = topIds.get(r.id);

              return (
                <tr
                  key={r.id}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(r.id) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onRowClick(r.id);
                          }
                        }
                      : undefined
                  }
                  className={
                    onRowClick
                      ? 'cursor-pointer hover:bg-[var(--hover)] focus-visible:bg-[var(--hover)] transition-colors'
                      : 'hover:bg-[var(--hover)] transition-colors'
                  }
                >
                  <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-left min-w-[200px]">
                    {colorIdx != null && (
                      <span
                        className="inline-block w-3 h-[3px] rounded-sm align-middle mr-1.5"
                        style={{ backgroundColor: SERIES_COLORS[colorIdx % SERIES_COLORS.length] }}
                        aria-hidden="true"
                      />
                    )}
                    <span>{r.name}</span>
                    {r.sub && (
                      <span className="text-[12.5px] text-[var(--ink-3)] ml-1.5">{r.sub}</span>
                    )}
                  </td>
                  <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                    {K(r.a)}
                  </td>
                  <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                    {(sh * 100).toFixed(1)}%
                    <span
                      className="inline-block h-1.5 rounded-sm bg-[var(--accent)] opacity-55 align-middle ml-1.5"
                      style={{ width: `${Math.max(2, (r.a / maxA) * 48)}px` }}
                      aria-hidden="true"
                    />
                  </td>
                  {hasQty && (
                    <>
                      <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                        {N(r.q)}
                      </td>
                      <td className="px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap">
                        {r.q ? (r.a / r.q).toFixed(2) : '–'}
                      </td>
                    </>
                  )}
                  <td
                    className={`px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap ${
                      dcls(dp) === 'up'
                        ? 'text-[var(--good)]'
                        : dcls(dp) === 'down'
                          ? 'text-[var(--bad)]'
                          : ''
                    }`}
                  >
                    {arrow(dp)}
                    {pct(dp)}
                  </td>
                  <td
                    className={`px-2.5 py-1.5 border-b border-[var(--rule)] text-right tabular-nums whitespace-nowrap ${
                      dcls(dl) === 'up'
                        ? 'text-[var(--good)]'
                        : dcls(dl) === 'down'
                          ? 'text-[var(--bad)]'
                          : ''
                    }`}
                  >
                    {arrow(dl)}
                    {pct(dl)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
