// Robô de Ofertas do dia do Mercado Livre (Arthur, 07/dez: "ofertas do dia é praticamente o que nosso grupo foi feito").
//
// A Railway não abre mercadolivre.com.br/ofertas (IP de servidor cai na verificação do ML), então o app do PC
// lê a página com o IP de casa, numa janela escondida com a conta de afiliado (Radar Ofertas), na mesma sessão
// do robô de cupons ("persist:ml-afiliado"). Navega como uma pessoa: uma página por vez, com pausas.
//
// A cada hora (6h–23h): lê as categorias ativas da lista do painel (Bebês toda hora, a geral a cada 3h, e o que mais for cadastrado).
// Cada página lida vai para o painel (/api/ofertas), que guarda, monta a grade e põe as novas na fila do dia.
const { BrowserWindow, session } = require("electron");

const PARTICAO = "persist:ml-afiliado";
const UMA_HORA = 60 * 60 * 1000;

let PAINEL = "";
let VERSAO = "";
let jan = null;
let saindo = false;
let rodando = false;
let ultimo = { estado: "parado", detalhe: "", at: null };
const ultimaVez = {}; // cat -> timestamp da última leitura ok

const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const acaso = (a, b) => a + Math.floor(Math.random() * (b - a));

function janela() {
  if (jan && !jan.isDestroyed()) return jan;
  jan = new BrowserWindow({
    width: 1280,
    height: 900,
    show: false,
    title: "Mercado Livre · Ofertas do dia (robô)",
    autoHideMenuBar: true,
    webPreferences: { partition: PARTICAO, contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  jan.on("close", (e) => {
    if (saindo) return;
    e.preventDefault();
    jan.hide();
  });
  jan.webContents.setWindowOpenHandler(({ url }) => {
    jan.loadURL(url);
    return { action: "deny" };
  });
  return jan;
}

async function abrir(url, respiro = 3000) {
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
  const r = await session.defaultSession.fetch(`${PAINEL}/api/ofertas${busca}`, {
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

// Lê os cards da página aberta. Primeiro o JSON dos cards (o mesmo modelo "polycard" do hub);
// se não achar, lê o HTML dos cards (.poly-card).
const JS_LER = `(()=>{
const at=(h,st)=>{let d=0,s=false;for(let e=st;e<h.length;e++){const c=h[e];if(s){if(c==='\\\\')e++;else if(c==='"')s=false}else if(c==='"')s=true;else if(c==='{')d++;else if(c==='}'&&--d===0){try{return JSON.parse(h.slice(st,e+1))}catch(x){return null}}}return null};
const out=new Map();
const tipoSelo=(txt,hl)=>{const h=String(hl||'').replace(/\\{[^}]*\\}/g,' ').replace(/\\s+/g,' ').trim();return /icon_thunder|rel[aâ]mpago|lightning/i.test(txt+' '+(hl||''))?'OFERTA RELÂMPAGO':h?h:/oferta do dia|deal_of_the_day/i.test(txt)?'OFERTA DO DIA':null};
const nota=(t)=>{const m=String(t||'').match(/(\\d(?:[.,]\\d)?) de 5/);const n=m?Number(m[1].replace(',','.')):NaN;return n>0&&n<=5?n:null};
const fill=(o)=>{if(!o||typeof o.text!=='string')return null;let t=o.text;for(const v of (o.values||[])){if(!v||!v.key)continue;let r='';if(v.price&&v.price.value!=null)r='R$ '+Number(v.price.value).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});else if(typeof v.text==='string')r=v.text;else if(v.label&&typeof v.label.text==='string')r=v.label.text;t=t.split('{'+v.key+'}').join(r)}return t.replace(/\\{[^}]*\\}/g,' ').replace(/\\s+/g,' ').trim()||null};
const textos=(x,acc=[],d=0)=>{if(!x||typeof x!=='object'||d>8)return acc;if(typeof x.text==='string'){const f=fill(x);if(f)acc.push(f)}for(const k in x){const v=x[k];if(v&&typeof v==='object')textos(v,acc,d+1)}return acc};
const extras=(c,comp)=>{const ts=textos(c.components||[]).concat(textos(c.widget_components||[]));const lj=textos(comp.seller||{})[0]||ts.find(t=>/^(por|vendido por)\\s/i.test(t))||null;
return {frete:ts.some(t=>/frete gr[aá]tis/i.test(t))||null,parcelas:textos(comp.installments||{}).concat(textos(comp.price||{}),ts).find(t=>/sem juros/i.test(t))||null,loja:lj?lj.replace(/^\\s*(por|vendido por)\\s+/i,'').trim()||null:null}};
const rotulo=(c)=>{const w=(c.widget_components||[]).find(x=>x&&x.type==='poly_label_component'&&x.id==='highlight')||((c.components||[]).find(x=>x&&x.type==='highlight')||{}).highlight||null;if(!w)return {txt:null,fim:null};const l=(w.labels||[])[0]||{};return {txt:l.text||w.text||null,fim:(w.countdown||{}).period_end||null}};
const html=document.documentElement.innerHTML;
let p=-1;
while((p=html.indexOf('{"metadata":{"id":"MLB',p+1))>=0){const c=at(html,p);if(!c||!c.metadata)continue;const id=c.metadata.id;if(out.has(id))continue;
const comp={};for(const x of (c.components||[]))comp[x.type]=x;const pr=(comp.price&&comp.price.price)||{};
const lab=((pr.discount_label||{}).text)||'';const m=lab.match(/(\\d{1,2})\\s*%/);
const rt=rotulo(c),sj=JSON.stringify(c),sl=tipoSelo(sj,rt.txt);const cup=comp.coupon||comp.coupons;const pic=((c.pictures||{}).pictures||[])[0];
out.set(id,{id,catalogo:c.metadata.product_id||null,titulo:((comp.title||{}).title||{}).text||'',de:(pr.previous_price||{}).value||null,por:(pr.current_price||{}).value||null,
pct:m?Number(m[1]):null,selo:sl,internacional:/internacional|international|\\bcbt\\b|_cbt|cbt_/i.test(sj)||null,...extras(c,comp),aval:nota(((comp.review_compacted||{}).review_compacted||{}).alt_text)||nota(sj),selo_fim:sl==='OFERTA RELÂMPAGO'?(rt.fim||(sj.match(/"period_end":"([^"]+)"/)||[])[1]||null):null,cupom:cup?JSON.stringify(cup).match(/"text":"([^"]{2,80})"/)?.[1]||null:null,
foto:pic?pic.id:null,url:c.metadata.url?('https://'+String(c.metadata.url).replace(/^https?:\\/\\//,'')):null})}
const via=out.size?'json':'html';
if(!out.size){
const valor=(el)=>{if(!el)return null;const f=(el.querySelector('.andes-money-amount__fraction')||{}).textContent||'';const c=(el.querySelector('.andes-money-amount__cents')||{}).textContent||'';const n=Number(f.replace(/\\./g,'')+(c?'.'+c:''));return n>0?n:null};
for(const card of document.querySelectorAll('.poly-card')){
const a=card.querySelector('a.poly-component__title, .poly-component__title a, a[href*="mercadolivre.com.br"]');if(!a)continue;const href=a.href||'';
const wid=(href.match(/[?&#](?:wid|item_id)=(MLB\\d+)/i)||href.match(/item_id%3A(MLB\\d+)/i)||href.match(/MLB-?(\\d{6,})/));
let id=wid?(wid[1].startsWith('MLB')?wid[1]:'MLB'+wid[1]):null;const cat=(href.match(/\\/p\\/(MLB\\d+)/)||[])[1]||null;if(!id)id=cat;if(!id||out.has(id))continue;
const dl=(card.querySelector('.andes-money-amount__discount')||{}).textContent||'';const m=dl.match(/(\\d{1,2})\\s*%/);
const img=card.querySelector('img');
out.set(id,{id,catalogo:cat,titulo:a.textContent.trim(),de:valor(card.querySelector('.andes-money-amount--previous')),por:valor(card.querySelector('.poly-price__current .andes-money-amount')),
pct:m?Number(m[1]):null,frete:/frete gr[aá]tis/i.test((card.querySelector('.poly-component__shipping')||{}).textContent||'')||null,parcelas:(((card.querySelector('.poly-price__installments')||{}).textContent||'').replace(/\\s+/g,' ').trim().match(/.*sem juros/i)||[])[0]||null,loja:(((card.querySelector('.poly-component__seller')||{}).textContent||'').replace(/\\s+/g,' ').replace(/^\\s*(por|vendido por)\\s+/i,'').trim())||null,internacional:/compra internacional/i.test(card.textContent||'')||/cbt|internacional/i.test(card.innerHTML||'')||null,aval:nota((card.querySelector('[aria-label*=" de 5"], .poly-reviews__rating, .andes-visually-hidden')||{}).textContent)||nota(card.innerHTML),selo:tipoSelo(card.textContent||'',((card.querySelector('.poly-component__highlight')||{}).textContent||'').trim()||null),
cupom:((card.querySelector('.poly-component__coupons, [class*="coupon"]')||{}).textContent||'').trim().slice(0,80)||null,
foto:img?(img.getAttribute('data-src')||img.src||null):null,url:href.split('#')[0]})}}
return {via,ofertas:[...out.values()]}})()`;

/** Lê uma categoria inteira, página por página, mandando cada página ao painel. */
async function lerCategoria(pag) {
  const vistos = new Set();
  let paginas = 0;
  for (let n = 1; n <= pag.maxPaginas; n++) {
    const url = n === 1 ? pag.url : `${pag.url}${pag.url.includes("?") ? "&" : "?"}page=${n}`;
    const fim = await abrir(url, acaso(2500, 4500));
    const b = bloqueio(fim);
    if (b) return { status: b, produtos: vistos.size, paginas };
    // rola a página como uma pessoa, para os cards de baixo carregarem
    await janela().webContents.executeJavaScript("window.scrollTo(0, document.body.scrollHeight * 0.5)").catch(() => {});
    await espera(acaso(800, 1600));
    await janela().webContents.executeJavaScript("window.scrollTo(0, document.body.scrollHeight)").catch(() => {});
    await espera(acaso(800, 1600));
    const r = await janela().webContents.executeJavaScript(JS_LER).catch(() => ({ ofertas: [] }));
    const novos = r.ofertas.filter((o) => !vistos.has(o.id));
    if (!novos.length) break; // acabou (ou a página repetiu a anterior)
    novos.forEach((o, k) => {
      vistos.add(o.id);
      o.pos = vistos.size - novos.length + k + 1;
    });
    paginas++;
    await painel("POST", { acao: "pagina", cat: pag.cat, pagina: n, ofertas: novos }).catch(() => {});
    await espera(acaso(5000, 10000));
  }
  return { status: "ok", produtos: vistos.size, paginas };
}

async function rodar(motivo = "hora", forcarTodas = false) {
  if (rodando || !PAINEL) return ultimo;
  rodando = true;
  try {
    // não navega junto com o robô de cupons (mesma conta): espera ele terminar, até 15 min
    const cupons = require("./cupons");
    for (let i = 0; i < 90 && (cupons.estado().rodando || require("./detalhes").ocupado()); i++) await espera(10000);
    const { plano } = await painel("GET");
    // o servidor diz se está na hora (horários fixos, pela última leitura gravada lá); sem esse dado, pela idade
    const devidas = plano.paginas.filter((pag) =>
      forcarTodas ? true : typeof pag.devido === "boolean" ? pag.devido : Date.now() - (ultimaVez[pag.cat] || 0) >= pag.cadaHoras * UMA_HORA - 5 * 60 * 1000,
    );
    if (!devidas.length) {
      // nada a ler: só dá sinal de vida ao painel uma vez por hora
      if (!ultimo.at || Date.now() - Date.parse(ultimo.at) > 50 * 60 * 1000 || ultimo.estado !== "ok") await status("ok", "Nada a ler agora");
      return ultimo;
    }
    await status("rodando", motivo);
    const partes = [];
    for (const pag of devidas) {
      const r = await lerCategoria(pag);
      await painel("POST", { acao: "fim", cat: pag.cat, status: r.status, produtos: r.produtos, paginas: r.paginas }).catch(() => {});
      if (r.status !== "ok") {
        await status(r.status, r.status === "captcha" ? "O ML pediu verificação: resolva na janela do robô (já aberta na VPS)" : "Entre na conta de afiliado (Radar Ofertas) na janela do robô (já aberta na VPS)");
        mostrar().catch(() => {}); // sem tela de Ofertas no painel: a janela do ML aparece sozinha na VPS
        return ultimo;
      }
      ultimaVez[pag.cat] = Date.now();
      partes.push(`${pag.nome || pag.cat}: ${r.produtos} produtos`);
    }
    await abrir("about:blank", 0);
    await status("ok", partes.length ? partes.join(" · ") : "Nada a ler nesta hora");
  } catch (e) {
    await status("erro", String((e && e.message) || e).slice(0, 200));
  } finally {
    rodando = false;
  }
  return ultimo;
}

/** Pedido avulso feito pelo painel (ler uma categoria qualquer agora), a qualquer hora. */
async function rodarPedido() {
  if (rodando || !PAINEL) return;
  const { pedido } = await painel("GET", null, "?pedido=1").catch(() => ({ pedido: null }));
  if (!pedido || rodando) return;
  rodando = true;
  try {
    const cupons = require("./cupons");
    for (let i = 0; i < 90 && (cupons.estado().rodando || require("./detalhes").ocupado()); i++) await espera(10000);
    await status("rodando", `pedido: ${pedido.cat}`);
    const r = await lerCategoria(pedido);
    await painel("POST", { acao: "fim", cat: pedido.cat, status: r.status, produtos: r.produtos, paginas: r.paginas }).catch(() => {});
    await painel("POST", { acao: "pedidoFeito", id: pedido.id }).catch(() => {});
    await abrir("about:blank", 0);
    if (r.status !== "ok") {
      await status(r.status, r.status === "captcha" ? "O ML pediu verificação: resolva na janela do robô (já aberta na VPS)" : "Entre na conta de afiliado (Radar Ofertas) na janela do robô (já aberta na VPS)");
      mostrar().catch(() => {}); // sem tela de Ofertas no painel: a janela do ML aparece sozinha na VPS
    } else await status("ok", `pedido ${pedido.cat}: ${r.produtos} produtos`);
  } catch (e) {
    await status("erro", String((e && e.message) || e).slice(0, 200));
  } finally {
    rodando = false;
  }
}

async function mostrar() {
  const w = janela();
  const atual = w.webContents.getURL();
  if (!atual || atual === "about:blank") await abrir("https://www.mercadolivre.com.br/ofertas?category=MLB1384", 0);
  w.show();
  w.focus();
}

/** Confere a sessão do ML com uma página só; se o ML pede login ou verificação, mostra a janela do robô. */
async function verificar() {
  if (rodando || !PAINEL) return ultimo;
  rodando = true;
  try {
    const fim = await abrir(`https://www.mercadolivre.com.br/ofertas?category=MLB1384`, 3000);
    const b = bloqueio(fim);
    if (b) {
      await status(b, b === "captcha" ? "O ML pediu verificação: resolva na janela do robô (já aberta na VPS)" : "Entre na conta de afiliado (Radar Ofertas) na janela do robô (já aberta na VPS)");
      janela().show();
      janela().focus();
    } else {
      await status("ok", "Sessão do ML ok");
      await abrir("about:blank", 0);
    }
  } catch (e) {
    await status("erro", String((e && e.message) || e).slice(0, 200));
  } finally {
    rodando = false;
  }
  return ultimo;
}

function iniciar(painelUrl, versao) {
  PAINEL = painelUrl;
  VERSAO = versao || "";
  const tick = () => {
    const h = new Date().getHours();
    if (h >= 6 && h < 23) rodar("hora").catch(() => {});
  };
  // começa 2 min depois de abrir o app; o robô de cupons começa em 3 min e os dois revezam pela fila de eventos
  setTimeout(() => {
    const h = new Date().getHours();
    // ao abrir o app: dentro do horário lê normal; fora dele só confere a sessão (uma página)
    (h >= 6 && h < 23 ? rodar("hora") : verificar()).catch(() => {});
  }, 2 * 60 * 1000);
  setInterval(tick, 10 * 60 * 1000); // confere a cada 10 min; o painel diz quando ler (6h50, 12h50, 18h50…)
  // pedidos do painel ("ler a categoria X agora"): confere a cada minuto
  setInterval(() => rodarPedido().catch(() => {}), 60 * 1000);
}

module.exports = {
  iniciar,
  ocupado: () => rodando,
  rodar,
  mostrar,
  verificar,
  estado: () => ({ ...ultimo, rodando }),
  sair: () => {
    saindo = true;
  },
};
