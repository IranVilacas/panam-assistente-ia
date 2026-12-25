-- Panam Cloud API — schema inicial (projeto Supabase separado, só da Panam)
create extension if not exists pgcrypto;
create extension if not exists vector;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Iran',
  monthly_budget_usd numeric(10,2) not null default 10 check (monthly_budget_usd >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Nova conversa',
  agent text not null default 'geral',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant','system')),
  content text not null check (char_length(content) between 1 and 20000),
  provider text,
  model text,
  created_at timestamptz not null default now()
);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content text not null check (char_length(content) between 1 and 10000),
  tags text[] not null default '{}',
  pinned boolean not null default false,
  source text not null default 'manual',
  embedding vector(1536),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  storage_path text,
  mime_type text,
  created_at timestamptz not null default now()
);

create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  chunk_index int not null check (chunk_index >= 0),
  content text not null,
  embedding vector(1536),
  unique(document_id, chunk_index)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  status text not null default 'aberta' check (status in ('aberta','fazendo','concluida','cancelada')),
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.approval_actions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  action_type text not null check (action_type in ('enviar_email','postar','candidatar','publicar','apagar','outra')),
  title text not null,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pendente' check (status in ('pendente','aprovada','recusada','executada','falhou')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create table if not exists public.usage_costs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  model text not null,
  input_tokens int not null default 0 check (input_tokens >= 0),
  output_tokens int not null default 0 check (output_tokens >= 0),
  cost_usd numeric(12,6) not null default 0 check (cost_usd >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_owner_conv on public.messages(owner_id, conversation_id, created_at);
create index if not exists idx_memories_owner on public.memories(owner_id, pinned desc, updated_at desc);
create index if not exists idx_memories_embedding on public.memories using hnsw (embedding vector_cosine_ops);
create index if not exists idx_chunks_embedding on public.document_chunks using hnsw (embedding vector_cosine_ops);
create index if not exists idx_costs_owner_month on public.usage_costs(owner_id, created_at desc);
create index if not exists idx_actions_owner_status on public.approval_actions(owner_id, status, created_at desc);

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.memories enable row level security;
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.tasks enable row level security;
alter table public.approval_actions enable row level security;
alter table public.usage_costs enable row level security;

do $$
declare t text;
begin
  foreach t in array array['conversations','messages','memories','documents','document_chunks','tasks','approval_actions','usage_costs']
  loop
    execute format('drop policy if exists %I on public.%I', t || '_owner_all', t);
    execute format('create policy %I on public.%I for all using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t || '_owner_all', t);
  end loop;
end $$;

drop policy if exists profiles_owner_all on public.profiles;
create policy profiles_owner_all on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

-- Busca semântica de memórias (só do próprio usuário, via RLS)
create or replace function public.match_memories(
  query_embedding vector(1536),
  match_count int default 5
)
returns table (id uuid, title text, content text, similarity float)
language sql stable security invoker
as $$
  select m.id, m.title, m.content,
         1 - (m.embedding <=> query_embedding) as similarity
  from public.memories m
  where m.owner_id = auth.uid() and m.embedding is not null
  order by m.embedding <=> query_embedding
  limit least(greatest(match_count, 1), 20);
$$;
