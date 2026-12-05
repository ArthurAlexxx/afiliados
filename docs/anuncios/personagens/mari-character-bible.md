# Mari: Character Bible (personagem 2D do 2R Promos Mamãe & Bebê)

Mesmo método da bible do Léo (`leo-character-bible.md`): o que define a personagem fica travado; pose,
expressão e cenário podem mudar. Diferente do Léo, a Mari **nasceu em código**: o desenho oficial é o
SVG em [`videos/bebe-mari/mari.svg`](../../../videos/bebe-mari/mari.svg), e a folha com as expressões e a
paleta está em [`mari-folha.html`](mari-folha.html). Use esse SVG nos vídeos, não redesenhe.

## 1. Nome
**Mari** (apelido de campanha: "Mari das Ofertas"). Mãe que acha as ofertas de bebê no grupo e avisa as outras mães.
Personagem fictícia e ilustrada, nunca apresentada como pessoa real.

## 2. Estilo visual
- Flat 2D cartoon, chibi/mascote, vetorial e limpo. Cores chapadas, no máximo 1 tom de sombra por área.
- **Contorno grosso e uniforme vinho-escuro** (#4A2333, 8 px no SVG de 600×900), cantos arredondados.
- Paleta tirada da logo oficial Mamãe & Bebê (rosa, lilás, vinho, creme).
- Leitura de ícone em 64 px: **coque redondo no alto da cabeça + scrunchie lilás**.

## 3. Silhueta e proporções
- Cabeça (com o coque) ≈ 45% da altura total. Rosto oval largo, queixo curto e arredondado.
- Tronco curto em trapézio (cardigã), braços roliços com mãos redondas, pernas curtas e retas.
- **Corpo é uma peça só:** pescoço sai de dentro da gola e entra por baixo da cabeça; os braços nascem por
  trás do tronco (a raiz do ombro fica escondida). Assim, girar cabeça ou braço nunca abre buraco
  (lição "pescoço solto" da Ana).

## 4. Rosto
- **Sem nariz** (como o Léo). Bochechas rosadas (#F4A3A8) em ovais logo abaixo dos olhos.
- **Olhos grandes ovais escuros** (#2E1A24) com um brilho branco e um cílio pequeno no canto de fora.
- Sobrancelhas finas em arco, cor do cabelo. Boca pequena (#C9506A).
- Orelhas pequenas, cor da pele, aparecendo dos dois lados.

## 5. Cabelo
- Castanho chocolate (#5B3426), luz #7A4A36. **Coque alto redondo** preso por **scrunchie lilás**
  (#A283BE com dobras #BFA5D6).
- **Franja lateral varrida** da direita para a esquerda, cobrindo parte da testa, e uma mecha solta na frente da orelha esquerda.
- O cabelo nunca fica solto e o coque nunca some (é a silhueta dela).

## 6. Roupa padrão
- **Cardigã rosa** (#D47C89, sombra #BF6574) aberto sobre **blusa creme** (#FFF6EC) em V.
- **Broche de coração lilás** (#A283BE) no peito, do lado esquerdo da imagem (assinatura).
- Calça reta vinho (#6B3049). Tênis creme com faixa lilás na sola.
- Sem logos, estampas ou acessórios extras.

## 7. Paleta

| Uso | Hex |
|---|---|
| Contorno | `#4A2333` |
| Pele / sombra | `#F7D2BC` / `#EDB89E` |
| Bochechas | `#F4A3A8` |
| Boca | `#C9506A` |
| Olhos | `#2E1A24` |
| Cabelo / luz | `#5B3426` / `#7A4A36` |
| Scrunchie e broche / luz | `#A283BE` / `#BFA5D6` |
| Cardigã / sombra | `#D47C89` / `#BF6574` |
| Blusa e tênis | `#FFF6EC` |
| Calça | `#6B3049` |
| Fundo padrão | `#FDEEE6` (creme da logo) ou `#ECE0F6` (lilás claro) |

## 8. Personalidade e movimento
- Calorosa, prática e animada: "a amiga que já achou a promoção".
- Expressões prontas no SVG (troca por opacidade): neutra, feliz (olhos em meia-lua + boca aberta),
  preocupada (sobrancelha caída + boca ondulada + gota de suor), surpresa (boca em "O"), piscando.
- Troca de humor sempre com "take": antecipação, squash na cabeça, cara nova, acomoda.
- Pivôs no SVG: cabeça `300 400`, braço direito `416 468`, braço esquerdo `184 468`. Celular é parte do braço direito (`.phone`).

## 9. O que NUNCA pode mudar
1. Coque alto redondo com scrunchie lilás.
2. Franja lateral varrida e cabelo castanho chocolate.
3. Olhos grandes ovais escuros com brilho; sem nariz; bochechas rosadas.
4. Cardigã rosa sobre blusa creme + broche de coração lilás.
5. Contorno grosso vinho-escuro, cores chapadas, proporção chibi.
6. Corpo conectado (pescoço por baixo da cabeça e da gola).

## 10. O que pode mudar
Pose, gesto, expressão, ângulo, enquadramento, fundo e props (celular, sacola, produto, bebê no colo com
os braços envolvendo o bebê).

---

## Bloco de identidade travado (para geradores de imagem)

```
MARI: chibi flat 2D cartoon mom, oversized round head, short stubby body. Chocolate-brown hair (#5B3426) in a high round top bun with a lilac scrunchie (#A283BE), side-swept bangs. Big dark oval eyes with one white highlight, pink blush cheeks, tiny rose mouth, no nose. Peach skin (#F7D2BC). Rose cardigan (#D47C89) over cream V-neck top, small lilac heart pin. Thick dark wine outlines (#4A2333).
```

**Negativo:** `realistic, 3D, gradient shading, anime sparkle eyes, nose, loose hair, no bun, different hair color, glasses, logo, text, extra fingers, thin outlines, detached neck`

Dica: anexe um print da folha (`mari-folha.html`) como referência de personagem junto com o bloco.
