# Rotina do agente de vídeos (o que cada execução agendada faz)

Cada execução é uma sessão nova na nuvem (ambiente "afiliados"), com este repositório. Ela não lembra das anteriores:
tudo o que importa está nesta pasta e na pauta do painel.

## Calendário (Arthur, 09/12)
- **Domingo (rotina "Roteiros da semana")**: escreve os roteiros da semana seguinte inteira (segunda a domingo, 11:30, 16:00 e 20:30 de Brasília).
  Esta é a única rotina que escreve roteiros. Não gera vídeo.
- **Toda madrugada (rotina "Vídeos do dia", 3h)**: gera os 3 vídeos **daquele dia** na caixa 3D, com a voz da Bea, e sobe para o app. Segue `GERAR-VIDEO.md`.
- O Arthur aceita ou pede para refazer no app. Nada é postado sem o aceite dele.
- O Arthur também pode **recusar** um vídeo no app (status `recusado`): ele é descartado de vez. Nenhuma rotina regera, regrava ou "conserta"
  um item recusado (o painel recusa o `upsert` com esse id). O horário fica livre; se um roteiro novo for escrito para ele, usar **outro id**.

## Antes de tudo
1. Ler `licoes-videos-virais.md`, `banco-de-historias.md`, `aprendizados.md`, `referencias.md`, `motor/caixa/README.md` e `contrato-api.md`,
   e o molde `/mnt/project-files/referencias-videos/molde-curiosidade.md` (se a pasta não existir nesta sessão, o resumo do molde está em `licoes-videos-virais.md`, regra de 09/12).
2. `PAINEL=https://painel-production-70761ccd.up.railway.app` e `IG_AGENT_TOKEN` no ambiente; todas as chamadas com `Authorization: Bearer $IG_AGENT_TOKEN`.
   Sem o token, parar e dizer isso no resumo final.
3. Fuso: America/Sao_Paulo.

## Domingo: roteiros da semana
1. **Produtos da semana**: de 5 a 6 produtos entre os mais vendidos da grade (`GET /api/grade?day=AAAA-MM-DD`, `rows`, `source` "Mais vendidos #N")
   com o maior desconto (`pct` ≥ 40 de preferência). Registrar a lista no topo do `banco-de-historias.md`.
2. **Segunda-feira anterior** (análise dos nossos Reels com `/api/instagram/insights?period=7`): o que deu mais views, retenção e comentários GRUPO
   vira "fórmula da casa" em `aprendizados.md` e passa na frente das referências de fora. Se ainda não foi feito na semana, fazer agora.
3. Para cada dia e horário da semana seguinte, um roteiro no **molde de curiosidade** (regra de 09/12 em `licoes-videos-virais.md`):
   - 11:30 e 16:00: curiosidade/informação com **fonte conferida** (SBP, Ministério da Saúde, OMS, Contran, tabela do fabricante). Abrir a fonte e conferir o número antes de escrever.
   - 20:30: o vídeo do casal (Júlia e o marido), estrutura do @bebetemmanual: gancho-sentença, duas cenas, regra com fonte, os dois lados têm razão, exceção e frase para o par.
   - 95 a 125 palavras (~40 s). O grupo só na chamada final fixa: "Quer as ofertas de bebê que a gente garimpa todo dia? Comenta GRUPO que eu te mando o link."
   - O produto do tema e o preço (de/por) só na `legenda_post`, em blocos separados por linha em branco.
   - Cada fala tem que dar para desenhar na caixa (ver `motor/caixa/README.md`: salas, objetos, elenco, poses). Não repetir tema na mesma semana.
4. Gravar cada um com `POST /api/instagram/plan {"action":"upsert","registro":{..., "status":"ideia", "estilo":"caixa-3d", "fonte":"nome + link"}}`.
   Usar status `ideia` (não `roteiro`): `roteiro` manda para a fila antiga, que gera vídeo 2D. Campos: id, data_post (ISO com -03:00), titulo, narracao,
   legenda_post, hashtags, ofertas, referencia, estrutura, personagens, fonte.
5. Itens antigos da semana que ainda estão no formato velho (grupo no meio, sem fonte): reescrever no molde, mantendo o tema se ele for bom.

## Ao terminar
- PR com as mudanças em `agente-instagram/` e merge na main (o projeto permite merge direto). Nada fora de `agente-instagram/`.
- Resumo curto em português: quantos roteiros foram escritos (dia e título) e qualquer bloqueio. Nunca publicar nem aceitar post.
