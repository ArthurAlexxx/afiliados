# Rotina do agente de roteiros (cada execução agendada)

`PAINEL=https://painel-production-70761ccd.up.railway.app`, chamadas com `Authorization: Bearer $IG_AGENT_TOKEN`. Fuso: Brasília.
Ler `REGRAS.md` e `contrato-api.md`.

1. **Números**: `GET /api/instagram/insights?period=30`. Anotar em `aprendizados.md` views, pulo nos 3 s e média assistida de cada Reels nosso.
   Se um padrão ficar claro (ex.: gancho X segurou mais), ajustar o próximo roteiro.
2. **Pauta**: `GET /api/instagram/plan?from=HOJE&to=HOJE+7`. Dois posts por dia, 12:00 e 17:30.
   - Dia sem roteiro: escrever um seguindo `REGRAS.md`, com produtos da grade (`GET /api/grade?day=AAAA-MM-DD`, campo `rows`; de madrugada, usar o dia anterior).
     Gravar com `POST /api/instagram/plan {"action":"upsert","registro":{...,"status":"roteiro"}}`.
   - Item em `erro` ou com `regenerar=true`: reescrever e gravar como `roteiro`.
   - Roteiro aprovado não muda sem o Arthur pedir.
3. Nunca gerar voz sem a prévia aprovada, nunca publicar nem aprovar post.
4. Mudou algum arquivo desta pasta: PR com merge na main (só dentro de `agente-instagram/`). Terminar com um resumo curto.

Fluxo do painel: roteiro aprovado → prévia sem áudio (`GERAR-VIDEO.md`) → Arthur aprova → voz + vídeo final → post agendado. No máximo 2 gerando.
