# Gerar UM item da pauta (sessão disparada pelo painel)

> **Desde 09/12 (Arthur):** não existe mais a prévia sem áudio para aprovação. Na etapa `previa`, gerar **direto o vídeo com a voz da Bea**
> (passos da etapa final), subir ele como prévia (`preview=1`), fazer `approve_preview` no item, `claim` de novo (etapa `final`) e subir o mesmo vídeo
> como final (`reels`, `feed`, `cover`), sem gerar a voz outra vez. O Arthur só aceita a postagem ou pede para refazer. Nunca aprovar o post.

Esta sessão vem do disparo do painel (com o id) ou da tarefa agendada "Fila de vídeos do Instagram" (de hora em hora, sem id: fazer `claim` sem id e, se voltar null, terminar sem mensagem).
O painel disparou esta sessão com o id do item e a etapa no texto ("id=...", "etapa=previa" ou "etapa=final").
Faça só este item e só esta etapa, e termine. No máximo 2 sessões destas rodam ao mesmo tempo; o painel controla a fila.

- **etapa=previa**: o Arthur aprovou o roteiro. Fazer a prévia em motion **SEM áudio**. **Nunca chamar o ElevenLabs nesta etapa.**
- **etapa=final**: o Arthur aprovou a prévia. Gerar a voz da Bea e o vídeo final. O post já nasce agendado no horário.

## Antes
1. Ler `licoes-videos-virais.md`, `motor/README.md` e `contrato-api.md` (o resto desta pasta só se precisar).
2. `PAINEL=https://painel-production-70761ccd.up.railway.app`, todas as chamadas com `Authorization: Bearer $IG_AGENT_TOKEN`.
   Sem `IG_AGENT_TOKEN` ou sem `ELEVENLABS_API_KEY`: parar e dizer isso no resumo (o painel devolve o item à fila sozinho depois de 100 min).
3. Confirmar o item: `POST $PAINEL/api/instagram/plan {"action":"claim","id":"ID"}`. Se voltar `id: null`, parar (outro já pegou, ou não está aprovado).
   A etapa certa está em `item.etapa` ("previa" ou "final"); vale ela, não o texto.

## Fazer: etapa=previa (sem áudio)
1. Ler o registro (`item` da resposta do claim). Se `item.erro` começa com "refazer prévia:", é o que o Arthur pediu para mudar: aplicar.
   Conferir os preços na grade do dia (`GET /api/grade?day=AAAA-MM-DD`, campo `rows`); se uma oferta acabou ou subiu,
   trocar por outro produto da semana e regravar o registro (`upsert`, o status não muda).
2. Montar o REGISTRO.json do motor (ver `motor/exemplos/segredo-da-julia.json`) com as cenas do roteiro aprovado. Não mudar a história.
3. `python3 agente-instagram/motor/gerar.py REG.json --previa SAIDA/previa` (sem voz).
4. Conferir quadros com ffmpeg e olhar: pés no chão, nada cortado, um destaque por vez, preços legíveis. Corrigir e gerar de novo se precisar.
5. Subir: `POST /api/instagram/videos` multipart com `planId`, `preview=1`, `reels` (previa-9x16.mp4) e `cover` (frame em t=1.5 s, jpg).
   O item vira "previa" e espera o Arthur aprovar no painel.

## Fazer: etapa=final (voz + vídeo final)
1. Ler o registro e conferir os preços de novo (mesma regra da prévia).
2. Montar o REGISTRO.json igual ao da prévia aprovada (mesmas cenas).
3. `python3 agente-instagram/motor/voz.py REG.json SAIDA/voz` (voz da Bea numa take só, tempos por palavra).
4. `python3 agente-instagram/motor/gerar.py REG.json SAIDA/voz/narracao.mp3 SAIDA/voz/tempos.json SAIDA/final --render`.
5. Conferir quadros: além do que a prévia já tinha, a voz batendo com a tela.
6. Subir: `POST /api/instagram/videos` multipart com `planId`, `reels` (reels-9x16.mp4), `feed` (feed-4x5.mp4) e `cover`.
   O post nasce agendado no horário da pauta e o painel dispara o próximo da fila.

## Se não der
Qualquer falha que você não consiga resolver (motor sem o cenário pedido, voz falhou 2 vezes, render quebrado):
`POST /api/instagram/plan {"action":"fail","id":"ID","motivo":"..."}` — o item vira erro com o motivo e a vaga é liberada.
Se faltar algo no motor, anotar em `motor/pedidos.md` (PR com merge na main, só dentro de `agente-instagram/`).

## Ao terminar
Resumo curto em português: o que subiu (prévia ou vídeo final, título e horário) ou o motivo da falha. Nunca publicar nem aprovar o post.
