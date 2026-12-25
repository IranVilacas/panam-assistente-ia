import { containsSecret } from "../_shared/core.ts";
import { json, requireUser } from "../_shared/server.ts";

Deno.serve(async (req) => {
  const { supabase, user } = await requireUser(req);
  if (!user) return json({ error: "Não autorizado" }, 401);
  const url = new URL(req.url);

  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const title = String(body.title ?? "").trim();
    const content = String(body.content ?? "").trim();
    if (!title || !content) return json({ error: "title e content são obrigatórios" }, 400);
    if (containsSecret(content)) return json({ error: "Memória não pode guardar chave ou senha." }, 400);
    const { data, error } = await supabase.from("memories").insert({
      owner_id: user.id, title, content,
      tags: Array.isArray(body.tags) ? body.tags.slice(0, 10) : [],
      pinned: !!body.pinned, source: "api",
    }).select("id,title,created_at").single();
    return error ? json({ error: error.message }, 400) : json(data, 201);
  }

  if (req.method === "GET") {
    const q = url.searchParams.get("q") ?? "";
    let query = supabase.from("memories").select("id,title,content,tags,pinned,created_at")
      .order("pinned", { ascending: false }).limit(20);
    if (q) query = query.or(`title.ilike.%${q}%,content.ilike.%${q}%`);
    const { data, error } = await query;
    return error ? json({ error: error.message }, 400) : json({ memories: data });
  }

  if (req.method === "DELETE") {
    const id = url.searchParams.get("id");
    if (!id) return json({ error: "id é obrigatório" }, 400);
    const { error } = await supabase.from("memories").delete().eq("id", id);
    return error ? json({ error: error.message }, 400) : json({ deleted: true });
  }
  return json({ error: "Método não suportado" }, 405);
});
