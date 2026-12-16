import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultSettings, demoBrain, normalizeEndpoint, parseReminder, systemPrompt } from '../src/core';

const ctx = (over: any = {}) => ({ settings: defaultSettings, memories: [], tasks: [], now: new Date('2026-12-15T20:00:00'), ...over });

test('guarda memória por comando', () => {
  const r = demoBrain('lembra que eu gosto de café', ctx());
  assert.deepEqual(r.action, { type: 'memory.add', text: 'eu gosto de café' });
});
test('lista memórias', () => {
  const r = demoBrain('o que você lembra', ctx({ memories: [{ id: '1', text: 'mora em Rio das Ostras', at: 1 }] }));
  assert.match(r.reply, /Rio das Ostras/);
});
test('cria tarefa', () => {
  const r = demoBrain('cria tarefa revisar currículo', ctx());
  assert.equal(r.action.type, 'task.add');
});
test('lembrete amanhã às 9h', () => {
  const p = parseReminder('me lembra de estudar inglês amanhã às 9h', new Date('2026-12-15T20:00:00'));
  assert.equal(p.title, 'Estudar inglês');
  assert.equal(new Date(p.remindAt!).getDate(), 16);
  assert.equal(new Date(p.remindAt!).getHours(), 9);
});
test('lembrete em minutos', () => {
  const now = new Date('2026-12-15T20:00:00');
  const p = parseReminder('me lembra de beber água em 30 minutos', now);
  assert.equal(p.remindAt, now.getTime() + 30 * 60000);
});
test('conclui tarefa pelo número', () => {
  const r = demoBrain('conclui tarefa 1', ctx({ tasks: [{ id: 'a', title: 'Estudar', done: false, at: 1 }] }));
  assert.deepEqual(r.action, { type: 'task.complete', index: 0 });
});
test('saudação usa nome e tarefas', () => {
  const r = demoBrain('oi', ctx({ tasks: [{ id: 'a', title: 'X', done: false, at: 1 }] }));
  assert.match(r.reply, /Iran/); assert.match(r.reply, /1 tarefa/);
});
test('fallback demo explica chave', () => {
  const r = demoBrain('qual a capital da França?', ctx());
  assert.match(r.reply, /modo demo offline/);
});
test('system prompt inclui memória e limite honesto', () => {
  const s = systemPrompt(defaultSettings, [{ id: '1', text: 'gosta de anime', at: 1 }], []);
  assert.match(s, /gosta de anime/); assert.match(s, /não é a Muse/);
});
test('normaliza endpoint', () => {
  assert.equal(normalizeEndpoint('https://api.openai.com/v1/'), 'https://api.openai.com/v1');
  assert.equal(normalizeEndpoint('https://x.test/v1/chat/completions'), 'https://x.test/v1');
});
