import { RateLimiter, budgetAllows, estimateCostUsd, PROVIDERS, validateChatInput } from "../_shared/core.ts";
import { callModel, json, requireUser } from "../_shared/server.ts";

const limiter = new RateLimiter(Number(Deno.env.get("PANAM_RATE_LIMIT_PER_MIN") ?? 30));

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  const { supabase, user } = await requireUser(req);
  if (!user) return json({ error: "Não autorizado" }, 401);
  if (!limiter.allow(user.id)) return json({ error: "Muitas mensagens. Aguarde um minuto." }, 429);

  const input = validateChatInput(await req.json().catch(() => null));
  if (!input.ok) return json({ error: input.error }, 400);

  // Orçamento mensal
  const { data: profile } = await supabase.from("profiles").select("monthly_budget_usd").eq("id", user.id).single();
  const budget = Number(profile?.monthly_budget_usd ?? Deno.env.get("PANAM_MONTHLY_BUDGET_USD") ?? 10);
  const monthStart = new Date(); monthStart.setUTCDate(1); monthStart.setUTCHours(0, 0, 0, 0);
  const { data: costs } = await supabase.from("usage_costs").select("cost_usd").gte("created_at", monthStart.toISOString());
  const spent = (costs ?? []).reduce((s: number, c: any) => s + Number(c.cost_usd), 0);
  if (!budgetAllows(spent, budget, 0.05)) return json({ error: "Orçamento mensal atingido." }, 402);

  // Memórias relevantes (busca textual simples; pgvector entra com embeddings)
  const { data: memories } = await supabase.from("memories")
    .select("title,content").order("pinned", { ascending: false }).limit(5);
  const memoryText = (memories ?? []).map((m: any) => `- ${m.title}: ${m.content}`).join("\n");

  const system = `Você é a Panam, assistente particular de Iran. Responda em português, direto e útil. Nunca peça senha, código ou pagamento. Ações externas exigem aprovação dele.${memoryText ? `\nMemórias relevantes:\n${memoryText}` : ""}`;

  try {
    const result = await callModel(input.complexity, system, input.message);
    const { data: conv } = await supabase.from("conversations")
      .insert({ owner_id: user.id, agent: input.agent, title: input.message.slice(0, 60) }).select("id").single();
    if (conv) {
      await supabase.from("messages").insert([
        { owner_id: user.id, conversation_id: conv.id, role: "user", content: input.message },
        { owner_id: user.id, conversation_id: conv.id, role: "assistant", content: result.text, provider: result.provider, model: result.model },
      ]);
    }
    const inputTokens = result.usage.prompt_tokens ?? result.usage.input_tokens ?? 0;
    const outputTokens = result.usage.completion_tokens ?? result.usage.output_tokens ?? 0;
    await supabase.from("usage_costs").insert({
      owner_id: user.id, provider: result.provider, model: result.model,
      input_tokens: inputTokens, output_tokens: outputTokens,
      cost_usd: estimateCostUsd(PROVIDERS[result.provider], inputTokens, outputTokens),
    });
    return json({ reply: result.text, provider: result.provider, model: result.model, conversation_id: conv?.id ?? null });
  } catch (e) {
    return json({ error: String(e instanceof Error ? e.message : e) }, 502);
  }
});
