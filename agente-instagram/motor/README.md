# Motor de vídeo · Instagram Achadinhos 2R · Mamãe & Bebê

Transforma **registro + voz + tempos do Whisper** em dois vídeos prontos: Reels 9:16 e Feed 4:5, ambos em 60 fps.

```bash
python3 gerar.py REGISTRO.json --previa SAIDA/               # 1) prévia SEM VOZ para o Arthur aprovar (previa-9x16.mp4, previa-4x5.mp4)
python3 gerar.py REGISTRO.json VOZ.mp3 TEMPOS.json SAIDA/ --render   # 2) depois de aprovado: final com a voz da Bea
# saída: SAIDA/reels-9x16.mp4, SAIDA/feed-4x5.mp4, SAIDA/tempos-montagem.json
#        e os projetos HyperFrames em SAIDA/reels e SAIDA/feed (para conferir com snapshot)
```

Requisitos: python3 + numpy, ffmpeg/ffprobe, node e Chromium. O CLI do HyperFrames é procurado em
`$HYPERFRAMES_CLI`; se não estiver lá, usa `npx hyperframes@0.10.15`.
Tempo de render: cerca de 3 min para os dois formatos de 40 s (rodam em paralelo).

## Entradas
- **VOZ**: a narração inteira numa take só (ElevenLabs Bea, voice_id `cabLxBh81HurPAAJfEHo`, `eleven_v4`). O motor normaliza para −16 LUFS.
- **TEMPOS**: o Whisper palavra por palavra: `{"palavras":[{"palavra","inicio","fim"}]}` (também aceita `words`/`segments`).
- **REGISTRO**: o roteiro em cenas. Exemplo completo em `exemplos/segredo-da-julia.json` (o vídeo 2).

A fala de cada cena é alinhada com o Whisper. Números por extenso ("cento e noventa e sete") casam com "197". Cada cena começa na primeira palavra da sua fala, e tudo que tem `na_palavra` acontece no instante em que aquela palavra é dita.

## Campos de cada cena
| campo | valores |
|---|---|
| `segura` | número de segundos de silêncio depois da última palavra da cena: a imagem fica no ar (ex.: 1,6 s no close do marido em choque). Vale na prévia e no final (o motor corta a voz e põe o silêncio) |
| `tipo` | `lugar` · `celular` · `placar` · `lista` · `chamada` |
| `fala` | trecho da narração dito nessa cena (obrigatório; a soma das falas = narração inteira) |
| `legendas` | opcional; `false` = cena sem legenda (padrão do molde de 08/12: texto na tela só com números). Linhas da legenda: `*palavra*` destaca em amarelo, e números e R$ já destacam sozinhos. Sem esse campo, a fala é cortada por frase |
| `cenario` (lugar) | `sala` · `rua` · `cafe` · `farmacia` · `loja` (moda bebê) · `brinquedos` (loja de brinquedos) · `mercado` · `caixa` · `quarto` |
| `personagens` (lugar) | `[{quem: mari\|julia\|pai\|bebe, pos: esq\|centro\|dir, expressao, olha: dir\|esq, entra: {de, na_palavra}, reacoes: [{na_palavra, expressao, forca, acao}]}]` |
| expressões | `neutra` · `feliz` · `sorrindo` · `surpresa` · `triste` · `desconfiada` |
| ações | `acena` · `celular` (só mari/julia) · `aponta` · `suor` · `comemora` · `anda` (dx) |
| `produto` (lugar) | `{svg: lenco\|body\|fralda}` sobre o balcão; ou `{imagem: arquivo.jpg}` listado em `imagens` no registro |
| `produtos` (lugar) | lista `[{svg, na_palavra, x, y, tam}]`: vários produtos na cena, cada um caindo na sua palavra (ex.: a pilha de itens no balcão) |
| `etiquetas` (lugar) | `[{lado, rotulo, valor, cor: vermelho\|verde\|roxo, na_palavra, conta}]`: preço acima da cabeça; `conta: true` = o preço sobe de R$ 0 até o valor; `some_na_palavra` = a etiqueta sai nessa palavra (um destaque por vez) |
| `titulo` (lugar) | `{texto, destaque, some_na_palavra}`: gancho no topo |
| `camera` (lugar) | lista de movimentos `[{na_palavra, escala, foco, duracao}]`: `escala` 1 = plano aberto, 1,5 a 2,2 = close; `foco` esq · centro · dir (o rosto; `esq-pe` · `centro-pe` · `dir-pe` = os pés, para a câmera descer do rosto até a meia com `duracao` 1 a 1,5) (o rosto do personagem nessa posição vai para o centro da tela) ou `"x% y%"`; `duracao` 0 = corte seco, senão empurra/abre em `duracao` s. O 1º sem `na_palavra` = a cena já começa nesse enquadramento. Tem um whoosh curto em cada movimento |
| `termometro` (lugar) | `{lado: esq\|centro\|dir (posição do personagem), de, ate, na_palavra, duracao}`: termômetro colado no personagem, o vermelho e os °C sobem (ex.: bebê de lã em dezembro) |
| `carimbo` · `selo` · `interrogacao` · `notificacao` · `tremer` | carimbo "ERRO Nº 1", faixa "2 horas depois", balão "?", notificação do grupo, tela tremendo. Carimbo e selo aceitam `some_na_palavra` (saem nessa palavra) |
| `celular` | WhatsApp do grupo com as `ofertas` do registro (ou da cena), que chegam uma por vez com o preço grifado |
| `lista` | `{titulo, itens: [...], total, total_na_palavra}`: checklist (ex.: lista do enxoval) que rola item por item com o contador "N itens" subindo até `total` |
| `placar` | `{valor, topo, rodape}`: contador em R$ com moedas caindo |
| `chamada` | (sem fala: `"fala": "", "duracao": 3` entra 0,9 s depois da voz) logo + comentário digitando `palavra_chave` + personagens; o 1º aponta para o 2º em `marca_na_palavra` |

No registro: `volume_sfx` (padrão 0,5; o Arthur pediu os efeitos bem baixinhos, usar 0,22).

Regras de roteiro: ver `instagram/formato-video-diario.md` e `instagram/licoes-videos-virais.md`.

Produtos em SVG prontos (`produtos/`): lenco, body, fralda, naninha, travas, bomba, bicicleta, capacete, cotoveleira, buzina, cestinha, banquinho, caixa.

Ajustes que ainda são por vídeo (não estão no motor): selo grande do grupo com logo e nome na cena do celular e posição de
legenda/carimbo fora do padrão. Ver `/mnt/project-files/anuncios/instagram/2026-12-08-primeira-bicicleta/ajustes-visuais.py`
como referência; se repetir, virar opção do motor.
