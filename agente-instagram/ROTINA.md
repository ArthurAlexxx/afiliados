# Rotina dos vídeos do Instagram

## Como funciona (Arthur, 11/12: economia de tokens)
Só o grupo masculino tem vídeo (2R Clube de Ofertas · Estilo Masculino: relógios, perfumes e tênis).
Não há mais vídeos nem anúncios do Achadinhos 2R · Mamãe & Bebê; o conteúdo de bebê desta pasta é histórico e não se usa.
O grupo de bebê continua recebendo promoções normalmente (fontes, grade do dia); isso não depende desta pasta.

Nenhuma tarefa agendada roda de hora em hora nem de madrugada. O trabalho só abre sessão quando existe:

1. **Roteiros (uma sessão por semana, quando a pauta estiver ligada):** a tarefa "Roteiros da semana (masculino)" escreve de uma vez
   os roteiros da semana seguinte (11:30, 16:00 e 20:30 de Brasília), no molde de curiosidade de `formato-video-diario.md`
   e `licoes-videos-virais.md`, com o grupo só na chamada final e produto/preço só na legenda. Cada roteiro é gravado com
   `POST /api/instagram/plan {"action":"upsert","registro":{...,"status":"roteiro","estilo":"caixa-3d"}}`: entra direto na fila.
2. **Vídeos (sob demanda, pelo painel):** o painel (`src/lib/igfila.ts`) dispara a rotina "Gerador de vídeo do Instagram"
   para um item por vez, só quando o post é de hoje ou amanhã, no máximo 2 ao mesmo tempo. A sessão segue `GERAR-VIDEO.md`.
3. **Refazer no app:** o item volta para a fila com o pedido do Arthur e o painel dispara o gerador de novo. Sem rotina de hora em hora.

Regras fixas: nada é postado sem o aceite do Arthur no app; mudanças no repositório só dentro de `agente-instagram/`,
por PR com merge na main; tudo em português; respostas curtas.
