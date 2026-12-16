# Privacidade — Panam Assistente

- Dados do app (conversa, memória, tarefas, ajustes): armazenados localmente
  no aparelho. Nada é enviado para servidor do desenvolvedor.
- Chave de API do usuário: cofre do sistema no Android/iOS; na web,
  `sessionStorage` (apaga ao fechar a aba).
- Modo API: mensagens, memórias e tarefas abertas são enviadas diretamente
  do aparelho ao provedor configurado pelo usuário (ex.: OpenAI, OpenRouter,
  Groq, Ollama local), sujeito à política desse provedor.
- Notificações de lembrete são locais.
- Sem analytics, anúncios ou rastreamento.
