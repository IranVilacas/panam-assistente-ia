import { validateApprovalAction } from "../_shared/core.ts";
import { json, requireUser } from "../_shared/server.ts";

// Ações externas NUNCA executam aqui: só criam pedido e registram a decisão de Iran.
Deno.serve(async (req) => {
  const { supabase, user } = await requireUser(req);
  if (!user) return json({ error: "Não autorizado" }, 401);
  const url = new URL(req.url);

  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const input = validateApprovalAction(body);
    if (!input.ok) return json({ error: input.error }, 400);
    const { data, error } = await supabase.from("approval_actions").insert({
      owner_id: user.id, action_type: input.actionType, title: input.title,
      payload: body.payload ?? {}, status: "pendente",
    }).select("id,status,created_at").single();
    return error ? json({ error: error.message }, 400) : json(data, 201);
  }

  if (req.method === "GET") {
    const status = url.searchParams.get("status") ?? "pendente";
    const { data, error } = await supabase.from("approval_actions")
      .select("id,action_type,title,payload,status,created_at")
      .eq("status", status).order("created_at", { ascending: false }).limit(50);
    return error ? json({ error: error.message }, 400) : json({ actions: data });
  }

  if (req.method === "PATCH") {
    const body = await req.json().catch(() => ({}));
    const decision = body.decision === "aprovada" || body.decision === "recusada" ? body.decision : null;
    if (!body.id || !decision) return json({ error: "id e decision (aprovada|recusada) são obrigatórios" }, 400);
    const { data, error } = await supabase.from("approval_actions")
      .update({ status: decision, decided_at: new Date().toISOString() })
      .eq("id", body.id).eq("status", "pendente")
      .select("id,status").single();
    return error ? json({ error: error.message }, 400) : json(data);
  }
  return json({ error: "Método não suportado" }, 405);
});
