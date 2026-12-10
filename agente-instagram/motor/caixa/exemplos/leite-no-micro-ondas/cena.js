// "Leite no micro-ondas?" (10/12 11h30) · caixa 3D · fonte: Ministério da Saúde, cartilha para a mulher trabalhadora que amamenta
export default function cena(K) {
  const { tl, T, O, P, camera, gira, abre, pop, off, carimbo, quadro, pessoa, sala, noColo, THREE, mesh, rbox, M, g3 } = K;
  const v = new THREE.Vector3();
  const quente = (cor) => new THREE.MeshStandardMaterial({ color: cor, emissive: cor, emissiveIntensity: 0.6, roughness: 0.4 });
  // fogão de mesa com panela (água, bolhas e chama)
  function fogao(p, x, z) {
    const g = g3(p, x, 0.85, z); mesh(rbox(0.56, 0.04, 0.44, 0.02), M("#3A3442", 0.5), 0, 0.02, 0, g);
    const chama = [-1, 0, 1].map((i) => mesh(rbox(0.05, 0.06, 0.05, 0.02), quente("#FF9A3C"), i * 0.08, 0.07, 0, g));
    mesh(rbox(0.36, 0.22, 0.36, 0.06), M("#C9D3DC", 0.3), 0, 0.15, 0, g); mesh(rbox(0.3, 0.02, 0.3, 0.05), M("#BFE3F2", 0.15), 0, 0.255, 0, g);
    mesh(rbox(0.2, 0.04, 0.04, 0.015), M("#3A3442", 0.5), 0.27, 0.22, 0, g);
    const bolhas = [0, 1, 2, 3].map((i) => mesh(new THREE.SphereGeometry(0.025, 8, 6), M("#FFFFFF", 0.1), -0.08 + (i % 2) * 0.14, 0.27, -0.07 + Math.floor(i / 2) * 0.13, g));
    g.userData = { chama, bolhas }; return g;
  }

  // ---------- cozinha: a vó e o micro-ondas
  const c = sala("cozinha", { piso: "cozinha", parede: "pessego" });
  O.janela(c, 0.2); O.bancada(c, 0.3, -1.25, 1.9); O.geladeira(c, -1.15, -1.15, 0.0);
  const micro = O.microondas(c, -0.3, 0.85, -1.25);
  const fog = fogao(c, 0.85, -1.22);
  const avo = pessoa("avo", c, -0.1, -0.2, 0.55);
  const mam = O.mamadeira(c); mam.scale.setScalar(1.3);
  // a mamadeira gigante: morna por fora, pontos fervendo por dentro
  const big = O.mamadeira(c, 0.2, 0.85, -0.9); big.scale.setScalar(3.6); big.visible = false;
  const pontos = [[-0.02, 0.05], [0.025, 0.09], [-0.015, 0.12], [0.02, 0.03]].map(([px, py]) => mesh(new THREE.SphereGeometry(0.014, 10, 8), quente("#FF4D4D"), px, py, 0.042, big));
  const julia = pessoa("julia", c, 1.15, 0.35, 0.3); const bbJ = noColo(julia); julia.visible = false;

  // ---------- cozinha verde: banho-maria
  const b = sala("banhomaria", { piso: "cozinha", parede: "verde" });
  O.janela(b, -0.5); O.planta(b, 1.3, -1.3); O.bancada(b, 0.1, -1.25, 1.8);
  const fog2 = fogao(b, 0.15, -1.22); fog2.userData.chama.forEach((f) => (f.visible = false));
  const pote = O.mamadeira(b, 0.15, 1.06, -1.22); pote.scale.setScalar(1.4);
  const juliaB = pessoa("julia", b, 0.55, -0.35, 0.35);
  const avoB = pessoa("avo", b, -0.55, -0.1, 0.9);
  const mamB = O.mamadeira(b); mamB.scale.setScalar(1.3); mamB.visible = false;
  const gota = mesh(new THREE.SphereGeometry(0.02, 10, 8), M("#FFFFFF", 0.2), 0, 0, 0, b); gota.visible = false;

  // ---------- volta à cozinha: a sobra
  const avoC = pessoa("avo", c, -0.1, -0.2, 0.6); avoC.visible = false; const bbA = noColo(avoC); P.expr(bbA, "feliz");
  const sobra = O.mamadeira(c, 0.45, 0.85, -1.15); sobra.scale.setScalar(1.6); sobra.visible = false;

  const st = { luz: 1, susto: 0, chora: 0, ferve: 1, pulso: 0, pinga: 0, porta: 0, fase: 1 };
  quadro((t) => {
    micro.userData.luz.material.emissiveIntensity = st.luz * (0.8 + 0.2 * Math.sin(t * 10));
    // vó com a mamadeira na mão
    if (avo.visible) {
      P.aplicarPose(avo, st.susto > 0.5 ? "susto" : "entregar", 1); P.expr(avo, st.susto > 0.5 ? "susto" : "feliz");
      K.local(avo.userData.bD.mao, v); mam.visible = st.susto <= 0.5; mam.position.copy(v).add(new THREE.Vector3(0.0, -0.05, 0.03));
    }
    pontos.forEach((p, i) => { p.scale.setScalar(1 + 0.35 * Math.sin(t * 9 + i * 1.7)); });
    // Júlia com o bebê (chora na hora da boca queimando)
    P.expr(bbJ, st.chora > 0.5 ? "rindo" : "feliz"); P.expr(julia, st.chora > 0.5 ? "aberta" : "feliz");
    // panela fervendo
    fog.userData.bolhas.forEach((o, i) => { o.visible = st.ferve > 0.5; o.position.y = 0.27 + 0.03 * Math.abs(Math.sin(t * 8 + i)); });
    fog.userData.chama.forEach((f, i) => { f.visible = st.ferve > 0.5; f.scale.y = 1 + 0.4 * Math.sin(t * 14 + i * 2); });
    // banho-maria: Júlia mostra, a vó concorda; depois pinga no pulso
    P.expr(avoB, "feliz"); avoB.userData.cabeca.rotation.x = 0.12 * Math.sin(t * 5);
    if (st.pulso < 0.5) { P.aplicarPose(juliaB, "aponta", 1); P.expr(juliaB, "aberta"); mamB.visible = false; gota.visible = false; }
    else {
      P.aplicarPose(juliaB, "barriga", 1); P.expr(juliaB, "feliz"); juliaB.userData.cabeca.rotation.x = 0.35;
      mamB.visible = true; mamB.position.set(0.55 + 0.3 * Math.sin(0.35) + 0.12, 0.88, -0.35 + 0.3 * Math.cos(0.35)); mamB.rotation.z = 2.3;
      gota.visible = st.pinga > 0 && st.pinga < 1; gota.position.set(mamB.position.x - 0.12, 0.83 - 0.16 * st.pinga, mamB.position.z);
    }
    // a sobra: a vó com o bebê, geladeira que não abre
    if (avoC.visible) { P.expr(avoC, st.porta > 0.5 ? "aberta" : "feliz"); }
    c.children.forEach(() => {});
  });

  // ---------- cena 1 (0–6.9): a vó esquenta no micro-ondas; Ministério da Saúde: nunca
  abre("cozinha");
  camera(0, { alvo: [-0.2, 1.05, -0.6], fov: 17 }); camera(0.2, { fov: 15, dur: 2.5 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("e", 3) - 0.1);
  pop("#src", T("ministerio")); off("#src", T("nunca") - 0.1);
  camera(T("ministerio"), { alvo: [0.0, 0.9, -0.5], fov: 21, dur: 0.6 });
  tl.set(st, { susto: 1, luz: 0 }, T("nunca"));
  camera(T("nunca"), { alvo: [-0.1, 1.45, -0.2], fov: 10, dur: 0.4, ease: "power3.out" });
  carimbo("#nunca", T("nunca")); off("#nunca", T("e", 6.9) - 0.1);
  // ---------- cena 2 (7–14.9): o dado vira objeto, a mamadeira gigante
  tl.set(avo, { visible: false }, T("e", 6.9)); tl.set(mam, { visible: false }, T("e", 6.9)); tl.set(big, { visible: true }, T("e", 6.9));
  tl.set(pontos.map((p) => p), { visible: false }, T("e", 6.9));
  camera(T("e", 6.9), { alvo: [0.2, 1.25, -0.9], fov: 13, ey: 0.9 });
  camera(T("e", 6.9) + 0.1, { fov: 11, dur: 3 });
  pop("#tMorno", T("morno")); off("#tMorno", T("pontos") - 0.1);
  tl.set(pontos, { visible: true }, T("pontos")); pop("#tFerve", T("pontos")); off("#tFerve", T("queimam") - 0.1);
  tl.set(st, { chora: 1 }, T("queimam")); tl.set(julia, { visible: true }, T("queimam"));
  camera(T("queimam"), { alvo: [1.15, 1.05, 0.35], fov: 8, dur: 0.5, ease: "power3.out" });
  // ---------- cena 3 (15–20.1): ferver também não
  tl.set(st, { chora: 0 }, T("e", 14.9)); tl.set(big, { visible: false }, T("e", 14.9)); tl.set(julia, { visible: false }, T("e", 14.9));
  camera(T("e", 14.9), { alvo: [0.85, 1.05, -1.15], fov: 9, ey: 1.3 });
  carimbo("#ferver", T("nao", 15.5)); off("#ferver", T("estraga") - 0.1);
  pop("#tProt", T("estraga")); off("#tProt", T("entao") - 0.1);
  camera(T("estraga"), { alvo: [0.85, 1.0, -0.8], fov: 17, ey: 1.0, dur: 1.2 });
  // ---------- cena 4 (20.2–28.3): então, banho-maria (a vó junto)
  gira(T("entao") - 0.3, "banhomaria", (tt) => { tl.set(st, { ferve: 0 }, tt); });
  camera(T("entao") + 0.4, { alvo: [0.1, 1.0, -0.6], fov: 16, dur: 0.8 });
  pop("#okAgua", T("agua")); pop("#okFogo", T("fogo")); pop("#okPote", T("potinho"));
  camera(T("potinho"), { alvo: [0.2, 1.05, -0.8], fov: 16, ey: 1.0, dur: 0.8 });
  off("#okAgua", T("pinga") - 0.1); off("#okFogo", T("pinga") - 0.1); off("#okPote", T("pinga") - 0.1);
  tl.set(st, { pulso: 1 }, T("pinga") - 0.05); tl.to(st, { pinga: 1, duration: 0.5, repeat: 1 }, T("pinga"));
  tl.set(avoB, { visible: false }, T("pinga") - 0.05);
  camera(T("pinga") - 0.05, { alvo: [0.6, 1.1, -0.25], fov: 9, ey: 0.9, dur: 0.4, ease: "power3.out" });
  pop("#tPulso", T("pinga")); off("#tPulso", T("e", 28.2) - 0.1);
  // ---------- cena 5 (28.4–33.9): a sobra não volta pra geladeira
  gira(T("e", 28.2) - 0.3, "cozinha", (tt) => { tl.set(avoC, { visible: true }, tt); tl.set(sobra, { visible: true }, tt); tl.set(julia, { visible: false }, tt); });
  camera(T("e", 28.2) + 0.4, { alvo: [-0.1, 1.0, -0.4], fov: 15, dur: 0.8 });
  carimbo("#guarda", T("nao", 30)); off("#guarda", T("o", 31.4) - 0.1);
  tl.set(st, { porta: 1 }, T("nao", 30));
  camera(T("o", 31.4), { alvo: [0.2, 1.0, -0.7], fov: 14, ey: 1.1, dur: 0.6 });
  pop("#tFora", T("vai", 32.8)); off("#tFora", T("quer") - 0.35);
  // ---------- chamada
  K.chamada(T("quer"), ["julia", "avo"]);
}
