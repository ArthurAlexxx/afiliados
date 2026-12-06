# Rotina do agente de vídeos (o que cada execução agendada faz)

Cada execução é uma sessão nova na nuvem (ambiente "afiliados"), com este repositório. Ela não lembra das anteriores:
tudo o que importa está nesta pasta (manual, lições, banco, referências, desmontagens, aprendizados) e na pauta do painel.

## Antes de tudo
1. Ler `manual-do-agente.md`, `licoes-videos-virais.md`, `banco-de-historias.md`, `formato-video-diario.md`,
   `aprendizados.md`, `referencias.md`, `motor/README.md` e `contrato-api.md`.
2. Conferir o acesso: `PAINEL=https://painel-production-70761ccd.up.railway.app` e `IG_AGENT_TOKEN` no ambiente.
   Todas as chamadas levam `Authorization: Bearer $IG_AGENT_TOKEN`. Sem o token, parar e dizer isso no resumo final.
3. Fuso: America/Sao_Paulo. "Hoje" e "amanhã" são no horário de Brasília.

## Fluxo automático (Arthur, 06/12)
O Arthur só aprova o **vídeo pronto** (com voz) no painel; ao aprovar, o post fica agendado no horário da pauta.
Não existe mais aprovação de roteiro nem de prévia sem áudio: o agente faz tudo e sobe o vídeo final.
Status: `roteiro` → `renderizado` (post em rascunho, esperando o Arthur) → `agendado` → `publicado`.
Recusado pelo Arthur: o item volta como `erro` com "vídeo recusado: motivo".

## Passo a passo (cada execução leva todos os itens o mais longe possível)
Ler a pauta dos próximos 7 dias: `GET $PAINEL/api/instagram/plan?from=HOJE&to=HOJE+7`.
Ordem: primeiro o que sai mais cedo (data_post mais próxima). Prazo: o vídeo final de cada post no painel pelo menos
**6 h antes** do horário. Se não der tempo para todos, fazer os das próximas 48 h e dizer no resumo o que ficou.

1. **Recusado** (`erro` começando com "vídeo recusado"): ler o motivo, transformar em lição geral em `licoes-videos-virais.md`,
   corrigir o roteiro (ou trocar de referência) e refazer o vídeo final (passo 3). O vídeo novo vira um post novo.
2. **Sem roteiro** (dias da semana sem item, ou item `ideia`/`regenerar=true`): fazer a engenharia reversa de um Reels que deu certo
   (ver `referencias.md`), e escrever o roteiro com a mesma ideia, usando só os **produtos da semana**, com os preços da grade
   (`GET /api/grade?day=AAAA-MM-DD`, campo `rows`; de madrugada a grade do dia está vazia, usar a do dia anterior e conferir de novo
   antes de renderizar). Gravar com `POST /api/instagram/plan {"action":"upsert","registro":{...,"status":"roteiro","referencia":{...}}}`.
   Dois posts por dia, às 12:00 e às 17:30 de Brasília (horários fixos). Revisar o roteiro contra cada lição antes de seguir.
   Itens `roteiro` sem `referencia` que saem daqui a mais de 48 h: reescrever a partir de uma desmontagem.
3. **Roteiro pronto → vídeo final** (status `roteiro`, ou `aprovado`/`previa`/`previa_aprovada` do fluxo antigo):
   - conferir os preços na grade do dia; se uma oferta acabou ou subiu, trocar por outro produto da semana;
   - montar o REGISTRO.json no formato do motor (ver `motor/exemplos/segredo-da-julia.json`);
   - `python3 agente-instagram/motor/voz.py REG.json SAIDA/voz` (voz da Bea numa take só, com tempos por palavra);
   - `python3 agente-instagram/motor/gerar.py REG.json SAIDA/voz/narracao.mp3 SAIDA/voz/tempos.json SAIDA/final --render`;
   - conferir quadros com ffmpeg e olhar (pés no chão, nada cortado, um destaque por vez, preços legíveis, voz batendo com a tela).
     Se algo estiver errado, corrigir e renderizar de novo: o Arthur só vê vídeo bom;
   - subir: `POST /api/instagram/videos` multipart com `planId`, `reels` (reels-9x16.mp4), `feed` (feed-4x5.mp4) e `cover`
     (frame do gancho em t=1.5 s, jpg). O post nasce em rascunho já com o horário da pauta; o Arthur aprova e ele fica agendado.
   Sem `ELEVENLABS_API_KEY` no ambiente: não dá para fazer o vídeo final; parar este passo e avisar no resumo.
4. Imagens de produto: se baixar a foto da oferta falhar (rede), usar o desenho `produto: {svg: lenco|body|fralda}` do motor.
5. Nunca publicar nem aprovar post: a aprovação é sempre do Arthur no painel.

## Rotinas semanais
- **Domingo**: a semana começa no domingo. Até o fim do domingo, a pauta da semana inteira (domingo a sábado, 12:00 e 17:30)
  tem que estar com todos os roteiros escritos, cada um vindo de uma desmontagem (`engenharia-reversa/`).
  **Produtos da semana**: escolher de 5 a 6 produtos entre os mais vendidos da grade (`source` "Mais vendidos #N") com o maior
  desconto (`pct` ≥ 40 de preferência). Todos os vídeos da semana usam só esses produtos; eles mudam só no domingo seguinte.
  Registrar a lista no topo do `banco-de-historias.md`. Listar os perfis de referência e desmontar os 6 a 12 melhores Reels novos.
- **Segunda**: rotina 3 do manual (análise dos nossos Reels com `/api/instagram/insights?period=7`): o que deu mais views,
  retenção e comentários GRUPO vira "fórmula da casa" em `aprendizados.md` e passa na frente das referências de fora.

## Ao terminar
- Se algum arquivo desta pasta mudou (lições, banco, aprendizados, pedidos), abrir um PR com as mudanças e fazer o merge na main
  (o projeto permite merge direto). Nada fora de `agente-instagram/`.
- Terminar com um resumo curto em português: o que avançou na pauta, quais vídeos esperam a aprovação do Arthur no painel e qualquer bloqueio.
