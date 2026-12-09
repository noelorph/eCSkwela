import { describe, expect, it, vi } from "vitest";
import { createOpenAIProvider } from "./openai-responses.ts";

const countInput = {
  model: "gpt-6-luna",
  instructions: "Use only the provided evidence.",
  input: "Prepared evidence",
  reasoning: { effort: "low" },
  text: {
    format: {
      type: "json_schema",
      name: "draft",
      strict: true,
      schema: {
        type: "object",
        properties: { title: { type: "string" } },
        required: ["title"],
        additionalProperties: false,
      },
    },
  },
  truncation: "disabled",
};

const request = JSON.stringify({
  ...countInput, service_tier: "default", store: false, max_output_tokens: 200,
}, null, 2);

describe("NFR-PERF-04 OpenAI Responses transport", () => {
  it("counts the token-bearing fields and submits the unchanged request once", async () => {
    const response = { id: "resp_example", status: "completed", output: [] };
    const fetchImpl = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ object: "response.input_tokens", input_tokens: 1000 }))
      .mockResolvedValueOnce(Response.json(response, { headers: { "x-request-id": "req_example" } }));
    const provider = createOpenAIProvider({ apiKey: "test-key", fetchImpl });
    const signal = new AbortController().signal;
    const options = {
      method: "POST", signal, redirect: "error",
      headers: { authorization: "Bearer test-key", "content-type": "application/json" },
    };

    await expect(provider.countInput(request, signal)).resolves.toBe(1000);
    await expect(provider.generateOnce(request, signal)).resolves.toMatchObject({
      ...response, providerRequestId: "req_example",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl).toHaveBeenNthCalledWith(1, "https://api.openai.com/v1/responses/input_tokens", {
      ...options, body: JSON.stringify(countInput),
    });
    expect(fetchImpl).toHaveBeenNthCalledWith(2, "https://api.openai.com/v1/responses", { ...options, body: request });
  });

  it.each([
    { tools: [{ type: "web_search" }] },
    { previous_response_id: "resp_example" },
    { store: true },
    { truncation: "auto" },
    { prompt_cache_options: { ttl: "12h" } },
  ])("rejects an unsupported request before making a network call (%j)", async (change) => {
    const fetchImpl = vi.fn<typeof fetch>();
    const provider = createOpenAIProvider({ apiKey: "test-key", fetchImpl });
    const signal = new AbortController().signal;
    const modified = JSON.stringify({ ...JSON.parse(request), ...change });

    await expect(provider.countInput(modified, signal)).rejects.toThrow();
    await expect(provider.generateOnce(modified, signal)).rejects.toThrow();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    { status: 404, payload: {} },
    { status: 200, payload: { object: "response.input_tokens", input_tokens: "1000" } },
  ])("rejects an unavailable or invalid count (%j)", async ({ status, payload }) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(payload, { status }));
    const provider = createOpenAIProvider({ apiKey: "test-key", fetchImpl });

    await expect(provider.countInput(request, new AbortController().signal)).rejects.toThrow();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("leaves a timed-out submission to the ledger without retrying", async () => {
    const failure = new DOMException("Timed out", "TimeoutError");
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValueOnce(failure);
    const provider = createOpenAIProvider({ apiKey: "test-key", fetchImpl });

    await expect(provider.generateOnce(request, new AbortController().signal)).rejects.toBe(failure);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
