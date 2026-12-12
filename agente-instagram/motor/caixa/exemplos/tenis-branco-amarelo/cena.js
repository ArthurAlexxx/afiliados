// "Tênis branco amarelou?" (modo de uso) · caixa 3D masculina · fonte: orientações de Adidas, Nike e Converse (Correio Braziliense)
export default function cena(K) {
  const { tl, T, O, P, camera, foco, gira, abre, pop, off, carimbo, quadro, pessoa, cenario, poe } = K;

  // ---------- quarto: o tênis secando no sol, perto da janela, vai amarelando
  const Q = cenario("quarto"), q = Q.sala;
  const tAm = O.tenis(q, 0.95, 0, 0.8, 0.6, 1.1, "#E6D28A"); const tBr = O.tenis(q, 0.95, 0, 0.8, 0.6, 1.1);
  const sol = O.particulas(q, "quente", { segue: tBr, tam: 2.2, raio: 0.12 });
  const leo = pessoa("leo", q, 0.35, 0.45, 0.785);

  // ---------- banheiro: lavando à mão na bancada
  const B = cenario("banheiro"), b = B.sala;
  const tB = poe(O.tenis(b, 0, 0, 0, 0.4, 0.8), B.apoios.bancada, { x: -0.1 });
  const agua = O.particulas(b, "frio", { segue: tB, raio: 0.1, tam: 1.6 });
  const leoB = pessoa("leo", b, 0.5, 0.25, 0.785);

  // ---------- sala: secando na sombra, ao lado da planta
  const S = cenario("sala"), sl = S.sala;
  const tS = O.tenis(sl, 0.35, 0, 0.85, 0.5, 1.1);
  const brilho = O.particulas(sl, "brilho", { segue: tS, raio: 0.1, tam: 1.6 });
  const leoS = pessoa("leo", sl, 0.95, 0.45, 0.4);

  const st = { am: 0 };
  quadro(() => {
    tAm.visible = st.am > 0.5; tBr.visible = !tAm.visible;
    P.aplicarPose(leo, st.am > 0.5 ? "susto" : "maos_cintura", 1); P.expr(leo, st.am > 0.5 ? "susto" : "feliz");
    P.aplicarPose(leoB, "aponta", 1); P.expr(leoB, "aberta");
    P.aplicarPose(leoS, "comemora", 1); P.expr(leoS, "feliz");
  });

  // ---------- cena 1 (gancho)
  abre("quarto");
  camera(0, { alvo: [0.6, 0.6, 0.6], fov: 14 }); camera(0.05, { fov: 12, dur: 0.5 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("assim") - 0.1);
  foco(T("sol"), null, tBr, { fov: 3.0, dur: 0.6 });
  tl.to(sol.userData, { forca: 1, duration: 0.4 }, T("sol")); tl.to(sol.userData, { forca: 0, duration: 0.4 }, T("orientacoes"));
  tl.set(st, { am: 1 }, T("amarela")); carimbo("#amarela", T("amarela")); off("#amarela", T("orientacoes") - 0.2);
  foco(T("amarela") + 0.3, leo, "rosto", { fov: 2.6, dur: 0.5 });
  // ---------- cena 2 (é que + fonte)
  pop("#src", T("orientacoes")); off("#src", T("entao") - 0.3);
  foco(T("calor"), null, tAm, { fov: 2.6, dur: 0.6 });
  pop("#maq", T("maquina")); off("#maq", T("entao") - 0.3);
  // ---------- cena 3 (então): banheiro, passo a passo
  gira(T("entao") - 0.6, "banheiro");
  camera(T("entao"), { alvo: [0.15, 0.85, -0.3], fov: 11, dur: 0.6 });
  pop("#chk", T("entao") + 0.1); pop("#c1", T("cadarco"));
  pop("#c2", T("escova")); foco(T("escova"), null, tB, { fov: 2.2, dur: 0.5 });
  tl.to(agua.userData, { forca: 1, duration: 0.3 }, T("escova")); tl.to(agua.userData, { forca: 0, duration: 0.3 }, T("papel"));
  pop("#c3", T("papel")); foco(T("papel"), leoB, "corpo", { fov: 4.5, dur: 0.5 });
  // ---------- cena 4: seca na sombra (sala)
  gira(T("seca", T("papel")) - 0.6, "sala");
  camera(T("seca", T("papel")), { alvo: [0.5, 0.5, 0.6], fov: 10, dur: 0.6 });
  pop("#c4", T("seca", T("papel")) + 0.1); off("#chk", T("fez") - 0.2);
  foco(T("fez"), null, tS, { fov: 2.6, dur: 0.6 });
  pop("#ok", T("continua")); off("#ok", T("quer") - 0.3);
  tl.to(brilho.userData, { forca: 1, duration: 0.3 }, T("continua")); tl.to(brilho.userData, { forca: 0, duration: 0.3 }, T("quer") - 0.3);
  // ---------- chamada
  K.chamada(T("quer"), ["leo", "bia"]);
}
