# Rotina do agente de Reels · Achadinhos 2R · Acessórios Masculinos

Desde 10/12 os Reels do Instagram são do nicho masculino (perfume, relógio, moda, tênis e acessórios). O nicho de bebê saiu dos vídeos.
Cada execução agendada é uma sessão nova na nuvem, com este repositório. Ela não lembra das anteriores: tudo o que importa está nesta pasta e na pauta do painel.

## Calendário
- **Domingo (rotina "Roteiros da semana")**: escreve os 21 roteiros da semana seguinte (segunda a domingo, 11h30, 16h e 20h30 de Brasília). É a única rotina que escreve roteiros. Não gera vídeo.
- **Toda madrugada (rotina "Vídeos do dia", 3h)**: gera os 3 vídeos **daquele dia** na caixa 3D, com a voz masculina (Marcio), e sobe para o app. Segue `GERAR-VIDEO.md`.
- **De hora em hora (rotina "Refazer vídeos pedidos no app")**: refaz o que o Arthur pediu para refazer.
- O Arthur aceita, pede para refazer ou recusa no app. Nada é postado sem o aceite dele. Item `recusado` é descartado de vez: nenhuma rotina regera, e um roteiro novo para o horário usa **outro id**.

## Antes de tudo
1. Ler `molde.md` (o molde dos roteiros), `banco-de-temas.md`, `licoes-videos-virais.md`, `referencias.md`, `motor/caixa/README.md` e `contrato-api.md`.
2. `PAINEL=https://painel-production-70761ccd.up.railway.app` e `IG_AGENT_TOKEN` no ambiente; todas as chamadas com `Authorization: Bearer $IG_AGENT_TOKEN`. Sem o token, parar e dizer isso no resumo final.
3. Fuso: America/Sao_Paulo. Grupo do nicho: `JID=120363432985406365@g.us` (Achadinhos 2R · Acessórios Masculinos).

## Domingo: roteiros da semana
1. **Análise da semana** (`GET /api/instagram/insights?period=7`): o formato e o tema que deram mais views, retenção e comentários GRUPO entram em `aprendizados.md` como "fórmula da casa" e passam na frente na escolha dos temas.
2. **Temas**: para cada dia, um tema de cada formato (ver `molde.md`): 11h30 **curiosidade**, 16h **mito ou verdade**, 20h30 **modo de uso**. Tirar do `banco-de-temas.md`
   (os ainda não usados, misturando as categorias no mesmo dia) ou criar temas novos no mesmo espírito. Nada de tema repetido em 60 dias. Marcar no banco a data em que cada tema foi usado.
3. **Fonte conferida**: abrir a fonte de cada tema (fabricante, marca, norma técnica, entidade médica, museu, reportagem séria) e conferir o número antes de escrever.
   Número que não dá para conferir sai do roteiro. A fonte vai no campo `fonte` (nome + link) e aparece na pílula da tela.
4. **Roteiro** no molde: 95 a 105 palavras (uns 40 s com o Marcio), terminando sempre na chamada fixa:
   "Quer os achadinhos masculinos que a gente garimpa todo dia? Comenta GRUPO que eu te mando o link."
   Cada fala tem que dar para desenhar na caixa 3D (salas, objetos e elenco do `motor/caixa/README.md`); se faltar peça, ela é criada no dia do vídeo.
5. **Produto da legenda**: na grade do grupo masculino (`GET $PAINEL/api/grade?jid=$JID&day=AAAA-MM-DD`, campo `rows`), um produto ligado ao tema (perfume no vídeo de perfume, relógio no de relógio etc.),
   de preferência com `pct` ≥ 30. Ele vai só na `legenda_post` (de/por), nunca no vídeo. Na madrugada o gerador confere o preço de novo.
6. Gravar cada roteiro com `POST /api/instagram/plan {"action":"upsert","registro":{...}}`, com `"status":"ideia"` e `"estilo":"caixa-3d"` (nunca `roteiro`, que manda para a fila antiga).
   Campos: `id` (`AAAA-MM-DD-slug`), `data_post` (ISO com -03:00), `formato` (curiosidade | mito ou verdade | modo de uso), `titulo` (o título da tela), `narracao`,
   `legenda_post` (blocos separados por linha em branco: gancho, o que o vídeo ensina, a chamada com o produto e o preço, as hashtags), `hashtags`, `ofertas`, `fonte`, `estrutura`, `personagens`.

## Ao terminar
- PR com as mudanças em `agente-instagram/` e merge na main (o projeto permite merge direto). Nada fora de `agente-instagram/`.
- Resumo curto em português: os roteiros escritos (dia, horário e título) e qualquer bloqueio. Nunca publicar nem aceitar post.
