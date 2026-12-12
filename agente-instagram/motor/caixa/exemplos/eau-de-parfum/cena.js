// "EDP dura mais que EDT?" (curiosidade) · caixa 3D masculina · fonte: Elle Brasil
// Regra do molde: relógio no pulso esquerdo; o perfume vai sempre no pulso direito (frasco na mão esquerda).
export default function cena(K) {
  const { tl, T, O, P, camera, foco, gira, abre, pop, off, carimbo, quadro, depois, segura, pessoa, cenario, poe, THREE } = K;
  function mira(sala, frasco, alvo) {
    const sp = O.borrifo(sala), a = new THREE.Vector3(), b = new THREE.Vector3(); sp.scale.setScalar(0.35);
    depois(() => { const ancora = alvo.atual; if (!ancora || !frasco.visible) return; frasco.userData.bico.getWorldPosition(a); sala.worldToLocal(a);
      ancora.getWorldPosition(b); sala.worldToLocal(b); sp.position.copy(a); sp.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x); sp.rotation.z = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)); });
    return sp;
  }

  // ---------- quarto: o Léo com um frasco na mão; dois frascos na cômoda (o claro EDT e o âmbar EDP)
  const Q = cenario("quarto"), q = Q.sala;
  poe(O.perfume(q, 0, 0, 0, 0.8, "#E8D9A0"), Q.apoios.comoda, { x: -0.22 });
  poe(O.perfume(q, 0, 0, 0, 0.8), Q.apoios.comoda, { x: 0.05 });
  const leo = pessoa("leo", q, 0.45, 0.45, 0.785), F = leo.userData.foco;
  const frasco = O.perfume(q, 0, 0, 0, 0.45); frasco.rotation.y = 0.785; segura(frasco, leo.userData.bE.mao.userData.pega, [0, -0.055, 0]);

  // ---------- sala: os três frascos na mesa de centro, do mais fraco ao mais forte
  const S = cenario("sala"), sl = S.sala;
  const fr = [["#EFE3B8", -0.28], ["#D9A548", 0.0], ["#9C5A1E", 0.28]].map(([c, x]) => poe(O.perfume(sl, 0, 0, 0, 0.75, c), S.apoios.centro, { x }));
  const leoS = pessoa("leo", sl, 0.95, 0.55, 0.3), FS = leoS.userData.foco;

  // ---------- banheiro: borrifa no pulso direito; o cheiro cítrico some rápido, o amadeirado fica
  const B = cenario("banheiro"), b = B.sala;
  poe(O.hidratante(b, 0, 0, 0, 1.0, 0.3), B.apoios.bancada, { x: 0.16 });
  const leoB = pessoa("leo", b, 0.45, 0.2, 0.785), FB = leoB.userData.foco;
  const frascoB = O.perfume(b, 0, 0, 0, 0.45); frascoB.rotation.y = 0.785; segura(frascoB, leoB.userData.bE.mao.userData.pega, [0, -0.055, 0]);
  const alvoB = { atual: FB.pulsoD }, sprayB = mira(b, frascoB, alvoB);
  const citrico = O.particulas(b, "cheiro", { segue: FB.pulsoD, cor: "#F2E06A" }), madeira = O.particulas(b, "cheiro", { segue: FB.pulsoD, cor: "#B07A45", tam: 1.4 });

  // ---------- quarto de novo: lendo o rótulo
  const leoQ = pessoa("leo", q, 0.45, 0.45, 0.785); leoQ.visible = false;
  const frascoQ = O.perfume(q, 0, 0, 0, 0.45); frascoQ.rotation.y = 0.785; segura(frascoQ, leoQ.userData.bE.mao.userData.pega, [0, -0.055, 0]); frascoQ.visible = false;

  const st = { bor: 1, borB: 1, le: 0 };
  quadro(() => {
    P.aplicarPose(leo, "borrifa", st.bor); P.expr(leo, "desconfiado");
    P.aplicarPose(leoS, "aponta", 1); P.expr(leoS, "aberta");
    P.aplicarPose(leoB, "borrifa", st.borB); P.expr(leoB, "cheirando");
    if (leoQ.visible) { P.aplicarPose(leoQ, "borrifa", 1); P.expr(leoQ, "aberta"); }
  });

  // ---------- cena 1 (gancho)
  abre("quarto");
  camera(0, { alvo: [0.45, 0.85, 0.4], fov: 14 }); camera(0.05, { fov: 12, dur: 0.5 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("quase") - 0.1);
  camera(T("toilette") - 0.3, { alvo: [0.95, 0.95, -1.25], fov: 6, ey: 1.0, dur: 0.6 });
  pop("#quase", T("quase")); off("#quase", T("regra") + 0.6);
  foco(T("quase"), leo, "maoE", { fov: 2.2, dur: 0.5 });
  carimbo("#regra", T("regra")); foco(T("regra"), leo, "corpo", { fov: 4.5, dur: 0.4 }); off("#regra", T("concentracao") - 0.4);
  // ---------- cena 2 (é que + fonte): concentração, na sala
  gira(T("concentracao") - 0.7, "sala");
  camera(T("concentracao"), { alvo: [0.3, 0.55, 0.2], fov: 11, dur: 0.6 });
  pop("#src", T("segundo")); off("#src", T("pesam") - 0.4);
  pop("#chk", T("segundo") + 0.3);
  const tT = T("toilette", T("segundo")), tP = T("eau", T("segundo")), tX = T("puro");
  tl.set(leoS, { visible: false }, tT - 0.05); pop("#c1", tT); foco(tT, null, fr[0].userData.bico, { fov: 3.0, dur: 0.5 });
  pop("#c2", tP); foco(tP, null, fr[1].userData.bico, { fov: 3.0, dur: 0.5 });
  pop("#c3", tX); foco(tX, null, fr[2].userData.bico, { fov: 3.0, dur: 0.5 });
  off("#chk", T("pesam") - 0.3);
  // ---------- cena 3: as notas pesam (banheiro)
  gira(T("pesam") - 0.6, "banheiro");
  camera(T("pesam"), { alvo: [0.35, 0.9, 0.1], fov: 12, dur: 0.6 });
  foco(T("citricos") - 0.2, leoB, "maoE", { fov: 2.0, dur: 0.5 }); foco(T("madeiras"), leoB, "pulsoD", { fov: 1.6, dur: 0.5 });
  tl.fromTo(sprayB.userData, { t: 0 }, { t: 0.99, duration: 0.5, immediateRender: false }, T("citricos") - 0.2);
  pop("#rapido", T("citricos")); off("#rapido", T("madeiras") - 0.2);
  tl.to(citrico.userData, { forca: 1, duration: 0.2 }, T("citricos")); tl.to(citrico.userData, { forca: 0, duration: 0.5 }, T("rapido"));
  pop("#fica", T("madeiras")); off("#fica", T("entao") - 0.2);
  tl.to(madeira.userData, { forca: 1, duration: 0.3 }, T("madeiras")); tl.to(madeira.userData, { forca: 0, duration: 0.3 }, T("entao") - 0.2);
  foco(T("horas"), leoB, "rosto", { fov: 3.0, dur: 0.5 });
  // ---------- cena 4: lê o rótulo e as notas
  gira(T("entao") - 0.6, "quarto", (tt) => { tl.set(leo, { visible: false }, tt); tl.set(frasco, { visible: false }, tt); tl.set(leoQ, { visible: true }, tt); tl.set(frascoQ, { visible: true }, tt); });
  camera(T("entao"), { alvo: [0.45, 0.9, 0.45], fov: 12, dur: 0.5 });
  foco(T("le", T("entao")), leoQ, "maoE", { fov: 2.0, dur: 0.5 });
  pop("#bal", T("rotulo")); off("#bal", T("quer") - 0.3);
  // ---------- chamada
  K.chamada(T("quer"), ["leo", "bia"]);
}
