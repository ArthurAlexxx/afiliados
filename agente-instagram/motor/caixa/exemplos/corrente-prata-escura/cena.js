// "Corrente de prata escureceu?" (curiosidade) · caixa 3D masculina · fonte: Gazeta de São Paulo
// Regra do molde: relógio no pulso esquerdo; o perfume vai sempre no pulso direito (frasco na mão esquerda).
export default function cena(K) {
  const { tl, T, O, P, camera, foco, gira, abre, pop, off, carimbo, quadro, depois, segura, pessoa, cenario, poe, gaveta, THREE } = K;
  function mira(sala, frasco, alvo) {
    const sp = O.borrifo(sala), a = new THREE.Vector3(), b = new THREE.Vector3(); sp.scale.setScalar(0.35);
    depois(() => { const ancora = alvo.atual; if (!ancora || !frasco.visible) return; frasco.userData.bico.getWorldPosition(a); sala.worldToLocal(a);
      ancora.getWorldPosition(b); sala.worldToLocal(b); sp.position.copy(a); sp.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x); sp.rotation.z = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)); });
    return sp;
  }
  const ESCURA = "#56575D";

  // ---------- quarto: o Léo com a corrente escurecida; depois o Léo com a prata brilhando; a gaveta seca
  const Q = cenario("quarto"), q = Q.sala, comoda = Q.moveis.comoda;
  const leo = pessoa("leo", q, 0.45, 0.45, 0.785, { corrente: ESCURA }), F = leo.userData.foco;
  const leo2 = pessoa("leo", q, 0.45, 0.45, 0.785, { corrente: "prata" }), F2 = leo2.userData.foco; leo2.visible = false;
  const enxofre = O.particulas(q, "frio", { segue: F.corrente, cor: "#E3CF4A", raio: 0.08, tam: 1.4 });
  const brilho = O.particulas(q, "brilho", { segue: F2.corrente, raio: 0.08, tam: 1.3 });
  const naGaveta = O.corrente(q, 0, 0, 0, 0.55, "prata"); naGaveta.rotation.x = -Math.PI / 2; poe(naGaveta, Q.apoios.gaveta3, { x: 0.05 });

  // ---------- banheiro: vapor (umidade) e a ordem certa: perfume no pulso direito antes da corrente
  const B = cenario("banheiro"), b = B.sala;
  poe(O.hidratante(b, 0, 0, 0, 1.0, 0.3), B.apoios.bancada, { x: 0.16 });
  const vapor = O.vapor(b, -0.62, 0.98, -1.25);
  const leoB = pessoa("leo", b, 0.45, 0.2, 0.785, { corrente: ESCURA }), FB = leoB.userData.foco;
  const frasco = O.perfume(b, 0, 0, 0, 0.45); frasco.rotation.y = 0.785; segura(frasco, leoB.userData.bE.mao.userData.pega, [0, -0.055, 0]);
  const alvo = { atual: FB.pulsoD }, spray = mira(b, frasco, alvo);
  const umid = O.particulas(b, "frio", { segue: FB.corrente, raio: 0.08, tam: 1.4 });

  const st = { borB: 0 };
  quadro((t) => {
    P.aplicarPose(leo, "parada", 1); P.expr(leo, "desconfiado");
    P.aplicarPose(leo2, "comemora", 1); P.expr(leo2, "feliz");
    P.aplicarPose(leoB, "borrifa", st.borB); P.expr(leoB, st.borB > 0.5 ? "feliz" : "susto"); frasco.visible = st.borB > 0.3;
    vapor.userData.nuvens.forEach((n, i) => { n.position.y = ((t * 0.35 + i * 0.2) % 1) * 0.7; n.material.opacity = 0.5 * (1 - ((t * 0.35 + i * 0.2) % 1)); });
  });

  // ---------- cena 1 (gancho)
  abre("quarto");
  camera(0, { alvo: [0.45, 0.85, 0.45], fov: 13 }); camera(0.05, { fov: 11, dur: 0.5 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("falsa") - 0.2);
  foco(T("escureceu"), leo, "corrente", { fov: 2.0, dur: 0.6 });
  carimbo("#falsa", T("falsa")); off("#falsa", T("segundo") - 0.2); foco(T("falsa"), leo, "rosto", { fov: 2.8, dur: 0.5 });
  // ---------- cena 2 (é que + fonte)
  pop("#src", T("segundo")); off("#src", T("umidade") - 0.3);
  foco(T("enxofre"), leo, "corrente", { fov: 2.0, dur: 0.5 });
  tl.to(enxofre.userData, { forca: 1, duration: 0.3 }, T("enxofre")); tl.to(enxofre.userData, { forca: 0, duration: 0.3 }, T("umidade") - 0.5);
  pop("#sulf", T("sulfeto")); off("#sulf", T("umidade") - 0.3);
  // ---------- cena 3: a umidade acelera (banheiro com vapor)
  gira(T("umidade") - 0.6, "banheiro");
  camera(T("umidade"), { alvo: [0.0, 0.95, -0.4], fov: 13, dur: 0.6 });
  carimbo("#umid", T("acelera")); off("#umid", T("entao") - 0.2);
  tl.to(umid.userData, { forca: 1, duration: 0.3 }, T("acelera")); tl.to(umid.userData, { forca: 0, duration: 0.3 }, T("entao"));
  // ---------- cena 4 (então): perfume primeiro, no pulso direito; corrente depois
  pop("#chk", T("entao")); tl.to(st, { borB: 1, duration: 0.3 }, T("entao"));
  pop("#c1", T("perfume")); foco(T("perfume"), leoB, "maoE", { fov: 2.0, dur: 0.5 });
  tl.fromTo(spray.userData, { t: 0 }, { t: 0.99, duration: 0.6, immediateRender: false }, T("creme"));
  foco(T("creme"), leoB, "pulsoD", { fov: 1.3, dur: 0.4 });
  pop("#c2", T("espera")); pop("#c3", T("depois")); foco(T("depois"), leoB, "corrente", { fov: 2.0, dur: 0.5 });
  // guardar: na gaveta do quarto, lugar seco
  gira(T("guardar") - 0.6, "quarto", (tt) => { tl.set(leo, { visible: false }, tt); });
  camera(T("guardar"), { alvo: [1.0, 0.72, -1.05], fov: 8, ey: 1.4, dur: 0.6 }); gaveta(comoda.userData.gavetas[2], T("guardar") + 0.1, 1, 0.5);
  pop("#c4", T("seco")); off("#chk", T("fez") - 0.2);
  // ---------- cena 5: a prata continua brilhando
  gaveta(comoda.userData.gavetas[2], T("fez") - 0.1, 0, 0.01); tl.set(leo2, { visible: true }, T("fez") - 0.1);
  camera(T("fez"), { alvo: [0.45, 0.85, 0.45], fov: 11, dur: 0.5 });
  foco(T("demora"), leo2, "corrente", { fov: 1.6, dur: 0.5 });
  pop("#ok", T("demora")); off("#ok", T("quer", T("escurecer")) - 0.3);
  tl.to(brilho.userData, { forca: 1, duration: 0.3 }, T("demora")); tl.to(brilho.userData, { forca: 0, duration: 0.3 }, T("quer", T("escurecer")) - 0.3);
  // ---------- chamada
  K.chamada(T("quer", T("escurecer")), ["leo", "bia"]);
}
