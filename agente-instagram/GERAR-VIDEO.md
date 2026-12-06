# Gerar o vídeo de UM item da pauta (sessão disparada pelo painel)

O Arthur aprovou o roteiro no painel e o painel disparou esta sessão com o id do item no texto ("id=...").
Faça só este item, do começo ao fim, e termine. No máximo 2 sessões destas rodam ao mesmo tempo; o painel controla a fila.

## Antes
1. Ler `licoes-videos-virais.md`, `motor/README.md` e `contrato-api.md` (o resto desta pasta só se precisar).
2. `PAINEL=https://painel-production-70761ccd.up.railway.app`, todas as chamadas com `Authorization: Bearer $IG_AGENT_TOKEN`.
   Sem `IG_AGENT_TOKEN` ou sem `ELEVENLABS_API_KEY`: parar e dizer isso no resumo (o painel devolve o item à fila sozinho depois de 100 min).
3. Confirmar o item: `POST $PAINEL/api/instagram/plan {"action":"claim","id":"ID"}`. Se voltar `id: null`, parar (outro já pegou, ou não está aprovado).

## Fazer
1. Ler o registro (`item` da resposta do claim). Conferir os preços na grade do dia (`GET /api/grade?day=AAAA-MM-DD`, campo `rows`);
   se uma oferta acabou ou subiu, trocar por outro produto da semana e regravar o registro (`upsert`, o status não muda).
2. Montar o REGISTRO.json do motor (ver `motor/exemplos/segredo-da-julia.json`) com as cenas do roteiro aprovado. Não mudar a história:
   foi isso que o Arthur aprovou.
3. `python3 agente-instagram/motor/voz.py REG.json SAIDA/voz` (voz da Bea numa take só, tempos por palavra).
4. `python3 agente-instagram/motor/gerar.py REG.json SAIDA/voz/narracao.mp3 SAIDA/voz/tempos.json SAIDA/final --render`.
5. Conferir quadros com ffmpeg e olhar: pés no chão, nada cortado, um destaque por vez, preços legíveis, voz batendo com a tela.
   Corrigir e renderizar de novo se precisar.
6. Subir: `POST /api/instagram/videos` multipart com `planId`, `reels` (reels-9x16.mp4), `feed` (feed-4x5.mp4) e `cover`
   (frame do gancho em t=1.5 s, jpg). O post nasce em rascunho no horário da pauta e o painel já dispara o próximo da fila.

## Se não der
Qualquer falha que você não consiga resolver (motor sem o cenário pedido, voz falhou 2 vezes, render quebrado):
`POST /api/instagram/plan {"action":"fail","id":"ID","motivo":"..."}` — o item vira erro com o motivo e a vaga é liberada.
Se faltar algo no motor, anotar em `motor/pedidos.md` (PR com merge na main, só dentro de `agente-instagram/`).

## Ao terminar
Resumo curto em português: o vídeo subiu (título e horário) ou o motivo da falha. Nunca publicar nem aprovar o post.
