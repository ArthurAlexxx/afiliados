/**
 * Loja e comissão de cada produto da grade (Arthur, 07/dez): só aparecem na página do produto,
 * que o servidor não abre (cai na verificação do ML). Quem abre é o robô da VPS (navegador logado
 * como afiliado): o painel deixa a lista de produtos pendentes, o robô lê cada página e devolve
 * loja, se é loja oficial, % de comissão da barra de afiliado, nota e vendidos.
 */
import { db } from "./db.ts";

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
    pronto = true;
  }
  return db();
}

export type Detalhe = { id: string; loja: string | null; loja_oficial: number | null; comissao: number | null; nota: number | null; vendidos: string | null; status: string; lido_at: string | null; erro: string | null };

/** Põe produtos na fila do robô (os lidos nos últimos 3 dias não voltam). Devolve quantos entraram. */
export function pedirDetalhes(itens: { id: string; url: string }[]): number {
  const d = t();
  const up = d.prepare(`INSERT INTO produto_detalhes (id, url) VALUES (?, ?)
    ON CONFLICT(id) DO UPDATE SET url = excluded.url, status = 'pendente', pedido_at = datetime('now'), erro = NULL
    WHERE produto_detalhes.status != 'pendente' AND (produto_detalhes.lido_at IS NULL OR produto_detalhes.lido_at < datetime('now','-3 days'))`);
  let n = 0;
  for (const i of itens) if (i.id && i.url) n += Number(up.run(i.id, i.url).changes);
  return n;
}

/** Próximos produtos para o robô abrir (mais antigos primeiro). */
export function pendentes(limite = 20) {
  return t().prepare("SELECT id, url FROM produto_detalhes WHERE status = 'pendente' ORDER BY pedido_at LIMIT ?").all(limite) as { id: string; url: string }[];
}

export type Leitura = { id: string; loja?: string | null; lojaOficial?: boolean | null; comissao?: number | null; nota?: number | null; vendidos?: string | null; erro?: string | null };

export function salvarDetalhes(lista: Leitura[]): number {
  const d = t();
  const up = d.prepare(`UPDATE produto_detalhes SET status = ?, loja = ?, loja_oficial = ?, comissao = ?, nota = ?, vendidos = ?, erro = ?, lido_at = datetime('now') WHERE id = ?`);
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : v != null && v !== "" && Number.isFinite(Number(String(v).replace(",", "."))) ? Number(String(v).replace(",", ".")) : null);
  let n = 0;
  for (const x of lista.slice(0, 200)) {
    if (!x?.id) continue;
    n += Number(up.run(
      x.erro ? "erro" : "ok",
      x.loja ? String(x.loja).slice(0, 120) : null,
      x.lojaOficial == null ? null : x.lojaOficial ? 1 : 0,
      num(x.comissao),
      num(x.nota),
      x.vendidos ? String(x.vendidos).slice(0, 30) : null,
      x.erro ? String(x.erro).slice(0, 200) : null,
      String(x.id),
    ).changes);
  }
  return n;
}

export function detalhesDe(ids: string[]): Map<string, Detalhe> {
  if (!ids.length) return new Map();
  const rows = t().prepare(`SELECT id, loja, loja_oficial, comissao, nota, vendidos, status, lido_at, erro FROM produto_detalhes WHERE id IN (${ids.map(() => "?").join(",")})`).all(...ids) as Detalhe[];
  return new Map(rows.map((r) => [r.id, r]));
}

export function resumoDetalhes() {
  return t().prepare("SELECT status, COUNT(*) n, MAX(lido_at) ultimo FROM produto_detalhes GROUP BY status").all();
}

/** Esvazia a fila (Arthur, 07/dez: não precisa mais de loja e comissão pelo robô). */
export function limparPendentes(): number {
  return Number(t().prepare("DELETE FROM produto_detalhes WHERE status = 'pendente'").run().changes);
}
