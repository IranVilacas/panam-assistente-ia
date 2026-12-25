import { AssistantSettings, ChatMessage, MemoryItem, TaskItem, normalizeEndpoint, systemPrompt } from './core';
import { ApiConfig, diagnoseConnection } from './providers';

export type { ApiConfig } from './providers';
export { PROVIDERS as providerPresets, diagnoseConnection } from './providers';

export async function chatWithModel(
  config: ApiConfig,
  settings: AssistantSettings,
  memories: MemoryItem[],
  tasks: TaskItem[],
  history: ChatMessage[],
  extraSystem?: string,
): Promise<string> {
  const endpoint = normalizeEndpoint(config.endpoint);
  if (!endpoint || !config.model.trim()) throw new Error('Configure endpoint e modelo nos Ajustes.');
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  try {
    const res = await fetch(`${endpoint}/chat/completions`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model.trim(),
        temperature: settings.detail === 'detalhada' ? 0.6 : 0.7,
        messages: [
          { role: 'system', content: extraSystem ?? systemPrompt(settings, memories, tasks) },
          ...history.slice(-14).map((m) => ({ role: m.role, content: m.text })),
        ],
      }),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || data?.message || `HTTP ${res.status}`;
      const hint = res.status === 401 || res.status === 403
        ? 'Chave recusada: confira a chave nos Ajustes.'
        : res.status === 404
          ? 'Modelo não encontrado neste provedor: confira o nome do modelo nos Ajustes.'
          : res.status === 429
            ? 'Limite de uso do provedor atingido: espere um pouco ou troque de modelo.'
            : String(msg).slice(0, 220);
      throw new Error(hint);
    }
    const text = data?.choices?.[0]?.message?.content;
    if (!text || typeof text !== 'string') throw new Error('O modelo respondeu sem texto.');
    return text.trim();
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('O modelo demorou demais para responder. Tente de novo.');
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** Compatibilidade: diagnóstico completo fica em providers.diagnoseConnection. */
export async function testConnection(config: ApiConfig): Promise<string> {
  const d = await diagnoseConnection(config);
  if (!d.ok) throw new Error(d.message);
  return d.message;
}
