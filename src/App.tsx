import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AuditLogEntry,
  BatchRetryState,
  CodOrder,
  PolicyConfig,
  RecommendedAction,
  RejectionReasonCode,
  TelemetryPoint,
} from "./types";
import { computeKpis } from "./lib/kpis";
import {
  applyAiResultToOrder,
  createUnscoredOrder,
  evaluateOrderWithAI,
} from "./lib/scoring";
import {
  DEFAULT_POLICY_CONFIG,
  REJECTION_REASON_CODES,
  getPresetLabel,
  hydratePolicyConfig,
  normalizeParameterMap,
} from "./lib/policy";
import {
  advanceTelemetryWindow,
  computeTelemetrySnapshot,
  createInitialTelemetry,
} from "./lib/telemetry";
import {
  INCOMING_ORDER_POOL,
  createInitialAuditLog,
  createInitialOrders,
} from "./lib/seedData";
import { TopBarAndControls } from "./components/TopBarAndControls";
import { KpiStrip } from "./components/KpiStrip";
import { OrderQueueTable, QueueFilter } from "./components/OrderQueueTable";
import { DecisionDrawer } from "./components/DecisionDrawer";
import { PolicyDrawer } from "./components/PolicyDrawer";
import { TelemetryDrawer } from "./components/TelemetryDrawer";
import { BottomPanels } from "./components/BottomPanels";

// v4 key stores mutually exclusive statuses, fulfillmentStatus lock field, and exception-based auto-approvals
const STORAGE_KEY = "marginguard_ai_state_v4";

const IDLE_BATCH_RETRY: BatchRetryState = {
  active: false,
  completed: 0,
  total: 0,
  succeeded: 0,
  failed: 0,
  currentOrderId: null,
  cancelling: false,
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface PersistedState {
  orders: CodOrder[];
  auditLog: AuditLogEntry[];
  telemetryHistory?: TelemetryPoint[];
  suppressionCapPct: number;
  policyConfig: PolicyConfig;
  nextOrderSeq: number;
  poolIndex: number;
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      if (Array.isArray(parsed.orders) && parsed.orders.length > 0 && Array.isArray(parsed.auditLog)) {
        return {
          orders: parsed.orders.map((o) => ({ ...o, isEvaluating: false })),
          auditLog: parsed.auditLog,
          telemetryHistory:
            Array.isArray(parsed.telemetryHistory) && parsed.telemetryHistory.length > 0
              ? parsed.telemetryHistory
              : createInitialTelemetry(),
          suppressionCapPct:
            typeof parsed.suppressionCapPct === "number" ? parsed.suppressionCapPct : 5,
          policyConfig:
            parsed.policyConfig
              ? hydratePolicyConfig(parsed.policyConfig)
              : DEFAULT_POLICY_CONFIG,
          nextOrderSeq:
            typeof parsed.nextOrderSeq === "number" ? parsed.nextOrderSeq : 4091,
          poolIndex: typeof parsed.poolIndex === "number" ? parsed.poolIndex : 0,
        };
      }
    }
  } catch {
    // Ignore storage read errors and fall back to fresh seed data
  }
  return {
    orders: createInitialOrders(),
    auditLog: createInitialAuditLog(),
    telemetryHistory: createInitialTelemetry(),
    suppressionCapPct: 5,
    policyConfig: DEFAULT_POLICY_CONFIG,
    nextOrderSeq: 4091,
    poolIndex: 0,
  };
}

function toTemplateInput(order: CodOrder) {
  return {
    orderId: order.id,
    customerName: order.customerName,
    customerPhoneMasked: order.customerPhoneMasked,
    paymentMode: order.paymentMode,
    items: order.items,
    deliveryAddress: order.deliveryAddress,
    city: order.city,
    state: order.state,
    pincode: order.pincode,
    cohort: order.cohort,
    valueInr: order.valueInr,
    buyerType: order.buyerType,
    pastOrders: order.pastOrders,
    pastRtoCount: order.pastRtoCount,
    skuName: order.skuName,
    skuCategory: order.skuCategory,
    skuRiskBand: order.skuRiskBand,
    pincodeRtoBenchmarkPct: order.pincodeRtoBenchmarkPct,
    staticRuleBlocked: order.staticRuleBlocked,
    addressCompleteness: order.addressCompleteness,
    deviceMismatch: order.deviceMismatch,
    checkoutHourIst: order.checkoutHourIst,
    daysSinceLastOrder: order.daysSinceLastOrder,
    recentOrderVelocity24h: order.recentOrderVelocity24h ?? 1,
    miscSignalsNote: order.miscSignalsNote,
    estimatedRtoFreightInr: order.estimatedRtoFreightInr,
    scenarioLabel: order.signalSummary,
  };
}

export default function App() {
  const initialRef = useRef<PersistedState | null>(null);
  if (!initialRef.current) {
    initialRef.current = loadInitialState();
  }

  const [orders, setOrders] = useState<CodOrder[]>(initialRef.current.orders);
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(initialRef.current.auditLog);
  const [suppressionCapPct, setSuppressionCapPct] = useState<number>(
    initialRef.current.suppressionCapPct
  );
  const [policyConfig, setPolicyConfig] = useState<PolicyConfig>(
    initialRef.current.policyConfig
  );
  const [policyDrawerOpen, setPolicyDrawerOpen] = useState<boolean>(false);
  const [telemetryDrawerOpen, setTelemetryDrawerOpen] = useState<boolean>(false);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryPoint[]>(
    initialRef.current.telemetryHistory || createInitialTelemetry()
  );
  const [nextOrderSeq, setNextOrderSeq] = useState<number>(initialRef.current.nextOrderSeq);
  const [poolIndex, setPoolIndex] = useState<number>(initialRef.current.poolIndex);

  const [geminiConfigured, setGeminiConfigured] = useState<boolean>(true);
  const [lastAiError, setLastAiError] = useState<string | undefined>(undefined);
  const [evaluatingOrderId, setEvaluatingOrderId] = useState<string | null>(null);
  const [batchRetry, setBatchRetry] = useState<BatchRetryState>(IDLE_BATCH_RETRY);

  const [activeFilter, setActiveFilter] = useState<QueueFilter>("All");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  const batchCancelRef = useRef<boolean>(false);
  const prevTrippedRef = useRef<boolean>(
    computeTelemetrySnapshot(
      initialRef.current.telemetryHistory || createInitialTelemetry()
    ).isTripped
  );

  const telemetrySnapshot = useMemo(
    () => computeTelemetrySnapshot(telemetryHistory),
    [telemetryHistory]
  );
  const killSwitchActive = telemetrySnapshot.isTripped;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3500);
    return () => clearTimeout(t);
  }, [toastMessage]);

  // Persist queue, telemetry & audit log to localStorage
  useEffect(() => {
    try {
      const payload: PersistedState = {
        orders: orders.map((o) => ({ ...o, isEvaluating: false })),
        auditLog,
        telemetryHistory,
        suppressionCapPct,
        policyConfig,
        nextOrderSeq,
        poolIndex,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }, [orders, auditLog, telemetryHistory, suppressionCapPct, policyConfig, nextOrderSeq, poolIndex]);

  // Lightweight key availability check on boot (does NOT fire Gemini scoring calls)
  useEffect(() => {
    fetch("/api/ai-status")
      .then((res) => res.json())
      .then((data: { geminiConfigured?: boolean }) => {
        setGeminiConfigured(Boolean(data?.geminiConfigured));
      })
      .catch(() => {
        setGeminiConfigured(false);
      });
  }, []);

  const appendAudit = useCallback((entry: Omit<AuditLogEntry, "id" | "timestamp">) => {
    const newEntry: AuditLogEntry = {
      ...entry,
      id: `AUD-${Math.floor(1000 + Math.random() * 9000)}`,
      timestamp: new Date().toISOString(),
    };
    setAuditLog((prev) => [newEntry, ...prev]);
  }, []);

  // Automatic background monitor: log rollback / recovery whenever live vs baseline crosses <= -2.0%
  useEffect(() => {
    const wasTripped = prevTrippedRef.current;
    const isNowTripped = telemetrySnapshot.isTripped;
    if (wasTripped === isNowTripped) return;

    prevTrippedRef.current = isNowTripped;

    if (isNowTripped) {
      appendAudit({
        target: "Auto Kill-Switch",
        targetType: "Kill-Switch",
        actor: "Guardrail Engine",
        previousState: "Armed (Active MarginGuard Nudges)",
        newState: `Tripped (${telemetrySnapshot.deltaPct.toFixed(1)}% vs baseline)`,
        reason: `Automatic rollback: live rolling conversion (${telemetrySnapshot.latestLivePct.toFixed(1)}%) fell ${Math.abs(telemetrySnapshot.deltaPct).toFixed(1)}pp below trailing baseline (${telemetrySnapshot.baselinePct.toFixed(1)}%), breaching ≤ -2.0% trigger.`,
      });
      showToast(`Auto Kill-Switch tripped (${telemetrySnapshot.deltaPct.toFixed(1)}% vs baseline).`);
    } else {
      appendAudit({
        target: "Auto Kill-Switch",
        targetType: "Kill-Switch",
        actor: "Guardrail Engine",
        previousState: "Tripped (Standard Magic Checkout)",
        newState: "Armed (Active MarginGuard Nudges)",
        reason: `Rolling conversion recovered to ${telemetrySnapshot.latestLivePct.toFixed(1)}% (${telemetrySnapshot.deltaPct >= 0 ? "+" : ""}${telemetrySnapshot.deltaPct.toFixed(1)}% vs baseline). Automatic kill switch re-armed.`,
      });
      showToast("Auto Kill-Switch re-armed after conversion recovery.");
    }
  }, [telemetrySnapshot, appendAudit, showToast]);

  // Strict single-request-at-a-time Gemini evaluation (returns result for optional batch tracking)
  const runSingleAiCheck = useCallback(
    async (
      orderId: string,
      reasonLabel: string,
      options?: { skipBusyGuard?: boolean; quietToast?: boolean }
    ) => {
      if (!options?.skipBusyGuard && evaluatingOrderId) return null;
      const snapshot = ordersRef.current.find((o) => o.id === orderId);
      if (!snapshot || snapshot.fulfillmentStatus === "DISPATCHED") return null;

      setEvaluatingOrderId(orderId);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, isEvaluating: true } : o))
      );

      const currentMetrics = computeKpis(
        ordersRef.current,
        suppressionCapPct,
        killSwitchActive
      );

      const result = await evaluateOrderWithAI(
        toTemplateInput(snapshot),
        policyConfig,
        suppressionCapPct,
        currentMetrics.suppressionPct
      );

      if (!result.ok) {
        setLastAiError(result.errorMessage);
        if (result.errorCode === "NO_API_KEY") {
          setGeminiConfigured(false);
        }
      } else {
        setGeminiConfigured(true);
        setLastAiError(undefined);
      }

      const nextOrder = applyAiResultToOrder(snapshot, result, killSwitchActive);

      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? applyAiResultToOrder(o, result, killSwitchActive) : o
        )
      );

      appendAudit({
        target: orderId,
        targetType: "Order",
        actor: "AI Evaluator",
        previousState: `${snapshot.status} (${snapshot.fulfillmentStatus})`,
        newState: result.ok
          ? `${nextOrder.status} (${nextOrder.effectiveAction || result.recommendedAction})`
          : "AI Retry (AI Retry Required)",
        reason: result.ok
          ? nextOrder.status === "Auto-Approved / Nudge Sent"
            ? `${reasonLabel} · Auto-acted at ${result.confidencePct}% confidence (AI Risk ${result.riskScore}/100).`
            : `${reasonLabel} · Routed to ${nextOrder.status} (AI Risk ${result.riskScore}/100, confidence ${result.confidencePct}%).`
          : `${reasonLabel} · ${result.errorMessage}`,
      });

      if (!options?.quietToast) {
        showToast(
          result.ok
            ? nextOrder.status === "Auto-Approved / Nudge Sent"
              ? `${orderId} auto-acted (${result.recommendedAction}, ${result.confidencePct}% conf).`
              : `${orderId} evaluated via Gemini AI → ${nextOrder.status} (${result.recommendedAction}).`
            : `${orderId} queued in AI Retry (${result.errorCode}).`
        );
      }

      if (!options?.skipBusyGuard) {
        setEvaluatingOrderId(null);
      }
      return result;
    },
    [evaluatingOrderId, policyConfig, suppressionCapPct, killSwitchActive, appendAudit, showToast]
  );

  const metrics = useMemo(
    () => computeKpis(orders, suppressionCapPct, killSwitchActive),
    [orders, suppressionCapPct, killSwitchActive]
  );

  const evaluatingCount = evaluatingOrderId ? 1 : 0;

  const counts = useMemo<Record<QueueFilter, number>>(
    () => ({
      All: orders.length,
      "Needs Review": metrics.needsReviewCount,
      "AI Retry": metrics.aiRetryCount,
      "Auto-Approved / Nudge Sent": metrics.autoApprovedCount,
      "Dispatched (Locked)": metrics.dispatchedLockedCount,
      Overridden: metrics.overriddenCount,
      "Rejected / Cancelled": metrics.rejectedCount,
      "Rolled Back": metrics.rolledBackCount,
    }),
    [orders.length, metrics]
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (activeFilter !== "All" && order.status !== activeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        order.id.toLowerCase().includes(q) ||
        order.pincode.toLowerCase().includes(q) ||
        order.city.toLowerCase().includes(q) ||
        order.customerName.toLowerCase().includes(q) ||
        order.skuName.toLowerCase().includes(q)
      );
    });
  }, [orders, activeFilter, searchQuery]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === selectedOrderId) || null,
    [orders, selectedOrderId]
  );

  const handleSuppressionCapChange = (val: number) => {
    setSuppressionCapPct(Number(val.toFixed(1)));
  };

  const handleAdvanceTelemetryWindow = () => {
    setTelemetryHistory((prev) => advanceTelemetryWindow(prev, { injectDrop: false }));
    showToast("Advanced synthetic telemetry window (15 min).");
  };

  const handleInjectSyntheticDrop = () => {
    setTelemetryHistory((prev) => advanceTelemetryWindow(prev, { injectDrop: true }));
  };

  const handleResetTelemetry = () => {
    setTelemetryHistory(createInitialTelemetry());
    showToast("Synthetic telemetry baseline reset.");
  };

  const handleSimulateOrder = async () => {
    if (evaluatingOrderId) return;

    const template = INCOMING_ORDER_POOL[poolIndex % INCOMING_ORDER_POOL.length];
    const orderId = `MG-${nextOrderSeq}`;
    const unscored = createUnscoredOrder(orderId, template);

    setEvaluatingOrderId(orderId);
    setOrders((prev) => [unscored, ...prev]);
    setNextOrderSeq((prev) => prev + 1);
    setPoolIndex((prev) => prev + 1);
    setActiveFilter("All");
    setSelectedOrderId(unscored.id);

    const result = await evaluateOrderWithAI(
      { ...template, orderId },
      policyConfig,
      suppressionCapPct,
      metrics.suppressionPct
    );

    if (!result.ok) {
      setLastAiError(result.errorMessage);
      if (result.errorCode === "NO_API_KEY") setGeminiConfigured(false);
    } else {
      setGeminiConfigured(true);
      setLastAiError(undefined);
    }

    const updated = applyAiResultToOrder(unscored, result, killSwitchActive);

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? applyAiResultToOrder(o, result, killSwitchActive) : o
      )
    );

    appendAudit({
      target: orderId,
      targetType: "Order",
      actor: "AI Evaluator",
      previousState: template.staticRuleBlocked ? "Static Rule Blocked" : "New Incoming COD",
      newState: result.ok
        ? `${updated.status} (${updated.effectiveAction || result.recommendedAction})`
        : "AI Retry (AI Retry Required)",
      reason: result.ok
        ? updated.status === "Auto-Approved / Nudge Sent"
          ? `Auto-acted at ${result.confidencePct}% confidence (${template.scenarioLabel}) · AI Risk ${result.riskScore}/100.`
          : `On-demand AI evaluation (${template.scenarioLabel}) · AI Risk ${result.riskScore}/100, confidence ${result.confidencePct}%.`
        : result.errorMessage,
    });

    showToast(
      result.ok
        ? updated.status === "Auto-Approved / Nudge Sent"
          ? `${orderId} auto-acted (${result.recommendedAction}, ${result.confidencePct}% conf)`
          : `${orderId} (${template.city}) → ${updated.status} (${result.recommendedAction})`
        : `${orderId} queued in AI Retry (${result.errorCode})`
    );
    setEvaluatingOrderId(null);
  };

  const handleRetryOrder = async (order: CodOrder) => {
    await runSingleAiCheck(order.id, "Retry AI Check");
  };

  // Sequential Bulk Retry AI (strictly 1 request at a time with RPM stagger/backoff + Stop/Cancel)
  const handleBatchRetryAll = async () => {
    if (evaluatingOrderId || batchRetry.active) return;

    const queue = ordersRef.current
      .filter((o) => o.status === "AI Retry" && o.fulfillmentStatus === "PRE_DISPATCH")
      .map((o) => o.id);

    if (queue.length === 0) return;

    batchCancelRef.current = false;
    let completed = 0;
    let succeeded = 0;
    let failed = 0;

    setBatchRetry({
      active: true,
      completed: 0,
      total: queue.length,
      succeeded: 0,
      failed: 0,
      currentOrderId: queue[0],
      cancelling: false,
    });

    for (let i = 0; i < queue.length; i += 1) {
      if (batchCancelRef.current) break;

      const orderId = queue[i];
      setBatchRetry({
        active: true,
        completed,
        total: queue.length,
        succeeded,
        failed,
        currentOrderId: orderId,
        cancelling: batchCancelRef.current,
      });

      const res = await runSingleAiCheck(orderId, `Bulk Retry AI (${i + 1}/${queue.length})`, {
        skipBusyGuard: true,
        quietToast: true,
      });

      completed += 1;
      if (res?.ok) succeeded += 1;
      else failed += 1;

      setBatchRetry({
        active: true,
        completed,
        total: queue.length,
        succeeded,
        failed,
        currentOrderId: i + 1 < queue.length ? queue[i + 1] : null,
        cancelling: batchCancelRef.current,
      });

      if (i + 1 < queue.length && !batchCancelRef.current) {
        // Respect free-tier RPM limits with sequential stagger (longer backoff on HTTP 429)
        const delayMs = res && !res.ok && res.errorCode === "HTTP_429" ? 2500 : 1200;
        await sleep(delayMs);
      }
    }

    const wasCancelled = batchCancelRef.current;
    batchCancelRef.current = false;
    setEvaluatingOrderId(null);
    setBatchRetry(IDLE_BATCH_RETRY);

    appendAudit({
      target: `Batch Retry (${queue.length} orders)`,
      targetType: "AI Evaluator",
      actor: "AI Evaluator",
      previousState: `AI Retry Queue (${queue.length})`,
      newState: wasCancelled
        ? `Stopped (${completed}/${queue.length} processed)`
        : `Completed (${succeeded} ok · ${failed} failed)`,
      reason: `Sequential bulk Retry AI run with RPM stagger: ${succeeded} succeeded, ${failed} failed${wasCancelled ? ", cancelled by Merchant Ops" : ""}.`,
    });

    showToast(
      wasCancelled
        ? `Bulk Retry stopped after ${completed}/${queue.length} (${succeeded} succeeded, ${failed} failed).`
        : `Bulk Retry complete: ${succeeded} succeeded, ${failed} failed.`
    );
  };

  const handleCancelBatchRetry = () => {
    if (!batchRetry.active) return;
    batchCancelRef.current = true;
    setBatchRetry((prev) => ({ ...prev, cancelling: true }));
  };

  const handleViewAiRetryQueue = () => {
    setActiveFilter("AI Retry");
    setSearchQuery("");
  };

  const handleConfirmOrOverrideOrder = (
    orderId: string,
    action: RecommendedAction,
    incentiveInr: number,
    note: string
  ) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target || target.fulfillmentStatus === "DISPATCHED") return;

    const isOverride =
      Boolean(target.recommendedAction && target.recommendedAction !== action) ||
      target.status === "AI Retry" ||
      target.status === "Auto-Approved / Nudge Sent" ||
      target.status === "Overridden";
    const nextStatus = isOverride
      ? "Overridden"
      : action === "Approve COD" || action === "₹75 UPI Nudge"
      ? "Auto-Approved / Nudge Sent"
      : "Needs Review";
    const finalIncentive = action === "₹75 UPI Nudge" ? incentiveInr : 0;
    const cleanNote =
      note.trim() ||
      (isOverride
        ? `Pre-dispatch override from ${target.effectiveAction || target.recommendedAction || "AI Retry"} to ${action}.`
        : `Merchant confirmed ${action} (PRE_DISPATCH).`);

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              previousStatus: o.status,
              status: nextStatus,
              effectiveAction: action,
              incentiveInr: finalIncentive,
              merchantNote: cleanNote,
              updatedAt: new Date().toISOString(),
            }
          : o
      )
    );

    appendAudit({
      target: orderId,
      targetType: "Order",
      actor: "Merchant Ops",
      previousState: `${target.status} (${target.effectiveAction || "Unscored"} · PRE_DISPATCH)`,
      newState: `${nextStatus} (${action})`,
      reason: cleanNote,
    });

    showToast(
      isOverride
        ? `${orderId} overridden pre-dispatch to ${action}.`
        : `${orderId} confirmed (${action}).`
    );
    setSelectedOrderId(null);
  };

  const handleRejectOrder = (
    orderId: string,
    reasonCode: RejectionReasonCode,
    note: string
  ) => {
    const target = orders.find((o) => o.id === orderId);
    if (!target || target.fulfillmentStatus === "DISPATCHED") return;

    const foundReason = REJECTION_REASON_CODES.find((r) => r.code === reasonCode);
    const reasonLabel = foundReason ? foundReason.label : reasonCode;
    const cleanNote = note.trim()
      ? `${reasonCode} (${reasonLabel}) — ${note.trim()}`
      : `${reasonCode} (${reasonLabel})`;

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              previousStatus: o.status,
              status: "Rejected / Cancelled",
              effectiveAction: "Disable COD",
              incentiveInr: 0,
              rejectionReasonCode: reasonCode,
              rejectionReasonLabel: reasonLabel,
              merchantNote: note.trim() || reasonLabel,
              updatedAt: new Date().toISOString(),
            }
          : o
      )
    );

    appendAudit({
      target: orderId,
      targetType: "Order",
      actor: "Merchant Ops",
      previousState: `${target.status} (${target.effectiveAction || "Unscored"} · PRE_DISPATCH)`,
      newState: `Rejected / Cancelled (${reasonCode})`,
      reason: cleanNote,
    });

    showToast(`${orderId} moved to Rejected / Cancelled (${reasonCode}).`);
    setSelectedOrderId(null);
  };

  const handlePauseCohort = (order: CodOrder, note: string) => {
    if (order.fulfillmentStatus === "DISPATCHED") return;

    const cleanNote =
      note.trim() || `Paused automation for pre-dispatch cohort "${order.cohort}" pending manual review.`;
    let affected = 0;
    let skippedDispatched = 0;

    setOrders((prev) =>
      prev.map((o) => {
        if (o.cohort !== order.cohort) return o;
        if (o.fulfillmentStatus === "DISPATCHED") {
          skippedDispatched += 1;
          return o;
        }
        affected += 1;
        return {
          ...o,
          previousStatus: o.status,
          status: "Rolled Back",
          effectiveAction: "Approve COD",
          incentiveInr: 0,
          cohortPaused: true,
          merchantNote: cleanNote,
          updatedAt: new Date().toISOString(),
        };
      })
    );

    appendAudit({
      target: order.cohort,
      targetType: "Cohort",
      actor: "Merchant Ops",
      previousState: `Active (${affected} pre-dispatch${skippedDispatched > 0 ? `, ${skippedDispatched} locked` : ""})`,
      newState: "Paused · Rolled Back to COD",
      reason: cleanNote,
    });

    showToast(
      `Paused cohort "${order.cohort}" (${affected} order${affected === 1 ? "" : "s"} rolled back${skippedDispatched > 0 ? `, ${skippedDispatched} dispatched locked` : ""}).`
    );
    setSelectedOrderId(null);
  };

  const handleApplyPolicy = (nextPolicy: PolicyConfig) => {
    const prevLabel = getPresetLabel(policyConfig.presetId);
    const nextLabel = getPresetLabel(nextPolicy.presetId);

    const hydratedNext = hydratePolicyConfig(nextPolicy);
    const params = hydratedNext.parameters || [];
    const enabledParams = params.filter((p) => p.enabled);
    const normMap = normalizeParameterMap(params);
    const customCount = enabledParams.filter((p) => p.isCustom).length;

    setPolicyConfig(hydratedNext);
    setPolicyDrawerOpen(false);

    const summaryStr = enabledParams
      .map((p) => `${p.label}:${normMap[p.id] ?? 0}%`)
      .join(", ");

    appendAudit({
      target: "Policy & Parameters",
      targetType: "Policy",
      actor: "Merchant Ops",
      previousState: `${prevLabel} (T:${policyConfig.rejectionThreshold})`,
      newState: `${nextLabel} (${enabledParams.length} active${customCount > 0 ? `, ${customCount} custom` : ""} · ${hydratedNext.autoAdaptPerOrder !== false ? "Auto-Adapt ON" : "Fixed"})`,
      reason: `Saved flexible base weights — ${summaryStr}.`,
    });

    showToast(`Policy "${nextLabel}" saved (${enabledParams.length} active parameters).`);
  };

  const handleResetOrders = () => {
    batchCancelRef.current = true;
    const freshOrders = createInitialOrders();
    const freshAudit = createInitialAuditLog();
    setOrders(freshOrders);
    setAuditLog(freshAudit);
    setTelemetryHistory(createInitialTelemetry());
    prevTrippedRef.current = false;
    setSuppressionCapPct(5);
    setPolicyConfig(DEFAULT_POLICY_CONFIG);
    setPolicyDrawerOpen(false);
    setTelemetryDrawerOpen(false);
    setActiveFilter("All");
    setSearchQuery("");
    setSelectedOrderId(null);
    setNextOrderSeq(4091);
    setPoolIndex(0);
    setLastAiError(undefined);
    setEvaluatingOrderId(null);
    setBatchRetry(IDLE_BATCH_RETRY);
    showToast("Demo orders reset to the 10 pre-seeded orders (no batch API calls fired).");
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#0F172A] flex flex-col">
      <TopBarAndControls
        suppressionCapPct={suppressionCapPct}
        onSuppressionCapChange={handleSuppressionCapChange}
        telemetrySnapshot={telemetrySnapshot}
        onOpenTelemetryDrawer={() => setTelemetryDrawerOpen(true)}
        geminiConfigured={geminiConfigured}
        evaluatingCount={evaluatingCount}
        aiRetryCount={metrics.aiRetryCount}
        batchRetry={batchRetry}
        onBatchRetryAll={handleBatchRetryAll}
        onCancelBatchRetry={handleCancelBatchRetry}
        lastAiError={lastAiError}
        onViewAiRetryQueue={handleViewAiRetryQueue}
        onSimulateOrder={handleSimulateOrder}
        simulating={Boolean(evaluatingOrderId)}
        onResetOrders={handleResetOrders}
        suppressionPct={metrics.suppressionPct}
        capBreached={metrics.capStatus === "Cap Breached"}
        activePolicyLabel={getPresetLabel(policyConfig.presetId)}
        rejectionThreshold={policyConfig.rejectionThreshold}
        clarificationRequired={policyConfig.requireClarificationBeforeCancel}
        onOpenPolicyDrawer={() => setPolicyDrawerOpen(true)}
      />

      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <KpiStrip metrics={metrics} killSwitchActive={killSwitchActive} />

        <OrderQueueTable
          orders={filteredOrders}
          totalCount={orders.length}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          counts={counts}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          selectedOrderId={selectedOrderId}
          onSelectOrder={(order) => setSelectedOrderId(order.id)}
          onRetryOrder={handleRetryOrder}
          evaluatingOrderId={evaluatingOrderId}
          killSwitchActive={killSwitchActive}
          rejectionThreshold={policyConfig.rejectionThreshold}
          policy={policyConfig}
        />

        <BottomPanels
          auditLog={auditLog}
          metrics={metrics}
          killSwitchActive={killSwitchActive}
          telemetryHistory={telemetryHistory}
          telemetrySnapshot={telemetrySnapshot}
          onOpenTelemetryDrawer={() => setTelemetryDrawerOpen(true)}
        />
      </main>

      <DecisionDrawer
        order={selectedOrder}
        onClose={() => setSelectedOrderId(null)}
        onConfirmOrOverride={handleConfirmOrOverrideOrder}
        onReject={handleRejectOrder}
        onPauseCohort={handlePauseCohort}
        onRetryOrder={handleRetryOrder}
        onOpenPolicyDrawer={() => setPolicyDrawerOpen(true)}
        evaluatingOrderId={evaluatingOrderId}
        killSwitchActive={killSwitchActive}
        suppressionCapPct={suppressionCapPct}
        suppressionPct={metrics.suppressionPct}
        policy={policyConfig}
      />

      <PolicyDrawer
        open={policyDrawerOpen}
        onClose={() => setPolicyDrawerOpen(false)}
        policy={policyConfig}
        onApplyPolicy={handleApplyPolicy}
        pendingCount={metrics.needsReviewCount + metrics.aiRetryCount}
        suppressionCapPct={suppressionCapPct}
        currentSuppressionPct={metrics.suppressionPct}
      />

      <TelemetryDrawer
        open={telemetryDrawerOpen}
        onClose={() => setTelemetryDrawerOpen(false)}
        history={telemetryHistory}
        snapshot={telemetrySnapshot}
        onAdvanceWindow={handleAdvanceTelemetryWindow}
        onInjectDrop={handleInjectSyntheticDrop}
        onResetTelemetry={handleResetTelemetry}
      />

      {/* Lightweight Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 px-4 py-2.5 text-xs font-medium text-white bg-[#0B1F44] border border-slate-700 rounded-md shadow-lg max-w-sm"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
