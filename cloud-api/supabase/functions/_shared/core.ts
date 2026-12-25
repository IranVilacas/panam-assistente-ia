// Lógica pura da Panam Cloud API — sem segredos, testável fora do Deno.
export type Provider = "gemini" | "groq" | "openai" | "claude";
export type Complexity = "simples" | "normal" | "dificil";

export interface ProviderConfig {
  provider: Provider;
  model: string;
  baseUrl: string;
  kind: "openai-compat" | "anthropic";
  inputUsdPer1M: number;
  outputUsdPer1M: number;
}

// Preços aproximados só para estimar custo e travar orçamento.
// Ajuste pelas variáveis de ambiente quando os preços mudarem.
export const PROVIDERS: Record<Provider, ProviderConfig> = {
  gemini: { provider: "gemini", model: "gemini-2.5-flash", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", kind: "openai-compat", inputUsdPer1M: 0.3, outputUsdPer1M: 2.5 },
  groq: { provider: "groq", model: "openai/gpt-oss-120b", baseUrl: "https://api.groq.com/openai/v1", kind: "openai-compat", inputUsdPer1M: 0.15, outputUsdPer1M: 0.6 },
  openai: { provider: "openai", model: "gpt-5-mini", baseUrl: "https://api.openai.com/v1", kind: "openai-compat", inputUsdPer1M: 0.25, outputUsdPer1M: 2 },
  claude: { provider: "claude", model: "claude-sonnet-4-5", baseUrl: "https://api.anthropic.com/v1", kind: "anthropic", inputUsdPer1M: 3, outputUsdPer1M: 15 },
};

const ORDER: Record<Complexity, Provider[]> = {
  simples: ["groq", "gemini", "openai", "claude"],
  normal: ["gemini", "groq", "openai", "claude"],
  dificil: ["claude", "openai", "gemini", "groq"],
};

export function routeProviders(complexity: Complexity, available: Provider[]): ProviderConfig[] {
  return ORDER[complexity].filter((p) => available.includes(p)).map((p) => PROVIDERS[p]);
}

export function estimateCostUsd(cfg: ProviderConfig, inputTokens: number, outputTokens: number): number {
  return (inputTokens / 1_000_000) * cfg.inputUsdPer1M + (outputTokens / 1_000_000) * cfg.outputUsdPer1M;
}

export function budgetAllows(spentThisMonthUsd: number, monthlyBudgetUsd: number, estimatedUsd: number): boolean {
  return spentThisMonthUsd + estimatedUsd <= monthlyBudgetUsd;
}

// Rate limit simples por janela deslizante (por usuário, em memória da função).
export class RateLimiter {
  private hits = new Map<string, number[]>();
  constructor(private limit = 30, private windowMs = 60_000) {}
  allow(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) { this.hits.set(key, recent); return false; }
    recent.push(now); this.hits.set(key, recent); return true;
  }
}

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{16,}/, /AIza[A-Za-z0-9_-]{20,}/, /gsk_[A-Za-z0-9]{16,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

export function containsSecret(text: string): boolean {
  return SECRET_PATTERNS.some((re) => re.test(text));
}

export function validateChatInput(body: unknown): { ok: true; message: string; agent: string; complexity: Complexity } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const message = typeof b.message === "string" ? b.message.trim() : "";
  if (!message) return { ok: false, error: "message é obrigatório" };
  if (message.length > 8000) return { ok: false, error: "message muito longa (máx. 8000 caracteres)" };
  if (containsSecret(message)) return { ok: false, error: "Não envie chaves ou senhas para a Panam." };
  const complexity = b.complexity === "simples" || b.complexity === "dificil" ? b.complexity : "normal";
  const agent = typeof b.agent === "string" && b.agent.length <= 40 ? b.agent : "geral";
  return { ok: true, message, agent, complexity };
}

export const APPROVAL_ACTION_TYPES = ["enviar_email", "postar", "candidatar", "publicar", "apagar", "outra"] as const;

export function validateApprovalAction(body: unknown): { ok: true; actionType: string; title: string } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const actionType = typeof b.action_type === "string" ? b.action_type : "";
  const title = typeof b.title === "string" ? b.title.trim() : "";
  if (!(APPROVAL_ACTION_TYPES as readonly string[]).includes(actionType)) return { ok: false, error: "action_type inválido" };
  if (!title || title.length > 200) return { ok: false, error: "title obrigatório (máx. 200 caracteres)" };
  if (containsSecret(JSON.stringify(b.payload ?? {}))) return { ok: false, error: "payload contém segredo; removido por segurança" };
  return { ok: true, actionType, title };
}

export function buildProviderRequest(cfg: ProviderConfig, system: string, user: string): { url: string; body: unknown } {
  if (cfg.kind === "anthropic") {
    return { url: `${cfg.baseUrl}/messages`, body: { model: cfg.model, max_tokens: 2048, system, messages: [{ role: "user", content: user }] } };
  }
  return { url: `${cfg.baseUrl}/chat/completions`, body: { model: cfg.model, messages: [{ role: "system", content: system }, { role: "user", content: user }] } };
}

export function extractProviderText(cfg: ProviderConfig, data: any): string {
  if (cfg.kind === "anthropic") return data?.content?.map((c: any) => c?.text ?? "").join("") ?? "";
  return data?.choices?.[0]?.message?.content ?? "";
}

export function chunkText(text: string, size = 1200, overlap = 150): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const chunks: string[] = [];
  for (let i = 0; i < clean.length; i += Math.max(1, size - overlap)) {
    chunks.push(clean.slice(i, i + size));
    if (i + size >= clean.length) break;
  }
  return chunks;
}
