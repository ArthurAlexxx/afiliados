// "De bruços acordado?" (09/12 16h) · caixa 3D · fonte: OMS 2019 (via OPAS)
export default function cena(K) {
  const { tl, T, O, P, camera, gira, abre, pop, off, carimbo, contador, quadro, pessoa, sala, noBerco, deBrucos, deitaDeBrucos, THREE } = K;

  // ---------- quarto: o bebê dormindo de barriga pra cima, a vó do lado
  const q = sala("quarto", { piso: "madeira", parede: "pessego" });
  O.tapete(q, 0.25, 0.15, 2.2, 2.0); O.prateleira(q, 0.9); O.quadro(q, -0.9, 2.0);
  const berco = O.berco(q, 0.55, -0.55); const bb = noBerco(berco, { dormindo: true });
  const avo = pessoa("avo", q, -0.35, 0.45, 0.6);

  // ---------- sala de brincar: o tapete do tempo de bruços
  const s = sala("brincar", { piso: "madeira_clara", parede: "verde" });
  O.janela(s, -0.6); O.planta(s, 1.25, -1.3); O.prateleira(s, 0.7, 1.6);
  O.tapete(s, 0.15, 0.3, 1.9, 1.6, "#BFE3F2", "#DFF4FB");
  const bebe = deBrucos(s, 0.35, 0.15, 2.36);
  const julia = pessoa("julia", s, -0.55, 0.55, 0.9); julia.rotation.order = "YXZ";
  const avoS = pessoa("avo", s, 1.55, -0.3, -0.25); avoS.visible = false;
  const carr = O.carrinho(s, 0.95, -0.9, -0.3); carr.visible = false;
  // brinquedos coloridos (blocos de empilhar)
  const brinq = new THREE.Group(); brinq.position.set(0.78, 0, 0.6); s.add(brinq); brinq.visible = false;
  ["#F0708F", "#FFC94D", "#6FB7E9"].forEach((c, i) => K.mesh(K.rbox(0.12 - i * 0.02, 0.1, 0.12 - i * 0.02, 0.03), K.M(c, 0.5), 0, 0.05 + i * 0.1, 0, brinq));

  const st = { nod: 0, olha: 0, deita: 0, vo: 0 };
  quadro((t) => {
    P.expr(avo, st.nod > 0 ? "aberta" : "feliz"); avo.userData.cabeca.rotation.z = st.nod * 0.18 * Math.sin(t * 6);
    // bebê de bruços: cabeça balança de leve, braços remam
    bebe.userData.cabeca.rotation.y = 0.12 * Math.sin(t * 2.2); bebe.userData.bracos.forEach((a, i) => (a.rotation.x = 0.35 * Math.sin(t * 5 + i * 2)));
    if (st.deita < 0.5) { P.aplicarPose(julia, "maos_cintura", st.olha); P.expr(julia, "feliz"); julia.userData.cabeca.rotation.set(0.25 * st.olha, 0, 0); }
    else { P.aplicarPose(julia, "parada"); P.expr(julia, "aberta"); }
    if (st.vo > 0) { avoS.visible = true; avoS.position.x = 1.55 - st.vo * 0.5; avoS.rotation.x = 0; P.andar(avoS, st.vo < 1 ? st.vo * 12 : 0, st.vo < 1 ? 1 : 0);
      if (st.vo >= 1) { P.aplicarPose(avoS, "susto", 1); P.expr(avoS, "aberta"); avoS.userData.cabeca.rotation.z = 0.25 * Math.sin(t * 9); avoS.userData.cabeca.rotation.x = 0.3; } }
    brinq.rotation.y = 0.3 * Math.sin(t * 3);
  });

  // ---------- cena 1 (0–7.4): quarto, dormindo de barriga pra cima; a vó acha que acordado é igual
  abre("quarto");
  camera(0, { alvo: [0.3, 0.6, -0.4], fov: 15, ey: 1.6 }); camera(0.2, { fov: 13, dur: 2 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("e", 2) - 0.1);
  pop("#okDorme", T("barriga")); off("#okDorme", T("e", 2) - 0.1);
  camera(T("e", 2), { alvo: [-0.1, 0.8, 0.1], fov: 19, ey: 0.82, dur: 0.6, ease: "power2.inOut" });
  tl.to(st, { nod: 1, duration: 0.2 }, T("acha")); pop("#balVo", T("acha")); off("#balVo", T("so") - 0.1);
  carimbo("#contrario", T("contrario")); off("#contrario", T("e", 7) - 0.1);
  // ---------- cena 2 (7.5–17.7): OMS, 30 minutos de bruços, acordado e com alguém olhando
  gira(T("e", 7) - 0.3, "brincar");
  camera(T("e", 7) + 0.5, { alvo: [0.2, 0.4, 0.2], fov: 17, ey: 0.8, dur: 1.2 });
  pop("#src", T("organizacao")); off("#src", T("bebe", 10) + 1.0);
  pop("#tag30", T("trinta")); off("#tag30", T("nao", 18) - 0.1);
  camera(T("trinta") - 0.2, { alvo: [0.5, 0.25, 0.3], fov: 9, ey: 0.6, dur: 0.6, ease: "power3.out" });
  camera(T("acordado", 15) - 0.1, { alvo: [0.0, 0.6, 0.3], fov: 17, ey: 1.0, dur: 0.6 });
  tl.to(st, { olha: 1, duration: 0.4 }, T("alguem"));
  pop("#okOlha", T("acordado", 15)); off("#okOlha", T("nao", 18) - 0.1);
  // ---------- cena 3 (18.6–26.5): aos pouquinhos (contador) e o limite do carrinho
  pop("#badge", T("nao", 18)); contador("#bnum", 0, 3, T("tres"), 0.5); contador("#bnum", 3, 8, T("cinco"), 0.5);
  camera(T("tres") - 0.2, { alvo: [0.45, 0.3, 0.3], fov: 12, ey: 0.7, dur: 0.6 });
  tl.set(carr, { visible: true }, T("carrinho") - 0.1); tl.fromTo(carr.position, { y: 1.4 }, { y: 0, duration: 0.45, ease: "bounce.out", immediateRender: false }, T("carrinho") - 0.1);
  camera(T("carrinho") - 0.2, { alvo: [0.8, 0.6, -0.8], fov: 13, ey: 0.9, dur: 0.6 });
  carimbo("#umaHora", T("maximo")); off("#umaHora", T("entao") - 0.1);
  off("#badge", T("entao") - 0.1);
  // ---------- cena 4 (27.6–36.6): então, tapete, deita junto, brinquedo; a vó faz careta
  tl.set(carr, { visible: false }, T("entao") - 0.05);
  camera(T("entao"), { alvo: [0.1, 0.35, 0.3], fov: 15, ey: 1.0, dur: 0.7 });
  tl.set(st, { deita: 1 }, T("deita", 29));
  tl.call(() => {}, null, T("deita", 29));
  tl.set(julia.position, { x: -0.56, z: -0.12 }, T("deita", 29)); tl.set(julia.rotation, { x: Math.PI / 2, y: 0.785 }, T("deita", 29));
  tl.set(julia.position, { y: 0.17 }, T("deita", 29)); tl.set(julia.userData.cabeca.rotation, { x: -1.2, y: 0, z: 0 }, T("deita", 29));
  camera(T("deita", 29), { alvo: [0.4, 0.25, 0.45], fov: 11, ey: 0.75, dur: 0.8 });
  tl.set(brinq, { visible: true }, T("brinquedo")); tl.fromTo(brinq.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 0.4, ease: "back.out(2)", immediateRender: false }, T("brinquedo"));
  tl.to(st, { vo: 1, duration: 0.8, ease: "power2.out" }, T("se", 33));
  camera(T("se", 33), { alvo: [0.55, 0.5, 0.15], fov: 15, ey: 0.75, dur: 0.8 });
  pop("#tagCareta", T("careta")); off("#tagCareta", T("pra", 37) - 0.1);
  // ---------- cena 5 (37.7–40.8): pra dormir, de barriga pra cima
  gira(T("pra", 37) - 0.3, "quarto");
  camera(T("pra", 37) + 0.4, { alvo: [0.55, 0.55, -0.55], fov: 8, ey: 9 });
  camera(T("pra", 37) + 0.4, { fov: 7, dur: 2.5 });
  tl.set(avo, { visible: false }, T("pra", 37));
  pop("#okFim", T("barriga", 38)); off("#okFim", T("quer") - 0.35);
  // ---------- chamada
  K.chamada(T("quer"), ["julia", "avo"]);
}
