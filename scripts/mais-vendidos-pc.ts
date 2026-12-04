// Mais vendidos pelo PC: o ML pede captcha para o servidor do Railway, mas não para o PC do Arthur.
// Este script roda no PC: pega o ranking do Radar, busca cada produto no ML, gera o link de afiliado
// e manda as prévias prontas para o painel oficial. Nada é enviado ao WhatsApp.
//
// Uso (na pasta do projeto), com as variáveis vindo direto do Railway (nada para colar no PC):
//   railway run --service Painel node --experimental-strip-types --no-warnings scripts/mais-vendidos-pc.ts [porLista]
//
// Usa do Railway: RADARHUB_URL, RADARHUB_TOKEN, MELI_COOKIE, RAILWAY_PUBLIC_DOMAIN e
// BESTSELLERS_IMPORT_TOKEN (ou, se não existir, SESSION_SECRET) para o painel aceitar o lote.
// O banco do script fica no PC (./data-pc), nunca no DATA_DIR do servidor.
process.env.DATA_DIR = process.env.PC_DATA_DIR || "./data-pc";
delete process.env.DATABASE_FILE;
process.env.DISABLE_WORKER = "1";
process.env.PAINEL_URL ||= process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "";
process.env.BESTSELLERS_IMPORT_TOKEN ||= process.env.SESSION_SECRET || "";

const faltando = ["PAINEL_URL", "BESTSELLERS_IMPORT_TOKEN", "RADARHUB_URL", "RADARHUB_TOKEN", "MELI_COOKIE"].filter((k) => !process.env[k]);
if (faltando.length) {
  console.error(`Faltam variáveis: ${faltando.join(", ")} (rode com railway run --service Painel)`);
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
