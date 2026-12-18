# Panam Assistente — IA particular do Iran

Assistente pessoal para **Android, iOS e web** (React Native + Expo + TypeScript):
chat, **memória local**, **tarefas**, **lembretes com notificação**, **voz**
(ouvir respostas; ditado na web/Chrome) e personalidade configurável.

> É uma assistente própria, criada para o Iran. Não é a Muse e não tem acesso
> a contas, arquivos ou mensagens fora deste app.

## Dois cérebros

1. **Modo demo offline (padrão, sem chave):** comandos em português funcionam
   sem internet — memória, tarefas, lembretes, listas, ajuda.
   - `lembra que eu gosto de café`
   - `cria tarefa revisar currículo`
   - `me lembra de estudar amanhã às 9h`
   - `lista tarefas` · `o que você lembra` · `ajuda`
2. **Sua API (opcional):** em **Ajustes**, escolha OpenAI, OpenRouter, Groq,
   Ollama local ou qualquer endpoint compatível com OpenAI
   (`POST /chat/completions`), informe modelo e **cole sua chave**.
   A chave fica no **cofre do aparelho** (Keychain/Keystore; na web, só na
   sessão do navegador) — nunca no GitHub e nunca em servidor nosso.
   Memórias e tarefas abertas vão como contexto para o modelo que você escolher.

## Rodar

```bash
npm install
npm start          # Expo Go / emulador
npm run web        # navegador
npm test           # testes do cérebro offline
npm run typecheck
```

## APK Android

Workflow manual **Android Preview APK** (Actions) compila, valida com
`apksigner` e publica uma **Release com APK direto** instalável
(assinatura debug, distribuição interna). iOS: build via EAS
(`npm run build:preview:ios`) exige conta Apple Developer para aparelho/TestFlight.

## Privacidade

- Conversa, memória e tarefas: **só no aparelho** (AsyncStorage).
- Chave de API: cofre do sistema; apagar em Ajustes limpando o campo.
- Sem analytics, sem rastreamento, sem servidor próprio.
- Ao usar sua API, o texto vai direto do aparelho para o provedor que você
  configurou, nas regras dele.

## Novidades v2 — agentes e ferramentas
- 7 agentes: Geral, Jogos, Sites, Carreira, Pesquisa, Organização e Automação.
- Gera jogo HTML jogável, site responsivo, currículo ATS, carta, plano e código — salvos em **Projetos**.
- Conhecimento offline (programação, carreira, marketing, estudos, finanças, saúde, segurança) + sua chave de IA para qualquer pergunta.
- **Ações**: enviar currículo/e-mail, candidatar, publicar e criar evento só com sua aprovação.
- Integrações sem senha: GitHub (token limitado no cofre), e-mail, calendário, navegador e arquivos.
- Automações e histórico de auditoria. Detalhes: `docs/agentes-e-seguranca.md`.

## Novidades v3 — completa e legítima
- Ícone do APK, splash e avatar no app com a foto de perfil da Panam.
- Tela **Início** com saudação, status da IA, estatísticas, ações rápidas e próximas tarefas.
- Backup exportável/restaurável (memória, tarefas, projetos e ajustes; sem chaves/tokens).
- Versão 3.0.0 (versionCode/buildNumber 3).

---
<!-- marca-iran-vilacas -->
### ✦ Marca do autor

<p align="center"><img src="https://raw.githubusercontent.com/IranVilacas/IranVilacas/main/assets/marca-iran.jpg" alt="Marca de Iran Vilacas" width="420"></p>

**Iran Vilacas** — Analista de Desenvolvimento Jr. | Sistemas de Informação  
[GitHub](https://github.com/IranVilacas) · [LinkedIn](https://www.linkedin.com/in/iran-vilacas-0ba99320a/) · Rio das Ostras/RJ, Brasil

> Construído com curiosidade, código e persistência. — **Iran Vilacas**
