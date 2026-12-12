# Caixa 3D masculina · o estilo dos Reels (desde 10/12)

Todo vídeo é uma **caixa 3D isométrica** escura (base grafite com filete dourado e duas paredes grossas, tipo diorama), nas cores da logo
"2R Clube de Ofertas · Estilo Masculino": marinho, grafite e nogueira, com a marca em bege, laranja queimado e grafite. A sala muda dentro da caixa: ela dá um giro de 360° e, no meio do giro,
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
1. `registro.json` = o item da pauta. Voz: `python3 ../voz.py PASTA/registro.json PASTA/voz` (Marcio, voz masculina, take única, `narracao.mp3` + `tempos.json`).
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
- **Cenários fixos (só estes 4)**: `const Q = K.cenario("quarto" | "sala" | "banheiro" | "closet")` → `{ sala, moveis, apoios }` (o closet traz também `atualiza`). Cada um já vem montado e conferido; não crie salas nem móveis soltos.
  Use `Q.sala` como pai de pessoas e objetos. Chão de −1,6 a 1,6 em x e z; paredes no fundo (z = −1,6) e à esquerda (x = −1,6); a câmera olha de (+x, +z).
  Apoios: quarto `comoda`, `criado`, `cama`, `gaveta1..3` (+ `moveis.relogio` de parede, `userData.hora`); sala `centro`, `lateral`, `rack`, `estante1/2`, `sofa`;
  banheiro `bancada`, `gaveta1/2`, `nicho`; closet `prat1..4`, `vitrine`, `gaveteiro`, `gaveta1..4`.
- **Física (obrigatória)**: todo objeto parado entra com `K.poe(obj, Q.apoios.X, { x, z, ry })`: ele assenta pela caixa real do objeto em cima do apoio.
  Se sair da borda, ficar alto demais para o vão (gaveta, prateleira) ou encostar em outro item, aparece um **aviso vermelho no vídeo** e `console.error`: corrija antes de renderizar.
  Gavetas são ocas: `K.gaveta(tl, Q.moveis.comoda.userData.gavetas[i], t, quanto, dur)` abre (quanto 1) ou fecha (0) e o que está dentro vem junto.
  Objeto na mão: `K.segura(obj, p.userData.bE.mao.userData.pega, [dx, dy, dz])` (a `pega` fica na palma, então o objeto encosta e não atravessa a mão).
- **Produtos (modelos únicos, `modelos.js`, sempre os mesmos)**: `K.O.perfume(p, x, y, z, s, cor)` (`userData.tampa`, `liquido`, `bico`), `hidratante(p, x, y, z, s, ry)` (`pump`, `bico`),
  `bone`, `relogioPulso`, `tenis(p, x, y, z, ry, s, cor)`, `corrente(p, x, y, z, s, "ouro" | "prata")`, mais `digital`, `oculos`, `cinto`, `carteira`, `caixaPresente`, `celular`, `calendario`, `vapor`, `borrifo`.
  Peça nova: monte em `modelos.js` com os mesmos ajudantes (`chanf`, `ext`, `poli`) e o estilo low poly, e reaproveite em todos os vídeos.
- **Partículas**: `K.O.particulas(sala, "quente" | "frio" | "cheiro" | "brilho", { segue: âncora, tam, raio, n })`; anime `userData.forca` 0..1 com `tl.to`.
- **Elenco fixo** (mesmas roupas sempre): `K.pessoa(nome, sala, x, z, ry, opções)` com `leo` (o protagonista, "você"), `caio` (amigo), `bia` (namorada do Léo), `tio`, `barbeiro`.
  `ry`: 0 = olhando para +z; **0,785 = de frente para a câmera**; 1,57 = olhando para +x. Opções sobrescrevem a roupa (ex.: `{ oculosSol: true }`, `{ roupa: K.M("#24324A") }`).
  `K.senta(p, yAssento)`. Mãos e cabeça: `p.userData.bD.mao`, `p.userData.bE.mao`, `p.userData.bE.cot`, `p.userData.cabeca`, `p.userData.oculosSol.visible`.
- **Poses** (`K.P.aplicarPose(p, nome, mistura)`): `parada`, `entregar`, `aceno`, `celular`, `susto`, `comemora`, `aponta`, `maos_cintura`, `cruzados`,
  `pulso` (olha o relógio), `borrifa` (perfume na mão direita, mirando o pulso), `esfrega` (pulsos juntos), `pescoco`, `segura` (mostra um objeto). `K.P.andar(p, fase, força)`.
  **Expressões** (`K.P.expr(p, nome)`): `feliz`, `aberta` (falando/surpresa), `susto`, `rindo`, `desconfiado`.
- **Animação quadro a quadro**: `K.quadro((t) => { ... })` roda em todo quadro; guarde o estado num objeto `st` e anime ele com `tl.to(st, {...}, tempo)`.
- **Tempo da fala**: `K.T("palavra", depoisDe)` = segundo em que a palavra começa (sem acento, pelo começo da palavra: cuidado com "e", que casa com "esfrega"; prefira palavras únicas).
- **Câmera**: `K.foco(t, pessoa, "parte", { fov, dur, ey, az })` segue a parte do corpo citada na fala: `rosto`, `cabelo`, `barba`, `pescoco`, `corrente`, `camiseta`, `calca`, `bolso`, `barra`, `pe`, `pes`, `pulso` (relógio, esquerdo), `pulsoD` (perfume, direito), `cotoveloD`, `maoE`, `maoD`, `corpo`. Com pessoa `null`, passe um objeto como alvo. Plano livre: `K.camera(t, { alvo: [x,y,z], fov, ey, dur, ease })`. `fov` 25 = caixa inteira, 15–20 = plano médio, 7–12 = close. `ey` 0,82 = normal, 0,6–0,7 = mais baixo, 1,5–3 = de cima. `dur` 0 = corte seco.
- **Cenas**: `K.abre("quarto")` no começo (nome do cenário); `K.gira(t, "outroCenario", (tt) => { tl.set(...) })` troca de sala com o giro (0,75 s; a troca é em tt). 3 a 5 salas/planos por vídeo.
- **Texto**: `K.pop("#id", t)`, `K.off("#id", t)`, `K.carimbo("#id", t)`, `K.contador("#num", de, ate, t, dur)`.
  Classes prontas para o `ui`: `.ttl` (título, `.a` branca e `.b` dourada, até ~4 s), `.src` (pílula azul da fonte), `.stamp` (carimbo vermelho), `.ok` (rótulo verde ✓),
  `.tag` / `.tag.gr` (etiqueta inclinada vermelha/verde, com `left`/`top`), `.q` (?!), `.chk` (checklist que cresce: `<p class="v">✓ …</p>`), `.badge` (crachá com número),
  `.bal` (balão de fala), `.notif`. Deixe 60 px de margem dos lados: nada pode sair da tela.
- **Chamada final**: `K.chamada(K.T("quer"), ["leo", "caio"])` (no closet: painel com a logo do grupo, perfume, relógio e tênis na vitrine, elenco acenando, faixa e marca). Sempre a última coisa.

## Regras do estilo
- O vídeo é **só o conteúdo**; o grupo só na chamada. Nada de preço, produto à venda ou celular do grupo no meio.
- Cada dado com fonte entra com a **pílula da fonte** na palavra em que a fonte é dita. Números na tela do jeito exato.
- Personagens de frente ou 3/4 (se aparecer a nuca, mude o `ry`). Close no rosto e nos objetos nas falas fortes; se a câmera fecha num objeto, tire o personagem do caminho.
- Movimento nos objetos e na câmera lenta; giro só na troca de sala.
- Tudo determinístico: nada de `Math.random()` (o render roda em vários processos e cada um tem que desenhar igual).
