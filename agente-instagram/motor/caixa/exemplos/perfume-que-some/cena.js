// "Perfume que some em 1 hora?" (modo de uso) · caixa 3D masculina · fonte: Cesar Veiga, perfumista do Boticário
// Regra do molde: relógio no pulso esquerdo; o perfume vai sempre no pulso direito (frasco na mão esquerda).
// A câmera vai até a parte que a narração cita (foco) e as partículas mostram o que não se vê (calor, cheiro, hidratação).
export default function cena(K) {
  const { tl, T, O, P, camera, foco, gira, abre, pop, off, carimbo, quadro, depois, segura, pessoa, sala, THREE } = K;

  // borrifo que sai do bico do frasco e vai até a âncora (pulso, cotovelo, pescoço)
  function mira(sala, frasco, alvo) {
    const sp = O.borrifo(sala), a = new THREE.Vector3(), b = new THREE.Vector3(); sp.scale.setScalar(0.35);
    depois(() => { const ancora = alvo.atual; if (!ancora || !frasco.visible) return; frasco.userData.bico.getWorldPosition(a); sala.worldToLocal(a);
      ancora.getWorldPosition(b); sala.worldToLocal(b); sp.position.copy(a); sp.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x); sp.rotation.z = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)); });
    return sp;
  }

  // ---------- quarto: o Léo passa o perfume no pulso direito e esfrega
  const q = sala("quarto", { piso: "nogueira", parede: "marinho" });
  O.tapete(q, 0.35, 0.35, 1.5, 1.1);
  const comoda = O.comoda(q, 0.55, -1.3, 1.2); O.espelho(q, 0.55, 1.65, false, 0.7, 0.6);
  const frascoQ = O.perfume(q, 0.85, 0.78, -1.3, 1.3); O.bone(q, 0.3, 0.78, -1.25, 1.4, 0.5);
  const relP = O.relogio(q, 0, 0, 0, 1.1); K.naParede(relP, -0.85, 1.6);
  O.planta(q, -1.25, 0.9); O.quadro(q, 0.6, 1.7, "#7A4E2E", true);
  const leo = pessoa("leo", q, 0.35, 0.3, 0.785, { corrente: "ouro" }), F = leo.userData.foco;
  const frasco = O.perfume(q, 0, 0, 0, 0.45); frasco.rotation.y = 0.785; segura(frasco, F.maoE, [0, -0.06, 0]);
  const alvoQ = { atual: F.pulsoD }, spray = mira(q, frasco, alvoQ);
  const quente = O.particulas(q, "quente", { segue: F.pulsoD }), cheiro = O.particulas(q, "cheiro", { segue: F.pulsoD });
  const aura = O.particulas(q, "cheiro", { segue: F.pescoco, tam: 2.4, raio: 0.12 }); // o cheiro em volta dele no fim
  const frascoGaveta = O.perfume(comoda.userData.gavetas[2], 0.25, 0.0, -0.05, 0.9); frascoGaveta.visible = false;

  // ---------- banheiro: o passo a passo
  const b = sala("banheiro", { piso: "marmore", parede: "grafite" });
  O.pia(b, -0.45, -1.25); O.espelho(b, -0.45, 1.65, false, 0.8, 0.7);
  const frascoB = O.perfume(b, -0.15, 0.85, -1.2, 1.3), hidra = O.hidratante(b, -0.75, 0.85, -1.2, 1.3, 0.3);
  const vapor = O.vapor(b, -0.5, 0.95, -1.1); vapor.visible = false;
  const leoB = pessoa("leo", b, 0.45, -0.3, 0.785, { corrente: "ouro" }), FB = leoB.userData.foco;
  const frascoMB = O.perfume(b, 0, 0, 0, 0.45); frascoMB.rotation.y = 0.785; segura(frascoMB, FB.maoE, [0, -0.06, 0]); frascoMB.visible = false;
  const alvoB = { atual: FB.pulsoD }, sprayB = mira(b, frascoMB, alvoB);
  const creme = O.particulas(b, "frio", { segue: FB.pulsoD, raio: 0.06 });
  const brilhos = ["pulsoD", "cotoveloD", "pescoco"].map((k) => O.particulas(b, "brilho", { segue: FB[k], raio: k === "pescoco" ? 0.09 : 0.05 }));
  const cheiroB = O.particulas(b, "cheiro", { segue: FB.pulsoD });

  // ---------- estado animado
  const st = { bor: 0, esf: 0, creme: 0, borB: 0, seca: 0, bia: 0, gav: 0, pump: 0 };
  quadro((t) => {
    // quarto: parada → borrifa → esfrega (a palma esquerda vai e volta no pulso direito)
    if (st.esf > 0) { P.aplicarPose(leo, "esfrega", st.esf, "borrifa"); leo.userData.bE.ombro.rotation.y += 0.1 * Math.sin(t * 22) * st.esf; }
    else P.aplicarPose(leo, "borrifa", st.bor);
    frasco.visible = st.bor > 0.3 && st.esf < 0.5 && st.bia === 0;
    if (st.bia > 0) { P.aplicarPose(leo, "maos_cintura", 1); leo.rotation.y = 1.15; }
    P.expr(leo, st.bia > 0 ? "feliz" : st.esf > 0.5 ? "desconfiado" : "feliz");
    // banheiro: creme (esfrega devagar), perfume nos pontos (borrifa), deixa secar (braços abertos)
    if (st.creme > 0) { P.aplicarPose(leoB, "esfrega", st.creme); leoB.userData.bE.ombro.rotation.y += 0.07 * Math.sin(t * 6) * st.creme; }
    else if (st.seca > 0) P.aplicarPose(leoB, "abre_bracos", st.seca * 0.7);
    else P.aplicarPose(leoB, "borrifa", st.borB);
    frascoMB.visible = st.borB > 0.3 && st.seca === 0;
    P.expr(leoB, st.seca > 0 ? "cheirando" : "aberta");
    hidra.userData.pump.position.y = 0.286 - 0.02 * Math.max(0, Math.sin(st.pump * Math.PI * 4));
    vapor.userData.nuvens.forEach((n, i) => { n.position.y = ((t * 0.35 + i * 0.2) % 1) * 0.7; n.material.opacity = 0.5 * (1 - ((t * 0.35 + i * 0.2) % 1)); });
    comoda.userData.gavetas[2].position.z = 0.24 + st.gav * 0.32;
  });

  // ---------- cena 1 (gancho): borrifa no pulso sem relógio, esfrega, e uma hora depois o cheiro sumiu
  abre("quarto");
  camera(0, { alvo: [0.35, 0.75, 0.3], fov: 15 }); camera(0.05, { fov: 13, dur: 0.5 });
  pop("#ttl", 0.05, 0.4); off("#ttl", T("esfrega") - 0.15);
  tl.to(st, { bor: 1, duration: 0.35 }, T("passa") - 0.25);
  foco(T("passa"), leo, "maoE", { fov: 1.8, dur: 0.6 });
  tl.fromTo(spray.userData, { t: 0 }, { t: 0.99, duration: 0.6, immediateRender: false }, T("perfume") - 0.05);
  tl.to(cheiro.userData, { forca: 0.8, duration: 0.3 }, T("perfume"));
  tl.to(st, { esf: 1, duration: 0.25 }, T("esfrega") - 0.1);
  foco(T("esfrega"), leo, "pulsoD", { fov: 1.0, dur: 0.4, ease: "power3.out" });
  tl.to(quente.userData, { forca: 1, duration: 0.2 }, T("esfrega") + 0.1); tl.to(quente.userData, { forca: 0, duration: 0.3 }, T("hora") - 0.3);
  camera(T("hora") - 0.2, { alvo: [-0.85, 1.75, -1.5], fov: 7, dur: 0.7 });
  const rel = { h: 20, m: 0 }; relP.userData.hora(20, 0);
  tl.to(rel, { h: 21, duration: 1.4, ease: "power1.inOut", onUpdate: () => relP.userData.hora(Math.floor(rel.h), (rel.h % 1) * 60) }, T("hora") - 0.1);
  tl.to(cheiro.userData, { forca: 0, duration: 1.0 }, T("hora"));
  foco(T("ninguem"), leo, "rosto", { fov: 2.8, dur: 0.6 });
  // ---------- cena 2 (é que): esfregar esquenta a pele e as notas de saída evaporam
  carimbo("#naoesf", T("esfregar")); off("#naoesf", T("esquenta") + 0.7);
  foco(T("esfregar"), leo, "pulsoD", { fov: 1.1, dur: 0.4 });
  tl.to(quente.userData, { forca: 1, duration: 0.2 }, T("esquenta")); tl.to(quente.userData, { forca: 0, duration: 0.3 }, T("notas"));
  pop("#saida", T("notas")); off("#saida", T("perfumista") - 0.4);
  tl.to(cheiro.userData, { forca: 1, duration: 0.2 }, T("notas")); tl.to(cheiro.userData, { forca: 0, duration: 0.6 }, T("evaporarem") + 0.3);
  foco(T("evaporarem"), leo, "rosto", { fov: 2.4, dur: 0.8 });
  // ---------- cena 3 (fonte + passo a passo): banheiro
  gira(T("perfumista") - 0.75, "banheiro", (tt) => { tl.set(st, { esf: 0, bor: 0 }, tt); tl.set(cheiro.userData, { forca: 0 }, tt); tl.set(quente.userData, { forca: 0 }, tt); });
  camera(T("perfumista") + 0.05, { alvo: [0.0, 1.0, -0.6], fov: 17, dur: 0.8 });
  pop("#src", T("perfumista") + 0.05); off("#src", T("primeiro") - 0.35);
  camera(T("hidratada"), { alvo: [0.45, 0.95, -0.3], fov: 9, dur: 0.6 });
  pop("#chk", T("primeiro") - 0.05);
  // primeiro: hidratante sem cheiro (aperta a válvula, espalha no pulso, gotinhas frias de hidratação)
  foco(T("primeiro"), null, hidra.userData.pump, { fov: 2.2, dur: 0.5 });
  tl.to(st, { pump: 1, duration: 0.8 }, T("hidratante")); pop("#c1", T("hidratante"));
  tl.to(st, { creme: 1, duration: 0.3 }, T("sem") - 0.1);
  foco(T("sem"), leoB, "pulsoD", { fov: 1.2, dur: 0.5 });
  tl.to(creme.userData, { forca: 1, duration: 0.3 }, T("sem")); tl.to(creme.userData, { forca: 0, duration: 0.3 }, T("segundo") - 0.1);
  // segundo: pouco perfume onde tem circulação: dobra do pulso, do cotovelo e o pescoço
  tl.set(st, { creme: 0 }, T("segundo") - 0.1); tl.to(st, { borB: 1, duration: 0.3 }, T("segundo") - 0.1);
  foco(T("segundo"), leoB, "maoE", { fov: 2.0, dur: 0.5 }); pop("#c2", T("circulacao"));
  const pontos = [["dobra", "pulsoD", 0], ["cotovelo", "cotoveloD", 1], ["pescoco", "pescoco", 2]];
  pontos.forEach(([w, k, i]) => { const tt = T(w, T("segundo"));
    foco(tt, leoB, k, { fov: k === "pescoco" ? 1.6 : 1.3, dur: 0.35 }); tl.set(alvoB, { atual: FB[k] }, tt);
    tl.fromTo(sprayB.userData, { t: 0 }, { t: 0.99, duration: 0.45, immediateRender: false }, tt);
    tl.to(brilhos[i].userData, { forca: 1, duration: 0.15 }, tt + 0.15); tl.to(brilhos[i].userData, { forca: 0, duration: 0.2 }, tt + 0.9); });
  // terceiro: deixa secar, sem esfregar (braços abertos, o cheiro sobe devagar)
  tl.to(st, { seca: 1, duration: 0.4 }, T("terceiro")); pop("#c3", T("secar"));
  foco(T("terceiro"), leoB, "corpo", { fov: 4.5, dur: 0.6 });
  tl.to(cheiroB.userData, { forca: 0.9, duration: 0.4 }, T("secar")); tl.to(cheiroB.userData, { forca: 0, duration: 0.3 }, T("frasco") - 0.2);
  off("#chk", T("frasco") - 0.6);
  // ---------- cena 4: o vapor do banheiro estraga o perfume; o frasco vai pra gaveta do quarto
  tl.set(leoB, { visible: false }, T("frasco") - 0.1); tl.set(st, { seca: 0, borB: 0 }, T("frasco") - 0.1);
  tl.set(vapor, { visible: true }, T("frasco") - 0.1);
  camera(T("frasco") - 0.1, { alvo: [-0.3, 1.0, -1.15], fov: 8, ey: 1.0, dur: 0.6 });
  carimbo("#vapor", T("vapor")); off("#vapor", T("fez") - 0.3);
  gira(T("fez") - 0.45, "quarto", (tt) => { tl.set(frascoQ, { visible: false }, tt); tl.set(frascoGaveta, { visible: true }, tt); tl.set(st, { gav: 1 }, tt); tl.set(leo, { visible: false }, tt); });
  camera(T("fez") + 0.1, { alvo: [0.55, 0.65, -1.0], fov: 10, ey: 1.4, dur: 0.6 });
  pop("#gaveta", T("fez") + 0.1); off("#gaveta", T("agora") - 0.1);
  // ---------- cena 5 (virada): a Bia chega, sente o cheiro e pergunta o perfume
  const bia = pessoa("bia", q, 1.5, -0.3, -0.2); bia.visible = false;
  tl.set(bia, { visible: true }, T("agora") - 0.1); tl.set(leo, { visible: true }, T("agora") - 0.1);
  tl.set(st, { gav: 0, bia: 1 }, T("agora") - 0.1);
  tl.to(aura.userData, { forca: 1, duration: 0.4 }, T("agora")); tl.to(aura.userData, { forca: 0, duration: 0.3 }, T("quer") - 0.4);
  const bp = { x: 1.6 }; tl.fromTo(bp, { x: 1.6 }, { x: 1.0, duration: 0.8, ease: "power2.out", immediateRender: false, onUpdate: () => { bia.position.x = bp.x; } }, T("agora"));
  quadro((t) => { if (!bia.visible) return; P.andar(bia, t * 12, bp.x > 1.02 ? 1 : 0); if (bp.x <= 1.02) P.aplicarPose(bia, "parada");
    bia.rotation.y = bp.x > 1.02 ? -1.57 : 0.15; P.expr(bia, "aberta"); bia.userData.cabeca.rotation.z = bp.x > 1.02 ? 0 : 0.15; });
  camera(T("agora"), { alvo: [0.65, 1.0, 0.1], fov: 13, dur: 0.8 });
  pop("#bbia", T("perguntar")); off("#bbia", T("quer") - 0.35);
  camera(T("ela") - 0.1, { alvo: [0.75, 1.15, -0.05], fov: 9, dur: 0.5, ease: "power3.out" });
  // ---------- chamada
  K.chamada(T("quer"), ["leo", "bia"]);
}
