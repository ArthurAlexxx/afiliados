# Caixa 3D · o estilo padrão dos vídeos (desde 09/12)

Todos os vídeos são uma **caixa 3D isométrica** (base e duas paredes grossas, tipo diorama). A sala muda dentro da caixa:
a caixa dá um giro de 360° e, no meio do giro, troca o cômodo. Personagens e objetos são feitos de blocos (three.js),
e a camada de texto (título, pílula de fonte, carimbo, ✓, legenda de 1–2 palavras, faixa "COMENTA GRUPO") fica por cima em HTML.
Aprovado pelo Arthur em 08/12 ("Agora ficou pica"). Referência de qualidade: `exemplos/` e o vídeo da naninha
(`/mnt/project-files/referencias-videos/videos/2026-12-08-naninha-no-berco/naninha-caixa-3d-v2.mp4`).

## Arquivos
| arquivo | o que é |
|---|---|
| `kit.js` | renderer, a caixa, salas, objetos (`O.*`), elenco, câmera, giro, camada de texto, chamada final |
| `pecas.js` | as peças dos personagens: pessoa em blocos com juntas (ombro, cotovelo, pernas), poses-molde, bebê, naninha, expressões |
| `base.html` | o modelo da página (CSS da camada de texto, áudio, legendas) |
| `caixa.py` | monta, confere e renderiza: `python3 caixa.py PASTA [--snap 1,5,9] [--render]` |
| `exemplos/` | vídeos prontos (`video.json` + `cena.js` + `registro.json`) para copiar o jeito |

## Como fazer um vídeo (PASTA de trabalho fora do repositório, ex.: `/tmp/video-ID`)
1. `registro.json` = o item da pauta. Voz: `python3 ../voz.py PASTA/registro.json PASTA/voz` (Bea, take única, `narracao.mp3` + `tempos.json`).
2. Ler os tempos das palavras (`voz/tempos.json`) e dividir em cenas pelas batidas do roteiro.
3. Escrever `PASTA/video.json`:
   - `ui`: HTML dos elementos da camada de texto, com ids (classes prontas abaixo). A faixa `#faixa` e a marca `#marca` já existem.
   - `cores`: palavras da legenda por cor (`rosa` = problema, `verde` = solução, `azul` = fonte/número, `amarelo` = grupo/chamada).
   - Legendas: o `caixa.py` monta sozinho (2 palavras ou até a pontuação; bloco que passaria em menos de 0,4 s junta a palavra seguinte,
     para nunca piscar nem ficar preso na tela) e para na palavra "Comenta" (a faixa já diz). `sem_legenda` (`[[início, fim]]`) só para tirar outro trecho.
   - `fim` (s depois da última palavra, padrão 2,2) e `css` (opcional).
4. Escrever `PASTA/cena.js`: `export default function cena(K) { ... }` (ver a API abaixo e os exemplos).
5. Conferir: `python3 caixa.py PASTA --snap t1,t2,...` (um quadro por batida + os momentos de troca) e **olhar** `PASTA/snap/contact-sheet*.jpg`:
   rosto dos personagens visível (não de costas), nada cortado na borda, texto sem cobrir rosto, um destaque por vez.
   Fantasma de legenda no snapshot (duas legendas sobrepostas na troca) é só do snapshot: no render sai limpo.
6. `python3 caixa.py PASTA --render` → `PASTA/reels-9x16.mp4` e `PASTA/capa.jpg` (uns 10–15 min para 45 s; rode em segundo plano).
7. Conferir 3 ou 4 quadros do mp4 com ffmpeg e subir (ver `GERAR-VIDEO.md`).

## API do kit (`K`)
- **Salas**: `const s = K.sala("nome", { piso, parede })`. Pisos: `madeira`, `madeira_clara`, `azulejo`, `rosa`, `cozinha`, `cinza`.
  Paredes: `pessego`, `azul`, `lilas`, `amarelo`, `verde`, `rosa`, `creme`, `cinza`. Chão de −1,6 a 1,6 em x e z; paredes no fundo (z = −1,6) e à esquerda (x = −1,6).
  A câmera olha de (+x, +z): o que fica em **x e z positivos** fica na frente; o canto (−1,6, −1,6) é o fundo.
- **Objetos** (`K.O.*`, todos `(sala, x, z, ...)`, devolvem um grupo): `tapete`, `quadro`, `janela`, `prateleira`, `planta`, `berco` (colchão a y≈0,5),
  `mobile`, `sofa`, `carrinho`, `cama` (de casal), `mesa`, `bancada` (cozinha), `geladeira` (`userData.porta` gira), `microondas` (`userData.luz`),
  `mamadeira`, `saquinho` (de leite), `presente`, `caixaPapelao`, `fralda`, `balao`, `bandeirinhas`, `bolo`, `banheira` (água a y≈0,8), `bicicleta`, `andador`,
  `celular` (tela do grupo), `naninha`. Objeto novo: monte com `K.mesh(K.rbox(w,h,d,raio), K.M("#cor"), x, y, z, pai)` (tudo bloco arredondado, cores pastel).
- **Elenco fixo** (sempre as mesmas roupas): `K.pessoa(nome, sala, x, z, ry, opções)` com `nome` = `julia` (mãe, a personagem principal), `marido` (o marido da Júlia),
  `avo`, `mari` (outra mãe), `pediatra`. Opções: `{ gravida: true }`. `ry`: 0 = olhando para +z; **0,785 = de frente para a câmera**; 1,57 = olhando para +x.
- **Bebê**: `K.noColo(mae)` (pose colo + bebê encaixado), `K.noBerco(berco, { dormindo })`, `K.deBrucos(sala, x, z, ry)` (tempo de bruços, cabeça erguida;
  ry 2,36 = rosto para a câmera), `K.P.bebe()` solto. Nunca mostrar bebê de menos de 1 ano dormindo com naninha, travesseiro ou coberta solta.
- **Poses** (`K.P.aplicarPose(p, nome, mistura)`): `parada`, `colo`, `entregar`, `aceno`, `celular`, `susto` (mãos no rosto), `comemora`, `aponta`,
  `barriga` (mãos na frente), `maos_cintura`. `K.P.andar(p, fase, força)`. Deitar de bruços: `K.deitaDeBrucos(p, ry)`.
  **Expressões** (`K.P.expr(p, nome)`): `feliz`, `aberta` (falando/surpresa), `susto`, `dormindo`, `rindo` (olhos fechados e boca aberta; serve de choro no bebê).
  Mãos e cabeça: `p.userData.bD.mao`, `p.userData.bE.mao`, `p.userData.cabeca`. Posição para mirar ou levar objeto: `K.local(obj)`.
- **Animação quadro a quadro**: `K.quadro((t) => { ... })` roda em todo quadro; guarde o estado num objeto `st` e anime ele com `tl.to(st, {...}, tempo)`.
- **Tempo da fala**: `K.T("palavra", depoisDe)` = segundo em que a palavra começa (sem acento, começo da palavra; use `depoisDe` quando ela se repete).
- **Câmera**: `K.camera(t, { alvo: [x,y,z], fov, ey, dur, ease })`. `fov` 25 = caixa inteira, 15–20 = plano médio, 8–12 = close. `ey` 0,82 = normal,
  0,6 = mais baixo (rosto de quem está deitado), 1,5–3 = de cima, 9 = vista de cima (berço). `dur` 0 = corte seco.
- **Cenas**: `K.abre("sala")` no começo; `K.gira(t, "outraSala", (tt) => { tl.set(...) })` troca de sala com o giro (0,75 s; a troca é em tt).
  Use 3 a 5 salas/planos por vídeo, nunca uma troca por frase.
- **Texto**: `K.pop("#id", t)`, `K.off("#id", t)`, `K.carimbo("#id", t)`, `K.contador("#num", de, ate, t, dur)`.
  Classes prontas para o `ui`: `.ttl` (título-pergunta, `.a` branca e `.b` rosa, fica até ~5 s), `.src` (pílula azul da fonte), `.stamp` (carimbo),
  `.ok` (rótulo verde ✓), `.tag` / `.tag.gr` (etiqueta inclinada rosa/verde, com `left`/`top`), `.q` (?!), `.chk` (mini-checklist), `.badge` (crachá com número `#bnum`),
  `.bal` (balão branco de fala), `.notif` (notificação). Deixe 60 px de margem dos lados: nada pode sair da tela.
- **Chamada final**: `K.chamada(K.T("quer"), ["julia", "avo"])` (sala amarela com a logo, presentes, elenco acenando, faixa e marca). Sempre a última coisa.

## Peças feitas dentro dos exemplos (copiar quando precisar)
- `exemplos/leite-no-micro-ondas`: fogão de mesa com panela (bolhas e chama), mamadeira gigante com pontos quentes pulsando, gota pingando no pulso.
- `exemplos/bicicleta-sem-pedal`: criança de ~2 anos (`P.pessoa` com escala 0,52, capacete opcional) montada na bicicleta (`bike()`, com rodinhas ou pedal).
  Para a bicicleta aparecer de lado e a criança em 3/4, use `ry` 1,57 nos dois.
- `exemplos/o-celular-pra-acalmar`: celular comum sem o grupo (`fone()`), blocos de montar, adulto sentado no chão (`senta()`: pernas −1,5 e y −0,31).

## Regras do estilo
- O vídeo é **só a curiosidade**; o grupo só na chamada. Nada de preço, produto ou celular do grupo no meio.
- Cada dado com fonte entra com a **pílula de fonte** na palavra em que a fonte é dita. Números na tela do jeito exato.
- Personagens sempre de frente ou 3/4 para a câmera (se aparecer a nuca, mude o `ry`). Close no rosto nas falas fortes.
- Movimento nos objetos e na câmera lenta; giro só na troca de sala.
