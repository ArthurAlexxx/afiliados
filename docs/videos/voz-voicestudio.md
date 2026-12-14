# Voz dos vídeos: VoiceStudio (no lugar do ElevenLabs)

> **SUSPENSO (06/12/2026, decisão do Arthur):** por enquanto todos os vídeos usam o
> **ElevenLabs** (voz Bea). O VoiceStudio não chegou na fluidez desejada: mesmo mais
> lento e com pausas, a voz soou seca. Ver "Tentativas de 05/12" abaixo antes de retomar.

Regra do projeto: a narração dos vídeos de anúncio é gerada com o
[VoiceStudio](https://github.com/debpalash/VoiceStudio), que roda **local** no PC
do Arthur, sem pagar por caractere. O ElevenLabs não é mais usado.

## Onde está instalado

| Item | Valor |
|---|---|
| PC | DESKTOP-G3EG20Q · Windows 11 · Ryzen 7 5700X · 24 GB RAM · GTX 1060 3 GB |
| Versão | VoiceStudio 0.5.8 (app desktop Electron), motor OmniVoice |
| Instalador | `D:\VoiceStudio\installer\VoiceStudio-0.5.8-win-x64.exe` |
| App | `D:\VoiceStudio\app` |
| Ambiente (Python, modelos, dados) | `D:\VoiceStudio\app\VoiceStudio` (dados em `data`, modelos em `models`; o C: tem pouco espaço) |
| API local | `http://127.0.0.1:3900` (saúde: `/health`, documentação: `/openapi.json`) |

O app precisa estar aberto para a API responder.

## Voz escolhida

**Feminina jovem**: `"instruct": "female, young adult"` (escolha do Arthur em 05/12/2026). Usar em todos os anúncios até segunda ordem.

## Gerar uma narração (API local, formato OpenAI)

Atenção: a versão 0.5.8 **não tem** a rota compatível com o ElevenLabs
(`/elevenlabs/v1/...`) que a documentação do VoiceStudio cita. Use a rota no
formato da OpenAI:

```bash
# corpo.json salvo em UTF-8 sem BOM (por causa dos acentos)
# {"model":"omnivoice","input":"Mãe, para de pagar caro em fralda.","voice":"default",
#  "language":"pt","response_format":"mp3","instruct":"female, young adult"}
curl -X POST "http://127.0.0.1:3900/v1/audio/speech" \
  -H "Content-Type: application/json; charset=utf-8" \
  -d @corpo.json --output narracao.mp3
```

- A resposta é o próprio arquivo de áudio. Formatos: `mp3`, `wav`, `flac`,
  `opus`, `aac`, `pcm`. Sai em 24 kHz mono.
- `language`: `pt` (= português do Brasil).
- `speed`: de 0,25 a 4.
- `instruct`: descreve a voz com tags em inglês (gênero, idade, tom), por
  exemplo `female, young adult`, `female, middle-aged, low pitch`,
  `male, middle-aged`. Para transformar uma descrição livre em tags:
  `POST /design/describe {"description":"..."}`.
- Sem chave de API (só aceita conexão local). Conferir: `GET /health`;
  modelos instalados: `GET /models`.

O áudio entra na composição do vídeo (HyperFrames) como hoje:
`assets/voz/narracao.mp3`.

## Teste de 05/12/2026

Texto: "Mãe, para de pagar caro em fralda. Entra no grupo e recebe as melhores
ofertas todo dia." Arquivos em `C:\Users\artva\Projetos Arthur\voicestudio-teste\`.

| Arquivo | Voz (`instruct`) | Áudio | Tempo para gerar |
|---|---|---|---|
| 01-voz-padrao.mp3 | padrão | 5,3 s | 97 s (inclui carregar o modelo) |
| 02-feminina-jovem.mp3 | female, young adult | 4,9 s | 18,8 s |
| 03-feminina-adulta-grave.mp3 | female, middle-aged, low pitch | 5,2 s | 18,3 s |
| 04-masculina-adulta.mp3 | male, middle-aged | 4,8 s | 17,6 s |

Na CPU, cada 5 s de narração leva uns 18 s depois que o modelo está carregado.

## Licença dos modelos

O app é grátis (AGPL-3.0), mas cada modelo de voz tem a sua licença.

- **OmniVoice** (motor padrão, k2-fsa/OmniVoice, ~2,4 GB, 600+ idiomas): pesos
  CC-BY-NC (não comercial). **Decisão do Arthur (05/12/2026): usamos o OmniVoice
  por padrão, inclusive nos anúncios, até haver qualquer contato/reclamação;
  aí trocamos de motor.**
- Plano B com licença comercial, já no catálogo do app: **VoxCPM2** (30 idiomas,
  48 kHz, voice design, ~5 GB). Instalar em Configurações → Modelos → TTS.

## GPU x CPU

Roda na **CPU** (Ryzen 7 5700X). A GTX 1060 é antiga demais para o PyTorch
que o app usa, e trocar driver não resolve. A única forma de usar a placa seria
um motor Vulkan/GGUF, que aparece como indisponível nesta máquina.

## Reabrir o app

Menu Iniciar → VoiceStudio, ou `D:\VoiceStudio\app\VoiceStudio.exe`. A API só
responde com o app aberto.

## Tentativas de 05/12 (para retomar depois)

- Voz "Mari 2R" (perfil cd0d0c17 no app) clonada de uma take sintética do OmniVoice.
- Comparada com a Bea (ElevenLabs) no mesmo texto: Mari 3,2 palavras/s e 0 pausas;
  Bea 2,4 palavras/s, 6 pausas de 0,3 a 0,7 s. Variação de tom parecida.
- Melhor receita testada (versão A): seed 123, num_step 32, guidance_scale 2.0,
  position_temperature 10, class_temperature 0.3, speed 0.85, postprocess_output
  desligado (ele corta os silêncios), texto com reticências nas viradas. Ficou mais
  lenta e com pausas, mas ainda seca.
- Cada take do texto inteiro (~35 s) leva de 15 a 22 min na CPU deste PC.
- Próximo passo mais promissor: clonar de uma **gravação humana** expressiva (20 s de
  alguém contando uma história, com autorização), porque o OmniVoice copia o jeito de
  falar da referência. Alternativa: motor IndexTTS2 (controle de emoção).
- Também instalados: VoxCPM2 (soou corrido) e Whisper large-v3 (conferência de texto
  e tempos por palavra). A variável de usuário UV_PYTHON_INSTALL_DIR foi criada no
  Windows para contornar um bug do instalador do VoxCPM2.
- Áudios de comparação: `midia/voz/video-teste-1/`.
