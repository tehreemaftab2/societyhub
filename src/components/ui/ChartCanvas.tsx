import { useEffect, useRef } from 'react';
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import type { ChartConfiguration } from 'chart.js';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler
);

export function ChartCanvas({
  type,
  labels,
  datasets,
  theme,
  height = 240,
}: {
  type: 'line' | 'bar' | 'doughnut';
  labels: string[];
  datasets: Array<{
    label: string;
    data: number[];
    backgroundColor?: string | string[];
    borderColor?: string | string[];
    tension?: number;
    fill?: boolean;
  }>;
  theme: 'dark' | 'light';
  height?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const isDark = theme === 'dark';
    const tickColor = isDark ? '#A3A3A3' : '#525252';
    const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';

    const config: ChartConfiguration = {
      type,
      data: {
        labels,
        datasets: datasets.map((ds) => ({
          ...ds,
          borderWidth: type === 'doughnut' ? 0 : 2,
          borderRadius: type === 'bar' ? 6 : undefined,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 450 },
        plugins: {
          legend: {
            labels: {
              color: tickColor,
              font: { family: 'DM Sans', size: 12 },
              boxWidth: 12,
            },
          },
          tooltip: {
            backgroundColor: isDark ? '#1F1F1F' : '#111111',
            titleColor: '#FFFFFF',
            bodyColor: '#E5E5E5',
            borderColor: '#E8490F',
            borderWidth: 1,
          },
        },
        scales:
          type === 'doughnut'
            ? undefined
            : {
                x: {
                  ticks: { color: tickColor, font: { family: 'DM Sans', size: 11 } },
                  grid: { display: false },
                },
                y: {
                  beginAtZero: true,
                  ticks: { color: tickColor, font: { family: 'JetBrains Mono', size: 11 } },
                  grid: { color: gridColor },
                },
              },
      },
    };

    chartRef.current = new Chart(canvas, config);
    return () => {
      chartRef.current?.destroy();
    };
  }, [type, JSON.stringify(labels), JSON.stringify(datasets), theme]);

  return (
    <div style={{ height }} className="w-full relative">
      <canvas ref={canvasRef} />
    </div>
  );
}
