import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  Info,
  Lock,
  MapPin,
  Package,
  PauseCircle,
  RefreshCw,
  ShieldCheck,
  Sliders,
  User,
  X,
} from "lucide-react";
import {
  CodOrder,
  PolicyConfig,
  RecommendedAction,
  RejectionReasonCode,
} from "../types";
import { formatInr } from "../lib/kpis";
import {
  REJECTION_REASON_CODES,
  computeCaseWeights,
  getPresetLabel,
} from "../lib/policy";

type DrawerActionOption =
  | "Approve COD"
  | "Apply UPI Nudge"
  | "Hold for Address Confirm"
  | "Reject / Cancel";

const DRAWER_ACTION_OPTIONS: DrawerActionOption[] = [
  "Approve COD",
  "Apply UPI Nudge",
  "Hold for Address Confirm",
  "Reject / Cancel",
];

function mapOrderToDrawerOption(order: CodOrder): DrawerActionOption {
  if (order.status === "Rejected / Cancelled") return "Reject / Cancel";
  const base = order.effectiveAction || order.recommendedAction;
  switch (base) {
    case "₹75 UPI Nudge":
      return "Apply UPI Nudge";
    case "Hold for Address Confirm":
      return "Hold for Address Confirm";
    case "Disable COD":
      return "Reject / Cancel";
    default:
      return "Approve COD";
  }
}

function mapDrawerOptionToAction(opt: DrawerActionOption): RecommendedAction {
  switch (opt) {
    case "Apply UPI Nudge":
      return "₹75 UPI Nudge";
    case "Hold for Address Confirm":
      return "Hold for Address Confirm";
    case "Reject / Cancel":
      return "Disable COD";
    default:
      return "Approve COD";
  }
}

interface DecisionDrawerProps {
  order: CodOrder | null;
  onClose: () => void;
  onConfirmOrOverride: (
    orderId: string,
    action: RecommendedAction,
    incentiveInr: number,
    note: string
  ) => void;
  onReject: (orderId: string, reasonCode: RejectionReasonCode, note: string) => void;
  onPauseCohort: (order: CodOrder, note: string) => void;
  onRetryOrder: (order: CodOrder) => Promise<void>;
  onOpenPolicyDrawer: () => void;
  evaluatingOrderId: string | null;
  killSwitchActive: boolean;
  suppressionCapPct: number;
  suppressionPct: number;
  policy: PolicyConfig;
}

function formatPlacedTimestamp(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export const DecisionDrawer: React.FC<DecisionDrawerProps> = ({
  order,
  onClose,
  onConfirmOrOverride,
  onReject,
  onPauseCohort,
  onRetryOrder,
  onOpenPolicyDrawer,
  evaluatingOrderId,
  killSwitchActive,
  suppressionCapPct,
  suppressionPct,
  policy,
}) => {
  const [actionOption, setActionOption] = useState<DrawerActionOption>("Approve COD");
  const [incentiveInput, setIncentiveInput] = useState<string>("75");
  const [noteInput, setNoteInput] = useState<string>("");
  const [reasonCode, setReasonCode] = useState<RejectionReasonCode | "">("");
  const [reasonError, setReasonError] = useState<string | null>(null);

  useEffect(() => {
    if (order) {
      const initialOpt = mapOrderToDrawerOption(order);
      setActionOption(initialOpt);
      setIncentiveInput(
        initialOpt === "Apply UPI Nudge" ? String(order.incentiveInr > 0 ? order.incentiveInr : 75) : "0"
      );
      setNoteInput(order.merchantNote || "");
      setReasonCode(order.rejectionReasonCode || "");
      setReasonError(null);
    }
  }, [order]);

  useEffect(() => {
    if (!order) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [order, onClose]);

  if (!order) return null;

  const isDispatched = order.fulfillmentStatus === "DISPATCHED";
  const canShowRetryButton =
    order.status === "AI Retry" || order.status === "Needs Review";
  const needsRetry = order.status === "AI Retry" && !order.isEvaluating;
  const anyEvaluating = Boolean(evaluatingOrderId);
  const caseWeightResult = computeCaseWeights(order, policy);
  const weightNotes =
    order.weightageNotes && order.weightageNotes.length > 0 && policy.autoAdaptPerOrder !== false
      ? order.weightageNotes
      : caseWeightResult.notes;
  const isNudgeSelected = actionOption === "Apply UPI Nudge";
  const isRejectSelected = actionOption === "Reject / Cancel";

  const handleActionSelectChange = (next: DrawerActionOption) => {
    setActionOption(next);
    setReasonError(null);
    if (next === "Apply UPI Nudge") {
      setIncentiveInput((prev) => {
        const parsed = Number(prev);
        return parsed > 0 ? prev : "75";
      });
    } else {
      setIncentiveInput("0");
    }
  };

  const handleConfirmClick = () => {
    if (isDispatched) return;
    if (isRejectSelected) {
      if (!reasonCode) {
        setReasonError("Select a rejection reason code before confirming Reject / Cancel.");
        return;
      }
      setReasonError(null);
      onReject(order.id, reasonCode, noteInput);
      return;
    }

    const mappedAction = mapDrawerOptionToAction(actionOption);
    const parsedIncentive = isNudgeSelected
      ? Math.max(0, Math.min(500, Math.round(Number(incentiveInput) || 0)))
      : 0;
    onConfirmOrOverride(order.id, mappedAction, parsedIncentive, noteInput);
  };

  const publicCount = order.signals.filter((s) => s.sourceType === "Public Signal").length;
  const syntheticCount = order.signals.filter((s) => s.sourceType === "Synthetic Assumption").length;
  const totalQty = order.items.reduce((acc, item) => acc + item.qty, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="decision-drawer-title"
    >
      {/* Backdrop scrim */}
      <div
        className="fixed inset-0 bg-[#0B1F44]/35 backdrop-blur-[1px] transition-opacity duration-200"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-over panel */}
      <aside className="relative z-10 w-full max-w-[560px] h-full bg-white border-l border-slate-200 shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-[#F8FAFC]">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="decision-drawer-title"
                className="text-base font-bold font-mono text-[#0B1F44] tabular-nums"
              >
                {order.id}
              </h2>
              <span className="text-slate-300">·</span>
              <span className="text-sm font-semibold text-slate-800">
                {order.customerName}
              </span>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                ({order.pincode})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums">
              <span className="font-mono font-semibold text-slate-900">{formatInr(order.valueInr)}</span>
              <span>·</span>
              <span>{order.paymentMode}</span>
              <span>·</span>
              <span>{order.buyerType} buyer</span>
              <span>·</span>
              <span className="font-medium text-slate-800">{order.status}</span>
            </div>
            {isDispatched && (
              <div className="inline-flex items-center gap-1.5 mt-1 px-2.5 py-1 text-[11px] font-semibold text-slate-800 bg-slate-200/80 border border-slate-300 rounded">
                <Lock className="w-3 h-3 text-slate-700 shrink-0" />
                Locked — Order Dispatched (Override Unavailable)
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close decision drawer"
            className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-md transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable 3-Stage Inspector Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Dispatch Lock Notice */}
          {isDispatched && (
            <div className="p-3.5 rounded-md bg-slate-100 border border-slate-300 text-slate-800 text-xs flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-slate-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Locked — Order Dispatched (Override Unavailable)</p>
                <p className="text-slate-600 mt-0.5 leading-relaxed">
                  Fulfillment status is <span className="font-mono font-semibold">DISPATCHED</span>
                  {order.dispatchedAt ? ` (${formatPlacedTimestamp(order.dispatchedAt)})` : ""}. All override, reject, and edit controls are disabled to protect parcels already handed to the courier.
                </p>
              </div>
            </div>
          )}

          {/* Clear Order Details Block */}
          <div className="border border-slate-200 rounded-lg overflow-hidden bg-white">
            <div className="px-4 py-2.5 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#0B1F44] flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-[#2B50EC]" />
                Order Details
              </h3>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {order.id} · {formatPlacedTimestamp(order.createdAt)}
              </span>
            </div>

            <div className="p-4 space-y-3.5 text-xs">
              {/* Items & Qty */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                  <span>Item Name(s) & Quantity</span>
                  <span className="tabular-nums">Total Qty: {totalQty}</span>
                </div>
                <div className="divide-y divide-slate-100 border border-slate-100 rounded bg-slate-50/70">
                  {order.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="px-3 py-2 flex items-center justify-between gap-3"
                    >
                      <span className="text-slate-800 font-medium">{item.name}</span>
                      <span className="font-mono text-slate-700 whitespace-nowrap tabular-nums">
                        Qty {item.qty} × {formatInr(item.unitPriceInr)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Amount & Payment Mode + Fulfillment */}
              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <div className="p-2.5 rounded bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500">Order Amount</div>
                  <div className="font-mono text-sm font-bold text-[#0B1F44] mt-0.5 tabular-nums">
                    {formatInr(order.valueInr)}
                  </div>
                </div>
                <div className="p-2.5 rounded bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500">Payment Mode</div>
                  <div className="text-sm font-semibold text-slate-900 mt-0.5">
                    {order.paymentMode}
                  </div>
                </div>
                <div className="p-2.5 rounded bg-slate-50 border border-slate-100">
                  <div className="text-[11px] text-slate-500">Fulfillment</div>
                  <div className={`font-mono text-[11px] font-semibold mt-1 ${isDispatched ? "text-slate-800" : "text-emerald-700"}`}>
                    {order.fulfillmentStatus}
                  </div>
                </div>
              </div>

              {/* Customer Name, Masked Phone & Full Delivery Address */}
              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                    <User className="w-3.5 h-3.5 text-slate-400" />
                    {order.customerName}
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {order.customerPhoneMasked}
                  </span>
                </div>

                <div className="flex items-start gap-2 text-slate-600 bg-slate-50 border border-slate-100 rounded p-2.5 leading-relaxed">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div>
                      <span className="text-slate-800 font-medium">{order.deliveryAddress.houseFlat}</span>, {order.deliveryAddress.street}
                    </div>
                    <div>
                      Landmark:{" "}
                      <span
                        className={
                          order.addressCompleteness === "Complete"
                            ? "text-slate-700"
                            : "text-amber-800 font-medium"
                        }
                      >
                        {order.deliveryAddress.landmark}
                      </span>
                    </div>
                    <div className="font-medium text-slate-800 tabular-nums">
                      {order.deliveryAddress.city}, {order.deliveryAddress.state} — {order.deliveryAddress.pincode}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Explicit AI Transport Error Banner when AI Retry */}
          {needsRetry && (
            <div className="p-3.5 rounded-md bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">AI Retry Required — No Decision Generated</p>
                <p className="text-amber-900 mt-0.5 leading-relaxed">
                  {order.aiErrorMessage || "Gemini AI Evaluator could not complete evaluation."} Use <strong>Retry AI Check</strong> in the bottom bar or choose a manual decision in section 3 below.
                </p>
              </div>
            </div>
          )}

          {/* Status Callouts */}
          {order.falseDeclineSave && order.status !== "AI Retry" && (
            <div className="p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">False-Decline Save Identified by AI Evaluator</p>
                <p className="text-emerald-800 mt-0.5 leading-relaxed">
                  Legacy static rules blocked pincode {order.pincode}, and the AI Evaluator rescued this repeat buyer based on {order.pastOrders} delivered orders ({order.pastRtoCount} RTOs).
                </p>
              </div>
            </div>
          )}

          {order.whyNotAutoRejected && order.status !== "Rejected / Cancelled" && order.status !== "AI Retry" && (
            <div className="p-3 rounded-md bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2.5">
              <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Why Not Auto-Rejected</p>
                <p className="text-amber-900 mt-0.5 leading-relaxed">
                  {order.whyNotAutoRejected}
                </p>
              </div>
            </div>
          )}

          {order.status === "Rejected / Cancelled" && order.rejectionReasonCode && (
            <div className="p-3 rounded-md bg-rose-50 border border-rose-200 text-rose-900 text-xs">
              <p className="font-semibold">Rejected / Cancelled</p>
              <p className="mt-0.5">
                Reason Code: <span className="font-mono font-semibold">{order.rejectionReasonCode}</span>
                {order.rejectionReasonLabel ? ` · ${order.rejectionReasonLabel}` : ""}
              </p>
            </div>
          )}

          {killSwitchActive && !isDispatched && (
            <div className="p-3 rounded-md bg-red-50 border border-red-200 text-red-900 text-xs">
              <strong className="font-semibold">Auto Kill-Switch Tripped:</strong> Automated nudges and COD suppressions are frozen until rolling conversion recovers above -2.0% vs baseline. Manual pre-dispatch decisions are still recorded in the Audit Log.
            </div>
          )}

          {/* Stage 1: AI Rationale, Risk Trade-Offs & Signal Provenance */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-[#0B1F44]">
              1. AI Rationale, Trade-Offs & Signal Provenance
            </h3>

            <div className="p-3.5 rounded-md bg-slate-50 border border-slate-200 space-y-2.5">
              <p className="text-[13px] text-slate-800 leading-relaxed">{order.rationale}</p>

              {order.riskTradeOffs && order.riskTradeOffs.length > 0 && (
                <div className="pt-2 border-t border-slate-200/80 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-600">Risk Trade-Offs</div>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                    {order.riskTradeOffs.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 pt-1.5 border-t border-slate-200/80 tabular-nums">
                <span>
                  Source:{" "}
                  <strong className={order.scoringSource === "AI Evaluator" ? "text-emerald-700" : "text-amber-800"}>
                    {order.scoringSource}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Confidence:{" "}
                  <strong className="font-mono text-slate-700">
                    {typeof order.confidencePct === "number" ? `${order.confidencePct}%` : "—"}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Est. RTO:{" "}
                  <strong className="font-mono text-slate-700">
                    {order.baselineRtoPct}% → {order.projectedRtoPct}%
                  </strong>
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
              <span>Signal breakdown</span>
              <span className="tabular-nums">
                {publicCount} Public Signal · {syntheticCount} Synthetic Assumption
              </span>
            </div>

            <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
              {order.signals.map((signal) => {
                const isPublic = signal.sourceType === "Public Signal";
                const impactColor =
                  signal.impact === "Positive"
                    ? "text-emerald-700"
                    : signal.impact === "Risk"
                    ? "text-red-700"
                    : "text-slate-600";

                return (
                  <div key={signal.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-800">{signal.label}</span>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium border rounded whitespace-nowrap ${
                            isPublic
                              ? "text-sky-800 bg-sky-50 border-sky-200"
                              : "text-violet-800 bg-violet-50 border-violet-200"
                          }`}
                        >
                          {signal.sourceType}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{signal.note}</p>
                    </div>
                    <div className={`text-xs font-mono font-semibold text-right shrink-0 tabular-nums ${impactColor}`}>
                      {signal.value}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stage 2: Case-Specific Dynamic Weightage & AI Evaluation */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-semibold text-[#0B1F44]">
                  2. Case-Specific Weightage Passed to AI
                </h3>
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold border rounded ${
                    caseWeightResult.autoAdapted
                      ? "text-indigo-800 bg-indigo-50 border-indigo-200"
                      : "text-slate-600 bg-slate-100 border-slate-200"
                  }`}
                >
                  {caseWeightResult.autoAdapted ? "Auto-Adapted" : "Fixed Base"}
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenPolicyDrawer}
                className="text-[11px] font-medium text-[#2B50EC] hover:underline cursor-pointer"
              >
                Edit Parameters ({getPresetLabel(policy.presetId)})
              </button>
            </div>

            <div className="p-3.5 rounded-md border border-slate-200 bg-white space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-slate-600">AI Holistic Risk Score</span>
                <span className="font-mono text-sm font-bold tabular-nums text-[#0B1F44]">
                  {typeof order.riskScore === "number" ? (
                    <>
                      <span
                        className={
                          order.riskScore >= policy.rejectionThreshold
                            ? "text-red-700"
                            : order.whyNotAutoRejected
                            ? "text-amber-700"
                            : "text-emerald-700"
                        }
                      >
                        {order.riskScore}
                      </span>
                      <span className="text-xs font-normal text-slate-400">
                        {" "}/ 100 (Guidance Threshold {policy.rejectionThreshold})
                      </span>
                    </>
                  ) : (
                    <span className="text-xs font-medium text-amber-800">Awaiting AI Retry</span>
                  )}
                </span>
              </div>

              {typeof order.riskScore === "number" && (
                <div className="relative h-2 bg-slate-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      order.riskScore >= policy.rejectionThreshold
                        ? "bg-red-600"
                        : order.whyNotAutoRejected
                        ? "bg-amber-500"
                        : "bg-emerald-600"
                    }`}
                    style={{ width: `${order.riskScore}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-[#0B1F44]"
                    style={{ left: `${policy.rejectionThreshold}%` }}
                    title={`Guidance Threshold: ${policy.rejectionThreshold}`}
                  />
                </div>
              )}

              {/* Per-order adapted parameter breakdown */}
              <div className="space-y-2 pt-1">
                {caseWeightResult.adjustments.map((adj) => {
                  const deltaLabel =
                    adj.deltaPct > 0
                      ? `+${adj.deltaPct}%`
                      : adj.deltaPct < 0
                      ? `${adj.deltaPct}%`
                      : "0%";
                  const deltaColor =
                    adj.deltaPct > 0
                      ? "text-indigo-700"
                      : adj.deltaPct < 0
                      ? "text-slate-400"
                      : "text-slate-400";
                  return (
                    <div key={adj.key} className="space-y-0.5">
                      <div className="flex items-center justify-between text-[11px] tabular-nums">
                        <span className="text-slate-700 font-medium truncate pr-2">
                          {adj.label}
                        </span>
                        <span className="font-mono whitespace-nowrap shrink-0">
                          <strong className="text-[#0B1F44]">{adj.effectivePct}%</strong>
                          {caseWeightResult.autoAdapted && (
                            <span className={`ml-1.5 text-[10px] ${deltaColor}`}>
                              (base {adj.basePct}% · {deltaLabel})
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            adj.deltaPct > 0 ? "bg-[#2B50EC]" : "bg-slate-400"
                          }`}
                          style={{ width: `${Math.min(100, adj.effectivePct * 2)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {weightNotes.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1">
                  <div className="text-[11px] font-semibold text-slate-600">
                    Why Weights Shifted for This Order
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 leading-snug">
                    {weightNotes.slice(0, 5).map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                Clarification before cancel: <strong className="text-slate-700">{policy.requireClarificationBeforeCancel ? "ON" : "OFF"}</strong> · GMV Cap usage: <strong className="font-mono text-slate-700">{suppressionPct.toFixed(1)}% / {suppressionCapPct.toFixed(1)}%</strong>
              </p>
            </div>
          </div>

          {/* Stage 3: Deduplicated Merchant Decision Controls */}
          <div className="space-y-3.5 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#0B1F44] flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-slate-500" />
                3. Merchant Decision Controls
              </h3>
              {isDispatched && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600">
                  <Lock className="w-3 h-3" />
                  Read-only
                </span>
              )}
            </div>

            <div className={`grid grid-cols-1 ${isNudgeSelected ? "sm:grid-cols-3" : ""} gap-3`}>
              <div className={isNudgeSelected ? "sm:col-span-2" : ""}>
                <label
                  htmlFor="drawer-action-select"
                  className="block text-[11px] font-semibold text-slate-600 mb-1"
                >
                  Effective Action
                </label>
                <select
                  id="drawer-action-select"
                  value={actionOption}
                  disabled={isDispatched}
                  onChange={(e) => handleActionSelectChange(e.target.value as DrawerActionOption)}
                  className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2B50EC] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-900"
                >
                  {DRAWER_ACTION_OPTIONS.map((opt) => {
                    const isAiPick =
                      order.recommendedAction &&
                      mapDrawerOptionToAction(opt) === order.recommendedAction;
                    return (
                      <option key={opt} value={opt}>
                        {opt}
                        {isAiPick ? " (AI Recommended)" : ""}
                      </option>
                    );
                  })}
                </select>
              </div>

              {isNudgeSelected && (
                <div>
                  <label
                    htmlFor="drawer-incentive-input"
                    className="block text-[11px] font-semibold text-slate-600 mb-1"
                  >
                    Incentive (₹)
                  </label>
                  <input
                    id="drawer-incentive-input"
                    type="number"
                    min={0}
                    max={500}
                    step={5}
                    disabled={isDispatched}
                    value={incentiveInput}
                    onChange={(e) => setIncentiveInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2B50EC] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-900"
                  />
                </div>
              )}
            </div>

            {isRejectSelected && suppressionPct >= suppressionCapPct && order.status !== "Rejected / Cancelled" && order.effectiveAction !== "Disable COD" && !isDispatched && (
              <p className="text-[11px] text-red-800 bg-red-50 border border-red-200 rounded px-3 py-2">
                Warning: Rejecting / Cancelling here will exceed your {suppressionCapPct.toFixed(1)}% Max GMV Suppression Cap (currently {suppressionPct.toFixed(1)}%).
              </p>
            )}

            {/* Required Reason Code when Reject / Cancel is selected */}
            {isRejectSelected && (
              <div className="p-3 rounded-md bg-rose-50/70 border border-rose-200 space-y-2">
                <label
                  htmlFor="drawer-reason-code"
                  className="block text-[11px] font-semibold text-rose-900"
                >
                  Rejection / Cancellation Reason Code (Required)
                </label>
                <select
                  id="drawer-reason-code"
                  value={reasonCode}
                  disabled={isDispatched}
                  onChange={(e) => {
                    setReasonCode(e.target.value as RejectionReasonCode | "");
                    if (e.target.value) setReasonError(null);
                  }}
                  className="w-full px-3 py-2 text-xs font-medium bg-white border border-rose-300 rounded-md focus:outline-none focus:ring-2 focus:ring-rose-500 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-900"
                >
                  <option value="">Select reason code...</option>
                  {REJECTION_REASON_CODES.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.code} — {r.label}
                    </option>
                  ))}
                </select>
                {reasonError && (
                  <p className="text-[11px] font-medium text-rose-700">{reasonError}</p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="drawer-note-input"
                className="block text-[11px] font-semibold text-slate-600 mb-1"
              >
                Decision Note / Override Reason
              </label>
              <textarea
                id="drawer-note-input"
                rows={2}
                disabled={isDispatched}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="e.g., Repeat buyer confirmed on phone, or keep inside 5% GMV cap..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#2B50EC] disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-900 placeholder:text-slate-400 resize-none"
              />
            </div>
          </div>
        </div>

        {/* Single Bottom Action Row */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {canShowRetryButton && (
              <button
                type="button"
                disabled={anyEvaluating || isDispatched}
                onClick={() => onRetryOrder(order)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-md hover:bg-amber-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${order.isEvaluating ? "animate-spin" : ""}`} />
                {order.isEvaluating ? "Evaluating..." : "Retry AI Check"}
              </button>
            )}

            <button
              type="button"
              disabled={isDispatched}
              onClick={() => onPauseCohort(order, noteInput)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 transition-colors whitespace-nowrap cursor-pointer"
            >
              <PauseCircle className="w-3.5 h-3.5" />
              Pause Cohort
            </button>
          </div>

          <button
            type="button"
            disabled={isDispatched}
            onClick={handleConfirmClick}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2B50EC] rounded-md hover:bg-[#1E3FD6] disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#2B50EC] transition-colors whitespace-nowrap cursor-pointer"
          >
            {isDispatched ? <Lock className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
            {isDispatched ? "Locked (Dispatched)" : "Confirm / Override"}
          </button>
        </div>
      </aside>
    </div>
  );
};
