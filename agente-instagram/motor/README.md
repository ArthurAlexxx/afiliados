# Motor de vídeo · Reels 2R Clube de Ofertas · Estilo Masculino

- `caixa/`: o estilo dos vídeos, a caixa 3D (three.js + GSAP, render pelo HyperFrames). Tudo sobre ele em `caixa/README.md`.
- `voz.py`: a voz da Bea (ElevenLabs, `eleven_v4`, voice_id `cabLxBh81HurPAAJfEHo`) numa take só, com o tempo de cada palavra:
  `python3 voz.py REGISTRO.json SAIDA/` → `SAIDA/narracao.mp3` e `SAIDA/tempos.json`. Precisa de `ELEVENLABS_API_KEY`.
- `desmontar.py`: engenharia reversa de um Reels de referência (ver `../referencias.md`).

Requisitos: python3, ffmpeg, node e Chromium. O CLI do HyperFrames é `$HYPERFRAMES_CLI` ou `npx hyperframes@0.10.15`.
O motor 2D antigo (personagens em SVG, prévia sem voz) e as peças de bebê saíram em 10/12; estão no histórico do git.
