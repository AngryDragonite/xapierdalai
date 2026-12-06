import { LlmCallError, LlmProvider, LlmRequest, LlmResponse, LlmUnavailableError } from './llm-provider';

/** TODO(spec §2): confirm endpoint / model id. OpenAI-compatible chat completions. */
export const XAI_CHAT_COMPLETIONS_URL = 'https://api.x.ai/v1/chat/completions';

interface ChatCompletionResponse {
  model?: string;
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export class XaiProvider implements LlmProvider {
  readonly name = 'xai';

  constructor(
    private readonly model: string,
    private readonly timeoutMs: number,
    private readonly apiKey: string | undefined = process.env.XAI_API_KEY,
    private readonly fetchImpl: typeof fetch = (...args) => fetch(...args),
    private readonly url: string = process.env.XAI_BASE_URL || XAI_CHAT_COMPLETIONS_URL,
  ) {}

  isAvailable(): boolean {
    return !!this.apiKey;
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    if (!this.apiKey) throw new LlmUnavailableError('XAI_API_KEY not set');
    let res: Response;
    try {
      res = await this.fetchImpl(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({
          model: this.model,
          max_tokens: req.maxTokens,
          messages: [
            { role: 'system', content: req.system },
            { role: 'user', content: req.user },
          ],
          ...(req.jsonMode ? { response_format: { type: 'json_object' } } : {}),
        }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (e) {
      throw new LlmCallError(`xai network/timeout: ${(e as Error).message}`, true);
    }
    if (!res.ok) {
      const transient = res.status === 408 || res.status === 429 || res.status >= 500;
      throw new LlmCallError(`xai HTTP ${res.status}`, transient);
    }
    let body: ChatCompletionResponse;
    try {
      body = (await res.json()) as ChatCompletionResponse;
    } catch {
      throw new LlmCallError('xai invalid JSON body', true);
    }
    const choice = body.choices?.[0];
    if (choice?.finish_reason === 'length') throw new LlmCallError('xai output truncated', false);
    const text = (choice?.message?.content ?? '').trim();
    if (!text) throw new LlmCallError('xai empty response', false);
    return {
      text,
      model: body.model ?? this.model,
      inputTokens: body.usage?.prompt_tokens ?? 0,
      outputTokens: body.usage?.completion_tokens ?? 0,
    };
  }
}
