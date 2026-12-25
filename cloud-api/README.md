# Panam Cloud API — sua API própria

Base da IA particular de Iran na nuvem. O aplicativo chama **esta API**; ela chama Gemini, Groq, OpenAI ou Claude por trás. As chaves ficam só no servidor.

## O que já está pronto aqui

- `openapi.yaml` — especificação dos endpoints
- `supabase/migrations/` — banco com perfil, conversas, mensagens, memórias, documentos, tarefas, ações com aprovação e custos; pgvector e Row Level Security
- `supabase/functions/chat` — conversa com roteador de provedores, orçamento mensal e rate limit
- `supabase/functions/memoria` — salvar, buscar e apagar memórias
- `supabase/functions/documentos` — enviar texto e dividir em trechos para RAG
- `supabase/functions/acoes` — ações externas só com aprovação sua
- `tests/` — testes locais da lógica, sem gastar nada

## Passo a passo para você colocar no ar

1. Crie um projeto Supabase **novo e separado**, só da Panam. Não use o projeto do Vínculo.
2. No SQL Editor do Supabase, cole e rode o arquivo `supabase/migrations/202612240001_panam_cloud.sql`.
3. Em Authentication, crie seu usuário e desative cadastro público, para só você entrar.
4. Instale a Supabase CLI no computador e faça login com sua conta.
5. Na pasta `cloud-api`, ligue ao projeto: `supabase link --project-ref SEU_REF`
6. Configure os segredos **você mesmo**, um por vez, sem mandar chave para ninguém:
   - `supabase secrets set GEMINI_API_KEY=...`
   - `supabase secrets set GROQ_API_KEY=...`
   - opcionais: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`
   - `supabase secrets set PANAM_MONTHLY_BUDGET_USD=10`
7. Publique as funções:
   - `supabase functions deploy chat`
   - `supabase functions deploy memoria`
   - `supabase functions deploy documentos`
   - `supabase functions deploy acoes`
8. Teste com seu login: o app envia o JWT do Supabase no cabeçalho `Authorization: Bearer ...` para `https://SEU-PROJETO.supabase.co/functions/v1/chat`.

## Segurança

- Chave de provedor nunca dentro do APK, do GitHub ou de chat.
- Cada usuário só enxerga os próprios dados (Row Level Security).
- Orçamento mensal e limite de mensagens por minuto já vêm ligados.
- Ação externa nunca executa sozinha: nasce pendente e espera sua decisão.
- Memória e documento com cara de chave/senha são recusados.

## Testes locais

Na raiz do repositório, com o TypeScript do projeto:

```bash
npx tsc cloud-api/supabase/functions/_shared/core.ts cloud-api/tests/cloud-api.test.ts \
  --module commonjs --target es2022 --moduleResolution node --esModuleInterop \
  --skipLibCheck --noEmitOnError false --outDir /tmp/panam-cloud-test
node --test /tmp/panam-cloud-test/tests/cloud-api.test.js
```

## Próximos passos

1. Ligar o app Panam Assistente nesta API.
2. Gerar embeddings dos documentos/memórias para busca semântica completa no pgvector.
3. Streaming palavra por palavra e voz.
4. Painel de custos e memórias dentro do app.
