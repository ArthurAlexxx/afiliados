// Relógio novo que o Arthur não mexeu em 10 min sai com a foto 1 da fonte, sem o agente de foto (npm run test:relogio-sem-troca)
import { db } from "../src/lib/db.ts";
import { chooseCover } from "../src/lib/gradephotos.ts";
import { enviarProximoPronto, relogioSaiSozinho } from "../src/lib/fontesgrade.ts";

let falhas = 0;
const ok = (c: boolean, m: string) => (c ? console.log("ok  ", m) : (falhas++, console.log("FALHA", m)));
const d = db();
const ins = (pkey: string, title: string, minAtras: number) =>
  d
    .prepare("INSERT INTO grade (day, jid, pos, pkey, title, source, image_url, status, created_at) VALUES ('2026-12-11','g@g',0,?,?,'Fontes · x',?,'biblioteca', datetime('now', ?))")
    .run(pkey, title, `https://fonte/${pkey}.jpg`, `-${minAtras} minutes`);
const img = (pkey: string) => (d.prepare("SELECT image_url FROM grade WHERE pkey = ?").get(pkey) as { image_url: string }).image_url;
const agente = (pkey: string) => {
  d.exec("CREATE TABLE IF NOT EXISTS foto_anuncio (pkey TEXT PRIMARY KEY, titulo TEXT NOT NULL, principal TEXT NOT NULL, url TEXT, fotos INTEGER, motivo TEXT, ms INTEGER, pedido_at INTEGER NOT NULL, decidido_at TEXT)");
  d.prepare("INSERT OR REPLACE INTO foto_anuncio (pkey, titulo, principal, url, pedido_at) VALUES (?, 'x', ?, ?, 0)").run(pkey, `https://fonte/${pkey}.jpg`, `https://agente/${pkey}.jpg`);
};

ok(relogioSaiSozinho("MLB1", "Relógio Casio Vintage A168"), "relógio sem foto do Arthur → candidato");
ok(!relogioSaiSozinho("MLB2", "Perfume Lattafa Khamrah 100ml"), "perfume não");
ok(!relogioSaiSozinho("MLB3", "Perfume Orientale Intense 100ml"), "perfume com 'orient' no nome não vira relógio");
ok(!relogioSaiSozinho("MLB4", "Tênis Nike Air Max"), "tênis não");

// 5 min: ainda espera
ins("MLB10", "Relógio Technos Classic", 5);
ok((await enviarProximoPronto("g@g")) === false, "relógio com 5 min → espera");
// 12 min, o agente já escolheu outra foto: sai com a foto 1 da fonte (o WhatsApp de teste falha e volta, mas image_url prova a foto usada)
d.prepare("DELETE FROM grade").run();
ins("MLB11", "Relógio Technos Classic", 12);
agente("MLB11");
await enviarProximoPronto("g@g");
ok(img("MLB11") === "https://fonte/MLB11.jpg", "12 min → foto 1 da fonte, não a do agente");
// perfume velho sem foto pronta fica
d.prepare("DELETE FROM grade").run();
ins("MLB12", "Perfume Lattafa Khamrah 100ml", 30);
ok((await enviarProximoPronto("g@g")) === false, "perfume velho sem foto pronta → fica para o botão");
// Arthur mexeu na foto depois da chegada: espera o botão
d.prepare("DELETE FROM grade").run();
ins("MLB13", "Relógio Orient Bambino", 30);
chooseCover("MLB13", "https://manual/MLB13.jpg", "arthur");
ok((await enviarProximoPronto("g@g")) === false, "foto trocada pelo Arthur depois da chegada → espera o botão");
const st = (d.prepare("SELECT status FROM grade WHERE pkey = 'MLB13'").get() as { status: string }).status;
ok(st === "biblioteca", "continua na Biblioteca");
process.exit(falhas ? 1 : 0);
