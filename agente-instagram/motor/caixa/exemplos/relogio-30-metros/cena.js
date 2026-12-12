// "30 metros não é pra nadar" (curiosidade) · caixa 3D masculina · fonte: tabelas de Seiko, Oris e Longines (Gear Patrol)
// Relógio no pulso esquerdo do Léo; a câmera vai ao pulso quando a fala cita o relógio; gotas (partícula fria) mostram a água.
export default function cena(K) {
  const { tl, T, O, P, camera, foco, gira, abre, pop, off, carimbo, quadro, pessoa, cenario, poe } = K;

  // ---------- banheiro: o Léo de toalha na mão, pronto pra "piscina"; gotas no pulso
  const B = cenario("banheiro"), b = B.sala;
  poe(O.hidratante(b, 0, 0, 0, 1.0, 0.3), B.apoios.bancada, { x: 0.16 });
  const leoB = pessoa("leo", b, 0.45, 0.25, 0.785), FB = leoB.userData.foco;
  const gotas = O.particulas(b, "frio", { segue: FB.pulso, raio: 0.07, tam: 1.3 });

  // ---------- sala: a tabela 30 / 50 / 100
  const S = cenario("sala"), sl = S.sala;
  const leoS = pessoa("leo", sl, 0.55, 0.45, 0.785), FS = leoS.userData.foco;
  const gotasS = O.particulas(sl, "frio", { segue: FS.pulso, raio: 0.07 });

  // ---------- quarto: "olha aí no fundo do seu"
  const Q = cenario("quarto"), q = Q.sala;
  poe(O.relogioPulso(q, 0, 0, 0, 2.0, 0.6), Q.apoios.comoda, { x: -0.2 });
  const leoQ = pessoa("leo", q, 0.45, 0.45, 0.785), FQ = leoQ.userData.foco;

  const st = { pB: 0, pS: 0, pQ: 0 };
  quadro(() => {
    P.aplicarPose(leoB, "pulso", st.pB); P.expr(leoB, st.pB > 0.5 ? "susto" : "feliz");
    P.aplicarPose(leoS, st.pS > 0 ? "pulso" : "aponta", st.pS > 0 ? st.pS : 1); P.expr(leoS, "aberta");
    P.aplicarPose(leoQ, "pulso", st.pQ); P.expr(leoQ, "desconfiado");
  });

  // ---------- cena 1 (gancho): 30 metros e piscina? Erro.
  abre("banheiro");
  camera(0, { alvo: [0.3, 0.85, 0.1], fov: 15 }); camera(0.05, { fov: 13, dur: 0.5 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("piscina") + 0.6);
  tl.to(st, { pB: 1, duration: 0.4 }, T("trinta") - 0.2);
  foco(T("trinta"), leoB, "pulso", { fov: 1.0, dur: 0.5 });
  foco(T("piscina"), leoB, "corpo", { fov: 4.5, dur: 0.5 });
  tl.to(gotas.userData, { forca: 1, duration: 0.3 }, T("piscina")); tl.to(gotas.userData, { forca: 0, duration: 0.3 }, T("erro") + 0.5);
  carimbo("#erro", T("erro")); off("#erro", T("tabelas") - 0.3);
  foco(T("erro"), leoB, "corpo", { fov: 4.0, dur: 0.4 });
  // ---------- cena 2 (é que + fonte): 30 m é só respingo
  pop("#src", T("tabelas")); off("#src", T("quer", T("tabelas")) - 0.3);
  foco(T("tabelas"), leoB, "pulso", { fov: 1.1, dur: 0.6 });
  pop("#resp", T("respingos")); off("#resp", T("guarda") - 0.3);
  tl.to(gotas.userData, { forca: 1, duration: 0.2 }, T("respingos")); tl.to(gotas.userData, { forca: 0, duration: 0.3 }, T("guarda") - 0.5);
  camera(T("lavar"), { alvo: [0.25, 0.75, -0.6], fov: 9, dur: 0.6 });
  // ---------- cena 3 (então): a tabela, na sala
  gira(T("guarda") - 0.6, "sala");
  camera(T("guarda") + 0.1, { alvo: [0.3, 0.9, 0.2], fov: 13, dur: 0.6 });
  pop("#chk", T("guarda")); pop("#c1", T("guarda") + 0.2);
  pop("#c2", T("cinquenta")); tl.to(st, { pS: 1, duration: 0.4 }, T("cinquenta"));
  foco(T("nadar"), leoS, "pulso", { fov: 1.2, dur: 0.5 });
  tl.to(gotasS.userData, { forca: 1, duration: 0.3 }, T("nadar")); tl.to(gotasS.userData, { forca: 0, duration: 0.3 }, T("mergulho"));
  pop("#c3", T("cem")); foco(T("cem"), leoS, "corpo", { fov: 4.5, dur: 0.5 });
  foco(T("mergulho"), leoS, "corpo", { fov: 5.0, dur: 0.5 });
  off("#chk", T("agora") - 0.4);
  // ---------- cena 4: olha o fundo do seu
  gira(T("agora") - 0.6, "quarto");
  camera(T("agora") + 0.1, { alvo: [0.45, 0.9, 0.45], fov: 12, dur: 0.5 });
  tl.to(st, { pQ: 1, duration: 0.4 }, T("olha"));
  foco(T("fundo"), leoQ, "pulso", { fov: 1.0, dur: 0.5 });
  pop("#bal", T("quantos")); off("#bal", T("quer", T("quantos")) - 0.3);
  // ---------- chamada
  K.chamada(T("quer", T("quantos")), ["leo", "bia"]);
}
