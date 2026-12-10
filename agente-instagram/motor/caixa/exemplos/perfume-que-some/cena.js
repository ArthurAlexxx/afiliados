// "Perfume que some em 1 hora?" (modo de uso) · caixa 3D masculina · fonte: Cesar Veiga, perfumista do Boticário
export default function cena(K) {
  const { tl, T, O, P, camera, gira, abre, pop, off, carimbo, quadro, pessoa, sala, THREE, mesh, rbox, M, local } = K;

  // ---------- quarto: o Léo passa perfume e esfrega os pulsos
  const q = sala("quarto", { piso: "nogueira", parede: "marinho" });
  O.tapete(q, 0.35, 0.35, 1.5, 1.1);
  const comoda = O.comoda(q, 0.55, -1.3, 1.2); O.espelho(q, 0.55, 1.65, false, 0.7, 0.6);
  const frascoQ = O.perfume(q, 0.85, 0.78, -1.3, 1.1);
  const relP = O.relogio(q, 0, 0, 0, 1.1); K.naParede(relP, -0.85, 1.6);
  O.planta(q, -1.25, 0.9); O.quadro(q, 0.6, 1.7, "#7A4E2E", true);
  const leo = pessoa("leo", q, 0.35, 0.3, 0.785);
  const frascoMao = O.perfume(leo.userData.bD.mao, 0, -0.02, 0.07, 0.55); frascoMao.rotation.x = -0.4;
  const borrifo = O.borrifo(q);
  const rastro = O.rastro(q, 0.7, 0.85, 0.45); rastro.userData.forca = 0;
  // a gaveta que recebe o frasco no fim (abre na volta ao quarto)
  const frascoGaveta = O.perfume(comoda.userData.gavetas[2], 0.25, 0.0, -0.05, 0.9); frascoGaveta.visible = false;

  // ---------- banheiro: o passo a passo
  const b = sala("banheiro", { piso: "marmore", parede: "grafite" });
  O.pia(b, -0.45, -1.25); O.espelho(b, -0.45, 1.65, false, 0.8, 0.7);
  const frascoB = O.perfume(b, -0.15, 0.85, -1.2, 1.2);
  const vapor = O.vapor(b, -0.5, 0.95, -1.1); vapor.visible = false;
  const leoB = pessoa("leo", b, 0.45, -0.45, 0.785);
  const pote = K.g3(leoB.userData.bD.mao, 0, -0.05, 0.06); mesh(rbox(0.08, 0.16, 0.08, 0.03), M("#E9E4DA", 0.5), 0, 0, 0, pote); mesh(rbox(0.06, 0.04, 0.06, 0.015), M("#1E2129", 0.4), 0, 0.09, 0, pote);
  pote.visible = false;
  const aPulso = O.anel(leoB.userData.bE.mao, 0, 0.02, 0, 0.09);
  const aCot = O.anel(leoB.userData.bE.cot, 0, 0, 0, 0.1);
  const aPesc = O.anel(leoB.userData.cabeca, 0, -0.3, 0, 0.17);
  const rastroB = O.rastro(b, 0.8, 0.9, -0.3); rastroB.userData.forca = 0;

  // ---------- estado animado
  const st = { esf: 0, bor: 0, passo: 0, seca: 0, bia: 0, gav: 0 };
  const v = new THREE.Vector3();
  quadro((t) => {
    // quarto: borrifa (pose borrifa), depois esfrega (pulsos juntos se mexendo)
    if (st.esf > 0) { P.aplicarPose(leo, "esfrega", st.esf, "parada"); leo.userData.bE.ombro.rotation.y += 0.12 * Math.sin(t * 22); leo.userData.bD.ombro.rotation.y -= 0.12 * Math.sin(t * 22); frascoMao.visible = false; }
    else if (st.bor > 0) { P.aplicarPose(leo, "borrifa", st.bor); frascoMao.visible = true; }
    else { P.aplicarPose(leo, "parada"); frascoMao.visible = false; }
    if (st.bia > 0) { P.aplicarPose(leo, "maos_cintura", 1); leo.rotation.y = 1.15; }
    P.expr(leo, st.bia > 0 ? "feliz" : st.esf > 0.5 ? "desconfiado" : "feliz");
    local(leo.userData.bE.mao, v); borrifo.position.copy(v); borrifo.rotation.y = 0.8;
    // banheiro: hidratante, os pontos e o "deixa secar" (mãos paradas, longe do corpo)
    if (st.passo === 1) { P.aplicarPose(leoB, "segura", 1); pote.visible = true; }
    else if (st.passo === 2) { P.aplicarPose(leoB, "pulso", 1); pote.visible = false; }
    else if (st.passo === 3) { P.aplicarPose(leoB, "comemora", 0.35); pote.visible = false; }
    else { P.aplicarPose(leoB, "parada"); pote.visible = false; }
    P.expr(leoB, st.passo ? "aberta" : "feliz");
    vapor.userData.nuvens.forEach((n, i) => { n.position.y = ((t * 0.35 + i * 0.2) % 1) * 0.7; n.material.opacity = 0.5 * (1 - ((t * 0.35 + i * 0.2) % 1)); });
    comoda.userData.gavetas[2].position.z = 0.24 + st.gav * 0.32;
  });

  // ---------- cena 1 (gancho): borrifa, esfrega, o cheiro some e o relógio anda 1 hora
  abre("quarto");
  camera(0, { alvo: [0.35, 1.05, 0.3], fov: 13 }); camera(0.3, { fov: 12, dur: 2 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("esfregar") - 0.15);
  tl.to(st, { bor: 1, duration: 0.3 }, T("passa") - 0.2);
  tl.fromTo(borrifo.userData, { t: 0 }, { t: 0.99, duration: 0.7, immediateRender: false }, T("perfume") - 0.05);
  tl.set(rastro.userData, { forca: 1 }, T("perfume"));
  tl.to(st, { esf: 1, duration: 0.25 }, T("esfrega") - 0.1);
  camera(T("esfrega"), { alvo: [0.35, 0.8, 0.45], fov: 9, ey: 0.7, dur: 0.5, ease: "power3.out" });
  camera(T("hora") - 0.2, { alvo: [-0.85, 1.75, -1.5], fov: 7, dur: 0.7 });
  const rel = { h: 20, m: 0 }; tl.to(rel, { h: 21, duration: 1.4, ease: "power1.inOut", onUpdate: () => relP.userData.hora(Math.floor(rel.h), (rel.h % 1) * 60) }, T("hora") - 0.1);
  relP.userData.hora(20, 0);
  tl.to(rastro.userData, { forca: 0, duration: 1.2 }, T("hora"));
  camera(T("ninguem"), { alvo: [0.35, 1.0, 0.3], fov: 13, dur: 0.6 });
  // ---------- cena 2 (é que): esfregar esquenta e as notas de saída evaporam
  carimbo("#naoesf", T("esfregar")); off("#naoesf", T("esquenta") + 0.6);
  camera(T("esfregar"), { alvo: [0.35, 0.8, 0.45], fov: 8, ey: 0.7, dur: 0.4 });
  pop("#saida", T("notas")); off("#saida", T("perfumista") - 0.4);
  tl.set(rastro.userData, { forca: 0.8 }, T("notas")); tl.to(rastro.userData, { forca: 0, duration: 1.0 }, T("evaporarem"));
  // ---------- cena 3 (fonte + passo a passo): banheiro
  gira(T("perfumista") - 0.75, "banheiro", (tt) => { tl.set(st, { esf: 0, bor: 0 }, tt); });
  camera(T("perfumista") + 0.05, { alvo: [0.0, 1.0, -0.7], fov: 17, dur: 0.8 });
  pop("#src", T("perfumista") + 0.05); off("#src", T("primeiro") - 0.35);
  camera(T("hidratada"), { alvo: [0.45, 1.0, -0.45], fov: 13, dur: 0.6 });
  pop("#chk", T("primeiro") - 0.05);
  tl.set(st, { passo: 1 }, T("primeiro")); pop("#c1", T("hidratante"));
  tl.set(st, { passo: 2 }, T("segundo")); pop("#c2", T("circulacao"));
  camera(T("circulacao"), { alvo: [0.45, 1.05, -0.4], fov: 11, dur: 0.5 });
  tl.set(aPulso, { visible: true }, T("pulso", T("segundo"))); tl.set(aPulso, { visible: false }, T("cotovelo") - 0.02);
  tl.set(aCot, { visible: true }, T("cotovelo")); tl.set(aCot, { visible: false }, T("pescoco") - 0.02);
  tl.set(aPesc, { visible: true }, T("pescoco")); tl.set(aPesc, { visible: false }, T("terceiro") - 0.05);
  tl.set(rastroB.userData, { forca: 1 }, T("pescoco"));
  tl.set(st, { passo: 3 }, T("terceiro")); pop("#c3", T("secar"));
  off("#chk", T("frasco") - 0.6);
  // ---------- cena 4: o vapor do banheiro estraga, o frasco vai pra gaveta do quarto
  tl.set(st, { passo: 0 }, T("frasco") - 0.1); tl.set(leoB, { visible: false }, T("frasco") - 0.1); tl.set(rastroB.userData, { forca: 0 }, T("frasco") - 0.1);
  tl.set(vapor, { visible: true }, T("frasco") - 0.1);
  camera(T("frasco") - 0.1, { alvo: [-0.3, 1.0, -1.15], fov: 10, ey: 1.0, dur: 0.6 });
  carimbo("#vapor", T("vapor")); off("#vapor", T("fez") - 0.3);
  gira(T("fez") - 0.45, "quarto", (tt) => { tl.set(frascoQ, { visible: false }, tt); tl.set(frascoGaveta, { visible: true }, tt); tl.set(st, { gav: 1 }, tt); tl.set(rastro.userData, { forca: 1 }, tt); tl.set(leo, { visible: false }, tt); tl.set(rastro.position, { x: 0.8, y: 1.1, z: -0.15 }, tt); });
  camera(T("fez") + 0.1, { alvo: [0.55, 0.65, -1.0], fov: 12, ey: 1.4, dur: 0.6 });
  pop("#gaveta", T("fez") + 0.1); off("#gaveta", T("agora") - 0.1);
  // ---------- cena 5 (virada): a Bia chega e pergunta o perfume
  const bia = pessoa("bia", q, 1.5, -0.3, -0.2); bia.visible = false;
  tl.set(bia, { visible: true }, T("agora") - 0.1); tl.set(leo, { visible: true }, T("agora") - 0.1);
  tl.set(st, { gav: 0 }, T("agora") - 0.1);
  const bp = { x: 1.6 }; tl.fromTo(bp, { x: 1.6 }, { x: 1.0, duration: 0.8, ease: "power2.out", immediateRender: false, onUpdate: () => { bia.position.x = bp.x; } }, T("agora"));
  quadro((t) => { if (!bia.visible) return; P.andar(bia, t * 12, bp.x > 1.02 ? 1 : 0); bia.rotation.y = bp.x > 1.02 ? -1.57 : 0.15; P.expr(bia, "aberta"); bia.userData.cabeca.rotation.z = bp.x > 1.02 ? 0 : 0.15; });
  tl.set(st, { bia: 1 }, T("agora"));
  camera(T("agora"), { alvo: [0.65, 1.1, 0.1], fov: 14, dur: 0.8 });
  pop("#bbia", T("perguntar")); off("#bbia", T("quer") - 0.35);
  camera(T("ela") - 0.1, { alvo: [0.75, 1.2, -0.05], fov: 11, dur: 0.5, ease: "power3.out" });
  // ---------- chamada
  K.chamada(T("quer"), ["leo", "bia"]);
}
