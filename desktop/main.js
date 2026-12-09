// App do Windows do painel Achadinhos 2R.
// O robô (grade do dia, webhook do WhatsApp) continua rodando na Railway 24h;
// este app abre o painel numa janela própria e liga junto com o Windows.
//
// Atualização sem instalador novo, em duas camadas:
// 1. O painel (telas, dados) vem da Railway: a cada minuto o app consulta /api/health e,
//    quando a versão muda (merge na main publicado), recarrega a tela sozinho.
// 2. O próprio app (esta janela) se atualiza pelo GitHub Releases com o electron-updater:
//    baixa em segundo plano e instala ao fechar ou reabrir. Só muda quando a pasta desktop/ muda.
const fs = require("fs");
const path = require("path");

// Tudo do sistema fica no D: (regra do projeto): dados do app, login e cache das atualizações.
const PASTA_D = "D:\\caches\\achadinhos2r-app";
if (process.platform === "win32" && fs.existsSync("D:\\")) {
  try {
    fs.mkdirSync(PASTA_D, { recursive: true });
    // o electron-updater guarda o download em %LOCALAPPDATA%\<app>-updater: redireciona pro D:
    process.env.LOCALAPPDATA = PASTA_D;
  } catch {}
}

const { app, BrowserWindow, shell, Menu, session, net, Notification, screen, ipcMain } = require("electron");
if (process.platform === "win32" && fs.existsSync(PASTA_D)) {
  app.setPath("userData", path.join(PASTA_D, app.isPackaged ? "dados" : "dados-dev"));
  app.setPath("crashDumps", path.join(PASTA_D, "crash"));
}

const PAINEL_URL = (process.env.PAINEL_URL || "https://painel-production-70761ccd.up.railway.app").replace(/\/$/, "");
const UM_MINUTO = 60 * 1000;

// Erro inesperado no processo principal: grava no D: em vez de travar o app com a caixa "A JavaScript error occurred".
process.on("uncaughtException", (e) => {
  try {
    fs.appendFileSync(path.join(fs.existsSync(PASTA_D) ? PASTA_D : app.getPath("userData"), "erros.log"), `${new Date().toISOString()} ${(e && e.stack) || e}\n`);
  } catch {}
});

// Uma cópia por vez só na versão instalada: o teste de desenvolvimento roda junto com o app aberto.
// A segunda cópia só avisa a primeira (evento second-instance) e sai sem criar nada.
const SOU_COPIA = app.isPackaged && !app.requestSingleInstanceLock();
if (SOU_COPIA) app.exit(0);

// Janela principal. Fechar a janela não fecha o app (o robô de cupons segue rodando escondido),
// então todo acesso passa por janelaViva(): depois de fechada ela vira null e nada mexe numa janela destruída.
let win = null;
let versaoPainel = null;
let recarregarPendente = false;
let atualizacaoBaixada = null; // autoUpdater com versão nova já baixada (instala ao fechar ou reabrir)

function janelaViva() {
  return win && !win.isDestroyed() ? win : null;
}

function noPainel(url) {
  return url.startsWith(PAINEL_URL);
}

function createWindow() {
  // Janela sem a barra do Windows e com fundo transparente: o próprio painel desenha os cantos
  // arredondados e os botões de minimizar, maximizar e fechar (no cabeçalho, via preload.js).
  const w = new BrowserWindow({
    ...boundsSolta(),
    frame: false,
    transparent: true,
    hasShadow: false,
    maximizable: false, // o maximizar é feito à mão (alternarMaximizar); evita o menu de layouts do Windows 11
    backgroundColor: "#00000000",
    minWidth: 1100,
    minHeight: 700,
    title: "Achadinhos 2R",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(__dirname, "preload.js") },
  });
  win = w;
  maximizada = false;
  antes = null;
  Menu.setApplicationMenu(null);
  w.once("ready-to-show", () => w.show());

  // Links para fora do painel abrem no navegador padrão.
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (!noPainel(url)) shell.openExternal(url);
    else w.loadURL(url);
    return { action: "deny" };
  });

  // Sem internet ou painel fora do ar: mostra a tela de tentar de novo.
  w.webContents.on("did-fail-load", (_e, code, _desc, _url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3 = navegação cancelada
    w.loadFile(path.join(__dirname, "offline.html"), { query: { url: PAINEL_URL } });
  });

  // F5 recarrega, Ctrl+Shift+I abre o DevTools.
  w.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F5") { recarregar(); e.preventDefault(); }
    if (input.control && input.shift && input.key.toLowerCase() === "i") w.webContents.toggleDevTools();
  });

  // Se chegou versão nova enquanto a janela estava em uso, recarrega quando ela sair de foco.
  w.on("blur", () => { if (recarregarPendente) recarregar(); });
  w.on("minimize", () => { if (recarregarPendente) recarregar(); });

  // Fechou a janela: solta a referência. Se já há versão nova do app baixada, instala agora
  // (no Windows, fechar a janela é o "fechar o app" do aviso de atualização).
  w.on("closed", () => {
    if (win === w) win = null;
    if (atualizacaoBaixada && process.platform === "win32") atualizacaoBaixada.quitAndInstall(true, false);
  });

  w.loadURL(PAINEL_URL);
}

// Tamanho "solto": quase a tela toda, com uma margem para os cantos arredondados aparecerem.
function boundsSolta() {
  const area = screen.getPrimaryDisplay().workArea;
  const M = 12;
  return { x: area.x + M, y: area.y + M, width: area.width - M * 2, height: area.height - M * 2 };
}

// Maximizar = ocupar a área de trabalho inteira (sem a barra de tarefas); de novo volta ao solto.
// Feito à mão porque janela transparente sem moldura não maximiza direito no Windows.
let maximizada = false;
let antes = null; // posição e tamanho antes de maximizar, para o restaurar voltar ao mesmo lugar
function alternarMaximizar() {
  const w = janelaViva();
  if (!w) return;
  maximizada = !maximizada;
  if (maximizada) antes = w.getBounds();
  w.setBounds(maximizada ? screen.getDisplayMatching(w.getBounds()).workArea : antes || boundsSolta());
  w.webContents.send("janela-maximizada", maximizada);
}
// Robô de cupons do ML (cupons.js): a página do painel chama pelo preload
const cupons = require("./cupons");
ipcMain.handle("cupons", async (_e, acao) => {
  if (acao === "entrar") await cupons.mostrar();
  if (acao === "rodar") cupons.rodar("manual").catch(() => {});
  return cupons.estado();
});
// Robô de Ofertas do dia (ofertas.js): mesma conta de afiliado, outra janela escondida
const ofertas = require("./ofertas");
// O robô de Ofertas roda só na VPS (Linux). No PC do Arthur ele ficava lendo junto, dobrando os acessos ao ML
// e caindo na verificação; lá o app segue com o painel e o robô de cupons.
const ROBO_OFERTAS = process.platform === "linux";
// Robô de detalhes (detalhes.js): loja e % de comissão na página de cada produto da grade
const detalhes = require("./detalhes");
ipcMain.handle("ofertas", async (_e, acao) => {
  if (acao === "entrar") await ofertas.mostrar();
  if (acao === "rodar") ofertas.rodar("manual", true).catch(() => {});
  return ofertas.estado();
});
app.on("before-quit", () => {
  cupons.sair();
  ofertas.sair();
  detalhes.sair();
});

ipcMain.on("janela", (_e, acao) => {
  const w = janelaViva();
  if (!w) return;
  if (acao === "minimizar") w.minimize();
  if (acao === "maximizar") alternarMaximizar();
  if (acao === "fechar") w.close();
});

// Recarrega mantendo a página atual (ou volta ao painel se estava na tela offline).
function recarregar() {
  const w = janelaViva();
  if (!w) return;
  recarregarPendente = false;
  const atual = w.webContents.getURL();
  w.loadURL(noPainel(atual) ? atual : PAINEL_URL);
}

// ---------- 1. Painel: acompanha os deploys da Railway ----------
async function checarVersaoPainel() {
  try {
    const r = await net.fetch(`${PAINEL_URL}/api/health`, { cache: "no-store" });
    if (!r.ok) return;
    const { versao } = await r.json();
    if (!versao) return;
    if (versaoPainel && versao !== versaoPainel) avisarVersaoNova();
    versaoPainel = versao;
  } catch {
    // sem internet: tenta de novo no próximo minuto
  }
}

function avisarVersaoNova() {
  const w = janelaViva();
  if (!w) return; // janela fechada: a próxima que abrir já carrega o painel novo
  // Janela fora de uso: recarrega na hora. Em uso: mostra um aviso e recarrega ao sair dela (ou no botão).
  if (!w.isFocused() || w.isMinimized()) return recarregar();
  recarregarPendente = true;
  w.webContents
    .executeJavaScript(`(() => {
      if (document.getElementById("app-2r-atualizar")) return;
      const d = document.createElement("div");
      d.id = "app-2r-atualizar";
      d.style.cssText = "position:fixed;right:24px;bottom:24px;z-index:2147483647;display:flex;align-items:center;gap:14px;background:#121a16;color:#fff;padding:12px 14px 12px 18px;border-radius:16px;box-shadow:0 10px 30px rgba(0,0,0,.25);font:500 14px Roboto,'Segoe UI',system-ui,sans-serif";
      d.innerHTML = '<span>O painel foi atualizado.</span><button style="background:#17804a;color:#fff;border:0;border-radius:999px;padding:8px 16px;font:600 13px Roboto,'Segoe UI',system-ui,sans-serif;cursor:pointer">Atualizar agora</button>';
      d.querySelector("button").onclick = () => location.reload();
      document.body.appendChild(d);
    })()`)
    .catch(() => recarregar());
}

// ---------- 2. App: atualização do próprio programa pelo GitHub ----------
function iniciarAutoUpdater() {
  if (!app.isPackaged) return; // no modo dev não há o que atualizar
  let autoUpdater;
  try {
    ({ autoUpdater } = require("electron-updater"));
  } catch {
    return;
  }
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-downloaded", (info) => {
    atualizacaoBaixada = autoUpdater;
    // Na VPS Linux ninguém fecha o app: instala e reabre sozinho assim que os robôs estiverem parados.
    if (process.platform === "linux") {
      const tentar = () => {
        const ocupado = require("./ofertas").ocupado() || require("./cupons").estado().rodando || require("./detalhes").ocupado();
        if (ocupado) return setTimeout(tentar, 60 * 1000);
        autoUpdater.quitAndInstall(true, true);
      };
      return setTimeout(tentar, 10 * 1000);
    }
    if (Notification.isSupported()) {
      new Notification({
        title: "Achadinhos 2R",
        body: `Versão ${info.version} do app baixada. Ela entra quando você fechar o app.`,
        icon: path.join(__dirname, "icon.png"),
      }).show();
    }
  });
  autoUpdater.on("error", () => {});
  const checar = () => autoUpdater.checkForUpdates().catch(() => {});
  checar();
  setInterval(checar, 30 * UM_MINUTO);
}

app.on("second-instance", () => {
  // Abrir o app de novo com uma versão nova já baixada e a janela fechada: instala e reabre já atualizado.
  if (atualizacaoBaixada && !janelaViva() && process.platform === "win32") return atualizacaoBaixada.quitAndInstall(true, true);
  // Senão: se a janela principal foi fechada, cria outra; se está aberta, traz para a frente.
  const w = janelaViva();
  if (!w) createWindow();
  else {
    if (w.isMinimized()) w.restore();
    w.show();
    w.focus();
  }
  // e confere o ML (mostra a janela do robô se pedir login/verificação)
  if (ROBO_OFERTAS) ofertas.verificar().catch(() => {});
});

app.whenReady().then(() => {
  if (SOU_COPIA) return;
  // Abre sozinho quando o Windows liga (só na versão instalada).
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true });
  createWindow();
  checarVersaoPainel();
  setInterval(checarVersaoPainel, UM_MINUTO);
  iniciarAutoUpdater();
  cupons.iniciar(PAINEL_URL, app.getVersion());
  if (ROBO_OFERTAS) ofertas.iniciar(PAINEL_URL, app.getVersion());
  // detalhes por requisição (sem janela), só na VPS: frete, parcelas e loja da página de cada post (Arthur, 08/dez)
  if (ROBO_OFERTAS) detalhes.iniciar(PAINEL_URL);
});

// Garante que o login (cookie de 1 ano) fique salvo no disco ao fechar.
app.on("before-quit", () => {
  session.defaultSession.cookies.flushStore().catch(() => {});
});

app.on("window-all-closed", () => app.quit());
