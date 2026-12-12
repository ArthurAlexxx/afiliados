import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

/**
 * Banco SQLite embutido (node:sqlite, sem dependências nativas).
 * O arquivo fica em DATA_DIR (padrão ./data). Em produção, monte um volume nesse caminho.
 */

export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || "./data");
export const MEDIA_DIR = path.join(/*turbopackIgnore: true*/ DATA_DIR, "media");

type G = typeof globalThis & { __afiliadosDb?: DatabaseSync };
const g = globalThis as G;

function migrate(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS settings (
      key   TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS groups (
      jid        TEXT PRIMARY KEY,
      name       TEXT NOT NULL DEFAULT '',
      size       INTEGER NOT NULL DEFAULT 0,
      role       TEXT NOT NULL DEFAULT 'none',  -- none | source | destination
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS posts (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id     TEXT UNIQUE,
      source_jid     TEXT,
      source_name    TEXT,
      original_text  TEXT NOT NULL DEFAULT '',
      formatted_text TEXT NOT NULL DEFAULT '',
      data_json      TEXT NOT NULL DEFAULT '{}',
      media_path     TEXT,
      media_mime     TEXT,
      product_key    TEXT,
      status         TEXT NOT NULL DEFAULT 'queued', -- pending | queued | sending | sent | failed | skipped | duplicate
      reason         TEXT,
      attempts       INTEGER NOT NULL DEFAULT 0,
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      sent_at        TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status, id);
    CREATE INDEX IF NOT EXISTS idx_posts_product ON posts(product_key, created_at);

    -- curadoria: cada perfume identificado entre os grupos
    CREATE TABLE IF NOT EXISTS products (
      id             INTEGER PRIMARY KEY AUTOINCREMENT,
      pkey           TEXT NOT NULL,
      name           TEXT NOT NULL,
      ml             INTEGER NOT NULL,
      conc           TEXT,
      tokens         TEXT NOT NULL,
      created_at     TEXT NOT NULL DEFAULT (datetime('now')),
      last_posted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_products_ml ON products(ml);

    -- cada promoção vista em um grupo de origem
    CREATE TABLE IF NOT EXISTS offers (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      message_id   TEXT UNIQUE,
      product_id   INTEGER NOT NULL,
      group_jid    TEXT NOT NULL,
      group_name   TEXT NOT NULL DEFAULT '',
      title        TEXT NOT NULL DEFAULT '',
      price        REAL,
      old_price    REAL,
      pct          INTEGER,
      coupon       TEXT,
      url          TEXT,
      text         TEXT NOT NULL DEFAULT '',
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_offers_product ON offers(product_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_offers_created ON offers(created_at);

    -- banco de fotos por perfume (só de grupos sem marca d'água)
    CREATE TABLE IF NOT EXISTS images (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id  INTEGER NOT NULL,
      message_id  TEXT,
      group_jid   TEXT,
      path        TEXT NOT NULL,
      width       INTEGER NOT NULL,
      height      INTEGER NOT NULL,
      hash        TEXT NOT NULL,
      score       INTEGER NOT NULL,
      disabled    INTEGER NOT NULL DEFAULT 0,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_images_product ON images(product_id, score);

    -- vendas do Mercado Livre (RadarHub): o que está vendendo e subindo agora
    CREATE TABLE IF NOT EXISTS sales (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      kind        TEXT NOT NULL,            -- em_alta | mais_vendidos
      category    TEXT,
      name        TEXT NOT NULL,
      brand       TEXT,
      ml          INTEGER,
      tokens      TEXT NOT NULL,
      position    INTEGER,
      revenue     REAL,
      units       REAL,
      growth      REAL,                     -- % de crescimento (19 = +19%)
      period      TEXT,
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_sales_kind ON sales(kind, updated_at);

    -- "me avisa quando baixar": pedidos dos membros do nosso grupo
    CREATE TABLE IF NOT EXISTS wishes (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      member_jid   TEXT NOT NULL,
      member_name  TEXT,
      text         TEXT NOT NULL,
      query        TEXT NOT NULL,
      tokens       TEXT NOT NULL,
      product_id   INTEGER,
      active       INTEGER NOT NULL DEFAULT 1,
      notified_at  TEXT,
      notify_count INTEGER NOT NULL DEFAULT 0,
      created_at   TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_wishes_active ON wishes(active, created_at);
    CREATE TABLE IF NOT EXISTS wish_calls (
      message_id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- fotos de grupos com marca d'água refeitas pela IA (só entram no banco depois da aprovação)
    CREATE TABLE IF NOT EXISTS image_fixes (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id  INTEGER NOT NULL,
      group_jid   TEXT,
      group_name  TEXT,
      message_id  TEXT,
      corner      TEXT NOT NULL DEFAULT 'top-right',
      src_path    TEXT NOT NULL,
      out_path    TEXT,
      status      TEXT NOT NULL DEFAULT 'queued',   -- queued | ready | approved | rejected | failed
      error       TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_image_fixes_status ON image_fixes(status, created_at);

    -- fotos achadas no Pinterest: só entram no banco do perfume depois da aprovação do Arthur
    CREATE TABLE IF NOT EXISTS pin_photos (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id  INTEGER NOT NULL,
      url         TEXT NOT NULL,
      path        TEXT NOT NULL,
      width       INTEGER NOT NULL,
      height      INTEGER NOT NULL,
      title       TEXT,
      score       INTEGER NOT NULL DEFAULT 0,
      status      TEXT NOT NULL DEFAULT 'pending',   -- pending | approved | rejected
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(product_id, url)
    );
    CREATE INDEX IF NOT EXISTS idx_pin_photos_status ON pin_photos(status, product_id);

    -- fotos da seção "Fragram Photos" do Fragrantica (só a URL; baixa quando o Arthur usa)
    CREATE TABLE IF NOT EXISTS api_calls (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      at          TEXT NOT NULL DEFAULT (datetime('now')),
      kind        TEXT NOT NULL,
      product_id  INTEGER,
      label       TEXT,
      items       INTEGER,
      cost_usd    REAL NOT NULL DEFAULT 0,
      ok          INTEGER NOT NULL DEFAULT 1,
      ms          INTEGER,
      result      TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_api_calls_at ON api_calls(at);

    CREATE TABLE IF NOT EXISTS frag_photos (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      frag_url    TEXT NOT NULL,
      url         TEXT NOT NULL,
      thumb       TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(frag_url, url)
    );

    -- dicionário de nomes (Arthur, 22/nov): cada jeito que os grupos escrevem o perfume, e o código do anúncio no ML
    CREATE TABLE IF NOT EXISTS name_aliases (
      alias      TEXT PRIMARY KEY,
      product_id INTEGER NOT NULL,
      title      TEXT,
      hits       INTEGER NOT NULL DEFAULT 1,
      last_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_alias_product ON name_aliases(product_id);
    CREATE TABLE IF NOT EXISTS meli_refs (
      meli_id    TEXT PRIMARY KEY,
      product_id INTEGER NOT NULL,
      title      TEXT,
      hits       INTEGER NOT NULL DEFAULT 1,
      last_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_meliref_product ON meli_refs(product_id);

    -- grade do dia: a lista de produtos que o robô posta sozinho em cada grupo, em horários sorteados
    CREATE TABLE IF NOT EXISTS grade (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      day        TEXT NOT NULL,              -- AAAA-MM-DD no fuso do painel
      jid        TEXT NOT NULL,
      pos        INTEGER NOT NULL DEFAULT 0, -- ordem na lista
      slot_at    TEXT,                       -- horário sorteado (ISO, UTC); NULL = não coube no dia
      pkey       TEXT NOT NULL,              -- anúncio/catálogo do ML ou o link: é o que não pode repetir
      title      TEXT NOT NULL DEFAULT '',
      category   TEXT,
      source     TEXT,
      store      TEXT,
      de         REAL,
      por        REAL,
      pct        INTEGER,
      link       TEXT,
      image_url  TEXT,
      text       TEXT NOT NULL DEFAULT '',
      status     TEXT NOT NULL DEFAULT 'queued', -- queued | sent | failed | missed | removed | extra
      error      TEXT,
      sent_at    TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_grade_day ON grade(day, jid, slot_at);
    CREATE INDEX IF NOT EXISTS idx_grade_key ON grade(pkey, status);

    -- Instagram: vídeos prontos (biblioteca) e os posts agendados com eles
    CREATE TABLE IF NOT EXISTS ig_videos (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT NOT NULL,
      story_no    INTEGER,                      -- nº no banco de histórias
      script      TEXT NOT NULL DEFAULT '',     -- roteiro/narração, base da legenda
      caption_hint TEXT NOT NULL DEFAULT '',    -- sugestão de legenda do roteiro
      offers_json TEXT NOT NULL DEFAULT '[]',   -- [{title, de, por}] ditas no vídeo
      reels_path  TEXT,                         -- mp4 9:16
      feed_path   TEXT,                         -- mp4 4:5 (opcional)
      cover_path  TEXT,                         -- jpg da capa (opcional)
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS ig_posts (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id      INTEGER NOT NULL,
      caption       TEXT NOT NULL DEFAULT '',
      first_comment TEXT NOT NULL DEFAULT '',
      variants_json TEXT NOT NULL DEFAULT '[]', -- as versões que a IA escreveu
      scheduled_at  TEXT,                       -- ISO UTC
      status        TEXT NOT NULL DEFAULT 'draft', -- draft | scheduled | publishing | published | held | failed | canceled
      container_id  TEXT,
      media_id      TEXT,
      permalink     TEXT,
      simulated     INTEGER NOT NULL DEFAULT 0,  -- 1 = modo teste, nada foi ao Instagram
      error         TEXT,
      attempts      INTEGER NOT NULL DEFAULT 0,
      checked_at    TEXT,
      published_at  TEXT,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_igposts_status ON ig_posts(status, scheduled_at);
    -- pauta do Instagram: um registro por vídeo (formato em instagram/formato-video-diario.md), criado pelo agente diário
    CREATE TABLE IF NOT EXISTS ig_plan (
      id         TEXT PRIMARY KEY,
      data_post  TEXT,                       -- ISO com fuso
      status     TEXT NOT NULL DEFAULT 'ideia', -- ideia | aprovado (na fila) | gerando | renderizado (esperando o aceite) | agendado | publicado | erro | recusado (pulado nos antigos)
      data_json  TEXT NOT NULL DEFAULT '{}', -- o registro inteiro
      video_id   INTEGER,
      post_id    INTEGER,
      erro       TEXT,
      regenerate INTEGER NOT NULL DEFAULT 0, -- 1 = o Arthur pediu outro roteiro
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_igplan_data ON ig_plan(data_post);
    -- DM automática: um registro por comentário já avaliado (nunca manda duas vezes)
    CREATE TABLE IF NOT EXISTS ig_autodm (
      comment_id  TEXT PRIMARY KEY,
      media_id    TEXT NOT NULL,
      permalink   TEXT,
      user_id     TEXT,
      username    TEXT,
      text        TEXT NOT NULL DEFAULT '',
      reason      TEXT,                        -- palavra | emoji | ia | ignorado
      status      TEXT NOT NULL,               -- sent | skipped | failed | dup
      error       TEXT,
      public_reply TEXT,
      commented_at TEXT,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_igautodm_user ON ig_autodm(username, media_id);

    -- Galeria do ML de cada produto da grade (todas as fotos do anúncio), para escolher a capa
    CREATE TABLE IF NOT EXISTS grade_photos (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      pkey       TEXT NOT NULL,
      url        TEXT NOT NULL,
      pos        INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (pkey, url)
    );
    CREATE INDEX IF NOT EXISTS idx_grade_photos_key ON grade_photos(pkey, pos);
    -- Capa escolhida à mão (vale para o produto em qualquer dia)
    CREATE TABLE IF NOT EXISTS grade_cover (
      pkey       TEXT PRIMARY KEY,
      url        TEXT NOT NULL,
      by         TEXT NOT NULL DEFAULT 'arthur', -- arthur | agente
      chosen_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Produtos que o Arthur deixou "para depois" na Biblioteca (ajustar a foto mais tarde); sai da lista ao salvar a foto
    CREATE TABLE IF NOT EXISTS produto_depois (
      pkey  TEXT PRIMARY KEY,
      em    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Mineração 24h dos Mais vendidos do ML (hub de afiliados), atualizada pela Railway
    CREATE TABLE IF NOT EXISTS mv_items (
      cat        TEXT NOT NULL,
      id         TEXT NOT NULL,          -- anúncio MLB...
      catalogo   TEXT,                   -- produto de catálogo MLB...
      titulo     TEXT,
      de         REAL,
      por        REAL,
      off        TEXT,
      ganhos     REAL,                   -- % do selo Ganhos extras
      foto       TEXT,
      pos        INTEGER,
      first_seen TEXT NOT NULL DEFAULT (datetime('now')),
      last_seen  TEXT NOT NULL DEFAULT (datetime('now')),
      gal_tries  INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (cat, id)
    );
    CREATE TABLE IF NOT EXISTS mv_runs (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      at        TEXT NOT NULL DEFAULT (datetime('now')),
      cat       TEXT NOT NULL,
      kind      TEXT NOT NULL DEFAULT 'lista',  -- lista | galeria
      status    TEXT NOT NULL,                  -- ok | captcha | sem_login | erro
      chamadas  INTEGER NOT NULL DEFAULT 0,
      produtos  INTEGER NOT NULL DEFAULT 0,
      ms        INTEGER NOT NULL DEFAULT 0,
      erro      TEXT
    );

    -- agente do nicho: cada produto é julgado uma vez por nicho (Claude ou regras)
    CREATE TABLE IF NOT EXISTS nicho_check (
      nicho  TEXT NOT NULL,
      pkey   TEXT NOT NULL,
      titulo TEXT,
      ok     INTEGER NOT NULL,
      motivo TEXT,
      por    TEXT NOT NULL,                 -- claude | regra
      at     TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (nicho, pkey)
    );

    -- agente de origem do perfume: cada perfume de marca desconhecida é julgado uma vez (nacional | importado | duvida)
    CREATE TABLE IF NOT EXISTS origem_check (
      pkey   TEXT PRIMARY KEY,
      titulo TEXT,
      origem TEXT NOT NULL,
      motivo TEXT,
      por    TEXT NOT NULL,
      at     TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- uso de IA registrado a cada chamada (tela Custos estima o gasto por aqui)
    CREATE TABLE IF NOT EXISTS ai_usage (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      provider      TEXT NOT NULL,              -- anthropic
      model         TEXT NOT NULL DEFAULT '',
      feature       TEXT NOT NULL DEFAULT '',
      input_tokens  INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      cache_read    INTEGER NOT NULL DEFAULT 0,
      cache_write   INTEGER NOT NULL DEFAULT 0,
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_ai_usage_at ON ai_usage(created_at);

    -- movimento dos nossos grupos (análise grupo x anúncios): quem está no grupo e cada entrada/saída
    CREATE TABLE IF NOT EXISTS group_members (
      jid        TEXT NOT NULL,
      member     TEXT NOT NULL,           -- número (@s.whatsapp.net) ou @lid quando o WhatsApp não mostra o número
      in_group   INTEGER NOT NULL DEFAULT 1,
      first_seen TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%S', 'now')),
      changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%S', 'now')),
      PRIMARY KEY (jid, member)
    );
    CREATE TABLE IF NOT EXISTS group_events (
      id      INTEGER PRIMARY KEY AUTOINCREMENT,
      jid     TEXT NOT NULL,
      member  TEXT NOT NULL,
      action  TEXT NOT NULL,              -- entrou | saiu | removido
      author  TEXT,
      source  TEXT NOT NULL,              -- webhook (na hora) | conferencia (achado na conferência de 5 em 5 min)
      at      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%S', 'now'))
    );
    CREATE INDEX IF NOT EXISTS idx_group_events ON group_events(jid, at);
    CREATE TABLE IF NOT EXISTS group_size (
      jid  TEXT NOT NULL,
      at   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%S', 'now')),
      size INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_group_size ON group_size(jid, at);
    -- landing pages: cada visita (beacon da página) e cada clique em "entrar no grupo"
    CREATE TABLE IF NOT EXISTS lp_events (
      id       INTEGER PRIMARY KEY AUTOINCREMENT,
      kind     TEXT NOT NULL,             -- visita | clique
      nicho    TEXT NOT NULL DEFAULT '',  -- bebe | perfume
      page     TEXT,
      src      TEXT NOT NULL DEFAULT 'direto', -- meta | google | busca | direto | outro
      campaign TEXT,
      visitor  TEXT,
      at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%S', 'now'))
    );
    CREATE INDEX IF NOT EXISTS idx_lp_events ON lp_events(at, kind);

    CREATE TABLE IF NOT EXISTS logs (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      level      TEXT NOT NULL,
      message    TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // colunas novas em tabelas antigas
  for (const sql of [
    "ALTER TABLE groups ADD COLUMN watermark INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE lp_events ADD COLUMN aparelho TEXT", // android-instagram | ios-facebook | android | ios | desktop
    "ALTER TABLE grade ADD COLUMN ganhos REAL",
    "ALTER TABLE grade ADD COLUMN score REAL",
    "ALTER TABLE mv_items ADD COLUMN aval REAL",
    "ALTER TABLE posts ADD COLUMN product_id INTEGER",
    "ALTER TABLE posts ADD COLUMN origin TEXT NOT NULL DEFAULT 'repost'",
    "ALTER TABLE groups ADD COLUMN wm_corner TEXT NOT NULL DEFAULT 'top-right'",
    "ALTER TABLE groups ADD COLUMN wm_ref TEXT",
    "ALTER TABLE products ADD COLUMN main_image_id INTEGER",
    "ALTER TABLE images ADD COLUMN feat TEXT",
    "ALTER TABLE groups ADD COLUMN photo_priority INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE groups ADD COLUMN wm_remove INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE groups ADD COLUMN wm_mask TEXT",
    "ALTER TABLE groups ADD COLUMN promo INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE image_fixes ADD COLUMN box TEXT",
    "ALTER TABLE image_fixes ADD COLUMN usage TEXT",
    "ALTER TABLE pin_photos ADD COLUMN ref_sim REAL",
    "ALTER TABLE pin_photos ADD COLUMN flags TEXT",
    "ALTER TABLE pin_photos ADD COLUMN feat TEXT",
    "ALTER TABLE groups ADD COLUMN follow INTEGER NOT NULL DEFAULT 0",
    // números do WhatsApp (instâncias da Evolution) que estão no grupo, separados por vírgula
    "ALTER TABLE groups ADD COLUMN via TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE posts ADD COLUMN wa_ids TEXT",
    "ALTER TABLE products ADD COLUMN frag_name TEXT",
    "ALTER TABLE products ADD COLUMN frag_brand TEXT",
    "ALTER TABLE products ADD COLUMN frag_url TEXT",
    "ALTER TABLE products ADD COLUMN frag_checked_at TEXT",
    "ALTER TABLE products ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE products ADD COLUMN frag_data TEXT",
    "ALTER TABLE products ADD COLUMN fragram_at TEXT",
    "ALTER TABLE products ADD COLUMN frag_searched INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE images ADD COLUMN crop TEXT",
    "ALTER TABLE products ADD COLUMN approved INTEGER",
    "ALTER TABLE pin_photos ADD COLUMN chosen_by TEXT",
    "ALTER TABLE products ADD COLUMN frag_accords TEXT",
    // grupo de ofertas boas (teste 2): post com destino próprio, fora da fila do grupo principal
    "ALTER TABLE posts ADD COLUMN dest TEXT",
    // Instagram: motivo de quando o Arthur recusa um post
    "ALTER TABLE ig_posts ADD COLUMN reject_reason TEXT",
    // pauta do Instagram: vídeo de prévia (motion sem áudio) que o Arthur aprova antes de gerar a voz
    "ALTER TABLE ig_plan ADD COLUMN preview_video_id INTEGER",
    // fila de geração dos vídeos (aprovou o roteiro, gera; no máximo 2 ao mesmo tempo)
    "ALTER TABLE ig_plan ADD COLUMN aprovado_em TEXT",
    "ALTER TABLE ig_plan ADD COLUMN gerando_desde TEXT",
    "ALTER TABLE ig_plan ADD COLUMN tentativas INTEGER NOT NULL DEFAULT 0",
    // etapa: sobra do fluxo com prévia (até 08/12), não é mais usada
    "ALTER TABLE ig_plan ADD COLUMN etapa TEXT",
    // 08/12: sem prévia e roteiro aprovado sozinho: o que estava em roteiro/prévia volta para a fila do vídeo com voz
    "UPDATE ig_plan SET status = 'aprovado', aprovado_em = COALESCE(aprovado_em, strftime('%Y-%m-%d %H:%M:%f', 'now')), tentativas = 0 WHERE status IN ('roteiro','previa','previa_aprovada','voz')",
  ]) {
    try {
      db.exec(sql);
    } catch {
      /* coluna já existe */
    }
  }
}

export function db(): DatabaseSync {
  if (!g.__afiliadosDb) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
    const file = process.env.DATABASE_FILE || path.join(/*turbopackIgnore: true*/ DATA_DIR, "afiliados.db");
    const instance = new DatabaseSync(file);
    migrate(instance);
    g.__afiliadosDb = instance;
  }
  return g.__afiliadosDb;
}

export function log(level: "info" | "warn" | "error", message: string) {
  try {
    db().prepare("INSERT INTO logs (level, message) VALUES (?, ?)").run(level, message.slice(0, 4000));
    db().exec("DELETE FROM logs WHERE id < (SELECT MAX(id) - 2000 FROM logs)");
  } catch {
    /* ignora erros de log */
  }
  const fn = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  fn(`[afiliados] ${message}`);
}
