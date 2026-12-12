# Lições dos vídeos virais do Instagram (Achadinhos 2R · Mamãe & Bebê)

Arquivo vivo: cada vídeo revisado pelo Arthur acrescenta lições aqui. Ler antes de começar o próximo.

## Vídeo teste 1 — "Ela pediu pro marido comprar fralda" (05/12)

**O que funcionou (manter):**
- História de casal com escalada em 3 tentativas (Fórmula 3 + escalada da Fórmula 1), terminando no grupo como solução.
- Efeitos sonoros em toda ação visível (pop, carimbo, tique, whoosh, ding), gerados por código.
- Personagens 2D no estilo da Mari, com expressões em camadas e "take" nas trocas de humor.

**O que mudar (regras daqui pra frente):**
1. **Sempre dois formatos:** Reels 9:16 (1080×1920) e feed 4:5 (1080×1350). Montar tudo num palco e gerar os dois a partir da mesma fonte.
2. **Pouca coisa na tela ao mesmo tempo.** No máximo a legenda + um destaque por vez. Etiqueta, carimbo e X entram um de cada vez, e o anterior sai antes do próximo entrar. Usar o espaço livre da tela; nada amontoado em cima dos personagens.
3. **Mais cenas em lugares diferentes**, mesmo em 30 s: sala, rua, mercado, caixa, celular, placar. Trocar de lugar a cada 3–5 s, de preferência com a câmera andando junto com o personagem (passagem contínua) ou com um wipe limpo.
4. **Storytelling com o erro claro:** cada tentativa é um erro que o grupo resolveria. Usar "mas" e nomear o erro ("mas pagou R$ 197… erro número dois"), para o preço cheio soar como erro, não como conquista.
5. Placar fixo ("TENTATIVA 1/3") não fica parado na tela o tempo todo: vira um cartão de capítulo que entra e sai.

## Sobre fps
- O Instagram aceita de 23 a 60 fps. Renderizar a entrega em 60 fps; 120 fps só como cópia master, se pedirem.

## Lições da v3 (feedback do Arthur)
- **Pés no chão sempre.** Conferir em cada cenário se o solado encosta na linha do chão e pôr uma sombra oval de contato embaixo de cada personagem (fora do grupo que balança, pra sombra não pular junto).
- **Telas de app têm que ser fiéis ao real.** WhatsApp com cabeçalho verde, fundo bege, balão com rabicho, nome do remetente, hora, tiques, espaço livre antes da barra "Mensagem" e botão do microfone. Nada grudado na barra de digitação.
- **(Substituída em 08/12: o vídeo não tem mais tela final de chamada; ver formato-video-diario.md.)** **Tela final sem texto repetido.** Se a narração e a legenda já dizem "comenta GRUPO" e "marca o pai", a tela mostra só o essencial (logo + caixa de comentário digitando GRUPO + personagem). Nada de repetir a fala em texto fixo.

## Lições da prévia "3 da manhã" (Arthur, 06/12)
- **Cada cena mostra exatamente o que a fala diz.** Se a fala diz "liga o secador", o secador aparece ligado na mão; "bebê no colo", o bebê está no colo; "dorme agarrado no ursinho", o ursinho está lá. Ao escrever o roteiro, só pôr na fala o que o motor consegue desenhar (ou pedir em `motor/pedidos.md` antes).
- **Troca de cena: corte seco com leve zoom (ou fade rápido).** Nada de slide lateral.

## Regra nova do Arthur (08/12): gancho direto em quem assiste + trocadilho no fim
Vale para os próximos roteiros (primeiro vídeo: "Você tá grávida", 09/12 12:00).
1. **O gancho fala direto com quem assiste**, como se o vídeo tivesse escolhido a pessoa: "Você tá grávida de 8 meses. Sim, você mesma que tá vendo esse vídeo.",
   "Você vai ser mãe pela primeira vez esse ano.", "Você acabou de descobrir que vai ser pai, por esse vídeo." A pessoa reage nos comentários ("eu não, Deus me livre"), e isso engaja.
   Nunca um objeto narrando ("eu sou a fralda...").
2. **O grupo entra no meio** (a amiga manda o link), nunca como a peça principal.
3. **O fim tem um trocadilho engraçado que volta ao gancho**, antes da chamada: "Pronto: o enxoval tá resolvido. Agora só falta contar pro seu marido que você tá grávida. Ah, ele não sabia?"
   ou "Agora só falta o mais fácil… parir." Tem que lembrar o começo e dar vontade de comentar.
4. **Câmera viva:** vários takes com close no rosto (gancho com a mãe desesperada, marido em choque no fim), planos que abrem, cortes secos entre os takes,
   e interação entre a mãe, o marido e a amiga, com muitas expressões diferentes. No motor: campo `camera` da cena (ver `motor/README.md`).
   Texto que precisa ser lido em cena com close vai na legenda (fica fora do zoom), não em `titulo`/`selo`.
5. **Efeitos sonoros bem baixinhos**, só como detalhe: `"volume_sfx": 0.22` no registro.

## Regra do Arthur (08/12, noite): o gancho é um baque, não uma futilidade
- Recusado: "Você não resiste a uma placa de 50% de desconto. Sim, você mesma." É fútil e não mexe com ninguém.
- O gancho tem que dar uma "patada de realidade" em tom de humor: uma afirmação forte sobre a vida de quem assiste, que ela pode ou não estar vivendo.
  Exemplos: "Você tá grávida. Sim, você mesma.", "Você vai ter gêmeos.", "Seu bebê nasce essa semana.", "Você acabou de descobrir que vai ser pai, por esse vídeo."
- O resto da história tem que ser coerente com o gancho (erro de 08/12: "grávida de 8 meses" + "o marido não sabia" não fecha).
- O trocadilho do fim volta ao baque do gancho (ex.: gêmeos → "bebê não vem com promoção de leve dois… ah, o seu veio").

## Legenda do post (Arthur, 08/12)
- A legenda sai em blocos separados por **linha em branco**: frase de gancho, depois o corpo com a chamada, depois as hashtags. Nunca tudo grudado.
- No registro, `legenda_post` usa `\n\n` entre os blocos.

## Duração (Arthur, 08/12)
- Os vídeos ficam por volta de **40 s** (com a voz do Marcio). No roteiro, isso dá cerca de 100 a 110 palavras, incluindo a chamada.
  A prévia sem voz sai uns 15% mais longa que o final, porque o motor estima a fala devagar.
- O grupo não tem tela própria: passa de leve no meio (notificação, celular de alguém) e volta no fim.

## Grupo só no final (Arthur, 08/12, noite) · substitui "grupo no meio"
- O grupo Achadinhos **sai do meio do roteiro**: nada de notificação, celular do grupo ou amiga mandando link durante a história.
- Ele entra **só no final**, como chamada com o link ("Comenta GRUPO que eu te mando o link"), igual ao @amaternidadecuriosa.
- A história inteira fica no tema (gancho de baque → situação → piada que volta ao gancho). Os produtos podem aparecer na história, sem falar do grupo.
- Vale para os próximos roteiros. Os já agendados não mudam sem perguntar ao Arthur.

## Regra do Arthur (09/12): tudo na caixa 3D, molde de curiosidade, um dia por vez
Substitui a regra de 08/12 acima (gancho "Você tá grávida", grupo no meio) e os vídeos 2D.
1. **Visual:** todo vídeo é na caixa 3D (`motor/caixa/`). O motor 2D (`motor/gerar.py`) não é mais usado para vídeos novos.
2. **Roteiro:** molde de curiosidade/informação (`/mnt/project-files/referencias-videos/molde-curiosidade.md`): gancho de contradição, "é que" + fonte com nome
   (pílula na tela), o dado vira objeto, "então" + o que fazer (a avó como aliada), virada curta, chamada fixa. Cerca de 40 s.
   Às 20h30, o vídeo do casal (Júlia e o marido dividindo a tarefa), no jeito do @bebetemmanual (`referencias-videos/estudos/bebetemmanual/`).
3. **O grupo só na chamada final.** Produto e preço só na legenda do post.
4. **Calendário:** roteiros da semana numa sessão só; cada vídeo é gerado na véspera ou no próprio dia do post, quando o painel dispara o gerador (nunca adiantar mais que isso).

## Legenda presa na tela (Arthur, 09/12, refazer "O banho é do pai")
- Pedido: "a legenda está com a escrita Com o travada atrás de todas as falas". Causa: o bloco "com o" durou 0,16 s; a entrada da legenda
  (0,16 s) terminava depois da saída e deixava o texto aceso até o fim do vídeo.
- Regra geral: legenda nunca dura menos de 0,4 s (bloco curto junta a palavra seguinte) e a saída sempre começa depois da entrada.
  Já está no `motor/caixa/caixa.py` e no `base.html`; não precisa ajustar à mão. A legenda também para sozinha na palavra "Comenta".
- No render, conferir um quadro logo depois de uma fala rápida ("com o", "e a", "de um"): só pode ter uma legenda na tela.
