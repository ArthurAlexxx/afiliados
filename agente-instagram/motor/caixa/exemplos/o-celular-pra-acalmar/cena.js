// "O celular pra acalmar" (10/12 20h30) · caixa 3D · fonte: OMS (2019), via ONU Brasil
export default function cena(K) {
  const { tl, T, O, P, camera, gira, abre, pop, off, carimbo, quadro, pessoa, sala, deBrucos, THREE, mesh, rbox, M, g3 } = K;
  const v = new THREE.Vector3();
  // celular comum (tela acesa, sem grupo)
  function fone(p, esc = 1) { const g = g3(p, 0, 0, 0); g.scale.setScalar(esc); mesh(rbox(0.12, 0.22, 0.02, 0.012), M("#2A2530", 0.3), 0, 0, 0, g);
    const tela = mesh(rbox(0.1, 0.19, 0.005, 0.004), new THREE.MeshStandardMaterial({ color: "#8FD0FF", emissive: "#6FB7E9", emissiveIntensity: 0.9 }), 0, 0, 0.011, g);
    ["#F0708F", "#FFC94D", "#7FC8A9"].forEach((c, i) => mesh(rbox(0.05, 0.035, 0.004, 0.004), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6 }), 0, 0.05 - i * 0.05, 0.015, g)); g.userData.tela = tela; return g; }
  function blocos(p, x, z) { const g = g3(p, x, 0, z); [["#F0708F", 0, 0], ["#FFC94D", 0.15, 0.02], ["#6FB7E9", 0.06, 0.13], ["#7FC8A9", 0.03, 0.04]].forEach(([c, bx, bz], i) => mesh(rbox(0.12, 0.12, 0.12, 0.03), M(c, 0.5), bx, i === 3 ? 0.18 : 0.06, bz, g)); return g; }
  function senta(p) { p.position.y = -0.31; p.userData.pernas.forEach((l) => (l.rotation.x = -1.5)); }

  // ---------- sala: o choro e o celular
  const s = sala("sala", { piso: "madeira", parede: "azul" });
  O.janela(s, -0.5); O.sofa(s, -0.4, -1.22); O.planta(s, 1.3, -1.3); O.tapete(s, 0.2, 0.3, 1.8, 1.4, "#FFF1C9", "#FFF8E2");
  const bebe = deBrucos(s, 0.3, 0.35, 2.36);
  const marido = pessoa("marido", s, 1.5, -0.3, -1.6);
  const cel = fone(s, 1.3); cel.visible = false;
  const julia = pessoa("julia", s, -0.75, 0.45, 0.9); julia.visible = false;
  // ---------- brincar: no chão com os blocos
  const b = sala("brincar", { piso: "madeira_clara", parede: "verde" });
  O.janela(b, 0.3); O.prateleira(b, -0.6, 1.7); O.tapete(b, 0.15, 0.25, 2.0, 1.6, "#BFE3F2", "#DFF4FB");
  const bebeB = deBrucos(b, 0.45, 0.6, 2.36);
  const maridoB = pessoa("marido", b, -0.3, -0.25, 0.8); senta(maridoB);
  const bl = blocos(b, 0.2, 0.15);
  const juliaB = pessoa("julia", b, 0.95, -0.35, 0.3); senta(juliaB); juliaB.visible = false;
  // tela gigante riscada (o dado vira objeto)
  const tv = fone(b, 7); tv.position.set(-0.9, 0.85, -1.2); tv.rotation.y = 0.5; tv.visible = false;
  const xis = g3(tv, 0, 0, 0.03); [0.785, -0.785].forEach((r) => (mesh(rbox(0.2, 0.03, 0.01, 0.01), M("#E2445F", 0.4), 0, 0, 0, xis).rotation.z = r)); xis.visible = false;

  const st = { chega: 0, cel: 0, chora: 1, ele: 0, ela: 0, festa: 0 };
  quadro((t) => {
    // sala
    marido.position.x = 1.5 - st.chega * 0.6; P.andar(marido, st.chega > 0 && st.chega < 1 ? st.chega * 12 : 0, st.chega > 0 && st.chega < 1 ? 1 : 0);
    marido.rotation.y = st.chega < 1 ? -1.6 : 0.9;
    if (st.cel > 0) { P.aplicarPose(marido, "entregar", 1); cel.visible = true; K.local(marido.userData.bD.mao, v); cel.position.copy(v).add(new THREE.Vector3(0.02, 0.05, 0.04)); cel.rotation.set(0, 0.9, 0); }
    else if (st.ele > 0.5) { P.aplicarPose(marido, "maos_cintura", 1); cel.visible = false; } else { P.aplicarPose(marido, "parada"); cel.visible = false; }
    P.expr(marido, st.ele > 0.5 ? "aberta" : st.chega >= 1 && st.cel === 0 ? "aberta" : "feliz");
    if (st.chora > 0.5) { P.expr(bebe, "rindo"); bebe.userData.bracos.forEach((a, i) => (a.rotation.x = 0.7 * Math.sin(t * 14 + i * 3))); }
    else { P.expr(bebe, "feliz"); bebe.userData.bracos.forEach((a, i) => (a.rotation.x = 0.1 * Math.sin(t * 2 + i))); bebe.userData.cabeca.rotation.y = 0; }
    if (julia.visible) { P.aplicarPose(julia, st.ela > 0.5 ? "maos_cintura" : "parada", 1); P.expr(julia, st.ela > 0.5 ? "aberta" : "feliz"); }
    // brincar
    P.expr(bebeB, "feliz"); bebeB.userData.bracos.forEach((a, i) => (a.rotation.x = 0.4 * Math.sin(t * 5 + i * 2))); bebeB.userData.cabeca.rotation.y = 0.12 * Math.sin(t * 2);
    P.aplicarPose(maridoB, "entregar", 0.6); P.expr(maridoB, "feliz"); maridoB.userData.cabeca.rotation.x = 0.2;
    bl.children[3].position.y = 0.18 + 0.03 * Math.abs(Math.sin(t * 3));
    if (juliaB.visible) { P.aplicarPose(juliaB, st.festa > 0.5 ? "comemora" : "parada", 1); P.expr(juliaB, "rindo"); juliaB.userData.pernas.forEach((l) => (l.rotation.x = -1.5)); }
    maridoB.userData.pernas.forEach((l) => (l.rotation.x = -1.5));
  });

  // ---------- cena 1 (0–4.5): o celular não acalma, só adia
  abre("sala");
  tl.set(st, { chega: 1, cel: 1 }, 0); tl.set(marido.position, { x: 0.9 }, 0);
  camera(0, { alvo: [0.6, 0.6, 0.1], fov: 16 }); camera(0.2, { fov: 14, dur: 2.5 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("so") - 0.1);
  carimbo("#adia", T("adia")); off("#adia", T("num") - 0.1);
  // ---------- cena 2 (4.6–10.5): jeito 1, chega cansado, o bebê chora, o celular resolve
  tl.set(st, { chega: 0, cel: 0, chora: 1 }, T("num"));
  camera(T("num"), { alvo: [0.6, 0.7, 0.1], fov: 20 });
  pop("#j1", T("num")); off("#j1", T("no", 10.5) - 0.1);
  tl.to(st, { chega: 1, duration: 1.2, ease: "power1.inOut" }, T("ele") - 0.2);
  camera(T("bebe", 6.5), { alvo: [0.15, 0.1, 0.5], fov: 7, ey: 0.7 });
  tl.set(st, { cel: 1 }, T("celular", 8)); tl.set(st, { chora: 0 }, T("resolve"));
  camera(T("celular", 8), { alvo: [0.6, 0.7, 0.2], fov: 13, dur: 0.6 });
  pop("#t10", T("dez")); off("#t10", T("no", 10.5) - 0.1);
  // ---------- cena 3 (10.6–15.4): jeito 2, no chão com os blocos
  gira(T("no", 10.5) - 0.3, "brincar");
  camera(T("no", 10.5) + 0.4, { alvo: [0.1, 0.5, 0.15], fov: 15, dur: 0.8 });
  pop("#j2", T("no", 10.5) + 0.3); off("#j2", T("a", 15.4) - 0.1);
  camera(T("blocos"), { alvo: [0.3, 0.0, 0.4], fov: 11, ey: 0.75, dur: 0.8 });
  // ---------- cena 4 (15.5–26.8): a regra da OMS (tela gigante riscada)
  tl.set(tv, { visible: true }, T("a", 15.4)); tl.fromTo(tv.scale, { x: 0.1, y: 0.1, z: 0.1 }, { x: 7, y: 7, z: 7, duration: 0.5, ease: "back.out(1.6)", immediateRender: false }, T("a", 15.4));
  camera(T("a", 15.4), { alvo: [-0.4, 0.8, -0.5], fov: 21, dur: 0.8 });
  pop("#src", T("organizacao")); off("#src", T("antes") - 0.1);
  tl.set(xis, { visible: true }, T("nenhum")); tl.fromTo(xis.scale, { x: 0.1, y: 0.1, z: 0.1 }, { x: 1, y: 1, z: 1, duration: 0.3, ease: "back.out(2)", immediateRender: false }, T("nenhum"));
  pop("#ok2", T("antes")); pop("#ok4", T("de", 22.5));
  camera(T("antes"), { alvo: [-0.6, 0.9, -0.8], fov: 15, dur: 1.2 });
  camera(T("de", 22.5), { alvo: [-0.2, 0.7, -0.3], fov: 20, dur: 1.2 });
  off("#ok2", T("ele", 26.9) - 0.1); off("#ok4", T("ele", 26.9) - 0.1);
  // ---------- cena 5 (27–33.8): os dois têm razão
  gira(T("ele", 26.9) - 0.3, "sala", (tt) => { tl.set(st, { cel: 0, chora: 0, ele: 1 }, tt); tl.set(julia, { visible: true }, tt); tl.set(bebe, { visible: false }, tt); });
  camera(T("ele", 26.9) + 0.4, { alvo: [0.3, 1.0, 0.3], fov: 17, dur: 0.8 });
  pop("#bEle", T("diz")); off("#bEle", T("verdade") - 0.1);
  pop("#tVer", T("verdade")); off("#tVer", T("ela", 30) - 0.1);
  tl.set(st, { ela: 1 }, T("ela", 30));
  camera(T("ela", 30), { alvo: [-0.75, 1.0, 0.45], fov: 11, dur: 0.6 });
  pop("#bEla", T("ela", 30)); off("#bEla", T("tambem") - 0.1);
  pop("#tTam", T("tambem")); off("#tTam", T("dia", 33.5) - 0.1);
  // ---------- cena 6 (33.9–37.8): dia ruim, amanhã recomeça
  camera(T("dia", 33.5), { alvo: [0.3, 1.0, 0.3], fov: 18, dur: 0.8 });
  tl.set(st, { ela: 0, ele: 0 }, T("tudo", 35.5));
  pop("#tAma", T("amanha")); off("#tAma", T("manda") - 0.1);
  // ---------- cena 7 (37.9–42.3): a frase pro par, no chão os dois
  gira(T("manda") - 0.3, "brincar", (tt) => { tl.set([tv], { visible: false }, tt); tl.set(juliaB, { visible: true }, tt); tl.set(st, { festa: 1 }, tt); });
  camera(T("manda") + 0.4, { alvo: [0.3, 0.5, 0.1], fov: 17, dur: 1 });
  pop("#frase", T("celular", 39)); off("#frase", T("quer") - 0.35);
  // ---------- chamada
  K.chamada(T("quer"), ["julia", "marido"]);
}
