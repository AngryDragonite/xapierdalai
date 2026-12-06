import { Injectable, Logger } from '@nestjs/common';
import { AI_TRANSIENT_RETRIES, AiUseCase, modelConfigFor, PROVISIONAL_TIMEOUT_MS } from '../ai.config';
import { AnthropicProvider } from './anthropic.provider';
import { LlmCallError, LlmProvider, LlmRequest, LlmResponse, LlmUnavailableError } from './llm-provider';
import { XaiProvider } from './xai.provider';

/**
 * Resolves the provider for a use case from env at call time and wraps calls with one retry on
 * transient errors. Tests replace `providerFor` / inject providers via `override`.
 */
@Injectable()
export class LlmRegistry {
  private readonly log = new Logger('LlmRegistry');
  private readonly cache = new Map<string, LlmProvider>();
  private overrides: Partial<Record<AiUseCase, LlmProvider>> = {};

  /** test hook */
  override(useCase: AiUseCase, provider: LlmProvider): void {
    this.overrides[useCase] = provider;
  }

  providerFor(useCase: AiUseCase): LlmProvider | null {
    const o = this.overrides[useCase];
    if (o) return o;
    const { provider, model } = modelConfigFor(useCase);
    const key = `${provider}:${model}:${useCase}`;
    let p = this.cache.get(key);
    if (!p) {
      const timeout = PROVISIONAL_TIMEOUT_MS[useCase];
      if (provider === 'anthropic') p = new AnthropicProvider(model, timeout);
      else if (provider === 'xai') p = new XaiProvider(model, timeout);
      else {
        this.log.warn(`Unknown AI provider "${provider}" for ${useCase} – using fallbacks`);
        return null;
      }
      this.cache.set(key, p);
    }
    return p;
  }

  /** Throws LlmUnavailableError / LlmCallError – callers fall back. */
  async complete(useCase: AiUseCase, req: LlmRequest): Promise<LlmResponse> {
    const p = this.providerFor(useCase);
    if (!p || !p.isAvailable()) throw new LlmUnavailableError(`no provider for ${useCase}`);
    for (let attempt = 0; ; attempt++) {
      try {
        return await p.complete(req);
      } catch (e) {
        const transient = e instanceof LlmCallError && e.transient;
        if (!transient || attempt >= AI_TRANSIENT_RETRIES) throw e;
        this.log.warn(`transient AI error (${(e as Error).message}) – retrying once`);
      }
    }
  }
}
