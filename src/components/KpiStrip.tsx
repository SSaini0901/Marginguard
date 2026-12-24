import React from "react";
import { KpiMetrics } from "../types";
import { formatInr } from "../lib/kpis";

interface KpiStripProps {
  metrics: KpiMetrics;
  killSwitchActive: boolean;
}

export const KpiStrip: React.FC<KpiStripProps> = ({ metrics, killSwitchActive }) => {
  const capPctFill =
    metrics.suppressionCapPct > 0
      ? Math.min(100, (metrics.suppressionPct / metrics.suppressionCapPct) * 100)
      : 0;

  const capColorText =
    metrics.capStatus === "Cap Breached"
      ? "text-red-700"
      : metrics.capStatus === "Near Limit"
      ? "text-amber-700"
      : "text-emerald-700";

  const capCardBorder =
    metrics.capStatus === "Cap Breached"
      ? "border-red-300 bg-red-50/40"
      : metrics.capStatus === "Near Limit"
      ? "border-amber-300 bg-amber-50/30"
      : "border-slate-200 bg-white";

  const capBarColor =
    metrics.capStatus === "Cap Breached"
      ? "bg-red-600"
      : metrics.capStatus === "Near Limit"
      ? "bg-amber-500"
      : "bg-[#2B50EC]";

  return (
    <section
      aria-label="Live queue key performance indicators"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {/* Card 1: Net Margin Saved */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col justify-between gap-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-600">Net Margin Saved (₹)</h2>
          <span className="text-[11px] font-medium text-slate-500">
            {killSwitchActive ? "Frozen" : "Live queue"}
          </span>
        </div>
        <div
          className={`text-2xl sm:text-[28px] font-bold font-mono tabular-nums tracking-tight ${
            metrics.netMarginSavedInr < 0 ? "text-red-700" : "text-[#0B1F44]"
          }`}
        >
          {formatInr(metrics.netMarginSavedInr, metrics.netMarginSavedInr > 0)}
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed tabular-nums">
          Freight saved <span className="font-mono text-slate-700">{formatInr(metrics.avoidedRtoFreightInr)}</span>
          <span className="mx-1">−</span>
          Nudge <span className="font-mono text-slate-700">{formatInr(metrics.nudgeIncentivesInr)}</span>
          <span className="mx-1">−</span>
          Suppressed <span className="font-mono text-slate-700">{formatInr(metrics.suppressedMarginLossInr)}</span>
        </p>
      </div>

      {/* Card 2: Projected RTO Avoided */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col justify-between gap-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-600">Projected RTO Avoided (%)</h2>
          <span className="text-[11px] font-medium text-slate-500">vs. baseline</span>
        </div>
        <div className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums tracking-tight text-[#0B1F44]">
          {metrics.projectedRtoAvoidedPct.toFixed(1)}%
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed tabular-nums">
          Avg RTO drops from{" "}
          <span className="font-mono text-slate-700">{metrics.baselineAvgRtoPct.toFixed(1)}%</span>
          {" to "}
          <span className="font-mono font-semibold text-emerald-700">
            {metrics.projectedAvgRtoPct.toFixed(1)}%
          </span>
        </p>
      </div>

      {/* Card 3: False-Decline Saves */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col justify-between gap-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-600">False-Decline Saves</h2>
          <span className="text-[11px] font-medium text-emerald-700">Pincode rescues</span>
        </div>
        <div className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums tracking-tight text-[#0B1F44]">
          {metrics.falseDeclineSavesCount}
          <span className="ml-1.5 text-sm font-sans font-medium text-slate-500">
            {metrics.falseDeclineSavesCount === 1 ? "order" : "orders"}
          </span>
        </div>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Repeat buyers rescued from legacy static pincode blocks
        </p>
      </div>

      {/* Card 4: Suppression Cap Usage */}
      <div className={`border rounded-lg p-4 sm:p-5 flex flex-col justify-between gap-2.5 transition-colors ${capCardBorder}`}>
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-700">Suppression Cap Usage</h2>
          <span className={`text-[11px] font-semibold whitespace-nowrap ${capColorText}`}>
            {metrics.capStatus}
          </span>
        </div>
        <div className="text-2xl sm:text-[28px] font-bold font-mono tabular-nums tracking-tight text-[#0B1F44]">
          {metrics.suppressionPct.toFixed(1)}%
          <span className="ml-1.5 text-sm font-medium text-slate-500">
            / {metrics.suppressionCapPct.toFixed(1)}% cap
          </span>
        </div>
        <div className="space-y-1.5">
          <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-200 ${capBarColor}`}
              style={{ width: `${capPctFill}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-600 tabular-nums">
            <span className="font-mono">{formatInr(metrics.suppressedGmvInr)}</span> suppressed of{" "}
            <span className="font-mono">{formatInr(metrics.totalGmvInr)}</span> queue GMV
          </p>
        </div>
      </div>
    </section>
  );
};
