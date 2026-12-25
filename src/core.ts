export type Role = 'user' | 'assistant';
export interface ChatMessage { id: string; role: Role; text: string; at: number }
export interface MemoryItem { id: string; text: string; at: number; title?: string; tags?: string[]; pinned?: boolean }
export interface TaskItem {
  id: string;
  title: string;
  done: boolean;
  remindAt?: number;
  notificationId?: string;
  at: number;
}
export interface AssistantSettings {
  assistantName: string;
  userName: string;
  tone: 'direta' | 'carinhosa' | 'engracada' | 'profissional';
  mode: 'demo' | 'api';
  endpoint: string;
  model: string;
  voiceOn: boolean;
  providerId: string;
  detail: 'curta' | 'equilibrada' | 'detalhada';
  useMemoryRag: boolean;
}
export const defaultSettings: AssistantSettings = {
  assistantName: 'Panam',
  userName: 'Iran',
  tone: 'direta',
  mode: 'demo',
  endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai',
  model: 'gemini-2.5-flash',
  voiceOn: false,
  providerId: 'gemini',
  detail: 'equilibrada',
  useMemoryRag: true,
};
export type BrainAction =
  | { type: 'memory.add'; text: string }
  | { type: 'task.add'; title: string; remindAt?: number }
  | { type: 'task.complete'; index: number }
  | { type: 'none' };
export interface BrainResult { reply: string; action: BrainAction }

export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
const lower = (s: string) => clean(s).toLocaleLowerCase('pt-BR');

export function parseReminder(text: string, now = new Date()): { title: string; remindAt?: number } {
  const original = clean(text);
  const t = lower(original);
  let remindAt: number | undefined;
  const rel = t.match(/em\s+(\d+)\s*(minutos?|min|horas?|h)\b/);
  if (rel) {
    const n = Number(rel[1]);
    remindAt = now.getTime() + n * (rel[2].startsWith('h') ? 3600000 : 60000);
  } else {
    const time = t.match(/(?:às|as|a)\s*(\d{1,2})(?::|h)?(\d{2})?\s*h?\b/) || t.match(/\b(\d{1,2}):(\d{2})\b/);
    if (time) {
      const d = new Date(now);
      d.setHours(Number(time[1]), Number(time[2] || 0), 0, 0);
      if (t.includes('amanhã') || t.includes('amanha')) d.setDate(d.getDate() + 1);
      else if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
      remindAt = d.getTime();
    } else if (t.includes('amanhã') || t.includes('amanha')) {
      const d = new Date(now); d.setDate(d.getDate() + 1); d.setHours(9, 0, 0, 0);
      remindAt = d.getTime();
    }
  }
  let title = original
    .replace(/^(me\s+)?lembra(r)?\s+(de\s+|que\s+)?/i, '')
    .replace(/(amanhã|amanha|hoje)/gi, '')
    .replace(/(às|as)\s*\d{1,2}(:|h)?\d{0,2}\s*h?/gi, '')
    .replace(/\bem\s+\d+\s*(minutos?|min|horas?|h)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!]+$/, '');
  if (!title) title = 'Lembrete';
  title = title.charAt(0).toUpperCase() + title.slice(1);
  return { title, remindAt };
}

export function formatWhen(ts?: number): string {
  if (!ts) return 'sem horário';
  return new Date(ts).toLocaleString('pt-BR', {
    weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
  });
}

export function demoBrain(
  input: string,
  ctx: { settings: AssistantSettings; memories: MemoryItem[]; tasks: TaskItem[]; now?: Date },
): BrainResult {
  const text = clean(input);
  const t = lower(text);
  const { settings, memories, tasks } = ctx;
  const name = settings.userName || 'Iran';
  const now = ctx.now ?? new Date();

  const mem = text.match(/^(?:lembra|guarde|guarda|salva|anota)\s+(?:na\s+mem[oó]ria\s+)?que\s+(.+)$/i)
    || text.match(/^mem[oó]ria:\s*(.+)$/i);
  if (mem) {
    const fact = clean(mem[1]).replace(/[.!]+$/, '');
    return { reply: `Guardado na minha memória, ${name}: ${fact}.`, action: { type: 'memory.add', text: fact } };
  }
  const about = t.match(/(?:o que (?:você|voce) lembra|lembra) (?:sobre|de) (.+?)\??$/);
  if (about && memories.length) {
    const fold = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const terms = fold(about[1]).split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    const hits = memories.filter((m) => terms.some((w) => fold(`${m.title ?? ''} ${m.text} ${(m.tags ?? []).join(' ')}`.toLocaleLowerCase('pt-BR')).includes(w)));
    return {
      reply: hits.length
        ? `Sobre isso eu lembro:\n${hits.map((m, i) => `${i + 1}. ${m.title ? `${m.title}: ` : ''}${m.text}`).join('\n')}`
        : `Não tenho nada guardado sobre “${about[1]}”. Fala “lembra que...” que eu guardo aqui no aparelho.`,
      action: { type: 'none' },
    };
  }
  if (/o que (você|voce) lembra|suas mem[oó]rias|lista.*mem[oó]ria/.test(t)) {
    return {
      reply: memories.length
        ? `Eu lembro disso:\n${memories.map((m, i) => `${i + 1}. ${m.text}`).join('\n')}`
        : 'Minha memória local ainda está vazia. Fala “lembra que...” que eu guardo aqui no aparelho.',
      action: { type: 'none' },
    };
  }
  if (/^(me\s+)?lembra(r)?\b/.test(t) && !/^lembra\s+que\b/.test(t)) {
    const parsed = parseReminder(text, now);
    return {
      reply: parsed.remindAt
        ? `Fechado, ${name}. Vou te lembrar: ${parsed.title} — ${formatWhen(parsed.remindAt)}.`
        : `Anotei como tarefa, ${name}: ${parsed.title}. Se quiser horário, fala “me lembra de ... amanhã às 9h”.`,
      action: { type: 'task.add', title: parsed.title, remindAt: parsed.remindAt },
    };
  }
  const task = text.match(/^(?:cria|criar|adiciona|adicionar|nova)\s+tarefa[:\s]+(.+)$/i)
    || text.match(/^tarefa:\s*(.+)$/i);
  if (task) {
    const title = clean(task[1]).replace(/[.!]+$/, '');
    return { reply: `Tarefa criada, ${name}: ${title}.`, action: { type: 'task.add', title } };
  }
  const done = t.match(/(?:conclui|concluir|termina|marca).*tarefa\s*(\d+)/);
  if (done) {
    const index = Number(done[1]) - 1;
    const open = tasks.filter((x) => !x.done);
    if (!open[index]) return { reply: 'Não achei essa tarefa aberta. Pede “lista tarefas” para ver os números.', action: { type: 'none' } };
    return { reply: `Boa, ${name}. Concluí: ${open[index].title}.`, action: { type: 'task.complete', index } };
  }
  if (/lista.*tarefa|minhas tarefas|o que tenho (pra|para) fazer/.test(t)) {
    const open = tasks.filter((x) => !x.done);
    return {
      reply: open.length
        ? `Suas tarefas abertas:\n${open.map((x, i) => `${i + 1}. ${x.title}${x.remindAt ? ` (${formatWhen(x.remindAt)})` : ''}`).join('\n')}`
        : 'Nenhuma tarefa aberta. Manda “cria tarefa ...” que eu organizo.',
      action: { type: 'none' },
    };
  }
  if (/^(oi|olá|ola|eai|eaí|bom dia|boa tarde|boa noite)\b/.test(t)) {
    const open = tasks.filter((x) => !x.done).length;
    return {
      reply: `Oi, ${name}. Sou a ${settings.assistantName}, sua assistente particular neste aparelho. ${open ? `Você tem ${open} tarefa(s) aberta(s).` : 'Quer criar uma tarefa, guardar uma memória ou só conversar?'}`,
      action: { type: 'none' },
    };
  }
  if (/que horas|hora agora|data de hoje|que dia/.test(t)) {
    return { reply: `Agora é ${now.toLocaleString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' })}.`, action: { type: 'none' } };
  }
  if (/quem (é|e) você|seu nome/.test(t)) {
    return {
      reply: `Sou a ${settings.assistantName}, uma assistente particular criada para você. Guardo memória e tarefas localmente e, se você conectar uma chave de API nos Ajustes, converso com o modelo que escolher.`,
      action: { type: 'none' },
    };
  }
  if (/ajuda|o que (você|voce) faz|comandos/.test(t)) {
    return {
      reply: 'Eu consigo:\n• “lembra que eu gosto de café” — guardo na memória local\n• “cria tarefa revisar currículo” — crio tarefa\n• “me lembra de estudar amanhã às 9h” — crio lembrete\n• “lista tarefas” / “o que você lembra”\n• Nos Ajustes, conecte sua chave para respostas de IA de verdade.',
      action: { type: 'none' },
    };
  }
  if (/obrigad/.test(t)) return { reply: `Por nada, ${name}. Tô aqui.`, action: { type: 'none' } };
  if (/tchau|até mais|ate mais/.test(t)) return { reply: `Até mais, ${name}. Suas tarefas e memórias ficam salvas aqui.`, action: { type: 'none' } };

  const toneLine = settings.tone === 'carinhosa'
    ? 'Estou no modo demo offline, mas continuo cuidando das suas tarefas e memórias.'
    : settings.tone === 'engracada'
      ? 'Meu cérebro de nuvem está desligado, mas meu bloco de notas está afiado.'
      : settings.tone === 'profissional'
        ? 'Estou operando em modo demo local, sem modelo externo conectado.'
        : 'Estou no modo demo offline.';
  return {
    reply: `${toneLine} Para eu responder qualquer assunto, abre Ajustes e conecta sua chave de API. Enquanto isso, posso guardar memórias, criar tarefas e lembretes — manda “ajuda” para ver exemplos.`,
    action: { type: 'none' },
  };
}

export function systemPrompt(settings: AssistantSettings, memories: MemoryItem[], tasks: TaskItem[]): string {
  const tone = {
    direta: 'direta, prática e sem enrolação',
    carinhosa: 'carinhosa, acolhedora e prática',
    engracada: 'leve, bem-humorada e prática',
    profissional: 'profissional, clara e objetiva',
  }[settings.tone];
  const mem = memories.slice(-30).map((m) => `- ${m.text}`).join('\n') || '- (nenhuma)';
  const open = tasks.filter((t) => !t.done).slice(0, 20)
    .map((t) => `- ${t.title}${t.remindAt ? ` (${formatWhen(t.remindAt)})` : ''}`).join('\n') || '- (nenhuma)';
  return [
    `Você é ${settings.assistantName}, assistente particular de ${settings.userName}.`,
    `Personalidade: ${tone}. Responda em português do Brasil, de forma curta e útil, salvo pedido contrário.`,
    'Você não é a Muse nem tem acesso a contas, arquivos ou mensagens fora deste app. Não invente acesso.',
    'Quando o usuário pedir para lembrar/criar tarefa, confirme; o app também registra localmente.',
    `Memórias locais do usuário:\n${mem}`,
    `Tarefas abertas:\n${open}`,
  ].join('\n');
}

export function normalizeEndpoint(endpoint: string): string {
  return endpoint.trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
}
