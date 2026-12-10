// "Bicicleta sem pedal?" (10/12 16h) · caixa 3D · fonte: fabricantes de bicicleta de equilíbrio (a partir de ~18 meses)
export default function cena(K) {
  const { tl, T, O, P, camera, gira, abre, pop, off, carimbo, quadro, pessoa, sala, THREE, mesh, rbox, M } = K;
  // a criança (2 anos) em blocos, com capacete opcional
  function crianca(p, x, z, ry) {
    const k = P.pessoa({ roupa: M("#F6C744", 0.85), calca: "#6FB7E9", cabelo: "#5B3426", curto: true, pele: "#E7B08E", sola: "#F0708F", sapato: "#FFFFFF", gola: "#FFFFFF" });
    k.scale.setScalar(0.52); k.position.set(x, 0, z); k.rotation.y = ry; p.add(k);
    const cap = mesh(rbox(0.42, 0.18, 0.44, 0.08), M("#F0708F", 0.4), 0, 0, 0, k.userData.cabeca); cap.position.y = 0.2; cap.visible = false; k.userData.cap = cap;
    return k;
  }
  // bicicleta sob a criança (frente para onde ela olha), com rodinhas ou pedal
  function bike(p, kid, o = {}) {
    const g = new THREE.Group(); p.add(g); const b = O.bicicleta(g, 0, 0, -Math.PI / 2, o.cor || "#6FB7E9"); b.scale.setScalar(o.esc || 1);
    if (o.rodinhas) for (const sz of [-1, 1]) { const r = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10), M("#FFFFFF", 0.5), -0.36, 0.07, sz * 0.16, b); r.rotation.x = Math.PI / 2; mesh(rbox(0.04, 0.12, 0.04, 0.01), M("#9AA8BC"), -0.33, 0.13, sz * 0.12, b); }
    if (o.pedal) for (const sz of [-1, 1]) mesh(rbox(0.08, 0.03, 0.06, 0.01), M("#3A3442", 0.6), 0.02, 0.16, sz * 0.1, b);
    g.userData.b = b; return g;
  }

  // ---------- sala: as duas bicicletas
  const s = sala("sala", { piso: "madeira_clara", parede: "amarelo" });
  O.janela(s, -0.5); O.planta(s, 1.3, -1.3); O.tapete(s, 0.1, 0.1, 2.0, 1.6, "#BFE3F2", "#DFF4FB");
  const bRod = bike(s, null, { rodinhas: true, pedal: true, cor: "#F0708F" }); bRod.position.set(-0.5, 0, -0.5); bRod.rotation.y = 1.57; bRod.scale.setScalar(1.15);
  const bSem = bike(s, null, { cor: "#7FC8A9" }); bSem.position.set(0.75, 0, -0.1); bSem.rotation.y = 1.57; bSem.scale.setScalar(1.15);
  const julia = pessoa("julia", s, -1.0, 0.6, 1.0);
  const kidS = crianca(s, -0.5, -0.5, 1.57); kidS.scale.setScalar(0.6); kidS.visible = false;
  // ---------- quintal: aprendendo na de equilíbrio
  const q = sala("quintal", { piso: "cinza", parede: "azul" });
  O.janela(q, 0.3); O.planta(q, -1.3, -1.3); O.planta(q, 1.3, -1.3);
  const rider = new THREE.Group(); q.add(rider);
  const kid = crianca(rider, 0, 0, 1.57); const bQ = bike(rider, kid, { cor: "#7FC8A9" }); bQ.rotation.y = 1.57;
  const juliaQ = pessoa("julia", q, -1.0, 1.0, 0.9);
  // ---------- sala de novo: a bicicleta grande, sem rodinha
  const kidG = crianca(s, -0.2, 0.0, 1.57); kidG.visible = false; kidG.scale.setScalar(0.6);
  const bG = bike(s, null, { pedal: true, cor: "#6FB7E9", esc: 1.25 }); bG.position.set(-0.2, 0, 0.0); bG.rotation.y = 1.57; bG.visible = false;

  const st = { anda: 0, voa: 0, fase: 0, surpresa: 0, festa: 0, cap: 0, roda: 0 };
  quadro((t) => {
    P.expr(julia, st.surpresa > 0.5 ? "aberta" : "feliz"); P.aplicarPose(julia, st.surpresa > 0.5 ? "aponta" : "maos_cintura", 1);
    if (st.festa > 0.5) { P.aplicarPose(julia, "comemora", 1); P.expr(julia, "rindo"); }
    // quintal: empurra com os pés, depois levanta as pernas e desliza
    const d = st.anda; rider.position.set(-1.0 + d * 2.0, 0, 0.1);
    if (st.voa < 0.5) { P.andar(kid, t * 9, st.anda > 0 && st.anda < 1 ? 1 : 0.15); }
    else { const [e, dd] = kid.userData.pernas; e.rotation.x = -0.6; dd.rotation.x = -0.6; }
    P.aplicarPose(kid, "parada"); kid.userData.bE.ombro.rotation.x = -1.1; kid.userData.bD.ombro.rotation.x = -1.1;
    P.expr(kid, st.voa > 0.5 ? "rindo" : "feliz"); rider.rotation.z = st.voa > 0.5 ? 0 : 0.03 * Math.sin(t * 6);
    kid.userData.cap.visible = st.cap > 0.5;
    P.expr(juliaQ, "feliz"); P.aplicarPose(juliaQ, st.cap > 0.5 ? "aponta" : "maos_cintura", 1);
    // bicicleta grande pedalando
    if (kidG.visible) { P.andar(kidG, t * 10, 0.6); P.aplicarPose(kidG, "parada"); kidG.userData.bE.ombro.rotation.x = -1.1; kidG.userData.bD.ombro.rotation.x = -1.1; P.expr(kidG, "rindo"); kidG.userData.cap.visible = true;
      bG.position.y = 0.01 * Math.abs(Math.sin(t * 8)); }
  });

  // ---------- cena 1 (0–6.8): rodinha parece mais fácil, mas é a sem pedal
  abre("sala");
  camera(0, { alvo: [0.0, 0.7, 0.0], fov: 19 }); camera(0.2, { fov: 17, dur: 2.5 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("rodinha") + 0.6);
  pop("#tRod", T("parece")); off("#tRod", T("mas") - 0.1);
  camera(T("parece"), { alvo: [-0.5, 0.4, -0.5], fov: 9, dur: 0.6 });
  tl.set(st, { surpresa: 1 }, T("pedal"));
  camera(T("sem"), { alvo: [0.75, 0.4, -0.1], fov: 9, dur: 0.5, ease: "power3.out" });
  pop("#tSem", T("pedal")); off("#tSem", T("e", 6.7) - 0.1);
  // ---------- cena 2 (6.9–14.5): o difícil é o equilíbrio; a rodinha faz por ela
  camera(T("e", 6.7), { alvo: [-1.05, 1.2, 0.6], fov: 10 });
  carimbo("#equi", T("equilibrio")); off("#equi", T("e", 11) - 0.1);
  tl.set(kidS, { visible: true }, T("e", 11)); tl.set(julia, { visible: false }, T("e", 11)); tl.set(st, { surpresa: 0 }, T("e", 11));
  camera(T("e", 11), { alvo: [-0.5, 0.45, -0.5], fov: 9, ey: 0.9 });
  pop("#tLugar", T("faz")); off("#tLugar", T("na", 14.5) - 0.1);
  // ---------- cena 3 (14.6–23.7): no quintal, empurra, levanta as pernas, se segura sozinha
  gira(T("na", 14.5) - 0.3, "quintal");
  camera(T("na", 14.5) + 0.4, { alvo: [-0.9, 0.5, 0.3], fov: 14, dur: 0.6 });
  tl.to(st, { anda: 0.45, duration: T("levanta") - T("empurra"), ease: "none" }, T("empurra"));
  camera(T("empurra"), { alvo: [-0.1, 0.4, 0.1], fov: 10, dur: T("levanta") - T("empurra") });
  camera(T("levanta"), { alvo: [0.7, 0.4, 0.1], fov: 10, dur: 2.2, ease: "power1.out" });
  tl.set(st, { voa: 1 }, T("levanta")); tl.to(st, { anda: 0.85, duration: 2.2, ease: "power1.out" }, T("levanta"));
  pop("#tSoz", T("sozinha")); off("#tSoz", T("os", 20.5) - 0.1);
  pop("#src", T("fabricantes")); off("#src", T("partir") - 0.1);
  camera(T("fabricantes"), { alvo: [0.0, 0.6, 0.4], fov: 17, dur: 0.8 });
  pop("#okIdade", T("partir")); off("#okIdade", T("entao") - 0.1);
  // ---------- cena 4 (23.8–30.1): banco baixo, pé no chão, capacete
  tl.set(st, { voa: 0, anda: 0.6 }, T("entao"));
  tl.set(juliaQ, { visible: false }, T("entao"));
  camera(T("entao"), { alvo: [0.2, 0.4, 0.1], fov: 10, ey: 0.75 });
  pop("#okBanco", T("banco")); pop("#okPe", T("pe", 25.5)); 
  tl.set(st, { cap: 1 }, T("capacete")); tl.fromTo(kid.userData.cap.position, { y: 0.8 }, { y: 0.2, duration: 0.35, ease: "bounce.out", immediateRender: false }, T("capacete"));
  pop("#okCap", T("capacete"));
  camera(T("capacete"), { alvo: [0.2, 0.55, 0.1], fov: 8, ey: 0.85, dur: 0.5 });
  off("#okBanco", T("quando") - 0.1); off("#okPe", T("quando") - 0.1); off("#okCap", T("quando") - 0.1);
  // ---------- cena 5 (30.2–35.5): bicicleta grande, rodinha nenhuma
  gira(T("quando") - 0.3, "sala", (tt) => { tl.set([bRod, bSem, kidS], { visible: false }, tt); tl.set([kidG, bG], { visible: true }, tt); tl.set(julia, { visible: true }, tt); tl.set(julia.position, { x: 1.0, z: -0.7 }, tt); tl.set(julia.rotation, { y: 0.6 }, tt); });
  camera(T("quando") + 0.4, { alvo: [0.2, 0.6, -0.2], fov: 15, dur: 0.8 });
  carimbo("#nenhuma", T("nenhuma")); off("#nenhuma", T("ela", 33) - 0.1);
  tl.set(st, { festa: 1 }, T("ela", 33));
  camera(T("ela", 33), { alvo: [0.45, 0.9, -0.4], fov: 13, dur: 0.6, ease: "power3.out" });
  // ---------- chamada
  K.chamada(T("quer"), ["julia", "avo"]);
}
