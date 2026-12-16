import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView,
  StyleSheet, Switch, Text, TextInput, View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Speech from 'expo-speech';
import * as Notifications from 'expo-notifications';
import {
  AssistantSettings, ChatMessage, MemoryItem, TaskItem,
  defaultSettings, demoBrain, formatWhen, uid,
} from './src/core';
import { chatWithModel, providerPresets, testConnection } from './src/api';
import { loadApiKey, loadJSON, saveApiKey, saveJSON } from './src/storage';

type Tab = 'chat' | 'tarefas' | 'memoria' | 'ajustes';
const K = { messages: 'panam.messages.v1', memories: 'panam.memories.v1', tasks: 'panam.tasks.v1', settings: 'panam.settings.v1' };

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
  const [tab, setTab] = useState<Tab>('chat');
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
  const listRef = useRef<FlatList<ChatMessage>>(null);

  useEffect(() => {
    (async () => {
      const [m, mem, t, s, key] = await Promise.all([
        loadJSON<ChatMessage[]>(K.messages, []),
        loadJSON<MemoryItem[]>(K.memories, []),
        loadJSON<TaskItem[]>(K.tasks, []),
        loadJSON<AssistantSettings>(K.settings, defaultSettings),
        loadApiKey(),
      ]);
      setMemories(mem); setTasks(t); setSettings({ ...defaultSettings, ...s }); setApiKey(key);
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
    if (settings.mode === 'api' && !isCommand) {
      try {
        reply = await chatWithModel(
          { endpoint: settings.endpoint, model: settings.model, apiKey },
          settings, memories, tasks, history,
        );
      } catch (e: any) {
        reply = `${local.reply}\n\n(API não respondeu: ${e?.message || 'erro desconhecido'} — confira Ajustes.)`;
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
        <View style={styles.avatar}><Text style={styles.avatarText}>{(settings.assistantName || 'P').slice(0, 1)}</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{settings.assistantName}</Text>
          <Text style={styles.subtitle}>
            {settings.mode === 'api' ? `IA conectada • ${settings.model}` : 'Modo demo offline • memória local'}
          </Text>
        </View>
        <View style={styles.badge}><Text style={styles.badgeText}>{openTasks.length} tarefas</Text></View>
      </View>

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
            {['ajuda', 'lista tarefas', 'o que você lembra'].map((q) => (
              <Pressable key={q} style={styles.chip} onPress={() => send(q)}><Text style={styles.chipText}>{q}</Text></Pressable>
            ))}
          </View>
          <View style={styles.inputRow}>
            <Pressable style={styles.iconBtn} onPress={dictate}><Text style={styles.iconText}>🎙</Text></Pressable>
            <TextInput
              style={styles.input} value={input} onChangeText={setInput}
              placeholder={`Fala com a ${settings.assistantName}…`} placeholderTextColor="#8b8fa3"
              multiline onSubmitEditing={() => send()}
            />
            <Pressable style={styles.sendBtn} onPress={() => send()} disabled={busy}>
              <Text style={styles.sendText}>Enviar</Text>
            </Pressable>
          </View>
        </>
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
          {memories.length === 0 && <Text style={styles.empty}>Nada guardado ainda. No chat: “lembra que...”.</Text>}
          {memories.map((m) => (
            <View key={m.id} style={styles.card}>
              <Text style={[styles.cardTitle, { flex: 1 }]}>{m.text}</Text>
              <Pressable onPress={() => setMemories((p) => p.filter((x) => x.id !== m.id))}><Text style={styles.delete}>Excluir</Text></Pressable>
            </View>
          ))}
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
            {providerPresets.map((p) => (
              <Pressable key={p.name} style={styles.chip}
                onPress={() => setSettings({ ...settings, endpoint: p.endpoint, model: p.model, mode: 'api' })}>
                <Text style={styles.chipText}>{p.name}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.label}>Endpoint (base URL)</Text>
          <TextInput style={styles.field} autoCapitalize="none" value={settings.endpoint}
            onChangeText={(v) => setSettings({ ...settings, endpoint: v })} />
          <Text style={styles.label}>Modelo</Text>
          <TextInput style={styles.field} autoCapitalize="none" value={settings.model}
            onChangeText={(v) => setSettings({ ...settings, model: v })} />
          <Text style={styles.label}>Chave de API</Text>
          <TextInput style={styles.field} autoCapitalize="none" secureTextEntry value={apiKey}
            placeholder="cole sua chave aqui" placeholderTextColor="#8b8fa3"
            onChangeText={(v) => { setApiKey(v); saveApiKey(v); }} />
          <View style={styles.quickRow}>
            <Pressable style={[styles.chip, settings.mode === 'demo' && styles.chipActive]}
              onPress={() => setSettings({ ...settings, mode: 'demo' })}><Text style={styles.chipText}>Modo demo</Text></Pressable>
            <Pressable style={[styles.chip, settings.mode === 'api' && styles.chipActive]}
              onPress={() => setSettings({ ...settings, mode: 'api' })}><Text style={styles.chipText}>Usar minha API</Text></Pressable>
            <Pressable style={styles.chip} onPress={async () => {
              try { setNotice(await testConnection({ endpoint: settings.endpoint, model: settings.model, apiKey })); }
              catch (e: any) { setNotice(e?.message || 'Falha ao conectar.'); }
            }}><Text style={styles.chipText}>Testar conexão</Text></Pressable>
          </View>
          {!!notice && <Text style={styles.notice}>{notice}</Text>}
          <Pressable style={styles.dangerBtn} onPress={() => { setMessages([]); setNotice('Conversa apagada deste aparelho.'); }}>
            <Text style={styles.dangerText}>Apagar conversa</Text>
          </Pressable>
        </ScrollView>
      )}

      <View style={styles.tabBar}>
        {([['chat', '💬 Chat'], ['tarefas', '✅ Tarefas'], ['memoria', '🧠 Memória'], ['ajustes', '⚙️ Ajustes']] as [Tab, string][]).map(([key, label]) => (
          <Pressable key={key} style={styles.tabBtn} onPress={() => setTab(key)}>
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
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#ff5c8a', alignItems: 'center', justifyContent: 'center' },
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
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: '#23233a', paddingBottom: Platform.OS === 'ios' ? 22 : 8, paddingTop: 8, backgroundColor: '#111122' },
  tabBtn: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  tabText: { color: '#8b8fa3', fontSize: 13, fontWeight: '700' },
  tabActive: { color: '#ff8fab' },
});
