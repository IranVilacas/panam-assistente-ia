import { AssistantSettings, MemoryItem, TaskItem, uid } from './core';
import { memoryContextBlock } from './rag';

export type AgentId = 'geral' | 'jogos' | 'sites' | 'carreira' | 'pesquisa' | 'organizacao' | 'automacao';
export type Risk = 'segura' | 'aprovacao' | 'bloqueada';

export interface AgentDef {
  id: AgentId; name: string; emoji: string; mission: string; skills: string[]; tools: string[]; instructions: string;
}
export interface ToolDef { id: string; name: string; risk: Risk; description: string }
export interface Artifact {
  id: string; kind: 'jogo' | 'site' | 'curriculo' | 'carta' | 'email' | 'documento';
  title: string; filename: string; content: string; at: number;
}
export interface Proposal {
  id: string; title: string; detail: string; tool: string; payload: Record<string, string>;
  status: 'pendente' | 'aprovada' | 'recusada' | 'executada' | 'falhou'; at: number; result?: string;
}
export interface Automation { id: string; name: string; schedule: string; enabled: boolean; action: string }
export interface AuditEntry { id: string; text: string; at: number }

export const AGENTS: AgentDef[] = [
  { id: 'geral', name: 'Panam Geral', emoji: '💬', mission: 'Responder perguntas, conversar e coordenar os outros agentes.', skills: ['perguntas', 'explicações', 'planos'], tools: ['browser.search', 'files.generate', 'tasks.manage'] , instructions: 'Responda a pergunta de forma direta primeiro; depois, se ajudar, um exemplo curto. Se não souber, diga que não sabe e como conferir. Nunca invente fato, preço, data ou link.'},
  { id: 'jogos', name: 'Agente de Jogos', emoji: '🎮', mission: 'Elaborar jogos jogáveis, regras, fases, personagens e código.', skills: ['game design', 'HTML/Canvas', 'balanceamento'], tools: ['files.generate', 'github.create_repo', 'browser.search'] , instructions: 'Entregue jogo jogável e completo (HTML/Canvas em um arquivo), com objetivo, controles, vitória/derrota e dificuldade crescente. Código comentado em pt-BR e sem bibliotecas externas.'},
  { id: 'sites', name: 'Agente de Sites', emoji: '🌐', mission: 'Criar sites, landing pages, portfólios e lojas simples.', skills: ['HTML/CSS/JS', 'design responsivo', 'SEO básico'], tools: ['files.generate', 'github.create_repo', 'browser.search'] , instructions: 'Entregue site completo em um arquivo HTML responsivo, com título claro, seções, chamada para ação e acessibilidade básica (contraste, textos alternativos, foco visível). Sem inventar depoimentos ou números.'},
  { id: 'carreira', name: 'Agente de Carreira', emoji: '💼', mission: 'Preparar currículos, cartas, candidaturas e entrevistas. Enviar só com sua aprovação.', skills: ['currículo ATS', 'carta de apresentação', 'entrevistas'], tools: ['files.generate', 'email.draft', 'job.apply', 'browser.search'] , instructions: 'Use somente experiências e formações que o usuário confirmou; o que faltar, marque [completar]. Currículo de 1 página com palavras-chave da vaga e verbos de ação. Nunca invente experiência, certificação ou fluência.'},
  { id: 'pesquisa', name: 'Agente de Pesquisa', emoji: '🔎', mission: 'Pesquisar na web, comparar opções e resumir com fontes.', skills: ['busca', 'comparação', 'resumo'], tools: ['browser.search', 'files.generate'] , instructions: 'Compare opções com critérios claros (preço, prazo, prós, contras) e diga o que precisa ser confirmado na fonte oficial. Sem acesso à web neste app, monte a busca e peça o resultado de volta em vez de inventar dados atuais.'},
  { id: 'organizacao', name: 'Agente de Organização', emoji: '🗂️', mission: 'Tarefas, lembretes, calendário, e-mails e arquivos.', skills: ['agenda', 'priorização', 'rascunhos'], tools: ['tasks.manage', 'calendar.create', 'email.draft', 'files.generate'] , instructions: 'Transforme pedidos vagos em tarefas com próximo passo, prazo e prioridade. Confirme datas e horários antes de sugerir lembrete. Rascunhos de e-mail curtos e educados.'},
  { id: 'automacao', name: 'Agente de Automação', emoji: '🤖', mission: 'Rotinas repetidas, GitHub, revisões semanais e lembretes automáticos.', skills: ['rotinas', 'GitHub', 'revisões'], tools: ['github.list_repos', 'github.create_issue', 'tasks.manage', 'calendar.create'] , instructions: 'Defina gatilho, frequência, ação e como desligar. Toda rotina externa começa desligada e só roda com aprovação. Registre o que foi feito no histórico.'},
];

export const TOOLS: ToolDef[] = [
  { id: 'browser.search', name: 'Pesquisar no navegador', risk: 'segura', description: 'Abre busca web; não envia dados pessoais.' },
  { id: 'files.generate', name: 'Gerar arquivos/projetos', risk: 'segura', description: 'Cria jogo, site, currículo ou documento localmente.' },
  { id: 'tasks.manage', name: 'Tarefas e lembretes', risk: 'segura', description: 'Cria e conclui tarefas neste aparelho.' },
  { id: 'github.list_repos', name: 'Listar repositórios GitHub', risk: 'segura', description: 'Leitura com token de acesso limitado (nunca senha).' },
  { id: 'email.draft', name: 'Rascunho de e-mail', risk: 'segura', description: 'Prepara o texto; enviar exige aprovação.' },
  { id: 'github.create_repo', name: 'Criar repositório/publicar', risk: 'aprovacao', description: 'Publicação externa: só após você aprovar.' },
  { id: 'github.create_issue', name: 'Abrir issue no GitHub', risk: 'aprovacao', description: 'Escrita externa: só após você aprovar.' },
  { id: 'email.send', name: 'Enviar e-mail', risk: 'aprovacao', description: 'Abre seu app de e-mail com tudo pronto; você confirma o envio.' },
  { id: 'job.apply', name: 'Candidatar-se a vaga', risk: 'aprovacao', description: 'Prepara currículo/carta e abre a vaga; envio final é seu.' },
  { id: 'calendar.create', name: 'Criar evento no calendário', risk: 'aprovacao', description: 'Abre o calendário com evento pronto para confirmar.' },
  { id: 'account.password', name: 'Usar sua senha', risk: 'bloqueada', description: 'Nunca. Use OAuth ou token limitado no cofre do aparelho.' },
  { id: 'money.spend', name: 'Gastar/pagar', risk: 'bloqueada', description: 'Nunca sem você fazer o pagamento na loja/banco.' },
];

export const toolById = (id: string) => TOOLS.find((t) => t.id === id);
export const agentById = (id: AgentId) => AGENTS.find((a) => a.id === id) ?? AGENTS[0];

export interface Classification {
  agent: AgentId; intent: string; plan: string[]; tools: string[]; needsApproval: boolean;
}

const SENSITIVE = /(envia|enviar|manda|mandar).{0,30}(curr[ií]culo|e-?mail)|candidat|publica|postar|apaga|exclui|deleta|compra|paga|assina/i;

export function classifyRequest(text: string): Classification {
  const t = text.toLocaleLowerCase('pt-BR');
  const sensitive = SENSITIVE.test(t);
  if (/jogo|game|fases?|personagens?/.test(t)) {
    return { agent: 'jogos', intent: 'criar-jogo', tools: ['files.generate', ...(sensitive ? ['github.create_repo'] : [])], needsApproval: sensitive,
      plan: ['Definir tema e regras', 'Gerar jogo jogável (HTML/Canvas)', 'Salvar em Projetos', ...(sensitive ? ['Pedir sua aprovação para publicar no GitHub'] : [])] };
  }
  if (/site|landing|portf[oó]lio|loja virtual|p[aá]gina/.test(t)) {
    return { agent: 'sites', intent: 'criar-site', tools: ['files.generate', ...(sensitive ? ['github.create_repo'] : [])], needsApproval: sensitive,
      plan: ['Definir objetivo e seções', 'Gerar site responsivo completo', 'Salvar em Projetos', ...(sensitive ? ['Pedir sua aprovação para publicar'] : [])] };
  }
  if (/curr[ií]culo|candidat|vaga|emprego|entrevista|linkedin/.test(t)) {
    return { agent: 'carreira', intent: 'carreira', tools: ['files.generate', 'email.draft', ...(sensitive ? ['job.apply'] : [])], needsApproval: sensitive,
      plan: ['Montar currículo ATS com seus dados salvos', 'Preparar carta de apresentação', 'Salvar em Projetos', ...(sensitive ? ['Pedir sua aprovação antes de enviar/candidatar'] : [])] };
  }
  if (/pesquis|procura|busca|compara|pre[cç]o|not[ií]cia/.test(t)) {
    return { agent: 'pesquisa', intent: 'pesquisar', tools: ['browser.search'], needsApproval: false,
      plan: ['Montar a busca', 'Abrir no navegador', 'Resumir o que você trouxer de volta'] };
  }
  if (/agenda|calend[aá]rio|e-?mail|reuni[aã]o|compromisso/.test(t)) {
    return { agent: 'organizacao', intent: 'organizar', tools: ['tasks.manage', 'calendar.create', 'email.draft'], needsApproval: sensitive,
      plan: ['Entender data/hora e participantes', 'Preparar evento/rascunho', ...(sensitive ? ['Pedir sua aprovação para enviar/confirmar'] : ['Salvar como tarefa'])] };
  }
  if (/automatiz|rotina|todo dia|toda semana|github|reposit[oó]rio/.test(t)) {
    return { agent: 'automacao', intent: 'automacao', tools: ['tasks.manage', 'github.list_repos'], needsApproval: sensitive,
      plan: ['Definir gatilho e frequência', 'Salvar automação', 'Registrar no histórico'] };
  }
  return { agent: 'geral', intent: 'pergunta', tools: ['browser.search'], needsApproval: sensitive,
    plan: ['Entender a pergunta', 'Responder com o modelo conectado ou modo demo'] };
}

export function makeProposal(title: string, detail: string, tool: string, payload: Record<string, string> = {}): Proposal {
  return { id: uid(), title, detail, tool, payload, status: 'pendente', at: Date.now() };
}

/** Regra de ouro: ferramenta de risco "aprovacao" nunca executa sem proposta aprovada; "bloqueada" nunca executa. */
export function canExecute(toolId: string, proposal?: Proposal): boolean {
  const tool = toolById(toolId);
  if (!tool || tool.risk === 'bloqueada') return false;
  if (tool.risk === 'segura') return true;
  return proposal?.status === 'aprovada' && proposal.tool === toolId;
}

export const defaultAutomations: Automation[] = [
  { id: 'resumo-dia', name: 'Resumo do dia', schedule: 'Todo dia às 8h', enabled: false, action: 'Listar tarefas e lembretes do dia' },
  { id: 'revisar-candidaturas', name: 'Revisar candidaturas', schedule: 'Toda segunda às 9h', enabled: false, action: 'Lembrar de checar respostas de recrutadores' },
  { id: 'revisar-github', name: 'Revisar GitHub', schedule: 'Toda sexta às 18h', enabled: false, action: 'Listar repositórios e sugerir melhorias' },
  { id: 'backup-memoria', name: 'Backup da memória', schedule: 'Todo domingo às 20h', enabled: false, action: 'Exportar memórias e tarefas para compartilhar' },
];

export function agentSystemPrompt(
  agent: AgentId,
  settings: AssistantSettings,
  memories: MemoryItem[],
  tasks: TaskItem[],
  query = '',
): string {
  const a = agentById(agent);
  const detail = {
    curta: 'Respostas curtas: no máximo um parágrafo ou lista breve, salvo pedido contrário.',
    equilibrada: 'Respostas equilibradas: direto ao ponto, com o passo a passo essencial.',
    detalhada: 'Respostas detalhadas: explique o porquê, dê exemplos e feche com a próxima ação.',
  }[settings.detail ?? 'equilibrada'];
  const mem = settings.useMemoryRag === false
    ? (memories.slice(-20).map((m) => `- ${m.text}`).join('\n') || '- (nenhuma)')
    : memoryContextBlock(query, memories);
  const open = tasks.filter((t) => !t.done).slice(0, 15).map((t) => `- ${t.title}`).join('\n') || '- (nenhuma)';
  return [
    `Você é ${settings.assistantName}, assistente particular de ${settings.userName}, atuando como ${a.name}.`,
    `Missão: ${a.mission}`,
    `Instruções do agente: ${a.instructions}`,
    'Responda em português do Brasil. Entregue trabalho pronto (código, texto, plano), não só teoria.',
    detail,
    'Qualidade: confira o que escreveu antes de responder; se algo for incerto, marque como incerto em vez de afirmar. Não invente acesso a contas, arquivos ou mensagens fora deste app.',
    'REGRA DE SEGURANÇA: nunca peça senha, código de verificação, CPF ou dados de pagamento. Ações externas (enviar e-mail/currículo, candidatar, publicar, apagar, gastar) só acontecem depois da aprovação explícita do usuário na aba Ações. Prepare tudo e peça aprovação.',
    'Se faltar integração, diga o passo exato para conectar (OAuth/token limitado no cofre do aparelho).',
    `Memórias locais relevantes para esta pergunta:\n${mem}`,
    `Tarefas abertas:\n${open}`,
  ].join('\n');
}
