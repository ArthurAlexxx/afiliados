// Trava de repetição das fontes (npm run test:repeticao): fonte livre só barra duplicata imediata; as outras também barram 3 dias
import { db } from "../src/lib/db.ts";
import { motivoRepeticao, enviarDaBiblioteca } from "../src/lib/fontesgrade.ts";
import { fonteLivre, NICHOS_FONTE } from "../src/lib/nichosfonte.ts";

let falhas = 0;
const ok = (c: boolean, m: string) => (c ? console.log("ok  ", m) : (falhas++, console.log("FALHA", m)));
const d = db();
const N = NICHOS_FONTE.masculino;
const J = "g@g";
const sent = (pkey: string, title: string, por: number, minAtras: number) =>
  d.prepare("INSERT INTO grade (day, jid, pos, pkey, title, source, por, status, sent_at) VALUES ('2026-12-11',?,0,?,?,'Fontes · x',?,'sent',datetime('now', ?))").run(J, pkey, title, por, `-${minAtras} minutes`);
const rep = (pkey: string, title: string, por: number, livre: boolean) => motivoRepeticao(J, pkey, title, por, { livre, dias: 3 });

ok(fonteLivre(N, "RP PROMOS ✅"), "RP PROMOS é fonte livre");
ok(fonteLivre(N, "OFERTAS #2 - ALÉM DOS RELÓGIOS"), "Além dos Relógios é fonte livre");
ok(!fonteLivre(N, "Radar do Homem") && !fonteLivre(N, "Clube do Homem") && !fonteLivre(N, "Vitrine"), "Radar, Clube e Vitrine mantêm a trava");

sent("MLB1", "Perfume Lattafa Khamrah 100ml", 200, 180); // 3 h atrás
ok(rep("MLB1", "Perfume Lattafa Khamrah 100ml", 200, true) === null, "RP PROMOS: mesmo perfume 3 h depois PASSA");
ok(rep("MLB9", "Perfume Lattafa Khamrah 100ml", 200, true) === null, "RP PROMOS: outro anúncio do mesmo perfume 3 h depois PASSA");
ok(rep("MLB1", "Perfume Lattafa Khamrah 100ml", 200, false) !== null, "outra fonte: repetido em 3 h BARRA");
ok(rep("MLB1", "Perfume Lattafa Khamrah 100ml", 180, false) === null, "outra fonte: preço caiu 10% PASSA");
ok(rep("MLB1", "Perfume Lattafa Khamrah 100ml", 196, false) !== null, "outra fonte: preço caiu só 2% BARRA");

sent("MLB2", "Perfume Khadlaj Shiyaaka 100ml", 150, 0.25); // 15 s atrás
ok(rep("MLB2", "Perfume Khadlaj Shiyaaka 100ml", 150, true) !== null, "duplicata em 15 s (mesmo anúncio) BARRA, mesmo fonte livre");
ok(rep("MLB3", "Perfume Khadlaj Shiyaaka 100ml", 150, true) !== null, "duplicata em 15 s (outro anúncio, mesmo nome) BARRA, mesmo fonte livre");
ok(rep("MLB3", "Perfume Khadlaj Shiyaaka 100ml", 100, false) !== null, "duplicata em 15 s BARRA mesmo com preço bem menor");
ok(rep("MLB4", "Relógio Casio Outro", 100, true) === null, "produto diferente PASSA");

sent("MLB5", "Perfume Afnan 9pm 100ml", 150, 12);
ok(rep("MLB5", "Perfume Afnan 9pm 100ml", 150, true) === null, "fonte livre: 12 min depois (fora da janela de 10 min) PASSA");

// pendente na Biblioteca vira "sending" no envio: o gêmeo que chega junto é barrado
d.prepare("INSERT INTO grade (day, jid, pos, pkey, title, source, por, status) VALUES ('2026-12-11',?,0,'MLB6','Perfume Rasasi Hawas 100ml','Fontes · RP PROMOS',300,'sending')").run(J);
ok(rep("MLB7", "Perfume Rasasi Hawas 100ml", 300, true) !== null, "o mesmo produto já enviando BARRA");

// envio pelo botão: gêmeo de um que acabou de sair é descartado; repetido de 3 h da fonte livre sai (WhatsApp de teste falha e volta)
d.prepare("INSERT INTO grade (day, jid, pos, pkey, title, source, por, status) VALUES ('2026-12-11',?,0,'MLB8','Perfume Khadlaj Shiyaaka 100ml','Fontes · RP PROMOS',150,'biblioteca')").run(J);
const id1 = (d.prepare("SELECT id FROM grade WHERE pkey='MLB8'").get() as { id: number }).id;
const r1 = await enviarDaBiblioteca(id1);
ok(!r1.ok && r1.status === "removed", "botão: duplicata em 15 s é descartada");
d.prepare("INSERT INTO grade (day, jid, pos, pkey, title, source, por, status) VALUES ('2026-12-11',?,0,'MLB10','Perfume Lattafa Khamrah 100ml','Fontes · RP PROMOS',200,'biblioteca')").run(J);
d.prepare("INSERT INTO grade (day, jid, pos, pkey, title, source, por, status) VALUES ('2026-12-11',?,0,'MLB11','Perfume Lattafa Khamrah 100ml','Fontes · Radar do Homem',200,'biblioteca')").run(J);
const id2 = (d.prepare("SELECT id FROM grade WHERE pkey='MLB10'").get() as { id: number }).id;
const id3 = (d.prepare("SELECT id FROM grade WHERE pkey='MLB11'").get() as { id: number }).id;
const r2 = await enviarDaBiblioteca(id2);
ok(r2.status !== "removed", "botão: RP PROMOS repetido de 3 h não é descartado pela trava");
const r3 = await enviarDaBiblioteca(id3);
ok(r3.status === "removed", "botão: Radar do Homem repetido de 3 h é descartado");
process.exit(falhas ? 1 : 0);
