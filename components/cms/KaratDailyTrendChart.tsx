"use client";

import { useMemo, useState } from "react";
import { KaratDailyPoint } from "@/interfaces/karatAdmin";

interface Props {
  data: KaratDailyPoint[];
}

export default function KaratDailyTrendChart({ data }: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 640;
  const height = 220;
  const padLeft = 40;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 34;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;

  const { maxY, yTicks, xTickIndices, points } = useMemo(() => {
    const rawMax = Math.max(
      0,
      ...data.map((d) => Math.max(d.started, d.completed))
    );
    const niceMax =
      rawMax <= 4
        ? 4
        : rawMax <= 10
          ? Math.ceil(rawMax / 2) * 2
          : Math.ceil(rawMax / 5) * 5;

    const ticks = [0, Math.round(niceMax / 2), niceMax];
    const n = data.length;
    const pts = data.map((d, i) => {
      const x =
        n <= 1 ? padLeft + innerW / 2 : padLeft + (i / (n - 1)) * innerW;
      const yStarted = padTop + innerH - (d.started / niceMax) * innerH;
      const yCompleted = padTop + innerH - (d.completed / niceMax) * innerH;
      return { ...d, x, yStarted, yCompleted };
    });

    // Pick at most 6 evenly spaced X-axis labels (always include first & last)
    const maxLabels = 6;
    const indices: number[] = [];
    if (n <= maxLabels) {
      for (let i = 0; i < n; i++) indices.push(i);
    } else {
      const step = (n - 1) / (maxLabels - 1);
      for (let k = 0; k < maxLabels; k++) {
        const idx = Math.round(k * step);
        if (!indices.includes(idx)) indices.push(idx);
      }
    }

    return { maxY: niceMax, yTicks: ticks, xTickIndices: indices, points: pts };
  }, [data, innerH, innerW]);

  if (!data.length) {
    return (
      <div className="flex h-52 items-center justify-center text-sm text-slate-400">
        暂无活跃趋势数据
      </div>
    );
  }

  const startedLine = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.yStarted.toFixed(1)}`)
    .join(" ");
  const completedLine = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.yCompleted.toFixed(1)}`)
    .join(" ");

  const baselineY = padTop + innerH;
  const startedArea = `${startedLine} L${points[points.length - 1].x.toFixed(1)},${baselineY} L${points[0].x.toFixed(1)},${baselineY} Z`;
  const completedArea = `${completedLine} L${points[points.length - 1].x.toFixed(1)},${baselineY} L${points[0].x.toFixed(1)},${baselineY} Z`;

  const activePoint =
    hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
  const bandW =
    points.length > 1 ? innerW / (points.length - 1) : innerW;

  return (
    <div className="w-full space-y-2 overflow-hidden">
      {/* Live Hover Readout Bar (fixed height so layout never shifts) */}
      <div className="flex min-h-[28px] flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1 text-sm dark:bg-slate-950/60">
        {activePoint ? (
          <>
            <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
              {activePoint.date}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-indigo-600 dark:text-indigo-400">
                开考 <strong>{activePoint.started}</strong> 场
              </span>
              <span className="text-teal-600 dark:text-teal-400">
                完考 <strong>{activePoint.completed}</strong> 场
              </span>
              {activePoint.avg_score != null && (
                <span className="text-slate-600 dark:text-slate-300">
                  均分 <strong>{activePoint.avg_score}</strong>
                </span>
              )}
            </div>
          </>
        ) : (
          <span className="text-slate-400">
            轻触或悬停查看当天开考、完考场次与均分
          </span>
        )}
      </div>

      {/* Responsive Bounded SVG Line/Area Chart */}
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto max-h-52 w-full select-none"
        role="img"
        aria-label="每日模考活跃折线趋势图"
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="karatStartedFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#6366f1" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="karatCompletedFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0d9488" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#0d9488" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Horizontal Y Grid Lines & Labels */}
        {yTicks.map((tick) => {
          const y = padTop + innerH - (tick / maxY) * innerH;
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeDasharray={tick === 0 ? undefined : "4 4"}
                className={
                  tick === 0
                    ? "text-slate-200 dark:text-slate-700"
                    : "text-slate-200/70 dark:text-slate-800"
                }
              />
              <text
                x={padLeft - 8}
                y={y + 5}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[14px]"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Area Fills */}
        <path d={startedArea} fill="url(#karatStartedFill)" />
        <path d={completedArea} fill="url(#karatCompletedFill)" />

        {/* Series Lines */}
        <path
          d={startedLine}
          fill="none"
          stroke="#6366f1"
          strokeWidth={2.4}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <path
          d={completedLine}
          fill="none"
          stroke="#0d9488"
          strokeWidth={2.4}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Hover Vertical Crosshair */}
        {activePoint && (
          <line
            x1={activePoint.x}
            x2={activePoint.x}
            y1={padTop}
            y2={baselineY}
            stroke="#94a3b8"
            strokeDasharray="3 3"
            strokeWidth={1.2}
          />
        )}

        {/* Data Point Dots (shown on non-zero days or hovered day) */}
        {points.map((p, idx) => {
          const isHovered = hoverIdx === idx;
          const showDot = isHovered || points.length <= 14 || p.started > 0;
          if (!showDot) return null;
          return (
            <g key={p.date}>
              <circle
                cx={p.x}
                cy={p.yStarted}
                r={isHovered ? 5 : 3}
                fill="#6366f1"
                stroke="#ffffff"
                strokeWidth={1.5}
              />
              <circle
                cx={p.x}
                cy={p.yCompleted}
                r={isHovered ? 5 : 3}
                fill="#0d9488"
                stroke="#ffffff"
                strokeWidth={1.5}
              />
            </g>
          );
        })}

        {/* X-Axis Thinned Date Labels (MM-DD) */}
        {xTickIndices.map((idx) => {
          const p = points[idx];
          if (!p) return null;
          const anchor =
            idx === 0
              ? "start"
              : idx === points.length - 1
                ? "end"
                : "middle";
          return (
            <text
              key={p.date}
              x={p.x}
              y={height - 8}
              textAnchor={anchor}
              className="fill-slate-400 font-mono text-[14px]"
            >
              {p.date.slice(5)}
            </text>
          );
        })}

        {/* Invisible Hover Hit Columns */}
        {points.map((p, idx) => (
          <rect
            key={`hit-${p.date}`}
            x={Math.max(padLeft, p.x - bandW / 2)}
            y={padTop}
            width={bandW}
            height={innerH}
            fill="transparent"
            className="cursor-pointer"
            onMouseEnter={() => setHoverIdx(idx)}
            onClick={() => setHoverIdx(idx)}
          />
        ))}
      </svg>
    </div>
  );
}
