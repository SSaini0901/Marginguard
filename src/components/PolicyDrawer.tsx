import React, { useEffect, useMemo, useState } from "react";
import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { PolicyConfig, PolicyWeights } from "../types";
import {
  DEFAULT_POLICY_CONFIG,
  POLICY_PRESETS,
  getPresetLabel,
  normalizeWeights,
} from "../lib/policy";

interface PolicyDrawerProps {
  open: boolean;
  onClose: () => void;
  policy: PolicyConfig;
  onApplyPolicy: (next: PolicyConfig) => void;
  pendingCount: number;
  suppressionCapPct: number;
  currentSuppressionPct: number;
}

const WEIGHT_FIELDS: Array<{
  key: keyof PolicyWeights;
  label: string;
  helper: string;
}> = [
  {
    key: "addressIntegrity",
    label: "Address Integrity",
    helper: "Incomplete landmark, missing flat, and pincode RTO benchmark",
  },
  {
    key: "buyerHistory",
    label: "Buyer History",
    helper: "Repeat delivery track record, past RTOs, and IP/device match",
  },
  {
    key: "skuReturnRisk",
    label: "SKU Return Risk",
    helper: "Category return propensity (electronics/apparel vs essentials)",
  },
  {
    key: "orderValue",
    label: "Order Value",
    helper: "Ticket size exposure and two-way reverse freight cost",
  },
];

export const PolicyDrawer: React.FC<PolicyDrawerProps> = ({
  open,
  onClose,
  policy,
  onApplyPolicy,
  pendingCount,
  suppressionCapPct,
  currentSuppressionPct,
}) => {
  const [draft, setDraft] = useState<PolicyConfig>(policy);

  useEffect(() => {
    if (open) {
      setDraft({
        presetId: policy.presetId,
        weights: { ...policy.weights },
        rejectionThreshold: policy.rejectionThreshold,
        requireClarificationBeforeCancel: policy.requireClarificationBeforeCancel,
      });
    }
  }, [open, policy]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const normalized = useMemo(() => normalizeWeights(draft.weights), [draft.weights]);

  if (!open) return null;

  const handleSelectPreset = (presetId: (typeof POLICY_PRESETS)[number]["id"]) => {
    const found = POLICY_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setDraft({
      presetId: found.id,
      weights: { ...found.weights },
      rejectionThreshold: found.rejectionThreshold,
      requireClarificationBeforeCancel: found.requireClarificationBeforeCancel,
    });
  };

  const handleWeightChange = (key: keyof PolicyWeights, value: number) => {
    setDraft((prev) => ({
      ...prev,
      presetId: "custom",
      weights: {
        ...prev.weights,
        [key]: value,
      },
    }));
  };

  const handleReset = () => {
    setDraft({
      presetId: DEFAULT_POLICY_CONFIG.presetId,
      weights: { ...DEFAULT_POLICY_CONFIG.weights },
      rejectionThreshold: DEFAULT_POLICY_CONFIG.rejectionThreshold,
      requireClarificationBeforeCancel: DEFAULT_POLICY_CONFIG.requireClarificationBeforeCancel,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-drawer-title"
    >
      <div
        className="fixed inset-0 bg-[#0B1F44]/35 backdrop-blur-[1px] transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full max-w-[540px] h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-[#F8FAFC] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="policy-drawer-title"
              className="text-base font-bold text-[#0B1F44] flex items-center gap-2"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#2B50EC] shrink-0" />
              Dynamic Policy & Rejection Criteria
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Active preset: <strong className="text-slate-700">{getPresetLabel(draft.presetId)}</strong> · Passed directly as context to Gemini AI Evaluator
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close policy drawer"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Context Presets */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-700">Context Presets</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {POLICY_PRESETS.map((preset) => {
                const isActive = draft.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`p-3 text-left rounded-md border transition-colors cursor-pointer ${
                      isActive
                        ? "border-[#2B50EC] bg-indigo-50/70"
                        : "border-slate-200 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className={`text-xs font-semibold ${isActive ? "text-[#0B1F44]" : "text-slate-800"}`}>
                        {preset.label}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                        T:{preset.rejectionThreshold}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                      {preset.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Criteria Weights */}
          <div className="space-y-3.5 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-700">Adjustable Criteria Weights</h3>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                Total share: {normalized.addressIntegrity + normalized.buyerHistory + normalized.skuReturnRisk + normalized.orderValue}%
              </span>
            </div>

            <div className="space-y-4">
              {WEIGHT_FIELDS.map(({ key, label, helper }) => {
                const rawVal = draft.weights[key];
                const share = normalized[key];
                return (
                  <div key={key} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <label
                          htmlFor={`weight-${key}`}
                          className="text-xs font-semibold text-slate-800"
                        >
                          {label}
                        </label>
                        <p className="text-[11px] text-slate-500">{helper}</p>
                      </div>
                      <span className="text-xs font-mono font-semibold text-[#0B1F44] tabular-nums shrink-0">
                        {rawVal} <span className="text-slate-400 font-normal">({share}%)</span>
                      </span>
                    </div>
                    <input
                      id={`weight-${key}`}
                      type="range"
                      min={0}
                      max={50}
                      step={5}
                      value={rawVal}
                      onChange={(e) => handleWeightChange(key, parseInt(e.target.value, 10))}
                      className="mg-slider w-full bg-slate-200 cursor-pointer"
                      style={{
                        background: `linear-gradient(to right, #2B50EC ${(rawVal / 50) * 100}%, #CBD5E1 ${(rawVal / 50) * 100}%)`,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rejection Threshold + Clarification Toggle */}
          <div className="space-y-4 pt-2 border-t border-slate-200">
            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="rejection-threshold-slider"
                  className="text-xs font-semibold text-slate-800"
                >
                  AI Rejection Guidance Threshold (0–100)
                </label>
                <span className="text-sm font-mono font-bold text-[#0B1F44] tabular-nums">
                  {draft.rejectionThreshold}
                  <span className="text-xs font-normal text-slate-400"> / 100</span>
                </span>
              </div>
              <input
                id="rejection-threshold-slider"
                type="range"
                min={40}
                max={95}
                step={1}
                value={draft.rejectionThreshold}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    presetId: "custom",
                    rejectionThreshold: parseInt(e.target.value, 10),
                  }))
                }
                className="mg-slider w-full bg-slate-200 cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #DC2626 ${((draft.rejectionThreshold - 40) / 55) * 100}%, #CBD5E1 ${((draft.rejectionThreshold - 40) / 55) * 100}%)`,
                }}
              />
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Stricter (40)</span>
                <span>Balanced (72)</span>
                <span>Lenient (95)</span>
              </div>
            </div>

            <div className="p-3.5 rounded-md border border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  Require Clarification Before Cancel
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                  Instructs the Gemini AI Evaluator to favor holding borderline high-risk orders for address/intent confirmation rather than disabling COD outright.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={draft.requireClarificationBeforeCancel}
                onClick={() =>
                  setDraft((prev) => ({
                    ...prev,
                    presetId: "custom",
                    requireClarificationBeforeCancel: !prev.requireClarificationBeforeCancel,
                  }))
                }
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2B50EC] ${
                  draft.requireClarificationBeforeCancel ? "bg-[#2B50EC]" : "bg-slate-300"
                }`}
                aria-label="Toggle Require Clarification Before Cancel"
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                    draft.requireClarificationBeforeCancel ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Context Handoff Summary */}
          <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50 space-y-1.5">
            <h3 className="text-xs font-semibold text-[#0B1F44]">On-Demand AI Evaluator Context</h3>
            <p className="text-[11px] text-slate-600 leading-relaxed tabular-nums">
              Saving stores these updated weights, threshold ({draft.rejectionThreshold}), clarification preference ({draft.requireClarificationBeforeCancel ? "ON" : "OFF"}), and your live GMV suppression cap ({currentSuppressionPct.toFixed(1)}% / {suppressionCapPct.toFixed(1)}%) for the next on-demand Gemini AI check (Simulate Order or Retry AI Check on any of the {pendingCount} pending order{pendingCount === 1 ? "" : "s"}). No batch API calls fire automatically.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-[#F8FAFC] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            Reset to Normal Week
          </button>

          <button
            type="button"
            onClick={() => onApplyPolicy(draft)}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#2B50EC] rounded-md hover:bg-[#1E3FD6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2B50EC] transition-colors cursor-pointer"
          >
            Save Policy
          </button>
        </div>
      </aside>
    </div>
  );
};
