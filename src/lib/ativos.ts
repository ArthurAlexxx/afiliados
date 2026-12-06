/**
 * Nichos ligados (Arthur, 06/dez): "tire todo o sistema de grupos de perfume, não iremos mais pegar
 * ofertas dos grupos que estamos, não iremos postar mais nos grupos; por enquanto apenas bebê e mamãe".
 *
 * Com o perfume desligado o painel não lê as ofertas dos grupos de origem de perfume, não roda a
 * curadoria (nem Top 5, "me avisa quando baixar", Fragrantica), nem o grupo de ofertas boas, o agente
 * de nomes e o treino do Pinterest. Nada é apagado: grupos, ofertas, perfumes e fotos ficam no banco.
 *
 * Para religar, basta a variável PERFUME_ATIVO=1 no Railway (e NEXT_PUBLIC_PERFUME_ATIVO=1 para a
 * tela Grupos voltar a mostrar as opções de perfume) e marcar de novo os grupos na tela Grupos.
 */
export const PERFUME_ATIVO = (process.env.PERFUME_ATIVO || process.env.NEXT_PUBLIC_PERFUME_ATIVO || "") === "1";
