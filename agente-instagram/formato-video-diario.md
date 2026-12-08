# Formato de um vídeo do Instagram (o que o agente diário gera)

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
  "legenda_post": "Gancho + 1 CTA só (ex.: comenta GRUPO) + 3 a 4 hashtags; a chamada fica SÓ aqui, nunca no vídeo",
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

## Regras do roteiro (Arthur, 08/12; vale para todos os próximos)
Base: estudo "4 referências 3D" (08/12) e os ajustes do Arthur na prévia de "A primeira bicicleta" (08/12 17:30).
Exemplo completo: `motor/exemplos/primeira-bicicleta.json`. Lições anteriores: licoes-videos-virais.md.

**História**
- Molde: gancho em 2ª pessoa ("Você já...?", "E se...?") → escalada em cadeia (cada solução do personagem cria um problema maior) → final com uma frase que fecha a história (piada), **sem chamada no vídeo**.
- **O grupo de achadinhos é só um momento no meio da história**, nunca a peça principal. É sempre o **nosso** grupo (Achadinhos 2R · Mamãe & Bebê, com a logo) e aparece **com destaque**: celular com o grupo + selo grande com a logo e o nome.
- **Sem chamada falada no fim.** A chamada escrita vai na legenda do post (1 CTA só + 3 a 4 hashtags). Depois da última fala, o vídeo fecha com uma **cena rápida de chamada sem narração** (3 s: logo + alguém digitando GRUPO + o casal acenando), como última cena `{"tipo": "chamada", "personagens": ["julia", "pai"], "fala": "", "duracao": 3.0, "legendas": false}` (Arthur, 08/12).
- Casal fixo da série: **Júlia** (personagem `julia`) e o marido (`pai`), com o bebê. Usar o nome Júlia sempre, para o público reconhecer a personagem. Não usar mais "Mari" nos roteiros novos.
- 55 a 70 s, 8 a 10 cenas, no máximo 2 personagens por cena. Narração séria, tom de documentário (o humor vem do contraste).
- Numerar os erros na tela: "ERRO Nº 1", "ERRO Nº 2"... reforçam a cadeia.
- Cada lugar tem que bater com a história (ex.: bicicleta → `brinquedos`, nunca "MODA BEBÊ"). Se o motor não tem o cenário, pedir em `motor/pedidos.md`.
- Tudo o que a fala cita precisa aparecer na tela (o banquinho, o selo "só troca", os 4 itens da troca juntos no fim da cena).

**Texto na tela (legenda do vídeo)**
- **Cena 1 sempre com o gancho escrito por inteiro** (quem assiste no mudo precisa ler a pergunta).
- Nas outras cenas, texto só para números e preços (aro 29, 3 anos, R$ 135,05...) e a frase final; sem legendar a fala inteira (`"legendas": false` nas cenas sem número).
- O preço aparece **na hora do fato** (a etiqueta da loja surge quando ele paga, não só na comparação).
- No momento do grupo, sempre o **de/por completo** escrito: "de R$ 135,05 por R$ 53,91" (é a regra do grupo).
- Comparação lado a lado (LOJA vermelho × GRUPO verde) + "R$ X de diferença" é o melhor quadro: manter.
- Carimbo de erro sólido, grande e centralizado (o motor já faz assim desde 08/12); não pode tapar etiqueta de preço nem placa.

**Ofertas**
- Preços só da grade do dia (ou dos Mais vendidos do painel) e conferidos no dia da postagem.
- Uma história por vídeo, sem repetir a história (nem a estrutura) da semana. Personagens animados, sem pessoas reais; pés no chão; telas de app fiéis ao real.

## Etapas do agente diário (pipeline)
1. **Roteiro** (nuvem): escolhe a próxima história do banco, puxa as ofertas da grade, escreve narração + cenas + legenda e salva o registro com status "roteiro". O painel mostra para aprovação (ou aprova sozinho, se o Arthur liberar).
2. **Voz** (onde está a chave do ElevenLabs): gera a narração numa take só + tempos do Whisper por palavra.
3. **Render** (HyperFrames, 60 fps): monta as cenas a partir dos templates (personagens, lugares, celular WhatsApp, placar, chamada), sincroniza pelos tempos e gera Reels 9:16 e Feed 4:5.
4. **Agendamento/publicação** (conversa "Instagram automático"): Graph API, no horário de data_post.

Exemplos completos: video-teste-1/ (erros em escalada) e video-2-segredo-da-amiga/ (comparação lado a lado).
