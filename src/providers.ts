import { normalizeEndpoint } from './core';

/**
 * Provedores configuráveis pelo usuário. A Panam não treina modelo próprio:
 * ela usa o modelo do provedor que o usuário conectar com a chave dele,
 * guardada só no cofre do aparelho. Todos os presets falam o formato
 * compatível com OpenAI (POST /chat/completions, GET /models).
 */
export interface ProviderPreset {
  id: string;
  name: string;
  endpoint: string;
  model: string;
  /** Modelos sugeridos para trocar com um toque (o campo continua editável). */
  models: string[];
  keyHint: string;
  keysUrl?: string;
  note: string;
}

export const PROVIDERS: ProviderPreset[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'],
    keyHint: 'Chave do Google AI Studio (começa com AIza)',
    keysUrl: 'https://aistudio.google.com/apikey',
    note: 'Tem nível gratuito no AI Studio. Endpoint oficial compatível com OpenAI.',
  },
  {
    id: 'groq',
    name: 'Groq',
    endpoint: 'https://api.groq.com/openai/v1',
    model: 'openai/gpt-oss-120b',
    models: ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.3-70b-versatile'],
    keyHint: 'Chave da Groq (começa com gsk_)',
    keysUrl: 'https://console.groq.com/keys',
    note: 'Rápido e com nível gratuito. Se um modelo sair do plano, troque o nome do modelo.',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    endpoint: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    keyHint: 'Chave da OpenAI (começa com sk-)',
    keysUrl: 'https://platform.openai.com/api-keys',
    note: 'Pago por uso; exige crédito na conta da OpenAI.',
  },
  {
    id: 'openrouter',
    name: 'OpenRouter',
    endpoint: 'https://openrouter.ai/api/v1',
    model: 'openai/gpt-4o-mini',
    models: ['openai/gpt-4o-mini', 'google/gemini-2.5-flash', 'meta-llama/llama-3.3-70b-instruct'],
    keyHint: 'Chave do OpenRouter (começa com sk-or-)',
    keysUrl: 'https://openrouter.ai/keys',
    note: 'Um acesso só para vários modelos de empresas diferentes.',
  },
  {
    id: 'ollama',
    name: 'Ollama local',
    endpoint: 'http://localhost:11434/v1',
    model: 'llama3.1',
    models: ['llama3.1', 'qwen2.5', 'mistral'],
    keyHint: 'Sem chave (roda no seu computador)',
    note: 'Modelo rodando no seu PC. No celular, troque localhost pelo IP do computador na mesma rede.',
  },
  {
    id: 'custom',
    name: 'Outro (compatível)',
    endpoint: '',
    model: '',
    models: [],
    keyHint: 'Chave do provedor escolhido',
    note: 'Qualquer API compatível com OpenAI: informe a base URL e o nome do modelo.',
  },
];

export const providerById = (id?: string): ProviderPreset =>
  PROVIDERS.find((p) => p.id === id) ?? PROVIDERS[0];

export interface ApiConfig { endpoint: string; model: string; apiKey: string }

export interface Diagnosis {
  ok: boolean;
  /** Nunca contém a chave. */
  message: string;
  latencyMs?: number;
  status?: number;
  modelListed?: boolean;
  modelsFound?: number;
}

type FetchFn = (url: string, init?: any) => Promise<any>;

function friendlyHttpError(status: number): string {
  if (status === 401 || status === 403) return 'Chave recusada pelo provedor. Confira se colou a chave certa, sem espaços.';
  if (status === 404) return 'Endpoint ou modelo não encontrado. Confira a base URL e o nome do modelo.';
  if (status === 429) return 'Limite de uso atingido no provedor (quota/rate limit). Espere um pouco ou troque de modelo.';
  if (status >= 500) return 'O provedor está com problema no servidor agora. Tente de novo em alguns minutos.';
  return `O provedor respondeu HTTP ${status}. Confira endpoint, modelo e chave.`;
}

/**
 * Diagnóstico de conexão sem expor a chave: chama GET /models, mede a
 * latência e confere se o modelo escolhido aparece na lista do provedor.
 */
export async function diagnoseConnection(
  config: ApiConfig,
  fetchFn: FetchFn = fetch as unknown as FetchFn,
  timeoutMs = 20000,
): Promise<Diagnosis> {
  const endpoint = normalizeEndpoint(config.endpoint);
  if (!endpoint) return { ok: false, message: 'Informe o endpoint (base URL) do provedor.' };
  if (!/^https?:\/\//i.test(endpoint)) return { ok: false, message: 'Endpoint inválido: precisa começar com https:// (ou http:// para Ollama local).' };
  if (!config.model.trim()) return { ok: false, message: 'Informe o nome do modelo.' };

  const headers: Record<string, string> = {};
  if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : undefined;
  const started = Date.now();
  try {
    const res = await fetchFn(`${endpoint}/models`, { headers, signal: controller?.signal });
    const latencyMs = Date.now() - started;
    if (!res.ok) return { ok: false, status: res.status, latencyMs, message: friendlyHttpError(res.status) };
    const data: any = await res.json().catch(() => ({}));
    const ids: string[] = Array.isArray(data?.data) ? data.data.map((m: any) => String(m?.id ?? '')) : [];
    const model = config.model.trim();
    const modelListed = ids.length ? ids.includes(model) : undefined;
    return {
      ok: true,
      status: res.status,
      latencyMs,
      modelListed,
      modelsFound: ids.length || undefined,
      message: modelListed === false
        ? `Conectou (${latencyMs} ms), mas o modelo “${model}” não aparece na lista do provedor. Confira o nome ou escolha um dos sugeridos.`
        : `Conexão OK em ${latencyMs} ms. Modelo “${model}” pronto para usar.`,
    };
  } catch (e: any) {
    const aborted = e?.name === 'AbortError';
    return {
      ok: false,
      latencyMs: Date.now() - started,
      message: aborted
        ? 'Tempo esgotado ao conectar. Confira sua internet e o endpoint.'
        : 'Não consegui alcançar o provedor. Confira internet, endpoint e se o serviço está no ar.',
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
