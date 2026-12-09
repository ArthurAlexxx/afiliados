# Rotina do agente de vídeos (o que cada execução agendada faz)

Cada execução é uma sessão nova na nuvem (ambiente "afiliados"), com este repositório. Ela não lembra das anteriores:
tudo o que importa está nesta pasta (manual, lições, banco, referências, desmontagens, aprendizados) e na pauta do painel.

## Antes de tudo
1. Ler `manual-do-agente.md`, `licoes-videos-virais.md`, `banco-de-historias.md`, `formato-video-diario.md`,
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
**Disparo (08/12):** o disparo instantâneo do painel (API do claude.ai) responde 403 "this project is paused" desde 06/12.
Enquanto isso, quem anda a fila é a tarefa agendada **"Fila de vídeos do Instagram (de hora em hora)"**: roda às :07, das 7h às 23h
de Brasília, faz `claim` sem id e gera o que estiver na fila (prévia ou final). Ou seja, a prévia sai em até 1 h depois da aprovação.
Se o disparo do painel voltar a funcionar, as duas convivem (o `claim` impede que o mesmo item seja gerado duas vezes).
**No máximo 2 gerando ao mesmo tempo** (prévias e finais juntos); os outros esperam, na ordem em que foram aprovados.
Status: `roteiro` → `aprovado` → `gerando` → `previa` → `previa_aprovada` → `gerando` → `agendado` → `publicado`.
Prévia recusada volta para a fila com "refazer prévia: motivo". Geração que falhou: `erro` com "geração falhou: motivo".
**A voz nunca é gerada antes do Arthur aprovar a prévia** (o painel recusa vídeo final sem prévia aprovada).

## Fluxo padrão desde 09/12 (Arthur): roteiro aprovado sozinho, vídeo com voz direto
- O Arthur não aprova mais o roteiro nem a prévia sem áudio. O que chega para ele é o **vídeo pronto, com a voz da Bea**, e ele aceita a postagem ou pede para refazer.
- Depois de gravar um roteiro novo (status `roteiro`), esta rotina mesma faz `approve` nele. O gerador (`GERAR-VIDEO.md`) gera direto o vídeo final com voz.
- Enquanto o painel ainda exigir a prévia aprovada antes do final: o gerador sobe o vídeo com voz como prévia, faz `approve_preview`, `claim` de novo (etapa final) e sobe o final.
- **Nada é postado sem o aceite do Arthur.** Se ele pedir para refazer, o motivo chega como `erro` e vale o passo 1 abaixo.

## Formato dos roteiros (Arthur, 08/12)
- Molde: `/mnt/project-files/referencias-videos/molde-curiosidade.md` (6 batidas, cerca de 40 s, 95 a 110 palavras).
- O grupo **só na chamada final**, nunca no meio da história. O produto e o preço ficam só na legenda do post.
- Legenda do post em blocos separados por linha em branco (gancho, corpo com a chamada, hashtags).
- Ver também as regras de 08/12 em `licoes-videos-virais.md`.

## Passo a passo desta rotina
Ler a pauta dos próximos 7 dias: `GET $PAINEL/api/instagram/plan?from=HOJE&to=HOJE+7`.

1. **Recusado ou falhou** (`erro`): ler o motivo. Vídeo recusado: transformar em lição geral em `licoes-videos-virais.md`, corrigir o roteiro
   (ou trocar de referência) e regravar com status `roteiro` para o Arthur aprovar de novo. Geração que falhou: resolver a causa
   (pedido no motor, roteiro mais simples) e regravar com status `roteiro`.
2. **Sem roteiro** (dias da semana sem item, ou item `ideia`/`regenerar=true`): fazer a engenharia reversa de um Reels que deu certo
   (ver `referencias.md`) e escrever o roteiro com a mesma ideia, usando só os **produtos da semana**, com os preços da grade
   (`GET /api/grade?day=AAAA-MM-DD`, campo `rows`; de madrugada a grade do dia está vazia, usar a do dia anterior).
   Gravar com `POST /api/instagram/plan {"action":"upsert","registro":{...,"status":"roteiro","referencia":{...}}}`.
   **Três posts por dia, às 11:30, 16:00 e 20:30 de Brasília** (horários fixos desde 09/12, iguais aos do @amaternidadecuriosa; antes eram 12:00 e 17:30). Revisar o roteiro contra cada lição antes de gravar.
   Escrever as cenas já no formato do motor, para a geração não precisar inventar nada.
   Itens `roteiro` sem `referencia` que saem daqui a mais de 48 h: reescrever a partir de uma desmontagem.
3. **Fila sem disparo automático**: se a resposta da pauta vier com `fila.automatica = false` (o painel ainda não tem o disparo
   configurado), esta rotina gera os itens da fila ela mesma: `POST /api/instagram/plan {"action":"claim"}` pega o próximo
   (respeita o máximo de 2) e segue `GERAR-VIDEO.md` na etapa de `item.etapa`; repetir enquanto houver item e tempo.
4. Nunca publicar nem aprovar post (o aceite da postagem é só do Arthur). Roteiros e prévias, esta rotina e o gerador aprovam sozinhos (regra de 09/12).

## Rotinas semanais
- **Domingo**: a semana começa no domingo. Até o fim do domingo, a pauta da semana inteira (domingo a sábado, 11:30, 16:00 e 20:30)
  tem que estar com todos os roteiros escritos (status `roteiro`, para o Arthur aprovar), cada um vindo de uma desmontagem (`engenharia-reversa/`).
  **Produtos da semana**: escolher de 5 a 6 produtos entre os mais vendidos da grade (`source` "Mais vendidos #N") com o maior
  desconto (`pct` ≥ 40 de preferência). Todos os vídeos da semana usam só esses produtos; eles mudam só no domingo seguinte.
  Registrar a lista no topo do `banco-de-historias.md`. Listar os perfis de referência e desmontar os 6 a 12 melhores Reels novos.
- **Segunda**: rotina 3 do manual (análise dos nossos Reels com `/api/instagram/insights?period=7`): o que deu mais views,
  retenção e comentários GRUPO vira "fórmula da casa" em `aprendizados.md` e passa na frente das referências de fora.

## Ao terminar
- Se algum arquivo desta pasta mudou (lições, banco, aprendizados, pedidos), abrir um PR com as mudanças e fazer o merge na main
  (o projeto permite merge direto). Nada fora de `agente-instagram/`.
- Terminar com um resumo curto em português: roteiros novos esperando aprovação, vídeos prontos esperando a aprovação do post e qualquer bloqueio.
