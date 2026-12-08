// Robô de cupons do Mercado Livre (Arthur, 07/dez).
//
// A Railway não abre páginas do ML (cai na verificação "web-risk"), então o app do PC faz essa parte
// com o IP de casa: uma janela escondida, com a conta de afiliado (Radar Ofertas) logada numa sessão
// só dela ("persist:ml-afiliado", separada do painel e de qualquer Chrome).
//
// A cada hora (7h–23h), devagar:
// 1. lê a página de Cupons do ML (todos os cupons liberados) e "Meus cupons" (códigos ativados);
// 2. pergunta ao painel quais produtos vão sair na grade e abre a página de cada um,
//    mandando o que ela mostra de cupom. O painel põe o cupom no post na hora de enviar.
const { BrowserWindow, session } = require("electron");

const PARTICAO = "persist:ml-afiliado";
const ML = "https://www.mercadolivre.com.br";
const UMA_HORA = 60 * 60 * 1000;

let PAINEL = "";
let VERSAO = "";
let jan = null;
let saindo = false;
let rodando = false;
let ultimo = { estado: "parado", detalhe: "", at: null };

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const acaso = (a, b) => a + Math.floor(Math.random() * (b - a));

function janela() {
  if (jan && !jan.isDestroyed()) return jan;
  jan = new BrowserWindow({
    width: 1200,
    height: 850,
    show: false,
    title: "Mercado Livre · conta de afiliado (robô de cupons)",
    autoHideMenuBar: true,
    webPreferences: { partition: PARTICAO, contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  // fechar só esconde: a janela é do robô
  jan.on("close", (e) => {
    if (saindo) return;
    e.preventDefault();
    jan.hide();
    setTimeout(() => rodar("login").catch(() => {}), 3000);
  });
  jan.webContents.setWindowOpenHandler(({ url }) => {
    jan.loadURL(url);
    return { action: "deny" };
  });
  return jan;
}

/** Abre a URL na janela do robô e espera carregar (com um respiro para a página montar). */
async function abrir(url, respiro = 2500) {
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

// ---------- conversa com o painel (sessão padrão do app = login do painel) ----------
async function painel(metodo, corpo) {
  const r = await session.defaultSession.fetch(`${PAINEL}/api/cupons/robo`, {
    method: metodo,
    headers: { "content-type": "application/json" },
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`painel ${r.status}`);
  return r.json();
}

async function status(estado, detalhe = "") {
  ultimo = { estado, detalhe, at: new Date().toISOString() };
  await painel("POST", { acao: "status", estado, detalhe, versao: VERSAO }).catch(() => {});
}

// ---------- leitura das páginas (roda dentro da página do ML, com a sessão dela) ----------
const JS_COMUM = `
const at=(h,st)=>{let d=0,s=false;for(let e=st;e<h.length;e++){const c=h[e];if(s){if(c==='\\\\')e++;else if(c==='"')s=false}else if(c==='"')s=true;else if(c==='{')d++;else if(c==='}'&&--d===0){try{return JSON.parse(h.slice(st,e+1))}catch(x){return null}}}return null};
const all=(h,m)=>{const o=[];let p=-1;while((p=h.indexOf(m,p+1))>=0){const x=at(h,p);if(x)o.push(x)}return o};
`;

/** Página de Cupons (todas as categorias e a vertical de bebês), até 10 páginas cada. */
const JS_CUPONS = `(async()=>{${JS_COMUM}
const out=new Map();let bloq=null;
for(const base of ['${ML}/cupons/filter?all=true','${ML}/cupons/filter?all=true&tb_vertical=true']){
for(let pg=1;pg<=10;pg++){const r=await fetch(pg===1?base:base+'&page='+pg,{credentials:'include'});const h=await r.text();
if(/captcha|web-risk|account-verification/.test(r.url)){bloq='captcha';break}if(/login|identification/.test(r.url)){bloq='sem_login';break}
const cards=new Map();for(const c of all(h,'{"campaignId":"'))cards.set(String(c.campaignId),c);const antes=out.size;
for(const o of all(h,'{"campaign_id":"')){const id=String(o.campaign_id);if(out.has(id))continue;const c=cards.get(id)||{};
const cont=((o.segmentations||{}).containers||[]).map(x=>x&&x.name).find(Boolean)||null;
out.set(id,{campaignId:id,title:(c.title&&c.title.text)||'',createdBy:o.created_by||null,activation:c.activationType||null,code:c.code||null,
discountType:o.discount_type==='FIXED'?'FIXED':'PERCENT',value:Number(o.discount_value)||0,minAmount:Number(o.min_amount)||null,
cap:(c.amount&&c.amount.capAmount)||null,expires:(c.futureCouponInfo&&c.futureCouponInfo.expiration_date)||null,container:cont})}
if(out.size===antes)break;await new Promise(r=>setTimeout(r,1200+Math.random()*1500))}}
return {bloq,cupons:[...out.values()]}})()`;

/** Meus cupons: códigos ativados na conta (campanha, mínimo, limite, validade). */
const JS_MEUS = `(async()=>{${JS_COMUM}
const r=await fetch('${ML}/cupons/active',{credentials:'include'});const h=await r.text();
if(!/Meus cupons/i.test(h))return {bloq:'sem_login',cupons:[]};
return {bloq:null,cupons:all(h,'{"campaignId":"').filter(c=>c.activationType==='INPUT_CODE'&&c.code).map(c=>({code:String(c.code).toUpperCase(),campaignId:String(c.campaignId),
title:(c.title&&c.title.text)||null,minAmount:(c.amount&&c.amount.minAmount)||null,cap:(c.amount&&c.amount.capAmount)||null,expires:(c.futureCouponInfo&&c.futureCouponInfo.expiration_date)||null}))}})()`;

/** Página do produto já aberta: linhas visíveis com cupom e as campanhas de cupom do JSON da página. */
const JS_PRODUTO = `(()=>{const ls=document.body.innerText.split('\\n').map(s=>s.trim()).filter(Boolean);const linhas=[];
for(let i=0;i<ls.length;i++){if(!/cupo[mn]/i.test(ls[i])||ls[i].length>160)continue;linhas.push((ls[i]+' '+(ls[i+1]||'')+' '+(ls[i+2]||'')).slice(0,200))}
const h=document.documentElement.innerHTML;const ids=new Set();
for(const m of h.matchAll(/"coupons":\\[([^\\]]*)\\]/g))for(const x of m[1].matchAll(/"id":"(\\d{5,12})"/g))ids.add(x[1]);
for(const m of h.matchAll(/"campaigns":\\[([^\\]]*)\\]/g))for(const x of m[1].matchAll(/"id":"(\\d{5,12})","type":"MELI_COUPON"/g))ids.add(x[1]);
const raw=(h.match(/.{0,60}"coupon[a-z_]{0,30}":.{0,300}/gi)||[]).slice(0,6).join('\\n');
return {linhas:[...new Set(linhas)].slice(0,20),campanhas:[...ids],raw}})()`;

// ---------- uma rodada ----------
async function rodar(motivo = "hora") {
  if (rodando || !PAINEL) return ultimo;
  rodando = true;
  try {
    // O painel decide o que ler: a página de Cupons no máximo a cada 3h e produtos só com a chave ligada.
    const plano = await painel("GET").catch(() => ({}));
    const { pendentes = [] } = plano;
    const lerPagina = motivo !== "hora" || plano.lerPagina !== false;
    if (!lerPagina && !pendentes.length) return ultimo;
    await status("rodando", motivo);
    const w = janela();
    const c = { cupons: [] };
    const m = { cupons: [] };
    if (lerPagina) {
    const url = await abrir(`${ML}/cupons`);
    const b = bloqueio(url);
    if (b) {
      await status(b, b === "captcha" ? "O ML pediu verificação: abra a janela do robô e resolva" : "Entre na conta de afiliado (Radar Ofertas) na janela do robô");
      return ultimo;
    }

    // 1. Cupons liberados e Meus cupons
    const lidos = await w.webContents.executeJavaScript(JS_CUPONS).catch((e) => ({ bloq: null, erro: e.message, cupons: [] }));
    if (lidos.bloq) {
      await status(lidos.bloq, "A página de Cupons não abriu");
      return ultimo;
    }
    c.cupons = lidos.cupons || [];
    if (c.cupons.length) await painel("POST", { acao: "pagina", cupons: c.cupons }).catch(() => {});
    const meus = await w.webContents.executeJavaScript(JS_MEUS).catch(() => ({ cupons: [] }));
    m.cupons = meus.cupons || [];
    if (m.cupons.length) await painel("POST", { acao: "meus", cupons: m.cupons }).catch(() => {});
    }

    // 2. Produtos da grade (só com a chave "Cupom nos posts" ligada)
    let feitos = 0;
    let lote = [];
    for (const p of pendentes) {
      await espera(acaso(3500, 7000));
      const fim = await abrir(p.url, 3000);
      const bq = bloqueio(fim);
      if (bq) {
        if (lote.length) await painel("POST", { acao: "produtos", produtos: lote }).catch(() => {});
        await status(bq, `Parou no produto ${p.pkey}: ${bq === "captcha" ? "o ML pediu verificação" : "sessão saiu"}`);
        return ultimo;
      }
      const r = await w.webContents.executeJavaScript(JS_PRODUTO).catch(() => null);
      if (r) lote.push({ pkey: p.pkey, url: p.url, ...r });
      feitos++;
      if (lote.length >= 5) {
        await painel("POST", { acao: "produtos", produtos: lote }).catch(() => {});
        lote = [];
      }
    }
    if (lote.length) await painel("POST", { acao: "produtos", produtos: lote }).catch(() => {});
    await abrir("about:blank", 0);
    await status("ok", `${c.cupons.length} cupons na página, ${m.cupons.length} códigos ativos, ${feitos} produtos conferidos`);
  } catch (e) {
    await status("erro", String((e && e.message) || e).slice(0, 200));
  } finally {
    rodando = false;
  }
  return ultimo;
}

/** Mostra a janela do robô (entrar na conta de afiliado ou resolver verificação). */
async function mostrar() {
  const w = janela();
  const atual = w.webContents.getURL();
  if (!atual || atual === "about:blank") await abrir(`${ML}/afiliados/hub`, 0);
  w.show();
  w.focus();
}

function iniciar(painelUrl, versao) {
  PAINEL = painelUrl;
  VERSAO = versao || "";
  const tick = () => {
    const h = new Date().getHours();
    if (h >= 7 && h < 23) rodar("hora").catch(() => {});
  };
  setTimeout(tick, 3 * 60 * 1000);
  setInterval(tick, UMA_HORA);
}

module.exports = {
  iniciar,
  rodar,
  mostrar,
  estado: () => ({ ...ultimo, rodando }),
  sair: () => {
    saindo = true;
  },
};
