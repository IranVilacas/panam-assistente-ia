import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  Image, Linking, Share, StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Speech from 'expo-speech';
import * as Notifications from 'expo-notifications';
import {
  AssistantSettings, ChatMessage, MemoryItem, TaskItem,
  defaultSettings, demoBrain, formatWhen, uid,
} from './src/core';
import { chatWithModel } from './src/api';
import { PROVIDERS, Diagnosis, diagnoseConnection, providerById } from './src/providers';
import { createBackup, parseBackup } from './src/backup';
import { searchMemories } from './src/rag';
import { loadApiKey, loadJSON, loadSecret, saveApiKey, saveJSON, saveSecret } from './src/storage';
import {
  AGENTS, AgentId, Artifact, AuditEntry, Automation, Proposal, TOOLS,
  agentById, agentSystemPrompt, canExecute, classifyRequest, defaultAutomations, makeProposal,
} from './src/agents';
import {
  generateCoverLetter, generateGameArtifact, generateResumeArtifact, generateSiteArtifact,
  googleCalendarUrl, jobsUrl, mailtoUrl, searchUrl, slugify,
} from './src/generators';
import { INTEGRATION_GUIDE, githubCreateIssue, githubCreateRepo, githubListRepos } from './src/integrations';
import { LIMITS, codeArtifact, planArtifact, searchKnowledge } from './src/knowledge';

type Tab = 'inicio' | 'chat' | 'agentes' | 'projetos' | 'acoes' | 'tarefas' | 'memoria' | 'ajustes';
const K = { messages: 'panam.messages.v1', memories: 'panam.memories.v1', tasks: 'panam.tasks.v1', settings: 'panam.settings.v1',
  artifacts: 'panam.artifacts.v1', proposals: 'panam.proposals.v1', automations: 'panam.automations.v1',
  audit: 'panam.audit.v1', githubUser: 'panam.githubUser.v1' };

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false,
    shouldShowBanner: true, shouldShowList: true,
  }),
});

async function scheduleReminder(task: TaskItem): Promise<string | undefined> {
  if (Platform.OS === 'web' || !task.remindAt || task.remindAt <= Date.now()) return undefined;
  try {
    const perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return undefined;
    return await Notifications.scheduleNotificationAsync({
      content: { title: 'Lembrete da Panam', body: task.title },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(task.remindAt) },
    });
  } catch { return undefined; }
}

export default function App() {
  const [tab, setTab] = useState<Tab>('inicio');
  const [ready, setReady] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [memories, setMemories] = useState<MemoryItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [settings, setSettings] = useState<AssistantSettings>(defaultSettings);
  const [apiKey, setApiKey] = useState('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [newTask, setNewTask] = useState('');
  const [newMemory, setNewMemory] = useState('');
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [automations, setAutomations] = useState<Automation[]>(defaultAutomations);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [agent, setAgent] = useState<AgentId>('geral');
  const [githubUser, setGithubUser] = useState('');
  const [githubToken, setGithubToken] = useState('');
  const [backupText, setBackupText] = useState('');
  const [diagnosis, setDiagnosis] = useState<Diagnosis | null>(null);
  const [memoryQuery, setMemoryQuery] = useState('');
  const listRef = useRef<FlatList<ChatMessage>>(null);

  useEffect(() => {
    (async () => {
      const [m, mem, t, s, key, arts, props, autos, aud, ghUser, ghToken] = await Promise.all([
        loadJSON<ChatMessage[]>(K.messages, []),
        loadJSON<MemoryItem[]>(K.memories, []),
        loadJSON<TaskItem[]>(K.tasks, []),
        loadJSON<AssistantSettings>(K.settings, defaultSettings),
        loadApiKey(),
        loadJSON<Artifact[]>(K.artifacts, []),
        loadJSON<Proposal[]>(K.proposals, []),
        loadJSON<Automation[]>(K.automations, defaultAutomations),
        loadJSON<AuditEntry[]>(K.audit, []),
        loadJSON<string>(K.githubUser, ''),
        loadSecret('panam.githubToken.v1'),
      ]);
      // Groq desligou llama-3.3-70b-versatile no plano grátis (16/08/2026); migra ajuste salvo.
      const migrated = s.model === 'llama-3.3-70b-versatile' && (s.endpoint || '').includes('api.groq.com')
        ? { ...s, model: 'openai/gpt-oss-120b' } : s;
      setMemories(mem); setTasks(t); setSettings({ ...defaultSettings, ...migrated }); setApiKey(key);
      setArtifacts(arts); setProposals(props); setAutomations(autos); setAudit(aud);
      setGithubUser(ghUser); setGithubToken(ghToken);
      setMessages(m.length ? m : [{
        id: uid(), role: 'assistant', at: Date.now(),
        text: `Oi, ${s.userName || 'Iran'}. Sou a ${s.assistantName || 'Panam'}, sua assistente particular. Estou em modo demo offline: guardo memória, tarefas e lembretes neste aparelho. Para conversar com IA de verdade, conecta sua chave em Ajustes. Manda “ajuda” para começar.`,
      }]);
      setReady(true);
    })();
  }, []);

  useEffect(() => { if (ready) saveJSON(K.messages, messages.slice(-200)); }, [messages, ready]);
  useEffect(() => { if (ready) saveJSON(K.memories, memories); }, [memories, ready]);
  useEffect(() => { if (ready) saveJSON(K.tasks, tasks); }, [tasks, ready]);
  useEffect(() => { if (ready) saveJSON(K.settings, settings); }, [settings, ready]);
  useEffect(() => { if (ready) saveJSON(K.artifacts, artifacts); }, [artifacts, ready]);
  useEffect(() => { if (ready) saveJSON(K.proposals, proposals); }, [proposals, ready]);
  useEffect(() => { if (ready) saveJSON(K.automations, automations); }, [automations, ready]);
  useEffect(() => { if (ready) saveJSON(K.audit, audit.slice(0, 100)); }, [audit, ready]);
  useEffect(() => { if (ready) saveJSON(K.githubUser, githubUser); }, [githubUser, ready]);

  const openTasks = useMemo(() => tasks.filter((t) => !t.done), [tasks]);

  const speak = useCallback((text: string) => {
    if (!settings.voiceOn) return;
    try { Speech.stop(); Speech.speak(text.replace(/[*#`]/g, ''), { language: 'pt-BR', rate: 1.0 }); } catch { /* voz indisponível */ }
  }, [settings.voiceOn]);

  const applyAction = useCallback(async (action: ReturnType<typeof demoBrain>['action']) => {
    if (action.type === 'memory.add') {
      setMemories((prev) => [...prev, { id: uid(), text: action.text, at: Date.now() }]);
    } else if (action.type === 'task.add') {
      const task: TaskItem = { id: uid(), title: action.title, done: false, remindAt: action.remindAt, at: Date.now() };
      task.notificationId = await scheduleReminder(task);
      setTasks((prev) => [task, ...prev]);
    } else if (action.type === 'task.complete') {
      setTasks((prev) => {
        const open = prev.filter((t) => !t.done);
        const target = open[action.index];
        return target ? prev.map((t) => (t.id === target.id ? { ...t, done: true } : t)) : prev;
      });
    }
  }, []);

  const send = useCallback(async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || busy) return;
    setInput(''); setNotice('');
    const userMsg: ChatMessage = { id: uid(), role: 'user', text, at: Date.now() };
    const history = [...messages, userMsg];
    setMessages(history);
    setBusy(true);
    const local = demoBrain(text, { settings, memories, tasks });
    await applyAction(local.action);
    let reply = local.reply;
    const isCommand = local.action.type !== 'none' || /^(ajuda|lista|o que você lembra|que horas)/i.test(text);
    const cls = classifyRequest(text);
    setAgent(cls.agent);
    const planText = `\n\nPlano (${agentById(cls.agent).name}):\n${cls.plan.map((p, i) => `${i + 1}. ${p}`).join('\n')}`;
    let handled = false;
    if (!isCommand && cls.intent === 'criar-jogo') {
      const art = generateGameArtifact(text);
      setArtifacts((p) => [art, ...p]);
      reply = `Jogo criado, ${settings.userName}: “${art.title}” (${art.filename}), jogável no navegador/celular. Está na aba Projetos — compartilhe ou salve o arquivo HTML.${planText}`;
      handled = true;
    } else if (!isCommand && cls.intent === 'criar-site') {
      const art = generateSiteArtifact(text, settings.userName);
      setArtifacts((p) => [art, ...p]);
      reply = `Site criado, ${settings.userName}: “${art.title}” (${art.filename}), responsivo e completo. Está na aba Projetos.${planText}`;
      handled = true;
    } else if (!isCommand && cls.intent === 'carreira') {
      const skills = memories.filter((m) => /java|python|javascript|react|sql|c#|angular|spring|node/i.test(m.text)).map((m) => m.text);
      const resume = generateResumeArtifact({
        name: settings.userName, role: 'Analista de Desenvolvimento Jr.',
        skills: skills.length ? skills : ['Java', 'Python', 'JavaScript', 'SQL', 'React', 'Git/GitHub'],
        experience: ['Projetos práticos de portfólio publicados no GitHub (edite com suas experiências reais)'],
        education: '(edite com sua formação real)',
      });
      const letter = generateCoverLetter(settings.userName, 'Analista de Desenvolvimento Jr.', '');
      setArtifacts((p) => [letter, resume, ...p]);
      reply = `Currículo e carta preparados e salvos em Projetos, ${settings.userName}. Revise e edite com seus dados reais — nunca invente experiência.${planText}`;
      handled = true;
    } else if (!isCommand && /c[oó]digo|script|fun[cç][aã]o/.test(text.toLocaleLowerCase('pt-BR'))) {
      const art = codeArtifact(text);
      setArtifacts((p) => [art, ...p]);
      reply = `Código inicial gerado (${art.filename}) e salvo em Projetos.${planText}`;
      handled = true;
    } else if (!isCommand && cls.intent === 'pesquisar') {
      reply = `Pesquisa pronta, ${settings.userName}: ${searchUrl(text)}\nAbra o link e me traga o que achou que eu comparo e resumo.${planText}`;
      handled = true;
    }
    if (!isCommand && cls.needsApproval) {
      const tool = cls.tools.find((t) => ['github.create_repo', 'job.apply', 'email.send'].includes(t)) ?? 'github.create_repo';
      const proposal = makeProposal(
        tool === 'job.apply' ? 'Enviar candidatura/currículo' : 'Publicar/enviar externamente',
        `Pedido: “${text}”. Nada é enviado sem você aprovar aqui.`,
        tool, { request: text, repoName: slugify(text) },
      );
      setProposals((p) => [proposal, ...p]);
      reply += `\n\n⚠️ Ação externa detectada: criei uma proposta na aba Ações. Só executo depois da sua aprovação.`;
      handled = true;
    }
    if (!handled && !isCommand && settings.mode !== 'api') {
      const pack = searchKnowledge(text);
      if (pack) { reply = `${pack.answer}${planText}`; handled = true; }
      else if (/plano|planeja|como (faço|fazer)|quero/.test(text.toLocaleLowerCase('pt-BR'))) {
        const art = planArtifact(text);
        setArtifacts((p) => [art, ...p]);
        reply = `Plano criado e salvo em Projetos (${art.filename}).${planText}`;
        handled = true;
      }
    }
    if (settings.mode === 'api' && !isCommand && !handled) {
      try {
        reply = await chatWithModel(
          { endpoint: settings.endpoint, model: settings.model, apiKey },
          settings, memories, tasks, history,
          agentSystemPrompt(cls.agent, settings, memories, tasks, text),
        );
      } catch (e: any) {
        const pack = searchKnowledge(text);
        reply = `${pack ? pack.answer : local.reply}\n\n(API não respondeu: ${e?.message || 'erro desconhecido'} — confira Ajustes.)`;
      }
    }
    const botMsg: ChatMessage = { id: uid(), role: 'assistant', text: reply, at: Date.now() };
    setMessages((prev) => [...prev, botMsg]);
    setBusy(false);
    speak(reply);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 80);
  }, [input, busy, messages, settings, memories, tasks, apiKey, applyAction, speak]);

  const dictate = useCallback(() => {
    const w: any = globalThis as any;
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (Platform.OS !== 'web' || !Rec) {
      setNotice('Ditado por voz: disponível na versão web (Chrome). No celular, use a voz do teclado ou ative “Ouvir respostas” nos Ajustes.');
      return;
    }
    try {
      const rec = new Rec();
      rec.lang = 'pt-BR'; rec.interimResults = false;
      rec.onresult = (ev: any) => setInput(ev.results?.[0]?.[0]?.transcript ?? '');
      rec.onerror = () => setNotice('Não consegui ouvir. Tenta de novo ou digita.');
      rec.start(); setNotice('Ouvindo… fala agora.');
    } catch { setNotice('Ditado indisponível neste navegador.'); }
  }, []);

  const logAudit = useCallback((text: string) => {
    setAudit((p) => [{ id: uid(), text, at: Date.now() }, ...p]);
  }, []);

  const executeProposal = useCallback(async (proposal: Proposal) => {
    const approved = { ...proposal, status: 'aprovada' as const };
    if (!canExecute(proposal.tool, approved)) {
      setNotice('Esta ação é bloqueada por segurança e não pode ser executada.');
      return;
    }
    setProposals((p) => p.map((x) => (x.id === proposal.id ? approved : x)));
    try {
      let result = 'Executado.';
      if (proposal.tool === 'github.create_repo') {
        result = await githubCreateRepo(githubToken, proposal.payload.repoName || 'projeto-panam', proposal.payload.request || 'Projeto criado com a Panam Assistente');
        await Linking.openURL(result);
      } else if (proposal.tool === 'github.create_issue') {
        result = await githubCreateIssue(githubToken, githubUser, proposal.payload.repo || '', proposal.title, proposal.detail);
        await Linking.openURL(result);
      } else if (proposal.tool === 'job.apply') {
        result = jobsUrl(proposal.payload.request || 'desenvolvedor junior');
        await Linking.openURL(result);
        result = 'Vagas abertas no navegador. Anexe o currículo de Projetos e confirme o envio você mesmo.';
      } else if (proposal.tool === 'email.send') {
        await Linking.openURL(mailtoUrl(proposal.payload.to || '', proposal.title, proposal.payload.body || proposal.detail));
        result = 'E-mail aberto no seu app. Você confirma o envio.';
      } else if (proposal.tool === 'calendar.create') {
        await Linking.openURL(googleCalendarUrl(proposal.title, new Date(Date.now() + 3600000), 60, proposal.detail));
        result = 'Calendário aberto com evento pronto. Você confirma.';
      }
      setProposals((p) => p.map((x) => (x.id === proposal.id ? { ...x, status: 'executada', result } : x)));
      logAudit(`Aprovada e executada: ${proposal.title} — ${result}`);
      setNotice(result);
    } catch (e: any) {
      const msg = e?.message || 'Falha ao executar.';
      setProposals((p) => p.map((x) => (x.id === proposal.id ? { ...x, status: 'falhou', result: msg } : x)));
      logAudit(`Falhou: ${proposal.title} — ${msg}`);
      setNotice(msg);
    }
  }, [githubToken, githubUser, logAudit]);

  const addTaskManual = async () => {
    const title = newTask.trim(); if (!title) return;
    const task: TaskItem = { id: uid(), title, done: false, at: Date.now() };
    setTasks((p) => [task, ...p]); setNewTask('');
  };
  const addMemoryManual = () => {
    const text = newMemory.trim(); if (!text) return;
    setMemories((p) => [...p, { id: uid(), text, at: Date.now() }]); setNewMemory('');
  };

  if (!ready) {
    return <View style={[styles.root, styles.center]}><ActivityIndicator color="#ff5c8a" size="large" /></View>;
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Image source={require('./assets/avatar.png')} style={styles.avatar} />
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{settings.assistantName}</Text>
          <Text style={styles.subtitle}>
            {settings.mode === 'api' ? `IA conectada • ${providerById(settings.providerId).name} • ${settings.model}` : 'v4 • Modo demo offline • memória local'}
          </Text>
        </View>
        <View style={styles.badge}><Text style={styles.badgeText}>{openTasks.length} tarefas • {proposals.filter((x) => x.status === 'pendente').length} aprovações</Text></View>
      </View>


      {tab === 'inicio' && (
        <ScrollView contentContainerStyle={styles.page}>
          <View style={styles.hero}>
            <Image source={require('./assets/avatar.png')} style={styles.heroAvatar} />
            <View style={{ flex: 1 }}>
              <Text style={styles.h1}>Oi, {settings.userName} 👋</Text>
              <Text style={styles.hint}>Sou a {settings.assistantName}, sua IA particular. Crio jogos e sites, preparo currículos, pesquiso, organizo seu dia e automatizo — ações externas só com sua aprovação.</Text>
              <Text style={styles.statusPill}>{settings.mode === 'api' ? `● IA conectada • ${settings.model}` : '● Modo offline pronto • conecte sua chave em Ajustes para IA completa'}</Text>
            </View>
          </View>
          <View style={styles.statsRow}>
            {[[openTasks.length,'tarefas abertas'],[memories.length,'memórias'],[artifacts.length,'projetos'],[proposals.filter(x=>x.status==='pendente').length,'aprovações']].map(([n,l])=>(
              <View key={String(l)} style={styles.stat}><Text style={styles.statNum}>{n}</Text><Text style={styles.statLabel}>{l}</Text></View>
            ))}
          </View>
          <Text style={styles.h1}>O que vamos fazer?</Text>
          <View style={styles.quickRow}>
            {['cria um jogo chamado Caça-Estrelas','cria um site chamado Meu Portfólio','prepara meu currículo','cria tarefa revisar candidaturas','me lembra de estudar amanhã às 9h','pesquisa vagas desenvolvedor junior remoto'].map(q=>(
              <Pressable key={q} style={styles.chip} onPress={()=>{setTab('chat'); send(q);}}><Text style={styles.chipText}>{q}</Text></Pressable>
            ))}
          </View>
          <Text style={[styles.h1,{marginTop:16}]}>Próximas tarefas</Text>
          {openTasks.length===0 ? <Text style={styles.empty}>Nenhuma tarefa aberta. Peça no chat: “cria tarefa ...”.</Text> :
            openTasks.slice(0,5).map(t=><View key={t.id} style={styles.card}><Text style={[styles.cardTitle,{flex:1}]}>{t.title}</Text>{!!t.remindAt && <Text style={styles.cardSub}>⏰ {formatWhen(t.remindAt)}</Text>}</View>)}
          <Pressable style={styles.primaryBtn} onPress={()=>setTab('chat')}><Text style={styles.sendText}>Conversar com a {settings.assistantName}</Text></Pressable>
        </ScrollView>
      )}

      {tab === 'chat' && (
        <>
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.chatList}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            renderItem={({ item }) => (
              <View style={[styles.bubble, item.role === 'user' ? styles.bubbleUser : styles.bubbleBot]}>
                <Text style={styles.bubbleText}>{item.text}</Text>
              </View>
            )}
          />
          {busy && <Text style={styles.typing}>{settings.assistantName} está pensando…</Text>}
          {!!notice && <Text style={styles.notice}>{notice}</Text>}
          <View style={styles.quickRow}>
            {['cria um jogo chamado Caça-Estrelas', 'cria um site chamado Meu Portfólio', 'prepara meu currículo', 'lista tarefas'].map((q) => (
              <Pressable key={q} style={styles.chip} onPress={() => send(q)}><Text style={styles.chipText}>{q}</Text></Pressable>
            ))}
          </View>
          <View style={styles.inputRow}>
            <Pressable style={styles.iconBtn} onPress={dictate} accessibilityRole="button" accessibilityLabel="Ditar por voz"><Text style={styles.iconText}>🎙</Text></Pressable>
            <TextInput
              style={styles.input} value={input} onChangeText={setInput}
              placeholder={`Fala com a ${settings.assistantName}…`} placeholderTextColor="#8b8fa3"
              multiline onSubmitEditing={() => send()}
            />
            <Pressable style={styles.sendBtn} onPress={() => send()} disabled={busy} accessibilityRole="button" accessibilityLabel="Enviar mensagem">
              <Text style={styles.sendText}>Enviar</Text>
            </Pressable>
          </View>
        </>
      )}

      {tab === 'agentes' && (
        <ScrollView contentContainerStyle={styles.page}>
          <Text style={styles.h1}>Agentes especialistas</Text>
          <Text style={styles.hint}>Cada pedido é roteado para o agente certo. Ações externas sempre pedem sua aprovação na aba Ações.</Text>
          {AGENTS.map((a) => (
            <Pressable key={a.id} style={[styles.card, agent === a.id && styles.cardActive]} onPress={() => { setAgent(a.id); setTab('chat'); }}>
              <Text style={{ fontSize: 26 }}>{a.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{a.name}{agent === a.id ? ' • ativo' : ''}</Text>
                <Text style={styles.cardSub}>{a.mission}</Text>
                <Text style={styles.cardSub}>Habilidades: {a.skills.join(', ')}</Text>
              </View>
            </Pressable>
          ))}
          <Text style={[styles.h1, { marginTop: 18 }]}>Ferramentas e segurança</Text>
          {TOOLS.map((t) => (
            <View key={t.id} style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{t.name}</Text>
                <Text style={styles.cardSub}>{t.description}</Text>
              </View>
              <Text style={[styles.risk, t.risk === 'segura' ? styles.riskSafe : t.risk === 'aprovacao' ? styles.riskAsk : styles.riskBlock]}>
                {t.risk === 'segura' ? 'segura' : t.risk === 'aprovacao' ? 'aprovação' : 'bloqueada'}
              </Text>
            </View>
          ))}
          <Text style={[styles.h1, { marginTop: 18 }]}>Limites</Text>
          {LIMITS.map((l) => <Text key={l} style={styles.hint}>• {l}</Text>)}
        </ScrollView>
      )}

      {tab === 'projetos' && (
        <ScrollView contentContainerStyle={styles.page}>
          <Text style={styles.h1}>Projetos e arquivos</Text>
          <Text style={styles.hint}>Jogos, sites, currículos, cartas, planos e código gerados ficam aqui, neste aparelho.</Text>
          {artifacts.length === 0 && <Text style={styles.empty}>Nada ainda. No chat: “cria um jogo...”, “cria um site...” ou “prepara meu currículo”.</Text>}
          {artifacts.map((a) => (
            <View key={a.id} style={styles.cardCol}>
              <Text style={styles.cardTitle}>{a.kind === 'jogo' ? '🎮' : a.kind === 'site' ? '🌐' : a.kind === 'curriculo' ? '💼' : '📄'} {a.title}</Text>
              <Text style={styles.cardSub}>{a.filename} • {new Date(a.at).toLocaleString('pt-BR')}</Text>
              <Text style={styles.preview} numberOfLines={4}>{a.content.slice(0, 400)}</Text>
              <View style={styles.quickRow}>
                <Pressable style={styles.chip} onPress={() => Share.share({ title: a.filename, message: a.content })}>
                  <Text style={styles.chipText}>Compartilhar / salvar</Text>
                </Pressable>
                <Pressable style={styles.chip} onPress={() => setArtifacts((p) => p.filter((x) => x.id !== a.id))}>
                  <Text style={styles.chipText}>Excluir</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      {tab === 'acoes' && (
        <ScrollView contentContainerStyle={styles.page}>
          <Text style={styles.h1}>Ações e aprovações</Text>
          <Text style={styles.hint}>Nada externo acontece sem você aprovar aqui: enviar currículo/e-mail, candidatar, publicar, criar evento.</Text>
          {!!notice && <Text style={styles.notice}>{notice}</Text>}
          {proposals.length === 0 && <Text style={styles.empty}>Nenhuma proposta. Peça no chat algo como “envia meu currículo para vagas”.</Text>}
          {proposals.map((pr) => (
            <View key={pr.id} style={styles.cardCol}>
              <Text style={styles.cardTitle}>{pr.title} • {pr.status}</Text>
              <Text style={styles.cardSub}>{pr.detail}</Text>
              {!!pr.result && <Text style={styles.cardSub}>{pr.result}</Text>}
              {pr.status === 'pendente' && (
                <View style={styles.quickRow}>
                  <Pressable style={[styles.chip, styles.chipActive]} onPress={() => executeProposal(pr)}>
                    <Text style={styles.chipText}>Aprovar e executar</Text>
                  </Pressable>
                  <Pressable style={styles.chip} onPress={() => {
                    setProposals((p) => p.map((x) => (x.id === pr.id ? { ...x, status: 'recusada' } : x)));
                    logAudit(`Recusada: ${pr.title}`);
                  }}><Text style={styles.chipText}>Recusar</Text></Pressable>
                </View>
              )}
            </View>
          ))}
          <Text style={[styles.h1, { marginTop: 18 }]}>Automações</Text>
          {automations.map((a) => (
            <View key={a.id} style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{a.name}</Text>
                <Text style={styles.cardSub}>{a.schedule} — {a.action}</Text>
              </View>
              <Switch value={a.enabled} onValueChange={(v) => {
                setAutomations((p) => p.map((x) => (x.id === a.id ? { ...x, enabled: v } : x)));
                logAudit(`Automação ${a.name} ${v ? 'ativada' : 'desativada'}`);
              }} />
            </View>
          ))}
          <Text style={[styles.h1, { marginTop: 18 }]}>Histórico</Text>
          {audit.length === 0 && <Text style={styles.empty}>Sem registros ainda.</Text>}
          {audit.slice(0, 30).map((e) => (
            <Text key={e.id} style={styles.hint}>{new Date(e.at).toLocaleString('pt-BR')} — {e.text}</Text>
          ))}
        </ScrollView>
      )}

      {tab === 'tarefas' && (
        <ScrollView contentContainerStyle={styles.page}>
          <Text style={styles.h1}>Tarefas e lembretes</Text>
          <View style={styles.inputRow}>
            <TextInput style={styles.input} value={newTask} onChangeText={setNewTask} placeholder="Nova tarefa…" placeholderTextColor="#8b8fa3" />
            <Pressable style={styles.sendBtn} onPress={addTaskManual}><Text style={styles.sendText}>Adicionar</Text></Pressable>
          </View>
          <Text style={styles.hint}>Para lembrete com horário, usa o chat: “me lembra de estudar amanhã às 9h”.</Text>
          {tasks.length === 0 && <Text style={styles.empty}>Nenhuma tarefa ainda.</Text>}
          {tasks.map((t) => (
            <View key={t.id} style={styles.card}>
              <Pressable
                style={[styles.check, t.done && styles.checkDone]}
                onPress={() => setTasks((p) => p.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))}
              ><Text style={styles.checkText}>{t.done ? '✓' : ''}</Text></Pressable>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, t.done && styles.doneText]}>{t.title}</Text>
                {!!t.remindAt && <Text style={styles.cardSub}>⏰ {formatWhen(t.remindAt)}</Text>}
              </View>
              <Pressable onPress={() => setTasks((p) => p.filter((x) => x.id !== t.id))}><Text style={styles.delete}>Excluir</Text></Pressable>
            </View>
          ))}
        </ScrollView>
      )}

      {tab === 'memoria' && (
        <ScrollView contentContainerStyle={styles.page}>
          <Text style={styles.h1}>Memória local</Text>
          <Text style={styles.hint}>Fica só neste aparelho. A IA conectada recebe estas memórias como contexto quando você conversa.</Text>
          <View style={styles.inputRow}>
            <TextInput style={styles.input} value={newMemory} onChangeText={setNewMemory} placeholder="Ex.: meu aniversário é..." placeholderTextColor="#8b8fa3" />
            <Pressable style={styles.sendBtn} onPress={addMemoryManual}><Text style={styles.sendText}>Guardar</Text></Pressable>
          </View>
          <Text style={styles.label}>Buscar na memória (relevância)</Text>
          <TextInput style={styles.field} value={memoryQuery} onChangeText={setMemoryQuery}
            placeholder="ex.: inglês, currículo, treino" placeholderTextColor="#8b8fa3"
            accessibilityLabel="Buscar na memória" />
          {memories.length === 0 && <Text style={styles.empty}>Nada guardado ainda. No chat: “lembra que...”.</Text>}
          {(memoryQuery.trim()
            ? searchMemories(memoryQuery, memories, 20).map((x) => x.memory)
            : memories
          ).map((m) => (
            <View key={m.id} style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{m.pinned ? '📌 ' : ''}{m.title ? `${m.title}: ` : ''}{m.text}</Text>
                {!!m.tags?.length && <Text style={styles.cardSub}>{m.tags.join(' • ')}</Text>}
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={m.pinned ? 'Desafixar memória' : 'Fixar memória'}
                onPress={() => setMemories((p) => p.map((x) => (x.id === m.id ? { ...x, pinned: !x.pinned } : x)))}>
                <Text style={styles.delete}>{m.pinned ? 'Desafixar' : 'Fixar'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Excluir memória"
                onPress={() => setMemories((p) => p.filter((x) => x.id !== m.id))}><Text style={styles.delete}>Excluir</Text></Pressable>
            </View>
          ))}
          {!!memoryQuery.trim() && searchMemories(memoryQuery, memories, 20).length === 0 && memories.length > 0 && (
            <Text style={styles.empty}>Nada relevante para “{memoryQuery}” na memória local.</Text>
          )}
        </ScrollView>
      )}

      {tab === 'ajustes' && (
        <ScrollView contentContainerStyle={styles.page}>
          <Text style={styles.h1}>Ajustes</Text>
          <Text style={styles.label}>Nome da assistente</Text>
          <TextInput style={styles.field} value={settings.assistantName} onChangeText={(v) => setSettings({ ...settings, assistantName: v })} />
          <Text style={styles.label}>Seu nome</Text>
          <TextInput style={styles.field} value={settings.userName} onChangeText={(v) => setSettings({ ...settings, userName: v })} />
          <Text style={styles.label}>Personalidade</Text>
          <View style={styles.quickRow}>
            {(['direta', 'carinhosa', 'engracada', 'profissional'] as const).map((tone) => (
              <Pressable key={tone} style={[styles.chip, settings.tone === tone && styles.chipActive]}
                onPress={() => setSettings({ ...settings, tone })}>
                <Text style={styles.chipText}>{tone}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.cardTitle}>Ouvir respostas em voz</Text>
            <Switch value={settings.voiceOn} onValueChange={(v) => setSettings({ ...settings, voiceOn: v })} />
          </View>

          <Text style={[styles.h1, { marginTop: 22 }]}>Cérebro de IA (sua chave)</Text>
          <Text style={styles.hint}>
            Sem chave, ela funciona em modo demo offline. Com chave, usa qualquer API compatível com OpenAI.
            A chave fica no cofre do aparelho (web: só na sessão) e nunca vai para o GitHub.
          </Text>
          <View style={styles.quickRow}>
            {PROVIDERS.map((p) => (
              <Pressable key={p.id} style={[styles.chip, settings.providerId === p.id && styles.chipActive]}
                accessibilityRole="button" accessibilityLabel={`Provedor ${p.name}`}
                onPress={() => { setDiagnosis(null); setSettings({ ...settings, providerId: p.id, endpoint: p.endpoint, model: p.model, mode: 'api' }); }}>
                <Text style={styles.chipText}>{p.name}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.hint}>{providerById(settings.providerId).note}</Text>
          {!!providerById(settings.providerId).models.length && (
            <View style={styles.quickRow}>
              {providerById(settings.providerId).models.map((m) => (
                <Pressable key={m} style={[styles.chip, settings.model === m && styles.chipActive]}
                  onPress={() => setSettings({ ...settings, model: m, mode: 'api' })}>
                  <Text style={styles.chipText}>{m}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Text style={styles.label}>Endpoint (base URL)</Text>
          <TextInput style={styles.field} autoCapitalize="none" value={settings.endpoint}
            onChangeText={(v) => setSettings({ ...settings, endpoint: v })} />
          <Text style={styles.label}>Modelo</Text>
          <TextInput style={styles.field} autoCapitalize="none" value={settings.model}
            onChangeText={(v) => setSettings({ ...settings, model: v })} />
          <Text style={styles.label}>Chave de API</Text>
          <TextInput style={styles.field} autoCapitalize="none" secureTextEntry value={apiKey}
            placeholder={providerById(settings.providerId).keyHint} placeholderTextColor="#8b8fa3" accessibilityLabel="Chave de API, guardada no cofre do aparelho"
            onChangeText={(v) => { setApiKey(v); saveApiKey(v); }} />
          <View style={styles.quickRow}>
            <Pressable style={[styles.chip, settings.mode === 'demo' && styles.chipActive]}
              onPress={() => setSettings({ ...settings, mode: 'demo' })}><Text style={styles.chipText}>Modo demo</Text></Pressable>
            <Pressable style={[styles.chip, settings.mode === 'api' && styles.chipActive]}
              onPress={() => setSettings({ ...settings, mode: 'api' })}><Text style={styles.chipText}>Usar minha API</Text></Pressable>
            <Pressable style={styles.chip} accessibilityRole="button" accessibilityLabel="Testar conexão com o provedor"
              onPress={async () => {
                setDiagnosis(null); setNotice('Testando conexão…');
                const d = await diagnoseConnection({ endpoint: settings.endpoint, model: settings.model, apiKey });
                setDiagnosis(d); setNotice('');
                logAudit(`Diagnóstico ${providerById(settings.providerId).name}/${settings.model}: ${d.ok ? 'OK' : 'falhou'}${d.latencyMs ? ` em ${d.latencyMs} ms` : ''}`);
              }}><Text style={styles.chipText}>Testar conexão</Text></Pressable>
            {!!providerById(settings.providerId).keysUrl && (
              <Pressable style={styles.chip} onPress={() => Linking.openURL(providerById(settings.providerId).keysUrl!)}>
                <Text style={styles.chipText}>Pegar minha chave</Text>
              </Pressable>
            )}
          </View>
          {!!diagnosis && (
            <View style={styles.cardCol} accessibilityLiveRegion="polite">
              <Text style={styles.cardTitle}>{diagnosis.ok ? '✅ Diagnóstico: conectado' : '⚠️ Diagnóstico: problema encontrado'}</Text>
              <Text style={styles.cardSub}>{diagnosis.message}</Text>
              <Text style={styles.cardSub}>
                Provedor: {providerById(settings.providerId).name} • Modelo: {settings.model}
                {diagnosis.latencyMs ? ` • Latência: ${diagnosis.latencyMs} ms` : ''}
                {diagnosis.modelsFound ? ` • Modelos na conta: ${diagnosis.modelsFound}` : ''}
              </Text>
              <Text style={styles.cardSub}>A chave não aparece aqui nem sai do cofre do aparelho.</Text>
            </View>
          )}
          {!!notice && <Text style={styles.notice}>{notice}</Text>}
          <Text style={styles.label}>Detalhe das respostas</Text>
          <View style={styles.quickRow}>
            {(['curta', 'equilibrada', 'detalhada'] as const).map((d) => (
              <Pressable key={d} style={[styles.chip, settings.detail === d && styles.chipActive]}
                onPress={() => setSettings({ ...settings, detail: d })}>
                <Text style={styles.chipText}>{d}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.switchRow}>
            <Text style={[styles.cardTitle, { flex: 1 }]}>Usar só memórias relevantes (RAG local)</Text>
            <Switch value={settings.useMemoryRag} accessibilityLabel="Usar só memórias relevantes"
              onValueChange={(v) => setSettings({ ...settings, useMemoryRag: v })} />
          </View>
          <Text style={[styles.h1, { marginTop: 22 }]}>Integrações</Text>
          {INTEGRATION_GUIDE.map((g) => (
            <Text key={g.name} style={styles.hint}><Text style={{ fontWeight: '800', color: '#fff' }}>{g.name}: </Text>{g.how}</Text>
          ))}
          <Text style={styles.label}>Usuário do GitHub</Text>
          <TextInput style={styles.field} autoCapitalize="none" value={githubUser} onChangeText={setGithubUser}
            placeholder="ex.: IranVilacas" placeholderTextColor="#8b8fa3" />
          <Text style={styles.label}>Token do GitHub (fine-grained, nunca sua senha)</Text>
          <TextInput style={styles.field} autoCapitalize="none" secureTextEntry value={githubToken}
            placeholder="cole o token aqui" placeholderTextColor="#8b8fa3"
            onChangeText={(v) => { setGithubToken(v); saveSecret('panam.githubToken.v1', v); }} />
          <View style={styles.quickRow}>
            <Pressable style={styles.chip} onPress={async () => {
              try {
                const repos = await githubListRepos(githubUser, githubToken);
                setNotice(repos.length ? `GitHub OK: ${repos.slice(0, 5).map((r) => r.name).join(', ')}` : 'GitHub OK, nenhum repositório público.');
                logAudit('GitHub conectado/listado');
              } catch (e: any) { setNotice(e?.message || 'Falha no GitHub.'); }
            }}><Text style={styles.chipText}>Testar GitHub</Text></Pressable>
            <Pressable style={styles.chip} onPress={() => Linking.openURL('https://github.com/settings/tokens?type=beta')}>
              <Text style={styles.chipText}>Criar token</Text>
            </Pressable>
          </View>

          <Text style={[styles.h1, { marginTop: 22 }]}>Backup</Text>
          <Text style={styles.hint}>Exporte memória, tarefas, projetos e ajustes (sem chaves/tokens) ou restaure colando um backup.</Text>
          <View style={styles.quickRow}>
            <Pressable style={styles.chip} onPress={() => Share.share({ title: 'backup-panam.json', message: JSON.stringify(createBackup({ memories, tasks, artifacts, automations, settings }), null, 2) })}>
              <Text style={styles.chipText}>Exportar backup</Text>
            </Pressable>
          </View>
          <TextInput style={[styles.field,{minHeight:80}]} multiline value={backupText} onChangeText={setBackupText}
            placeholder="cole aqui o backup para restaurar" placeholderTextColor="#8b8fa3" />
          <View style={styles.quickRow}>
            <Pressable style={styles.chip} onPress={() => {
              try { const b=parseBackup(backupText);
                if(b.memories) setMemories(b.memories); if(b.tasks) setTasks(b.tasks);
                if(b.artifacts) setArtifacts(b.artifacts); if(b.automations) setAutomations(b.automations);
                if(b.settings) setSettings({...defaultSettings,...b.settings});
                setNotice('Backup restaurado.'); logAudit('Backup restaurado');
              } catch(e:any){ setNotice(e?.message||'Backup inválido.'); }
            }}><Text style={styles.chipText}>Restaurar backup</Text></Pressable>
          </View>
          <Pressable style={styles.dangerBtn} onPress={() => { setMessages([]); setNotice('Conversa apagada deste aparelho.'); }}>
            <Text style={styles.dangerText}>Apagar conversa</Text>
          </Pressable>
        </ScrollView>
      )}

      <View style={styles.tabBar}>
        {([['inicio', '🏠'], ['chat', '💬'], ['agentes', '🤖'], ['projetos', '📁'], ['acoes', '✋'], ['tarefas', '✅'], ['memoria', '🧠'], ['ajustes', '⚙️']] as [Tab, string][]).map(([key, label]) => (
          <Pressable key={key} style={styles.tabBtn} onPress={() => setTab(key)} accessibilityRole="tab" accessibilityState={{ selected: tab === key }} accessibilityLabel={key}>
            <Text style={[styles.tabText, tab === key && styles.tabActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0d0d17' },
  center: { alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, paddingTop: 48, borderBottomWidth: 1, borderBottomColor: '#23233a' },
  avatar: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: '#ff5c8a' },
  hero: { flexDirection: 'row', gap: 16, backgroundColor: '#1d1d30', borderRadius: 22, padding: 18, marginBottom: 16, alignItems: 'center' },
  heroAvatar: { width: 112, height: 112, borderRadius: 56, borderWidth: 3, borderColor: '#ff5c8a' },
  statusPill: { color: '#7bf1a8', fontSize: 12, fontWeight: '700' },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 18 },
  stat: { flex: 1, backgroundColor: '#1d1d30', borderRadius: 16, padding: 12, alignItems: 'center' },
  statNum: { color: '#fff', fontSize: 22, fontWeight: '800' },
  statLabel: { color: '#a7abc2', fontSize: 11, textAlign: 'center' },
  primaryBtn: { backgroundColor: '#ff5c8a', borderRadius: 16, padding: 16, alignItems: 'center', marginTop: 18 },
  avatarText: { color: '#fff', fontSize: 22, fontWeight: '800' },
  title: { color: '#fff', fontSize: 20, fontWeight: '800' },
  subtitle: { color: '#a7abc2', fontSize: 12, marginTop: 2 },
  badge: { backgroundColor: '#23233a', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  badgeText: { color: '#ffd3df', fontSize: 12, fontWeight: '700' },
  chatList: { padding: 14, gap: 10, flexGrow: 1 },
  bubble: { maxWidth: '86%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 },
  bubbleUser: { alignSelf: 'flex-end', backgroundColor: '#ff5c8a', borderBottomRightRadius: 4 },
  bubbleBot: { alignSelf: 'flex-start', backgroundColor: '#1d1d30', borderBottomLeftRadius: 4 },
  bubbleText: { color: '#fff', fontSize: 15, lineHeight: 21 },
  typing: { color: '#a7abc2', paddingHorizontal: 16, paddingBottom: 4 },
  notice: { color: '#ffd166', paddingHorizontal: 16, paddingVertical: 6, fontSize: 13 },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 12, paddingVertical: 6 },
  chip: { backgroundColor: '#23233a', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  chipActive: { backgroundColor: '#ff5c8a' },
  chipText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 12 },
  iconBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#23233a', alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 20 },
  input: { flex: 1, minHeight: 46, maxHeight: 120, backgroundColor: '#1d1d30', color: '#fff', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  sendBtn: { backgroundColor: '#ff5c8a', borderRadius: 16, paddingHorizontal: 16, height: 46, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: '#fff', fontWeight: '800' },
  page: { padding: 16, paddingBottom: 40 },
  h1: { color: '#fff', fontSize: 22, fontWeight: '800', marginBottom: 10 },
  hint: { color: '#a7abc2', fontSize: 13, lineHeight: 18, marginBottom: 12 },
  empty: { color: '#8b8fa3', marginTop: 16 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#1d1d30', borderRadius: 16, padding: 14, marginBottom: 10 },
  cardTitle: { color: '#fff', fontSize: 15 },
  cardSub: { color: '#a7abc2', fontSize: 12, marginTop: 3 },
  doneText: { textDecorationLine: 'line-through', color: '#8b8fa3' },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: '#ff5c8a', alignItems: 'center', justifyContent: 'center' },
  checkDone: { backgroundColor: '#ff5c8a' },
  checkText: { color: '#fff', fontWeight: '800' },
  delete: { color: '#ff8fab', fontSize: 13, fontWeight: '700' },
  label: { color: '#a7abc2', fontSize: 13, marginTop: 14, marginBottom: 6 },
  field: { backgroundColor: '#1d1d30', color: '#fff', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18 },
  dangerBtn: { marginTop: 26, borderWidth: 1, borderColor: '#ff5c8a', borderRadius: 14, padding: 14, alignItems: 'center' },
  dangerText: { color: '#ff8fab', fontWeight: '800' },
  cardActive: { borderWidth: 2, borderColor: '#ff5c8a' },
  cardCol: { backgroundColor: '#1d1d30', borderRadius: 16, padding: 14, marginBottom: 10 },
  preview: { color: '#a7abc2', fontSize: 12, marginTop: 8, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },
  risk: { fontSize: 11, fontWeight: '800', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4, overflow: 'hidden', color: '#111' },
  riskSafe: { backgroundColor: '#7bf1a8' },
  riskAsk: { backgroundColor: '#ffd166' },
  riskBlock: { backgroundColor: '#ff8fab' },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#23233a', paddingBottom: Platform.OS === 'ios' ? 22 : 8, paddingTop: 8, backgroundColor: '#111122' },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  tabText: { color: '#8b8fa3', fontSize: 13, fontWeight: '700' },
  tabActive: { color: '#ff8fab' },
});
