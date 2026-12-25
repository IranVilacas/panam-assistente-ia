import { MemoryItem } from './core';

/**
 * RAG local simples (sem servidor e sem embeddings externos):
 * busca por relevância TF-IDF sobre memórias/notas guardadas no aparelho.
 * Só as notas relevantes para a pergunta entram no contexto do modelo,
 * em vez de mandar a memória inteira em toda conversa.
 */

const STOPWORDS = new Set([
  'a', 'o', 'e', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'um', 'uma', 'uns', 'umas', 'para', 'pra', 'por', 'com', 'sem', 'que', 'se',
  'eu', 'voce', 'ele', 'ela', 'meu', 'minha', 'seu', 'sua', 'ao', 'aos', 'as',
  'os', 'foi', 'ser', 'ter', 'como', 'mais', 'muito', 'ja', 'tambem', 'sobre',
  'quando', 'onde', 'qual', 'quais', 'isso', 'isto', 'esse', 'essa', 'este',
]);

export function foldAccents(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function tokenize(text: string): string[] {
  return foldAccents(text.toLocaleLowerCase('pt-BR'))
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

export interface ScoredMemory { memory: MemoryItem; score: number; matched: string[] }

function memoryText(m: MemoryItem): string {
  return [m.title ?? '', m.text, ...(m.tags ?? [])].join(' ');
}

/**
 * Pontua cada memória contra a consulta. Título e tags pesam mais que o corpo.
 * Retorna só itens com alguma relevância, do mais relevante para o menos.
 */
export function searchMemories(query: string, memories: MemoryItem[], limit = 6): ScoredMemory[] {
  const queryTokens = [...new Set(tokenize(query))];
  if (!queryTokens.length || !memories.length) return [];

  const docs = memories.map((m) => tokenize(memoryText(m)));
  const df = new Map<string, number>();
  for (const doc of docs) for (const token of new Set(doc)) df.set(token, (df.get(token) ?? 0) + 1);

  const scored: ScoredMemory[] = [];
  memories.forEach((memory, i) => {
    const body = docs[i];
    const titleTokens = new Set(tokenize([memory.title ?? '', ...(memory.tags ?? [])].join(' ')));
    let score = 0;
    const matched: string[] = [];
    for (const token of queryTokens) {
      const tf = body.filter((t) => t === token).length;
      // Correspondência parcial (ex.: "estudar" x "estudo") vale metade.
      const partial = tf === 0 && body.some((t) => t.startsWith(token.slice(0, 5)) || token.startsWith(t.slice(0, 5)));
      if (tf === 0 && !partial) continue;
      const idf = Math.log(1 + memories.length / (1 + (df.get(token) ?? 0)));
      score += (tf > 0 ? 1 + Math.log(tf) : 0.5) * idf;
      if (titleTokens.has(token)) score += 1.5;
      matched.push(token);
    }
    if (memory.pinned && score > 0) score += 0.5;
    if (score > 0) scored.push({ memory, score, matched });
  });

  return scored.sort((a, b) => b.score - a.score || b.memory.at - a.memory.at).slice(0, limit);
}

/**
 * Monta o bloco de contexto para o prompt: memórias fixadas + relevantes
 * para a pergunta. Se nada for relevante, devolve lista vazia (honesto:
 * o modelo não deve inventar que lembra de algo que não foi guardado).
 */
export function relevantMemories(query: string, memories: MemoryItem[], limit = 6): MemoryItem[] {
  const pinned = memories.filter((m) => m.pinned);
  const found = searchMemories(query, memories, limit).map((s) => s.memory);
  const seen = new Set<string>();
  const out: MemoryItem[] = [];
  for (const m of [...found, ...pinned]) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
    if (out.length >= limit) break;
  }
  return out;
}

export function memoryContextBlock(query: string, memories: MemoryItem[], limit = 6): string {
  const relevant = relevantMemories(query, memories, limit);
  if (!relevant.length) return '- (nenhuma memória relevante para esta pergunta)';
  return relevant
    .map((m) => `- ${m.title ? `${m.title}: ` : ''}${m.text}${m.tags?.length ? ` [${m.tags.join(', ')}]` : ''}`)
    .join('\n');
}
