import React from "react";
import {
  Activity,
  AlertTriangle,
  Cpu,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Square,
} from "lucide-react";
import { BatchRetryState, TelemetrySnapshot } from "../types";

interface TopBarAndControlsProps {
  suppressionCapPct: number;
  onSuppressionCapChange: (val: number) => void;
  telemetrySnapshot: TelemetrySnapshot;
  onOpenTelemetryDrawer: () => void;
  geminiConfigured: boolean;
  evaluatingCount: number;
  aiRetryCount: number;
  batchRetry: BatchRetryState;
  onBatchRetryAll: () => void;
  onCancelBatchRetry: () => void;
  lastAiError?: string;
  onViewAiRetryQueue: () => void;
  onSimulateOrder: () => void;
  simulating: boolean;
  onResetOrders: () => void;
  suppressionPct: number;
  capBreached: boolean;
  activePolicyLabel: string;
  rejectionThreshold: number;
  clarificationRequired: boolean;
  onOpenPolicyDrawer: () => void;
}

export const TopBarAndControls: React.FC<TopBarAndControlsProps> = ({
  suppressionCapPct,
  onSuppressionCapChange,
  telemetrySnapshot,
  onOpenTelemetryDrawer,
  geminiConfigured,
  evaluatingCount,
  aiRetryCount,
  batchRetry,
  onBatchRetryAll,
  onCancelBatchRetry,
  lastAiError,
  onViewAiRetryQueue,
  onSimulateOrder,
  simulating,
  onResetOrders,
  suppressionPct,
  capBreached,
  activePolicyLabel,
  rejectionThreshold,
  clarificationRequired,
  onOpenPolicyDrawer,
}) => {
  const isEvaluating = evaluatingCount > 0;
  const killSwitchTripped = telemetrySnapshot.isTripped;

  let statusLabel = "AI Evaluator · gemini-helium";
  let statusTone = "text-emerald-700 bg-emerald-50 border-emerald-200";
  if (batchRetry.active) {
    statusLabel = `Retrying ${Math.min(batchRetry.completed + 1, batchRetry.total)}/${batchRetry.total}`;
    statusTone = "text-indigo-700 bg-indigo-50 border-indigo-200";
  } else if (isEvaluating) {
    statusLabel = `AI Evaluator · Evaluating (${evaluatingCount})`;
    statusTone = "text-indigo-700 bg-indigo-50 border-indigo-200";
  } else if (aiRetryCount > 0 || !geminiConfigured) {
    statusLabel =
      aiRetryCount > 0
        ? `AI Retry Required (${aiRetryCount})`
        : "AI Retry Required · No Key";
    statusTone = "text-amber-800 bg-amber-50 border-amber-200";
  }

  return (
    <div className="bg-white border-b border-slate-200">
      {/* Main Header Row */}
      <header className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3.5">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2.5 shrink-0">
            <svg
              width="28"
              height="28"
              viewBox="0 0 28 28"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect width="28" height="28" rx="6" fill="#0B1F44" />
              <path d="M14.8 5L7.5 15.6H13.4L12.1 23L20.5 12H14.5L14.8 5Z" fill="#3B82F6" />
              <path d="M14.8 5L13.4 15.6H14.5L14.8 5Z" fill="#93C5FD" />
            </svg>
            <h1 className="text-[17px] sm:text-lg font-bold tracking-tight text-[#0B1F44] whitespace-nowrap">
              MarginGuard AI
              <span className="font-normal text-slate-400 mx-2">—</span>
              <span className="font-semibold text-slate-700">Razorpay Agent Studio Extension</span>
            </h1>
          </div>
          <span
            className="inline-flex items-center px-2.5 py-1 text-[11px] font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded whitespace-nowrap shrink-0"
            title="All order rows use public Indian D2C logistics benchmarks combined with mocked merchant signals."
          >
            Synthetic Demo Data (Public Benchmarks + Mocked Orders)
          </span>
        </div>

        {/* Header Actions including Bulk Retry AI */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {batchRetry.active ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-amber-50 border border-amber-300 rounded-md text-xs font-semibold text-amber-950 whitespace-nowrap">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-700 shrink-0" />
              <span className="font-mono tabular-nums">
                Retrying {Math.min(batchRetry.completed + 1, batchRetry.total)}/{batchRetry.total}
              </span>
              {batchRetry.currentOrderId && (
                <span className="font-mono text-[11px] text-amber-800 hidden sm:inline">
                  ({batchRetry.currentOrderId})
                </span>
              )}
              <button
                type="button"
                onClick={onCancelBatchRetry}
                disabled={batchRetry.cancelling}
                className="inline-flex items-center gap-1 ml-1 px-2 py-0.5 text-[11px] font-semibold text-red-800 bg-white border border-red-300 rounded hover:bg-red-50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                {batchRetry.cancelling ? "Stopping..." : "Stop"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onBatchRetryAll}
              disabled={aiRetryCount === 0 || simulating}
              title={
                aiRetryCount > 0
                  ? `Sequentially retry all ${aiRetryCount} AI Retry order(s) (1 request at a time with RPM backoff)`
                  : "No orders currently waiting in AI Retry"
              }
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                aiRetryCount > 0
                  ? "text-amber-950 bg-amber-50 border-amber-300 hover:bg-amber-100"
                  : "text-slate-600 bg-white border-slate-200 hover:bg-slate-50"
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="tabular-nums">Retry AI ({aiRetryCount})</span>
            </button>
          )}

          <button
            type="button"
            onClick={onResetOrders}
            disabled={batchRetry.active}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2B50EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            Reset Demo Orders
          </button>
          <button
            type="button"
            onClick={onSimulateOrder}
            disabled={simulating || batchRetry.active}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2B50EC] rounded-md hover:bg-[#1E3FD6] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2B50EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {simulating && !batchRetry.active ? "Evaluating via AI..." : "Simulate Incoming COD Order"}
          </button>
        </div>
      </header>

      {/* Operational Controls Strip */}
      <div className="border-t border-slate-100 bg-[#F8FAFC]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-3 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
          {/* Guardrail Slider */}
          <div className="lg:col-span-4 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="suppression-cap-slider"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                Max GMV Suppression Cap (%)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="suppression-cap-number"
                  type="number"
                  min={1}
                  max={15}
                  step={0.5}
                  value={suppressionCapPct}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isNaN(parsed)) {
                      onSuppressionCapChange(Math.min(15, Math.max(1, parsed)));
                    }
                  }}
                  aria-label="Max GMV Suppression Cap percentage value"
                  className="w-16 px-2 py-0.5 text-right text-xs font-mono font-semibold tabular-nums bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#2B50EC] text-[#0B1F44]"
                />
                <span className="text-xs text-slate-500 font-mono">%</span>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <input
                id="suppression-cap-slider"
                type="range"
                min={1}
                max={15}
                step={0.5}
                value={suppressionCapPct}
                onChange={(e) => onSuppressionCapChange(parseFloat(e.target.value))}
                className="mg-slider w-full bg-slate-200 cursor-pointer"
                style={{
                  background: `linear-gradient(to right, ${capBreached ? "#DC2626" : "#2B50EC"} ${((suppressionCapPct - 1) / 14) * 100}%, #CBD5E1 ${((suppressionCapPct - 1) / 14) * 100}%)`,
                }}
              />
              <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                Live: {suppressionPct.toFixed(1)}%
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] text-slate-500 truncate tabular-nums">
                Policy: <strong className="text-slate-700">{activePolicyLabel}</strong> · Threshold {rejectionThreshold}
                {clarificationRequired ? " · Clarify ON" : ""}
              </span>
              <button
                type="button"
                onClick={onOpenPolicyDrawer}
                className="text-[11px] font-semibold text-[#2B50EC] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Edit Policy & Criteria
              </button>
            </div>
          </div>

          {/* Read-Only Automatic Background Kill-Switch Monitor */}
          <div className="lg:col-span-4 lg:border-l lg:border-slate-200 lg:pl-6 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span
                role="status"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold border rounded whitespace-nowrap ${
                  killSwitchTripped
                    ? "text-red-800 bg-red-50 border-red-300"
                    : "text-emerald-800 bg-emerald-50 border-emerald-200"
                }`}
              >
                {killSwitchTripped ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                )}
                {killSwitchTripped
                  ? `Auto Kill-Switch: Tripped (${telemetrySnapshot.deltaPct.toFixed(1)}% vs baseline)`
                  : "Auto Kill-Switch: Armed"}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500 tabular-nums truncate">
                Live {telemetrySnapshot.latestLivePct.toFixed(1)}% vs {telemetrySnapshot.baselinePct.toFixed(1)}% baseline (trips ≤ -2.0%)
              </p>
              <button
                type="button"
                onClick={onOpenTelemetryDrawer}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2B50EC] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Activity className="w-3 h-3" />
                Demo Telemetry
              </button>
            </div>
          </div>

          {/* Strict Gemini AI Evaluator Status */}
          <div className="lg:col-span-4 lg:border-l lg:border-slate-200 lg:pl-6 flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap">
                <Cpu className="w-3.5 h-3.5 text-slate-500" />
                Decision Engine
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded whitespace-nowrap shrink-0 ${statusTone}`}
              >
                {statusLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-500 leading-snug">
                Live AI checks run on demand · Failed checks queue in AI Retry
              </p>
              {aiRetryCount > 0 && !batchRetry.active && (
                <button
                  type="button"
                  onClick={onViewAiRetryQueue}
                  className="inline-flex items-center px-2 py-1 text-[11px] font-semibold text-[#0B1F44] bg-white border border-slate-300 rounded hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
                >
                  View AI Retry
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Automatic Kill-Switch Rollback Banner */}
      {killSwitchTripped && (
        <div role="alert" className="bg-red-50 border-t border-red-200 text-red-900">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong className="font-semibold">Reverted to Standard Magic Checkout</strong>
                <span className="mx-1.5 text-red-300">·</span>
                <span className="text-red-800 tabular-nums">
                  Auto Kill-Switch tripped automatically ({telemetrySnapshot.deltaPct.toFixed(1)}% vs {telemetrySnapshot.baselinePct.toFixed(1)}% rolling baseline, threshold ≤ -2.0%). Automated nudges and COD suppressions are frozen.
                </span>
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenTelemetryDrawer}
              className="self-start sm:self-auto px-3 py-1.5 text-xs font-semibold text-red-800 bg-white border border-red-300 rounded hover:bg-red-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspect Telemetry
            </button>
          </div>
        </div>
      )}

      {/* Explicit AI Transport Error Banner */}
      {!killSwitchTripped && aiRetryCount > 0 && evaluatingCount === 0 && !batchRetry.active && (
        <div role="alert" className="bg-amber-50 border-t border-amber-200 text-amber-950">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-start sm:items-center gap-2 text-xs">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong className="font-semibold">
                  {aiRetryCount} order{aiRetryCount === 1 ? "" : "s"} in AI Retry:
                </strong>{" "}
                {lastAiError || "Gemini AI Evaluator could not complete scoring. Retry sequentially or inspect manually."}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onViewAiRetryQueue}
                className="inline-flex items-center px-3 py-1.5 text-xs font-semibold text-[#0B1F44] bg-white border border-amber-300 rounded hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                View AI Retry
              </button>
              <button
                type="button"
                onClick={onBatchRetryAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-950 bg-white border border-amber-300 rounded hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry AI ({aiRetryCount})
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
