// Foto que o Arthur arrumou à mão: relógio/perfume que chega de novo sai direto (npm run test:foto-pronta)
import { db } from "../src/lib/db.ts";
import { chooseCover } from "../src/lib/gradephotos.ts";
import { fotoPronta, enviarProximoPronto } from "../src/lib/fontesgrade.ts";
import { fotoDoEnvio } from "../src/lib/fotofonte.ts";

let falhas = 0;
const ok = (c: boolean, m: string) => (c ? console.log("ok  ", m) : (falhas++, console.log("FALHA", m)));
const d = db();
const ins = (pkey: string, title: string, created: string) =>
  d.prepare("INSERT INTO grade (day, jid, pos, pkey, title, source, status, created_at) VALUES ('2026-12-11','g@g',0,?,?,'Fontes · x','biblioteca',?)").run(pkey, title, created);

// o Arthur arrumou o relógio (anúncio MLB111) e um perfume (MLB222); também um tênis (MLB333) e um produto de bebê
for (const [k, t] of [["MLB111", "Relógio Casio Vintage A168 Prata"], ["MLB222", "Perfume Lattafa Khamrah 100ml"], ["MLB333", "Tênis Nike Air Max"], ["MLB444", "Fralda Huggies 80 un"]]) {
  d.prepare("INSERT INTO grade (day, jid, pos, pkey, title, source, status) VALUES ('2026-12-01','g@g',0,?,?,'Fontes · x','sent')").run(k, t);
  chooseCover(k, `https://x/${k}.jpg`, "arthur");
}
d.prepare("UPDATE grade_cover SET chosen_at = '2026-12-01 10:00:00'").run();
const depois = "2026-12-11 10:00:00";

ok(fotoPronta("MLB111", "Relógio Casio Vintage A168 Prata", depois) === "https://x/MLB111.jpg", "relógio, mesmo anúncio → foto manual");
ok(fotoPronta("MLB999", "Relógio Casio Vintage A168 Prata", depois) === "https://x/MLB111.jpg", "relógio, OUTRO anúncio com o mesmo nome → foto manual");
ok(fotoPronta("MLB999", "Perfume Lattafa Khamrah 100ml", depois) === "https://x/MLB222.jpg", "perfume, outro anúncio, mesmo nome e ml → foto manual");
ok(fotoPronta("MLB555", "Relógio Casio Outro Modelo", depois) === null, "relógio diferente, sem foto arrumada → null (vai para a Biblioteca)");
ok(fotoPronta("MLB333", "Tênis Nike Air Max", depois) === null, "tênis com foto manual não sai sozinho");
ok(fotoPronta("MLB444", "Fralda Huggies 80 un", depois) === null, "produto de outro nicho não sai sozinho");
ok(fotoPronta("MLB111", "Relógio Casio Vintage A168 Prata", "2026-11-30 10:00:00") === null, "foto salva DEPOIS de o pendente chegar → espera o botão");
ok(fotoDoEnvio("MLB999", "https://ml/capa.jpg", "Relógio Casio Vintage A168 Prata") === "https://x/MLB111.jpg", "envio usa a foto manual do mesmo nome");

// fila: o pendente sem foto pronta fica; o com foto pronta sai (WhatsApp falha no teste, mas é pego pelo envio)
ins("MLB777", "Relógio Technos Novo Modelo", new Date().toISOString().slice(0, 19).replace("T", " ")); // chegou agora: ainda dentro dos 10 min
ok((await enviarProximoPronto("g@g")) === false, "só pendente sem foto pronta → nada sai");
ins("MLB999", "Relógio Casio Vintage A168 Prata", "2026-12-11 11:00:00");
await enviarProximoPronto("g@g");
const r = d.prepare("SELECT image_url FROM grade WHERE pkey = 'MLB999' AND status = 'biblioteca'").get() as { image_url: string };
ok(r.image_url === "https://x/MLB111.jpg", "pendente com foto pronta foi pego pelo envio com a foto manual (o WhatsApp de teste falha e ele volta)");
const novo = d.prepare("SELECT status FROM grade WHERE pkey = 'MLB777'").get() as { status: string };
ok(novo.status === "biblioteca", "produto novo continua na Biblioteca");
process.exit(falhas ? 1 : 0);
