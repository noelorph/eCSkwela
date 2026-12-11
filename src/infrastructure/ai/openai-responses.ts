import { z } from "zod";
import type { PaidProvider } from "./execute-paid-request.ts";
import { paidRequestSchema } from "./paid-request.ts";

const responsesUrl = "https://api.openai.com/v1/responses";
const requestSchema = paidRequestSchema.required({ service_tier: true, store: true, truncation: true });
const tokenCount = z.object({ object: z.literal("response.input_tokens"), input_tokens: z.int().positive() });
const quotaError = z.object({ error: z.object({ code: z.literal("insufficient_quota") }) });
const generationResponse = z.looseObject({});

export function createOpenAIProvider({
  apiKey,
  fetchImpl = fetch,
}: { apiKey: string; fetchImpl?: typeof fetch }): PaidProvider {
  const headers = { authorization: `Bearer ${apiKey}`, "content-type": "application/json" };
  const post = (url: string, body: string, signal: AbortSignal) =>
    fetchImpl(url, { method: "POST", headers, body, signal, redirect: "error" });

  return {
    async countInput(request, signal) {
      const { model, instructions, input, reasoning, text, truncation } = requestSchema.parse(JSON.parse(request));
      const body = JSON.stringify({ model, instructions, input, reasoning, text, truncation });
      const response = await post(`${responsesUrl}/input_tokens`, body, signal);
      if (!response.ok) throw new Error("OpenAI input token count unavailable");
      return tokenCount.parse(await response.json()).input_tokens;
    },

    async generateOnce(request, signal) {
      requestSchema.parse(JSON.parse(request));
      const response = await post(responsesUrl, request, signal);
      if (!response.ok) {
        if (response.status === 429 && quotaError.safeParse(await response.json().catch(() => null)).success) {
          throw Object.assign(new Error("OpenAI quota is exhausted"), { code: "insufficient_quota" });
        }
        throw new Error("OpenAI response creation failed");
      }
      const result = generationResponse.parse(await response.json());
      return { ...result, providerRequestId: response.headers.get("x-request-id") ?? undefined };
    },
  };
}

export function structuredOpenAIRequest(options: {
  name: string;
  output: z.ZodType;
  instructions: string;
  input: unknown;
  maxOutputTokens: number;
}): string {
  const schema = z.toJSONSchema(options.output, { target: "draft-7" });
  delete schema.$schema;
  return JSON.stringify({
    model: "gpt-6-luna", reasoning: { effort: "low" }, service_tier: "default", store: false,
    truncation: "disabled", instructions: options.instructions, input: JSON.stringify(options.input),
    max_output_tokens: options.maxOutputTokens,
    text: { format: { type: "json_schema", strict: true, name: options.name, schema } },
  });
}

const outputItems = z.object({ output: z.array(z.object({
  type: z.string(),
  content: z.unknown().optional(),
})) });
const outputText = z.array(z.object({ type: z.literal("output_text"), text: z.string() })).length(1);

export function readStructuredOpenAIOutput(response: unknown): unknown {
  const messages = outputItems.parse(response).output.filter(({ type }) => type === "message");
  if (messages.length !== 1) throw new Error("Expected one OpenAI output message.");
  const [part] = outputText.parse(messages[0].content);
  return JSON.parse(part.text);
}
