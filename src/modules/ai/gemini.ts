import { GoogleGenAI } from "@google/genai";
import { getGeminiKey } from "../../config/env.ts";
import { HttpError } from "../../platform/http.ts";

// Tried once when the main model is slow, busy or not available.
const BACKUP_MODEL = "gemini-3.5-flash";
const TIMEOUT_MS = 12_000;

let client: GoogleGenAI | undefined;

const toHttpError = (err: unknown) => {
  const {
    status,
    statusCode,
    message = "",
  } = err as {
    status?: number;
    statusCode?: number;
    message?: string;
  };
  const code = status ?? statusCode;
  if (code === 429) {
    return new HttpError(
      429,
      "The assistant is busy right now. Please try again in a minute."
    );
  }
  if (code === 401 || code === 403 || /api key/i.test(message)) {
    return new HttpError(503, "Gemini did not accept the API key.");
  }
  return new HttpError(
    502,
    "The assistant is unavailable right now. Please try again."
  );
};

export const askGemini = async (instruction: string, input: string) => {
  const { gemini_api_key: apiKey, gemini_model: mainModel } = getGeminiKey();
  if (!apiKey) {
    throw new HttpError(
      503,
      "The assistant is not set up. Add GEMINI_API_KEY."
    );
  }
  // Created on first use, so the API still starts without a key.
  client ??= new GoogleGenAI({ apiKey });

  let lastError: unknown;
  for (const model of new Set([mainModel, BACKUP_MODEL])) {
    const startedAt = Date.now();
    try {
      const interaction = await client.interactions.create(
        {
          model,
          system_instruction: instruction,
          input,
          store: false,
          // Chat needs a quick reply more than deep reasoning.
          generation_config: { thinking_level: "minimal" },
        },
        { timeout_ms: TIMEOUT_MS, retries: { strategy: "none" } }
      );
      const text = interaction.output_text?.trim();
      if (!text) throw new Error("Gemini sent an empty reply.");
      return text;
    } catch (err) {
      lastError = err;
      console.error(
        `Gemini request failed (${model}, ${Date.now() - startedAt} ms):`,
        err instanceof Error ? err.message : err
      );
    }
  }
  throw toHttpError(lastError);
};
