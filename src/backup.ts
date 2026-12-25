import { AssistantSettings, MemoryItem, TaskItem } from './core';
import { Artifact, Automation } from './agents';

/**
 * Backup exportável SEM segredos: chave de API e token do GitHub nunca
 * entram no arquivo, mesmo que algum campo estranho venha nos ajustes.
 */
export interface BackupV4 {
  app: 'panam-assistente';
  version: 4;
  exportedAt: string;
  memories: MemoryItem[];
  tasks: TaskItem[];
  artifacts: Artifact[];
  automations: Automation[];
  settings: AssistantSettings;
}

const SECRET_KEYS = /api[-_]?key|token|secret|password|senha|authorization/i;

export function stripSecrets<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => stripSecrets(v)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEYS.test(k)) continue;
      out[k] = stripSecrets(v);
    }
    return out as T;
  }
  return value;
}

export function createBackup(input: {
  memories: MemoryItem[];
  tasks: TaskItem[];
  artifacts: Artifact[];
  automations: Automation[];
  settings: AssistantSettings;
}): BackupV4 {
  return stripSecrets({
    app: 'panam-assistente' as const,
    version: 4 as const,
    exportedAt: new Date().toISOString(),
    memories: input.memories,
    tasks: input.tasks,
    artifacts: input.artifacts,
    automations: input.automations,
    settings: input.settings,
  });
}

export interface ParsedBackup {
  memories?: MemoryItem[];
  tasks?: TaskItem[];
  artifacts?: Artifact[];
  automations?: Automation[];
  settings?: Partial<AssistantSettings>;
}

/** Aceita backup v3 e v4; rejeita qualquer outra coisa com mensagem clara. */
export function parseBackup(text: string): ParsedBackup {
  let data: any;
  try { data = JSON.parse(text); } catch { throw new Error('Backup inválido: não é um JSON válido.'); }
  if (!data || data.app !== 'panam-assistente') throw new Error('Backup inválido: não é um backup da Panam Assistente.');
  if (![3, 4].includes(data.version)) throw new Error(`Versão de backup não suportada: ${data.version}.`);
  const clean = stripSecrets(data);
  return {
    memories: Array.isArray(clean.memories) ? clean.memories : undefined,
    tasks: Array.isArray(clean.tasks) ? clean.tasks : undefined,
    artifacts: Array.isArray(clean.artifacts) ? clean.artifacts : undefined,
    automations: Array.isArray(clean.automations) ? clean.automations : undefined,
    settings: clean.settings && typeof clean.settings === 'object' ? clean.settings : undefined,
  };
}
