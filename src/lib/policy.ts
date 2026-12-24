import {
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

export const POLICY_PRESETS: PolicyPreset[] = [
  {
    id: "normal",
    label: "Normal Week",
    subtitle: "Balanced RTO protection & repeat-buyer rescue guidance",
    weights: {
      addressIntegrity: 25,
      buyerHistory: 30,
      skuReturnRisk: 25,
      orderValue: 20,
    },
    rejectionThreshold: 72,
    requireClarificationBeforeCancel: true,
  },
  {
    id: "flash_sale",
    label: "Flash Sale Spike",
    subtitle: "Higher emphasis on address & high-AOV velocity context",
    weights: {
      addressIntegrity: 30,
      buyerHistory: 20,
      skuReturnRisk: 20,
      orderValue: 30,
    },
    rejectionThreshold: 64,
    requireClarificationBeforeCancel: true,
  },
  {
    id: "high_margin",
    label: "High-Margin SKU",
    subtitle: "Prioritize conversion & repeat buyer rescue over blocking",
    weights: {
      addressIntegrity: 20,
      buyerHistory: 40,
      skuReturnRisk: 20,
      orderValue: 20,
    },
    rejectionThreshold: 80,
    requireClarificationBeforeCancel: true,
  },
  {
    id: "low_margin",
    label: "Low-Margin SKU",
    subtitle: "Heightened SKU return & freight sensitivity guidance",
    weights: {
      addressIntegrity: 25,
      buyerHistory: 25,
      skuReturnRisk: 35,
      orderValue: 15,
    },
    rejectionThreshold: 58,
    requireClarificationBeforeCancel: false,
  },
];

export const DEFAULT_POLICY_CONFIG: PolicyConfig = {
  presetId: "normal",
  weights: { ...POLICY_PRESETS[0].weights },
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

export function normalizeWeights(weights: PolicyWeights): PolicyWeights {
  const sum =
    weights.addressIntegrity +
    weights.buyerHistory +
    weights.skuReturnRisk +
    weights.orderValue;

  if (sum <= 0) {
    return {
      addressIntegrity: 25,
      buyerHistory: 25,
      skuReturnRisk: 25,
      orderValue: 25,
    };
  }

  return {
    addressIntegrity: Math.round((weights.addressIntegrity / sum) * 100),
    buyerHistory: Math.round((weights.buyerHistory / sum) * 100),
    skuReturnRisk: Math.round((weights.skuReturnRisk / sum) * 100),
    orderValue: Math.round((weights.orderValue / sum) * 100),
  };
}
