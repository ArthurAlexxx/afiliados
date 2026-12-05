# Portfólio de motion para anúncios (2R Promos)

Este é o arquivo de contexto para criar os nossos anúncios em vídeo. Cada ficha descreve um vídeo de referência que o Arthur escolheu: a história, as técnicas de animação, como uma cena se liga à próxima e como adaptar isso para o nosso projeto.

- **Vídeos originais:** `/mnt/project-files/anuncios/referencias/videos/` (de 01 a 05).
- **Como foram estudados:** por quadros tirados a 2, 4 e 10 por segundo. O áudio não foi ouvido, então nada aqui fala de música ou locução.
- **Regra de ouro:** copiar a linguagem de movimento, **nunca** as cores, as marcas, as personagens ou os textos deles.

## Índice

| # | Referência | Duração | Estilo em uma linha | Melhor uso no 2R |
|---|---|---|---|---|
| 01 | LP Connect (agência de painéis) | 36 s + encerramento | Texto cinético em escuro/claro, ícones de traço desfocados, rabiscos à mão | Anúncio principal de "entra no grupo" ([guia detalhado](guia-motion-referencia-lp-connect.md)) |
| 02 | mpz criativo (criador de motion) | 22 s + encerramento | Branco minimalista, verde de destaque, objetos 3D e prints de prova social | Anúncio "bastidor" ou de prova (comentários, números) |
| 03 | refined.motion (bento de widgets) | 18 s + logo | Grade "bento" de widgets em perspectiva 3D, com câmera passeando e dados animando | "Painel da economia da mãe": preço, % e economia em widgets |
| 04 | vfxmocloud (persona Amanda) | 43 s + encerramento | Cartão inclinado em 3D numa cena escura, personagem ilustrada e história problema → caos → solução | História de persona ("Essa é a Ana, mãe do Theo") |
| 05 | Criativo de anúncios (monocromático) | 37 s + encerramento | Tipografia em branco e cinza com wipes circulares, eco de texto, cursor clicando e letra fantasma | Ganchos rápidos e variações de A/B |

---

## Ficha 01: LP Connect, texto cinético escuro/claro

O guia completo, com tabela beat a beat, vocabulário de movimento e checklist, está em [guia-motion-referencia-lp-connect.md](guia-motion-referencia-lp-connect.md). Há uma segunda leitura, feita no PC do Arthur, no repositório em `docs/anuncios/referencia-motion-cartao-central.md`.

**Em resumo:**
- Uma ideia a cada 1,5–3,5 s, sempre em duas camadas: a linha neutra menor e a palavra-chave grande na cor de destaque.
- Palavra por palavra com "fantasma": cada palavra nasce desfocada e apagada e fica nítida em uns 0,15 s.
- Pill que cresce da esquerda, painel de cor cheia na frase mais forte e lista que empilha em faixas inclinadas.
- Ícones de traço gigantes e desfocados derivando nas bordas, ilustrando a palavra.
- Arcos finos como "cola" das transições e rabiscos à mão para marcar a palavra.
- Saída rápida (encolhe e desfoca em 0,2 s). O fundo escuro ↔ claro marca o capítulo.
- Corrente de frases ("Presença gera visibilidade" → "Visibilidade gera confiança").
- Logo aos ~35% do vídeo e no fim. A prova tem número real e local.

---

## Ficha 02: mpz criativo, minimalismo branco com prova social

**História:** "eu vou fazer motion design… vocês vão escolher" → mostra um comentário real com 116 mil curtidas, como prova → "isso pq como agradecimento" → categorias (idiomas, comidas, carros) → bastidor da edição ("celular pipocando") → assinatura do criador.

**Técnicas:**
1. **Fundo branco quase vazio**, com uma cor de destaque só (verde) e manchas de luz desfocadas (glows) nos cantos que pulsam devagar.
2. **Formas soltas** (cruz "+", check, traço curvo) que entram girando e saem desfocando. Elas preenchem o vazio sem competir com o texto.
3. **Texto pequeno e leve**, com a segunda palavra em destaque ("motion **design**"), e palavras fantasma que somem por desfoque.
4. **Círculos e linhas desenhados à mão** em volta da palavra, com um ícone de check que aparece no fim do traço.
5. **Prova social real:** um print de comentário do TikTok (com curtidas e respostas) desliza em leve 3D, desfocado nas bordas.
6. **Contador com régua:** "12k" entre duas setas de medida que se abrem.
7. **Palavra + objeto:** cada categoria aparece com um objeto real recortado entrando junto (comida, carro 3D andando pela tela).
8. **Bastidor:** a interface de um editor (timeline, botões) aparece como "prova de trabalho".
9. **Mascote de traço** (só olhos e boca) no fim, para dar personalidade.

**Como liga uma cena à outra:** o objeto ou a forma da cena anterior sai pelo mesmo lado por onde a próxima entra. O fundo branco nunca muda, então a continuidade fica no espaço vazio.

**Aplicação no 2R:**
- Anúncio "**as mães escolheram**": print de comentários e reações reais do grupo, que só podem ser usados com autorização e sem nomes.
- Categorias com objeto recortado: fralda, mamadeira, brinquedo.
- Um contador de economia com régua.
- Paleta creme com rosa e glows rosa-claro.

---

## Ficha 03: refined.motion, bento de widgets em 3D

**História:** quadradinhos soltos se juntam e formam uma grade "bento". A câmera passeia por cada widget: atividade diária (calendário com bolinhas), bateria a 57%, relógio, carro carregando de 0 a 100% com foto, mapa com rota, chamada e próximo voo. Termina com zoom-out mostrando o painel inteiro e o logo.

**Técnicas:**
1. **Montagem do bento:** blocos brancos e pretos crescem em `scale` com overshoot, um após o outro, até preencher a grade.
2. **Perspectiva 3D leve** (rotateX/rotateY de uns 10–15°) e **câmera que desliza** de widget em widget com ease suave (`power2.inOut`), com um pouco de desfoque de movimento nas bordas.
3. **Dados que animam:** bolinhas do calendário enchendo em sequência, barras de % subindo, ponteiros de relógio girando, rota do mapa sendo desenhada (`stroke-dashoffset`) e barra de progresso de 0 a 100% com o número contando.
4. **Foto real dentro do card** (o carro): a foto entra deslizando enquanto o card ganha cor (verde) atrás.
5. **Contraste de material:** cards brancos foscos e cards pretos, com sombra macia e cantos bem arredondados (estilo widget de celular).
6. **Final em plano geral:** um zoom-out revela o painel completo. É a "foto de produto" do sistema.

**Como liga uma cena à outra:** não há cortes. É uma câmera contínua sobre um único espaço, e cada widget é uma "cena". Para mudar de assunto, basta mover a câmera.

**Aplicação no 2R:** o "**Painel da economia da mãe**", com estes widgets:
- Fralda Huggies (foto, de/por e barra de -26% enchendo).
- Shampoo (-50%).
- Contador "você economizou R$ 97,05".
- Calendário "ofertas todo dia", com as bolinhas acendendo.
- Card do grupo do WhatsApp com "Entrar".
- Fecha em zoom-out com o logo 2R.

---

## Ficha 04: vfxmocloud, persona ilustrada e problema → solução

**História:**
1. "Essa é a **Amanda**", uma personagem ilustrada com tablet.
2. "Locação para **Festas**", o negócio dela.
3. Uma tela laranja cheia com "**Tudo em**…", o problema: tudo anotado em lugares diferentes.
4. Agenda, celular com WhatsApp e post-its se acumulando (o caos).
5. "Quanto + o **Negócio**" cresce (gráfico subindo), mais trabalho.
6. Amanda pensativa, com ícones de problema estourando em volta da cabeça (calendário, caixa, relógio, alertas).
7. "Pra acabar com essa **BAGUNÇA**", e aparece o sistema num notebook, com módulos (Financeiro, Clientes, Contratos) conectados por linhas.
8. "Tudo organizado em **UM SÓ LUGAR**".

**Técnicas:**
1. **Cartão inclinado em 3D** flutuando numa cena real escura (persianas, mesa). O vídeo inteiro acontece dentro desse "pôster", que balança de leve.
2. **Personagem ilustrada flat** (traço preto e cor de marca) que reaparece em várias cenas com poses diferentes. É ela que dá continuidade emocional.
3. **Tela de cor cheia** (laranja) para a frase de virada.
4. **Acúmulo de objetos:** os itens entram um a um, se sobrepondo (post-its girando), para mostrar o caos visualmente.
5. **Ícones de problema em órbita** em volta da cabeça da personagem, com um "!" vermelho em cada um, aparecendo em sequência.
6. **Solução organizada:** a interface entra no notebook e os módulos saem dela ligados por linhas que se desenham. Ou seja, o caos vira ordem.
7. Tipografia em duas camadas: a linha pequena escura e a palavra grande na cor de destaque.

**Como liga uma cena à outra:** a personagem é o fio condutor. Quando ela não está, um objeto da cena anterior (o celular, a agenda) continua na próxima.

**Aplicação no 2R:**
- "Essa é a **Ana**, mãe do Theo" (uma personagem fictícia, ilustrada, claramente não uma pessoa real).
- Problemas em órbita: fralda acabando, preço alto, falta de tempo, mil sites abertos.
- "Pra acabar com essa **correria**" → o celular com o grupo 2R e as ofertas chegando organizadas.
- "Todas as ofertas de bebê em **UM SÓ LUGAR**".
- Ótimo para um anúncio de 30–40 s com locução.

---

## Ficha 05: criativo monocromático, transições e eco de texto

**História:**
1. "Tá **precisando**" → "de um anúncio que realmente chame **atenção**?" (gancho).
2. "Então você chegou ao **Lugar certo**".
3. "Eu crio anúncios com visual **profissional**, edição **dinâmica**, e de alta qualidade".
4. "pra fazer as pessoas **pararem**".
5. "Cada projeto" é feito para a marca (exemplo de um cliente).
6. "Pra destacar sua **MARCA**", "transmitir mais **Autoridade**", "**AUMENTAR** o impacto da sua mensagem".
7. Efeitos sonoros (toggle) e assinatura.

**Técnicas:**
1. **Monocromático** (branco, cinzas e preto), com uma cor só em detalhes (vermelho no pontilhado e no sublinhado).
2. **Pill inclinado** com a palavra-chave ("precisando") e **cursor de mão** que clica no texto como se fosse um botão.
3. **Caixa pontilhada** em volta da frase (estilo seleção de editor) e **sublinhado à mão** em vermelho.
4. **Wipe circular:** um círculo cresce do centro e vira o novo fundo (preto ou cinza). Há anéis concêntricos em volta da frase "Lugar certo".
5. **Flash de tons:** branco → cinza → preto em cortes rápidos de 2–3 quadros, para marcar o ritmo.
6. **Eco de texto:** a palavra se repete empilhada e cada vez mais apagada ("profissional, profissional, profissional"), com um balão de fala.
7. **Letra fantasma gigante** atrás da palavra ("E" enorme atrás de "AUMENTAR"), dentro de círculos.
8. **Máscara de texto:** "mensagem" revelada por uma faixa que passa.
9. **Celular em 3D girando** para mostrar um exemplo, e um **card que enche de cor** com o projeto do cliente.
10. **Arco girando** em volta de "sua MARCA" e emoji 3D (mão apontando) como acento.
11. **UI de toggle** ("Efeitos sonoros") ligando, como fechamento divertido.

**Como liga uma cena à outra:** um círculo que cresce, um flash de tom ou o cursor que "clica" e abre a próxima tela. Quase toda troca tem um gesto de interface.

**Aplicação no 2R:**
- Ganchos de 3 s para teste A/B: "Tá **pagando caro** em fralda?" com o cursor clicando em "pagando caro", e um wipe circular para "Então você chegou ao **grupo certo**".
- Eco em "**grátis**, grátis, grátis".
- Letra fantasma "%" atrás do desconto.

---

## Padrões que se repetem nas 5 (o "DNA" dos anúncios que performam)

1. **Gancho em pergunta de dor** nos 3 primeiros segundos, já com movimento no quadro 0.
2. **Uma ideia por tela** e **palavra-chave na cor de destaque**.
3. **Nada fica parado:** sempre há algo entrando, derivando ou fazendo zoom lento.
4. **Toda troca tem uma ponte**: arco, círculo, painel, objeto ou personagem que continua na próxima cena.
5. **Duas cores e um neutro**, com o destaque usado com parcimônia.
6. **Prova concreta no meio** (número, print ou exemplo real).
7. **Marca no meio e no fim.**
8. **CTA curto, dizendo o canal.**

## Paleta e tipografia do 2R para aplicar

- Mamãe & Bebê: tinta `#2B1F2E`, creme `#FFF6EC`, rosa `#E0475B`, rosa claro `#F8C8D4`. Verde do WhatsApp `#1FAF5A` só no CTA.
- Fonte: Nunito 900 nos títulos e Nunito 700 no texto de apoio.
- Ícones de traço: mamadeira, chupeta, coração, carrinho, etiqueta, relógio, celular, ursinho.

## Vídeos já feitos com este portfólio

- `anuncios/bebe/motion-a/`: o primeiro vídeo no estilo da Ficha 01 (sem fala).

## Leituras complementares

No repositório, em `docs/anuncios/`, estão também:
- `referencia-motion-cartao-central.md`: a leitura da Ficha 01, com curvas de animação e durações para recriar em código.
- `referencias-motion-lote-2.md`: a linha do tempo de cada vídeo das Fichas 02 a 05. Traz ideias extras, como a caixa de comentário digitando "QUERO" e ícones literais atrás da palavra (cofrinho para economia, sininho para aviso).

---

## Revisão quadro a quadro (5 quadros/s): o que a primeira versão não pegou

O vídeo motion-a ficou repetitivo: todas as telas eram texto + pill, seguidas de uma saída com desfoque. Quadro a quadro, as referências fazem outra coisa:

1. **Cada cena tem um "dispositivo visual" diferente.** Não é sempre texto: tem personagem (04), grade de widgets (03), celular girando em 3D (05), círculo com anéis (05), gravata atrás de "autoridade" (05), prédio crescendo dentro do celular (05), print de comentário (02), contador com régua (02). A regra prática: **nunca repetir o mesmo dispositivo em duas cenas seguidas.**
2. **A transição é uma metamorfose, não um corte.** Na 05, o pill clicado pelo cursor vira um círculo. O círculo cresce e vira a cena seguinte ("Lugar certo" com anéis). O contorno do celular vira um card que enche de cor com a marca, e o card azul vira "Você produz". O mesmo objeto atravessa a troca e muda de função.
3. **A câmera se move num espaço contínuo** (03). Os widgets ficam todos no mesmo plano e a câmera desliza de um para o outro com zoom, sem nenhum corte. Quando muda o assunto, a câmera vai para outro widget.
4. **A cena se constrói por acúmulo** (04). A personagem fica parada e os elementos vão chegando um a um, a cada 0,4 s (agenda → celular → post-its → seta; depois ícones de problema com "!" em volta da cabeça). Uma cena dura de 2 a 4 s, mas a cada meio segundo entra algo novo.
5. **Mergulhar dentro do objeto.** A câmera entra na tela do celular, e o conteúdo da tela vira o mundo da próxima cena. Depois sai e o celular volta a ser visto de fora.
6. **Digitação com sublinhado** (05): o texto é digitado letra a letra enquanto uma linha fina cresce embaixo. O texto pode ser digitado numa caixa de comentário (02).
7. **Flash tonal** (05): o fundo pisca em 2 ou 3 tons (preto → cinza → claro) em 0,15 s cada, com a palavra no meio. Isso marca a virada sem precisar de corte.
8. **Ícone literal gigante atrás da palavra** (05): gravata atrás de "autoridade", letra "E" atrás de "AUMENTAR". No nosso caso: cofrinho atrás de "economia", sininho atrás de "aviso", etiqueta atrás de "preço".
9. **Cursor e interface:** a mão clica no pill, a caixa pontilhada seleciona a frase e o toggle liga. Esses gestos de UI dão ação a cada tela.
10. **Ritmo:** as cenas da 03 e da 04 duram mais (de 2,5 a 4 s) e são ricas por dentro. A 05 é rápida (de 0,8 a 1,5 s), mas cada tela tem um truque visual diferente. Nenhuma das cinco repete o mesmo truque seguido.

### Receita para o próximo vídeo do 2R

**gancho com cursor clicando** (05) → **o pill vira um círculo que engole a tela** → **número em anéis** (05) → **persona Ana com problemas brotando em volta** (04) → **flash tonal** "pra acabar com isso" (05) → **celular girando em 3D, que enche de rosa com o logo** (05) → **mergulho na tela: bento de ofertas com a câmera passeando** (03) → **sai do bento e a caixa de comentário digita "QUERO"** (02) → **cursor toca "Entrar no grupo"** → **logo**.

---

## Lições do Arthur (revisão do vídeo motion v2, 05/12)

Regras fixas para os próximos vídeos:

1. **Sem rastro da cena anterior.** Quando um círculo ou wipe cobre a tela, a cena de baixo tem que sumir no mesmo quadro em que o wipe termina. Se a cena antiga continua visível por alguns quadros sobre o fundo novo, parece um bug. Conferir no snapshot o quadro exato da troca, e o seguinte.
2. **Personagens sempre em 2D**, no estilo da referência do Arthur: contorno escuro grosso (#2B1F2E), cores chapadas, cabeça grande (proporção chibi), olhos grandes com brilho branco e bochecha rosada. A anatomia precisa estar conectada: cabeça → pescoço → tronco → braços → mãos, e os braços abraçam o que a personagem segura (o bebê fica no colo, não solto). Revisar a personagem em zoom antes de animar.
3. **Texto dentro de botão com folga.** Deixar no mínimo 40 px de margem de cada lado. Se o texto não couber, diminuir a fonte ou alargar o botão. Nunca deixar a palavra encostada na borda (o "QUERO ENTRAR" ficou apertado).
4. O que funcionou e deve continuar: uma cena com um recurso diferente a cada vez, metamorfose entre as cenas (barra → card, carimbo → círculo, anéis → cabeça, bolha → botão), câmera passeando pelo bento e contadores de preço.

### Conferência no Chrome (05/12, 03:30)

- **02 (mpz criativo):** fundo branco com brilho verde desfocado. As palavras entram em alturas diferentes ("Isso pq" e "como" mais acima), como uma escada. Uma linha verde vira seta e conduz o olho para a próxima frase, e um carro 3D branco entra pelo canto. Para levar adiante: palavras em escada, e uma linha que "puxa" a próxima cena.
- **03 (refined.motion):** a câmera começa colada num widget (calendário), sobe para o card do carro com a barra de carga enchendo e termina abrindo o plano para mostrar o painel inteiro. O motion v2 do 2R usa a mesma lógica no bento de ofertas.
- **Motion v2 do 2R tocado no Chrome:** troca de cena limpa, Ana 2D conectada, celular, bento e botão final conferidos na tela.

## Marca oficial (05/12)

A logo oficial do **2R Promos Mamãe & Bebê** é a ilustração da mãe com o bebê no colo (rosa e lilás) com "2R Promos" embaixo. O arquivo está em `/mnt/project-files/anuncios/marca/logo-2r-mamae-bebe.png`. Ela vale para todo anúncio, vídeo, foto do grupo e marca d'água do grupo de bebê, no lugar da logo antiga. Usar em card quadrado com cantos arredondados, nunca cortada em círculo, porque o círculo corta o texto.

## Voz da narração (05/12, comparação do Arthur)

- **ElevenLabs (Bea, eleven_v4) ganhou do VoiceStudio.** Ela mantém o contexto entre as frases e a fala soa contínua. No VoiceStudio, cada frase sai isolada e "trava" no fim, como se a narração parasse entre uma fala e outra.
- Por isso a voz padrão dos anúncios é a do ElevenLabs. O VoiceStudio fica só para testes rápidos e gratuitos.
- Para manter a fala contínua, gerar a narração como **uma take só**, com o roteiro inteiro, e cortar ou posicionar pelos tempos das palavras. Gerar fala por fala quebra a entonação.

## Personagens e efeitos sonoros (05/12)

- **Personagens novos seguem o esquema da Mari e do Léo:**
  - Character Bible com os traços travados e o bloco de identidade (`docs/anuncios/personagens/`).
  - Estilo chibi flat 2D, com contorno vinho grosso e as cores da logo oficial.
  - Um SVG único, com o pescoço por baixo da cabeça e da gola e os braços nascendo atrás do tronco.
  - Expressões em camadas trocadas por opacidade. Toda troca de humor vira uma take: antecipação, squash, cara nova e acomoda.
  - A **Mari** é a mãe oficial dos vídeos do grupo de bebê. Usar o SVG dela, sem redesenhar.
- **Efeitos sonoros em todo vídeo, bem baixos:**
  - Pops, ding, whoosh, click, tique de digitação e thud do carimbo, sempre na ação visível.
  - Gerados por código (`gerar-sfx.py`) e mixados uns 14 dB abaixo da voz, para nunca competir com a narração.
  - Mix final perto de -15 LUFS.
- **Personagem entra inteiro.** A entrada é sempre do personagem completo, numa peça só: escala com origem nos pés, opacidade e um leve overshoot. Nunca a cabeça primeiro e o corpo depois, porque isso abre um vão entre as partes.
