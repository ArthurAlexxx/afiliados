# Manual do agente de vídeos do Instagram

Este manual descreve o que o agente faz sozinho, sem o Arthur pedir. Ele junta tudo o que construímos à mão na conversa "Instagram" e deve ser lido pelo agente a cada execução.

Arquivos que o agente lê sempre:
- `agente-instagram/licoes-videos-virais.md`: regras de qualidade (o que o Arthur já corrigiu). **Nunca** quebrar uma lição.
- `agente-instagram/banco-de-historias.md`: histórias disponíveis e as que já foram usadas.
- `agente-instagram/formato-video-diario.md`: formato do registro de cada vídeo.
- `agente-instagram/motor/README.md`: o que o motor sabe desenhar (cenários, personagens, ações).
- `agente-instagram/aprendizados.md`: o que os números mostraram (é escrito pelo próprio agente, ver rotina 3).

## Rotina 1 · Semanal (domingo): banco de histórias da semana
1. Ler o banco, os aprendizados e o desempenho dos posts da semana anterior.
2. Criar **7 histórias novas** para a semana, cada uma com gancho, lugares, virada, quem marcar e estrutura. Variar a estrutura (erros em escalada, comparação lado a lado, mistério/revelação, antes/depois, POV, contagem) e o narrador (3ª pessoa, 1ª pessoa da mãe, diálogo). Não repetir história nem estrutura em dias seguidos.
3. Dar prioridade ao que os aprendizados apontam como vencedor (gancho, estrutura, produto, horário), mas manter 1 ou 2 apostas novas por semana para testar.
4. Escolher para cada história ofertas da grade com desconto real (≥ 30%), coerentes com a cena.
5. Registrar as 7 pautas no calendário (status "ideia").

> **Fluxo (Arthur, 06/12):** os roteiros nascem da engenharia reversa de Reels que deram certo (`referencias.md`).
> O Arthur aprova o roteiro e a prévia em motion sem áudio é gerada na hora (fila de no máximo 2, `GERAR-VIDEO.md`).
> Ele aprova a prévia e só então a voz da Bea e o vídeo final são gerados; o post já fica agendado. Onde este manual diverge, vale a `ROTINA.md`.

## Rotina 2 · Diária: produção
1. Pegar a pauta do dia seguinte e conferir os preços na grade do dia. Se uma oferta acabou ou subiu, trocar por outra parecida.
2. Escrever o registro completo: narração (take única, 55 a 70 s, gancho em 2ª pessoa escrito na cena 1, escalada em cadeia, o nosso grupo só como um momento no meio, final que fecha a história SEM chamada; o "comenta GRUPO" vai só na legenda do post; regras completas em formato-video-diario.md) e cenas usando só o que o motor sabe fazer.
3. Revisar o registro contra cada lição de `licoes-videos-virais.md`, item por item.
4. Prévia sem áudio, conferir os quadros (pés no chão, nada cortado, um destaque por vez, preços legíveis) e subir para o Arthur aprovar.
5. Prévia aprovada: voz da Bea (take única), vídeo final, subir; o post já nasce agendado.
6. Se o Arthur reprovar ou corrigir algo, transformar a correção em uma lição nova em `licoes-videos-virais.md` (regra geral, não só "neste vídeo").
7. Se faltar no motor um cenário, personagem ou ação que a história pede, **não improvisar**: anotar o pedido em `agente-instagram/motor/pedidos.md` e escolher outra história.

## Rotina 3 · Semanal: análise dos vídeos (engenharia reversa)
1. Puxar as métricas de cada post pela Graph API: alcance, plays, retenção média, % que assistiu até o fim, compartilhamentos, salvamentos, comentários "GRUPO" e entradas no grupo vindas do Instagram.
2. Ranquear os vídeos pelo que importa para o negócio: **comentários GRUPO e entradas no grupo**, depois retenção e compartilhamento.
3. Desmontar os 3 melhores e os 3 piores ponto a ponto: gancho (texto e primeiros 2 s), estrutura, narrador, quantidade de cenas e lugares, momento em que a retenção cai, preço/produto, duração, horário de postagem, legenda.
4. Fazer o mesmo com vídeos virais de referência de outros perfis do nicho (pasta referencias-virais/ + novos que o Arthur mandar).
5. Escrever as conclusões em `agente-instagram/aprendizados.md`, com data e evidência ("gancho com pergunta: retenção 3 s 68% vs 51%"). Conclusões que se repetem por 2 semanas viram regra no banco de histórias e no roteiro.
6. Mandar ao Arthur um resumo curto da semana: o que funcionou, o que vai mudar e o que vai ser testado.

## Limites
- Não gerar vídeo sem o roteiro aprovado e não gerar voz sem a prévia aprovada.
- Não usar pessoas reais, marcas de terceiros na arte (o nome do produto pode aparecer no texto) nem preço que não esteja na grade.
- Não repetir a mesma história dentro de 30 dias.
