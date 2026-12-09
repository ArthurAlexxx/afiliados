# Rotina do agente de vídeos (o que cada execução agendada faz)

Cada execução é uma sessão nova na nuvem (ambiente "afiliados"), com este repositório. Ela não lembra das anteriores:
tudo o que importa está nesta pasta (manual, lições, banco, referências, desmontagens, aprendizados) e na pauta do painel.

## Antes de tudo
1. Ler `manual-do-agente.md`, `licoes-videos-virais.md`, `banco-de-historias.md`, `formato-video-diario.md`,
   `aprendizados.md`, `referencias.md`, `motor/README.md` e `contrato-api.md`.
2. Conferir o acesso: `PAINEL=https://painel-production-70761ccd.up.railway.app` e `IG_AGENT_TOKEN` no ambiente.
   Todas as chamadas levam `Authorization: Bearer $IG_AGENT_TOKEN`. Sem o token, parar e dizer isso no resumo final.
3. Fuso: America/Sao_Paulo. "Hoje" e "amanhã" são no horário de Brasília.

## Fluxo (Arthur, 09/12)
1. O agente agendado (esta rotina) escreve os roteiros a partir da engenharia reversa de Reels que deram certo.
2. O roteiro gravado com status `roteiro` **já entra aprovado** na fila de geração (o painel faz isso sozinho; não chamar `approve`).
   O painel dispara uma sessão "Gerador de vídeo do Instagram" (`GERAR-VIDEO.md`) que gera **direto o vídeo com a voz da Bea**. Não existe mais prévia sem áudio.
3. O vídeo sobe, o post nasce em rascunho e chega no app do Arthur (com aviso no celular). Ele **aceita a postagem** ou pede para **refazer** com um motivo.
   **Nada é postado sem o aceite dele.** Refazer volta o item para a fila com `erro` = "refazer: motivo", e o gerador refaz aplicando o pedido.
   **Recusar** descarta o vídeo de vez (status `recusado`): nunca regerar, regravar nem "consertar" um item recusado (o painel recusa o `upsert` com esse id).
   O horário dele fica livre: conta como horário sem roteiro no passo 2.
**Disparo (08/12):** o disparo instantâneo do painel (API do claude.ai) responde 403 "this project is paused" desde 06/12.
Enquanto isso, quem anda a fila é a tarefa agendada **"Fila de vídeos do Instagram (de hora em hora)"**: roda às :07, das 7h às 23h
de Brasília, faz `claim` sem id e gera o que estiver na fila. Se o disparo do painel voltar a funcionar, as duas convivem (o `claim` impede que o mesmo item seja gerado duas vezes).
**No máximo 2 gerando ao mesmo tempo**; os outros esperam, na ordem em que entraram na fila.
Status: `ideia` → (roteiro escrito) `aprovado` → `gerando` → `renderizado` (esperando o aceite) → `agendado` → `publicado`.
Geração que falhou: `erro` com "geração falhou: motivo". Post recusado ou cancelado: `erro`.

## Formato dos roteiros (Arthur, 08/12)
- Molde: `/mnt/project-files/referencias-videos/molde-curiosidade.md` (6 batidas, cerca de 40 s, 95 a 110 palavras).
- O grupo **só na chamada final**, nunca no meio da história. O produto e o preço ficam só na legenda do post.
- Legenda do post em blocos separados por linha em branco (gancho, corpo com a chamada, hashtags).
- Ver também as regras de 08/12 em `licoes-videos-virais.md`.

## Passo a passo desta rotina
Ler a pauta dos próximos 7 dias: `GET $PAINEL/api/instagram/plan?from=HOJE&to=HOJE+7`.

1. **Refeito ou falhou**: itens com `erro` começando por "refazer:" (pedido do Arthur ao refazer) viram lição geral em `licoes-videos-virais.md`
   (o gerador já aplica o pedido no item). Itens `erro` (geração que falhou): resolver a causa (pedido no motor, roteiro mais simples)
   e regravar com status `roteiro` (volta para a fila).
2. **Sem roteiro** (horários da semana sem item, ou só com item `recusado`/`pulado`, ou item `ideia`/`regenerar=true`; para horário recusado, roteiro novo com **outro id**): fazer a engenharia reversa de um Reels que deu certo
   (ver `referencias.md`) e escrever o roteiro com a mesma ideia, usando só os **produtos da semana**, com os preços da grade
   (`GET /api/grade?day=AAAA-MM-DD`, campo `rows`; de madrugada a grade do dia está vazia, usar a do dia anterior).
   Gravar com `POST /api/instagram/plan {"action":"upsert","registro":{...,"status":"roteiro","referencia":{...}}}`.
   **Três posts por dia, às 11:30, 16:00 e 20:30 de Brasília** (horários fixos desde 09/12, iguais aos do @amaternidadecuriosa; antes eram 12:00 e 17:30). Revisar o roteiro contra cada lição antes de gravar.
   Escrever as cenas já no formato do motor, para a geração não precisar inventar nada.
   Itens `roteiro` sem `referencia` que saem daqui a mais de 48 h: reescrever a partir de uma desmontagem.
3. **Fila sem disparo automático**: se a resposta da pauta vier com `fila.automatica = false` (o painel ainda não tem o disparo
   configurado), esta rotina gera os itens da fila ela mesma: `POST /api/instagram/plan {"action":"claim"}` pega o próximo
   (respeita o máximo de 2) e segue `GERAR-VIDEO.md`; repetir enquanto houver item e tempo.
4. Nunca publicar nem aceitar post (o aceite da postagem é só do Arthur).

## Rotinas semanais
- **Domingo**: a semana começa no domingo. Até o fim do domingo, a pauta da semana inteira (domingo a sábado, 11:30, 16:00 e 20:30)
  tem que estar com todos os roteiros escritos (status `roteiro`, que já entra na fila), cada um vindo de uma desmontagem (`engenharia-reversa/`).
  **Produtos da semana**: escolher de 5 a 6 produtos entre os mais vendidos da grade (`source` "Mais vendidos #N") com o maior
  desconto (`pct` ≥ 40 de preferência). Todos os vídeos da semana usam só esses produtos; eles mudam só no domingo seguinte.
  Registrar a lista no topo do `banco-de-historias.md`. Listar os perfis de referência e desmontar os 6 a 12 melhores Reels novos.
- **Segunda**: rotina 3 do manual (análise dos nossos Reels com `/api/instagram/insights?period=7`): o que deu mais views,
  retenção e comentários GRUPO vira "fórmula da casa" em `aprendizados.md` e passa na frente das referências de fora.

## Ao terminar
- Se algum arquivo desta pasta mudou (lições, banco, aprendizados, pedidos), abrir um PR com as mudanças e fazer o merge na main
  (o projeto permite merge direto). Nada fora de `agente-instagram/`.
- Terminar com um resumo curto em português: roteiros novos esperando aprovação, vídeos prontos esperando a aprovação do post e qualquer bloqueio.
