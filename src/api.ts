import { AssistantSettings, ChatMessage, MemoryItem, TaskItem, normalizeEndpoint, systemPrompt } from './core';

export interface ApiConfig { endpoint: string; model: string; apiKey: string }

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
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(`${endpoint}/chat/completions`, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model.trim(),
        temperature: 0.7,
        messages: [
          { role: 'system', content: extraSystem ?? systemPrompt(settings, memories, tasks) },
          ...history.slice(-14).map((m) => ({ role: m.role, content: m.text })),
        ],
      }),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || data?.message || `HTTP ${res.status}`;
      throw new Error(String(msg).slice(0, 220));
    }
    const text = data?.choices?.[0]?.message?.content;
    if (!text || typeof text !== 'string') throw new Error('O modelo respondeu sem texto.');
    return text.trim();
  } finally {
    clearTimeout(timer);
  }
}

export async function testConnection(config: ApiConfig): Promise<string> {
  const endpoint = normalizeEndpoint(config.endpoint);
  const headers: Record<string, string> = {};
  if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`;
  const res = await fetch(`${endpoint}/models`, { headers });
  if (!res.ok) throw new Error(`Falha ao conectar: HTTP ${res.status}`);
  return 'Conexão OK. Endpoint respondeu.';
}

export const providerPresets = [
  { name: 'OpenAI', endpoint: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { name: 'OpenRouter', endpoint: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini' },
  { name: 'Groq', endpoint: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  { name: 'Ollama local', endpoint: 'http://localhost:11434/v1', model: 'llama3.1' },
];
