import express from "express";
import type { Request, Response } from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production";

app.use(express.json({ limit: "64kb" }));

const ALLOWED_ACTIONS = [
  "Approve COD",
  "₹75 UPI Nudge",
  "Hold for Address Confirm",
  "Disable COD",
] as const;

type RecommendedAction = (typeof ALLOWED_ACTIONS)[number];

interface ActiveParameterPayload {
  key: string;
  label: string;
  description?: string;
  basePct: number;
  effectivePct: number;
  deltaPct?: number;
  reason?: string;
}

interface PolicyContextPayload {
  presetLabel: string;
  weights: {
    addressIntegrity: number;
    buyerHistory: number;
    skuReturnRisk: number;
    orderValue: number;
    orderAmount: number;
    recency: number;
    miscellaneous: number;
  };
  autoAdaptPerOrder?: boolean;
  activeParameters?: ActiveParameterPayload[];
  weightageNotes?: string[];
  rejectionThreshold: number;
  requireClarificationBeforeCancel: boolean;
}

interface ScoreOrderPayload {
  orderId: string;
  city: string;
  state: string;
  pincode: string;
  valueInr: number;
  buyerType: "New" | "Repeat";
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
  suppressionCapPct: number;
  currentSuppressionPct: number;
  policy: PolicyContextPayload;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function isValidPayload(body: unknown): body is ScoreOrderPayload {
  if (!body || typeof body !== "object") return false;
  const b = body as Record<string, unknown>;
  const policy = b.policy as Record<string, unknown> | undefined;
  const weights = policy?.weights as Record<string, unknown> | undefined;

  return (
    typeof b.orderId === "string" &&
    b.orderId.length > 0 &&
    b.orderId.length <= 40 &&
    typeof b.city === "string" &&
    b.city.length <= 60 &&
    typeof b.pincode === "string" &&
    /^\d{6}$/.test(b.pincode) &&
    typeof b.valueInr === "number" &&
    Number.isFinite(b.valueInr) &&
    b.valueInr > 0 &&
    b.valueInr <= 500000 &&
    (b.buyerType === "New" || b.buyerType === "Repeat") &&
    typeof b.pastOrders === "number" &&
    typeof b.pastRtoCount === "number" &&
    typeof b.pincodeRtoBenchmarkPct === "number" &&
    typeof b.staticRuleBlocked === "boolean" &&
    typeof b.skuRiskBand === "string" &&
    ["Low", "Medium", "High"].includes(b.skuRiskBand) &&
    typeof b.addressCompleteness === "string" &&
    ["Complete", "Partial", "Missing Landmark"].includes(b.addressCompleteness) &&
    typeof b.estimatedRtoFreightInr === "number" &&
    typeof b.suppressionCapPct === "number" &&
    typeof b.currentSuppressionPct === "number" &&
    Boolean(policy) &&
    typeof policy?.rejectionThreshold === "number" &&
    typeof policy?.requireClarificationBeforeCancel === "boolean" &&
    Boolean(weights) &&
    typeof weights?.addressIntegrity === "number" &&
    typeof weights?.buyerHistory === "number" &&
    typeof weights?.skuReturnRisk === "number" &&
    typeof weights?.orderValue === "number" &&
    typeof weights?.orderAmount === "number" &&
    typeof weights?.recency === "number" &&
    typeof weights?.miscellaneous === "number"
  );
}

app.get("/api/ai-status", (_req: Request, res: Response) => {
  const key = process.env.GEMINI_API_KEY?.trim();
  const hasKey = Boolean(key && key !== "MY_GEMINI_API_KEY");
  res.json({
    geminiConfigured: hasKey,
    model: "gemini-helium",
  });
});

app.post("/api/score-order", async (req: Request, res: Response) => {
  if (!isValidPayload(req.body)) {
    res.status(400).json({
      ok: false,
      errorCode: "INVALID_PAYLOAD",
      message: "Order payload failed validation.",
    });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      ok: false,
      errorCode: "NO_API_KEY",
      message: "AI Retry Required: GEMINI_API_KEY is not configured on the server.",
    });
    return;
  }

  const order = req.body;
  const controller = new AbortController();
  const timeoutMs = 25000;
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    const prompt = [
      `Evaluate this Indian D2C Cash-on-Delivery (COD) order using full holistic judgment.`,
      `Choose the single best recommendedAction from: "Approve COD", "₹75 UPI Nudge", "Hold for Address Confirm", "Disable COD".`,
      `Consider ONLY the active enabled parameters listed in policy.activeParameters (they sum to 100% and have already been dynamically adapted for this specific order's item, area, amount, margin/value, sales mode, recency, and session context when autoAdaptPerOrder is true).`,
      `Return concise, merchant-friendly JSON including:`,
      `- recommendedAction: best action from the allowed enum`,
      `- confidencePct: 0–100 integer`,
      `- riskScore: 0–100 holistic risk estimate`,
      `- baselineRtoPct: estimated baseline COD RTO % without intervention`,
      `- projectedRtoPct: estimated RTO % after recommendedAction`,
      `- falseDeclineSave: true only if staticRuleBlocked is true and your decision rescues the order instead of disabling COD`,
      `- signalSummary: crisp 3–6 word summary`,
      `- rationale: plain-English 1–2 sentence explanation citing specific signals and trade-offs`,
      `- riskTradeOffs: array of 2–3 concise bullet points weighing freight saved vs conversion risk vs customer experience`,
      `- whyNotAutoRejected: if the order is borderline, rescued from a static pincode flag, held for clarification, or softened due to the GMV suppression cap, explain clearly why it was not auto-rejected; otherwise return empty string ""`,
      ``,
      `Merchant Policy & Case-Adapted Guardrail Context: ${JSON.stringify({
        suppressionCapPct: order.suppressionCapPct,
        currentSuppressionPct: Number(order.currentSuppressionPct.toFixed(1)),
        policyPreset: order.policy.presetLabel,
        autoAdaptPerOrder: order.policy.autoAdaptPerOrder ?? true,
        activeParameters: Array.isArray(order.policy.activeParameters)
          ? order.policy.activeParameters.slice(0, 16)
          : order.policy.weights,
        weightageNotes: Array.isArray(order.policy.weightageNotes)
          ? order.policy.weightageNotes.slice(0, 6)
          : [],
        rejectionThreshold: order.policy.rejectionThreshold,
        requireClarificationBeforeCancel: order.policy.requireClarificationBeforeCancel,
      })}`,
      ``,
      `Order Context: ${JSON.stringify({
        orderId: order.orderId,
        city: order.city,
        state: order.state,
        pincode: order.pincode,
        orderAmountInr: order.valueInr,
        estimatedGrossMarginInr: Math.round(order.valueInr * 0.28),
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
        daysSinceLastOrder: order.daysSinceLastOrder ?? null,
        recentOrderVelocity24h: order.recentOrderVelocity24h ?? 1,
        miscSignalsNote: order.miscSignalsNote ?? null,
        estimatedRtoFreightInr: order.estimatedRtoFreightInr,
      })}`,
    ].join("\n");

    const timeoutPromise = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(Object.assign(new Error("Request timed out"), { status: 504, code: "TIMEOUT" }));
      }, timeoutMs);
    });

    const interactionPromise = ai.interactions.create(
      {
        model: "gemini-helium",
        system_instruction:
          "You are the MarginGuard AI evaluator for Indian D2C COD checkout operations. Weigh all order signals, merchant policy preferences, and GMV guardrails flexibly and respond strictly with the requested JSON object.",
        input: prompt,
        generation_config: {
          thinking_level: "minimal",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              recommendedAction: {
                type: "string",
                enum: [...ALLOWED_ACTIONS],
              },
              confidencePct: {
                type: "integer",
              },
              riskScore: {
                type: "integer",
              },
              baselineRtoPct: {
                type: "number",
              },
              projectedRtoPct: {
                type: "number",
              },
              falseDeclineSave: {
                type: "boolean",
              },
              signalSummary: {
                type: "string",
              },
              rationale: {
                type: "string",
              },
              riskTradeOffs: {
                type: "array",
                items: { type: "string" },
              },
              whyNotAutoRejected: {
                type: "string",
              },
            },
            required: [
              "recommendedAction",
              "confidencePct",
              "riskScore",
              "baselineRtoPct",
              "projectedRtoPct",
              "falseDeclineSave",
              "signalSummary",
              "rationale",
              "riskTradeOffs",
              "whyNotAutoRejected",
            ],
          },
        },
        store: false,
      },
      { signal: controller.signal }
    );

    const interaction = await Promise.race([interactionPromise, timeoutPromise]);
    if (timer) clearTimeout(timer);

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        ok: false,
        errorCode: "EMPTY_RESPONSE",
        message: "AI Retry Required: Gemini returned an empty response.",
      });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      recommendedAction?: string;
      confidencePct?: number;
      riskScore?: number;
      baselineRtoPct?: number;
      projectedRtoPct?: number;
      falseDeclineSave?: boolean;
      signalSummary?: string;
      rationale?: string;
      riskTradeOffs?: unknown;
      whyNotAutoRejected?: string;
    };

    const action = ALLOWED_ACTIONS.includes(parsed.recommendedAction as RecommendedAction)
      ? (parsed.recommendedAction as RecommendedAction)
      : null;

    if (!action) {
      res.status(502).json({
        ok: false,
        errorCode: "INVALID_MODEL_OUTPUT",
        message: "AI Retry Required: Model output did not match allowed actions.",
      });
      return;
    }

    const tradeOffs = Array.isArray(parsed.riskTradeOffs)
      ? parsed.riskTradeOffs
          .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
          .slice(0, 4)
          .map((item) => item.trim().slice(0, 180))
      : [];

    const baselineRto = Math.min(85, Math.max(2, Number((Number(parsed.baselineRtoPct) || 20).toFixed(1))));
    const projectedRto = Math.min(85, Math.max(1, Number((Number(parsed.projectedRtoPct) || 12).toFixed(1))));

    res.json({
      ok: true,
      model: "gemini-helium",
      result: {
        recommendedAction: action,
        confidencePct: Math.min(99, Math.max(40, Math.round(Number(parsed.confidencePct) || 75))),
        riskScore: Math.min(100, Math.max(0, Math.round(Number(parsed.riskScore) || 40))),
        baselineRtoPct: baselineRto,
        projectedRtoPct: projectedRto,
        falseDeclineSave: Boolean(parsed.falseDeclineSave && order.staticRuleBlocked && action !== "Disable COD"),
        signalSummary: String(parsed.signalSummary || "AI risk evaluation complete").slice(0, 90),
        rationale: String(parsed.rationale || "Evaluated using Gemini AI context analysis.").slice(0, 480),
        riskTradeOffs: tradeOffs,
        whyNotAutoRejected:
          typeof parsed.whyNotAutoRejected === "string" && parsed.whyNotAutoRejected.trim().length > 0
            ? parsed.whyNotAutoRejected.trim().slice(0, 320)
            : undefined,
      },
    });
  } catch (err: unknown) {
    if (timer) clearTimeout(timer);
    const e = err as { status?: number; code?: string; message?: string };
    const status = typeof e?.status === "number" ? e.status : 500;
    const msg = String(e?.message || "Gemini request failed");

    if (status === 429 || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({
        ok: false,
        errorCode: "HTTP_429",
        message: "AI Retry Required: Gemini rate limit reached (HTTP 429).",
      });
      return;
    }

    if (status === 504 || e?.code === "TIMEOUT" || msg.toLowerCase().includes("abort")) {
      res.status(504).json({
        ok: false,
        errorCode: "TIMEOUT",
        message: "AI Retry Required: Gemini request timed out (>25s).",
      });
      return;
    }

    res.status(502).json({
      ok: false,
      errorCode: "UPSTREAM_ERROR",
      message: "AI Retry Required: Gemini API is currently unavailable.",
    });
  }
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.resolve(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MarginGuard AI server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
