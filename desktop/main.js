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

// Uma cópia por vez só na versão instalada: o teste de desenvolvimento roda junto com o app aberto.
if (app.isPackaged && !app.requestSingleInstanceLock()) {
  app.quit();
}

let win = null;
let versaoPainel = null;
let recarregarPendente = false;

function noPainel(url) {
  return url.startsWith(PAINEL_URL);
}

function createWindow() {
  // Janela sem a barra do Windows e com fundo transparente: o próprio painel desenha os cantos
  // arredondados e os botões de minimizar, maximizar e fechar (no cabeçalho, via preload.js).
  win = new BrowserWindow({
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
  Menu.setApplicationMenu(null);
  win.once("ready-to-show", () => {
    win.show();
  });

  // Links para fora do painel abrem no navegador padrão.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!noPainel(url)) shell.openExternal(url);
    else win.loadURL(url);
    return { action: "deny" };
  });

  // Sem internet ou painel fora do ar: mostra a tela de tentar de novo.
  win.webContents.on("did-fail-load", (_e, code, _desc, _url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3 = navegação cancelada
    win.loadFile(path.join(__dirname, "offline.html"), { query: { url: PAINEL_URL } });
  });

  // F5 recarrega, Ctrl+Shift+I abre o DevTools.
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F5") { recarregar(); e.preventDefault(); }
    if (input.control && input.shift && input.key.toLowerCase() === "i") win.webContents.toggleDevTools();
  });

  // Se chegou versão nova enquanto a janela estava em uso, recarrega quando ela sair de foco.
  win.on("blur", () => { if (recarregarPendente) recarregar(); });
  win.on("minimize", () => { if (recarregarPendente) recarregar(); });

  win.loadURL(PAINEL_URL);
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
  if (!win) return;
  maximizada = !maximizada;
  if (maximizada) antes = win.getBounds();
  win.setBounds(maximizada ? screen.getDisplayMatching(win.getBounds()).workArea : antes || boundsSolta());
  win.webContents.send("janela-maximizada", maximizada);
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
  if (!win) return;
  if (acao === "minimizar") win.minimize();
  if (acao === "maximizar") alternarMaximizar();
  if (acao === "fechar") win.close();
});

// Recarrega mantendo a página atual (ou volta ao painel se estava na tela offline).
function recarregar() {
  if (!win) return;
  recarregarPendente = false;
  const atual = win.webContents.getURL();
  win.loadURL(noPainel(atual) ? atual : PAINEL_URL);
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
  if (!win) return;
  // Janela fora de uso: recarrega na hora. Em uso: mostra um aviso e recarrega ao sair dela (ou no botão).
  if (!win.isFocused() || win.isMinimized()) return recarregar();
  recarregarPendente = true;
  win.webContents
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
  // abrir o app de novo: se a janela principal foi fechada, cria outra; e confere o ML (mostra a janela do robô se pedir login/verificação)
  if (!win || win.isDestroyed()) createWindow();
  else {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  if (ROBO_OFERTAS) ofertas.verificar().catch(() => {});
});

app.whenReady().then(() => {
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
