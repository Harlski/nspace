/**
 * The one place that talks to an AI service: Anthropic's Claude. Off without `ANTHROPIC_API_KEY`
 * and until an admin turns it on. What it gets has to come out of a {@link Handoff}.
 */
import Anthropic from "@anthropic-ai/sdk";
import { getAdminRuntimeSettings } from "../adminRuntimeSettingsStore.js";
import type { Handoff } from "./handoff.js";

const MAX_ANSWER_TOKENS = 16_000;
const TIMEOUT_MS = 180_000;

export type AiState = "off" | "no_key" | "ready";

export function isAiKeyConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

export function aiState(): AiState {
  if (!getAdminRuntimeSettings().aiReviewEnabled) return "off";
  return isAiKeyConfigured() ? "ready" : "no_key";
}

export class AiError extends Error {
  constructor(readonly code: "ai_off" | "ai_no_key" | "ai_daily_limit" | "ai_busy" | "ai_refused" | "ai_failed") {
    super(code);
  }
}

function perDay(): number {
  const n = Number(process.env.AI_REVIEW_MAX_PER_DAY);
  return Number.isFinite(n) && n >= 0 ? n : 200;
}

let today = { day: "", asked: 0 };
/** Same question about the same data: the answer is kept until the server restarts. */
const answers = new Map<string, unknown>();
const MAX_ANSWERS = 100;

/** Test helper. */
export function resetAi(): void {
  today = { day: "", asked: 0 };
  answers.clear();
}

type JsonSchema = Record<string, unknown>;

/** An object with these fields and no others, all of them there. */
export function shape(properties: Record<string, JsonSchema>): JsonSchema {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}

export async function askClaude<T>(input: {
  system: string;
  handoff: Handoff;
  payload: unknown;
  schema: JsonSchema;
}): Promise<T> {
  const state = aiState();
  if (state !== "ready") throw new AiError(state === "off" ? "ai_off" : "ai_no_key");
  const content = input.handoff.seal(input.payload);
  const key = `${input.system}\n${content}`;
  if (answers.has(key)) return answers.get(key) as T;

  const day = new Date().toISOString().slice(0, 10);
  if (today.day !== day) today = { day, asked: 0 };
  if (today.asked >= perDay()) throw new AiError("ai_daily_limit");
  today.asked += 1;

  const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 1 });
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await client.beta.messages.create({
      model: process.env.AI_REVIEW_MODEL?.trim() || "claude-opus-5-5",
      max_tokens: MAX_ANSWER_TOKENS,
      // A declined request is tried once more on the model Anthropic suggests for it.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: input.system,
      output_config: { effort: "medium", format: { type: "json_schema", schema: input.schema } },
      messages: [{ role: "user", content }],
    });
  } catch (err) {
    console.error("[ai]", err instanceof Anthropic.APIError ? `${err.status ?? "no answer"} ${err.name}` : err);
    const busy = err instanceof Anthropic.RateLimitError || err instanceof Anthropic.InternalServerError;
    throw new AiError(busy ? "ai_busy" : "ai_failed");
  }
  console.log(`[ai] ${message.model}: ${message.usage.input_tokens} tokens in, ${message.usage.output_tokens} out`);
  if (message.stop_reason === "refusal") throw new AiError("ai_refused");
  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let answer: T;
  try {
    answer = JSON.parse(text) as T;
  } catch {
    // Cut off at the token limit, most likely.
    console.error("[ai] answer is not JSON, stopped by", message.stop_reason);
    throw new AiError("ai_failed");
  }
  answers.set(key, answer);
  if (answers.size > MAX_ANSWERS) answers.delete(answers.keys().next().value!);
  return answer;
}
