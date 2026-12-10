import { useState } from 'react';
import type { DayStat } from '../../types';
import { formatMoney, formatMoneyCompact, formatNumber } from '../../utils/format';

const W = 640;
const H = 260;
const PAD = { top: 20, right: 56, bottom: 34, left: 40 };

function niceMax(value: number, minimum: number): number {
  const v = Math.max(value, minimum);
  const exp = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

/** Orders (bars) + revenue (line) for the last 7 days, pure SVG. */
export function OrdersRevenueChart({ data }: { data: DayStat[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;
  const maxOrders = niceMax(Math.max(0, ...data.map((d) => d.orders)), 4);
  const maxRevenue = niceMax(Math.max(0, ...data.map((d) => d.revenue)), 1000);
  const slot = innerW / Math.max(1, data.length);
  const barW = Math.min(34, slot * 0.46);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const x = (i: number) => PAD.left + slot * i + slot / 2;
  const yOrders = (v: number) => PAD.top + innerH - (v / maxOrders) * innerH;
  const yRevenue = (v: number) => PAD.top + innerH - (v / maxRevenue) * innerH;

  const linePoints = data.map((d, i) => `${x(i)},${yRevenue(d.revenue)}`);
  const linePath = linePoints.length ? `M${linePoints.join(' L')}` : '';
  const areaPath = linePoints.length
    ? `${linePath} L${x(data.length - 1)},${PAD.top + innerH} L${x(0)},${PAD.top + innerH} Z`
    : '';
  const hovered = hover !== null ? data[hover] : null;

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} className="chart__svg" role="img" aria-label="Orders and revenue for the last 7 days">
        <defs>
          <linearGradient id="revenueArea" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#F97316" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#F97316" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="orderBar" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#3a3d74" />
            <stop offset="100%" stopColor="#22244A" />
          </linearGradient>
        </defs>

        {ticks.map((t) => {
          const y = PAD.top + innerH - t * innerH;
          return (
            <g key={t}>
              <line x1={PAD.left} x2={W - PAD.right} y1={y} y2={y} className="chart__grid" />
              <text x={PAD.left - 10} y={y + 4} textAnchor="end" className="chart__axis">
                {formatNumber(Math.round(maxOrders * t))}
              </text>
              <text x={W - PAD.right + 10} y={y + 4} textAnchor="start" className="chart__axis">
                {formatMoneyCompact(maxRevenue * t)}
              </text>
            </g>
          );
        })}

        {data.map((d, i) => {
          const top = yOrders(d.orders);
          const height = PAD.top + innerH - top;
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={PAD.left + slot * i} y={PAD.top} width={slot} height={innerH} className={`chart__hit${hover === i ? ' is-hover' : ''}`} />
              <rect
                x={x(i) - barW / 2}
                y={height > 0 ? top : PAD.top + innerH - 2}
                width={barW}
                height={height > 0 ? height : 2}
                rx={6}
                fill={height > 0 ? 'url(#orderBar)' : '#e3e5ef'}
                className="chart__bar"
                style={{ animationDelay: `${i * 60}ms` }}
              />
              <text x={x(i)} y={H - 10} textAnchor="middle" className={`chart__label${i === data.length - 1 ? ' is-today' : ''}`}>
                {i === data.length - 1 ? 'Today' : d.day}
              </text>
            </g>
          );
        })}

        {areaPath && <path d={areaPath} fill="url(#revenueArea)" className="chart__area" />}
        {linePath && <path d={linePath} className="chart__line" />}
        {data.map((d, i) => (
          <circle key={d.date} cx={x(i)} cy={yRevenue(d.revenue)} r={hover === i ? 6 : 4} className="chart__dot" />
        ))}
      </svg>

      {hovered && hover !== null && (
        <div className="chart__tooltip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <div className="chart__tooltip-date">
            {hovered.day} · {hovered.date}
          </div>
          <div>
            <span className="legend-dot legend-dot--navy" /> {formatNumber(hovered.orders)} orders
          </div>
          <div>
            <span className="legend-dot legend-dot--green" /> {formatNumber(hovered.delivered)} delivered
          </div>
          <div>
            <span className="legend-dot legend-dot--orange" /> {formatMoney(hovered.revenue)}
          </div>
        </div>
      )}
    </div>
  );
}
