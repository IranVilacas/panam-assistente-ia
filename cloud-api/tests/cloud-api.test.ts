import { test } from "node:test";
import assert from "node:assert/strict";
import {
  RateLimiter, budgetAllows, buildProviderRequest, chunkText, containsSecret,
  estimateCostUsd, extractProviderText, PROVIDERS, routeProviders,
  validateApprovalAction, validateChatInput,
} from "../supabase/functions/_shared/core";

test("roteador escolhe provedor barato no simples e forte no difícil", () => {
  assert.equal(routeProviders("simples", ["gemini", "groq"])[0].provider, "groq");
  assert.equal(routeProviders("dificil", ["gemini", "claude"])[0].provider, "claude");
  assert.equal(routeProviders("normal", ["openai"])[0].provider, "openai");
  assert.equal(routeProviders("normal", []).length, 0);
});

test("custo e orçamento", () => {
  const cost = estimateCostUsd(PROVIDERS.groq, 1_000_000, 1_000_000);
  assert.ok(cost > 0 && cost < 1);
  assert.equal(budgetAllows(9.9, 10, 0.05), true);
  assert.equal(budgetAllows(9.99, 10, 0.05), false);
});

test("rate limit por janela", () => {
  const rl = new RateLimiter(2, 1000);
  assert.equal(rl.allow("u", 0), true);
  assert.equal(rl.allow("u", 100), true);
  assert.equal(rl.allow("u", 200), false);
  assert.equal(rl.allow("u", 2000), true);
});

test("validação de chat rejeita segredo e vazio", () => {
  assert.equal(validateChatInput({ message: "oi" }).ok, true);
  assert.equal(validateChatInput({ message: "  " }).ok, false);
  assert.equal(validateChatInput({ message: "minha chave sk-1234567890abcdefghij" }).ok, false);
  assert.equal(containsSecret("texto normal"), false);
});

test("ação externa nasce pendente e valida tipo", () => {
  assert.equal(validateApprovalAction({ action_type: "postar", title: "Postar vídeo" }).ok, true);
  assert.equal(validateApprovalAction({ action_type: "pagar", title: "Pagar boleto" }).ok, false);
});

test("monta pedido OpenAI-compat e Anthropic, extrai texto", () => {
  const g = buildProviderRequest(PROVIDERS.gemini, "sys", "oi");
  assert.match(g.url, /chat\/completions$/);
  const c = buildProviderRequest(PROVIDERS.claude, "sys", "oi");
  assert.match(c.url, /messages$/);
  assert.equal(extractProviderText(PROVIDERS.gemini, { choices: [{ message: { content: "olá" } }] }), "olá");
  assert.equal(extractProviderText(PROVIDERS.claude, { content: [{ text: "olá" }] }), "olá");
});

test("chunkText divide documento com overlap", () => {
  const chunks = chunkText("a".repeat(3000), 1200, 150);
  assert.ok(chunks.length >= 3);
  assert.equal(chunkText("   ").length, 0);
});
