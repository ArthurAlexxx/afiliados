# Contrato da API do Instagram automático (main, PR #58)

Código: `src/lib/instagram.ts` e `src/app/api/instagram/*`.

## Status de um post
| status | significado na tela |
|---|---|
| draft | aguardando aprovação |
| scheduled | aprovado, sai no horário |
| publishing | publicando (a Meta está processando o vídeo) |
| published | publicado (`simulated = 1` quando foi em modo teste) |
| held | segurado: um preço do vídeo subiu na grade (motivo em `error`) |
| rejected | recusado (motivo em `reject_reason`) |
| failed | erro depois de 3 tentativas (motivo em `error`) |

Cancelados não aparecem. O robô só publica `scheduled` com horário vencido.

## GET /api/instagram/posts?status=draft,scheduled&from=ISO&to=ISO
```json
{"posts":[{
  "id":2,"video_id":1,"video_title":"O segredo da Júlia","status":"scheduled",
  "caption":"Toda amiga tem aquela que sempre paga menos 👀 ...\n#maternidade #mãedeprimeiraviagem",
  "first_comment":"Comenta GRUPO aqui embaixo que eu te mando o link no direct 💌",
  "hashtags":["#maternidade","#mãedeprimeiraviagem"],
  "variants":[{"angle":"curiosidade","caption":"...","firstComment":"..."}],
  "scheduled_at":"2026-12-06T15:00:00.000Z",
  "published_at":null,
  "permalink":null,"error":null,"reject_reason":null,"simulated":0,"attempts":0,
  "video_url":"/api/instagram/media/1?kind=reels","feed_url":null,"thumb_url":null,
  "created_at":"2026-12-06 01:08:34"
}]}
```
`published_at` e `created_at` vêm como texto UTC `AAAA-MM-DD HH:MM:SS`. `thumb_url` só existe quando o vídeo tem capa. `video_url` e `thumb_url` abrem com o cookie do painel e aceitam Range (serve direto em `<video src>`).

## POST /api/instagram/posts
- `{"action":"approve","id":2,"scheduledAt":"ISO"}`: exige horário (no corpo ou já salvo), senão erro "escolha o horário antes de aprovar".
- `{"action":"reject","id":2,"reason":"..."}`
- `{"action":"edit","id":2,"caption":"...","firstComment":"...","scheduledAt":"ISO","variant":1}`: `variant` troca a legenda por uma das versões da IA.
- `{"action":"create","videoId":1,"scheduledAt":"ISO"}`: a IA escreve a legenda; o post nasce `draft`.

Resposta: `{"ok":true,"post":{...mesmo formato}}` ou `{"ok":false,"error":"..."}` (HTTP 400).

## PATCH /api/instagram/posts/[id]
Mesmos campos do edit e mais `action`: `regenerate` (a IA reescreve as 3 versões), `publishNow`, `retry` (para failed/held), `unapprove`, `cancel`. DELETE cancela.

## Outras rotas
- `GET /api/instagram` → `{account:{connected,username,expiresAt}, config:{mode,slots,fillSlots,dryRun,keyword,groupLink}, limit, videos:[{id,title,story_no,script,offers,hasReels,hasFeed,hasCover,published,pending}], posts}`
- `PUT /api/instagram` com parte da config.
- `POST /api/instagram/videos` multipart: title, storyNo, script, captionHint, offers (JSON `[{title,de,por}]`), reels (mp4 9:16, obrigatório), feed (mp4 4:5), cover (jpg). Com `id`, atualiza. `DELETE /api/instagram/videos?id=`.
- Botão "Conectar Instagram": link para `/api/instagram/oauth`. A volta cai em `/instagram?conexao=ok:@usuario` ou `conexao=erro:...`, então a página deve ser `/instagram`.

# Pauta diária (PR #60)

## GET /api/instagram/plan?from=AAAA-MM-DD&to=AAAA-MM-DD
`{"items":[registro]}`. Os campos do registro são os de `instagram/formato-video-diario.md`, como o agente gravou (id, data_post, status, titulo, gancho_tela, estrutura, narrador, ofertas, narracao, cenas, legenda_post, hashtags...). Mais estes:
- `erro`, `regenerar` (bool: o Arthur pediu outro roteiro)
- `video_id`, `post_id`, `permalink`
- `reels_url`, `feed_url`, `thumb_url`: abrem com o cookie do painel e são null até o vídeo existir.

Status: ideia | roteiro | aprovado | voz | renderizado | agendado | publicado | erro | **recusado** (o Arthur descartou o vídeo; `pulado` nos registros antigos). Quando o vídeo já virou post, o status acompanha o post: post aprovado = agendado, publicado = publicado, falhou ou segurado = erro.

## POST /api/instagram/plan
- `{"action":"approve","id":"..."}`: aprova o roteiro (só de ideia, roteiro ou erro).
- `{"action":"regenerate","id":"...","motivo":"opcional"}`: volta para ideia com regenerar=true; o agente refaz.
- `{"action":"reject","id":"..."}`: recusado pelo Arthur (cancela o post se houver). O vídeo não é refeito: `upsert` com esse id é recusado. O horário fica livre para um roteiro novo, com outro id.
- `{"action":"move","id":"...","data_post":"2026-12-09T12:00:00-03:00"}`: o post ligado acompanha.
- `{"action":"upsert","registro":{...}}`: só o agente usa.

Resposta: `{"ok":true,"item":{...}}` ou `{"ok":false,"error":"..."}`.

A aprovação do **post** (vídeo pronto + legenda) continua em /api/instagram/posts. Fluxo: aprova o roteiro na pauta → vídeo renderizado sobe com planId → nasce o post em rascunho no horário → aprova o post → robô publica.

# Prévia sem áudio (PR #64, regra do Arthur 05/12)
Antes da voz (ElevenLabs), o vídeo em motion SEM áudio vai para aprovação.
- Status novos na pauta: `previa` (esperando aprovação da prévia) e `previa_aprovada` (pode gerar a voz).
- Fluxo: roteiro → aprovado → previa → previa_aprovada → voz → renderizado → agendado → publicado.
- Registro ganha `previa_url` (abre com o cookie do painel) e `preview_video_id`.
- `POST /api/instagram/plan` `{"action":"approve_preview","id":"..."}` e `{"action":"reject_preview","id":"...","motivo":"..."}` (volta para "aprovado", com o motivo em `erro`).
- O motor sobe a prévia com `POST /api/instagram/videos` multipart: `planId`, `preview=1`, `reels` (mp4 sem áudio), `cover` opcional.

## DM automática por comentário

O robô verifica os comentários dos posts a cada 2 minutos (dentro do igTick). Ele manda uma DM com o link quando o comentário:
- tem uma palavra-chave: `keyword` + `dmKeywords`, sem diferença de acento ou maiúscula;
- é só emoji de carinho;
- ou, nos outros casos, a IA (claude-haiku-5-5) acha que a pessoa gostou ou se interessou: "amei", "que lindo", marcou uma amiga…

Limites:
- Uma DM por comentário, uma por pessoa por post e uma por pessoa a cada 24 h.
- Só comentários dos últimos 7 dias.
- Sem `groupLink` configurado, não envia nada.

Opcionalmente responde o comentário em público, com uma frase sorteada de `publicReplyTexts`.

Configuração (PUT /api/instagram, campos de igConfig):
- `autoDm`: bool (padrão true)
- `groupLink`: link da landing page ou do convite do grupo
- `dmKeywords`: string[]
- `dmUseAi`: bool
- `dmText`: texto da DM; `{link}` e `{nome}` são substituídos
- `publicReply`: bool
- `publicReplyTexts`: string[]

Endpoints:
- `GET /api/instagram/autodm?limit=100` devolve `{config, preview, stats:{last7d:{sent,skipped,dup,failed}, lastSent, checkedAt}, items:[{comment_id, media_id, permalink, username, text, reason: palavra|emoji|ia|ignorado, status: sent|skipped|dup|failed, error, public_reply, commented_at, created_at}]}`.
- `POST /api/instagram/autodm`:
  - `{action:"run"}` verifica agora;
  - `{action:"retry", id}` avalia o comentário de novo.
- `GET /api/instagram/comments`: cada comentário ganha `auto_reply` (status acima ou null) e `auto_reason`.
- `GET /api/instagram/health`: ganha `autoDm: {on, hasLink, last7d, lastSent, checkedAt}`.

# Fluxo automático e referências (06/12)
- Fila de geração: `approve` (roteiro) põe o item em `aprovado` e `approve_preview` (prévia) em `previa_aprovada`; os dois são a fila.
  O painel dispara a rotina de geração (IG_VIDEO_ROUTINE_URL/TOKEN no Railway) com `etapa=previa` ou `etapa=final`, no máximo 2 em `gerando`
  (o item em `gerando` traz `etapa`). `reject_preview {motivo}` volta para `aprovado` com "refazer prévia: motivo". Vídeo final sem prévia aprovada é recusado. `GET /plan` traz `fila_posicao` em cada item e `fila: {automatica, max_gerando}`.
  Agente: `{"action":"claim","id?":"..."}` → `{id|null, motivo?, item}`; `{"action":"fail","id":"...","motivo":"..."}` → `erro`.
  Item gerando há mais de 100 min volta para a fila (2 tentativas, depois `erro`).
- Vídeo final (sem `preview`) com `planId`: o item vira `renderizado`, nasce o post em rascunho no horário `data_post` e a fila anda.
  Post recusado: o item aparece como `erro` com `vídeo recusado: motivo`; subir um vídeo novo com o mesmo `planId` cria um post novo.
- `GET /api/instagram/referencias?perfis=a,b&limit=12[&force=1]` → `{ok, reels:[{id, perfil, url, legenda, views, curtidas, comentarios, duracao, postado, dias, views_por_dia, video, capa}], erros, atualizado}`.
  Busca no Apify (robô apify~instagram-reel-scraper) e guarda cada perfil 3 dias.
- `GET /api/instagram/referencias/video?id=SHORTCODE` → o mp4 (só de Reels já listados).
- O token do agente (`IG_AGENT_TOKEN`) abre: pauta, envio de vídeos e, só leitura, `/api/grade`, `/api/instagram/insights` e `/api/instagram/referencias*`.

# Aceite do vídeo pronto (09/12, substitui a prévia sem áudio e a aprovação de roteiro)
Regra do Arthur: os roteiros são aprovados sozinhos e o vídeo sai direto com a voz masculina (Marcio). O vídeo pronto chega no app para ele aceitar ou refazer. Nada sai sem o aceite.
- Status da pauta: `ideia` → `aprovado` (fila) → `gerando` → `renderizado` (esperando o aceite) → `agendado` → `publicado` (+ `erro`, `recusado`). Não existem mais `previa`, `previa_aprovada`, `voz`, nem `etapa`, `previa_url` e `preview_video_id`.
- `upsert` com status `roteiro` grava o item já como `aprovado` e a fila anda na hora. O agente não precisa chamar `approve`.
- `POST /api/instagram/videos` com `planId` (sem `preview`): o vídeo com voz; o post nasce **sempre em rascunho** e o Arthur recebe um push "Vídeo pronto para aceitar". `preview=1` é recusado.
- `POST /api/instagram/plan`:
  - `{"action":"accept","id":"..."}` (tela): o post vira agendado no `data_post` (ou sai na hora, se o horário já passou).
  - `{"action":"redo","id":"...","motivo":"..."}` (tela, motivo obrigatório): recusa o post, volta o item para a fila (`aprovado`) com `erro` = "refazer: motivo" e sem `video_id`/`post_id`. O texto do disparo leva o pedido.
  - `{"action":"approve","id":"..."}`: só para mandar de novo à fila um item em `erro` (ou `ideia`).
  - `{"action":"regenerate","id":"...","motivo?":"..."}`: outro roteiro do zero (volta para `ideia`, cancela o post em rascunho).
  - `approve_preview` e `reject_preview` não existem mais.
- `GET /api/instagram/plan` sempre inclui os itens em `renderizado`, mesmo fora do período pedido.
