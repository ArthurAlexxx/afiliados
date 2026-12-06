# Léo — Character Bible (personagem 2D padrão dos anúncios)

Referência: [`leo-referencia.png`](leo-referencia.png) (original, 98×90 px, pixel art) e
[`leo-referencia-6x.png`](leo-referencia-6x.png) (ampliada sem suavizar).
Prévia visual com paleta e prompts para copiar: [`leo-preview.html`](leo-preview.html).

> **O que foi visto e o que foi inferido.** A referência é um sprite de pixel art que mostra só cabeça e
> busto, de frente. Tudo o que aparece nela (cabelo, óculos, olhos azuis atrás das lentes, bochechas,
> boca, camisa branca com detalhe roxo, contorno escuro) foi descrito e as cores foram **medidas pixel a
> pixel**. O que **não aparece** e foi **inferido e travado** aqui: corpo inteiro, mangas, calça, sapatos,
> vistas de lado/3/4 e a leitura exata do detalhe roxo (lido como gravata curta em "Y"). Na tradução para
> motion, o personagem deixa de ser pixel art e vira **flat 2D vetorial**, mantendo formas e cores.

---

## 1. Nome
**Léo** (apelido de campanha: "Léo do Desconto"). Personagem-mascote que "avisa as ofertas do grupo".

## 2. Estilo visual
- Flat 2D cartoon, estilo chibi/mascote, vetorial e limpo (clean motion design).
- Cores chapadas, no máximo **1 tom de sombra** por área (sombra em bloco, sem gradiente, sem textura).
- **Contorno grosso e uniforme** em azul-marinho quase preto (#1B1E29), cantos levemente arredondados.
- Paleta limitada (12 cores, abaixo). Sem brilho realista, sem 3D, sem pelos/fios individuais.
- Leitura de ícone: tem que ser reconhecível em 64 px (silhueta = cabelo em "cogumelo" + barra preta dos óculos).

## 3. Silhueta e proporções
- **Cabeça gigante**: ~50% da altura total do corpo (corpo inteiro ≈ 2 cabeças de altura). *Corpo inferido.*
- Cabeça mais larga que alta no topo (o cabelo forma um domo/cogumelo largo), afinando até um queixo
  arredondado e curto.
- Tronco curto e quadrado, quase da largura da cabeça sem o cabelo; ombros caídos e arredondados.
- Braços curtos e roliços, mãos pequenas e redondas (4 dedos estilo cartoon). Pernas curtas e grossas.
- Silhueta de frente lembra um "cogumelo": topo largo de cabelo, base retangular do tronco.

## 4. Rosto
- Formato: oval largo e baixo, bochechas cheias, queixo curto e arredondado. Sem linha de mandíbula marcada.
- **Sem nariz** (marca do personagem; no máximo um pontinho de sombra em close extremo — preferir sem).
- **Bochechas rosadas** (#F9B49F): duas manchas ovais logo abaixo das lentes, nas laterais.
- **Boca pequena coral** (#E37054): um ovalzinho/retângulo arredondado horizontal, centralizado, bem abaixo
  dos óculos; ocupa ~1/6 da largura do rosto.
- Orelhas: pequenas, semi-escondidas pelo cabelo, na altura dos óculos, mesma cor da pele.
- Pele pêssego clara (#F6CFB0), sombra suave (#EDB993) só sob o cabelo e no pescoço.

## 5. Cabelo
- Cor: **loiro mel/dourado** — base #D6AE68, sombra #CD9043, mechas de luz #E9DBB1 e #DFC68C.
- Estilo: curto, **bagunçado e despenteado**, volumoso em cima (domo alto e largo), com pontas picotadas.
- Franja reta e picotada caindo até a **sobrancelha / borda de cima dos óculos**, cobrindo a testa toda.
- Laterais descem até a altura do meio da orelha / bochecha, com pontas para fora.
- Sombra concentrada no **lado direito da imagem** e nas pontas de baixo; luz no topo esquerdo.
- Contorno escuro em volta de todo o cabelo. Sempre a mesma massa: o cabelo nunca fica liso nem curto rente.

## 6. Olhos / óculos
- **Óculos escuros pretos (#15161C) retangulares em barra**: uma faixa horizontal reta e grossa que
  atravessa o rosto quase de lado a lado, com as duas lentes retangulares unidas por uma ponte fina.
  Sem armação colorida, sem reflexo branco grande.
- **Olhos azul-ardósia (#5A6B8A) visíveis através das lentes**: dois pequenos quadradinhos/ovais azuis,
  um em cada lente, levemente para dentro (perto da ponte). **Isso é assinatura do personagem.**
- Os óculos ficam logo abaixo da franja; a franja encosta na borda de cima.
- Expressão é feita pela **inclinação da barra dos óculos**, pela posição dos olhos azuis dentro da
  lente e pela boca — os óculos **nunca** são tirados.

## 7. Roupa padrão
- **Camisa branca** (#F8F6F3) com sombra creme (#E7DBCC), gola aberta em V.
- **Detalhe roxo em "Y"** (#7E57CB, luz #A283CF): duas tiras roxas que descem das pontas da gola e se
  juntam numa **gravata curta e larga** roxa no centro do peito. *Leitura inferida do sprite.*
- Mangas curtas até o meio do braço, antebraços de pele à mostra. *Inferido.*
- Calça reta azul-marinho (#2D3245). *Inferido.*
- Tênis brancos (#F8F6F3) com sola roxa (#7E57CB). *Inferido, para repetir o roxo.*
- Sem logos, sem estampas, sem acessórios extras (relógio, boné, colar).

## 8. Paleta de cores (medida na referência; * = inferida)

| Uso | Hex |
|---|---|
| Contorno | `#1B1E29` |
| Óculos (lentes/barra) | `#15161C` |
| Olhos (atrás das lentes) | `#5A6B8A` |
| Pele | `#F6CFB0` |
| Pele sombra* | `#EDB993` |
| Bochechas | `#F9B49F` |
| Boca | `#E37054` |
| Cabelo base | `#D6AE68` |
| Cabelo sombra | `#CD9043` |
| Cabelo luz | `#E9DBB1` |
| Camisa / tênis | `#F8F6F3` |
| Camisa sombra | `#E7DBCC` |
| Roxo (gravata/gola) | `#7E57CB` |
| Roxo luz | `#A283CF` |
| Calça* | `#2D3245` |
| Fundo neutro sugerido (cinza-azulado da referência) | `#BBC1CA` |

## 9. Personalidade visual
- Expressão padrão: **descolado e simpático** — boca pequena neutra/levemente aberta, bochechas rosadas,
  os óculos dão ar "cool", as bochechas e o corpo chibi tiram a arrogância. Vibe de "amigo que sempre sabe
  onde está a promoção".
- Postura padrão: em pé, frontal ou 3/4, ombros relaxados, peito levemente para frente, braços soltos ao
  lado do corpo. Gestos curtos e enérgicos (bom para motion: squash & stretch na cabeça e no cabelo).
- Movimento secundário recomendado no motion: o cabelo balança com atraso (overlap), a barra dos óculos
  inclina para dar emoção.

## 10. O que NUNCA pode mudar
1. Óculos escuros pretos retangulares em barra — sempre no rosto.
2. Olhos azul-ardósia visíveis como dois pontinhos atrás das lentes.
3. Cabelo loiro mel bagunçado, volumoso em domo, franja picotada até os óculos.
4. Proporção chibi: cabeça ≈ metade do corpo.
5. Sem nariz; bochechas rosadas; boca pequena coral.
6. Pele pêssego clara.
7. Camisa branca + detalhe roxo em "Y" (gravata curta) — mesmo roxo #7E57CB.
8. Contorno grosso azul-marinho escuro e cores chapadas (flat, sem gradiente, sem 3D, sem realismo).
9. Paleta limitada da tabela acima.

## 11. O que pode mudar
- Pose e gesto (apontar, acenar, caminhar, segurar celular/sacola/produto).
- Expressão (boca, inclinação dos óculos, posição dos olhos azuis dentro das lentes, bochechas mais fortes).
- Ângulo de câmera (frente, 3/4, perfil, costas) e enquadramento (close, médio, corpo inteiro).
- Fundo e cenário (cor sólida, gradiente simples, cena de oferta), sempre em flat 2D.
- Props de cena (celular com WhatsApp, etiquetas de preço, produtos) — sem trocar a roupa.

---

## Bloco de identidade travado (62 palavras)

Em inglês de propósito: geradores de imagem (Midjourney, Ideogram, Flux, GPT Image, Higgsfield etc.)
seguem prompt em inglês com muito mais fidelidade. Cole exatamente assim, no começo de todo prompt:

```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).
```

Tradução (só para referência, não colar): Léo, rapaz chibi em cartoon flat 2D, cabeça redonda enorme,
corpo curto. Cabelo loiro mel bagunçado com franja picotada até a sobrancelha. Óculos escuros pretos
retangulares em barra com pequenos olhos azul-ardósia visíveis pelas lentes. Pele pêssego, bochechas
rosadas, boca coral pequena, sem nariz. Camisa branca, gravata roxa em Y. Contorno grosso azul-marinho.

**Negativo (se a ferramenta aceitar):**
`realistic, 3D, gradient shading, pixel art, anime eyes, visible eyebrows above glasses, nose, sunglasses off, colored frames, different hair color, long hair, beard, logo, text, extra fingers, thin outlines`

**Dica de consistência:** sempre anexe `leo-referencia-6x.png` (ou, melhor ainda, a vista frontal
aprovada do prompt 1) como imagem de referência de personagem (`--cref` no Midjourney, "character
reference" no Ideogram/Higgsfield) junto com o bloco.

---

## Prompts da character sheet

### 1. Vista frontal (bust-up)
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem de frente, perfeitamente simétrico, olhando direto para a câmera, expressão neutra e simpática, ombros relaxados.
Estilo: flat 2D cartoon, clean motion design, limited colors, character sheet reference
Câmera: close-up bust-up (cabeça e ombros), câmera na altura dos olhos
Fundo: cor sólida cinza-azulado #BBC1CA, sem sombras no chão
```

### 2. Vista 3/4
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem em vista 3/4 virado para a esquerda da imagem, a barra dos óculos acompanhando a curva do rosto, a lente mais distante menor, expressão neutra e simpática.
Estilo: flat 2D cartoon, clean motion design, limited colors, character sheet reference
Câmera: medium shot (da cintura para cima), altura dos olhos
Fundo: cor sólida cinza-azulado #BBC1CA
```

### 3. Vista de lado
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem em perfil completo virado para a direita, a haste preta dos óculos indo até a orelha, a franja picotada projetada para frente, o volume de cabelo em domo visível atrás, expressão neutra.
Estilo: flat 2D cartoon, clean motion design, limited colors, character sheet reference
Câmera: full body, perfil 90°, altura do peito
Fundo: cor sólida cinza-azulado #BBC1CA
```

### 4. Seis expressões principais (folha única)
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem numa grade 3x2 com seis expressões, mesma cabeça e mesmo ângulo frontal em todas, óculos sempre no rosto: 1) neutra, 2) sorrindo, 3) sério, 4) surpreso, 5) falando, 6) confiante.
Estilo: flat 2D cartoon, clean motion design, limited colors, expression sheet
Câmera: close-up da cabeça em cada quadro, mesmo tamanho
Fundo: branco liso com divisórias finas cinza
```

Prompts individuais de cada expressão (para gerar uma por vez com mais controle):

**4.1 Neutra**
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem com expressão neutra: boca pequena reta e fechada, óculos retos na horizontal, olhos azuis centrados nas lentes.
Estilo: flat 2D cartoon, clean motion design, limited colors
Câmera: close-up, frontal
Fundo: simples, cor sólida #BBC1CA
```

**4.2 Sorrindo**
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem sorrindo largo: boca coral aberta em meia-lua com dentes brancos, bochechas rosadas mais fortes e levantadas, óculos subindo levemente.
Estilo: flat 2D cartoon, clean motion design, limited colors
Câmera: close-up, frontal
Fundo: simples, cor sólida #BBC1CA
```

**4.3 Sério**
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem sério: boca reta um pouco mais larga e para baixo, cantos internos da barra dos óculos inclinados para baixo em "V", olhos azuis apertados como traços.
Estilo: flat 2D cartoon, clean motion design, limited colors
Câmera: close-up, frontal
Fundo: simples, cor sólida #BBC1CA
```

**4.4 Surpreso**
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem surpreso: boca coral aberta em "O" redondo, óculos pulando para cima no rosto, olhos azuis maiores e redondos, cabelo levemente arrepiado, duas linhas de impacto ao lado da cabeça.
Estilo: flat 2D cartoon, clean motion design, limited colors
Câmera: close-up, frontal
Fundo: simples, cor sólida #BBC1CA
```

**4.5 Falando**
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem falando animado: boca coral entreaberta em forma de "A" mostrando um pouco da língua, cabeça levemente inclinada, uma mão aberta perto do rosto.
Estilo: flat 2D cartoon, clean motion design, limited colors
Câmera: close-up a medium shot, frontal
Fundo: simples, cor sólida #BBC1CA
```

**4.6 Confiante**
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem confiante: sorriso de canto de boca, cabeça levemente erguida, um dedo ajeitando a ponte dos óculos escuros, um brilho pequeno na lente.
Estilo: flat 2D cartoon, clean motion design, limited colors
Câmera: close-up, 3/4
Fundo: simples, cor sólida #BBC1CA
```

### 5. Quatro poses corporais para motion

**5.1 Parado (idle)**
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem parado em pé, de frente, peso nos dois pés, braços soltos ao lado do corpo, expressão neutra simpática, calça azul-marinho e tênis brancos com sola roxa.
Estilo: flat 2D cartoon, clean motion design, limited colors, separated limbs easy to rig
Câmera: full body, frontal, personagem centralizado com margem em volta
Fundo: cor sólida #BBC1CA com sombra oval chapada no chão
```

**5.2 Apontando**
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem apontando com o braço direito esticado para o lado direito da imagem (onde entra o texto da oferta), corpo em 3/4, sorrindo, a outra mão na cintura.
Estilo: flat 2D cartoon, clean motion design, limited colors, separated limbs easy to rig
Câmera: full body, 3/4
Fundo: gradiente simples de #BBC1CA para branco, espaço vazio à direita
```

**5.3 Caminhando**
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem caminhando de perfil para a direita, posição de passo com perna da frente esticada e braços balançando opostos, cabelo balançando para trás, expressão confiante.
Estilo: flat 2D cartoon, clean motion design, limited colors, walk cycle key pose
Câmera: full body, perfil
Fundo: cor sólida #BBC1CA com linha de chão simples
```

**5.4 Gesticulando**
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem gesticulando enquanto explica, as duas mãos abertas na frente do peito com palmas para cima, boca falando, corpo levemente inclinado para frente, de frente.
Estilo: flat 2D cartoon, clean motion design, limited colors, separated limbs easy to rig
Câmera: medium shot a full body, frontal
Fundo: cor sólida #BBC1CA
```

### Bônus: turnaround em uma imagem só
```
LÉO: chibi flat 2D cartoon guy, oversized round head, short stubby body. Messy honey-blond tousled hair (#D6AE68, shadows #CD9043, highlights #E9DBB1) with choppy bangs to the brow. Black rectangular bar sunglasses (#15161C) with small slate-blue eyes (#5A6B8A) visible through lenses. Peach skin (#F6CFB0), pink blush cheeks, tiny coral mouth, no nose. White shirt, purple Y-collar tie (#7E57CB). Thick dark navy outlines (#1B1E29).

Agora mostre o personagem em uma model sheet de corpo inteiro com quatro vistas lado a lado na mesma escala: frente, 3/4, perfil e costas, pose neutra de braços soltos, calça azul-marinho e tênis brancos com sola roxa.
Estilo: flat 2D cartoon, clean motion design, limited colors, character turnaround sheet
Câmera: full body, ortográfica, mesma altura em todas as vistas
Fundo: branco liso com linhas-guia horizontais finas
```

---

## Como usar no fluxo de motion
1. Gerar primeiro a **vista frontal (prompt 1)** e o **turnaround**; escolher a melhor e salvar aqui como
   `leo-aprovado-frente.png`. Daí em diante, ela vira a referência de personagem de todas as gerações.
2. Gerar poses/expressões com fundo sólido e remover o fundo (PNG transparente) para animar nas
   composições HyperFrames, em vez de desenhar o boneco em SVG no código.
3. Para animação por partes (rig), pedir as poses com "separated limbs easy to rig" e recortar cabeça,
   cabelo, óculos, braços e tronco em camadas.
