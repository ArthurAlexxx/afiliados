// Ponte mínima entre o painel e a janela do app: os botões de minimizar, maximizar e fechar
// ficam dentro do cabeçalho do painel (a janela não tem a barra do Windows).
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("app2r", {
  minimize: () => ipcRenderer.send("janela", "minimizar"),
  toggleMaximize: () => ipcRenderer.send("janela", "maximizar"),
  close: () => ipcRenderer.send("janela", "fechar"),
  // robô de cupons do ML (janela escondida com a conta de afiliado)
  cupons: (acao) => ipcRenderer.invoke("cupons", acao),
  // robô de Ofertas do dia do ML (mesma conta de afiliado, outra janela escondida)
  ofertas: (acao) => ipcRenderer.invoke("ofertas", acao),
  onMaximized: (cb) => {
    const fn = (_e, v) => cb(Boolean(v));
    ipcRenderer.on("janela-maximizada", fn);
    return () => ipcRenderer.removeListener("janela-maximizada", fn);
  },
});
