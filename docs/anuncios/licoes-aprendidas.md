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

## Checklist rápido antes de renderizar
- [ ] Nenhum elemento de uma cena aparece na cena seguinte (checar quadro a quadro em cada troca).
- [ ] Personagens em 2D, com o corpo inteiro conectado (cabeça, pescoço, tronco, braços e bebê).
- [ ] Todo texto dentro de botão ou pílula com respiro dos dois lados, sem corte.
- [ ] Vídeo visto de verdade no navegador do Arthur antes de entregar (regra do projeto).
