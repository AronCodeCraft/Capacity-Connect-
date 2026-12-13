import { type ReactNode } from 'react';

export type TrendDataPoint = {
  date: string; // ISO date (YYYY-MM-DD)
  value: number;
  label?: string;
};

export type TrendChartProps = {
  data: TrendDataPoint[];
  title?: string;
  yLabel?: string;
  height?: number;
  color?: string;
  showArea?: boolean;
  children?: ReactNode;
};

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

function getMinMax(data: TrendDataPoint[]) {
  if (data.length === 0) return { min: 0, max: 100 };
  const values = data.map((d) => d.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  return { min: min - range * 0.1, max: max + range * 0.1 };
}

function getX(index: number, total: number, width: number, padding: number) {
  if (total === 1) return padding + width / 2;
  return padding + (index / (total - 1)) * width;
}

export function TrendChart({
  data,
  title,
  yLabel,
  height = 200,
  color = '#8f1623',
  showArea = true,
}: TrendChartProps) {
  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-[200px] bg-subtle/50 rounded-lg">
        <p className="text-body-s text-muted">No data for selected period</p>
      </div>
    );
  }

  const { min, max } = getMinMax(data);
  const width = 100; // percentage
  const padding = 8; // percentage

  const points = data.map((d, i) => {
    const x = getX(i, data.length, width - padding * 2, padding);
    const y = padding + ((max - d.value) / (max - min)) * (100 - padding * 2);
    return { x, y, value: d.value, date: d.date, label: d.label };
  });

  const pathData = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
    .join(' ');

  const areaPath = [
    `M ${points[0].x} ${100 - padding}`,
    ...points.map((p) => `L ${p.x} ${p.y}`),
    `L ${points[points.length - 1].x} ${100 - padding}`,
    'Z',
  ].join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => {
    const val = Math.round(min + (max - min) * (1 - t));
    const y = padding + t * (100 - padding * 2);
    return { val, y };
  });

  return (
    <div className="w-full">
      {title && <h4 className="text-label-m text-ink mb-3">{title}</h4>}
      <div className="relative h-[200px]" style={{ height }}>
        <svg viewBox="0 0 100 100" className="w-full h-full" preserveAspectRatio="none">
          <defs>
            <linearGradient id="trend-gradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.3" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* Grid lines */}
          <g stroke="#e5e7eb" strokeWidth="0.5">
            {yTicks.map((tick) => (
              <line key={tick.y} x1={padding} y1={tick.y} x2={100 - padding} y2={tick.y} />
            ))}
          </g>
          {/* Y-axis labels */}
          <g fontSize="8" fill="#9ca3af">
            {yTicks.map((tick) => (
              <text key={tick.y} x={2} y={tick.y + 2} textAnchor="start">{tick.val}</text>
            ))}
          </g>
          {/* Area */}
          {showArea && (
            <path d={areaPath} fill="url(#trend-gradient)" />
          )}
          {/* Line */}
          <path d={pathData} stroke={color} strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          {/* Dots */}
          <g>
            {points.map((p, i) => (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r="3"
                fill={color}
                stroke="#fff"
                strokeWidth="1.5"
              />
            ))}
          </g>
        </svg>
        {/* X-axis labels */}
        <div className="flex justify-between px-[8%] -mt-2 text-[10px] text-muted">
          {data.map((d, i) => (
            <span key={i} style={{ left: `${getX(i, data.length, 84, 8)}%` }} className="absolute -translate-x-1/2">
              {formatDate(d.date)}
            </span>
          ))}
        </div>
      </div>
      {yLabel && (
        <p className="text-caption text-muted mt-2 text-right">{yLabel}</p>
      )}
    </div>
  );
}