// "Relógio automático parou?" (curiosidade) · caixa 3D masculina · fonte: manual Seiko (resolução de problemas)
export default function cena(K) {
  const { tl, T, O, P, camera, foco, gira, abre, pop, off, carimbo, quadro, pessoa, cenario, poe, gaveta } = K;

  // ---------- quarto: o automático parado dentro da gaveta da cômoda; o Léo mexendo o pulso
  const Q = cenario("quarto"), q = Q.sala, comoda = Q.moveis.comoda;
  const parado = poe(O.relogioPulso(q, 0, 0, 0, 1.5, 0.3), Q.apoios.gaveta3, { x: 0.05 }); parado.userData.hora(4, 47, 12);
  const leo = pessoa("leo", q, 0.35, 0.5, 0.785), F = leo.userData.foco;
  const energia = O.particulas(q, "brilho", { segue: F.pulso, raio: 0.06 });

  // ---------- sala: o passo a passo
  const S = cenario("sala"), sl = S.sala;
  const leoS = pessoa("leo", sl, 0.55, 0.45, 0.785), FS = leoS.userData.foco;
  const corda = O.particulas(sl, "brilho", { segue: FS.pulso, raio: 0.06 });

  const st = { bal: 0, pS: 0, desc: 0 };
  quadro((t) => {
    P.aplicarPose(leo, "pulso", 1); leo.userData.bE.ombro.rotation.y += 0.25 * Math.sin(t * 7) * st.bal; P.expr(leo, "feliz");
    P.aplicarPose(leoS, st.desc > 0 ? "maos_cintura" : "pulso", 1); P.expr(leoS, st.desc > 0 ? "desconfiado" : "aberta");
  });

  // ---------- cena 1 (gancho): a gaveta abre e o relógio está parado
  abre("quarto");
  camera(0, { alvo: [1.0, 0.72, -1.05], fov: 9, ey: 1.4 }); gaveta(comoda.userData.gavetas[2], 0.1, 1, 0.6);
  pop("#ttl", 0.05, 0.4); off("#ttl", T("calma") - 0.1);
  foco(T("parou"), null, parado, { fov: 2.0, dur: 0.6, ey: 1.6 });
  pop("#calma", T("calma")); off("#calma", T("movimento") - 0.3);
  // ---------- cena 2 (é que): vive do movimento do pulso
  camera(T("automatico", T("calma")) - 0.2, { alvo: [0.35, 0.85, 0.5], fov: 12, dur: 0.6 });
  foco(T("movimento"), leo, "pulso", { fov: 1.6, dur: 0.5 });
  tl.to(st, { bal: 1, duration: 0.3 }, T("movimento")); tl.to(energia.userData, { forca: 1, duration: 0.3 }, T("movimento"));
  pop("#mov", T("movimento")); off("#mov", T("parado") - 0.2);
  tl.to(st, { bal: 0, duration: 0.3 }, T("parado")); tl.to(energia.userData, { forca: 0, duration: 0.3 }, T("parado"));
  foco(T("parado"), null, parado, { fov: 2.0, dur: 0.6, ey: 1.6 });
  pop("#mola", T("desenrola")); off("#mola", T("manual") - 0.3);
  // ---------- cena 3: a fonte (manual da Seiko)
  pop("#src", T("manual")); off("#src", T("entao") - 0.3);
  pop("#cit", T("enrolada") - 0.6); off("#cit", T("entao") - 0.3);
  // ---------- cena 4 (então): passo a passo na sala
  gira(T("entao") - 0.6, "sala");
  camera(T("entao"), { alvo: [0.55, 0.85, 0.45], fov: 12, dur: 0.6 });
  pop("#chk", T("entao") + 0.1);
  pop("#c1", T("gira")); foco(T("gira"), leoS, "pulso", { fov: 1.4, dur: 0.5 });
  tl.to(corda.userData, { forca: 1, duration: 0.3 }, T("corda")); tl.to(corda.userData, { forca: 0, duration: 0.3 }, T("usa"));
  pop("#c2", T("acerta")); pop("#c3", T("usa")); foco(T("usa"), leoS, "corpo", { fov: 4.5, dur: 0.5 });
  pop("#c4", T("tirar")); foco(T("corda", T("tirar")), leoS, "pulso", { fov: 1.4, dur: 0.5 });
  off("#chk", T("fez") - 0.2);
  // ---------- cena 5: continuou parado? assistência
  tl.set(st, { desc: 1 }, T("fez")); foco(T("fez"), leoS, "corpo", { fov: 4.5, dur: 0.5 });
  carimbo("#assist", T("assistencia") - 0.3); off("#assist", T("quer") - 0.3);
  // ---------- chamada
  K.chamada(T("quer"), ["leo", "bia"]);
}
