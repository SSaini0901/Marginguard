import React, { useState } from "react";
import { Activity, ChevronDown, ChevronRight, Download } from "lucide-react";
import { AuditLogEntry, KpiMetrics, TelemetryPoint, TelemetrySnapshot } from "../types";
import { ConversionSparkline } from "./ConversionSparkline";

interface BottomPanelsProps {
  auditLog: AuditLogEntry[];
  metrics: KpiMetrics;
  killSwitchActive: boolean;
  telemetryHistory: TelemetryPoint[];
  telemetrySnapshot: TelemetrySnapshot;
  onOpenTelemetryDrawer: () => void;
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function csvEscape(val: string): string {
  const safe = val.replace(/"/g, '""');
  return `"${safe}"`;
}

export const BottomPanels: React.FC<BottomPanelsProps> = ({
  auditLog,
  metrics,
  killSwitchActive,
  telemetryHistory,
  telemetrySnapshot,
  onOpenTelemetryDrawer,
}) => {
  const [auditOpen, setAuditOpen] = useState(true);
  const [evalOpen, setEvalOpen] = useState(false);

  const exportAuditCsv = () => {
    const header = ["ID", "Timestamp", "Order/Cohort", "Actor", "Previous State", "New State", "Reason"];
    const rows = auditLog.map((e) => [
      csvEscape(e.id),
      csvEscape(e.timestamp),
      csvEscape(e.target),
      csvEscape(e.actor),
      csvEscape(e.previousState),
      csvEscape(e.newState),
      csvEscape(e.reason),
    ]);
    const csv = [header.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `marginguard-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Collapsible Panel 1: Immutable Audit Log */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 bg-[#F8FAFC] border-b border-slate-200/80">
          <button
            type="button"
            onClick={() => setAuditOpen((prev) => !prev)}
            aria-expanded={auditOpen}
            className="flex items-center gap-2 text-left text-sm font-semibold text-[#0B1F44] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B50EC] rounded"
          >
            {auditOpen ? (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500" />
            )}
            <span>Immutable Audit Log</span>
            <span className="text-xs font-mono font-normal text-slate-500 tabular-nums">
              {auditLog.length} events · Append-only
            </span>
          </button>

          {auditOpen && (
            <button
              type="button"
              onClick={exportAuditCsv}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" />
              Export CSV
            </button>
          )}
        </div>

        {auditOpen && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 bg-white">
                  <th scope="col" className="px-4 py-2 whitespace-nowrap">Timestamp</th>
                  <th scope="col" className="px-4 py-2 whitespace-nowrap">Order / Cohort</th>
                  <th scope="col" className="px-4 py-2 whitespace-nowrap">Actor</th>
                  <th scope="col" className="px-4 py-2 whitespace-nowrap">Previous → New State</th>
                  <th scope="col" className="px-4 py-2 whitespace-nowrap">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {auditLog.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                      {formatTimestamp(entry.timestamp)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-[#0B1F44] whitespace-nowrap">
                      {entry.target}
                      <span className="ml-1.5 font-sans font-normal text-[11px] text-slate-400">
                        {entry.targetType}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap font-medium">
                      {entry.actor}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="text-slate-500">{entry.previousState}</span>
                      <span className="mx-1.5 text-slate-400">→</span>
                      <span className="font-semibold text-slate-900">{entry.newState}</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{entry.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Collapsible Panel 2: Safety Guardrails & Learning Loop */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <button
          type="button"
          onClick={() => setEvalOpen((prev) => !prev)}
          aria-expanded={evalOpen}
          className="w-full flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3.5 bg-[#F8FAFC] hover:bg-slate-100/70 transition-colors text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B50EC]"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1F44]">
            {evalOpen ? (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronRight className="w-4 h-4 text-slate-500" />
            )}
            <span>Safety Guardrails & Learning Loop</span>
            <span className="text-xs font-normal text-slate-500">
              21-day outcome maturity · Automated rollback triggers
            </span>
          </div>
          <span className="text-[11px] font-medium text-indigo-700">
            {evalOpen ? "Hide details" : "View details"}
          </span>
        </button>

        {evalOpen && (
          <div className="p-4 sm:p-5 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Column 1: 21-Day Outcome Maturity */}
            <div className="lg:col-span-6 space-y-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <h3 className="text-xs font-semibold text-[#0B1F44]">
                  21-Day Outcome Maturity
                </h3>
                <span className="text-[11px] font-medium text-slate-500">
                  How the system improves in production
                </span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Indian D2C COD outcomes require ~21 days to mature (forward transit, 3 delivery re-attempts, NDR resolution, and reverse RTO scan settlement). Decisions under 21 days are scored on proxy intent signals (prepaid conversion and address confirmation) before entering ground-truth retraining batches.
              </p>
            </div>

            {/* Column 2: Automated Rollback Triggers + Live Rolling Sparkline */}
            <div className="lg:col-span-6 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#0B1F44]">Automated Rollback Triggers</h3>
                <button
                  type="button"
                  onClick={onOpenTelemetryDrawer}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2B50EC] hover:underline cursor-pointer"
                >
                  <Activity className="w-3 h-3" />
                  Demo Telemetry
                </button>
              </div>

              <div className="border border-slate-200 rounded-md divide-y divide-slate-100 text-xs">
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-700">Checkout Conversion Drop &gt; 2.0% vs baseline</span>
                  <span className={`font-semibold tabular-nums ${killSwitchActive ? "text-red-700" : "text-emerald-700"}`}>
                    {killSwitchActive
                      ? `Tripped (${telemetrySnapshot.deltaPct.toFixed(1)}%)`
                      : `Armed (${telemetrySnapshot.deltaPct >= 0 ? "+" : ""}${telemetrySnapshot.deltaPct.toFixed(1)}%)`}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-700">
                    Suppression Cap Breach (&gt; {metrics.suppressionCapPct.toFixed(1)}%)
                  </span>
                  <span
                    className={`font-semibold tabular-nums ${
                      metrics.capStatus === "Cap Breached"
                        ? "text-red-700"
                        : metrics.capStatus === "Near Limit"
                        ? "text-amber-700"
                        : "text-emerald-700"
                    }`}
                  >
                    {metrics.capStatus === "Cap Breached"
                      ? `Breached (${metrics.suppressionPct.toFixed(1)}%)`
                      : `${metrics.suppressionPct.toFixed(1)}% / ${metrics.suppressionCapPct.toFixed(1)}%`}
                  </span>
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-slate-700">AI API Latency / HTTP 429 Retry Gate</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      metrics.aiRetryCount > 0 ? "text-amber-700" : "text-emerald-700"
                    }`}
                  >
                    {metrics.aiRetryCount > 0
                      ? `${metrics.aiRetryCount} in AI Retry`
                      : "Healthy · AI Evaluator"}
                  </span>
                </div>
              </div>

              <div className="pt-1 space-y-1">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>Rolling Conversion vs Trailing 7-Day Baseline</span>
                  <span className="font-mono text-[10px] text-slate-400">Synthetic stream</span>
                </div>
                <ConversionSparkline history={telemetryHistory} height={60} width={440} />
              </div>

              <p className="text-[11px] text-slate-500">
                Live A/B holdout validation runs post-launch during shadow mode (out of scope for single-merchant demo).
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
