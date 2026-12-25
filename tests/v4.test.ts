import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, demoBrain } from '../src/core';
import { AGENTS, agentSystemPrompt } from '../src/agents';
import { memoryContextBlock, relevantMemories, searchMemories, tokenize } from '../src/rag';
import { PROVIDERS, diagnoseConnection, providerById } from '../src/providers';
import { createBackup, parseBackup, stripSecrets } from '../src/backup';
import { defaultAutomations } from '../src/agents';

const mem = (id: string, text: string, extra: any = {}) => ({ id, text, at: Number(id) || 1, ...extra });

test('RAG encontra memória relevante com e sem acento', () => {
  const memories = [
    mem('1', 'estuda inglês toda manhã antes do trabalho'),
    mem('2', 'gosta de anime de luta e mangá'),
    mem('3', 'treina perna na academia às terças'),
  ];
  const hits = searchMemories('como está meu estudo de ingles?', memories);
  assert.equal(hits[0].memory.id, '1');
  assert.deepEqual(tokenize('Inglês, manhã!'), ['ingles', 'manha']);
});

test('RAG: título/tag pesam e fixada entra no contexto', () => {
  const memories = [
    mem('1', 'nota qualquer sobre rotina', { title: 'Currículo', tags: ['emprego'] }),
    mem('2', 'emprego dos sonhos é remoto'),
    mem('3', 'sempre chamar de meu amor', { pinned: true }),
  ];
  const relevant = relevantMemories('emprego', memories, 3);
  assert.equal(relevant[0].id, '1');
  assert.ok(relevant.some((m) => m.id === '3'));
  assert.match(memoryContextBlock('emprego', memories), /Currículo/);
  assert.match(memoryContextBlock('xilofone roxo', [mem('9', 'gosta de café')]), /nenhuma memória relevante/);
});

test('demo offline responde o que lembra sobre um tema', () => {
  const r = demoBrain('o que você lembra sobre inglês?', {
    settings: defaultSettings,
    memories: [mem('1', 'estuda inglês de manhã'), mem('2', 'gosta de anime')],
    tasks: [],
  });
  assert.match(r.reply, /estuda inglês/);
  assert.doesNotMatch(r.reply, /anime/);
});

test('provedores incluem Gemini, Groq, OpenAI, OpenRouter e Ollama', () => {
  const ids = PROVIDERS.map((p) => p.id);
  for (const id of ['gemini', 'groq', 'openai', 'openrouter', 'ollama', 'custom']) assert.ok(ids.includes(id), id);
  assert.match(providerById('gemini').endpoint, /generativelanguage\.googleapis\.com\/v1beta\/openai/);
  assert.equal(providerById('groq').model, 'openai/gpt-oss-120b');
  assert.ok(PROVIDERS.every((p) => p.keyHint.length > 5 && p.note.length > 10));
});

test('diagnóstico OK mede latência, confere modelo e nunca expõe a chave', async () => {
  const secret = 'AIza-segredo-que-nao-pode-vazar';
  const fakeFetch = async (url: string, init: any) => {
    assert.match(url, /\/models$/);
    assert.equal(init.headers.Authorization, `Bearer ${secret}`);
    return { ok: true, status: 200, json: async () => ({ data: [{ id: 'gemini-2.5-flash' }, { id: 'outro' }] }) };
  };
  const d = await diagnoseConnection(
    { endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/', model: 'gemini-2.5-flash', apiKey: secret },
    fakeFetch as any,
  );
  assert.equal(d.ok, true);
  assert.equal(d.modelListed, true);
  assert.equal(typeof d.latencyMs, 'number');
  assert.ok(!JSON.stringify(d).includes(secret));
});

test('diagnóstico traduz erros 401/404/429 e modelo fora da lista', async () => {
  const mk = (status: number, body: any = {}) => (async () => ({ ok: status < 300, status, json: async () => body })) as any;
  const cfg = { endpoint: 'https://api.exemplo.com/v1', model: 'modelo-x', apiKey: 'k' };
  assert.match((await diagnoseConnection(cfg, mk(401))).message, /Chave recusada/);
  assert.match((await diagnoseConnection(cfg, mk(404))).message, /não encontrado/);
  assert.match((await diagnoseConnection(cfg, mk(429))).message, /Limite de uso/);
  const fora = await diagnoseConnection(cfg, mk(200, { data: [{ id: 'outro-modelo' }] }));
  assert.equal(fora.ok, true);
  assert.equal(fora.modelListed, false);
  assert.match(fora.message, /não aparece na lista/);
  assert.equal((await diagnoseConnection({ endpoint: '', model: '', apiKey: '' }, mk(200))).ok, false);
});

test('backup v4 não contém segredos e restaura v3/v4', () => {
  const settings: any = { ...defaultSettings, apiKey: 'sk-segredo', githubToken: 'ghp_segredo' };
  const backup = createBackup({
    memories: [mem('1', 'gosta de café')], tasks: [], artifacts: [],
    automations: defaultAutomations, settings,
  });
  const text = JSON.stringify(backup);
  assert.equal(backup.version, 4);
  assert.ok(!text.includes('sk-segredo') && !text.includes('ghp_segredo'));
  assert.equal(parseBackup(text).memories?.length, 1);
  assert.equal(parseBackup(JSON.stringify({ app: 'panam-assistente', version: 3, memories: [] })).memories?.length, 0);
  assert.throws(() => parseBackup('{"app":"outro"}'), /não é um backup/);
  assert.deepEqual(stripSecrets({ a: 1, token: 'x', nested: { senha: 'y', b: 2 } }), { a: 1, nested: { b: 2 } });
});

test('cada agente tem instruções próprias e prompt usa só memória relevante', () => {
  assert.ok(AGENTS.every((a) => a.instructions.length > 40));
  const prompt = agentSystemPrompt('carreira', defaultSettings, [
    mem('1', 'trabalha com Java e Spring Boot'),
    mem('2', 'gosta de anime de luta'),
  ], [], 'currículo Java');
  assert.match(prompt, /Nunca invente experiência/);
  assert.match(prompt, /Java e Spring/);
  assert.doesNotMatch(prompt, /anime de luta/);
  assert.match(prompt, /nunca peça senha, código de verificação, CPF ou dados de pagamento/i);
});
