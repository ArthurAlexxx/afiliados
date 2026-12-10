# Referências: de onde vêm as ideias dos vídeos (Arthur, 06/12)

Todo roteiro nasce de um Reels que **já deu certo**. O agente faz a engenharia reversa do vídeo (gancho, estrutura, ritmo,
virada, chamada) e cria um vídeo nosso com **a mesma ideia**, adaptado ao nicho masculino (perfume, relógio, moda, tênis e acessórios) e ao `molde.md`.
Copiar a ideia e a estrutura, nunca a arte, os personagens, a fala palavra por palavra ou a marca de outro perfil.

## Fontes, em ordem de prioridade
1. **Nossos próprios Reels que mais performaram**: `GET $PAINEL/api/instagram/insights?period=30` (posts com views, alcance,
   salvamentos, compartilhamentos, comentários). O vídeo nosso está no painel (`reels_url` do item da pauta). Um vídeo nosso
   que passou da média da conta vira "fórmula da casa": repetir a estrutura com outra história.
2. **Perfis de referência** (lista abaixo): `GET $PAINEL/api/instagram/referencias?perfis=a,b,c&limit=12`
   devolve os Reels do mais visto ao menos visto, com `views`, `views_por_dia`, `duracao`, `legenda` e `video`
   (caminho no painel que serve o mp4). O painel guarda cada perfil por 3 dias (custa Apify); `force=1` só se precisar.
   Escolher pelos `views_por_dia` (vídeo recente bombando) e pela razão views/seguidores, não só pelo total.
3. Vídeos que o Arthur mandar (pasta `instagram/referencias-virais/` do projeto).

## Perfis de referência
Animação 3D/2D de humor e curiosidade, sem pessoas reais (mesmo formato que fazemos):
daumjeitoofc, seraqueesportes, fiodamateria, esene, omundaoensina, humordocasal, futebolcurioso, nuncafacaisso3d, betoseliga, engenhocurioso3d

(06/12: esene, humordocasal, futebolcurioso e betoseliga voltaram sem nenhum Reels no Apify: nome errado ou perfil privado. Conferir os nomes.)

Nicho masculino (curiosidade e dicas de perfume, relógio, estilo e tênis): ainda vazio. Quando achar perfis do nicho com Reels acima de 100 mil views, acrescentar aqui.

## Como desmontar um Reels
1. `python3 agente-instagram/motor/desmontar.py "/api/instagram/referencias/video?id=SHORTCODE" /tmp/ref/SHORTCODE`
   (baixa pelo painel, marca os cortes, gera `gancho.jpg` e as folhas de 1 quadro por segundo, transcreve a fala no ElevenLabs).
   O link do vídeo do Instagram expira em algumas horas: se der 502, listar o perfil de novo com `force=1`.
2. Olhar `gancho.jpg` e **todas** as folhas. Ler `dados.json` (duração, cortes, fala com tempo).
3. Escrever `agente-instagram/engenharia-reversa/AAAA-MM-DD-perfil-SHORTCODE.md` com este modelo:

```
# @perfil · SHORTCODE · 1,2 mi views (40 mil/dia) · 32 s
Link: https://www.instagram.com/reel/SHORTCODE/

## Gancho (0–2 s)
Imagem: ... | Texto na tela: ... | Fala: ... | Por que prende: ...

## Estrutura, segundo a segundo
| s | cena / lugar | fala | texto na tela | o que muda (corte, zoom, expressão, som) |

## Ritmo
cortes a cada X s; primeiro corte em X s; duração; trilha/efeitos.

## Virada e final
qual é a surpresa; como termina (pergunta, CTA, loop para o começo?).

## Por que funcionou (3 motivos no máximo)

## Nossa versão (Acessórios Masculinos)
mesma ideia no `molde.md`: formato (curiosidade, mito ou verdade, modo de uso), elenco, salas e objetos da caixa 3D, a fonte que confere o dado.
O que o kit já faz e o que falta (peça nova vai para o `kit.js` no dia do vídeo).
```
4. Cada desmontagem vira **um roteiro** na pauta, com `referencia: {perfil, shortcode, url, arquivo}` no registro.
   A mesma referência pode render no máximo 2 vídeos por mês, com histórias diferentes.
