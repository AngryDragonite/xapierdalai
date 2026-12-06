export interface LlmRequest {
  system: string;
  user: string;
  maxTokens: number;
  /** ask the provider for a single JSON object */
  jsonMode?: boolean;
}

export interface LlmResponse {
  text: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface LlmProvider {
  readonly name: string;
  /** false when not configured (e.g. missing API key) → caller uses local fallback */
  isAvailable(): boolean;
  complete(req: LlmRequest): Promise<LlmResponse>;
}

/** Provider is not configured – never retried. */
export class LlmUnavailableError extends Error {}

/** Error from the provider. `transient` = worth one retry (timeout, 429, 5xx, network). */
export class LlmCallError extends Error {
  constructor(
    message: string,
    readonly transient: boolean,
  ) {
    super(message);
  }
}
