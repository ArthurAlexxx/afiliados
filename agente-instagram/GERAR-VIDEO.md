# Gerar UM item da pauta (sessão disparada pelo painel)

Esta sessão vem do disparo do painel (com o id no texto, "id=...") ou da tarefa agendada "Fila de vídeos do Instagram" (de hora em hora, sem id: fazer `claim` sem id e, se voltar null, terminar sem mensagem).
Faça só este item e termine. No máximo 2 sessões destas rodam ao mesmo tempo; o painel controla a fila.

**Fluxo (Arthur, 09/12):** o roteiro já entra aprovado e não existe mais prévia sem áudio. Esta sessão gera **direto o vídeo com a voz da Bea**
e sobe. O post nasce em rascunho e chega no app do Arthur, que aceita a postagem ou pede para refazer. Nada sai sem o aceite dele.

## Antes
1. Ler `licoes-videos-virais.md`, `motor/README.md` e `contrato-api.md` (o resto desta pasta só se precisar).
2. `PAINEL=https://painel-production-70761ccd.up.railway.app`, todas as chamadas com `Authorization: Bearer $IG_AGENT_TOKEN`.
   Sem `IG_AGENT_TOKEN` ou sem `ELEVENLABS_API_KEY`: parar e dizer isso no resumo (o painel devolve o item à fila sozinho depois de 100 min).
3. Confirmar o item: `POST $PAINEL/api/instagram/plan {"action":"claim","id":"ID"}`. Se voltar `id: null`, parar (outro já pegou, ou não está aprovado).

## Fazer (voz + vídeo final)
1. Ler o registro (`item` da resposta do claim). Se `item.erro` começa com "refazer:", é o que o Arthur pediu para mudar no vídeo: aplicar
   (se o pedido for sobre o texto, ajustar as cenas e regravar o registro com `upsert`, o status não muda).
   Conferir os preços na grade do dia (`GET /api/grade?day=AAAA-MM-DD`, campo `rows`); se uma oferta acabou ou subiu,
   trocar por outro produto da semana e regravar o registro (`upsert`, o status não muda).
2. Montar o REGISTRO.json do motor (ver `motor/exemplos/segredo-da-julia.json`) com as cenas do roteiro. Não mudar a história sem pedido.
3. `python3 agente-instagram/motor/voz.py REG.json SAIDA/voz` (voz da Bea numa take só, tempos por palavra).
4. `python3 agente-instagram/motor/gerar.py REG.json SAIDA/voz/narracao.mp3 SAIDA/voz/tempos.json SAIDA/final --render`.
5. Conferir quadros com ffmpeg e olhar: pés no chão, nada cortado, um destaque por vez, preços legíveis, a voz batendo com a tela.
   Corrigir e gerar de novo se precisar.
   Se ajustar algo visual (posição de produto, personagem), regravar o registro com `upsert` mandando o `status` atual junto:
   `upsert` sem `status` volta o item para `aprovado` (fila). Depois do envio do vídeo, o status atual é `renderizado`.
6. Subir: `POST /api/instagram/videos` multipart com `planId`, `reels` (reels-9x16.mp4), `feed` (feed-4x5.mp4) e `cover` (frame em t=1.5 s, jpg).
   O item vira `renderizado`, o post nasce em rascunho esperando o aceite do Arthur, ele recebe um aviso no celular e o painel dispara o próximo da fila.

## Se não der
Qualquer falha que você não consiga resolver (motor sem o cenário pedido, voz falhou 2 vezes, render quebrado):
`POST /api/instagram/plan {"action":"fail","id":"ID","motivo":"..."}` — o item vira erro com o motivo e a vaga é liberada.
Se faltar algo no motor, anotar em `motor/pedidos.md` (PR com merge na main, só dentro de `agente-instagram/`).

## Ao terminar
Resumo curto em português: o que subiu (título e horário) ou o motivo da falha. Nunca publicar nem aprovar (aceitar) o post.
