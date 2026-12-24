import { CodOrder, KpiMetrics, RecommendedAction } from "../types";

export const GROSS_MARGIN_RATE = 0.28;
export const COD_DISABLE_ABANDONMENT_RATE = 0.45;
export const NUDGE_MITIGATION_FACTOR = 0.78;
export const HOLD_MITIGATION_FACTOR = 0.72;
export const DISABLE_MITIGATION_FACTOR = 1.0;

export const ALL_ACTIONS: RecommendedAction[] = [
  "Approve COD",
  "₹75 UPI Nudge",
  "Hold for Address Confirm",
  "Disable COD",
];

export function computeKpis(
  orders: CodOrder[],
  suppressionCapPct: number,
  killSwitchActive: boolean
): KpiMetrics {
  const totalGmvInr = orders.reduce((acc, o) => acc + o.valueInr, 0);

  let suppressedGmvInr = 0;
  let avoidedRtoFreightInr = 0;
  let nudgeIncentivesInr = 0;
  let suppressedMarginLossInr = 0;
  let falseDeclineSavesCount = 0;

  let baselineRtoWeighted = 0;
  let projectedRtoWeighted = 0;

  let needsReviewCount = 0;
  let aiRetryCount = 0;
  let autoApprovedCount = 0;
  let dispatchedLockedCount = 0;
  let overriddenCount = 0;
  let rejectedCount = 0;
  let rolledBackCount = 0;

  for (const order of orders) {
    if (order.status === "Needs Review") needsReviewCount += 1;
    else if (order.status === "AI Retry") aiRetryCount += 1;
    else if (order.status === "Auto-Approved / Nudge Sent") autoApprovedCount += 1;
    else if (order.status === "Dispatched (Locked)") dispatchedLockedCount += 1;
    else if (order.status === "Overridden") overriddenCount += 1;
    else if (order.status === "Rejected / Cancelled") rejectedCount += 1;
    else if (order.status === "Rolled Back") rolledBackCount += 1;

    baselineRtoWeighted += order.baselineRtoPct;

    if (order.status === "AI Retry" || !order.effectiveAction) {
      // Unscored / failed AI orders remain unmitigated at baseline until retried or manually decided
      projectedRtoWeighted += order.baselineRtoPct;
      continue;
    }

    const isMitigationActive = !killSwitchActive && order.status !== "Rolled Back";

    if (
      order.falseDeclineSave &&
      order.status !== "Rolled Back" &&
      order.status !== "Rejected / Cancelled" &&
      order.effectiveAction !== "Disable COD"
    ) {
      falseDeclineSavesCount += 1;
    }

    if (order.status === "Rejected / Cancelled") {
      suppressedGmvInr += order.valueInr;
      avoidedRtoFreightInr += Math.round(order.estimatedRtoFreightInr * DISABLE_MITIGATION_FACTOR);
      suppressedMarginLossInr += Math.round(
        order.valueInr * GROSS_MARGIN_RATE * COD_DISABLE_ABANDONMENT_RATE
      );
      projectedRtoWeighted += Math.max(2, order.baselineRtoPct * 0.14);
      continue;
    }

    if (!isMitigationActive) {
      projectedRtoWeighted += order.baselineRtoPct;
      continue;
    }

    switch (order.effectiveAction) {
      case "Approve COD": {
        projectedRtoWeighted += order.projectedRtoPct;
        break;
      }
      case "₹75 UPI Nudge": {
        avoidedRtoFreightInr += Math.round(order.estimatedRtoFreightInr * NUDGE_MITIGATION_FACTOR);
        nudgeIncentivesInr += Math.max(0, order.incentiveInr);
        projectedRtoWeighted += Math.max(4, order.baselineRtoPct * 0.42);
        break;
      }
      case "Hold for Address Confirm": {
        avoidedRtoFreightInr += Math.round(order.estimatedRtoFreightInr * HOLD_MITIGATION_FACTOR);
        projectedRtoWeighted += Math.max(5, order.baselineRtoPct * 0.48);
        break;
      }
      case "Disable COD": {
        suppressedGmvInr += order.valueInr;
        avoidedRtoFreightInr += Math.round(order.estimatedRtoFreightInr * DISABLE_MITIGATION_FACTOR);
        suppressedMarginLossInr += Math.round(
          order.valueInr * GROSS_MARGIN_RATE * COD_DISABLE_ABANDONMENT_RATE
        );
        projectedRtoWeighted += Math.max(2, order.baselineRtoPct * 0.14);
        break;
      }
    }
  }

  const netMarginSavedInr = avoidedRtoFreightInr - nudgeIncentivesInr - suppressedMarginLossInr;
  const suppressionPct =
    totalGmvInr > 0 ? Number(((suppressedGmvInr / totalGmvInr) * 100).toFixed(1)) : 0;

  let capStatus: KpiMetrics["capStatus"] = "Within Cap";
  if (suppressionPct > suppressionCapPct) {
    capStatus = "Cap Breached";
  } else if (suppressionCapPct > 0 && suppressionPct >= suppressionCapPct * 0.8) {
    capStatus = "Near Limit";
  }

  const orderCount = orders.length || 1;
  const baselineAvgRtoPct = Number((baselineRtoWeighted / orderCount).toFixed(1));
  const projectedAvgRtoPct = Number((projectedRtoWeighted / orderCount).toFixed(1));
  const projectedRtoAvoidedPct =
    baselineRtoWeighted > 0
      ? Number((((baselineRtoWeighted - projectedRtoWeighted) / baselineRtoWeighted) * 100).toFixed(1))
      : 0;

  return {
    totalGmvInr,
    suppressedGmvInr,
    suppressionPct,
    suppressionCapPct,
    capStatus,
    avoidedRtoFreightInr,
    nudgeIncentivesInr,
    suppressedMarginLossInr,
    netMarginSavedInr,
    baselineAvgRtoPct,
    projectedAvgRtoPct,
    projectedRtoAvoidedPct,
    falseDeclineSavesCount,
    needsReviewCount,
    aiRetryCount,
    autoApprovedCount,
    dispatchedLockedCount,
    overriddenCount,
    rejectedCount,
    rolledBackCount,
  };
}

export function formatInr(amount: number, showSign = false): string {
  const abs = Math.abs(Math.round(amount));
  const formatted = abs.toLocaleString("en-IN");
  if (amount < 0) return `-₹${formatted}`;
  if (showSign && amount > 0) return `+₹${formatted}`;
  return `₹${formatted}`;
}
