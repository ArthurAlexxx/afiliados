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

const { app, BrowserWindow, shell, Menu, session, net, Notification, screen } = require("electron");
if (process.platform === "win32" && fs.existsSync(PASTA_D)) {
  app.setPath("userData", path.join(PASTA_D, "dados"));
  app.setPath("crashDumps", path.join(PASTA_D, "crash"));
}

const PAINEL_URL = (process.env.PAINEL_URL || "https://painel-production-70761ccd.up.railway.app").replace(/\/$/, "");
const UM_MINUTO = 60 * 1000;

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win = null;
let versaoPainel = null;
let recarregarPendente = false;

function noPainel(url) {
  return url.startsWith(PAINEL_URL);
}

function createWindow() {
  // Janela solta (não maximizada) ocupando quase a tela toda: no Windows 11 a janela maximizada
  // fica com cantos retos; solta, o Windows arredonda as bordas.
  const area = screen.getPrimaryDisplay().workArea;
  const MARGEM = 12;
  win = new BrowserWindow({
    x: area.x + MARGEM,
    // no Windows a borda de redimensionar (invisível, 7px) soma nas laterais e embaixo, mas não em cima
    y: area.y + MARGEM + (process.platform === "win32" ? 7 : 0),
    width: area.width - MARGEM * 2,
    height: area.height - MARGEM * 2 - (process.platform === "win32" ? 7 : 0),
    roundedCorners: true,
    minWidth: 1100,
    minHeight: 700,
    backgroundColor: "#eef1ef",
    title: "Achadinhos 2R",
    icon: path.join(__dirname, "icon.png"),
    autoHideMenuBar: true,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true },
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
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  // Abre sozinho quando o Windows liga (só na versão instalada).
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true });
  createWindow();
  checarVersaoPainel();
  setInterval(checarVersaoPainel, UM_MINUTO);
  iniciarAutoUpdater();
});

// Garante que o login (cookie de 1 ano) fique salvo no disco ao fechar.
app.on("before-quit", () => {
  session.defaultSession.cookies.flushStore().catch(() => {});
});

app.on("window-all-closed", () => app.quit());
