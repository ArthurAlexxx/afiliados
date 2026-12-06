// App do Windows do painel Achadinhos 2R.
// O robô (grade do dia, webhook do WhatsApp) continua rodando na Railway 24h;
// este app só abre o painel numa janela própria e liga junto com o Windows.
const { app, BrowserWindow, shell, Menu } = require("electron");
const path = require("path");

const PAINEL_URL = process.env.PAINEL_URL || "https://painel-production-70761ccd.up.railway.app";

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1480,
    height: 920,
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
    win.maximize();
    win.show();
  });

  // Links para fora do painel abrem no navegador padrão.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(PAINEL_URL)) shell.openExternal(url);
    return { action: "deny" };
  });

  // Sem internet ou painel fora do ar: mostra a tela de tentar de novo.
  win.webContents.on("did-fail-load", (_e, code, _desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3) return; // -3 = navegação cancelada
    win.loadFile(path.join(__dirname, "offline.html"), { query: { url: PAINEL_URL } });
  });

  // F5 recarrega, Ctrl+Shift+I abre o DevTools.
  win.webContents.on("before-input-event", (e, input) => {
    if (input.type !== "keyDown") return;
    if (input.key === "F5") { win.loadURL(PAINEL_URL); e.preventDefault(); }
    if (input.control && input.shift && input.key.toLowerCase() === "i") win.webContents.toggleDevTools();
  });

  win.loadURL(PAINEL_URL);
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
});

app.on("window-all-closed", () => app.quit());
