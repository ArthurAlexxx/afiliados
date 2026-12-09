// "O banho é do pai" (09/12 20h30) · caixa 3D · fonte: SBP, Pediatria para Famílias, Banho do bebê
export default function cena(K) {
  const { tl, T, O, P, camera, gira, abre, pop, off, carimbo, quadro, pessoa, sala, noColo, THREE, mesh, rbox, M } = K;

  // ---------- sala: ele chega em casa
  const s = sala("sala", { piso: "madeira_clara", parede: "lilas" });
  O.janela(s, -0.55); O.sofa(s, -0.55, -1.22); O.planta(s, 1.25, -1.3); O.tapete(s, 0.2, 0.3, 1.4, 1.0, "#FFF1C9", "#FFF8E2");
  const julia = pessoa("julia", s, -0.3, 0.3, 0.9); const bbColo = noColo(julia); P.expr(bbColo, "rindo");
  const marido = pessoa("marido", s, 1.5, 0.5, -1.6);
  const cel = O.celular(s); cel.visible = false;

  // ---------- banheiro: a banheira
  const b = sala("banheiro", { piso: "azulejo", parede: "azul" });
  const banh = O.banheira(b, 0.45, -0.75, 0);
  const pia = K.g3(b, -1.15, 0, -1.15); mesh(rbox(0.6, 0.8, 0.45, 0.04), M("#FFFFFF", 0.6), 0, 0.4, 0, pia); mesh(rbox(0.4, 0.06, 0.3, 0.05), M("#DFF4FB", 0.2), 0, 0.81, 0.02, pia);
  mesh(rbox(0.5, 0.6, 0.03, 0.02), M("#DFF4FB", 0.1), 0, 1.5, -0.2, pia);
  const toalheiro = K.g3(b, 1.2, 1.2, -1.57); mesh(rbox(0.5, 0.04, 0.04, 0.02), M("#C9D3DC", 0.3), 0, 0.3, 0, toalheiro); mesh(rbox(0.42, 0.55, 0.05, 0.03), M("#F6A9BD", 0.95), 0, 0.05, 0.03, toalheiro);
  const bbB = P.bebe(); bbB.position.set(0.0, 0.8, 0.0); banh.add(bbB);
  const lagr = [0, 1].map((i) => mesh(rbox(0.025, 0.035, 0.02, 0.01), M("#6FB7E9", 0.2), 0, 0, 0, b));
  const bolhas = [0, 1, 2, 3, 4].map((i) => mesh(new THREE.SphereGeometry(0.04 + (i % 2) * 0.02, 10, 8), new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.1, transparent: true, opacity: 0.85 }), 0.25 - i * 0.14, 0.86, -0.75 + (i % 3 - 1) * 0.12, b));
  const juliaB = pessoa("julia", b, -0.32, -0.55, 1.45);
  const maridoB = pessoa("marido", b, -0.32, -0.55, 1.45); maridoB.visible = false;
  const juliaT = pessoa("julia", b, 1.1, -0.05, -0.9); juliaT.visible = false;
  const toalha = mesh(rbox(0.34, 0.26, 0.08, 0.04), M("#F6A9BD", 0.95), 0, 0, 0, b); toalha.visible = false;

  const st = { chega: 0, cel: 0, chora: 1, pai: 0, lava: 0, ele: 0, ela: 0 };
  const v = new THREE.Vector3();
  quadro((t) => {
    // sala: ele entra andando e vai pro celular
    marido.position.x = 1.5 - st.chega * 0.75; P.andar(marido, st.chega < 1 ? st.chega * 12 : 0, st.chega < 1 ? 1 : 0);
    marido.rotation.y = st.ele > 0 ? 0.45 : st.chega < 1 ? -1.6 : -1.6 + Math.min(1, st.cel * 2) * 2.4;
    if (st.cel > 0) { P.aplicarPose(marido, "celular", Math.min(1, st.cel)); cel.visible = true; K.local(marido.userData.bD.mao, v); cel.position.copy(v).add(new THREE.Vector3(0, 0.12, 0.04)); cel.rotation.set(-0.3, marido.rotation.y, 0); }
    else if (st.ele > 0) { P.aplicarPose(marido, "maos_cintura", st.ele); cel.visible = false; } else { P.aplicarPose(marido, "parada"); cel.visible = false; }
    P.expr(marido, st.ele > 0.5 ? "aberta" : "feliz"); P.expr(julia, st.ela > 0.5 ? "aberta" : "feliz");
    julia.userData.cabeca.rotation.set(0.15, 0, 0);
    // banheiro: quem dá o banho (ela com o bebê chorando × ele assumindo), mãos na banheira
    const quem = st.pai > 0.5 ? maridoB : juliaB; juliaB.visible = st.pai <= 0.5; maridoB.visible = st.pai > 0.5;
    P.aplicarPose(quem, "colo", 0.75); quem.userData.cabeca.rotation.set(0.45, 0, 0);
    if (st.lava > 0 && st.lava < 1) { P.aplicarPose(maridoB, "barriga", 1); maridoB.userData.bE.ombro.rotation.y = 0.3 * Math.sin(t * 16); maridoB.userData.bD.ombro.rotation.y = -0.3 * Math.sin(t * 16); maridoB.userData.cabeca.rotation.set(0.3, 0, 0); }
    P.expr(juliaB, "aberta"); P.expr(maridoB, "feliz");
    if (st.chora > 0.5) { P.expr(bbB, "rindo"); bbB.userData.bracos.forEach((a, i) => (a.rotation.x = 0.6 * Math.sin(t * 14 + i * 3))); }
    else { P.expr(bbB, "feliz"); bbB.userData.bracos.forEach((a, i) => (a.rotation.x = 0.3 * Math.sin(t * 4 + i * 3))); }
    lagr.forEach((l, i) => { l.visible = st.chora > 0.5; const f = (t * 1.6 + i * 0.5) % 1; l.position.set(0.2 + 0.07 * (i ? 1 : -1) * 0 + 0.0, 0.98 - f * 0.12, -0.75 + (i ? 0.08 : -0.08)); });
    bolhas.forEach((o, i) => { o.visible = st.chora <= 0.5; o.position.y = 0.86 + 0.02 * Math.sin(t * 3 + i); });
    if (juliaT.visible) { P.aplicarPose(juliaT, "colo", 0.8); P.expr(juliaT, "aberta"); K.local(juliaT.userData.bD.mao, v); toalha.position.copy(v).add(new THREE.Vector3(-0.1, 0.05, 0.05)); toalha.rotation.y = -0.3; }
  });
  // ---------- cena 1 (0–4.8): sala, ele chega em casa
  abre("sala");
  camera(0, { alvo: [0.3, 0.8, 0.3], fov: 21 }); camera(0.2, { fov: 19, dur: 2.5 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("num") - 0.1);
  tl.to(st, { chega: 1, duration: 1.4, ease: "power1.inOut" }, T("turno") - 0.4);
  // ---------- cena 2 (4.9–9.8): jeito 1, ele no celular; ela dá banho com o bebê chorando
  pop("#j1", T("num")); off("#j1", T("no", 10) - 0.1);
  tl.to(st, { cel: 1, duration: 0.4 }, T("celular") - 0.3);
  camera(T("chega", 5), { alvo: [0.75, 1.0, 0.5], fov: 12, dur: 0.6 });
  gira(T("e", 7.8) - 0.2, "banheiro");
  camera(T("e", 7.8) + 0.4, { alvo: [0.2, 0.85, -0.6], fov: 13, ey: 1.1, dur: 0.8 });
  // ---------- cena 3 (10.4–13.1): jeito 2, ele lava a mão e assume
  pop("#j2", T("no", 10)); off("#j2", T("a", 13.5) - 0.1);
  tl.set(st, { pai: 1, lava: 0.5, chora: 0 }, T("no", 10));
  tl.set(maridoB.position, { x: -1.1, z: -0.75 }, T("no", 10)); tl.set(maridoB.rotation, { y: 3.4 }, T("no", 10));
  camera(T("no", 10), { alvo: [-0.6, 1.0, -0.8], fov: 14, ey: 0.9 });
  tl.set(maridoB.position, { x: -0.32, z: -0.55 }, T("assume") - 0.15); tl.set(maridoB.rotation, { y: 1.45 }, T("assume") - 0.15); tl.set(st, { lava: 1 }, T("assume") - 0.15);
  camera(T("assume") - 0.15, { alvo: [0.15, 0.85, -0.6], fov: 12, ey: 1.1 });
  // ---------- cena 4 (13.9–25): a regra da SBP
  pop("#src", T("sociedade")); off("#src", T("agua") + 0.4);
  camera(T("sociedade"), { alvo: [0.3, 0.8, -0.5], fov: 17, ey: 1.2, dur: 1.2 });
  pop("#okT", T("trinta")); pop("#okM", T("cinco")); off("#okT", T("ele", 25.5) - 0.1); off("#okM", T("ele", 25.5) - 0.1);
  camera(T("nunca"), { alvo: [0.4, 0.85, -0.7], fov: 10, ey: 1.6, dur: 0.6, ease: "power3.out" });
  carimbo("#nunca", T("sozinho")); off("#nunca", T("ele", 25.5) - 0.1);
  // ---------- cena 5 (26–30.5): os dois têm razão (na sala)
  gira(T("ele", 25.5) - 0.3, "sala", (tt) => { tl.set(st, { cel: 0 }, tt); });
  tl.set(st, { ele: 1 }, T("ele", 25.5));
  camera(T("ele", 25.5) + 0.4, { alvo: [0.3, 0.9, 0.4], fov: 17, dur: 0.8 });
  pop("#bEle", T("trabalhou")); off("#bEle", T("trabalha") - 0.1);
  tl.to(st, { ela: 1, duration: 0.2 }, T("ela", 28)); pop("#bEla", T("ela", 28)); off("#bEla", T("trabalha") - 0.1);
  // ---------- cena 6 (31.4–37.4): exceção e a frase pro par
  pop("#noite", T("troca")); off("#noite", T("manda") - 0.1);
  camera(T("trabalha"), { alvo: [0.3, 0.8, 0.3], fov: 21, dur: 0.8 });
  gira(T("manda") - 0.3, "banheiro", (tt) => { tl.set(juliaT, { visible: true }, tt); tl.set(toalha, { visible: true }, tt); });
  camera(T("manda") + 0.4, { alvo: [0.25, 0.85, -0.2], fov: 18, ey: 1.0, dur: 1 });
  pop("#frase", T("banho", 35)); off("#frase", T("quer") - 0.35);
  // ---------- chamada
  K.chamada(T("quer"), ["julia", "marido"]);
}
