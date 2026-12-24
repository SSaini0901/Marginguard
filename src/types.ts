export type RecommendedAction =
  | "Approve COD"
  | "₹75 UPI Nudge"
  | "Hold for Address Confirm"
  | "Disable COD";

export type FulfillmentStatus = "PRE_DISPATCH" | "DISPATCHED";

export type OrderStatus =
  | "Needs Review"
  | "AI Retry"
  | "Auto-Approved / Nudge Sent"
  | "Dispatched (Locked)"
  | "Overridden"
  | "Rejected / Cancelled"
  | "Rolled Back";

export type BuyerType = "New" | "Repeat";

export type SignalSourceType = "Public Signal" | "Synthetic Assumption";

export type AiErrorCode =
  | "NO_API_KEY"
  | "HTTP_429"
  | "TIMEOUT"
  | "UPSTREAM_ERROR"
  | "EMPTY_RESPONSE"
  | "INVALID_MODEL_OUTPUT"
  | "INVALID_PAYLOAD"
  | "NETWORK_ERROR";

export type PolicyPresetId = "normal" | "flash_sale" | "high_margin" | "low_margin" | "custom";

export interface PolicyWeights {
  addressIntegrity: number;
  buyerHistory: number;
  skuReturnRisk: number;
  orderValue: number;
  orderAmount: number;
  recency: number;
  miscellaneous: number;
}

export interface CustomParameter {
  id: string;
  label: string;
  description: string;
  baseWeight: number;
  enabled: boolean;
  isCustom?: boolean;
}

export interface PolicyConfig {
  presetId: PolicyPresetId;
  weights: PolicyWeights;
  parameters?: CustomParameter[];
  autoAdaptPerOrder?: boolean;
  rejectionThreshold: number; // 40–95 guidance passed to AI Evaluator
  requireClarificationBeforeCancel: boolean;
}

export interface CaseWeightAdjustment {
  key: string;
  label: string;
  basePct: number;
  effectivePct: number;
  deltaPct: number;
  reason?: string;
}

export type RejectionReasonCode =
  | "HIGH_RTO_HISTORY"
  | "UNVERIFIED_ADDRESS"
  | "DEVICE_IP_MISMATCH"
  | "SUSPECTED_FRAUD"
  | "HIGH_RISK_SKU_COD"
  | "CUSTOMER_REQUESTED"
  | "MERCHANT_MANUAL_REVIEW";

export interface SignalFactor {
  id: string;
  label: string;
  value: string;
  impact: "Positive" | "Neutral" | "Risk";
  sourceType: SignalSourceType;
  note: string;
}

export interface OrderItem {
  name: string;
  qty: number;
  unitPriceInr: number;
}

export interface DeliveryAddress {
  houseFlat: string;
  street: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
}

export interface CodOrder {
  id: string;
  customerName: string;
  customerPhoneMasked: string;
  paymentMode: "COD" | "Prepaid";
  items: OrderItem[];
  deliveryAddress: DeliveryAddress;
  city: string;
  state: string;
  pincode: string;
  cohort: string;
  valueInr: number;
  buyerType: BuyerType;
  pastOrders: number;
  pastRtoCount: number;
  skuName: string;
  skuCategory: string;
  skuRiskBand: "Low" | "Medium" | "High";
  pincodeRtoBenchmarkPct: number;
  staticRuleBlocked: boolean;
  addressCompleteness: "Complete" | "Partial" | "Missing Landmark";
  deviceMismatch: boolean;
  checkoutHourIst: number;
  daysSinceLastOrder?: number;
  recentOrderVelocity24h?: number;
  miscSignalsNote?: string;
  estimatedRtoFreightInr: number; // Strictly ₹180–₹240
  baselineRtoPct: number;
  projectedRtoPct: number;
  riskScore?: number; // Returned by AI Evaluator (0–100)
  riskTradeOffs?: string[];
  whyNotAutoRejected?: string;
  effectiveWeights?: Record<string, number>;
  weightageNotes?: string[];
  signalSummary: string;
  signals: SignalFactor[];
  recommendedAction?: RecommendedAction;
  effectiveAction?: RecommendedAction;
  incentiveInr: number;
  confidencePct?: number;
  status: OrderStatus;
  previousStatus?: OrderStatus;
  fulfillmentStatus: FulfillmentStatus;
  dispatchedAt?: string;
  falseDeclineSave: boolean;
  rationale: string;
  scoringSource: "AI Evaluator" | "AI Retry Required";
  aiErrorCode?: AiErrorCode;
  aiErrorMessage?: string;
  isEvaluating?: boolean;
  merchantNote?: string;
  rejectionReasonCode?: RejectionReasonCode;
  rejectionReasonLabel?: string;
  createdAt: string;
  updatedAt: string;
  cohortPaused?: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  target: string; // Order ID or Cohort
  targetType: "Order" | "Cohort" | "Guardrail" | "Kill-Switch" | "AI Evaluator" | "Policy";
  actor: "Merchant Ops" | "AI Evaluator" | "Guardrail Engine" | "Kill-Switch";
  previousState: string;
  newState: string;
  reason: string;
}

export interface KpiMetrics {
  totalGmvInr: number;
  suppressedGmvInr: number;
  suppressionPct: number;
  suppressionCapPct: number;
  capStatus: "Within Cap" | "Near Limit" | "Cap Breached";
  avoidedRtoFreightInr: number;
  nudgeIncentivesInr: number;
  suppressedMarginLossInr: number;
  netMarginSavedInr: number;
  baselineAvgRtoPct: number;
  projectedAvgRtoPct: number;
  projectedRtoAvoidedPct: number;
  falseDeclineSavesCount: number;
  needsReviewCount: number;
  aiRetryCount: number;
  autoApprovedCount: number;
  dispatchedLockedCount: number;
  overriddenCount: number;
  rejectedCount: number;
  rolledBackCount: number;
}

export interface IncomingOrderTemplate {
  customerName: string;
  customerPhoneMasked: string;
  paymentMode: "COD" | "Prepaid";
  items: OrderItem[];
  deliveryAddress: DeliveryAddress;
  city: string;
  state: string;
  pincode: string;
  cohort: string;
  valueInr: number;
  buyerType: BuyerType;
  pastOrders: number;
  pastRtoCount: number;
  skuName: string;
  skuCategory: string;
  skuRiskBand: "Low" | "Medium" | "High";
  pincodeRtoBenchmarkPct: number;
  staticRuleBlocked: boolean;
  addressCompleteness: "Complete" | "Partial" | "Missing Landmark";
  deviceMismatch: boolean;
  checkoutHourIst: number;
  daysSinceLastOrder?: number;
  recentOrderVelocity24h?: number;
  miscSignalsNote?: string;
  estimatedRtoFreightInr: number;
  scenarioLabel: string;
}

export interface AiEvaluationSuccess {
  ok: true;
  model: string;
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
  effectiveWeights?: Record<string, number>;
  weightageNotes?: string[];
}

export interface AiEvaluationFailure {
  ok: false;
  errorCode: AiErrorCode;
  errorMessage: string;
}

export type AiEvaluationResult = AiEvaluationSuccess | AiEvaluationFailure;

export interface TelemetryPoint {
  id: string;
  label: string;
  timestamp: string;
  liveConversionPct: number;
  baselineConversionPct: number;
  deltaPct: number;
  syntheticAnomaly?: boolean;
}

export interface TelemetrySnapshot {
  latestLivePct: number;
  baselinePct: number;
  deltaPct: number;
  isTripped: boolean;
  thresholdPct: number;
}

export interface BatchRetryState {
  active: boolean;
  completed: number;
  total: number;
  succeeded: number;
  failed: number;
  currentOrderId: string | null;
  cancelling: boolean;
}
