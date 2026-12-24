import React, { useEffect } from "react";
import {
  Activity,
  AlertTriangle,
  FastForward,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { TelemetryPoint, TelemetrySnapshot } from "../types";
import { ConversionSparkline } from "./ConversionSparkline";

interface TelemetryDrawerProps {
  open: boolean;
  onClose: () => void;
  history: TelemetryPoint[];
  snapshot: TelemetrySnapshot;
  onAdvanceWindow: () => void;
  onInjectDrop: () => void;
  onResetTelemetry: () => void;
}

export const TelemetryDrawer: React.FC<TelemetryDrawerProps> = ({
  open,
  onClose,
  history,
  snapshot,
  onAdvanceWindow,
  onInjectDrop,
  onResetTelemetry,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const recentRows = [...history].reverse().slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="telemetry-drawer-title"
    >
      <div
        className="fixed inset-0 bg-[#0B1F44]/35 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full max-w-[500px] h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-[#F8FAFC] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="telemetry-drawer-title"
              className="text-base font-bold text-[#0B1F44] flex items-center gap-2"
            >
              <Activity className="w-4 h-4 text-[#2B50EC] shrink-0" />
              Developer / Demo Telemetry
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Synthetic checkout conversion stream · Auto Kill-Switch triggers at ≤ -2.0pp vs baseline
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close demo telemetry drawer"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {/* Synthetic Notice */}
          <div className="p-3 rounded-md bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-950 leading-relaxed">
            <strong>Synthetic Demo Stream:</strong> Evaluators can advance rolling 15-minute checkout windows or inject a synthetic drop here to verify the automatic background kill switch. Merchant controls never expose a manual kill-switch toggle.
          </div>

          {/* Read-Only Kill-Switch State */}
          <div
            className={`p-3.5 rounded-md border flex items-start justify-between gap-3 ${
              snapshot.isTripped
                ? "bg-red-50 border-red-200 text-red-950"
                : "bg-emerald-50 border-emerald-200 text-emerald-950"
            }`}
          >
            <div className="flex items-start gap-2 text-xs">
              {snapshot.isTripped ? (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-semibold">
                  {snapshot.isTripped
                    ? `Auto Kill-Switch: Tripped (${snapshot.deltaPct.toFixed(1)}% vs baseline)`
                    : "Auto Kill-Switch: Armed"}
                </p>
                <p className="mt-0.5 opacity-90 tabular-nums">
                  Live {snapshot.latestLivePct.toFixed(1)}% vs 7-day baseline {snapshot.baselinePct.toFixed(1)}%
                  {" "}({snapshot.deltaPct >= 0 ? "+" : ""}
                  {snapshot.deltaPct.toFixed(1)}pp · threshold {snapshot.thresholdPct.toFixed(1)}pp)
                </p>
              </div>
            </div>
          </div>

          {/* Sparkline */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-[#0B1F44]">
              Rolling Checkout Conversion (Synthetic 15-min Windows)
            </h3>
            <ConversionSparkline history={history} height={110} width={440} />
          </div>

          {/* Evaluator Actions */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-[#0B1F44]">
              Demo Telemetry Controls (Synthetic Only)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onAdvanceWindow}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5 text-[#2B50EC]" />
                Advance Telemetry Window
              </button>
              <button
                type="button"
                onClick={onInjectDrop}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-800 bg-red-50 border border-red-300 rounded-md hover:bg-red-100 transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                Inject Synthetic Drop (-2.4%)
              </button>
            </div>
            <button
              type="button"
              onClick={onResetTelemetry}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-slate-50 border border-slate-200 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Telemetry Baseline (Re-arm)
            </button>
          </div>

          {/* Recent Windows Table */}
          <div className="space-y-2 pt-2 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-[#0B1F44]">
              Recent Synthetic Windows
            </h3>
            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="px-3 py-2">Window</th>
                    <th className="px-3 py-2 text-right">Live</th>
                    <th className="px-3 py-2 text-right">Baseline</th>
                    <th className="px-3 py-2 text-right">Delta</th>
                    <th className="px-3 py-2 text-right">State</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {recentRows.map((row) => {
                    const dropped = row.deltaPct <= snapshot.thresholdPct;
                    return (
                      <tr key={row.id} className={dropped ? "bg-red-50/60" : ""}>
                        <td className="px-3 py-2 text-slate-700">{row.label}</td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">
                          {row.liveConversionPct.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2 text-right text-slate-500">
                          {row.baselineConversionPct.toFixed(1)}%
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-semibold ${
                            dropped ? "text-red-700" : row.deltaPct < 0 ? "text-amber-700" : "text-emerald-700"
                          }`}
                        >
                          {row.deltaPct >= 0 ? "+" : ""}
                          {row.deltaPct.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2 text-right font-sans text-[11px]">
                          {dropped ? (
                            <span className="font-semibold text-red-700">Tripped</span>
                          ) : row.syntheticAnomaly ? (
                            <span className="text-amber-700">Anomaly</span>
                          ) : (
                            <span className="text-slate-500">Normal</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
