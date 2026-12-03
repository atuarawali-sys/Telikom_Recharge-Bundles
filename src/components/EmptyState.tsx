import { useState, type DragEvent } from 'react';
import { Upload } from 'lucide-react';

interface EmptyStateProps {
  onFilesSelected: (files: File[]) => void;
  onLoadSample: () => void;
}

export function EmptyState({ onFilesSelected, onLoadSample }: EmptyStateProps) {
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) onFilesSelected(files);
  };

  return (
    <section
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`bg-[var(--panel)] border rounded-[10px] p-5 sm:p-6 grid gap-4 transition-colors ${
        dragging ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--rule)]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-1.5 max-w-2xl">
          <h2 className="font-display font-semibold text-[20px] m-0 text-[var(--ink)]">
            Load your recharge exports
          </h2>
          <p className="m-0 text-[var(--ink-2)]">
            Click <b>Load Excel files</b> or drop your `.xlsx`, `.xls`, or `.csv` exports here (you can select all files at once). Each file is recognised automatically by its column headings, so file names do not matter.
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <label
            htmlFor="files-upload"
            className="inline-flex items-center gap-1.5 text-[13.5px] font-medium bg-[var(--accent)] text-[var(--panel)] rounded-md px-3.5 py-2 cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            Load Excel files
          </label>
          <button
            type="button"
            onClick={onLoadSample}
            className="text-[13.5px] font-medium border border-[var(--rule)] bg-[var(--bg)] text-[var(--ink)] rounded-md px-3.5 py-2 cursor-pointer hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors whitespace-nowrap shrink-0"
          >
            Load sample dataset
          </button>
        </div>
      </div>

      <ul className="m-0 pl-5 grid gap-1.5 text-[14px] text-[var(--ink)]">
        <li>
          <b>RECHARGE</b>: value and number of recharges (used for the summary strip and frequency)
        </li>
        <li>
          <b>RECHARGE_CHANNEL</b>: Channels tab (`L2Channel`, `L3Channel`, `Sum of AMT`)
        </li>
        <li>
          <b>RECHARGE_BY_CARD_VALUE</b>: Amounts tab (`Card Value`, `RechargeCard`, `Amt`, `Qty`)
        </li>
        <li>
          <b>BUNDLES</b>: Plans tab (`BundleCategory`, `Bundle`, `Amt`, `Qty`)
        </li>
        <li>
          <b>ACTIVE_SUBS_RECHARGING</b>, daily and monthly: subscriber counts for recharge frequency
        </li>
      </ul>

      <p className="text-[12.5px] text-[var(--ink-3)] m-0">
        Files are processed locally in your browser and never uploaded to any server. Your last loaded dataset is remembered in IndexedDB on this device.
      </p>
    </section>
  );
}
