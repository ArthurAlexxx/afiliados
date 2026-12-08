// Robô de detalhes do produto: loja (e se é Loja oficial), % de comissão do afiliado, nota e vendidos.
// Isso só aparece na página do produto, e a Railway não abre essa página (verificação do ML), então o app
// abre as páginas que o painel pede (/api/detalhes?pendentes=), devagar, logado na conta de afiliado
// (mesma sessão dos outros robôs), e devolve em lotes. Uns 150 produtos por dia (os da grade).
const { BrowserWindow, session } = require("electron");

const PARTICAO = "persist:ml-afiliado";
const CADA = 4 * 60 * 1000; // confere a fila a cada 4 min
const POR_RODADA = 6;

let PAINEL = "";
let jan = null;
let saindo = false;
let rodando = false;
let ultimo = { estado: "parado", detalhe: "", at: null };

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const acaso = (a, b) => a + Math.floor(Math.random() * (b - a));

function janela() {
  if (jan && !jan.isDestroyed()) return jan;
  jan = new BrowserWindow({
    width: 1280,
    height: 900,
    show: false,
    title: "Mercado Livre · Detalhes dos produtos (robô)",
    autoHideMenuBar: true,
    webPreferences: { partition: PARTICAO, contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  jan.on("close", (e) => {
    if (saindo) return;
    e.preventDefault();
    jan.hide();
  });
  jan.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  return jan;
}

async function abrir(url, respiro) {
  const w = janela();
  await new Promise((res) => {
    const t = setTimeout(res, 30000);
    w.webContents.once("did-stop-loading", () => {
      clearTimeout(t);
      res();
    });
    w.loadURL(url).catch(() => {});
  });
  await espera(respiro);
  return w.webContents.getURL();
}

const bloqueio = (url) => (/captcha|web-risk|account-verification|security\/challenge/i.test(url) ? "captcha" : /login|identification|registration/i.test(url) ? "sem_login" : null);

async function painel(metodo, corpo, busca = "") {
  const r = await session.defaultSession.fetch(`${PAINEL}/api/detalhes${busca}`, {
    method: metodo,
    headers: { "content-type": "application/json" },
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`painel ${r.status}`);
  return r.json();
}

// Lê a página do produto aberta. Texto visível primeiro; o JSON da página como reserva.
const JS_LER = `(() => {
const txt = (document.body && document.body.innerText) || '';
const html = document.documentElement.innerHTML;
const pega = (sels) => { for (const s of sels) { const e = document.querySelector(s); if (e && e.textContent.trim()) return e.textContent.trim(); } return null; };
const numero = (s) => { if (s == null) return null; const n = Number(String(s).replace(/\\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
// comissão: barra de afiliado ("Ganhe 12%", "Ganhos 12%", "comissão de 12%")
let comissao = null;
for (const re of [/Ganhe\\s+(?:at[eé]\\s+)?(\\d{1,2}(?:[,.]\\d{1,2})?)\\s*%/i, /Ganhos?\\s*:?\\s*(\\d{1,2}(?:[,.]\\d{1,2})?)\\s*%/i, /comiss[aã]o\\s*(?:de\\s*)?(\\d{1,2}(?:[,.]\\d{1,2})?)\\s*%/i]) {
  const m = txt.match(re); if (m) { comissao = Number(m[1].replace(',', '.')); break; }
}
if (comissao == null) { const m = html.match(/"(?:commission|commission_rate|commissionPercentage)"\\s*:\\s*"?(\\d{1,2}(?:\\.\\d{1,2})?)/i); if (m) comissao = Number(m[1]); }
// loja
let loja = pega(['.ui-pdp-seller__link-trigger-button span:last-child', '.ui-seller-data-header__title', '.ui-pdp-seller__header__title', '.ui-pdp-seller__link-trigger']);
if (!loja) { const m = txt.match(/Vendido por\\s*\\n?\\s*([^\\n|]{2,60})/i); if (m) loja = m[1].trim(); }
if (!loja) { const m = html.match(/"(?:seller_name|nickname)"\\s*:\\s*"([^"]{2,60})"/); if (m) loja = m[1]; }
if (loja) loja = loja.replace(/^Vendido por\\s*/i, '').replace(/\\s*Loja oficial.*$/i, '').trim() || null;
const lojaOficial = !!document.querySelector('.ui-pdp-official-store-label, [class*="official-store"]') || /Loja oficial/i.test(txt.slice(0, 4000)) || /"official_store_id"\\s*:\\s*\\d+/.test(html);
// nota e vendidos
const nota = numero(pega(['.ui-pdp-review__rating', '.ui-review-capability__rating__average']));
const sub = pega(['.ui-pdp-subtitle', '.ui-pdp-header__subtitle']) || '';
const mv = (sub + ' ' + txt.slice(0, 3000)).match(/(\\+?\\s*[\\d.]+\\s*(?:mil)?)\\s+vendidos?/i);
return { loja, lojaOficial, comissao: comissao != null && comissao > 0 && comissao <= 60 ? comissao : null, nota: nota != null && nota <= 5 ? nota : null, vendidos: mv ? mv[1].replace(/\\s+/g, ' ').trim() : null };
})()`;

/** Quem mais usa a mesma conta (cupons, ofertas) está navegando? Aí espera. */
function outrosOcupados() {
  try {
    return require("./ofertas").ocupado() || require("./cupons").estado().rodando;
  } catch {
    return false;
  }
}

async function rodar() {
  if (rodando || !PAINEL || outrosOcupados()) return ultimo;
  const h = new Date().getHours();
  if (h < 6) return ultimo; // de madrugada não
  const { itens } = await painel("GET", null, `?pendentes=${POR_RODADA}`).catch(() => ({ itens: [] }));
  if (!itens || !itens.length) return ultimo;
  rodando = true;
  const lidos = [];
  try {
    ultimo = { estado: "rodando", detalhe: `${itens.length} produto(s)`, at: new Date().toISOString() };
    for (const it of itens) {
      if (outrosOcupados()) break; // devolve o que leu e continua na próxima rodada
      const fim = await abrir(it.url, acaso(2500, 4500));
      const b = bloqueio(fim);
      if (b) {
        ultimo = { estado: b, detalhe: "Entre na conta de afiliado (Radar Ofertas) na janela do robô de Ofertas", at: new Date().toISOString() };
        break; // não marca como erro: tenta de novo depois
      }
      // rola um pouco, como uma pessoa, para a barra de afiliado e o vendedor carregarem
      await janela().webContents.executeJavaScript("window.scrollTo(0, 600)").catch(() => {});
      await espera(acaso(1200, 2200));
      const r = await janela().webContents.executeJavaScript(JS_LER).catch((e) => ({ erro: String((e && e.message) || e).slice(0, 120) }));
      lidos.push({ id: it.id, ...r, ...(r.erro || r.loja || r.comissao != null ? {} : { erro: "página sem vendedor nem comissão" }) });
      await espera(acaso(8000, 18000));
    }
    if (lidos.length) await painel("POST", { acao: "ler", itens: lidos }).catch(() => {});
    await abrir("about:blank", 0);
    if (ultimo.estado === "rodando") ultimo = { estado: "ok", detalhe: `${lidos.length} produto(s) lidos`, at: new Date().toISOString() };
  } catch (e) {
    if (lidos.length) await painel("POST", { acao: "ler", itens: lidos }).catch(() => {});
    ultimo = { estado: "erro", detalhe: String((e && e.message) || e).slice(0, 200), at: new Date().toISOString() };
  } finally {
    rodando = false;
  }
  return ultimo;
}

function iniciar(painelUrl) {
  PAINEL = painelUrl;
  setTimeout(() => rodar().catch(() => {}), 3 * 60 * 1000);
  setInterval(() => rodar().catch(() => {}), CADA);
}

module.exports = {
  iniciar,
  rodar,
  ocupado: () => rodando,
  estado: () => ({ ...ultimo, rodando }),
  sair: () => {
    saindo = true;
  },
};
