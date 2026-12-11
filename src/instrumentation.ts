import { BEBE_ATIVO } from "./lib/ativos";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DISABLE_WORKER !== "1") {
    const { startWorker } = await import("./lib/pipeline");
    const { startBootstrap } = await import("./lib/bootstrap");
    startWorker();
    startBootstrap();
    // Mamãe & Bebê encerrado (lib/ativos): sem mineração dos Mais vendidos de Bebês nem Ofertas do dia
    if (BEBE_ATIVO) {
      // mineração 24h dos Mais vendidos do ML (lista a cada 2h + galerias, devagar)
      const { startMaisVendidos } = await import("./lib/maisvendidos");
      startMaisVendidos();
      // Ofertas do dia: reserva pelo hub de afiliados a cada 6h (a página em si vem do app do PC)
      const { startOfertas } = await import("./lib/ofertas");
      startOfertas();
    }
    // coletas paradas: sininho + aviso no celular (a cada 5 min)
    const { startAlertas } = await import("./lib/alertas");
    startAlertas();
    // entradas e saídas dos nossos grupos (conferência de 5 em 5 min; o webhook pega na hora)
    const { startMembros } = await import("./lib/membros");
    startMembros();
    // tela Fontes ao vivo: a prévia de 24 h fica pronta por trás (só leitura, não envia nada)
    const { startFontesPrevia } = await import("./lib/fontesprevia");
    startFontesPrevia();
  }
}
