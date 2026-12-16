/**
 * Integrações externas — segurança primeiro:
 * - NUNCA senha. GitHub usa token de acesso limitado (fine-grained) que o
 *   usuário cria em github.com/settings/tokens e cola no cofre do aparelho.
 * - Escritas (criar repo/issue) só são chamadas depois da aprovação na aba Ações.
 * - E-mail/calendário abrem os apps do usuário com tudo pronto; ele confirma.
 */

async function github(path: string, token: string, init: RequestInit = {}): Promise<any> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token.trim()) headers.Authorization = `Bearer ${token.trim()}`;
  const res = await fetch(`https://api.github.com${path}`, { ...init, headers });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const hint = res.status === 401 ? 'Token inválido ou expirado — gere outro em github.com/settings/tokens.'
      : res.status === 403 ? 'Sem permissão: confira se o token tem acesso a este repositório.'
      : data?.message || `HTTP ${res.status}`;
    throw new Error(String(hint).slice(0, 240));
  }
  return data;
}

export interface RepoInfo { name: string; fullName: string; url: string; updatedAt: string; language?: string }

export async function githubListRepos(username: string, token = ''): Promise<RepoInfo[]> {
  const user = username.trim();
  if (!user) throw new Error('Informe seu usuário do GitHub nos Ajustes.');
  const data = await github(`/users/${encodeURIComponent(user)}/repos?sort=updated&per_page=20`, token);
  return (Array.isArray(data) ? data : []).map((r: any) => ({
    name: r.name, fullName: r.full_name, url: r.html_url, updatedAt: r.updated_at, language: r.language ?? undefined,
  }));
}

/** Requer proposta aprovada (tool github.create_repo). */
export async function githubCreateRepo(token: string, name: string, description: string): Promise<string> {
  if (!token.trim()) throw new Error('Cole seu token do GitHub nos Ajustes (nunca sua senha).');
  const data = await github('/user/repos', token, {
    method: 'POST',
    body: JSON.stringify({ name, description, private: false, auto_init: true }),
  });
  return data.html_url as string;
}

/** Requer proposta aprovada (tool github.create_issue). */
export async function githubCreateIssue(token: string, owner: string, repo: string, title: string, body: string): Promise<string> {
  if (!token.trim()) throw new Error('Cole seu token do GitHub nos Ajustes (nunca sua senha).');
  const data = await github(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/issues`, token, {
    method: 'POST',
    body: JSON.stringify({ title, body }),
  });
  return data.html_url as string;
}

export const INTEGRATION_GUIDE = [
  { name: 'GitHub', how: 'Ajustes → usuário + token fine-grained (github.com/settings/tokens). Nunca senha.' },
  { name: 'E-mail', how: 'A Panam prepara o rascunho e abre seu app de e-mail; você confirma o envio.' },
  { name: 'Calendário', how: 'A Panam monta o evento e abre o Google Calendar/.ics; você confirma.' },
  { name: 'Navegador', how: 'Buscas e vagas abrem no navegador, sem enviar dados pessoais.' },
  { name: 'Arquivos', how: 'Jogos, sites e currículos ficam em Projetos; compartilhe ou salve onde quiser.' },
  { name: 'IA (modelo)', how: 'Sua chave de API no cofre do aparelho (OpenAI/OpenRouter/Groq/Ollama).' },
];
