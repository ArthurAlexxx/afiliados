# Gerar UM item da pauta

O texto do disparo traz o id e a etapa. `PAINEL=https://painel-production-70761ccd.up.railway.app`, `Authorization: Bearer $IG_AGENT_TOKEN`.
Ler `REGRAS.md` e `motor/README.md`.

1. `POST /api/instagram/plan {"action":"claim","id":"ID"}`. Se `id: null`, parar. Vale `item.etapa`.
   Se `item.erro` começa com "refazer prévia:", é o que o Arthur pediu: aplicar.
2. Conferir os preços na grade do dia; se mudou, trocar e regravar (`upsert`, status igual).
3. Montar o registro do motor com as cenas do roteiro (sem mudar a história).
   - **previa**: `python3 agente-instagram/motor/gerar.py REG.json --previa SAIDA/previa` (SEM áudio, nunca chamar o ElevenLabs).
   - **final**: `motor/voz.py REG.json SAIDA/voz` e `motor/gerar.py REG.json SAIDA/voz/narracao.mp3 SAIDA/voz/tempos.json SAIDA/final --render`.
4. Olhar os quadros contra `REGRAS.md` e corrigir o que falhar.
5. Subir: `POST /api/instagram/videos` multipart com `planId`, `reels`, `cover` (e `preview=1` na prévia; `feed` no final).
6. Não deu: `POST /api/instagram/plan {"action":"fail","id":"ID","motivo":"..."}`. Faltou algo no motor: anotar em `motor/pedidos.md`.

Nunca publicar nem aprovar post. Terminar com um resumo curto.
