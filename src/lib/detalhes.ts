/**
 * Loja e comissão de cada produto da grade (Arthur, 07/dez): só aparecem na página do produto,
 * que o servidor não abre (cai na verificação do ML). Quem abre é o robô da VPS (navegador logado
 * como afiliado): o painel deixa a lista de produtos pendentes, o robô lê cada página e devolve
 * loja, se é loja oficial, % de comissão da barra de afiliado, nota e vendidos.
 *
 * Arthur, 08/dez: "pra termos isso precisamos da página do produto, pegue de lá" — volta a valer para
 * frete grátis, parcelamento sem juros e loja de TODOS os posts. O painel pede só os produtos que vão
 * sair nas próximas horas (perto do envio), e o robô lê devagar.
 */
import { db } from "./db.ts";
import { saveGallery } from "./gradephotos.ts";

let pronto = false;
function t() {
  if (!pronto) {
    db().exec(`
      CREATE TABLE IF NOT EXISTS produto_detalhes (
        id           TEXT PRIMARY KEY,
        url          TEXT NOT NULL,
        status       TEXT NOT NULL DEFAULT 'pendente',
        loja         TEXT,
        loja_oficial INTEGER,
        comissao     REAL,
        nota         REAL,
        vendidos     TEXT,
        erro         TEXT,
        pedido_at    TEXT NOT NULL DEFAULT (datetime('now')),
        lido_at      TEXT
      );
    `);
    for (const sql of ["ALTER TABLE produto_detalhes ADD COLUMN frete INTEGER", "ALTER TABLE produto_detalhes ADD COLUMN parcelas TEXT", "ALTER TABLE produto_detalhes ADD COLUMN cupons TEXT", "ALTER TABLE produto_detalhes ADD COLUMN preco REAL", "ALTER TABLE produto_detalhes ADD COLUMN preco_original REAL", "ALTER TABLE produto_detalhes ADD COLUMN prioridade INTEGER NOT NULL DEFAULT 0"])
      try {
        db().exec(sql);
      } catch {
        /* já existe */
      }
    pronto = true;
  }
  return db();
}

export type Detalhe = { id: string; loja: string | null; loja_oficial: number | null; comissao: number | null; nota: number | null; vendidos: string | null; frete: number | null; parcelas: string | null; status: string; lido_at: string | null; erro: string | null };

/**
 * Põe produtos na fila do robô (os lidos nas últimas 6h não voltam: frete, parcela e loja mudam de um dia para o outro (Arthur, 08/dez)).
 * `urgente`: a galeria de um post das fontes que está na fila do grupo (lib/fotofonte) passa na frente de tudo. Devolve quantos entraram.
 */
export function pedirDetalhes(itens: { id: string; url: string }[], urgente = false): number {
  const d = t();
  const up = d.prepare(`INSERT INTO produto_detalhes (id, url, prioridade) VALUES (?, ?, ${urgente ? 1 : 0})
    ON CONFLICT(id) DO UPDATE SET url = excluded.url, status = 'pendente', pedido_at = datetime('now'), erro = NULL, prioridade = excluded.prioridade
    WHERE produto_detalhes.status != 'pendente' AND (produto_detalhes.lido_at IS NULL OR produto_detalhes.lido_at < datetime('now','-6 hours')
      OR (produto_detalhes.status = 'erro' AND produto_detalhes.lido_at < datetime('now','-20 minutes')))`);
  let n = 0;
  for (const i of itens) if (i.id && i.url) n += Number(up.run(i.id, i.url).changes);
  return n;
}

/** Próximos produtos para o robô abrir: primeiro a galeria urgente (a mais nova antes), depois o que sai antes na grade, depois os mais antigos. */
export function pendentes(limite = 20) {
  return t()
    .prepare(
      `SELECT p.id, p.url FROM produto_detalhes p
       LEFT JOIN (SELECT pkey, MIN(slot_at) prox FROM grade WHERE status = 'queued' AND slot_at > ? GROUP BY pkey) g ON g.pkey = p.id
       WHERE p.status = 'pendente' ORDER BY p.prioridade DESC, CASE WHEN p.prioridade = 1 THEN p.pedido_at END DESC, g.prox IS NULL, g.prox, p.pedido_at LIMIT ?`,
    )
    .all(new Date().toISOString(), limite) as { id: string; url: string }[];
}

/** Cupom visto na página do produto (Arthur, 09/dez: "R$ 126,47 com Cupom por seguir a loja"). */
export type CupomDaPagina = { final: number | null; pct: number | null; valor: number | null; condicao: string | null; texto: string | null };

const numOk = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v > 0 && v < max ? Math.round(v * 100) / 100 : null);

/** Só o que faz sentido de um cupom lido (o robô roda fora do painel). */
function limparCupons(v: unknown): CupomDaPagina[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((c) => {
      const x = (c || {}) as Record<string, unknown>;
      const str = (s: unknown, n: number) => (typeof s === "string" && s.trim() ? s.replace(/\s+/g, " ").trim().slice(0, n) : null);
      return { final: numOk(x.final, 1e6), pct: numOk(x.pct, 100), valor: numOk(x.valor, 1e5), condicao: str(x.condicao, 50), texto: str(x.texto, 120) };
    })
    .filter((c) => c.final || c.pct || c.valor)
    .slice(0, 4);
}

export type Leitura = {
  id: string;
  loja?: string | null;
  lojaOficial?: boolean | null;
  comissao?: number | null;
  nota?: number | null;
  vendidos?: string | null;
  /** a página mostra "Frete grátis" */
  frete?: boolean | null;
  /** parcelamento da página, ex. "10x R$ 4,51 sem juros" (só guarda se for sem juros) */
  parcelas?: string | null;
  erro?: string | null;
  /** cupons que a página mostra: preço final com cupom e condição ("seguindo a loja"), ou o desconto do cupom */
  cupons?: CupomDaPagina[] | null;
  /** galeria de fotos do anúncio (URLs do mlstatic), para o agente de fotos */
  fotos?: string[] | null;
  /** preço atual do produto principal e o preço riscado ("Antes") que a página mostra: o DE real do post */
  preco?: number | null;
  precoOriginal?: number | null;
};

export function salvarDetalhes(lista: Leitura[]): number {
  const d = t();
  const up = d.prepare(
    `UPDATE produto_detalhes SET status = ?, loja = ?, loja_oficial = ?, comissao = ?, nota = ?, vendidos = ?, frete = ?, parcelas = ?, cupons = ?, preco = ?, preco_original = ?, erro = ?, lido_at = datetime('now') WHERE id = ?`,
  );
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : v != null && v !== "" && Number.isFinite(Number(String(v).replace(",", "."))) ? Number(String(v).replace(",", ".")) : null);
  let n = 0;
  for (const x of lista.slice(0, 200)) {
    if (!x?.id) continue;
    // galeria da página do produto: só fotos do mlstatic, a partir de 2 (uma só não dá escolha)
    const fotos = Array.isArray(x.fotos) ? x.fotos.filter((u) => typeof u === "string" && /^https:\/\/http2\.mlstatic\.com\//.test(u)).slice(0, 12) : [];
    if (fotos.length >= 2)
      try {
        saveGallery(String(x.id), fotos);
      } catch {
        /* galeria é bônus: não atrapalha a leitura */
      }
    n += Number(up.run(
      x.erro ? "erro" : "ok",
      x.loja ? String(x.loja).slice(0, 120) : null,
      x.lojaOficial == null ? null : x.lojaOficial ? 1 : 0,
      num(x.comissao),
      num(x.nota),
      x.vendidos ? String(x.vendidos).slice(0, 30) : null,
      x.frete == null ? null : x.frete ? 1 : 0,
      x.parcelas && /sem juros/i.test(String(x.parcelas)) ? String(x.parcelas).replace(/\s+/g, " ").trim().slice(0, 60) : null,
      x.cupons === undefined ? null : JSON.stringify(limparCupons(x.cupons)), // robô sem leitura de cupom: não diz "sem cupom"
      num(x.preco),
      num(x.preco) && num(x.precoOriginal)! > num(x.preco)! ? num(x.precoOriginal) : null,
      x.erro ? String(x.erro).slice(0, 200) : null,
      String(x.id),
    ).changes);
  }
  return n;
}

export function detalhesDe(ids: string[]): Map<string, Detalhe> {
  if (!ids.length) return new Map();
  const rows = t().prepare(`SELECT id, loja, loja_oficial, comissao, nota, vendidos, frete, parcelas, status, lido_at, erro FROM produto_detalhes WHERE id IN (${ids.map(() => "?").join(",")})`).all(...ids) as Detalhe[];
  return new Map(rows.map((r) => [r.id, r]));
}

export function resumoDetalhes() {
  return t().prepare("SELECT status, COUNT(*) n, MAX(lido_at) ultimo FROM produto_detalhes GROUP BY status").all();
}

/** Esvazia a fila (Arthur, 07/dez: não precisa mais de loja e comissão pelo robô). */
export function limparPendentes(): number {
  return Number(t().prepare("DELETE FROM produto_detalhes WHERE status = 'pendente'").run().changes);
}

/** Pede a página dos posts que saem nas próximas `horas` (o que foi lido nas últimas 6h não volta). */
export function pedirProximos(jid: string, day: string, horas = 3): number {
  const ate = new Date(Date.now() + horas * 3600e3).toISOString();
  const rows = db()
    .prepare("SELECT pkey, link FROM grade WHERE day = ? AND jid = ? AND status = 'queued' AND slot_at <= ? ORDER BY slot_at")
    .all(day, jid, ate) as { pkey: string; link: string | null }[];
  const url = (id: string) => `https://produto.mercadolivre.com.br/${id.replace(/^MLB/, "MLB-")}`;
  // todos os posts: o cupom da página (ex. "com Cupom por seguir a loja") não aparece no card das Ofertas do dia (Arthur, 09/dez)
  return pedirDetalhes(rows.filter((r) => /^MLB\d+$/.test(r.pkey)).map((r) => ({ id: r.pkey, url: url(r.pkey) })));
}

/** O que a página do produto mostrou (lida há até 6h; mais velha, o post sai sem essas linhas): loja, frete grátis e parcelas sem juros. */
export function extrasDaPagina(pkey: string): { loja: string | null; frete: boolean | null; parcelas: string | null } | null {
  try {
    const r = t()
      .prepare("SELECT loja, frete, parcelas FROM produto_detalhes WHERE id = ? AND status = 'ok' AND lido_at > datetime('now','-6 hours')")
      .get(pkey) as { loja: string | null; frete: number | null; parcelas: string | null } | undefined;
    return r ? { loja: r.loja, frete: r.frete == null ? null : r.frete === 1, parcelas: r.parcelas } : null;
  } catch {
    return null;
  }
}

/** Preço atual e preço riscado ("Antes") que a página do produto mostrou, lida há até 6h; null sem leitura. */
export function precoDaPagina(pkey: string): { preco: number; original: number | null } | null {
  try {
    const r = t()
      .prepare("SELECT preco, preco_original FROM produto_detalhes WHERE id = ? AND status = 'ok' AND preco > 0 AND lido_at > datetime('now','-6 hours')")
      .get(pkey) as { preco: number; preco_original: number | null } | undefined;
    return r ? { preco: r.preco, original: r.preco_original && r.preco_original > r.preco ? r.preco_original : null } : null;
  } catch {
    return null;
  }
}

/**
 * Cupons que a página do produto mostrou, lida há até 6h (o robô relê perto do envio). `null` quando a página
 * não foi lida nesse prazo; `[]` quando foi lida e não tinha cupom.
 */
export function cuponsDaPagina(pkey: string): CupomDaPagina[] | null {
  try {
    const r = t()
      .prepare("SELECT cupons FROM produto_detalhes WHERE id = ? AND status = 'ok' AND lido_at > datetime('now','-6 hours')")
      .get(pkey) as { cupons: string | null } | undefined;
    if (!r || r.cupons == null) return null; // lida antes do robô ler cupons
    return limparCupons(JSON.parse(r.cupons));
  } catch {
    return null;
  }
}
