export interface OpenRouterMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

export interface OpenRouterUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
}

export interface OpenRouterConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
}

export function getOpenRouterConfig(): OpenRouterConfig {
  const apiKey = process.env.OPENROUTER_API_KEY?.trim() ?? "";
  const model = process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
  const baseUrl = (process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api/v1").replace(
    /\/+$/,
    "",
  );
  return { apiKey, model, baseUrl };
}

export class OpenRouterError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = "OpenRouterError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

export async function callOpenRouter(params: {
  config: OpenRouterConfig;
  messages: OpenRouterMessage[];
  tools?: unknown[];
  stream?: boolean;
  maxTokens?: number;
  signal?: AbortSignal;
}): Promise<Response> {
  if (!params.config.apiKey) {
    throw new OpenRouterError(
      503,
      "AI_NOT_CONFIGURED",
      "OPENROUTER_API_KEY is not configured on the server.",
    );
  }

  const response = await fetch(`${params.config.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${params.config.apiKey}`,
      "HTTP-Referer": process.env.AUTH_URL || "https://retail-system-amber.vercel.app",
      "X-Title": "Stockora Operations Suite",
    },
    body: JSON.stringify({
      model: params.config.model,
      messages: params.messages,
      ...(params.tools && params.tools.length > 0
        ? { tools: params.tools, tool_choice: "auto" }
        : {}),
      stream: Boolean(params.stream),
      max_tokens: params.maxTokens ?? 700,
      temperature: 0.2,
    }),
    signal: params.signal,
  });

  if (!response.ok) {
    const errorCode =
      response.status === 429
        ? "PROVIDER_RATE_LIMITED"
        : response.status === 400 || response.status === 404
          ? "PROVIDER_UNSUPPORTED_OR_BAD_MODEL"
          : "PROVIDER_ERROR";
    const status = response.status === 429 ? 429 : 502;
    throw new OpenRouterError(
      status,
      errorCode,
      `AI provider returned HTTP ${response.status}`,
    );
  }

  return response;
}
