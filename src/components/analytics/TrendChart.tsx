import { useEffect, useId, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';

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
  variant?: 'line' | 'bar';
  valueFormat?: 'count' | 'percent';
  children?: ReactNode;
};

function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

function formatDateLong(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function niceCountMax(max: number) {
  if (max <= 4) return 4;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const n = max / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return Math.ceil(max / (step * pow)) * (step * pow);
}

function buildTicks(format: 'count' | 'percent', values: number[]) {
  if (format === 'percent') {
    return [0, 25, 50, 75, 100];
  }
  const rawMax = Math.max(0, ...values);
  const max = niceCountMax(rawMax);
  const roughStep = max / 4;
  const step = Math.max(1, Math.ceil(roughStep));
  const top = Math.max(step * 4, Math.ceil(max / step) * step);
  const actualStep = Math.max(1, Math.ceil(top / 4));
  const ticks: number[] = [];
  for (let v = 0; v <= top; v += actualStep) ticks.push(v);
  if (ticks[ticks.length - 1] !== top) ticks.push(top);
  // dedupe/limit to 5
  const uniq = Array.from(new Set(ticks)).sort((a, b) => a - b);
  if (uniq.length > 5) {
    const s = Math.ceil(top / 4);
    return [0, s, s * 2, s * 3, s * 4];
  }
  return uniq;
}

export function TrendChart({
  data,
  title,
  yLabel,
  height = 240,
  color = '#8f1623',
  showArea = true,
  variant = 'line',
  valueFormat = 'count',
}: TrendChartProps) {
  const gradientId = useId().replace(/:/g, '');
  const [hovered, setHovered] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [chartWidth, setChartWidth] = useState(720);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const update = () => setChartWidth(Math.max(240, Math.round(element.clientWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const values = useMemo(() => data.map((d) => d.value), [data]);
  const ticks = useMemo(() => buildTicks(valueFormat, values), [valueFormat, values]);
  const min = 0;
  const max = ticks[ticks.length - 1] || (valueFormat === 'percent' ? 100 : 1);

  const plot = {
    left: 44,
    right: 16,
    top: 14,
    bottom: 34,
  };
  const width = chartWidth;
  const innerW = width - plot.left - plot.right;
  const innerH = height - plot.top - plot.bottom;

  const points = useMemo(() => {
    return data.map((d, i) => {
      const ratio = data.length === 1 ? 0.5 : i / (data.length - 1);
      const x = plot.left + ratio * innerW;
      const clamped = Math.max(min, Math.min(max, d.value));
      const y = plot.top + (1 - (clamped - min) / (max - min || 1)) * innerH;
      return { x, y, ...d, index: i };
    });
  }, [data, innerW, innerH, max, min, plot.left, plot.top]);

  const linePath = useMemo(() => {
    if (points.length === 0) return '';
    if (points.length === 1) {
      return `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
    }
    const segments = points.slice(1).map((point, index) => {
      const previous = points[index];
      const handle = (point.x - previous.x) * 0.45;
      return `C ${(previous.x + handle).toFixed(2)} ${previous.y.toFixed(2)}, ${(point.x - handle).toFixed(2)} ${point.y.toFixed(2)}, ${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
    });
    return [`M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`, ...segments].join(' ');
  }, [points]);

  const areaPath = useMemo(() => {
    if (points.length === 0 || !linePath) return '';
    const baseY = plot.top + innerH;
    const last = points[points.length - 1];
    return `${linePath} L ${last.x.toFixed(2)} ${baseY.toFixed(2)} L ${points[0].x.toFixed(2)} ${baseY.toFixed(2)} Z`;
  }, [linePath, points, innerH, plot.top]);

  const labelIndexes = useMemo(() => {
    if (data.length === 0) return [] as number[];
    const target = data.length <= 6 ? data.length : 6;
    const indexes = new Set<number>();
    for (let i = 0; i < target; i++) {
      indexes.add(Math.round((i * (data.length - 1)) / (target - 1)));
    }
    indexes.add(0);
    indexes.add(data.length - 1);
    return Array.from(indexes).sort((a, b) => a - b);
  }, [data.length]);

  const barWidth = useMemo(() => {
    if (data.length === 0) return 12;
    const slot = innerW / Math.max(data.length, 1);
    return Math.max(4, Math.min(28, slot * 0.58));
  }, [data.length, innerW]);

  const active = hovered !== null ? points[hovered] : null;

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-[220px] bg-subtle/50 rounded-lg">
        <p className="text-body-s text-muted">No data for selected period</p>
      </div>
    );
  }

  function formatValue(value: number) {
    const display = valueFormat === 'percent'
      ? Math.min(100, Math.max(0, value))
      : value;
    return valueFormat === 'percent' ? `${display}%` : `${display}`;
  }

  function handleMouseMove(event: ReactMouseEvent<SVGSVGElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width) return;
    const localX = ((event.clientX - bounds.left) / bounds.width) * width;
    if (localX < plot.left - 12 || localX > width - plot.right + 12) {
      setHovered(null);
      return;
    }
    let closest = 0;
    let closestDistance = Number.POSITIVE_INFINITY;
    points.forEach((pointData, index) => {
      const distance = Math.abs(pointData.x - localX);
      if (distance < closestDistance) {
        closestDistance = distance;
        closest = index;
      }
    });
    setHovered(closest);
  }

  return (
    <div className="w-full">
      {title && <h4 className="text-label-m text-ink mb-3">{title}</h4>}
      <div ref={containerRef} className="relative w-full" style={{ height }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-full w-full overflow-visible"
          role="img"
          aria-label={title ?? 'Trend chart'}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHovered(null)}
        >
          <defs>
            <linearGradient id={`trend-fill-${gradientId}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.22" />
              <stop offset="100%" stopColor={color} stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {ticks.map((tick) => {
            const y = plot.top + (1 - (tick - min) / (max - min || 1)) * innerH;
            return (
              <g key={tick}>
                <line
                  x1={plot.left}
                  y1={y}
                  x2={width - plot.right}
                  y2={y}
                  stroke="#e7e2df"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                <text
                  x={plot.left - 10}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#7d7370"
                >
                  {formatValue(tick)}
                </text>
              </g>
            );
          })}

          <line
            x1={plot.left}
            y1={plot.top}
            x2={plot.left}
            y2={plot.top + innerH}
            stroke="#d8d1cd"
            strokeWidth="1"
          />
          <line
            x1={plot.left}
            y1={plot.top + innerH}
            x2={width - plot.right}
            y2={plot.top + innerH}
            stroke="#d8d1cd"
            strokeWidth="1"
          />

          {variant === 'bar' ? (
            <g>
              {points.map((p) => {
                const baseY = plot.top + innerH;
                const barH = Math.max(0, baseY - p.y);
                const isActive = hovered === p.index;
                return (
                  <g key={p.date + p.index}>
                    <rect
                      x={p.x - barWidth / 2}
                      y={p.y}
                      width={barWidth}
                      height={barH}
                      rx={Math.min(6, barWidth / 2)}
                      fill={color}
                      opacity={isActive ? 1 : 0.82}
                    />
                    <rect
                      x={p.x - Math.max(barWidth, 14) / 2}
                      y={plot.top}
                      width={Math.max(barWidth, 14)}
                      height={innerH}
                      fill="transparent"
                      onMouseEnter={() => setHovered(p.index)}
                    />
                  </g>
                );
              })}
            </g>
          ) : (
            <g>
              {showArea && <path d={areaPath} fill={`url(#trend-fill-${gradientId})`} />}
              <path
                d={linePath}
                fill="none"
                stroke={color}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {points.map((p) => {
                const isActive = hovered === p.index;
                return (
                  <g key={p.date + p.index}>
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isActive ? 4.5 : 3}
                      fill={color}
                      stroke="#fff"
                      strokeWidth="2"
                    />
                    <rect
                      x={p.x - 10}
                      y={plot.top}
                      width={20}
                      height={innerH}
                      fill="transparent"
                      onMouseEnter={() => setHovered(p.index)}
                    />
                  </g>
                );
              })}
            </g>
          )}

          {labelIndexes.map((index) => {
            const p = points[index];
            if (!p) return null;
            return (
              <text
                key={`label-${index}`}
                x={p.x}
                y={height - 8}
                textAnchor="middle"
                fontSize="11"
                fill="#7d7370"
              >
                {formatDate(p.date)}
              </text>
            );
          })}

          {active && (
            <g pointerEvents="none">
              <line
                x1={active.x}
                y1={plot.top}
                x2={active.x}
                y2={plot.top + innerH}
                stroke={color}
                strokeOpacity="0.25"
                strokeWidth="1"
                strokeDasharray="4 4"
              />
              <circle cx={active.x} cy={active.y} r="5.5" fill="#fff" stroke={color} strokeWidth="2" />
            </g>
          )}
        </svg>

        {active && (
          <div
            className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md border border-line bg-surface px-2.5 py-1.5 shadow-sm"
            style={{
              left: `${(active.x / width) * 100}%`,
              top: Math.max(4, (active.y / height) * 100 - 18),
            }}
          >
            <p className="text-[11px] text-muted whitespace-nowrap">{formatDateLong(active.date)}</p>
            <p className="text-label-s text-ink whitespace-nowrap">{formatValue(active.value)}</p>
          </div>
        )}
      </div>
      {yLabel && <p className="mt-2 text-right text-caption text-muted">{yLabel}</p>}
    </div>
  );
}
