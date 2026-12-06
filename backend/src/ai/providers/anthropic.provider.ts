import Anthropic from '@anthropic-ai/sdk';
import { LlmCallError, LlmProvider, LlmRequest, LlmResponse, LlmUnavailableError } from './llm-provider';

/** Anthropic Messages API via the official SDK. Model id + timeout injected per use case. */
export class AnthropicProvider implements LlmProvider {
  readonly name = 'anthropic';
  private client: Anthropic | null = null;

  constructor(
    private readonly model: string,
    private readonly timeoutMs: number,
    private readonly apiKey: string | undefined = process.env.ANTHROPIC_API_KEY,
  ) {}

  isAvailable(): boolean {
    return !!this.apiKey;
  }

  private getClient(): Anthropic {
    if (!this.apiKey) throw new LlmUnavailableError('ANTHROPIC_API_KEY not set');
    // retries are handled by the caller (exactly one retry on transient errors)
    this.client ??= new Anthropic({ apiKey: this.apiKey, timeout: this.timeoutMs, maxRetries: 0 });
    return this.client;
  }

  async complete(req: LlmRequest): Promise<LlmResponse> {
    const client = this.getClient();
    let res: Anthropic.Message;
    try {
      res = await client.messages.create({
        model: this.model,
        max_tokens: req.maxTokens,
        system: req.jsonMode ? `${req.system}\n\nRespond with ONE JSON object only, no markdown, no code fences.` : req.system,
        messages: [{ role: 'user', content: req.user }],
        // Short creative texts: keep reasoning cheap. TODO(spec §2): tune effort per use case.
        output_config: { effort: 'low' },
      });
    } catch (e) {
      if (e instanceof Anthropic.APIConnectionError) throw new LlmCallError(`anthropic connection: ${e.message}`, true);
      if (e instanceof Anthropic.RateLimitError) throw new LlmCallError('anthropic rate limited', true);
      if (e instanceof Anthropic.InternalServerError) throw new LlmCallError(`anthropic ${e.status}`, true);
      if (e instanceof Anthropic.APIError) throw new LlmCallError(`anthropic ${e.status}: ${e.message}`, false);
      throw new LlmCallError(`anthropic: ${(e as Error).message}`, false);
    }
    const stop = res.stop_reason as string | null;
    if (stop === 'refusal') throw new LlmCallError('anthropic refusal', false);
    if (stop === 'max_tokens') throw new LlmCallError('anthropic output truncated (max_tokens)', false);
    const text = res.content
      .map((b) => (b.type === 'text' ? b.text : ''))
      .join('')
      .trim();
    if (!text) throw new LlmCallError('anthropic empty response', false);
    return { text, model: res.model ?? this.model, inputTokens: res.usage?.input_tokens ?? 0, outputTokens: res.usage?.output_tokens ?? 0 };
  }
}
