# Gerar um vídeo (uma sessão por item, disparada pelo painel)

Regra do Arthur (11/12, economia de tokens): nenhuma rotina roda de hora em hora nem de madrugada.
O painel abre uma sessão do "Gerador de vídeo do Instagram" para **um item** quando ele entra na fila (`aprovado`)
e o post é de hoje ou amanhã (`src/lib/igfila.ts`). Também é assim no **Refazer** do app: o item volta para a fila com
`erro` = "refazer: motivo" e o painel dispara de novo. Estilo **caixa 3D** (`motor/caixa/README.md`), voz masculina (Marcio, ElevenLabs) numa take só. Regras de cena em `molde.md` (4 cenários fixos, física, perfume no pulso direito).
Grupo: 2R Clube de Ofertas · Estilo Masculino (relógios e perfumes). Conteúdo de bebê é histórico, não usar.
O vídeo sobe para o app do Arthur, que **aceita a postagem** ou pede para **refazer**. Nada sai sem o aceite dele.

## Antes
1. `PAINEL=https://painel-production-70761ccd.up.railway.app`, chamadas com `Authorization: Bearer $IG_AGENT_TOKEN`.
   Sem `IG_AGENT_TOKEN` ou sem `ELEVENLABS_API_KEY`: parar e dizer isso.
2. Confirmar o item: `POST $PAINEL/api/instagram/plan {"action":"claim","id":"ID"}`. `id` null: terminar na hora.
3. Ler `molde.md`, `motor/caixa/README.md` e `licoes-videos-virais.md`. Abrir `contrato-api.md` e um exemplo de `motor/caixa/exemplos/`
   só se precisar (economia: não ler tudo).
4. Pedido de refazer (`erro` começando com "refazer:" ou "vídeo recusado:"): aplicar só o pedido e anotar a lição geral
   em `licoes-videos-virais.md`. Não mudar a história além disso.

### Gerar um item
1. Conferir o preço da oferta da legenda na grade (`GET /api/grade?day=HOJE`, campo `rows`).
   Se acabou ou subiu, trocar o produto da legenda por outro da semana ligado ao tema.
   **Foto de perfume:** para perfume, pedir a foto limpa (sem marca d'água) ao banco do painel:
   `GET $PAINEL/api/banco-fotos?titulo=<título do anúncio, codificado>` → `{"url": ...}`. Com `url`, usar essa foto no vídeo no lugar
   da do anúncio (o painel casa por perfume e volume, como nos posts). `url` null: usar a foto de sempre. Relógio não usa o banco.
2. Se mudou algo no roteiro, gravar: `POST /api/instagram/plan {"action":"upsert","registro":{...,"estilo":"caixa-3d"}}` (o status continua `gerando`).
3. Pasta de trabalho `/tmp/video-ID`: `registro.json`, voz (`python3 agente-instagram/motor/voz.py registro.json /tmp/video-ID/voz`), `video.json` e `cena.js`
   escritos para este roteiro, como em `motor/caixa/exemplos/`. Uma sala por batida forte, 3 a 5 planos, pílula da fonte na palavra da fonte.
4. `python3 agente-instagram/motor/caixa/caixa.py /tmp/video-ID --snap ...` e olhar o contact sheet. Corrigir e repetir até ficar bom
   (rostos de frente, nada cortado, um destaque por vez). Depois `--render` em segundo plano (10–15 min) e conferir 3 quadros do mp4.
5. Subir: `POST $PAINEL/api/instagram/videos` multipart com `planId`, `reels=@reels-9x16.mp4` e `cover=@capa.jpg`.
   O item vira `renderizado`, o post nasce em rascunho no horário e o Arthur recebe o aviso no celular.
6. Guardar o `video.json` e o `cena.js` em `motor/caixa/exemplos/<slug>/` quando o vídeo trouxer algo novo (sala, objeto, pose), para os próximos.

## Se não der
Falha que você não consegue resolver: `POST /api/instagram/plan {"action":"fail","id":"ID","motivo":"..."}` e terminar.
Peça nova que faltou no kit: criar no `modelos.js`/`kit.js`/`pecas.js` (low poly, como as peças que já existem) e documentar no README da caixa.

## Ao terminar
PR com as mudanças em `agente-instagram/` e merge na main. Uma linha em português: o vídeo que subiu (título e horário) ou o motivo da falha. Resolver a conversa.
Nunca publicar nem aceitar post.
