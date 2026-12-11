/**
 * Nichos ligados (Arthur, 06/dez): "tire todo o sistema de grupos de perfume, não iremos mais pegar
 * ofertas dos grupos que estamos, não iremos postar mais nos grupos; por enquanto apenas bebê e mamãe".
 *
 * Com o perfume desligado o painel não lê as ofertas dos grupos de origem de perfume, não roda a
 * curadoria (nem Top 5, "me avisa quando baixar", Fragrantica), nem o grupo de ofertas boas, o agente
 * de nomes e o treino do Pinterest. Nada é apagado: grupos, ofertas, perfumes e fotos ficam no banco.
 *

 * Mamãe & Bebê encerrado (Arthur, 11/dez: "foi bom enquanto durou"). Os grupos (nosso e as 21 fontes) estão com papel
 * "none" no banco; a mineração dos Mais vendidos de Bebês e o robô de Ofertas do dia (só serviam ao grupo de bebê)
 * ficam parados. Nada é apagado: histórico, posts e fotos continuam no banco. Para religar: BEBE_ATIVO=1 no Railway
 * e marcar os grupos de novo (os papéis anteriores estão em project-files/bebe-desligado/papeis-antes.json).
 *
 * Para religar o perfume, basta a variável PERFUME_ATIVO=1 no Railway (e NEXT_PUBLIC_PERFUME_ATIVO=1 para a
 * tela Grupos voltar a mostrar as opções de perfume) e marcar de novo os grupos na tela Grupos.
 */
export const PERFUME_ATIVO = (process.env.PERFUME_ATIVO || process.env.NEXT_PUBLIC_PERFUME_ATIVO || "") === "1";

export const BEBE_ATIVO = process.env.BEBE_ATIVO === "1";
