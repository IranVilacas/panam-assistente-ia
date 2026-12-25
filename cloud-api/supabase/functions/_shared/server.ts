// Helpers de servidor (Deno / Supabase Edge Functions).
// Chaves de provedor vêm SOMENTE de variáveis de ambiente do servidor.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { buildProviderRequest, extractProviderText, routeProviders, type Complexity, type Provider } from "./core.ts";

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
}

export function userClient(req: Request) {
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  return createClient(url, anon, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
}

export async function requireUser(req: Request) {
  const supabase = userClient(req);
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { supabase, user: null as null };
  return { supabase, user: data.user };
}

const ENV_KEYS: Record<Provider, string> = {
  gemini: "GEMINI_API_KEY", groq: "GROQ_API_KEY", openai: "OPENAI_API_KEY", claude: "ANTHROPIC_API_KEY",
};

export async function callModel(complexity: Complexity, system: string, user: string) {
  const available = (Object.keys(ENV_KEYS) as Provider[]).filter((p) => !!Deno.env.get(ENV_KEYS[p]));
  if (!available.length) throw new Error("Nenhum provedor configurado no servidor.");
  let lastError = "";
  for (const cfg of routeProviders(complexity, available)) {
    const key = Deno.env.get(ENV_KEYS[cfg.provider])!;
    const model = Deno.env.get(`PANAM_MODEL_${cfg.provider.toUpperCase()}`) || cfg.model;
    const { url, body } = buildProviderRequest({ ...cfg, model }, system, user);
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (cfg.kind === "anthropic") { headers["x-api-key"] = key; headers["anthropic-version"] = "2023-06-01"; }
    else headers["authorization"] = `Bearer ${key}`;
    try {
      const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { lastError = `${cfg.provider}: HTTP ${res.status}`; continue; }
      const text = extractProviderText(cfg, data);
      if (text) return { text, provider: cfg.provider, model, usage: data.usage ?? {} };
      lastError = `${cfg.provider}: resposta vazia`;
    } catch (e) { lastError = `${cfg.provider}: ${String(e)}`; }
  }
  throw new Error(`Todos os provedores falharam. Último erro: ${lastError}`);
}
