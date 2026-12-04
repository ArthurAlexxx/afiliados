// Teste local: ranking do RadarHub + achar o anúncio no ML (sem gerar link, sem enviar nada).
import { ranking, acharAnuncio } from "../src/lib/bestsellers.ts";

const show = (nome: string, a: Awaited<ReturnType<typeof acharAnuncio>>) => {
  console.log(`\n=== ${nome} ===`);
  console.log("busca:", a.busca, "| erro:", a.erro);
  for (const c of a.candidatos) console.log(`  [${c.nota}] ${c.preco} ${c.patrocinado ? "(pat) " : ""}${c.titulo} — ${c.motivo}`);
  if (a.escolhido) console.log("ESCOLHIDO:", a.escolhido.titulo, a.escolhido.url);
  if (a.anuncio) console.log("ANÚNCIO:", JSON.stringify({ ...a.anuncio, foto: a.anuncio.foto?.slice(0, 80) }));
};

const bolsas = await ranking("MLB7022");
const todos = [...bolsas.explodindo, ...bolsas.comecando, ...bolsas.campeoes];
const bolsa = todos.find((p) => p.titulo.startsWith("Bolsa Feminina Saquinho Transversal Regu"));
console.log("bolsas:", bolsas.linhas, "linhas, dias", bolsas.dias.join(","), "| bolsa achada no ranking:", !!bolsa, bolsa && { marca: bolsa.marca, precoMin: bolsa.precoMin, precoMax: bolsa.precoMax });
if (bolsa) show("BOLSA", await acharAnuncio(bolsa, { gerarLink: false }));

const tenis = await ranking("MLB23332");
const t = tenis.explodindo[0];
console.log("\ntênis explodindo[0]:", t && { titulo: t.titulo, marca: t.marca, precoMin: t.precoMin, precoMax: t.precoMax });
if (t) show("TÊNIS", await acharAnuncio(t, { gerarLink: false }));
