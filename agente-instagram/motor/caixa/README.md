# Caixa 3D masculina · o estilo dos Reels (desde 10/12)

Todo vídeo é uma **caixa 3D isométrica** escura (base grafite com filete dourado e duas paredes grossas, tipo diorama), nas cores da logo
"Achadinhos 2R · Acessórios Masculinos": marinho, grafite, nogueira e dourado. A sala muda dentro da caixa: ela dá um giro de 360° e, no meio do giro,
troca o cômodo. Personagens e objetos são feitos de blocos (three.js); a camada de texto (título, pílula da fonte, carimbo, ✓, checklist, legenda de 1–2 palavras,
faixa "COMENTA GRUPO") fica por cima em HTML, na fonte Montserrat. Exemplo completo e conferido: `exemplos/perfume-que-some/`.

## Arquivos
| arquivo | o que é |
|---|---|
| `kit.js` | renderer, a caixa, salas, objetos (`O.*`), elenco, câmera, giro, camada de texto, chamada final |
| `pecas.js` | a pessoa em blocos com juntas (ombro, cotovelo, pernas, relógio no pulso), poses-molde e expressões |
| `base.html` | o modelo da página (CSS da camada de texto, áudio, legendas) |
| `caixa.py` | monta, confere e renderiza: `python3 caixa.py PASTA [--snap 1,5,9] [--render]` |
| `assets/` | three.js, gsap, a fonte e a logo do grupo (`logo.jpg`), copiados para cada vídeo: o render não depende de CDN |
| `projeto/` | os arquivos do projeto HyperFrames |
| `exemplos/` | vídeos prontos (`registro.json` + `video.json` + `cena.js`) para copiar o jeito |

## Como fazer um vídeo (PASTA de trabalho fora do repositório, ex.: `/tmp/video-ID`)
1. `registro.json` = o item da pauta. Voz: `python3 ../voz.py PASTA/registro.json PASTA/voz` (Bea, take única, `narracao.mp3` + `tempos.json`).
2. Ler os tempos das palavras (`voz/tempos.json`) e dividir em cenas pelas batidas do roteiro (`../../molde.md`).
3. Escrever `PASTA/video.json`:
   - `ui`: HTML dos elementos da camada de texto, com ids (classes prontas abaixo). A faixa `#faixa` e a marca `#marca` já existem.
   - `cores`: palavras da legenda por cor: `vermelho` = erro, `verde` = certo, `azul` = fonte/número, `dourado` = passos e grupo.
   - Legendas: o `caixa.py` monta sozinho (2 palavras ou até a pontuação; bloco que passaria em menos de 0,4 s junta a palavra seguinte)
     e para na palavra "Comenta" (a faixa já diz). `sem_legenda` (`[[início, fim]]`) só para tirar outro trecho.
   - `fim` (s depois da última palavra, padrão 2,2) e `css` (opcional).
4. Escrever `PASTA/cena.js`: `export default function cena(K) { ... }` (API abaixo e o exemplo).
5. Conferir: `python3 caixa.py PASTA --snap t1,t2,...` (um quadro por batida e nas trocas) e **olhar** `PASTA/snap/contact-sheet*.jpg`:
   rostos de frente ou 3/4, ninguém cortado na borda, texto sem cobrir rosto, um destaque por vez.
   Fantasma de legenda (duas sobrepostas na troca) é só do snapshot; no render sai limpo.
6. `python3 caixa.py PASTA --render` → `PASTA/reels-9x16.mp4` e `PASTA/capa.jpg` (uns 10–15 min para 45 s; rode em segundo plano).
7. Conferir 3 ou 4 quadros do mp4 com ffmpeg e subir (ver `../../GERAR-VIDEO.md`).
   Para iterar sem gastar ElevenLabs, dá para escrever um `voz/tempos.json` estimado e um mp3 mudo; a voz real só no fim.

## API do kit (`K`)
- **Salas**: `const s = K.sala("nome", { piso, parede })`. Pisos: `nogueira`, `carvalho`, `concreto`, `xadrez` (preto e branco, barbearia), `marmore`, `carpete`.
  Paredes: `marinho` (com ripas), `grafite`, `musgo` (com ripas), `areia`, `terracota`, `cinza`, `tijolo`. Chão de −1,6 a 1,6 em x e z; paredes no fundo (z = −1,6) e à esquerda (x = −1,6).
  A câmera olha de (+x, +z): o que fica em **x e z positivos** fica na frente. `K.naParede(grupo, x, y, esq)` pendura um grupo na parede do fundo (ou na da esquerda).
- **Casa** (`K.O.*`, `(sala, x, z, ...)`): `tapete`, `quadro(p, x, y, cor, esq)`, `janela`, `prateleira`, `planta`, `sofa` (couro), `poltrona`, `cama`, `mesa` (tampo 0,76),
  `comoda` (tampo 0,78; `userData.gavetas[i].position.z` abre), `espelho(p, x, y, esq, w, h)`, `pia` (tampo 0,85), `vapor` (nuvens em `userData.nuvens`), `piscina` (`userData.agua`),
  `celular`, `calendario`.
- **Loja, closet e barbearia**: `arara` (com camisas nos cabides), `camisa(p, x, y, z, cor)` pendurada, `dobrada`, `guardaRoupa` (`userData.portas`), `vitrine` (apoio a y≈0,8),
  `pedestal` (`userData.topo`), `holofote`, `cadeiraBarbeiro` (assento 0,5), `poste` de barbearia (`userData.listras` gira).
- **Produtos do nicho** (podem ir na mão: crie com o pai `p.userData.bD.mao`): `perfume(p, x, y, z, s, cor)` (`userData.tampa`), `borrifo(p)` (anime `userData.t` 0→1 com `tl.to`),
  `rastro(p, x, y, z)` (o cheiro subindo; anime `userData.forca` 0..1), `relogio(p, x, y, z, s)` analógico grande (`userData.hora(h, m)`; começa em 10h10),
  `digital(p, x, y, z, s)` retrô (`userData.visor("12:00")`, `userData.luz.emissiveIntensity` acende), `tenis(p, x, y, z, ry, s, cor, detalhe)` (bico para +x, com o furinho extra dourado),
  `oculos`, `cinto`, `carteira`, `corrente` (`userData.cor("#555")` escurece), `caixaPresente`, `anel(p, x, y, z, r)` (anel dourado de destaque que pulsa; mostre com `tl.set(anel, {visible:true}, t)`).
  Objeto novo: `K.mesh(K.rbox(w,h,d,raio), K.M("#cor", rugosidade, metal), x, y, z, pai)`; dourado é `K.OURO_M()`.
- **Elenco fixo** (mesmas roupas sempre): `K.pessoa(nome, sala, x, z, ry, opções)` com `leo` (o protagonista, "você"), `caio` (amigo), `bia` (namorada do Léo), `tio`, `barbeiro`.
  `ry`: 0 = olhando para +z; **0,785 = de frente para a câmera**; 1,57 = olhando para +x. Opções sobrescrevem a roupa (ex.: `{ oculosSol: true }`, `{ roupa: K.M("#24324A") }`).
  `K.senta(p, yAssento)`. Mãos e cabeça: `p.userData.bD.mao`, `p.userData.bE.mao`, `p.userData.bE.cot`, `p.userData.cabeca`, `p.userData.oculosSol.visible`.
- **Poses** (`K.P.aplicarPose(p, nome, mistura)`): `parada`, `entregar`, `aceno`, `celular`, `susto`, `comemora`, `aponta`, `maos_cintura`, `cruzados`,
  `pulso` (olha o relógio), `borrifa` (perfume na mão direita, mirando o pulso), `esfrega` (pulsos juntos), `pescoco`, `segura` (mostra um objeto). `K.P.andar(p, fase, força)`.
  **Expressões** (`K.P.expr(p, nome)`): `feliz`, `aberta` (falando/surpresa), `susto`, `rindo`, `desconfiado`.
- **Animação quadro a quadro**: `K.quadro((t) => { ... })` roda em todo quadro; guarde o estado num objeto `st` e anime ele com `tl.to(st, {...}, tempo)`.
- **Tempo da fala**: `K.T("palavra", depoisDe)` = segundo em que a palavra começa (sem acento, pelo começo da palavra: cuidado com "e", que casa com "esfrega"; prefira palavras únicas).
- **Câmera**: `K.camera(t, { alvo: [x,y,z], fov, ey, dur, ease })`. `fov` 25 = caixa inteira, 15–20 = plano médio, 7–12 = close. `ey` 0,82 = normal, 0,6–0,7 = mais baixo, 1,5–3 = de cima. `dur` 0 = corte seco.
- **Cenas**: `K.abre("sala")` no começo; `K.gira(t, "outraSala", (tt) => { tl.set(...) })` troca de sala com o giro (0,75 s; a troca é em tt). 3 a 5 salas/planos por vídeo.
- **Texto**: `K.pop("#id", t)`, `K.off("#id", t)`, `K.carimbo("#id", t)`, `K.contador("#num", de, ate, t, dur)`.
  Classes prontas para o `ui`: `.ttl` (título, `.a` branca e `.b` dourada, até ~4 s), `.src` (pílula azul da fonte), `.stamp` (carimbo vermelho), `.ok` (rótulo verde ✓),
  `.tag` / `.tag.gr` (etiqueta inclinada vermelha/verde, com `left`/`top`), `.q` (?!), `.chk` (checklist que cresce: `<p class="v">✓ …</p>`), `.badge` (crachá com número),
  `.bal` (balão de fala), `.notif`. Deixe 60 px de margem dos lados: nada pode sair da tela.
- **Chamada final**: `K.chamada(K.T("quer"), ["leo", "caio"])` (vitrine escura com a logo do grupo, perfume, relógio e tênis girando nos pedestais, elenco acenando, faixa e marca). Sempre a última coisa.

## Regras do estilo
- O vídeo é **só o conteúdo**; o grupo só na chamada. Nada de preço, produto à venda ou celular do grupo no meio.
- Cada dado com fonte entra com a **pílula da fonte** na palavra em que a fonte é dita. Números na tela do jeito exato.
- Personagens de frente ou 3/4 (se aparecer a nuca, mude o `ry`). Close no rosto e nos objetos nas falas fortes; se a câmera fecha num objeto, tire o personagem do caminho.
- Movimento nos objetos e na câmera lenta; giro só na troca de sala.
- Tudo determinístico: nada de `Math.random()` (o render roda em vários processos e cada um tem que desenhar igual).
