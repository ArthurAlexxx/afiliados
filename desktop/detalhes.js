// Robô de detalhes do produto: loja (e se é Loja oficial), frete grátis, parcelas sem juros, nota e vendidos.
// Isso só aparece na página do produto, e a Railway não abre essa página (verificação do ML), então o app
// abre as páginas que o painel pede (/api/detalhes?pendentes=), devagar, logado na conta de afiliado
// (mesma sessão dos outros robôs), e devolve em lotes. Uns 150 produtos por dia (os da grade).
const { session } = require("electron");

// Por requisição (Arthur, 08/dez): sem janela, sem renderizar. Usa a mesma sessão (cookies) do robô de Ofertas
// e o IP da VPS; lê o HTML da página do produto e procura frete grátis, parcelas sem juros, loja, nota e vendidos.
const PARTICAO = "persist:ml-afiliado";
// Arthur, 10/dez: a galeria do anúncio escolhe a foto do post das fontes, que espera por ela na fila (painel lib/fotofonte).
// Por isso a fila é conferida a cada 20 s (só uma consulta ao painel) e cada página lida volta na hora, uma por vez;
// entre uma página e outra continua o respiro de pessoa (20 a 60 s), então o ML não vê mais acessos que antes.
const CADA = 20 * 1000;
const POR_RODADA = 1;
const PAUSA_CAPTCHA = 3 * 60 * 60 * 1000; // caiu na verificação: para 3h (as Ofertas do dia têm prioridade)

let PAINEL = "";
let rodando = false;
let parado = 0; // até quando fica parado depois de um captcha
let livreEm = 0; // respiro entre uma página do ML e a próxima
let ultimo = { estado: "parado", detalhe: "", at: null };

const acaso = (a, b) => a + Math.floor(Math.random() * (b - a));

const bloqueio = (url) => (/captcha|web-risk|account-verification|security\/challenge|gz\/account-verification/i.test(url) ? "captcha" : /\/login|identification|registration/i.test(url) ? "sem_login" : null);

/** Baixa a página do produto com a sessão do ML. Devolve { url final, html }. */
async function baixar(url) {
  const ses = session.fromPartition(PARTICAO);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 30000);
  try {
    const r = await ses.fetch(url, {
      headers: { accept: "text/html,application/xhtml+xml", "accept-language": "pt-BR,pt;q=0.9" },
      redirect: "follow",
      signal: ctl.signal,
    });
    const html = await r.text();
    return { url: r.url || url, status: r.status, html };
  } finally {
    clearTimeout(t);
  }
}

const decode = (s) =>
  s.replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

/** Texto visível aproximado da página (sem scripts/estilos), na ordem do HTML. */
function textoDe(html) {
  return decode(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<(?:br|\/p|\/div|\/li|\/h\d)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*/g, "\n");
}

const numero = (s) => {
  if (s == null) return null;
  const n = Number(String(s).replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

/** Lê o que interessa do HTML da página do produto. Só a parte de cima (produto principal), não as recomendações. */
function ler(html) {
  const txt = textoDe(html);
  // corta antes dos blocos de outros produtos
  const corte = txt.search(/Produtos relacionados|Quem viu este produto|Quem comprou este produto|Produtos patrocinados|Publicações do vendedor|Ver mais produtos do vendedor/i);
  const topo = (corte > 0 ? txt.slice(0, corte) : txt.slice(0, 15000)).replace(/\n/g, " ");
  // frete grátis do produto principal
  const frete = /(Frete|Envio|Chegar[áa]|Entrega)\s+gr[áa]tis/i.test(topo) ? true : null;
  // parcelas sem juros: "em 10x R$ 4 51 sem juros" (centavos vêm noutra tag)
  let parcelas = null;
  const pm = topo.match(/(\d{1,2})\s*x\s*(?:de\s*)?R\$\s*([\d.]+)(?:\s*[,]?\s*(\d{2}))?\s+sem juros/i);
  if (pm) parcelas = `${pm[1]}x R$ ${pm[2]}${pm[3] ? "," + pm[3] : ""} sem juros`;
  if (!parcelas) {
    // JSON da página (preço do produto principal vem primeiro): {"installments":10,"installment_amount":4.51,...,"is_free_installment":true}
    const re = /"installments"\s*:\s*(\d{1,2})\s*,\s*"installment_amount"\s*:\s*([\d.]+)[^{}]{0,300}?"is_free_installment"\s*:\s*(true|false)/;
    const m = html.match(re);
    if (m && m[3] === "true" && Number(m[1]) > 1) parcelas = `${m[1]}x R$ ${Number(m[2]).toFixed(2).replace(".", ",")} sem juros`;
  }
  if (!parcelas) {
    // JSON da página: {"quantity":10,"amount":4.51,...,"rate":0} (rate 0 = sem juros), em qualquer ordem
    const re = /\{[^{}]{0,400}?"quantity"\s*:\s*(\d{1,2})[^{}]{0,400}?\}/g;
    let m;
    while (!parcelas && (m = re.exec(html))) {
      const bloco = m[0];
      const am = bloco.match(/"amount"\s*:\s*([\d.]+)/);
      const semJuros = /"rate"\s*:\s*0(?:\.0+)?\b|"interest_free"\s*:\s*true|sem juros/i.test(bloco);
      if (am && semJuros && Number(m[1]) > 1) parcelas = `${m[1]}x R$ ${Number(am[1]).toFixed(2).replace(".", ",")} sem juros`;
    }
  }
  // loja
  let loja = null;
  const lm = topo.match(/Vendido por\s+(.{2,60}?)(?=\s+(?:MercadoL[ií]der|\+?\d|Loja oficial|Ver mais|Vendedor|$))/i) || topo.match(/Loja oficial\s+(.{2,40}?)(?=\s+(?:\+?\d|Ver|Visitar|$))/i);
  if (lm) loja = lm[1].trim();
  if (!loja) {
    const m = html.match(/"(?:seller_name|official_store_name|nickname)"\s*:\s*"([^"]{2,60})"/);
    if (m) loja = decode(m[1]);
  }
  if (loja)
    loja =
      loja
        .replace(/^(?:Vendido por|Por|de|do|da)\s+/i, "")
        .replace(/\s*Loja oficial.*$/i, "")
        .replace(/\s+(?:Novo|Usado|Recondicionado)\b.*$/i, "")
        .replace(/\s*\|.*$/, "")
        .replace(/\s{2,}.*$/, "")
        .replace(/\s*Devolu[çc][ãa]o gr[áa]tis.*$/i, "")
        .trim() || null;
  const lojaOficial = /Loja oficial/i.test(topo) || /"official_store_id"\s*:\s*\d+/.test(html);
  // nota e vendidos
  const nm = topo.match(/\b([1-5][.,]\d)\s*(?:\(\s*[\d.]+\s*\)|de 5|Classifica)/) || html.match(/"rating_average"\s*:\s*([1-5](?:\.\d+)?)/);
  const nota = nm ? numero(nm[1]) : null;
  const vm = topo.match(/(\+?\s*[\d.]+\s*(?:mil)?)\s+vendidos?/i);
  const { preco, precoOriginal } = precosDe(html);
  return {
    preco,
    precoOriginal,
    fotos: fotosDe(html),
    cupons: cuponsDe(topo, html),
    loja,
    lojaOficial,
    frete,
    parcelas,
    nota: nota != null && nota > 0 && nota <= 5 ? nota : null,
    vendidos: vm ? vm[1].replace(/\s+/g, " ").trim() : null,
  };
}

/**
 * Preço do produto principal e o preço riscado ("Antes") que a própria página mostra (Arthur, 10/dez: o post
 * sem DE precisa de um DE real, nunca inventado). Só o primeiro de cada: o produto principal vem antes das recomendações.
 */
function precosDe(html) {
  const num = (x) => {
    const n = Number(x);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
  };
  const preco =
    num(html.match(/<meta[^>]+itemprop=["']price["'][^>]+content=["']([\d.]+)["']/i)?.[1]) ??
    num(html.match(/"price"\s*:\s*\{\s*"type"\s*:\s*"price"\s*,\s*"value"\s*:\s*([\d.]+)/)?.[1]);
  // "Antes: 249 reais com 90 centavos" (rótulo do preço riscado) ou o original_price do estado da página
  const antes = html.match(/aria-label=["']Antes:\s*([\d.]+)\s*reais(?:\s*com\s*(\d{1,2})\s*centavos)?/i);
  let original = antes ? reais(antes[1], antes[2] ? antes[2].padStart(2, "0") : null) : null;
  if (original == null) original = num(html.match(/"original_(?:price|value)"\s*:\s*([\d.]+)/)?.[1]);
  const valido = preco && original && original > preco && original < preco * 5;
  return { preco, precoOriginal: valido ? original : null };
}

const reais = (inteiro, cent) => {
  const n = numero(`${inteiro}${cent ? "," + cent : ""}`);
  return n != null && n > 0 ? Math.round(n * 100) / 100 : null;
};

/** Condição do cupom em poucas palavras, para o post ("seguindo a loja"); sem condição conhecida, null. */
function condicaoDe(trecho) {
  // só o trecho deste cupom: para antes do próximo cupom ou desconto
  const t = String(trecho || "").split(/cupo[mn]|\d{1,2}\s*%/i)[0];
  if (/seguir a loja|seguindo a loja|siga a loja/i.test(t)) return "seguindo a loja";
  if (/primeira compra/i.test(t)) return "na primeira compra";
  if (/Mercado Pago/i.test(t)) return "pagando com Mercado Pago";
  if (/meli\+|meli plus/i.test(t)) return "para assinantes Meli+";
  const m = t.match(/(?:acima de|a partir de|m[ií]nim[ao] de)\s*R\$\s*([\d.]+(?:,\d{2})?)/i);
  if (m) return `em compras acima de R$ ${m[1]}`;
  return null;
}

/**
 * Cupons da página do produto (Arthur, 09/dez: "R$ 126,47 com Cupom por seguir a loja"): o preço final com
 * cupom e a condição, ou o desconto do cupom (% ou R$). Só o bloco do produto principal (topo), não as
 * recomendações nem o cartão do Mercado Pago ("R$ 20 OFF" sem a palavra cupom). Depois o JSON da página,
 * para o caso de o bloco do cupom não vir no HTML (rótulo com {price} e o valor ao lado).
 */
function cuponsDe(topo, html) {
  const out = [];
  const add = (c) => {
    if (!c.final && !c.pct && !c.valor) return;
    if (out.some((o) => o.final === c.final && o.pct === c.pct && o.valor === c.valor)) return;
    out.push(c);
  };
  // "R$ 126 47 com Cupom por seguir a loja" (os centavos vêm noutra tag)
  for (const m of topo.matchAll(/R\$\s*([\d.]+)(?:\s*,?\s*(\d{2}))?\s+com\s+cupo[mn]([^]{0,60})/gi))
    add({ final: reais(m[1], m[2]), pct: null, valor: null, condicao: condicaoDe(m[3]), texto: m[0].replace(/\s+/g, " ").slice(0, 120) });
  // "Cupom 10% OFF", "10% OFF com cupom", "R$ 15 OFF com cupom", "Cupom de R$ 15"
  for (const m of topo.matchAll(/cupo[mn][^%$]{0,25}?(\d{1,2})\s*%\s*OFF([^]{0,60})|(\d{1,2})\s*%\s*OFF\s+(?:com|no|usando)\s+(?:o\s+)?cupo[mn]([^]{0,60})/gi))
    add({ final: null, pct: Number(m[1] || m[3]), valor: null, condicao: condicaoDe(m[2] || m[4]), texto: m[0].replace(/\s+/g, " ").slice(0, 120) });
  for (const m of topo.matchAll(/R\$\s*([\d.]+)(?:\s*,?\s*(\d{2}))?\s*OFF\s+(?:com|no|usando)\s+(?:o\s+)?cupo[mn]([^]{0,60})|cupo[mn]\s+de\s+R\$\s*([\d.]+)(?:\s*,?\s*(\d{2}))?\s*(?:OFF)?([^]{0,60})/gi))
    add({ final: null, pct: null, valor: m[1] ? reais(m[1], m[2]) : reais(m[4], m[5]), condicao: condicaoDe(m[3] || m[6]), texto: m[0].replace(/\s+/g, " ").slice(0, 120) });
  if (!out.length) {
    // JSON: {"text":"{price} com Cupom por seguir a loja","values":{"price":{"value":126.47,...}}}
    for (const m of html.matchAll(/"text"\s*:\s*"([^"]{0,160}cupo[mn][^"]{0,160})"/gi)) {
      const rotulo = decode(m[1]);
      if (/esgot|acab|indispon/i.test(rotulo)) continue;
      const perto = html.slice(m.index, m.index + 800);
      const v = perto.match(/"value"\s*:\s*([\d.]+)/);
      const pct = rotulo.match(/(\d{1,2})\s*%\s*OFF/i);
      if (/\{[a-z_]+\}\s*com\s+cupo[mn]/i.test(rotulo) && v) add({ final: Number(v[1]), pct: null, valor: null, condicao: condicaoDe(rotulo.replace(/^.*?cupo[mn]/i, "")), texto: rotulo.slice(0, 120) });
      else if (pct) add({ final: null, pct: Number(pct[1]), valor: null, condicao: condicaoDe(rotulo.slice(pct.index + pct[0].length)), texto: rotulo.slice(0, 120) });
    }
  }
  return out.slice(0, 4);
}

/**
 * Galeria de fotos do anúncio (agente de fotos, 08/dez): os ids das fotos do produto principal, na ordem do vendedor.
 * Primeiro o JSON da página ("pictures":[{"id":"868454-MLB111053855207_042026",...}]); senão a galeria do topo
 * (ui-pdp-gallery). Não pega fotos das recomendações. Mesma página que já é lida: nenhum acesso a mais ao ML.
 */
function fotosDe(html) {
  const ID = /(?<!\d)(\d{5,7}-ML[A-Z]\d{6,}_\d{6})(?!\d)/g;
  let ids = [];
  const pj = html.indexOf('"pictures":[');
  if (pj >= 0) {
    const fim = html.indexOf("]", pj);
    const bloco = html.slice(pj, fim > pj ? Math.min(fim + 1, pj + 20000) : pj + 6000);
    for (const m of bloco.matchAll(/"id"\s*:\s*"(\d{5,7}-ML[A-Z]\d{6,}_\d{6})"/g)) ids.push(m[1]);
  }
  if (ids.length < 2) {
    const g = html.search(/ui-pdp-gallery/);
    if (g >= 0) {
      ids = [];
      const regiao = html.slice(g, g + 40000);
      const corte = regiao.search(/ui-pdp-(?:header|price|container__row--price|short-description)|ui-vpp-highlighted/);
      for (const m of (corte > 0 ? regiao.slice(0, corte) : regiao).matchAll(ID)) ids.push(m[1]);
    }
  }
  return [...new Set(ids)].slice(0, 12).map((id) => `https://http2.mlstatic.com/D_NQ_NP_2X_${id}-F.jpg`);
}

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

/** Quem mais usa a mesma conta (cupons, ofertas) está navegando? Aí espera. */
function outrosOcupados() {
  try {
    return require("./ofertas").ocupado() || require("./cupons").estado().rodando;
  } catch {
    return false;
  }
}

async function rodar() {
  if (rodando || !PAINEL || outrosOcupados() || Date.now() < parado || Date.now() < livreEm) return ultimo;
  const h = new Date().getHours();
  if (h < 6 || h >= 22) return ultimo; // de madrugada não
  const { itens } = await painel("GET", null, `?pendentes=${POR_RODADA}`).catch(() => ({ itens: [] }));
  if (!itens || !itens.length) return ultimo;
  rodando = true;
  const lidos = [];
  let diag = "";
  try {
    ultimo = { estado: "rodando", detalhe: `${itens.length} produto(s)`, at: new Date().toISOString() };
    for (const it of itens) {
      if (outrosOcupados()) break; // devolve o que leu e continua na próxima rodada
      let pg;
      try {
        pg = await baixar(it.url);
      } catch (e) {
        lidos.push({ id: it.id, erro: String((e && e.message) || e).slice(0, 120) });
        livreEm = Date.now() + acaso(20000, 40000);
        continue;
      }
      const b = bloqueio(pg.url) || (pg.status === 403 || /account-verification|captcha/i.test(pg.html.slice(0, 5000)) ? "captcha" : null);
      if (b) {
        if (b === "captcha") parado = Date.now() + PAUSA_CAPTCHA;
        ultimo = { estado: b, detalhe: b === "captcha" ? "O ML pediu verificação na página do produto: parado por 3h" : "Sem login na conta de afiliado", at: new Date().toISOString() };
        await painel("POST", { acao: "estado", estado: b, detalhe: ultimo.detalhe }).catch(() => {}); // sininho + aviso no celular
        break; // não marca como erro: tenta de novo depois
      }
      const r = ler(pg.html);
      if (!diag && !r.cupons.length && /com\s+cupo[mn]|cupo[mn]\s+de|por seguir a loja/i.test(pg.html)) {
        // amostra para ajustar a leitura dos cupons: a página fala de cupom e a leitura não achou
        const i = pg.html.search(/com\s+cupo[mn]|por seguir a loja|cupo[mn]\s+de/i);
        diag = `${it.id} CUPOM: ` + pg.html.slice(Math.max(0, i - 700), i + 300);
      }
      if (!diag && !r.parcelas) {
        // amostra para ajustar a leitura das parcelas: perto de "sem juros" e de "is_free_installment":true
        const i = pg.html.search(/sem juros/i);
        const j = pg.html.search(/"is_free_installment"\s*:\s*true/);
        diag =
          `${it.id} http ${pg.status} ${pg.html.length}b fotos:${r.fotos.length} | SEMJUROS: ` +
          (i >= 0 ? pg.html.slice(Math.max(0, i - 500), i + 100) : "nenhum") +
          " | FREE: " +
          (j >= 0 ? pg.html.slice(Math.max(0, j - 400), j + 60) : "nenhum");
      }
      lidos.push({ id: it.id, ...r, ...(r.loja || r.frete || r.parcelas ? {} : { erro: `página sem loja, frete nem parcelas (http ${pg.status})` }) });
      // devagar, como uma pessoa: 20 a 60 s até a próxima página
      livreEm = Date.now() + acaso(20000, 60000);
    }
    if (lidos.length) await painel("POST", { acao: "ler", itens: lidos }).catch(() => {});
    if (ultimo.estado === "rodando") {
      ultimo = { estado: "ok", detalhe: `${lidos.length} produto(s) lidos`, at: new Date().toISOString() };
      await painel("POST", { acao: "estado", estado: "ok", detalhe: ultimo.detalhe, diag }).catch(() => {});
    }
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
  sair: () => {},
  ler, // para teste
};
