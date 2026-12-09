import { vi } from "vitest";

export function mockLiveResponses(output: unknown) {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://mabcyssdrnklhzvizoof.supabase.co");
  vi.stubEnv("ECSKWELA_AUTHORING_TEST", undefined);
  vi.stubEnv("ECSKWELA_LIVE_AI", "1");
  vi.stubEnv("ECSKWELA_LIVE_AI_PRICING_VERSION", "luna-standard-global-2026-12-09");
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  const transport = vi.fn<typeof fetch>().mockResolvedValueOnce(
    Response.json({ object: "response.input_tokens", input_tokens: 1000 }),
  ).mockResolvedValueOnce(Response.json({
    id: "resp_test", status: "completed", model: "gpt-6-luna", service_tier: "default",
    usage: { input_tokens: 1000, output_tokens: 250, input_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 } },
    output: [{ type: "reasoning" }, { type: "message", content: [{ type: "output_text", text: JSON.stringify(output) }] }],
  }));
  vi.stubGlobal("fetch", transport);
  return transport;
}
