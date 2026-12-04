// Mais vendidos pelo PC: o ML pede captcha para o servidor do Railway, mas não para o PC do Arthur.
// Este script roda no PC: pega o ranking do Radar, busca cada produto no ML, gera o link de afiliado
// e manda as prévias prontas para o painel oficial. Nada é enviado ao WhatsApp.
//
// Uso (na pasta do projeto):
//   node --experimental-strip-types --no-warnings --env-file=.env.pc scripts/mais-vendidos-pc.ts [porLista]
//
// .env.pc (não vai para o git) precisa de:
//   PAINEL_URL=https://painel-production-70761ccd.up.railway.app
//   BESTSELLERS_IMPORT_TOKEN=...        (o mesmo valor colocado no Railway)
//   RADARHUB_URL=...  RADARHUB_TOKEN=... (os mesmos do Railway)
//   MELI_COOKIE=...                     (cookie do ML do seu Chrome)
//   DATA_DIR=./data-pc                  (banco local só deste script)
process.env.DATA_DIR ||= "./data-pc";
process.env.DISABLE_WORKER = "1";

const faltando = ["PAINEL_URL", "BESTSELLERS_IMPORT_TOKEN", "RADARHUB_URL", "RADARHUB_TOKEN", "MELI_COOKIE"].filter((k) => !process.env[k]);
if (faltando.length) {
  console.error(`Faltam no .env.pc: ${faltando.join(", ")}`);
  process.exit(1);
}

const { gerarLote } = await import("../src/lib/bestsellers.ts");
const porLista = Number(process.argv[2] || 3);
console.log(`Gerando lote (${porLista} por lista)...`);
const r = await gerarLote({ porLista });
console.log(`${r.total} produtos, ${r.comPost} prévias, ${r.comLink} links, em ${Math.round(r.ms / 1000)}s`);
for (const p of r.posts) console.log(`  ${p.link ? "OK " : "-- "} ${p.cat} ${p.tipo} #${p.posicao} ${p.tituloRadar}${p.erro ? `  (${p.erro})` : ""}`);

const res = await fetch(`${process.env.PAINEL_URL!.replace(/\/+$/, "")}/api/mais-vendidos/importar`, {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${process.env.BESTSELLERS_IMPORT_TOKEN}` },
  body: JSON.stringify({ posts: r.posts }),
});
console.log(`Painel: HTTP ${res.status} ${await res.text()}`);
if (!res.ok) process.exit(1);
export {};
