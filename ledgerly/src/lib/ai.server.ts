import { createOpenAI } from "@ai-sdk/openai";
import { streamText, Output, NoObjectGeneratedError, type ModelMessage } from "ai";
import type { z } from "zod";

const GATEWAY = "https://ai.gateway.lovable.dev/v1";
const MODEL = "openai/gpt-6-astra";

export class AiError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

/** Streams a structured Responses call and returns the parsed object. */
export async function aiObject<T>(schema: z.ZodType<T>, system: string, messages: ModelMessage[]): Promise<T> {
  const apiKey = process.env["LOVABLE_API_KEY"];
  if (!apiKey) throw new AiError("AI is not configured.");
  let runId: string | undefined;
  const provider = createOpenAI({
    baseURL: GATEWAY,
    apiKey,
    headers: { "Lovable-API-Key": apiKey, "X-Lovable-AIG-SDK": "vercel-ai-sdk" },
    fetch: async (input, init) => {
      const headers = new Headers(init?.headers);
      if (runId) headers.set("X-Lovable-AIG-Run-ID", runId);
      const res = await fetch(input, { ...init, headers });
      runId ??= res.headers.get("X-Lovable-AIG-Run-ID") ?? undefined;
      if (res.status === 402) throw new AiError("AI credits are used up. Add credits to your workspace to continue.", 402);
      if (res.status === 429) throw new AiError("Too many requests right now. Please try again in a minute.", 429);
      if (res.status === 403) throw new AiError("AI access is blocked for this workspace.", 403);
      return res;
    },
  });
  const result = streamText({
    model: provider.responses(MODEL),
    system,
    messages,
    output: Output.object({ schema }),
    providerOptions: {
      openai: {
        forceReasoning: true,
        reasoningEffort: "low",
        reasoningSummary: "auto",
        store: false,
        include: ["reasoning.encrypted_content"],
      },
    },
  });
  try {
    return (await result.output) as T;
  } catch (e) {
    if (e instanceof AiError) throw e;
    if (NoObjectGeneratedError.isInstance(e)) throw new AiError("The AI couldn't read this file. Try another format.");
    const cause = (e as { cause?: unknown })?.cause;
    if (cause instanceof AiError) throw cause;
    console.error(e);
    throw new AiError("AI request failed. Please try again.");
  }
}
