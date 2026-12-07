# Rotina do agente de vídeos (o que cada execução agendada faz)

Cada execução é uma sessão nova na nuvem (ambiente "afiliados"), com este repositório. Ela não lembra das anteriores:
tudo o que importa está nesta pasta (manual, lições, banco, referências, desmontagens, aprendizados) e na pauta do painel.

## Antes de tudo
1. Ler **`serie-pai-novato.md` (formato obrigatório de todo roteiro, desde 07/12)**, `manual-do-agente.md`, `licoes-videos-virais.md`, `banco-de-historias.md`, `formato-video-diario.md`,
   `aprendizados.md`, `referencias.md`, `motor/README.md` e `contrato-api.md`.
2. Conferir o acesso: `PAINEL=https://painel-production-70761ccd.up.railway.app` e `IG_AGENT_TOKEN` no ambiente.
   Todas as chamadas levam `Authorization: Bearer $IG_AGENT_TOKEN`. Sem o token, parar e dizer isso no resumo final.
3. Fuso: America/Sao_Paulo. "Hoje" e "amanhã" são no horário de Brasília.

## Fluxo (Arthur, 06/12)
1. O agente agendado (esta rotina) escreve os roteiros a partir da engenharia reversa de Reels que deram certo.
2. O Arthur aprova o roteiro no painel. Na hora, o painel põe o item na **fila de geração** e dispara uma sessão
   "Gerador de vídeo do Instagram" (`GERAR-VIDEO.md`) que faz a **prévia em motion, sem áudio**.
3. O Arthur aprova a prévia ("Aprovar vídeo"). Só então a **voz da Bea (ElevenLabs)** e o vídeo final entram na fila.
   O vídeo final sobe e o post já fica agendado no horário da pauta.
**No máximo 2 gerando ao mesmo tempo** (prévias e finais juntos); os outros esperam, na ordem em que foram aprovados.
Status: `roteiro` → `aprovado` → `gerando` → `previa` → `previa_aprovada` → `gerando` → `agendado` → `publicado`.
Prévia recusada volta para a fila com "refazer prévia: motivo". Geração que falhou: `erro` com "geração falhou: motivo".
**A voz nunca é gerada antes do Arthur aprovar a prévia** (o painel recusa vídeo final sem prévia aprovada).

## Passo a passo desta rotina
0. **Resultados dos nossos Reels primeiro (toda execução, Arthur 06/12)**: `GET $PAINEL/api/instagram/insights?period=30`.
   Para cada Reels nosso: views, `skipRate` (quem sai nos 3 primeiros segundos), `avgWatchMs` (tempo médio assistido),
   duração do vídeo (da pauta/registro) e comentários GRUPO. Diagnosticar onde o vídeo trava, com as regras de `aprendizados.md`:
   - `skipRate` alto (acima de 25%): o **gancho** não segura. O próximo roteiro testa outro tipo de gancho.
   - tempo médio assistido abaixo de 50% da duração: as pessoas saem **no meio**. Encurtar o vídeo e cortar cenas que não avançam a história.
   - assistem quase tudo mas poucos comentam GRUPO: o **fim** (chamada) está fraco.
   Atualizar `aprendizados.md` (tabela + regras em vigor) sempre que houver dado novo. As regras de lá **passam na frente** das
   referências de fora e valem para todo roteiro novo e para os roteiros ainda em `roteiro` (não aprovados): revisar e regravar
   esses se ferirem uma regra (ex.: passar da duração máxima). Roteiro já aprovado não muda sem o Arthur pedir.
   Em cada roteiro gravado, preencher `aprendizado_aplicado` com 1 linha dizendo qual regra ele segue.

Ler a pauta dos próximos 7 dias: `GET $PAINEL/api/instagram/plan?from=HOJE&to=HOJE+7`.

1. **Recusado ou falhou** (`erro`): ler o motivo. Vídeo recusado: transformar em lição geral em `licoes-videos-virais.md`, corrigir o roteiro
   (ou trocar de referência) e regravar com status `roteiro` para o Arthur aprovar de novo. Geração que falhou: resolver a causa
   (pedido no motor, roteiro mais simples) e regravar com status `roteiro`.
2. **Sem roteiro** (dias da semana sem item, ou item `ideia`/`regenerar=true`): fazer a engenharia reversa de um Reels que deu certo
   (ver `referencias.md`) e escrever o roteiro com a mesma ideia, usando só os **produtos da semana**, com os preços da grade
   (`GET /api/grade?day=AAAA-MM-DD`, campo `rows`; de madrugada a grade do dia está vazia, usar a do dia anterior).
   Gravar com `POST /api/instagram/plan {"action":"upsert","registro":{...,"status":"roteiro","referencia":{...}}}`.
   Dois posts por dia, às 12:00 e às 17:30 de Brasília (horários fixos). Revisar o roteiro contra cada lição antes de gravar.
   Escrever as cenas já no formato do motor, para a geração não precisar inventar nada.
   Itens `roteiro` sem `referencia` que saem daqui a mais de 48 h: reescrever a partir de uma desmontagem.
3. **Fila sem disparo automático**: se a resposta da pauta vier com `fila.automatica = false` (o painel ainda não tem o disparo
   configurado), esta rotina gera os itens da fila ela mesma: `POST /api/instagram/plan {"action":"claim"}` pega o próximo
   (respeita o máximo de 2) e segue `GERAR-VIDEO.md` na etapa de `item.etapa`; repetir enquanto houver item e tempo.
4. Nunca gerar vídeo de roteiro não aprovado, nunca gerar voz sem a prévia aprovada, nunca publicar nem aprovar post.

## Rotinas semanais
- **Domingo**: a semana começa no domingo. Até o fim do domingo, a pauta da semana inteira (domingo a sábado, 12:00 e 17:30)
  tem que estar com todos os roteiros escritos (status `roteiro`, para o Arthur aprovar), cada um vindo de uma desmontagem (`engenharia-reversa/`).
  **Produtos da semana**: escolher de 5 a 6 produtos entre os mais vendidos da grade (`source` "Mais vendidos #N") com o maior
  desconto (`pct` ≥ 40 de preferência). Todos os vídeos da semana usam só esses produtos; eles mudam só no domingo seguinte.
  Registrar a lista no topo do `banco-de-historias.md`. Listar os perfis de referência e desmontar os 6 a 12 melhores Reels novos.
- **Segunda**: análise maior da semana (rotina 3 do manual, `/api/instagram/insights?period=7`): comparar os Reels da semana entre si,
  e o que deu mais views, retenção e comentários GRUPO vira "fórmula da casa" em `aprendizados.md`. (A leitura rápida do passo 0 roda todo dia.)

## Ao terminar
- Se algum arquivo desta pasta mudou (lições, banco, aprendizados, pedidos), abrir um PR com as mudanças e fazer o merge na main
  (o projeto permite merge direto). Nada fora de `agente-instagram/`.
- Terminar com um resumo curto em português: roteiros novos esperando aprovação, vídeos prontos esperando a aprovação do post e qualquer bloqueio.
