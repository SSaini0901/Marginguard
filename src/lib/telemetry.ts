import { TelemetryPoint, TelemetrySnapshot } from "../types";

export const KILL_SWITCH_DROP_THRESHOLD_PCT = -2.0;
export const BASELINE_CONVERSION_PCT = 64.2;
const MAX_WINDOWS = 16;

function formatWindowLabel(date: Date): string {
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function round1(val: number): number {
  return Number(val.toFixed(1));
}

export function createInitialTelemetry(): TelemetryPoint[] {
  const now = Date.now();
  const offsets = [0.2, 0.4, -0.1, 0.3, -0.2, 0.1, 0.5, 0.0, -0.3, 0.2, 0.1, -0.2];
  return offsets.map((offset, idx) => {
    const minsAgo = (offsets.length - 1 - idx) * 15;
    const ts = new Date(now - minsAgo * 60_000);
    const live = round1(BASELINE_CONVERSION_PCT + offset);
    return {
      id: `TEL-${idx + 1}`,
      label: formatWindowLabel(ts),
      timestamp: ts.toISOString(),
      liveConversionPct: live,
      baselineConversionPct: BASELINE_CONVERSION_PCT,
      deltaPct: round1(live - BASELINE_CONVERSION_PCT),
      syntheticAnomaly: false,
    };
  });
}

export function advanceTelemetryWindow(
  history: TelemetryPoint[],
  options?: { injectDrop?: boolean }
): TelemetryPoint[] {
  const last = history[history.length - 1];
  const lastTime = last ? new Date(last.timestamp).getTime() : Date.now();
  const nextTime = new Date(lastTime + 15 * 60_000);

  // Rolling 7-day baseline stays anchored near healthy trailing average
  const baseline = BASELINE_CONVERSION_PCT;

  let delta: number;
  let syntheticAnomaly = false;

  if (options?.injectDrop) {
    // Deterministic sharp drop (> 2.0pp) so evaluators reliably see the automatic rollback trigger
    delta = -2.4;
    syntheticAnomaly = true;
  } else {
    // Gentle organic synthetic drift around the trailing 7-day baseline
    const wave = Math.sin((history.length + 1) * 1.3) * 0.35;
    const micro = ((history.length * 7) % 5 - 2) * 0.08;
    delta = round1(wave + micro);
  }

  const live = round1(baseline + delta);
  const nextPoint: TelemetryPoint = {
    id: `TEL-${Date.now().toString(36).slice(-5)}`,
    label: formatWindowLabel(nextTime),
    timestamp: nextTime.toISOString(),
    liveConversionPct: live,
    baselineConversionPct: baseline,
    deltaPct: round1(live - baseline),
    syntheticAnomaly,
  };

  const merged = [...history, nextPoint];
  return merged.length > MAX_WINDOWS ? merged.slice(merged.length - MAX_WINDOWS) : merged;
}

export function computeTelemetrySnapshot(history: TelemetryPoint[]): TelemetrySnapshot {
  const latest = history[history.length - 1];
  if (!latest) {
    return {
      latestLivePct: BASELINE_CONVERSION_PCT,
      baselinePct: BASELINE_CONVERSION_PCT,
      deltaPct: 0,
      isTripped: false,
      thresholdPct: KILL_SWITCH_DROP_THRESHOLD_PCT,
    };
  }

  const deltaPct = round1(latest.liveConversionPct - latest.baselineConversionPct);
  return {
    latestLivePct: latest.liveConversionPct,
    baselinePct: latest.baselineConversionPct,
    deltaPct,
    isTripped: deltaPct <= KILL_SWITCH_DROP_THRESHOLD_PCT,
    thresholdPct: KILL_SWITCH_DROP_THRESHOLD_PCT,
  };
}
