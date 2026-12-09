# Gerar os vídeos do dia (rotina da madrugada, estilo caixa 3D)

Regra do Arthur (09/12): os roteiros da semana são escritos no domingo (`ROTINA.md`) e **toda madrugada** esta rotina gera
os 3 vídeos **daquele dia** (11:30, 16:00 e 20:30 de Brasília), no estilo **caixa 3D** (`motor/caixa/README.md`), com a voz da Bea.
Cada vídeo sobe para o app do Arthur, que **aceita a postagem** ou pede para **refazer**. Nada sai sem o aceite dele.
Não gerar vídeo de outro dia (o de sexta não é feito na quarta).

## Antes
1. Ler `motor/caixa/README.md`, os dois `motor/caixa/exemplos/`, `licoes-videos-virais.md` e `contrato-api.md`.
2. `PAINEL=https://painel-production-70761ccd.up.railway.app`, todas as chamadas com `Authorization: Bearer $IG_AGENT_TOKEN`.
   Sem `IG_AGENT_TOKEN` ou sem `ELEVENLABS_API_KEY`: parar e dizer isso no resumo.
3. Hoje = data de Brasília. `GET $PAINEL/api/instagram/plan?from=HOJE&to=HOJE` (traz também os `renderizado` de outros dias; ignore esses).

## Para cada item de hoje (em ordem de horário)
- `renderizado` ou `agendado` com `estilo: "caixa-3d"`: já está pronto, pular.
- `gerando`: outra sessão está refazendo (rotina "Refazer vídeos pedidos no app"), pular.
- `renderizado` sem `estilo: "caixa-3d"` (vídeo 2D antigo): `{"action":"regenerate","id":...,"motivo":"refazer na caixa 3D"}` e seguir como item sem vídeo.
- `erro` começando com "refazer:" ou `vídeo recusado:`: é o pedido do Arthur. Aplicar o pedido (no roteiro ou na cena) e anotar a lição geral em `licoes-videos-virais.md`.
- Item sem roteiro no molde (`ideia` sem `narracao`, ou roteiro no formato antigo com o grupo no meio): escrever o roteiro agora, seguindo `ROTINA.md` (molde de curiosidade).
- `publicado`, `recusado` ou `pulado`: não mexer. Recusado é vídeo que o Arthur descartou: não regerar nem fazer outro no lugar.

### Gerar um item
1. Conferir o preço da oferta da legenda na grade (`GET /api/grade?day=HOJE`, campo `rows`; de madrugada a grade do dia pode estar vazia, use a de ontem).
   Se acabou ou subiu, trocar o produto da legenda por outro da semana ligado ao tema.
2. Gravar o registro sem tirar da pauta: `POST /api/instagram/plan {"action":"upsert","registro":{...,"status":"ideia","estilo":"caixa-3d"}}`.
   (Não usar status `roteiro` nem `claim`: a fila antiga gera 2D. O vídeo sobe direto com o `planId`.)
3. Pasta de trabalho `/tmp/video-ID`: `registro.json`, voz (`python3 agente-instagram/motor/voz.py registro.json /tmp/video-ID/voz`), `video.json` e `cena.js`
   escritos para este roteiro, como em `motor/caixa/exemplos/`. Uma sala por batida forte, 3 a 5 planos, pílula da fonte na palavra da fonte.
4. `python3 agente-instagram/motor/caixa/caixa.py /tmp/video-ID --snap ...` e olhar o contact sheet. Corrigir e repetir até ficar bom
   (rostos de frente, nada cortado, um destaque por vez). Depois `--render` em segundo plano (10–15 min) e conferir 3 quadros do mp4.
5. Subir: `POST $PAINEL/api/instagram/videos` multipart com `planId`, `reels=@reels-9x16.mp4` e `cover=@capa.jpg`.
   O item vira `renderizado`, o post nasce em rascunho no horário e o Arthur recebe o aviso no celular.
6. Guardar o `video.json` e o `cena.js` em `motor/caixa/exemplos/<slug>/` quando o vídeo trouxer algo novo (sala, objeto, pose), para os próximos.

## Refazer pedido no app
Quando o Arthur toca em Refazer, o item volta para a fila (`aprovado`, `erro` = "refazer: motivo"). A rotina "Refazer vídeos pedidos no app"
(de hora em hora, 7h37 às 23h37) pega o item com `claim` e segue "Gerar um item" acima, na caixa 3D, aplicando o pedido.
O disparo antigo do painel (rotina "Gerador de vídeo do Instagram") está pausado e gerava 2D: não usar.

## Se não der
Falha que você não consegue resolver: `POST /api/instagram/plan {"action":"fail","id":"ID","motivo":"..."}` e seguir para o próximo item.
Peça nova que faltou no kit: criar no `kit.js`/`pecas.js` (blocos, cores pastel) e documentar no README da caixa.

## Ao terminar
PR com as mudanças em `agente-instagram/` e merge na main. Resumo curto em português: os 3 vídeos de hoje que subiram (título e horário) ou o motivo da falha.
Nunca publicar nem aceitar post.
