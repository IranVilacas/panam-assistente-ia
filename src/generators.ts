import { Artifact } from './agents';
import { uid } from './core';

export const slugify = (s: string) =>
  s.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'projeto';

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const titleFrom = (text: string, fallback: string) => {
  const m = text.match(/(?:chamado|chamada|nome|t[ií]tulo)[:\s]+["']?([^"'.]{2,40})/i);
  return m ? m[1].trim() : fallback;
};

export function generateSiteArtifact(request: string, owner = 'Iran'): Artifact {
  const title = titleFrom(request, 'Meu Site');
  const content = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(title)} — site criado com a Panam Assistente.">
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,Arial,sans-serif;background:#0d0d17;color:#fff}
header{padding:20px;display:flex;justify-content:space-between;align-items:center}
nav a{color:#ffd3df;margin-left:16px;text-decoration:none;font-weight:600}
.hero{padding:64px 20px;text-align:center;background:linear-gradient(135deg,#ff5c8a,#7c3aed)}
.hero h1{font-size:clamp(32px,6vw,56px);margin:0 0 12px}
.btn{display:inline-block;background:#fff;color:#111;padding:14px 26px;border-radius:999px;font-weight:800;text-decoration:none}
section{max-width:960px;margin:auto;padding:48px 20px}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}
.card{background:#1d1d30;border-radius:18px;padding:22px}
footer{text-align:center;padding:28px;color:#a7abc2}
</style>
</head>
<body>
<header><strong>${escapeHtml(title)}</strong><nav><a href="#sobre">Sobre</a><a href="#servicos">Serviços</a><a href="#contato">Contato</a></nav></header>
<div class="hero"><h1>${escapeHtml(title)}</h1><p>Pedido original: ${escapeHtml(request)}</p><a class="btn" href="#contato">Falar comigo</a></div>
<section id="sobre"><h2>Sobre</h2><p>Site de ${escapeHtml(owner)}. Edite este texto contando sua história, experiência e diferenciais.</p></section>
<section id="servicos"><h2>Serviços / Projetos</h2><div class="grid">
<div class="card"><h3>Projeto 1</h3><p>Descreva o que você fez e o resultado.</p></div>
<div class="card"><h3>Projeto 2</h3><p>Descreva tecnologias usadas.</p></div>
<div class="card"><h3>Projeto 3</h3><p>Link para GitHub ou demonstração.</p></div>
</div></section>
<section id="contato"><h2>Contato</h2><p>E-mail: seu-email@exemplo.com<br>GitHub: github.com/seu-usuario</p></section>
<footer>© ${new Date().getFullYear()} ${escapeHtml(owner)} — feito com Panam Assistente</footer>
</body>
</html>`;
  return { id: uid(), kind: 'site', title, filename: `${slugify(title)}.html`, content, at: Date.now() };
}

export function generateGameArtifact(request: string): Artifact {
  const title = titleFrom(request, 'Caça-Estrelas');
  const content = `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, user-scalable=no">
<title>${escapeHtml(title)}</title>
<style>body{margin:0;background:#0d0d17;color:#fff;font-family:system-ui;text-align:center}
canvas{background:#14142a;border-radius:16px;touch-action:none;max-width:96vw}
button{background:#ff5c8a;color:#fff;border:0;border-radius:999px;padding:12px 22px;font-weight:800;font-size:16px}</style>
</head><body>
<h2>🎮 ${escapeHtml(title)}</h2>
<p>Pontos: <b id="score">0</b> • Vidas: <b id="lives">3</b> • Recorde: <b id="best">0</b></p>
<canvas id="game" width="400" height="520"></canvas>
<p>Arraste o dedo/mouse ou use ← → para mover. Pegue ⭐ e desvie dos ☄️.</p>
<button onclick="start()">Jogar de novo</button>
<script>
// Jogo gerado pela Panam Assistente a partir do pedido: ${escapeHtml(request).replace(/--/g, '-')}
const c=document.getElementById('game'),x=c.getContext('2d');
let player,stars,rocks,score,lives,playing,frame,best=+localStorage.getItem('best')||0;
document.getElementById('best').textContent=best;
function start(){player={x:180,y:460,w:44,h:44};stars=[];rocks=[];score=0;lives=3;frame=0;playing=true;loop();}
function spawn(){if(frame%45===0)stars.push({x:Math.random()*360+10,y:-20,r:13,s:2+Math.random()*2});
 if(frame%70===0)rocks.push({x:Math.random()*360+10,y:-20,r:15,s:2.5+Math.random()*2.5});}
function hit(a){return Math.abs(a.x-(player.x+22))<34&&Math.abs(a.y-(player.y+22))<34;}
function loop(){if(!playing)return;frame++;spawn();
 x.clearRect(0,0,400,520);
 x.font='40px serif';x.fillText('🚀',player.x,player.y+38);
 stars=stars.filter(s=>{s.y+=s.s;x.font='26px serif';x.fillText('⭐',s.x-13,s.y+10);
   if(hit(s)){score+=10;return false;}return s.y<545;});
 rocks=rocks.filter(r=>{r.y+=r.s;x.font='30px serif';x.fillText('☄️',r.x-15,r.y+12);
   if(hit(r)){lives--;if(lives<=0){playing=false;
     if(score>best){best=score;localStorage.setItem('best',best);}
     x.fillStyle='#fff';x.font='bold 30px system-ui';x.fillText('Fim de jogo! '+score+' pts',70,260);}
     return false;}return r.y<545;});
 document.getElementById('score').textContent=score;
 document.getElementById('lives').textContent=Math.max(lives,0);
 document.getElementById('best').textContent=best;
 requestAnimationFrame(loop);}
function move(px){const r=c.getBoundingClientRect();player.x=Math.max(0,Math.min(356,(px-r.left)*(400/r.width)-22));}
c.addEventListener('pointermove',e=>move(e.clientX));
addEventListener('keydown',e=>{if(e.key==='ArrowLeft')player.x=Math.max(0,player.x-24);
 if(e.key==='ArrowRight')player.x=Math.min(356,player.x+24);});
start();
</script></body></html>`;
  return { id: uid(), kind: 'jogo', title, filename: `${slugify(title)}.html`, content, at: Date.now() };
}

export interface ResumeProfile {
  name: string; role: string; city?: string; email?: string; phone?: string;
  skills: string[]; experience: string[]; education?: string; links?: string[];
}

export function generateResumeArtifact(p: ResumeProfile): Artifact {
  const content = `# ${p.name}
**${p.role}**${p.city ? ` • ${p.city}` : ''}
${[p.email, p.phone, ...(p.links ?? [])].filter(Boolean).join(' • ')}

## Resumo
Profissional de ${p.role} com experiência prática em ${p.skills.slice(0, 4).join(', ') || 'tecnologia'}. Busco oportunidade para entregar resultados, aprender rápido e evoluir com a equipe. Disponibilidade imediata.

## Habilidades
${p.skills.map((s) => `- ${s}`).join('\n') || '- (adicione suas habilidades)'}

## Experiência
${p.experience.map((e) => `- ${e}`).join('\n') || '- (adicione suas experiências reais — nunca invente)'}

## Formação
${p.education || '(adicione sua formação)'}

## Projetos
- Portfólio e projetos práticos disponíveis nos links acima.
`;
  return { id: uid(), kind: 'curriculo', title: `Currículo — ${p.name}`, filename: `curriculo-${slugify(p.name)}.md`, content, at: Date.now() };
}

export function generateCoverLetter(name: string, role: string, company: string): Artifact {
  const content = `Prezados(as),

Meu nome é ${name} e me candidato à vaga de ${role}${company ? ` na ${company}` : ''}. Tenho experiência prática com desenvolvimento de software, projetos de portfólio publicados e facilidade para aprender novas tecnologias.

Acredito que posso contribuir com dedicação, organização e vontade de crescer junto com a equipe. Estou à disposição para uma conversa e para demonstrar meus projetos.

Agradeço a atenção e aguardo retorno.

Atenciosamente,
${name}`;
  return { id: uid(), kind: 'carta', title: `Carta — ${role}${company ? ` (${company})` : ''}`, filename: `carta-${slugify(role)}.txt`, content, at: Date.now() };
}

export const searchUrl = (query: string) =>
  `https://www.google.com/search?q=${encodeURIComponent(query)}`;
export const jobsUrl = (query: string) =>
  `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(query)}`;
export const mailtoUrl = (to: string, subject: string, body: string) =>
  `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

export function googleCalendarUrl(title: string, start: Date, minutes = 60, details = ''): string {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const end = new Date(start.getTime() + minutes * 60000);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${fmt(start)}/${fmt(end)}&details=${encodeURIComponent(details)}`;
}

export function calendarICS(title: string, start: Date, minutes = 60): string {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'BEGIN:VEVENT',
    `UID:${uid()}@panam-assistente`, `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`, `DTEND:${fmt(new Date(start.getTime() + minutes * 60000))}`,
    `SUMMARY:${title}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
