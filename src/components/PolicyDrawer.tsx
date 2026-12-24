import React, { useEffect, useMemo, useState } from "react";
import { Plus, RotateCcw, SlidersHorizontal, Trash2, X } from "lucide-react";
import { CustomParameter, PolicyConfig } from "../types";
import {
  DEFAULT_POLICY_CONFIG,
  POLICY_PRESETS,
  WEIGHTAGE_LOGIC_SUMMARY,
  getPresetLabel,
  hydratePolicyConfig,
  normalizeParameterMap,
  syncWeightsFromParameters,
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

export const PolicyDrawer: React.FC<PolicyDrawerProps> = ({
  open,
  onClose,
  policy,
  onApplyPolicy,
  pendingCount,
  suppressionCapPct,
  currentSuppressionPct,
}) => {
  const [draft, setDraft] = useState<PolicyConfig>(() => hydratePolicyConfig(policy));
  const [showAddParam, setShowAddParam] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newWeight, setNewWeight] = useState("10");
  const [addError, setAddError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(hydratePolicyConfig(policy));
      setShowAddParam(false);
      setNewLabel("");
      setNewDesc("");
      setNewWeight("10");
      setAddError(null);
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

  const parameters = draft.parameters || [];
  const enabledCount = parameters.filter((p) => p.enabled).length;
  const customCount = parameters.filter((p) => p.isCustom).length;

  const normalizedMap = useMemo(
    () => normalizeParameterMap(parameters),
    [parameters]
  );

  const normalizedSum = useMemo(
    () =>
      parameters
        .filter((p) => p.enabled)
        .reduce((acc, p) => acc + (normalizedMap[p.id] ?? 0), 0),
    [parameters, normalizedMap]
  );

  if (!open) return null;

  const handleSelectPreset = (presetId: (typeof POLICY_PRESETS)[number]["id"]) => {
    const found = POLICY_PRESETS.find((p) => p.id === presetId);
    if (!found) return;

    setDraft((prev) => {
      const currentParams = prev.parameters || [];
      const updatedParams = currentParams.map((p) =>
        !p.isCustom && p.id in found.weights
          ? { ...p, baseWeight: found.weights[p.id as keyof typeof found.weights] }
          : p
      );
      return {
        ...prev,
        presetId: found.id,
        parameters: updatedParams,
        weights: syncWeightsFromParameters(updatedParams, found.weights),
        rejectionThreshold: found.rejectionThreshold,
        requireClarificationBeforeCancel: found.requireClarificationBeforeCancel,
      };
    });
  };

  const handleToggleParam = (id: string) => {
    setDraft((prev) => {
      const currentParams = prev.parameters || [];
      const target = currentParams.find((p) => p.id === id);
      if (!target) return prev;
      // Keep at least one enabled parameter so normalization stays valid
      if (target.enabled && currentParams.filter((p) => p.enabled).length <= 1) {
        return prev;
      }
      const nextParams = currentParams.map((p) =>
        p.id === id ? { ...p, enabled: !p.enabled } : p
      );
      return {
        ...prev,
        presetId: "custom",
        parameters: nextParams,
        weights: syncWeightsFromParameters(nextParams, prev.weights),
      };
    });
  };

  const handleWeightChange = (id: string, value: number) => {
    setDraft((prev) => {
      const currentParams = prev.parameters || [];
      const nextParams = currentParams.map((p) =>
        p.id === id ? { ...p, baseWeight: value } : p
      );
      return {
        ...prev,
        presetId: "custom",
        parameters: nextParams,
        weights: syncWeightsFromParameters(nextParams, prev.weights),
      };
    });
  };

  const handleAddCustomParameter = () => {
    const cleanLabel = newLabel.trim();
    if (!cleanLabel) {
      setAddError("Enter a parameter name (e.g., Courier Partner SLA).");
      return;
    }
    const cleanDesc =
      newDesc.trim() || "Merchant-defined custom classification factor.";
    const parsedWeight = Math.max(1, Math.min(50, Math.round(Number(newWeight) || 10)));
    const slug = cleanLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "")
      .slice(0, 24);
    const id = `custom_${slug || "param"}_${Date.now().toString(36).slice(-3)}`;

    const newParam: CustomParameter = {
      id,
      label: cleanLabel,
      description: cleanDesc,
      baseWeight: parsedWeight,
      enabled: true,
      isCustom: true,
    };

    setDraft((prev) => {
      const nextParams = [...(prev.parameters || []), newParam];
      return {
        ...prev,
        presetId: "custom",
        parameters: nextParams,
        weights: syncWeightsFromParameters(nextParams, prev.weights),
      };
    });

    setNewLabel("");
    setNewDesc("");
    setNewWeight("10");
    setAddError(null);
    setShowAddParam(false);
  };

  const handleRemoveCustomParameter = (id: string) => {
    setDraft((prev) => {
      const nextParams = (prev.parameters || []).filter((p) => p.id !== id);
      return {
        ...prev,
        presetId: "custom",
        parameters: nextParams,
        weights: syncWeightsFromParameters(nextParams, prev.weights),
      };
    });
  };

  const handleReset = () => {
    setDraft(hydratePolicyConfig(DEFAULT_POLICY_CONFIG));
    setShowAddParam(false);
    setAddError(null);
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

      <aside className="relative z-10 w-full max-w-[560px] h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-[#F8FAFC] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="policy-drawer-title"
              className="text-base font-bold text-[#0B1F44] flex items-center gap-2"
            >
              <SlidersHorizontal className="w-4 h-4 text-[#2B50EC] shrink-0" />
              Dynamic Policy & Flexible Parameters
            </h2>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {getPresetLabel(draft.presetId)} · {enabledCount} active parameter{enabledCount === 1 ? "" : "s"}
              {customCount > 0 ? ` (${customCount} custom)` : ""} ·{" "}
              {draft.autoAdaptPerOrder !== false ? "Auto-adapt ON" : "Fixed weights"}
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
          {/* Auto-Adapt Toggle */}
          <div className="p-3.5 rounded-md border border-indigo-200 bg-indigo-50/50 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[#0B1F44]">
                Auto-Adapt Weights per Order
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                Shifts base weights dynamically for each case using item/SKU risk, area/pincode lane, cash ticket, freight-to-margin ratio, sales mode, recency, and session anomalies.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.autoAdaptPerOrder !== false}
              onClick={() =>
                setDraft((prev) => ({
                  ...prev,
                  autoAdaptPerOrder: prev.autoAdaptPerOrder === false,
                }))
              }
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2B50EC] ${
                draft.autoAdaptPerOrder !== false ? "bg-[#2B50EC]" : "bg-slate-300"
              }`}
              aria-label="Toggle Auto-Adapt Weights per Order"
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                  draft.autoAdaptPerOrder !== false ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Context Presets */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-slate-700">Base Context Presets (Sales / Margin)</h3>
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

          {/* Flexible Parameters */}
          <div className="space-y-3.5 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-700">
                  Flexible Classification Parameters
                </h3>
                <p className="text-[11px] text-slate-500">
                  Toggle any factor ON/OFF, adjust base weights, or add custom signals.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono font-semibold text-emerald-700 tabular-nums">
                  Total: {normalizedSum}%
                </span>
                <button
                  type="button"
                  onClick={() => setShowAddParam((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#2B50EC] bg-indigo-50 border border-indigo-200 rounded hover:bg-indigo-100 transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  Add Parameter
                </button>
              </div>
            </div>

            {/* Add Custom Parameter Inline Form */}
            {showAddParam && (
              <div className="p-3.5 rounded-md border border-[#2B50EC]/40 bg-indigo-50/40 space-y-2.5">
                <div className="text-xs font-semibold text-[#0B1F44]">Add Custom Parameter</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newLabel}
                    onChange={(e) => {
                      setNewLabel(e.target.value);
                      if (addError) setAddError(null);
                    }}
                    placeholder="Name (e.g., Courier SLA)"
                    className="sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#2B50EC]"
                  />
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={newWeight}
                    onChange={(e) => setNewWeight(e.target.value)}
                    aria-label="Custom parameter base weight"
                    className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#2B50EC]"
                  />
                </div>
                <input
                  type="text"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Description / signal hint passed to AI Evaluator..."
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-[#2B50EC]"
                />
                {addError && <p className="text-[11px] text-red-700">{addError}</p>}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddParam(false);
                      setAddError(null);
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleAddCustomParameter}
                    className="px-3 py-1 text-[11px] font-semibold text-white bg-[#2B50EC] rounded hover:bg-[#1E3FD6] cursor-pointer"
                  >
                    Add to Policy
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              {parameters.map((param) => {
                const share = normalizedMap[param.id] ?? 0;
                const isLastEnabled = param.enabled && enabledCount <= 1;

                return (
                  <div
                    key={param.id}
                    className={`p-3 rounded-md border transition-colors ${
                      param.enabled
                        ? "border-slate-200 bg-white"
                        : "border-slate-100 bg-slate-50/70 opacity-65"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          id={`toggle-param-${param.id}`}
                          checked={param.enabled}
                          disabled={isLastEnabled}
                          onChange={() => handleToggleParam(param.id)}
                          className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-[#2B50EC] focus:ring-[#2B50EC] cursor-pointer disabled:cursor-not-allowed"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <label
                              htmlFor={`toggle-param-${param.id}`}
                              className="text-xs font-semibold text-slate-800 cursor-pointer"
                            >
                              {param.label}
                            </label>
                            {param.isCustom && (
                              <span className="px-1.5 py-0.5 text-[10px] font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded">
                                Custom
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                            {param.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-mono font-semibold text-[#0B1F44] tabular-nums whitespace-nowrap">
                          {param.enabled ? `${param.baseWeight} (${share}%)` : "OFF (0%)"}
                        </span>
                        {param.isCustom && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomParameter(param.id)}
                            aria-label={`Remove ${param.label}`}
                            className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {param.enabled && (
                      <div className="mt-2 pl-6">
                        <input
                          id={`weight-${param.id}`}
                          type="range"
                          min={0}
                          max={50}
                          step={1}
                          value={param.baseWeight}
                          aria-label={`${param.label} base weight`}
                          onChange={(e) => handleWeightChange(param.id, parseInt(e.target.value, 10))}
                          className="mg-slider w-full bg-slate-200 cursor-pointer"
                          style={{
                            background: `linear-gradient(to right, #2B50EC ${(param.baseWeight / 50) * 100}%, #CBD5E1 ${(param.baseWeight / 50) * 100}%)`,
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Transparent Weightage Logic Box */}
            <div className="p-3.5 rounded-md border border-slate-200 bg-slate-50 space-y-1.5">
              <h4 className="text-[11px] font-semibold text-[#0B1F44]">
                How Dynamic Weightage Works
              </h4>
              <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-700 leading-relaxed">
                {WEIGHTAGE_LOGIC_SUMMARY.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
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
              Saving applies {enabledCount} active parameter{enabledCount === 1 ? "" : "s"} ({draft.autoAdaptPerOrder !== false ? "auto-adapted per order" : "fixed globally"}), threshold ({draft.rejectionThreshold}), and live GMV cap ({currentSuppressionPct.toFixed(1)}% / {suppressionCapPct.toFixed(1)}%) to the next on-demand Gemini AI check ({pendingCount} awaiting review/retry). No batch API calls fire automatically.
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
