import React from "react";
import { TelemetryPoint } from "../types";
import { KILL_SWITCH_DROP_THRESHOLD_PCT } from "../lib/telemetry";

interface ConversionSparklineProps {
  history: TelemetryPoint[];
  height?: number;
  width?: number;
  showLabels?: boolean;
}

export const ConversionSparkline: React.FC<ConversionSparklineProps> = ({
  history,
  height = 56,
  width = 280,
  showLabels = true,
}) => {
  if (history.length === 0) return null;

  const baseline = history[history.length - 1].baselineConversionPct;
  const threshold = baseline + KILL_SWITCH_DROP_THRESHOLD_PCT;
  const latest = history[history.length - 1];
  const isTripped = latest.deltaPct <= KILL_SWITCH_DROP_THRESHOLD_PCT;

  const minVal = Math.min(
    threshold - 0.8,
    ...history.map((p) => p.liveConversionPct)
  );
  const maxVal = Math.max(
    baseline + 1.0,
    ...history.map((p) => p.liveConversionPct)
  );
  const range = Math.max(1, maxVal - minVal);

  const padX = 6;
  const padY = 6;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const toX = (idx: number) =>
    history.length <= 1 ? innerW / 2 + padX : padX + (idx / (history.length - 1)) * innerW;
  const toY = (val: number) => padY + (1 - (val - minVal) / range) * innerH;

  const linePoints = history
    .map((p, idx) => `${toX(idx).toFixed(1)},${toY(p.liveConversionPct).toFixed(1)}`)
    .join(" ");

  const areaPoints = [
    `${toX(0).toFixed(1)},${(height - padY).toFixed(1)}`,
    ...history.map((p, idx) => `${toX(idx).toFixed(1)},${toY(p.liveConversionPct).toFixed(1)}`),
    `${toX(history.length - 1).toFixed(1)},${(height - padY).toFixed(1)}`,
  ].join(" ");

  const baselineY = toY(baseline);
  const thresholdY = toY(threshold);
  const lastX = toX(history.length - 1);
  const lastY = toY(latest.liveConversionPct);
  const strokeColor = isTripped ? "#DC2626" : "#2B50EC";
  const fillColor = isTripped ? "rgba(220, 38, 38, 0.10)" : "rgba(43, 80, 236, 0.08)";

  return (
    <div className="space-y-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible rounded bg-slate-50 border border-slate-200"
        style={{ height }}
        role="img"
        aria-label={`Rolling checkout conversion rate sparkline. Latest ${latest.liveConversionPct}% vs baseline ${baseline}%`}
      >
        {/* Trailing baseline line */}
        <line
          x1={padX}
          y1={baselineY}
          x2={width - padX}
          y2={baselineY}
          stroke="#94A3B8"
          strokeWidth={1}
          strokeDasharray="3 3"
        />
        {/* Auto kill-switch threshold line (-2.0pp) */}
        <line
          x1={padX}
          y1={thresholdY}
          x2={width - padX}
          y2={thresholdY}
          stroke="#FCA5A5"
          strokeWidth={1}
          strokeDasharray="2 2"
        />
        {/* Area under live rolling series */}
        <polygon points={areaPoints} fill={fillColor} />
        {/* Live rolling series */}
        <polyline
          fill="none"
          stroke={strokeColor}
          strokeWidth={1.75}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={linePoints}
        />
        {/* Latest point dot */}
        <circle cx={lastX} cy={lastY} r={3} fill={strokeColor} />
      </svg>

      {showLabels && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500 tabular-nums">
          <span>
            Baseline {baseline.toFixed(1)}% · Trigger {threshold.toFixed(1)}% (-2.0pp)
          </span>
          <span className={isTripped ? "font-semibold text-red-700" : "font-semibold text-emerald-700"}>
            Live {latest.liveConversionPct.toFixed(1)}% ({latest.deltaPct >= 0 ? "+" : ""}
            {latest.deltaPct.toFixed(1)}%)
          </span>
        </div>
      )}
    </div>
  );
};
