# Rotina do agente de vídeos (o que cada execução agendada faz)

Cada execução é uma sessão nova na nuvem (ambiente "afiliados"), com este repositório. Ela não lembra das anteriores:
tudo o que importa está nesta pasta (manual, lições, banco, aprendizados) e na pauta do painel.

## Antes de tudo
1. Ler `manual-do-agente.md`, `licoes-videos-virais.md`, `banco-de-historias.md`, `formato-video-diario.md`,
   `aprendizados.md`, `motor/README.md` e `contrato-api.md`.
2. Conferir o acesso: `PAINEL=https://painel-production-70761ccd.up.railway.app` e `IG_AGENT_TOKEN` no ambiente.
   Todas as chamadas levam `Authorization: Bearer $IG_AGENT_TOKEN`. Sem o token, parar e dizer isso no resumo final.
3. Fuso: America/Sao_Paulo. "Hoje" e "amanhã" são no horário de Brasília.

## Passo a passo (levar cada item o mais longe possível, até o próximo portão do Arthur)
Ler a pauta dos próximos 7 dias: `GET $PAINEL/api/instagram/plan?from=HOJE&to=HOJE+7`.

O agente roda várias vezes por dia. Em cada execução, **não** avançar só um degrau: levar cada item até onde der sem o Arthur
(os portões são: roteiro aprovado, prévia aprovada e post aprovado no painel). Fazer todos os itens que estiverem prontos para andar.
Ordem: primeiro o que sai mais cedo (data_post mais próxima); dentro do mesmo dia, voz/vídeo final antes de prévia, prévia antes de roteiro.
Prazo: o vídeo final de cada post tem que estar no painel pelo menos 6 h antes do horário dele. Se não der tempo para todos,
priorizar os das próximas 48 h e dizer no resumo quais ficaram para a próxima execução.

1. **previa_aprovada → voz → renderizado** (só se `ELEVENLABS_API_KEY` estiver no ambiente; senão deixar como está e avisar):
   - `python3 agente-instagram/motor/voz.py REG.json SAIDA/voz` (voz da Bea numa take só + tempos por palavra);
   - `python3 agente-instagram/motor/gerar.py REG.json SAIDA/voz/narracao.mp3 SAIDA/voz/tempos.json SAIDA/final --render`;
   - subir: `POST /api/instagram/videos` multipart com `planId`, `reels` (reels-9x16.mp4), `feed` (feed-4x5.mp4) e `cover` (frame do gancho em t=1.5 s, jpg).
     O post nasce como rascunho e o Arthur aprova a publicação no painel.
2. **aprovado → previa** (roteiro aprovado pelo Arthur):
   - montar o REGISTRO.json com as cenas no formato do motor (ver `motor/exemplos/segredo-da-julia.json`);
   - `python3 agente-instagram/motor/gerar.py REG.json --previa SAIDA/previa` (leva ~8 min);
   - conferir quadros (pés no chão, nada cortado, um destaque por vez, preços legíveis) extraindo frames com ffmpeg e olhando;
   - subir: `POST /api/instagram/videos` multipart com `planId`, `preview=1`, `reels` (previa-9x16.mp4) e `cover`.
3. **Prévia ou roteiro recusado** (status `aprovado` com `erro`, ou `ideia` com `regenerar=true`): ler o motivo, transformar em
   lição geral em `licoes-videos-virais.md` e refazer o roteiro.
4. **Dias sem pauta** (até o fim da semana; a semana vai de domingo a sábado): escolher a próxima história do banco (sem repetir história nem estrutura da semana),
   usar só os **produtos da semana** (ver "Rotinas semanais") e puxar o preço deles na grade (`GET /api/grade?day=AAAA-MM-DD`, campo `rows`; de madrugada a grade do dia ainda está vazia, então usar a do dia anterior e conferir o preço de novo antes da prévia), escrever narração, cenas,
   legenda e hashtags e gravar com `POST /api/instagram/plan {"action":"upsert","registro":{...,"status":"roteiro"}}`.
   Dois posts por dia, às 12:00 e às 17:30 de Brasília (horários fixos).
   Imagens de produto: se baixar a foto da oferta falhar (rede), usar o desenho `produto: {svg: lenco|body|fralda}` do motor.
5. Nunca gerar voz de item que não esteja em `previa_aprovada`. Nunca publicar: a publicação é aprovada pelo Arthur no painel.

## Rotinas semanais
- **Domingo**: a semana começa no domingo. Até o fim do domingo, a pauta da semana inteira (domingo a sábado, 12:00 e 17:30) tem que estar
  com todos os roteiros escritos no painel (status "roteiro").
  **Produtos da semana**: no domingo, escolher de 5 a 6 produtos entre os mais vendidos da grade (`source` "Mais vendidos #N")
  com o maior desconto (`pct` ≥ 40 de preferência). Todos os vídeos da semana usam só esses produtos; eles mudam só no domingo seguinte.
  Registrar a lista no topo do `banco-de-historias.md`. Rodar a rotina 1 do manual (histórias novas no banco) e atualizar `banco-de-historias.md`.
- **Segunda**: rotina 3 do manual (análise). Enquanto o painel não tiver métricas por Reels, registrar isso em `aprendizados.md` e pular.

## Ao terminar
- Se algum arquivo desta pasta mudou (lições, banco, aprendizados, pedidos), abrir um PR com as mudanças e fazer o merge na main
  (o projeto permite merge direto). Nada fora de `agente-instagram/`.
- Terminar com um resumo curto em português: o que avançou na pauta, o que espera o Arthur (aprovar roteiro, prévia ou post) e qualquer bloqueio.
