import { useEffect, useRef } from 'react';
import Chart, { type ChartConfiguration } from 'chart.js/auto';

export interface ChartSeriesInput {
  label: string;
  data: (number | null)[];
  colorIndex?: number;
  dash?: number[];
}

interface ChartCanvasProps {
  type: 'line' | 'bar';
  labels: (string | number)[];
  datasets: ChartSeriesInput[];
  yFormat: (v: number) => string;
  beginAtZero?: boolean;
  ariaLabel: string;
  themeKey: string;
  className?: string;
}

const SERIES_VARS = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6'];

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function ChartCanvas({
  type,
  labels,
  datasets,
  yFormat,
  beginAtZero = true,
  ariaLabel,
  themeKey,
  className = 'h-[320px]',
}: ChartCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }

    const palette = SERIES_VARS.map(cssVar);
    const ink = cssVar('--ink');
    const ink2 = cssVar('--ink-2');
    const grid = cssVar('--grid');
    const rule = cssVar('--rule');
    const panel = cssVar('--panel');
    const fMono = cssVar('--f-mono');

    const chartDatasets = datasets.map((s, i) => {
      const color = palette[(s.colorIndex ?? i) % palette.length];
      if (type === 'line') {
        return {
          label: s.label,
          data: s.data,
          borderColor: color,
          backgroundColor: color,
          borderWidth: 2,
          borderDash: s.dash ?? [],
          pointRadius: labels.length < 40 ? 2.5 : 0,
          pointHoverRadius: 5,
          tension: 0.2,
          spanGaps: true,
        };
      }
      return {
        label: s.label,
        data: s.data,
        backgroundColor: color,
        borderRadius: 4,
        borderSkipped: 'start' as const,
      };
    });

    const config: ChartConfiguration = {
      type,
      data: {
        labels,
        datasets: chartDatasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            labels: {
              color: ink2,
              boxWidth: 14,
              boxHeight: 3,
              font: { size: 12 },
            },
          },
          tooltip: {
            backgroundColor: panel,
            titleColor: ink,
            bodyColor: ink,
            borderColor: rule,
            borderWidth: 1,
            padding: 10,
            bodyFont: { family: fMono, size: 12 },
            callbacks: {
              label: (ctx) => {
                const raw = typeof ctx.raw === 'number' ? yFormat(ctx.raw) : '–';
                return ` ${ctx.dataset.label}: ${raw}`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              color: ink2,
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 10,
              font: { size: 11 },
            },
            border: { color: rule },
          },
          y: {
            grid: { color: grid },
            border: { display: false },
            beginAtZero,
            ticks: {
              color: ink2,
              font: { size: 11 },
              callback: (val) => {
                const num = typeof val === 'number' ? val : Number(val);
                return isFinite(num) ? yFormat(num) : String(val);
              },
            },
          },
        },
      },
    };

    chartRef.current = new Chart(canvas, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [type, labels, datasets, yFormat, beginAtZero, themeKey]);

  return (
    <div className={`relative min-w-0 ${className}`}>
      <canvas ref={canvasRef} aria-label={ariaLabel} />
    </div>
  );
}
