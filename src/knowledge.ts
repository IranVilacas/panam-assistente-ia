import { Artifact } from './agents';
import { uid } from './core';
import { slugify } from './generators';

export interface KnowledgePack { id: string; title: string; keywords: string[]; answer: string }

export const KNOWLEDGE: KnowledgePack[] = [
  { id: 'programacao', title: 'Programação', keywords: ['programa', 'código', 'codigo', 'javascript', 'python', 'java', 'bug', 'api'],
    answer: 'Para programar bem: 1) entenda o problema em uma frase; 2) divida em passos pequenos; 3) escreva a versão mais simples que funciona; 4) teste com casos reais; 5) melhore nomes e organize. JavaScript serve para web/apps, Python para automação/dados, Java/C# para sistemas de empresas. Peça “cria um site”, “cria um jogo” ou “gera código Python para...” que eu entrego pronto.' },
  { id: 'carreira', title: 'Carreira e vagas', keywords: ['emprego', 'vaga', 'currículo', 'curriculo', 'entrevista', 'linkedin', 'salário', 'salario'],
    answer: 'Estratégia de emprego: currículo de 1 página focado na vaga (palavras-chave da descrição), portfólio com projetos reais no GitHub, candidaturas só em vagas compatíveis, carta curta personalizada e preparo de entrevista com exemplos reais. Nunca invente experiência. Eu preparo currículo/carta e só envio/candidato com sua aprovação na aba Ações.' },
  { id: 'jogos', title: 'Criar jogos', keywords: ['jogo', 'game', 'fases', 'personagem', 'unity', 'godot'],
    answer: 'Um jogo bom precisa de: objetivo claro, controle simples, dificuldade crescente, recompensa visual/sonora e partida curta. Comece pelo protótipo jogável, teste com pessoas reais e só depois capriche no visual. Peça “cria um jogo chamado...” que eu gero um jogável em HTML na hora.' },
  { id: 'sites', title: 'Sites e marketing', keywords: ['site', 'marketing', 'instagram', 'youtube', 'tiktok', 'vender', 'loja', 'tráfego', 'trafego'],
    answer: 'Site que vende: título claro do benefício, prova (projetos/depoimentos), chamada para ação visível e contato fácil. Conteúdo: poste com constância, mostre bastidores e resultados, responda comentários e reaproveite o mesmo vídeo em várias redes. Peça “cria um site chamado...” que eu gero completo.' },
  { id: 'estudos', title: 'Estudos e inglês', keywords: ['estudar', 'estudo', 'inglês', 'ingles', 'aprender', 'curso', 'prova'],
    answer: 'Aprender rápido: sessões curtas diárias (25–50 min), prática ativa (fazer, não só assistir), revisão espaçada e um projeto real para aplicar. Inglês: 15 min de escuta + 10 frases faladas em voz alta por dia valem mais que 3h uma vez por semana. Posso criar tarefas e lembretes de estudo.' },
  { id: 'financas', title: 'Dinheiro (básico)', keywords: ['dinheiro', 'finança', 'financa', 'investir', 'economizar', 'dívida', 'divida', 'imposto'],
    answer: 'Base financeira: anote gastos por 30 dias, quite dívidas caras primeiro, monte reserva de 3–6 meses e só então invista no simples e regulado. Desconfie de promessa de ganho fácil. Imposto: declare renda do exterior legalmente; esconder renda é crime. Para decisões grandes, fale com contador.' },
  { id: 'saude', title: 'Saúde e treino (geral)', keywords: ['treino', 'academia', 'emagrecer', 'dieta', 'saúde', 'saude', 'musculação', 'musculacao'],
    answer: 'Base: treino de força 3x/semana com progressão, cardio leve nos outros dias, proteína em todas as refeições, sono de 7–9h e água. Dor aguda, tontura ou dor no peito = pare e procure médico. Isso é orientação geral, não substitui profissional de saúde.' },
  { id: 'seguranca', title: 'Segurança digital', keywords: ['senha', 'golpe', 'hacker', 'segurança', 'seguranca', 'vírus', 'virus', 'phishing'],
    answer: 'Proteção: senhas únicas + verificação em duas etapas, nunca passe código por chat/telefone, desconfie de link com urgência e confira o remetente. Eu nunca peço sua senha: integrações usam OAuth ou token limitado guardado no cofre do aparelho.' },
  { id: 'ia', title: 'Inteligência artificial', keywords: ['inteligência artificial', 'inteligencia artificial', 'chatgpt', 'modelo de ia', 'prompt'],
    answer: 'IA generativa prevê texto/código a partir de padrões: é ótima para rascunhar, resumir, programar e planejar, mas pode errar fatos — confira números, datas e links. Prompt bom = objetivo + contexto + formato desejado + exemplos. Conecte sua chave em Ajustes para respostas completas.' },
];

export function searchKnowledge(text: string): KnowledgePack | undefined {
  const t = text.toLocaleLowerCase('pt-BR');
  let best: KnowledgePack | undefined; let bestScore = 0;
  for (const pack of KNOWLEDGE) {
    const score = pack.keywords.filter((k) => t.includes(k)).length;
    if (score > bestScore) { best = pack; bestScore = score; }
  }
  return bestScore > 0 ? best : undefined;
}

/** Transforma qualquer pedido em plano executável com checklist. */
export function planArtifact(request: string): Artifact {
  const content = `# Plano: ${request}

## Objetivo
${request}

## Passo a passo
- [ ] 1. Definir o resultado final em uma frase (o que é “pronto”?)
- [ ] 2. Listar o que já tenho (dados, contas, arquivos, tempo)
- [ ] 3. Dividir em tarefas de até 1 hora
- [ ] 4. Fazer a primeira versão simples e testar
- [ ] 5. Pedir feedback / revisar erros
- [ ] 6. Melhorar e finalizar
- [ ] 7. Publicar/enviar — somente com minha aprovação na aba Ações

## Riscos e cuidados
- Não compartilhar senhas/códigos; usar OAuth ou token limitado.
- Confirmar preços, datas e regras na fonte oficial antes de decidir.
- Ações externas (enviar, publicar, candidatar, pagar) exigem aprovação.

## Próxima ação (hoje)
Começar pelo passo 1 e criar a primeira tarefa no app.
`;
  return { id: uid(), kind: 'documento', title: `Plano — ${request.slice(0, 40)}`, filename: `plano-${slugify(request)}.md`, content, at: Date.now() };
}

export function codeArtifact(request: string): Artifact {
  const t = request.toLocaleLowerCase('pt-BR');
  const isPython = /python/.test(t);
  const content = isPython
    ? `# Gerado pela Panam Assistente — pedido: ${request}\n\ndef main():\n    print("Olá, Iran!")\n    # TODO: implemente a lógica pedida aqui, em passos pequenos e testáveis.\n\nif __name__ == "__main__":\n    main()\n`
    : `// Gerado pela Panam Assistente — pedido: ${request}\n\nfunction main() {\n  console.log('Olá, Iran!');\n  // TODO: implemente a lógica pedida aqui, em passos pequenos e testáveis.\n}\n\nmain();\n`;
  return { id: uid(), kind: 'documento', title: `Código — ${request.slice(0, 40)}`, filename: isPython ? 'codigo.py' : 'codigo.js', content, at: Date.now() };
}

export const LIMITS = [
  'Não peço nem uso sua senha, código de verificação ou CPF.',
  'Enviar e-mail/currículo, candidatar, publicar e apagar só com sua aprovação na aba Ações.',
  'Não gasto seu dinheiro nem assino serviços por você.',
  'Não ajudo com golpe, invasão, pirataria, sonegação ou conteúdo ilegal — ofereço o caminho legal.',
  'Posso errar fatos: confira preços, datas e regras na fonte oficial.',
  'Sem chave de IA conectada, respondo com conhecimento offline e geradores locais.',
];
