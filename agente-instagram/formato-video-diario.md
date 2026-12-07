# Formato de um vídeo do Instagram (o que o agente diário gera)

> O formato do registro continua valendo; as regras de roteiro deste arquivo foram trocadas por `REGRAS.md`.

Cada vídeo vira **um registro** (JSON) com status. O painel mostra o calendário a partir desses registros; o agente diário cria e avança os registros.

```json
{
  "id": "2026-12-08-segredo-da-amiga",
  "data_post": "2026-12-08T19:00:00-03:00",
  "status": "ideia | roteiro | aprovado | voz | renderizado | agendado | publicado | erro",
  "historia_id": 2,
  "referencia": {"perfil": "humordocasal", "shortcode": "ABC123", "url": "https://www.instagram.com/reel/ABC123/", "arquivo": "agente-instagram/engenharia-reversa/2026-12-06-humordocasal-ABC123.md"},
  "titulo": "O segredo da Júlia",
  "gancho_tela": "O segredo da Júlia",
  "narrador": "1a pessoa (Mari)",
  "estrutura": "comparação lado a lado | erros em escalada | antes/depois | mistério | POV",
  "personagens": ["Mari", "Júlia"],
  "marca_quem": "a amiga que sempre paga menos",
  "ofertas": [
    {"mlb": "MLB3325522269", "titulo": "Lenços Umedecidos Pampers 192 un", "de": 96.86, "por": 57.80, "link": "https://meli.la/...", "imagem": "https://..."}
  ],
  "narracao": "Texto completo, numa take só (ElevenLabs Bea, voice_id cabLxBh81HurPAAJfEHo, eleven_v4).",
  "cenas": [
    {"ordem": 1, "lugar": "café na calçada", "fala": "Toda vez que eu e a Júlia compramos a mesma coisa... ela paga menos.", "acao": "Mari desconfiada olha a Júlia; título na tela", "texto_tela": "O segredo da Júlia", "duracao_aprox_s": 3.5},
    {"ordem": 2, "lugar": "farmácia", "fala": "Lenço umedecido: eu paguei noventa e seis. Ela? Cinquenta e sete.", "acao": "etiqueta vermelha EU / verde JÚLIA", "texto_tela": "EU R$ 96,86 · JÚLIA R$ 57,80", "duracao_aprox_s": 3.5}
  ],
  "legenda_post": "Texto do post + CTA comenta GRUPO",
  "hashtags": ["#maternidade", "#achadinhos"],
  "capa": "frame do gancho (t=1.5s)",
  "arquivos": {
    "voz": "instagram/<id>/voz/narracao-elevenlabs.mp3",
    "tempos": "instagram/<id>/voz/narracao-elevenlabs.json",
    "reels": "instagram/<id>/com-voz/reels-9x16.mp4",
    "feed": "instagram/<id>/com-voz/feed-4x5.mp4"
  },
  "instagram": {"container_id": null, "media_id": null, "permalink": null}
}
```

## Regras do roteiro (lições acumuladas: licoes-videos-virais.md)
- 30 a 40 s, 6 a 9 cenas, **lugar novo a cada 3 a 5 s**.
- Gancho nos 2 primeiros segundos; fim sempre "Comenta GRUPO que eu te mando o link" + "marca [alguém]".
- No máximo legenda + **1 destaque** na tela por vez; a tela final não repete a fala.
- Preços só da grade do dia (lista-produtos/grade-*.json) e conferidos no dia da postagem.
- Uma história por vídeo, com a ideia tirada de um Reels que deu certo (referencias.md), sem repetir a história (nem a estrutura) da semana.
- Personagens animados, sem pessoas reais; pés no chão; telas de app (WhatsApp) fiéis ao real.

## Etapas do agente diário (pipeline)
1. **Roteiro** (nuvem): escolhe a próxima história do banco, puxa as ofertas da grade, escreve narração + cenas + legenda e salva o registro com status "roteiro". O painel mostra para aprovação (ou aprova sozinho, se o Arthur liberar).
2. **Voz** (onde está a chave do ElevenLabs): gera a narração numa take só + tempos do Whisper por palavra.
3. **Render** (HyperFrames, 60 fps): monta as cenas a partir dos templates (personagens, lugares, celular WhatsApp, placar, chamada), sincroniza pelos tempos e gera Reels 9:16 e Feed 4:5.
4. **Agendamento/publicação** (conversa "Instagram automático"): Graph API, no horário de data_post.

Exemplos completos: video-teste-1/ (erros em escalada) e video-2-segredo-da-amiga/ (comparação lado a lado).
