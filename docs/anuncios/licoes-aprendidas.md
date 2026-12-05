# Lições aprendidas nos vídeos de anúncio (checklist obrigatório)

Anotações do Arthur sobre os vídeos já feitos. **Antes de renderizar qualquer vídeo novo, conferir cada item desta lista.**
Imagens de cada problema em [img/licoes/](img/licoes/).

---

## 2026-12-05: vídeo motion bebê v2 (feedback do Arthur: "ficou muito foda, mas...")

O que funcionou: o vídeo ficou bom e o ritmo melhorou. As correções abaixo valem para todos os próximos.

### 1. "Fantasma" do quadro anterior na troca de tela
- **O que aconteceu:** na cena dos 3 cards de produto (fralda Huggies R$ 197,75 com o carimbo "PREÇO CHEIO", shampoo R$ 62,99 e lenço R$ 39,23), quando o vídeo troca para a tela seguinte (fundo escuro, órbita "só o básico do mês R$ 238,44"), **os 3 cards continuam aparecendo por alguns quadros já em cima do fundo novo**, e só depois a tela nova carrega.
  - Antes, no fundo creme: [cards-fantasma-antes.png](img/licoes/cards-fantasma-antes.png)
  - Erro, os mesmos cards sobre o fundo escuro novo: [cards-fantasma-depois.png](img/licoes/cards-fantasma-depois.png)
  - Tela que deveria entrar limpa: [orbita-total.png](img/licoes/orbita-total.png)
- **Causa provável:** a cena anterior não foi escondida/removida no fim da sua janela de tempo (falta `opacity:0`/`visibility:hidden` ou um `data-end`), ou a troca de fundo acontece antes da saída dos elementos. Também pode ser uma imagem/print usada como "transição" com o frame antigo.
- **Regra:** toda cena precisa **sair por completo antes (ou exatamente quando) o fundo novo aparecer**. Saída explícita (encolher + fade em 0,2-0,3 s) e depois o elemento fica oculto. Nunca deixar elementos de uma cena "vazarem" para a outra.
- **Como checar:** antes de entregar, extrair os quadros de cada troca de cena (`ffmpeg -ss <t-0,3> -t 0,6 -vf fps=30`) e olhar quadro a quadro se sobra algo da cena anterior.

### 2. Personagens: estilo 2D e anatomia conectada
- **O que aconteceu:** a "Ana" ficou com a **cabeça solta e o pescoço desconectado do corpo e do bebê** (a cabeça flutua acima, separada do sling com o bebê). Ver [ana-pescoco.png](img/licoes/ana-pescoco.png).
- **Regra do projeto:** **os nossos personagens são sempre em estilo 2D**, conforme a referência que o Arthur mandou: [personagem-ref-2d.png](img/licoes/personagem-ref-2d.png) (personagem 2D chapado, cabelo loiro, blusa roxa). O Arthur vai mandar mais referências; somar aqui.
- **Checklist do personagem:**
  - Cabeça, pescoço, ombros, braços e corpo **formam uma peça só**: o pescoço sai do tronco, sem buraco nem "cabeça flutuando".
  - Se segura um bebê, os **braços envolvem o bebê** e o bebê fica encostado no corpo dela (sling ou colo), nunca como objeto separado.
  - Personagem construído como um único SVG (ou grupo) com as partes sobrepostas (pescoço por baixo da cabeça e da gola), e animado como grupo: nada de animar cabeça e corpo com deslocamentos diferentes que abram espaço entre eles.
  - Proporções consistentes de uma cena para a outra (mesmo tamanho de cabeça, mesmas cores de pele, cabelo e roupa).
  - Conferir o personagem num quadro parado ampliado antes de renderizar.

### 3. Texto apertado dentro de botões
- **O que aconteceu:** no botão "QUERO ENTRAR", o texto ficou **encostado nas bordas e cortado** ("QUERO ENTRAR" sem respiro). Ver [botao-apertado.png](img/licoes/botao-apertado.png).
- **Regra:** botão com **padding mínimo de 0,6× a altura da fonte nas laterais e 0,35× em cima e embaixo**. A largura do botão vem do texto (`width: auto` / `inline-flex`), nunca fixa. Se não couber, reduzir a fonte ou quebrar em 2 linhas, nunca deixar o texto passar da borda.
- **Como checar:** conferir no quadro parado de cada botão e pílula se há respiro visível dos dois lados do texto.

---

## 2026-12-05 06:22: vídeo motion bebê v2 corrigido (commit 29c8c9d), aprovado
- **Feedback do Arthur:** "Cara, ficou muito foda."
- **O que tinha nessa versão (manter como padrão):** troca de cena sem rastro, Ana em 2D com o corpo conectado, botão com folga no texto, e a linguagem de motion do portfólio (cartões, órbita de produtos com o total "só o básico do mês", card com o carimbo "PREÇO CHEIO").
- **Regra:** esta versão é a **referência de qualidade mínima** para os próximos anúncios do nicho bebê.

---

## 2026-12-05 07:01: narração, ElevenLabs × VoiceStudio (feedback do Arthur)
- **Comparação:** as mesmas 12 falas do motion v2 foram geradas no VoiceStudio (OmniVoice, `voz/linhas/`) e no ElevenLabs (voz Bea, eleven_v4, `voz/eleven/`).
- **Feedback do Arthur:** "A versão do Eleven Labs é muito melhor porque ela continua o contexto." A do VoiceStudio diz "Fralda tá cara?", trava, depois diz a frase da prateleira e para de novo: não tem fala contínua.
- **Regra:**
  - **A voz padrão dos anúncios é o ElevenLabs** (voz Bea `cabLxBh81HurPAAJfEHo`, modelo eleven_v4). O VoiceStudio fica só como reserva ou rascunho.
  - **A narração deve soar como uma fala contínua**, com entonação que liga uma frase à outra. De preferência, gerar o roteiro inteiro numa **take única** e cortar ou posicionar as falas pelos tempos, em vez de gerar fala por fala isolada. Se for preciso gerar em partes, ouvir a emenda e garantir que não haja "trava" nem tom de fim de frase no meio da história.
  - A versão ElevenLabs saiu com volume médio mais baixo (-25,6 dB contra -18,2 dB): **normalizar o volume da voz** antes do render final.
- **Como checar:** ouvir o vídeo inteiro de uma vez e conferir se a narração flui como uma pessoa contando a história, sem pausas mortas entre as cenas.

---

## 2026-12-05 07:22: entrada da personagem em partes (feedback do Arthur)
- **O que aconteceu:** na animação de entrada da personagem (Mari/Ana), a cabeça aparece primeiro e o corpo vem depois. Durante a entrada fica um **vão imenso** entre a cabeça e o corpo com o bebê no sling. Ver [personagem-entrada-separada.png](img/licoes/personagem-entrada-separada.png).
- **Causa provável:** a cabeça e o corpo são animados como elementos separados, com atrasos (stagger) ou deslocamentos diferentes. A cabeça "cai" no lugar antes do tronco chegar.
- **Regra:** **a personagem aparece sempre inteira, de uma vez**, como um bloco só: cabeça, pescoço, tronco, braços e bebê juntos. A entrada (escala, fade, deslize ou pop) é aplicada ao **grupo inteiro**, nunca às partes com tempos diferentes. Animações internas, como piscar, balançar a cabeça ou acenar, só começam **depois** que a personagem já está completa na tela, e com amplitude pequena o bastante para nunca abrir espaço entre as partes.
- **Como checar:** extrair os quadros da entrada da personagem (`ffmpeg -ss <t> -t 0,8 -vf fps=30`) e conferir em cada quadro que o corpo está conectado à cabeça. Isso complementa o item 2 de "Personagens: estilo 2D e anatomia conectada".

---

## 2026-12-05 07:45: legenda alta demais na versão Reels (feedback do Arthur)
- **O que aconteceu:** a versão de feed (4:5, `bebe-motion-b-feed`) ficou boa. Na versão Reels (9:16, 1080×1920, `bebe-motion-b-eleven`) a legenda ficou **muito para cima**: `#caps` começa em `top: 1270px`, mais ou menos 66% da altura, e disputa espaço com o conteúdo do meio da tela.
- **Regra:** no 9:16, a legenda fica no **terço de baixo, mas dentro da área segura do Reels/Stories**. A faixa de baixo é coberta pela interface (legenda do post, botões, CTA "Saiba mais"), e a lateral direita tem os ícones de curtir, comentar e compartilhar.
  - Posição de referência em 1080×1920: o centro da legenda fica **entre y ≈ 1380 e 1480 px** (72–77% da altura). Nada abaixo de **y ≈ 1560 px**, e margem de ~120 px à direita.
  - Posicione a legenda por formato: cada formato (9:16, 4:5, 1:1) tem o seu valor, sem copiar o `top` de um para o outro.
- **Como checar:** abrir um quadro de cada formato com a moldura da área segura do Reels por cima (ou um print real do Reels) e conferir se a legenda fica baixa, legível e fora da interface.

---

## Checklist rápido antes de renderizar
- [ ] Nenhum elemento de uma cena aparece na cena seguinte (checar quadro a quadro em cada troca).
- [ ] Personagens em 2D, com o corpo inteiro conectado (cabeça, pescoço, tronco, braços e bebê).
- [ ] Personagem entra inteira, como um bloco só: nenhum quadro da entrada mostra a cabeça separada do corpo.
- [ ] Legenda posicionada para cada formato. No Reels (9:16), no terço de baixo dentro da área segura (centro em y ≈ 1380–1480 px), e não no meio da tela.
- [ ] Todo texto dentro de botão ou pílula com respiro dos dois lados, sem corte.
- [ ] Narração no ElevenLabs (Bea, eleven_v4), contínua e sem travas entre as falas, com volume normalizado.
- [ ] Vídeo visto de verdade no navegador do Arthur antes de entregar (regra do projeto).
