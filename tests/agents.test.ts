import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AGENTS, TOOLS, canExecute, classifyRequest, makeProposal } from '../src/agents';
import { generateGameArtifact, generateResumeArtifact, generateSiteArtifact, googleCalendarUrl, mailtoUrl, searchUrl, slugify } from '../src/generators';
import { LIMITS, planArtifact, searchKnowledge } from '../src/knowledge';

test('tem agentes especialistas e ferramentas com risco', () => {
  assert.ok(AGENTS.length >= 7);
  assert.ok(TOOLS.some((t) => t.risk === 'bloqueada'));
  assert.ok(TOOLS.some((t) => t.risk === 'aprovacao'));
});
test('roteia jogo, site e carreira', () => {
  assert.equal(classifyRequest('cria um jogo de corrida').agent, 'jogos');
  assert.equal(classifyRequest('cria um site portfólio').agent, 'sites');
  assert.equal(classifyRequest('prepara meu currículo').agent, 'carreira');
  assert.equal(classifyRequest('pesquisa preço de notebook').agent, 'pesquisa');
});
test('ação externa exige aprovação', () => {
  const c = classifyRequest('envia meu currículo para vagas de desenvolvedor');
  assert.equal(c.needsApproval, true);
  const p = makeProposal('Enviar candidatura', 'detalhe', 'job.apply');
  assert.equal(canExecute('job.apply', p), false);
  assert.equal(canExecute('job.apply', { ...p, status: 'aprovada' }), true);
  assert.equal(canExecute('account.password', { ...p, tool: 'account.password', status: 'aprovada' }), false);
  assert.equal(canExecute('browser.search'), true);
});
test('gera jogo e site jogáveis/completos', () => {
  const g = generateGameArtifact('cria um jogo chamado Caça-Estrelas');
  assert.match(g.content, /canvas/); assert.match(g.filename, /\.html$/);
  const s = generateSiteArtifact('cria um site chamado Meu Portfólio', 'Iran');
  assert.match(s.content, /Meu Portfólio/); assert.match(s.content, /viewport/);
});
test('gera currículo ATS sem inventar', () => {
  const r = generateResumeArtifact({ name: 'Iran', role: 'Dev Jr', skills: ['Java', 'SQL'], experience: ['Projeto X'] });
  assert.match(r.content, /Habilidades/); assert.match(r.content, /Java/);
});
test('urls de integração', () => {
  assert.match(searchUrl('vagas java'), /google\.com\/search/);
  assert.match(mailtoUrl('a@b.com', 'Oi', 'texto'), /^mailto:/);
  assert.match(googleCalendarUrl('Reunião', new Date('2026-12-16T09:00:00Z')), /calendar\.google\.com/);
  assert.equal(slugify('Caça-Estrelas!'), 'caca-estrelas');
});
test('conhecimento offline e plano', () => {
  assert.equal(searchKnowledge('como conseguir emprego?')?.id, 'carreira');
  assert.equal(searchKnowledge('dicas de treino na academia')?.id, 'saude');
  assert.match(planArtifact('abrir uma loja').content, /aprovação/);
  assert.ok(LIMITS.length >= 5);
});
