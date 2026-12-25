import { chunkText, containsSecret } from "../_shared/core.ts";
import { json, requireUser } from "../_shared/server.ts";

Deno.serve(async (req) => {
  const { supabase, user } = await requireUser(req);
  if (!user) return json({ error: "Não autorizado" }, 401);

  if (req.method === "POST") {
    const body = await req.json().catch(() => ({}));
    const title = String(body.title ?? "").trim();
    const text = String(body.text ?? "");
    if (!title || !text.trim()) return json({ error: "title e text são obrigatórios" }, 400);
    if (text.length > 500_000) return json({ error: "Documento muito grande (máx. 500 mil caracteres)" }, 413);
    if (containsSecret(text)) return json({ error: "Documento contém chave ou senha; remova antes de enviar." }, 400);
    const { data: doc, error } = await supabase.from("documents")
      .insert({ owner_id: user.id, title, mime_type: "text/plain" }).select("id").single();
    if (error || !doc) return json({ error: error?.message ?? "Falha ao salvar" }, 400);
    const chunks = chunkText(text).map((content, i) => ({
      owner_id: user.id, document_id: doc.id, chunk_index: i, content,
    }));
    const { error: chunkError } = await supabase.from("document_chunks").insert(chunks);
    if (chunkError) return json({ error: chunkError.message }, 400);
    return json({ id: doc.id, chunks: chunks.length }, 201);
  }

  if (req.method === "GET") {
    const { data, error } = await supabase.from("documents")
      .select("id,title,mime_type,created_at").order("created_at", { ascending: false }).limit(50);
    return error ? json({ error: error.message }, 400) : json({ documents: data });
  }
  return json({ error: "Método não suportado" }, 405);
});
