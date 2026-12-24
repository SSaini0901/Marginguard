import {
  CaseWeightAdjustment,
  CustomParameter,
  IncomingOrderTemplate,
  PolicyConfig,
  PolicyPresetId,
  PolicyWeights,
  RejectionReasonCode,
} from "../types";

export interface PolicyPreset {
  id: Exclude<PolicyPresetId, "custom">;
  label: string;
  subtitle: string;
  weights: PolicyWeights;
  rejectionThreshold: number;
  requireClarificationBeforeCancel: boolean;
}

export interface WeightFieldMeta {
  key: keyof PolicyWeights;
  label: string;
  helper: string;
  rationale: string;
}

export const WEIGHT_FIELDS: WeightFieldMeta[] = [
  {
    key: "buyerHistory",
    label: "Buyer History",
    helper: "Past delivered orders, prior RTO count, and repeat reliability",
    rationale: "Strongest predictor of delivery intent; rescues loyal repeat buyers from noisy pincode blocks.",
  },
  {
    key: "addressIntegrity",
    label: "Address Integrity",
    helper: "Flat/house number, landmark presence, and pincode RTO benchmark",
    rationale: "Directly impacts first-attempt courier reachability and reduces address-not-found RTOs.",
  },
  {
    key: "skuReturnRisk",
    label: "SKU Return Risk",
    helper: "Category return propensity (electronics/footwear/apparel vs essentials)",
    rationale: "Captures sizing, remorse, and impulse-return spread before cash collection happens.",
  },
  {
    key: "orderAmount",
    label: "Order Amount",
    helper: "Raw COD cash-at-doorstep ticket band (₹ micro-order vs ₹3,500+ cash risk)",
    rationale: "Large cash tickets raise doorstep refusal risk; micro-orders suffer disproportionate freight drag.",
  },
  {
    key: "orderValue",
    label: "Order Value",
    helper: "Basket margin economics, bundle density, and ₹180–₹240 freight-to-margin ratio",
    rationale: "Balances expected reverse freight cost against gross margin dollars worth protecting.",
  },
  {
    key: "recency",
    label: "Recency",
    helper: "Days since last order, 24h order velocity, and checkout hour (IST)",
    rationale: "Flags dormant accounts, burst/duplicate velocity, and late-night impulse COD checkouts.",
  },
  {
    key: "miscellaneous",
    label: "Miscellaneous",
    helper: "Device/IP cross-state mismatch, coupon abuse, phone/note quality signals",
    rationale: "Captures subtle session anomalies without overpowering core fulfillment predictors.",
  },
];

export const POLICY_PRESETS: PolicyPreset[] = [
  {
    id: "normal",
    label: "Normal Week",
    subtitle: "Balanced 7-factor RTO protection & repeat-buyer rescue",
    weights: {
      buyerHistory: 24,
      addressIntegrity: 20,
      skuReturnRisk: 18,
      orderAmount: 12,
      orderValue: 10,
      recency: 9,
      miscellaneous: 7,
    },
    rejectionThreshold: 72,
    requireClarificationBeforeCancel: true,
  },
  {
    id: "flash_sale",
    label: "Flash Sale Spike",
    subtitle: "Elevated address, recency velocity, amount & session checks",
    weights: {
      buyerHistory: 16,
      addressIntegrity: 22,
      skuReturnRisk: 14,
      orderAmount: 15,
      orderValue: 8,
      recency: 15,
      miscellaneous: 10,
    },
    rejectionThreshold: 64,
    requireClarificationBeforeCancel: true,
  },
  {
    id: "high_margin",
    label: "High-Margin SKU",
    subtitle: "Protect conversion & LTV using higher buyer/value weight",
    weights: {
      buyerHistory: 28,
      addressIntegrity: 18,
      skuReturnRisk: 14,
      orderAmount: 10,
      orderValue: 14,
      recency: 10,
      miscellaneous: 6,
    },
    rejectionThreshold: 80,
    requireClarificationBeforeCancel: true,
  },
  {
    id: "low_margin",
    label: "Low-Margin SKU",
    subtitle: "Tighter SKU return, amount & reverse-freight sensitivity",
    weights: {
      buyerHistory: 18,
      addressIntegrity: 20,
      skuReturnRisk: 24,
      orderAmount: 14,
      orderValue: 12,
      recency: 6,
      miscellaneous: 6,
    },
    rejectionThreshold: 58,
    requireClarificationBeforeCancel: false,
  },
];

export function buildCoreParameters(weights: PolicyWeights): CustomParameter[] {
  return WEIGHT_FIELDS.map((field) => ({
    id: field.key,
    label: field.label,
    description: field.helper,
    baseWeight: weights[field.key],
    enabled: true,
    isCustom: false,
  }));
}

export const DEFAULT_POLICY_CONFIG: PolicyConfig = {
  presetId: "normal",
  weights: { ...POLICY_PRESETS[0].weights },
  parameters: buildCoreParameters(POLICY_PRESETS[0].weights),
  autoAdaptPerOrder: true,
  rejectionThreshold: POLICY_PRESETS[0].rejectionThreshold,
  requireClarificationBeforeCancel: POLICY_PRESETS[0].requireClarificationBeforeCancel,
};

export const REJECTION_REASON_CODES: Array<{
  code: RejectionReasonCode;
  label: string;
}> = [
  { code: "HIGH_RTO_HISTORY", label: "High prior RTO history" },
  { code: "UNVERIFIED_ADDRESS", label: "Unverified / incomplete address" },
  { code: "DEVICE_IP_MISMATCH", label: "Device / IP cross-state mismatch" },
  { code: "SUSPECTED_FRAUD", label: "Suspected duplicate / fraud velocity" },
  { code: "HIGH_RISK_SKU_COD", label: "High-risk SKU exceeds COD appetite" },
  { code: "CUSTOMER_REQUESTED", label: "Customer requested cancellation" },
  { code: "MERCHANT_MANUAL_REVIEW", label: "Manual merchant ops override" },
];

export function getPresetLabel(presetId: PolicyPresetId): string {
  const match = POLICY_PRESETS.find((p) => p.id === presetId);
  return match ? match.label : "Custom Weights";
}

export function hydratePolicyWeights(raw?: Partial<PolicyWeights>): PolicyWeights {
  const defaults = POLICY_PRESETS[0].weights;
  return {
    addressIntegrity: typeof raw?.addressIntegrity === "number" ? raw.addressIntegrity : defaults.addressIntegrity,
    buyerHistory: typeof raw?.buyerHistory === "number" ? raw.buyerHistory : defaults.buyerHistory,
    skuReturnRisk: typeof raw?.skuReturnRisk === "number" ? raw.skuReturnRisk : defaults.skuReturnRisk,
    orderValue: typeof raw?.orderValue === "number" ? raw.orderValue : defaults.orderValue,
    orderAmount: typeof raw?.orderAmount === "number" ? raw.orderAmount : defaults.orderAmount,
    recency: typeof raw?.recency === "number" ? raw.recency : defaults.recency,
    miscellaneous: typeof raw?.miscellaneous === "number" ? raw.miscellaneous : defaults.miscellaneous,
  };
}

export function hydratePolicyConfig(raw?: Partial<PolicyConfig>): PolicyConfig {
  const hydratedWeights = hydratePolicyWeights(raw?.weights);
  const presetId: PolicyPresetId = raw?.presetId || "normal";
  const autoAdaptPerOrder = typeof raw?.autoAdaptPerOrder === "boolean" ? raw.autoAdaptPerOrder : true;

  let parameters: CustomParameter[];
  if (Array.isArray(raw?.parameters) && raw.parameters.length > 0) {
    const existingById = new Map(raw.parameters.map((p) => [p.id, p]));
    const core = WEIGHT_FIELDS.map((field) => {
      const saved = existingById.get(field.key);
      return {
        id: field.key,
        label: field.label,
        description: field.helper,
        baseWeight: typeof saved?.baseWeight === "number" ? saved.baseWeight : hydratedWeights[field.key],
        enabled: typeof saved?.enabled === "boolean" ? saved.enabled : true,
        isCustom: false,
      };
    });
    const custom = raw.parameters
      .filter((p) => p.isCustom && typeof p.id === "string" && p.label.trim().length > 0)
      .map((p) => ({
        ...p,
        baseWeight: Math.max(0, Math.min(50, Math.round(Number(p.baseWeight) || 0))),
        enabled: Boolean(p.enabled),
        isCustom: true,
      }));
    parameters = [...core, ...custom];
  } else {
    parameters = buildCoreParameters(hydratedWeights);
  }

  return {
    presetId,
    weights: syncWeightsFromParameters(parameters, hydratedWeights),
    parameters,
    autoAdaptPerOrder,
    rejectionThreshold:
      typeof raw?.rejectionThreshold === "number" ? raw.rejectionThreshold : DEFAULT_POLICY_CONFIG.rejectionThreshold,
    requireClarificationBeforeCancel:
      typeof raw?.requireClarificationBeforeCancel === "boolean"
        ? raw.requireClarificationBeforeCancel
        : DEFAULT_POLICY_CONFIG.requireClarificationBeforeCancel,
  };
}

export function syncWeightsFromParameters(
  parameters: CustomParameter[],
  fallback?: PolicyWeights
): PolicyWeights {
  const base = fallback ? { ...fallback } : { ...POLICY_PRESETS[0].weights };
  for (const field of WEIGHT_FIELDS) {
    const match = parameters.find((p) => p.id === field.key);
    if (match) {
      base[field.key] = match.enabled ? Math.max(0, match.baseWeight) : 0;
    }
  }
  return base;
}

/**
 * Largest-remainder (Hamilton) normalization over any numeric record so values
 * ALWAYS sum to exact 100% with zero rounding drift.
 */
export function normalizeRecordTo100(raw: Record<string, number>): Record<string, number> {
  const entries = Object.entries(raw);
  if (entries.length === 0) return {};

  const safe = entries.map(([k, v]) => [k, Math.max(0, Number(v) || 0)] as const);
  const sum = safe.reduce((acc, [, v]) => acc + v, 0);

  if (sum <= 0) {
    const base = Math.floor(100 / safe.length);
    let rem = 100 - base * safe.length;
    const out: Record<string, number> = {};
    for (const [k] of safe) {
      out[k] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem -= 1;
    }
    return out;
  }

  const exact = safe.map(([k, v]) => ({ k, exact: (v / sum) * 100 }));
  const floors = exact.map((item) => ({
    k: item.k,
    floor: Math.floor(item.exact),
    frac: item.exact - Math.floor(item.exact),
  }));

  let remainder = 100 - floors.reduce((acc, item) => acc + item.floor, 0);
  const byFrac = [...floors].sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < byFrac.length && remainder > 0; i += 1) {
    byFrac[i].floor += 1;
    remainder -= 1;
  }

  const out: Record<string, number> = {};
  for (const item of floors) {
    out[item.k] = item.floor;
  }
  return out;
}

export function normalizeParameterMap(parameters: CustomParameter[]): Record<string, number> {
  const enabled = parameters.filter((p) => p.enabled);
  const raw: Record<string, number> = {};
  for (const p of enabled) {
    raw[p.id] = Math.max(0, Number(p.baseWeight) || 0);
  }
  const normalizedEnabled = normalizeRecordTo100(raw);
  const full: Record<string, number> = {};
  for (const p of parameters) {
    full[p.id] = p.enabled ? normalizedEnabled[p.id] ?? 0 : 0;
  }
  return full;
}

export function normalizeWeights(weights: Partial<PolicyWeights>): PolicyWeights {
  const hydrated = hydratePolicyWeights(weights);
  const norm = normalizeRecordTo100({
    buyerHistory: hydrated.buyerHistory,
    addressIntegrity: hydrated.addressIntegrity,
    skuReturnRisk: hydrated.skuReturnRisk,
    orderAmount: hydrated.orderAmount,
    orderValue: hydrated.orderValue,
    recency: hydrated.recency,
    miscellaneous: hydrated.miscellaneous,
  });
  return {
    buyerHistory: norm.buyerHistory ?? 0,
    addressIntegrity: norm.addressIntegrity ?? 0,
    skuReturnRisk: norm.skuReturnRisk ?? 0,
    orderAmount: norm.orderAmount ?? 0,
    orderValue: norm.orderValue ?? 0,
    recency: norm.recency ?? 0,
    miscellaneous: norm.miscellaneous ?? 0,
  };
}

export type CaseOrderSignals = Pick<
  IncomingOrderTemplate,
  | "valueInr"
  | "buyerType"
  | "pastOrders"
  | "pastRtoCount"
  | "skuCategory"
  | "skuRiskBand"
  | "pincodeRtoBenchmarkPct"
  | "staticRuleBlocked"
  | "addressCompleteness"
  | "deviceMismatch"
  | "checkoutHourIst"
  | "estimatedRtoFreightInr"
  | "daysSinceLastOrder"
  | "recentOrderVelocity24h"
  | "miscSignalsNote"
>;

export interface CaseWeightResult {
  autoAdapted: boolean;
  normalizedBase: Record<string, number>;
  effectiveWeights: Record<string, number>;
  adjustments: CaseWeightAdjustment[];
  notes: string[];
  topFactor: { label: string; pct: number } | null;
}

/**
 * Dynamically adapts enabled parameter priorities per order based on item/SKU,
 * area/lane, value/amount, margin-to-freight ratio, sales context, recency,
 * buyer history, and session anomalies.
 * Note: This ONLY shifts priority weights (summing to 100%) — the actual COD
 * action/score still comes strictly from the Gemini AI Evaluator.
 */
export function computeCaseWeights(
  order: CaseOrderSignals,
  policy: PolicyConfig
): CaseWeightResult {
  const parameters =
    policy.parameters && policy.parameters.length > 0
      ? policy.parameters
      : buildCoreParameters(hydratePolicyWeights(policy.weights));

  const enabled = parameters.filter((p) => p.enabled);
  const normalizedBase = normalizeParameterMap(parameters);
  const autoAdapted = policy.autoAdaptPerOrder !== false;

  if (!autoAdapted || enabled.length === 0) {
    const adjustments: CaseWeightAdjustment[] = enabled.map((p) => ({
      key: p.id,
      label: p.label,
      basePct: normalizedBase[p.id] ?? 0,
      effectivePct: normalizedBase[p.id] ?? 0,
      deltaPct: 0,
    }));
    const sorted = [...adjustments].sort((a, b) => b.effectivePct - a.effectivePct);
    return {
      autoAdapted: false,
      normalizedBase,
      effectiveWeights: normalizedBase,
      adjustments,
      notes: ["Auto-Adapt is OFF: using fixed global policy weights for every order."],
      topFactor: sorted[0] ? { label: sorted[0].label, pct: sorted[0].effectivePct } : null,
    };
  }

  // Start from raw base weights of enabled parameters
  const multipliers: Record<string, number> = {};
  const reasonsByKey: Record<string, string[]> = {};
  const notes: string[] = [];

  for (const p of enabled) {
    multipliers[p.id] = 1.0;
    reasonsByKey[p.id] = [];
  }

  const boost = (key: string, factor: number, reason: string) => {
    if (!(key in multipliers)) return;
    multipliers[key] *= factor;
    reasonsByKey[key].push(reason);
  };

  // 1. Item / SKU return risk
  if (order.skuRiskBand === "High") {
    boost("skuReturnRisk", 1.38, `High-risk SKU (${order.skuCategory})`);
    notes.push(`Item: High-risk ${order.skuCategory} SKU increased SKU Return Risk priority.`);
  } else if (order.skuRiskBand === "Low") {
    boost("skuReturnRisk", 0.78, `Low-risk ${order.skuCategory} SKU`);
  }

  // 2. Area / Pincode RTO benchmark & Address completeness
  if (order.addressCompleteness !== "Complete") {
    boost("addressIntegrity", 1.42, `${order.addressCompleteness} address`);
    notes.push(`Area/Address: ${order.addressCompleteness} raised Address Integrity weight.`);
  } else if (order.pincodeRtoBenchmarkPct >= 28) {
    boost("addressIntegrity", 1.2, `${order.pincodeRtoBenchmarkPct}% high-RTO lane`);
    notes.push(`Area: ${order.pincodeRtoBenchmarkPct}% pincode RTO benchmark raised lane scrutiny.`);
  } else if (order.pincodeRtoBenchmarkPct <= 14) {
    boost("addressIntegrity", 0.76, `Clean Tier-1 lane (${order.pincodeRtoBenchmarkPct}% RTO)`);
  }

  // 3. Buyer History & Static-Rule False-Decline Context
  if (order.buyerType === "Repeat" && order.pastOrders >= 3 && order.pastRtoCount === 0) {
    boost("buyerHistory", 1.35, `${order.pastOrders} clean repeat orders`);
    if (order.staticRuleBlocked) {
      boost("buyerHistory", 1.15, "Overrides static pincode block");
      notes.push(`History: Proven repeat buyer (${order.pastOrders} deliv, 0 RTO) amplified to evaluate false-decline rescue.`);
    } else {
      notes.push(`History: ${order.pastOrders} clean deliveries boosted Buyer History weight.`);
    }
  } else if (order.pastRtoCount >= 1) {
    boost("buyerHistory", 1.4, `${order.pastRtoCount} prior RTO(s)`);
    notes.push(`History: Prior RTO history raised Buyer History priority.`);
  } else if (order.buyerType === "New") {
    boost("buyerHistory", 0.72, "New buyer (limited history)");
  }

  // 4. Amount (raw cash-at-doorstep ticket)
  if (order.valueInr >= 3500) {
    boost("orderAmount", 1.48, `High COD ticket (₹${order.valueInr.toLocaleString("en-IN")})`);
    notes.push(`Amount: High ₹${order.valueInr.toLocaleString("en-IN")} cash-at-doorstep ticket raised Order Amount weight.`);
  } else if (order.valueInr < 700) {
    boost("orderAmount", 1.25, "Micro-order freight drag");
  }

  // 5. Value / Margin-to-Freight economics (28% est. margin assumption)
  const estMarginInr = Math.max(1, order.valueInr * 0.28);
  const freightToMargin = order.estimatedRtoFreightInr / estMarginInr;
  if (freightToMargin >= 0.5) {
    boost("orderValue", 1.38, `Tight freight/margin (${Math.round(freightToMargin * 100)}%)`);
    notes.push(`Margin: Reverse freight (₹${order.estimatedRtoFreightInr}) consumes ${Math.round(freightToMargin * 100)}% of est. margin — Order Value elevated.`);
  } else if (freightToMargin <= 0.22) {
    boost("orderValue", 1.15, `Strong margin cushion (${Math.round(freightToMargin * 100)}% freight/margin)`);
  }

  // 6. Recency & Velocity / Checkout Hour
  const velocity = order.recentOrderVelocity24h ?? 1;
  if (order.checkoutHourIst < 5 || order.checkoutHourIst >= 23) {
    boost("recency", 1.4, `Late-night checkout (${order.checkoutHourIst}:00 IST)`);
    notes.push(`Recency: Late-night checkout (${order.checkoutHourIst}:00 IST) lifted temporal risk weight.`);
  }
  if (velocity >= 2) {
    boost("recency", 1.25 + Math.min(0.35, (velocity - 2) * 0.2), `${velocity} orders in 24h`);
    notes.push(`Velocity: ${velocity} orders in 24h increased Recency priority.`);
  }

  // 7. Miscellaneous / Device / IP & Custom Signals
  if (order.deviceMismatch) {
    boost("miscellaneous", 1.65, "Cross-state device/IP mismatch");
    notes.push(`Misc: Cross-state IP/device mismatch sharply lifted Miscellaneous weight.`);
  }
  if (order.miscSignalsNote && /promo|coupon|unverified/i.test(order.miscSignalsNote)) {
    boost("miscellaneous", 1.2, "Promo/note hygiene flag");
  }

  // 8. Sales context note (preset already shifts base, noted for transparency)
  if (policy.presetId === "flash_sale") {
    notes.push("Sales mode: Flash Sale Spike base weights already elevate Recency & Miscellaneous.");
  } else if (policy.presetId === "low_margin") {
    notes.push("Margin mode: Low-Margin base weights already elevate SKU Return Risk & Amount.");
  } else if (policy.presetId === "high_margin") {
    notes.push("Margin mode: High-Margin base weights already prioritize Buyer History & Value.");
  }

  const adaptedRaw: Record<string, number> = {};
  for (const p of enabled) {
    const baseVal = Math.max(0, Number(p.baseWeight) || 0);
    adaptedRaw[p.id] = baseVal * (multipliers[p.id] ?? 1);
  }

  const effectiveWeights = normalizeRecordTo100(adaptedRaw);
  const adjustments: CaseWeightAdjustment[] = enabled.map((p) => {
    const basePct = normalizedBase[p.id] ?? 0;
    const effectivePct = effectiveWeights[p.id] ?? 0;
    return {
      key: p.id,
      label: p.label,
      basePct,
      effectivePct,
      deltaPct: effectivePct - basePct,
      reason: reasonsByKey[p.id][0],
    };
  });

  const sorted = [...adjustments].sort((a, b) => b.effectivePct - a.effectivePct);

  return {
    autoAdapted: true,
    normalizedBase,
    effectiveWeights,
    adjustments,
    notes:
      notes.length > 0
        ? notes
        : ["Balanced order signals: weights closely follow your active policy baseline."],
    topFactor: sorted[0] ? { label: sorted[0].label, pct: sorted[0].effectivePct } : null,
  };
}

export const WEIGHTAGE_LOGIC_SUMMARY = [
  "Case-Specific Adaptation (ON by default): Base weights adapt per order from item/SKU risk, area/pincode lane, amount ticket, freight-to-margin ratio, recency/velocity, sales mode, and session anomalies.",
  "Flexible Parameters: Toggle any core or custom parameter ON/OFF, adjust raw weights (0–50), or add custom business signals — disabled factors drop to 0% and active shares always re-normalize to exact 100%.",
  "AI Holistic Evaluation: Each order's adapted weights and enabled parameter descriptions are passed to the Gemini AI Evaluator to weigh trade-offs flexibly (no fixed if/then block rules).",
];
