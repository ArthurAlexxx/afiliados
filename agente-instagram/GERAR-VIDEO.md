# Gerar os vídeos do dia (rotina da madrugada, caixa 3D masculina)

Os roteiros da semana são escritos no domingo (`ROTINA.md`). **Toda madrugada** esta rotina gera os 3 vídeos **daquele dia**
(11h30, 16h e 20h30 de Brasília) na **caixa 3D** (`motor/caixa/README.md`), com a voz masculina (Marcio), e sobe cada um para o app do Arthur,
que **aceita a postagem**, pede para **refazer** ou **recusa**. Nada sai sem o aceite dele. Não gerar vídeo de outro dia.

## Antes
1. Ler `molde.md`, `motor/caixa/README.md`, o exemplo `motor/caixa/exemplos/perfume-que-some/`, `licoes-videos-virais.md` e `contrato-api.md`.
2. `PAINEL=https://painel-production-70761ccd.up.railway.app`, todas as chamadas com `Authorization: Bearer $IG_AGENT_TOKEN`.
   Sem `IG_AGENT_TOKEN` ou sem `ELEVENLABS_API_KEY`: parar e dizer isso no resumo.
3. Hoje = data de Brasília. `GET $PAINEL/api/instagram/plan?from=HOJE&to=HOJE` (traz também os `renderizado` de outros dias; ignore esses).

## Para cada item de hoje (em ordem de horário)
- `renderizado` ou `agendado`: já está pronto, pular. `gerando`: outra sessão está refazendo, pular.
- `publicado`, `recusado` ou `pulado`: não mexer.
- `erro` começando com "refazer:" ou "vídeo recusado:": é o pedido do Arthur. Aplicar o pedido e anotar a lição geral em `licoes-videos-virais.md`.
- Item sem `narracao` no molde: escrever o roteiro agora, seguindo `ROTINA.md` e `molde.md`.

### Gerar um item
1. Conferir o preço do produto da legenda na grade do grupo masculino (`GET /api/grade?jid=120363432985406365@g.us&day=HOJE`, campo `rows`;
   de madrugada a grade do dia pode estar vazia, use a de ontem). Se acabou ou subiu, trocar por outro produto da mesma categoria.
2. Gravar o registro sem tirar da pauta: `POST /api/instagram/plan {"action":"upsert","registro":{...,"status":"ideia","estilo":"caixa-3d"}}`.
3. Pasta de trabalho `/tmp/video-ID`: `registro.json`; voz com `python3 agente-instagram/motor/voz.py /tmp/video-ID/registro.json /tmp/video-ID/voz`;
   `video.json` e `cena.js` escritos para este roteiro, como no exemplo. 3 a 5 salas ou planos, pílula da fonte na palavra da fonte.
4. `python3 agente-instagram/motor/caixa/caixa.py /tmp/video-ID --snap t1,t2,...` (um quadro por batida) e **olhar** `snap/contact-sheet*.jpg`.
   Corrigir e repetir até ficar bom: rostos de frente ou 3/4, ninguém cortado na borda, texto sem cobrir rosto, um destaque por vez.
   Depois `--render` em segundo plano (10 a 15 min) e conferir 3 quadros do mp4 com ffmpeg.
5. Subir: `POST $PAINEL/api/instagram/videos` multipart com `planId`, `reels=@reels-9x16.mp4` e `cover=@capa.jpg`.
   O item vira `renderizado`, o post nasce em rascunho no horário e o Arthur recebe o aviso no celular.
6. Peça nova (objeto, sala, pose) que pode servir de novo: levar para o `kit.js`/`pecas.js`, documentar no README da caixa
   e guardar o vídeo em `motor/caixa/exemplos/<slug>/` (`registro.json`, `video.json`, `cena.js`).

## Refazer pedido no app
Quando o Arthur toca em Refazer, o item volta para a fila (`aprovado`, `erro` = "refazer: motivo"). A rotina "Refazer vídeos pedidos no app"
(de hora em hora, 7h37 às 23h37) pega o item com `claim` e segue "Gerar um item" acima, aplicando o pedido.

## Se não der
Falha que você não consegue resolver: `POST /api/instagram/plan {"action":"fail","id":"ID","motivo":"..."}` e seguir para o próximo item.

## Ao terminar
PR com as mudanças em `agente-instagram/` e merge na main. Resumo curto em português: os vídeos de hoje que subiram (título e horário) ou o motivo da falha.
Nunca publicar nem aceitar post.
