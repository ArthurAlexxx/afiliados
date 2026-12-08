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
| `tipo` | `lugar` · `celular` · `placar` · `chamada` |
| `fala` | trecho da narração dito nessa cena (obrigatório; a soma das falas = narração inteira) |
| `legendas` | opcional; linhas da legenda. `*palavra*` destaca em amarelo, e números e R$ já destacam sozinhos. Sem esse campo, a fala é cortada por frase |
| `cenario` (lugar) | `sala` · `rua` · `cafe` · `farmacia` · `loja` · `mercado` · `caixa` · `quarto` |
| `personagens` (lugar) | `[{quem: mari\|julia\|pai\|bebe, pos: esq\|centro\|dir, expressao, olha: dir\|esq, entra: {de, na_palavra}, reacoes: [{na_palavra, expressao, forca, acao}]}]` |
| expressões | `neutra` · `feliz` · `sorrindo` · `surpresa` · `triste` · `desconfiada` |
| ações | `acena` · `celular` (só mari/julia) · `aponta` · `suor` · `comemora` · `anda` (dx) |
| `produto` (lugar) | `{svg: lenco\|body\|fralda}` sobre o balcão; ou `{imagem: arquivo.jpg}` listado em `imagens` no registro |
| `etiquetas` (lugar) | `[{lado, rotulo, valor, cor: vermelho\|verde\|roxo, na_palavra}]`: preço acima da cabeça |
| `titulo` (lugar) | `{texto, destaque, some_na_palavra}`: gancho no topo |
| `carimbo` · `selo` · `interrogacao` · `notificacao` · `tremer` | carimbo "ERRO Nº 1", faixa "2 horas depois", balão "?", notificação do grupo, tela tremendo |
| `celular` | WhatsApp do grupo com as `ofertas` do registro (ou da cena), que chegam uma por vez com o preço grifado |
| `placar` | `{valor, topo, rodape}`: contador em R$ com moedas caindo |
| `chamada` | logo + comentário digitando `palavra_chave` + personagens; o 1º aponta para o 2º em `marca_na_palavra` |

Regras de roteiro: ver `instagram/formato-video-diario.md` e `instagram/licoes-videos-virais.md`.

## Novidades (07/12, correções do Arthur no "3 da manhã": a imagem tem que mostrar o que a fala diz)
- Expressões novas: `dormindo` (olhos fechados + zzz subindo) para todos e `chorando` para o bebê (lágrimas escorrendo e cabeça tremendo).
- `colo` no adulto: `{"quem":"pai","colo":{"expressao":"chorando","reacoes":[...]}}` põe o bebê no colo, abraçado (anda junto com `entra`/`anda`).
- `segura` no bebê: `{"quem":"bebe","segura":"naninha"}` mostra o bebê abraçado ao produto (svg de `produtos/`).
- Ações novas: `canta` (notas musicais até a próxima reação) e `secador` (só pai: secador ligado apontado para o lado).
- Produto novo: `naninha` (ursinho).
- Transição entre dois lugares: corte seco com leve zoom (o slide para a direita foi reprovado).
- Título em cenário escuro (`quarto`) sai branco com contorno (ou `"claro": true`). O carimbo some no fim da cena, para não aparecer na troca.

## Visual por registro (série Pai Novato, 07/12)
- `visual` no registro troca cores dos personagens e põe barba: `{"cores": {"pai": {"#4FA3A5": "#24386B"}}, "barba": ["pai"]}`. Vale também para o bebê no colo.
- Pai Novato: camiseta azul-marinho, jeans, barba; bebê de macacão amarelo; a visita é a `julia` de blusa lilás. Exemplo: `exemplos/pai-novato-gaveta.json`.
- Produto novo: `trava` (kit de travas de gaveta).
