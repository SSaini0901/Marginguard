import {
  AiErrorCode,
  AiEvaluationResult,
  CodOrder,
  IncomingOrderTemplate,
  PolicyConfig,
  RecommendedAction,
  SignalFactor,
} from "../types";
import {
  computeCaseWeights,
  getPresetLabel,
  normalizeWeights,
} from "./policy";

export function buildSignals(input: IncomingOrderTemplate): SignalFactor[] {
  const addressImpact: SignalFactor["impact"] =
    input.addressCompleteness === "Complete" ? "Positive" : "Risk";

  const buyerImpact: SignalFactor["impact"] =
    input.buyerType === "Repeat" && input.pastRtoCount === 0
      ? "Positive"
      : input.pastRtoCount >= 1
      ? "Risk"
      : "Neutral";

  const signals: SignalFactor[] = [
    {
      id: "pincode-rto",
      label: "Pincode RTO Benchmark",
      value: `${input.pincode} · ${input.pincodeRtoBenchmarkPct}% RTO`,
      impact: input.pincodeRtoBenchmarkPct >= 28 ? "Risk" : input.pincodeRtoBenchmarkPct >= 18 ? "Neutral" : "Positive",
      sourceType: "Public Signal",
      note: "Derived from public Indian D2C logistics lane benchmarks (tier-2/3 COD return spread).",
    },
    {
      id: "buyer-history",
      label: "Buyer Delivery History",
      value:
        input.buyerType === "Repeat"
          ? `Repeat · ${input.pastOrders} delivered, ${input.pastRtoCount} RTO`
          : "New buyer · 0 prior orders",
      impact: buyerImpact,
      sourceType: "Synthetic Assumption",
      note: "Mocked merchant order-graph feature representing customer delivery reliability.",
    },
    {
      id: "address-quality",
      label: "Address Completeness",
      value: input.addressCompleteness,
      impact: addressImpact,
      sourceType: "Public Signal",
      note: "Surface-level checkout address parser (house number, street, landmark check).",
    },
    {
      id: "sku-risk",
      label: "SKU Return Propensity",
      value: `${input.skuCategory} · ${input.skuRiskBand} band`,
      impact: input.skuRiskBand === "High" ? "Risk" : input.skuRiskBand === "Medium" ? "Neutral" : "Positive",
      sourceType: "Public Signal",
      note: "Industry category return benchmarks (electronics/apparel > consumables/repeat essentials).",
    },
    {
      id: "order-amount",
      label: "Order Amount (Cash Ticket)",
      value: `₹${input.valueInr.toLocaleString("en-IN")} COD`,
      impact: input.valueInr >= 3500 || input.valueInr < 500 ? "Risk" : "Neutral",
      sourceType: "Public Signal",
      note:
        input.valueInr >= 3500
          ? "High cash-at-doorstep collection ticket increases refusal propensity."
          : input.valueInr < 500
          ? "Low ticket suffers high reverse-freight drag relative to revenue."
          : "Mid-band COD ticket within typical D2C cash-collection comfort range.",
    },
    {
      id: "order-value-econ",
      label: "Order Value (Margin / Freight)",
      value: `₹${input.estimatedRtoFreightInr} freight vs ${Math.round(input.valueInr * 0.28)} est. margin`,
      impact:
        input.estimatedRtoFreightInr / Math.max(1, input.valueInr * 0.28) >= 0.65
          ? "Risk"
          : input.estimatedRtoFreightInr / Math.max(1, input.valueInr * 0.28) <= 0.35
          ? "Positive"
          : "Neutral",
      sourceType: "Synthetic Assumption",
      note: "Synthetic 28% gross margin assumption compared against ₹180–₹240 two-way RTO freight.",
    },
    {
      id: "recency-velocity",
      label: "Recency & Order Velocity",
      value:
        typeof input.daysSinceLastOrder === "number"
          ? `${input.daysSinceLastOrder}d ago · ${input.recentOrderVelocity24h ?? 1}/24h · ${String(input.checkoutHourIst).padStart(2, "0")}:00 IST`
          : `New · ${input.recentOrderVelocity24h ?? 1}/24h · ${String(input.checkoutHourIst).padStart(2, "0")}:00 IST`,
      impact:
        input.checkoutHourIst < 5 ||
        input.checkoutHourIst >= 23 ||
        (input.recentOrderVelocity24h ?? 1) >= 3
          ? "Risk"
          : typeof input.daysSinceLastOrder === "number" && input.daysSinceLastOrder <= 45
          ? "Positive"
          : "Neutral",
      sourceType: "Synthetic Assumption",
      note: "Temporal checkout signal combining buyer recency, 24h velocity, and IST checkout hour.",
    },
    {
      id: "miscellaneous-session",
      label: "Miscellaneous Signals",
      value: input.miscSignalsNote || (input.deviceMismatch ? "IP mismatch · Session anomaly" : "Matched IP · Verified phone"),
      impact: input.deviceMismatch ? "Risk" : "Positive",
      sourceType: "Synthetic Assumption",
      note: "Auxiliary behavioral checks (IP/device region match, phone verification, promo/note hygiene).",
    },
  ];

  if (input.staticRuleBlocked) {
    signals.unshift({
      id: "static-block",
      label: "Static Magic Checkout Rule",
      value: "Blocked COD by pincode",
      impact: "Risk",
      sourceType: "Synthetic Assumption",
      note: "Legacy binary pincode denylist rule flagged for AI context review.",
    });
  }

  return signals;
}

export async function evaluateOrderWithAI(
  orderLike: IncomingOrderTemplate & { orderId: string },
  policy: PolicyConfig,
  suppressionCapPct: number,
  currentSuppressionPct: number
): Promise<AiEvaluationResult> {
  const caseWeightResult = computeCaseWeights(orderLike, policy);
  const normalizedWeights = normalizeWeights(policy.weights);
  const activeParameters = caseWeightResult.adjustments.map((adj) => {
    const paramMeta = policy.parameters?.find((p) => p.id === adj.key);
    return {
      key: adj.key,
      label: adj.label,
      description: paramMeta?.description || adj.label,
      basePct: adj.basePct,
      effectivePct: adj.effectivePct,
      deltaPct: adj.deltaPct,
      reason: adj.reason,
    };
  });

  const controller = new AbortController();
  const clientTimeout = setTimeout(() => controller.abort(), 27000);

  try {
    const response = await fetch("/api/score-order", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        orderId: orderLike.orderId,
        city: orderLike.city,
        state: orderLike.state,
        pincode: orderLike.pincode,
        valueInr: orderLike.valueInr,
        buyerType: orderLike.buyerType,
        pastOrders: orderLike.pastOrders,
        pastRtoCount: orderLike.pastRtoCount,
        skuName: orderLike.skuName,
        skuCategory: orderLike.skuCategory,
        skuRiskBand: orderLike.skuRiskBand,
        pincodeRtoBenchmarkPct: orderLike.pincodeRtoBenchmarkPct,
        staticRuleBlocked: orderLike.staticRuleBlocked,
        addressCompleteness: orderLike.addressCompleteness,
        deviceMismatch: orderLike.deviceMismatch,
        checkoutHourIst: orderLike.checkoutHourIst,
        daysSinceLastOrder: orderLike.daysSinceLastOrder,
        recentOrderVelocity24h: orderLike.recentOrderVelocity24h ?? 1,
        miscSignalsNote:
          orderLike.miscSignalsNote ||
          (orderLike.deviceMismatch ? "IP mismatch · Session anomaly" : "Matched IP · Verified phone"),
        estimatedRtoFreightInr: orderLike.estimatedRtoFreightInr,
        suppressionCapPct,
        currentSuppressionPct,
        policy: {
          presetLabel: getPresetLabel(policy.presetId),
          weights: normalizedWeights,
          autoAdaptPerOrder: caseWeightResult.autoAdapted,
          activeParameters,
          weightageNotes: caseWeightResult.notes,
          rejectionThreshold: policy.rejectionThreshold,
          requireClarificationBeforeCancel: policy.requireClarificationBeforeCancel,
        },
      }),
    });

    clearTimeout(clientTimeout);
    const payload = (await response.json()) as {
      ok?: boolean;
      model?: string;
      errorCode?: AiErrorCode;
      message?: string;
      result?: {
        recommendedAction: RecommendedAction;
        confidencePct: number;
        riskScore: number;
        baselineRtoPct: number;
        projectedRtoPct: number;
        falseDeclineSave: boolean;
        signalSummary: string;
        rationale: string;
        riskTradeOffs: string[];
        whyNotAutoRejected?: string;
        weightageNotes?: string[];
      };
    };

    if (!response.ok || !payload.ok || !payload.result) {
      let code: AiErrorCode = payload.errorCode || "UPSTREAM_ERROR";
      if (response.status === 429) code = "HTTP_429";
      else if (response.status === 504) code = "TIMEOUT";
      else if (response.status === 503 && !payload.errorCode) code = "NO_API_KEY";

      return {
        ok: false,
        errorCode: code,
        errorMessage:
          payload.message || "AI Retry Required: Gemini API call failed without a decision.",
      };
    }

    const aiWeightNotes =
      Array.isArray(payload.result.weightageNotes) && payload.result.weightageNotes.length > 0
        ? payload.result.weightageNotes
        : caseWeightResult.notes;

    return {
      ok: true,
      model: payload.model || "gemini-helium",
      recommendedAction: payload.result.recommendedAction,
      confidencePct: payload.result.confidencePct,
      riskScore: payload.result.riskScore,
      baselineRtoPct: payload.result.baselineRtoPct,
      projectedRtoPct: payload.result.projectedRtoPct,
      falseDeclineSave: payload.result.falseDeclineSave,
      signalSummary: payload.result.signalSummary,
      rationale: payload.result.rationale,
      riskTradeOffs: Array.isArray(payload.result.riskTradeOffs)
        ? payload.result.riskTradeOffs
        : [],
      whyNotAutoRejected: payload.result.whyNotAutoRejected,
      effectiveWeights: caseWeightResult.effectiveWeights,
      weightageNotes: aiWeightNotes,
    };
  } catch (err: unknown) {
    clearTimeout(clientTimeout);
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      errorCode: isAbort ? "TIMEOUT" : "NETWORK_ERROR",
      errorMessage: isAbort
        ? "AI Retry Required: Request timed out waiting for Gemini AI Evaluator."
        : "AI Retry Required: Network error reaching Gemini AI Evaluator.",
    };
  }
}

export function createUnscoredOrder(
  orderId: string,
  template: IncomingOrderTemplate,
  createdAt = new Date().toISOString()
): CodOrder {
  return {
    id: orderId,
    customerName: template.customerName,
    customerPhoneMasked: template.customerPhoneMasked,
    paymentMode: template.paymentMode,
    items: template.items,
    deliveryAddress: template.deliveryAddress,
    city: template.city,
    state: template.state,
    pincode: template.pincode,
    cohort: template.cohort,
    valueInr: template.valueInr,
    buyerType: template.buyerType,
    pastOrders: template.pastOrders,
    pastRtoCount: template.pastRtoCount,
    skuName: template.skuName,
    skuCategory: template.skuCategory,
    skuRiskBand: template.skuRiskBand,
    pincodeRtoBenchmarkPct: template.pincodeRtoBenchmarkPct,
    staticRuleBlocked: template.staticRuleBlocked,
    addressCompleteness: template.addressCompleteness,
    deviceMismatch: template.deviceMismatch,
    checkoutHourIst: template.checkoutHourIst,
    daysSinceLastOrder: template.daysSinceLastOrder,
    recentOrderVelocity24h: template.recentOrderVelocity24h ?? 1,
    miscSignalsNote:
      template.miscSignalsNote ||
      (template.deviceMismatch ? "IP mismatch · Session anomaly" : "Matched IP · Verified phone"),
    estimatedRtoFreightInr: template.estimatedRtoFreightInr,
    baselineRtoPct: template.pincodeRtoBenchmarkPct,
    projectedRtoPct: template.pincodeRtoBenchmarkPct,
    signalSummary: "Queued for AI Evaluator",
    signals: buildSignals(template),
    incentiveInr: 0,
    status: "AI Retry",
    fulfillmentStatus: "PRE_DISPATCH",
    falseDeclineSave: false,
    rationale: "Waiting for Gemini AI Evaluator response.",
    scoringSource: "AI Retry Required",
    isEvaluating: true,
    createdAt,
    updatedAt: createdAt,
  };
}

export const AUTO_APPROVE_CONFIDENCE_MIN = 88;

export function applyAiResultToOrder(
  order: CodOrder,
  result: AiEvaluationResult,
  killSwitchActive: boolean
): CodOrder {
  const nowIso = new Date().toISOString();

  if (order.fulfillmentStatus === "DISPATCHED") {
    return {
      ...order,
      isEvaluating: false,
      updatedAt: nowIso,
    };
  }

  if (!result.ok) {
    return {
      ...order,
      isEvaluating: false,
      status: "AI Retry",
      scoringSource: "AI Retry Required",
      aiErrorCode: result.errorCode,
      aiErrorMessage: result.errorMessage,
      signalSummary: "AI Retry Required",
      rationale: result.errorMessage,
      updatedAt: nowIso,
    };
  }

  const isNudge = result.recommendedAction === "₹75 UPI Nudge";
  const effectiveAction: RecommendedAction = killSwitchActive
    ? "Approve COD"
    : result.recommendedAction;

  const qualifiesForAutoApprove =
    !killSwitchActive &&
    result.confidencePct >= AUTO_APPROVE_CONFIDENCE_MIN &&
    (result.recommendedAction === "Approve COD" || result.recommendedAction === "₹75 UPI Nudge");

  const nextStatus: CodOrder["status"] = killSwitchActive
    ? "Rolled Back"
    : qualifiesForAutoApprove
    ? "Auto-Approved / Nudge Sent"
    : "Needs Review";

  return {
    ...order,
    isEvaluating: false,
    previousStatus: order.status,
    status: nextStatus,
    scoringSource: "AI Evaluator",
    aiErrorCode: undefined,
    aiErrorMessage: undefined,
    recommendedAction: result.recommendedAction,
    effectiveAction,
    incentiveInr: isNudge && !killSwitchActive ? 75 : 0,
    confidencePct: result.confidencePct,
    riskScore: result.riskScore,
    baselineRtoPct: result.baselineRtoPct,
    projectedRtoPct: result.projectedRtoPct,
    falseDeclineSave: result.falseDeclineSave,
    signalSummary: killSwitchActive
      ? "Kill-switch active · Standard COD"
      : result.signalSummary,
    rationale: killSwitchActive
      ? `${result.rationale} (Frozen because Kill-Switch reverted checkout to Standard Magic Checkout.)`
      : result.rationale,
    riskTradeOffs: result.riskTradeOffs,
    whyNotAutoRejected: result.whyNotAutoRejected,
    effectiveWeights: result.effectiveWeights,
    weightageNotes: result.weightageNotes,
    updatedAt: nowIso,
  };
}
