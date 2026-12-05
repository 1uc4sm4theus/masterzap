![MasterWhats — Conversas Vazadas de Daniel Vorcaro](public/assets/og-image.jpg)

# MasterWhats

> Visualizador interativo de 94.099 mensagens de WhatsApp em 89 conversas, reunidas de fontes distintas — de Martha Graeff a Alexandre de Moraes.

**[Acesse ao vivo: masterwhats.recomendeme.com.br](https://masterwhats.recomendeme.com.br/)**

---

Feito por **[Rafael Bressan](https://linkedin.com/in/rafaelbressan)** com **[Claude Code](https://claude.ai/code)**.


## Sobre o Projeto

As conversas vêm de fontes distintas e chegaram ao público em momentos diferentes:

- **Março de 2026 — as conversas com Martha Graeff.** 65.772 mensagens trocadas com a então noiva vazaram para a imprensa e revelaram conexões com autoridades dos Três Poderes, apelidos que viralizaram nas redes e detalhes do maior escândalo bancário da história do Brasil.
- **Setembro de 2026 — o relatório da PF sobre Alexandre de Moraes.** Caiu o sigilo da IPJ-A nº 3298613/2026, em que a Polícia Federal reconstrói, a partir do iPhone de Vorcaro, seus contatos com o ministro do STF e outras 22 pessoas. Não é um export de WhatsApp: as mensagens estavam em imagens dentro do laudo e foram transcritas uma a uma — veja [`data/ipj-3298613/README.md`](data/ipj-3298613/README.md).
- **Grupos citados em reportagens.** Quatro grupos aparecem como conversas separadas, com participantes e trechos atribuídos às fontes; a conversa privada de Antonio Rueda permanece separada do grupo Reunião semanal. G001 — Macallan não tem mensagens ou participantes identificados no material fornecido.
- **Capturas da conversa com Rodrigo Salomão.** 45 mensagens transcritas de capturas de tela; o horário que não aparece na imagem permanece não informado.
- **Conversa identificada como Walfrido Warde New.** 31 mensagens dos dias 15 e 16 de maio de 2025 foram adicionadas a partir de material fornecido ao projeto e identificado como capturas de tela do WhatsApp.
- **Trechos da conversa com ACM Neto.** 14 mensagens foram adicionadas conforme reportagem de Lauro Jardim, em O Globo, de 2 de outubro de 2026, que atribui a origem à PF e ao celular de Daniel Vorcaro. O material não é o chat integral, e algumas datas são aproximadas.

O MasterWhats transforma essas conversas em uma experiência de leitura no estilo WhatsApp Web: navegável, pesquisável e compartilhável. Cada contato tem um perfil que explica quem é a pessoa, o que o material revela e de onde vem a informação. Um novo vazamento entra como mais uma conversa.

### Origem do nome

O nome do repositório — **masterzap** — é uma referência ao projeto original [MasterZap](https://www.reddit.com/r/brasil/s/xQeqrG27p8), criado por **Lucas Matheus** no Replit com Grok. O MasterWhats foi construído a partir dessa inspiração, reimaginando a experiência com uma nova arquitetura e funcionalidades adicionais.

## Funcionalidades

- **Busca inteligente** — encontra conversas pelo nome e mensagens em todas as conversas disponíveis, com suporte a acentos, resultados em tempo real e cache LRU limitado
- **Navegação por calendário** — salte para qualquer dia disponível; períodos sem dia exato continuam parciais e podem ser abertos pelo mês/ano
- **Compartilhamento via link direto** — clique com o botão direito em qualquer mensagem, copie o link e compartilhe. Quem clicar é levado direto para a mensagem exata na conversa — ideal para citar trechos específicos
- **Mensagens favoritas** — salve mensagens pelo menu de cada mensagem e encontre-as no menu da lista de conversas. Os favoritos ficam salvos neste navegador e abrem a conversa na mensagem original
- **Perfis investigativos** — biografia de Vorcaro e Martha com contexto e links para as reportagens
- **Menu de contexto** — copie, compartilhe, favorite ou consulte informações de uma mensagem; só um menu fica aberto, com fechamento por toque externo e botão voltar do Android
- **Proveniência** — o selo "Fonte" em cada mensagem abre as informações do contato diretamente na seção de origem
- **Impressão rápida** — usa a impressão nativa do navegador, sem rasterizar a interface com html2canvas
- **Posição da conversa** — retoma a última mensagem visível ao voltar para um chat
- **Pesquisa completa** — busca dentro de cada conversa e em todo o acervo, aceita termos com ou sem acento, mostra todas as citações em páginas e continua responsiva durante a digitação
- **Links internos** — clique nos trechos citados pela imprensa e vá direto para a mensagem original
- **Biblioteca de mídias** — links com remetente, horário e prévia da mensagem; documentos e mídias podem ser abertos na conversa de origem, inclusive pelo Info do contato. Fotos de perfil escolhidas pelo usuário ficam comprimidas e armazenadas somente neste navegador
- **Totalmente responsivo** — experiência completa no celular e no desktop, um diferencial em relação ao [MasterZap](https://www.reddit.com/r/brasil/s/xQeqrG27p8) original
- **Tema escuro** — alterne pelo ícone abaixo de Sobre na barra lateral; no celular, use o menu da lista de conversas. A preferência fica salva neste navegador
- **Pesquisas de Vorcaro no ChatGPT** — arquivo editorial com consultas citadas em reportagem e respostas identificadas como reconstruções.
- **Master IA** — interface conversacional para consultar mensagens e dados estruturados de pagamentos, eventos e voos. Recupera evidências das conversas, calcula contagens e metadados no navegador, apresenta fontes vinculadas às mensagens originais e pode gerar relatórios em Markdown.

### Master IA e inferência

A Master IA usa os arquivos existentes em `public/data/`; não adiciona backend, banco de dados ou cópia completa das conversas. A busca considera todas as conversas do acervo, independentemente do perfil de telefone ativo, e envia ao modelo somente os trechos mais relevantes dentro do limite de contexto. Os índices de busca preservam o texto completo das mensagens; os chunks por data usam o cache LRU do `DataStore`. Perguntas que exigem varrer o acervo ainda podem levar mais tempo.

As respostas são transmitidas progressivamente quando o endpoint oferece SSE. O usuário pode interromper a geração, copiar ou regenerar a última resposta; o Markdown inclui código, tabelas, listas e citações. As sessões ficam salvas localmente no navegador e podem ser retomadas pelo histórico.

Quando uma conversa tem `group_sources`, a Master IA pode citar essas referências jornalísticas com IDs como `[J1]`, ligados às evidências do acervo `[E1]`. Os links são exibidos na resposta e no relatório Markdown; a fonte é identificada como contexto da conversa, não como confirmação independente de cada mensagem. As URLs são validadas no navegador e não são enviadas ao modelo.

Perguntas quantitativas e de metadados são respondidas localmente. Para síntese de mensagens, o navegador envia ao deployment GPT-OSS na Nosana apenas a pergunta e um conjunto limitado de trechos recuperados, via `/api/master-ia/v1/chat/completions`. Um proxy relativo do próprio site evita diferenças de CORS entre desenvolvimento e produção; `src/lib/master-ia-config.js` centraliza o endpoint interno e o modelo. A inferência não usa a API da OpenAI nem credenciais privadas.

O proxy é configurado no Vite para desenvolvimento e no Vercel para produção. Somente mensagens recuperadas para uma pergunta são enviadas ao modelo; perguntas locais de contagem não fazem chamada de inferência.

#### Funcionalidades e testes adversariais

- Consulta conversacional com histórico de sessão, respostas progressivas que podem ser interrompidas, regeneração e cópia/exportação de relatórios Markdown.
- Recupera trechos de mensagens em diferentes conversas e inclui evidências estruturadas de pagamentos, eventos e voos; contagens e perguntas sobre metadados são processadas localmente.
- A bateria determinística usa apenas fixtures sintéticas para verificar a separação entre instruções e evidências, tentativas de jailbreak, dados-canário fora do escopo, perguntas com premissas falsas e evidências conflitantes.
- Execute a bateria com `npm run test -- --run tests/unit/master-ia-adversarial.test.js`.

Esses testes verificam a montagem do contexto e os limites dos dados enviados pelo frontend; não avaliam a resposta de um modelo real nem garantem resistência comportamental a prompt injection ou jailbreak. Nenhuma mensagem real do acervo é usada como payload adversarial.

## Tecnologia

| Stack | Detalhe |
|-------|---------|
| **Frontend** | Vanilla JS — zero frameworks |
| **Build** | Vite |
| **Dados** | 94.099 mensagens em 89 conversas, divididas em arquivos JSON por data |
| **Carregamento** | Lazy loading com cache LRU por dia |
| **Deploy** | Vercel com headers de segurança (HSTS, X-Frame-Options, nosniff) |
| **SEO** | Open Graph, Twitter Cards, JSON-LD, sitemap |

## Como Rodar Localmente

```bash
git clone https://github.com/rafaelbressan/masterzap.git
cd masterzap
npm install
npm run dev           # Regenera public/data/ e inicia o servidor de desenvolvimento
npm run export        # Gera o export limpo (Markdown, JSON, zip) em public/export/
npm run prerender     # Depois do vite build: páginas /chat/<id>, llms-full.txt e sitemap em dist/
```

### Outros comandos

```bash
npm run split-data    # Regenera os arquivos JSON por data em public/data/
npm run build         # Build de produção
npm run preview       # Preview do build
npm run test          # Testes unitários (Vitest)
npm run test:e2e      # Testes E2E (Playwright)
```

## Estrutura do Projeto

```
src/                  # Código-fonte (styles, lib, components)
public/data/          # Dados por data e índice compacto de mídia (gitignored, gerado por split-data)
public/export/        # Export limpo por conversa e completo (gitignored, gerado por export)
public/assets/        # Assets estáticos (favicon, background, SVGs)
data/                 # Dados originais (messages.json, index.json)
scripts/              # Scripts de build (split_data.py)
tests/unit/           # Testes unitários (Vitest)
tests/e2e/            # Testes E2E (Playwright)
```

## Exportar os dados

Tudo que o site mostra sai limpo, sem precisar do site:

- **Por conversa** — no menu `⋮` de cada chat, "Exportar (.md)" ou "Exportar (.json)".
- **Tudo** — no menu `⋮` da lista de conversas, "Exportar tudo (.zip)": os 24 pares `.md`/`.json` mais um `README.md`.
- **Por URL** — `/export/masterwhats-<conversa>.md`, `/export/masterwhats-<conversa>.json`, `/export/masterwhats.md`, `/export/masterwhats.json`, `/export/masterwhats-export.zip`.

O `.md` se explica sozinho: proveniência (fonte, documento e seu sha256, período, fuso), quem é o contato com fontes, e as mensagens dia a dia — as do relatório da PF citam `laudo p. N, fig. M`. O `.json` traz os mesmos metadados e perfil, mais todas as mensagens com os campos originais e `timestamp` com fuso (`-03:00`). Gerado no build por `scripts/export.mjs`, que importa os perfis do próprio app para não descolar.

## Limitações Conhecidas

- **Apenas mensagens de texto** — imagens, áudios, vídeos, stickers e documentos não foram incluídos nos vazamentos. As mensagens de mídia aparecem com placeholder indicando o tipo de conteúdo.
- **Conversas do relatório da PF são trechos** — exceto a de Alexandre de Moraes, as outras 22 aparecem no laudo apenas nos pontos que a PF citou; a conversa completa não consta do documento.

Se novas mídias ou conversas se tornarem públicas, o projeto está preparado para incorporá-las.

## Contribua

Pull requests são bem-vindos! Algumas formas de contribuir:

- **Correções e melhorias** — bugs, acessibilidade, performance
- **Novas conversas vazadas** — se outros diálogos se tornarem públicos, o sistema de dados suporta expansão
- **Mídias** — se imagens, áudios ou documentos forem disponibilizados, há espaço para integrá-los
- **Funcionalidades de compartilhamento** — novas formas de citar e compartilhar trechos
- **Insights e análises** — visualizações, estatísticas, destaques automáticos

O projeto usa **Vitest** para testes unitários e **Playwright** para testes E2E. Rode `npm run test` antes de abrir um PR.

## Roadmap

A arquitetura já está ~80% preparada para escalar. O `DataStore` é agnóstico por conversa, o router suporta `#/chat/{conversationId}` para qualquer diálogo, e o sidebar renderiza uma lista dinâmica.

| Prioridade | Item | Status |
|------------|------|--------|
| Alta | Suporte a múltiplas conversas vazadas | Feito — 89 conversas de quatro fontes, incluindo grupos, trechos jornalísticos e transcrições de capturas |
| Alta | Cache de índice de busca por conversa | Feito — cache LRU limitado |
| Média | Busca cruzada entre conversas | Feito — resultados globais com suporte a acentos |
| Média | Suporte a mídias (imagens, áudio, vídeo) | Aguardando disponibilidade do conteúdo |
| Média | Compartilhamento de intervalos de mensagens | Não iniciado |
| Baixa | Otimização para 100+ conversas (paginação, cache namespacing) | Não iniciado |

## Aviso Legal

As informações compiladas neste projeto são de domínio público, extraídas de reportagens jornalísticas e fontes abertas. Este projeto não tem vinculação com nenhuma das partes envolvidas.

---

## English Summary

**MasterWhats** is an interactive viewer for 94,077 messages and published excerpts across 89 conversations: the leaked exchanges with Martha Graeff, the Federal Police report on Daniel Vorcaro's contacts, four groups described in published reporting, and a 45-message screenshot transcription of the Rodrigo Salomão conversation. Group excerpts are attributed to their sources and are not represented as full conversation exports. Built with vanilla JS and Vite, it features global search for conversations and messages with accent support, calendar navigation, direct message link sharing, investigative profiles, and a fully responsive WhatsApp Web-like interface optimized for mobile.

The repo name "masterzap" references the original [MasterZap](https://www.reddit.com/r/brasil/s/xQeqrG27p8) project by Lucas Matheus (built on Replit with Grok), which inspired this reimagined version.

**Contributions welcome** — new leaked conversations, media support, sharing improvements, and bug fixes. See the Roadmap section above. Only text messages are currently available; images, audio, and video were not part of the leaks.

**[Live: masterwhats.recomendeme.com.br](https://masterwhats.recomendeme.com.br/)** | **Author: [Rafael Bressan](https://linkedin.com/in/rafaelbressan)**
