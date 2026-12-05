# Guia de motion: referência "LP Connect" (TikTok, +50 mil curtidas)

Arquivo da referência: `/mnt/project-files/anuncios/bebe/referencia-lp-connect.mp4`. São 40 s em 576×1024, a 30 fps. Os últimos 4 s são o encerramento padrão do TikTok e não fazem parte do anúncio.

Este guia foi feito a partir de quadros tirados a 4 e a 10 por segundo, mais a detecção de cortes do ffmpeg. O áudio não foi ouvido, então nada aqui fala de música ou locução. O objetivo é servir de contexto para os próximos anúncios do projeto: o que copiar é a **linguagem de movimento**, nunca as cores nem a marca deles.

---

## 1. A ideia em uma frase

Um anúncio feito só de texto cinético, em que **cada tela diz uma ideia curta**. Ícones de traço desfocados ilustram a palavra-chave e o fundo alterna entre escuro e claro a cada capítulo. Não há uma pessoa sequer: quem segura o olhar é o movimento constante.

## 2. Estrutura da história (beat a beat)

| Tempo | Fundo | Tela | Função na história |
|---|---|---|---|
| 0,0–3,0 | escuro | "Quanto você / **já gastou...**". Pontos de interrogação gigantes e desfocados entram pelos cantos, e um arco fino gira em volta do texto. | Gancho em forma de pergunta de dor (dinheiro) |
| 3,0–6,5 | escuro | "Pra ser ignorado / **no feed?**". O pill colorido cresce da esquerda, com um ícone de cadeado/pin acima e celulares de traço desfocados nos cantos. | Aprofunda a dor |
| 6,5–9,5 | **claro** | Um bonequinho ilustrado sobe desfocando. "Todo dia" entra palavra por palavra e o pill "+ Pessoas" pula embaixo. Depois, um painel colorido desce do topo com "Passam **HORAS**", empurrando tudo. | Virada: a oportunidade |
| 9,5–12,8 | escuro | Uma lista empilha: Restaurantes, Academias, Barbearias, Clínicas, Farmácias. Cada item novo empurra o anterior para cima, em faixas alternadas (cor/branco) com inclinação leve de ±2°. | "É para você": o público se reconhece |
| 12,8–14,3 | escuro | "Tempo parado", com a palavra "ATENÇÃO" fantasma (gigante e apagada) atrás, um relógio desfocado embaixo e o pill "olhar disponível". | Argumento |
| 14,3–16,0 | escuro | **Logo no meio do vídeo**: entra grande e assenta encolhendo, com leve desfoque. | A marca aparece cedo (aos 14 s), não só no fim |
| 16,0–18,3 | claro | "Sua marca / vista", com uma cápsula desenhada à mão (traço) ao lado de "vista". Depois soma "milhares de vezes", com um círculo à mão. | Benefício |
| 18,3–19,5 | claro + painel | Um **painel diagonal colorido sobe de baixo** com "Por **Mês**" gigante. | Ênfase com cor cheia |
| 19,5–21,5 | claro | Desfoque rápido (whip) para "Sem depender do / **Algoritmo**", com uma lupa varrendo e um sublinhado rabiscado. | Quebra de objeção |
| 21,5–25,0 | foto escura | O cabeçalho com o logo fica fixo sobre uma foto real desfocada: "**+100Mil** Visualizações mensais" com ícone de calendário. A foto troca por crossfade para "Nos principais / **Bairros de Belém**" com um pin. | Prova com número e local real |
| 25,0–29,8 | escuro | **Corrente de frases**: "Presença gera / **visibilidade**" → "Visibilidade gera / **Confiança**" → "Sua marca no / **Lugar certo**". A última palavra de uma frase vira a primeira da próxima. Megafone e foguete desfocados, arcos e uma seta rabiscada. | Ritmo de "argumento que se encaixa" |
| 29,8–31,1 | escuro | Ícones de pessoas se montam um a um em grupo: "Realmente / **Importa**". | Fecha o benefício |
| 31,1–32,5 | claro | "Não deixe / pra **Depois**", com relógios entrando em cima e embaixo, um risco e uma elipse desenhados à mão. A saída é um zoom-out com desfoque. | Urgência |
| 32,5–33,5 | escuro | "Fale com a gente / **no WhatsApp**", com ícone de telefone. | CTA |
| 33,5–36,0 | escuro | Logo final, parado e com respiro. | Assinatura |

**Ritmo:** cada tela dura de 1,3 a 3,5 s, com média perto de 2,3 s. Só há uns 7 cortes secos; o resto das trocas é feito por movimento (desfoque, arco, painel).

## 3. Vocabulário de movimento (o que repetir)

1. **Palavra por palavra com "fantasma".** Cada palavra nasce desfocada e cinza claro (uns 40% de opacidade) e em uns 0,15 s fica nítida e branca (ou preta, no fundo claro). Entra uma palavra a cada 0,15–0,25 s.
2. **Duas camadas de texto.** A linha de cima é menor e neutra (branca ou preta). A de baixo é a palavra-chave, maior e na cor de destaque, quase colada na de cima (entrelinha bem fechada, sobreposição leve).
3. **Pill que cresce da esquerda.** A faixa colorida abre em `scaleX` de 0 a 1 (origem à esquerda, uns 0,3 s, com overshoot leve) e o texto aparece dentro logo depois.
4. **Ícones de traço gigantes e desfocados** nas bordas, ilustrando a palavra (? → dúvida, relógio → tempo, celular → feed, foguete → crescer). Ficam entre 40% e 60% para fora do quadro, com desfoque de 4 a 8 px, e derivam devagar o tempo todo (rotação e translação). Nunca ficam parados.
5. **Arcos finos** (traço de 3 a 4 px na cor de destaque) que desenham e somem girando em volta do texto. Também servem de "ponte" entre telas: um arco atravessa o quadro e a próxima frase nasce onde ele passou.
6. **Rabiscos à mão** (círculo, sublinhado, seta, cápsula, risco), animados com `stroke-dashoffset` em uns 0,4 s. Eles marcam a palavra que importa.
7. **Saída rápida.** O texto encolhe de 100% para uns 85% e desfoca em 0,15–0,2 s, depois vêm 1 ou 2 quadros vazios e a próxima tela entra. Dá a sensação de "piscada" e mantém o ritmo.
8. **Lista que empilha.** Cada item novo entra embaixo e empurra o bloco para cima, em faixas alternadas de cor com inclinação de ±2°.
9. **Painel de cor cheia** (diagonal ou de cima para baixo) para a frase mais forte do trecho. É a única hora em que a cor de destaque ocupa a tela.
10. **Palavra fantasma gigante** atrás do texto principal (ex.: "ATENÇÃO"), na cor de destaque com 15–20% de opacidade.
11. **Corrente de frases**: a última palavra de uma frase vira a primeira da próxima ("visibilidade" → "Visibilidade gera..."). Isso conecta as telas pelo sentido e não só pelo movimento.
12. **Troca escuro ↔ claro** marca mudança de capítulo (dor → oportunidade → prova → urgência).
13. **Micro push constante.** Mesmo parado, o texto fica num zoom lento (de 100% para 103%) para nunca congelar.

## 4. Regras que fazem funcionar

- **Uma ideia por tela**, de 2 a 5 palavras. Nada de parágrafo.
- **A palavra-chave sempre na cor de destaque.** O olho lê só ela e já entende.
- **O movimento conecta as falas:** a saída de uma tela e a entrada da próxima se sobrepõem em uns 0,1 s, ou um elemento (arco, painel, ícone) atravessa a troca.
- **A marca aparece no meio** (por volta de 35% do vídeo) e no fim.
- **A prova tem número e lugar** ("+100 mil", "bairros de Belém").
- **O CTA é curto e diz o canal** ("no WhatsApp").
- Tem **duas cores e só**, mais o neutro. O destaque é usado com parcimônia: no pill, numa palavra ou num painel.

## 5. Como traduzimos para o 2R Promos Mamãe & Bebê

- **Paleta:** tinta escura `#2B1F2E`, creme `#FFF6EC`, rosa de destaque `#E0475B`, rosa claro `#F8C8D4`, e verde do WhatsApp `#1FAF5A` só no CTA. Não usar o amarelo e preto da referência.
- **Fonte:** Nunito 900 (arredondada, combina com bebê).
- **Ícones de traço do nosso universo:** mamadeira, chupeta, coração, carrinho de compras, etiqueta de preço, relógio, celular, ursinho.
- **Arco da história:** pergunta de dor (gasto com bebê) → preço cheio → "todo mês" → lista do que a mãe compra → logo 2R → "ofertas de mãe pra mãe" → prova com produtos reais e % de desconto → corrente "economia gera…" → "não deixe pra depois" → "entra no grupo, é grátis" → logo.
- **Prova:** produtos reais dos mais vendidos do Mercado Livre, com preço e % verificados no dia. Nunca inventar números de membros nem de vendas.
- **Primeira versão sem fala:** o texto carrega tudo. Locução e trilha entram depois.

## 6. Checklist para o próximo anúncio

- [ ] O gancho é uma pergunta de dor nos primeiros 3 s, já com movimento no quadro 0.
- [ ] Cada tela tem uma ideia e uma palavra na cor de destaque.
- [ ] Há ícones de traço desfocados derivando em toda tela.
- [ ] Toda troca tem uma ponte (arco, painel, desfoque ou corrente de palavra).
- [ ] O fundo alterna entre escuro e claro a cada capítulo.
- [ ] O logo aparece perto de 35% do vídeo e no fim.
- [ ] A prova tem número real e verificado.
- [ ] O CTA diz o canal e o "grátis".
- [ ] O texto fica dentro da área segura do Reels (mais ou menos de y 288 a y 1248 em 1080×1920), e nada importante fica abaixo de 1248 px.
