// teste do Léo detalhado (10/12): perfume no pulso, esfrega (calor), cheiro subindo até o rosto, corrente, tênis e a bancada
export default function cena(K) {
  const { tl, O, P, camera, foco, abre, quadro, pessoa, sala } = K;
  const q = sala("quarto", { piso: "nogueira", parede: "marinho" });
  O.tapete(q, 0.2, 0.3, 1.5, 1.1); const com = O.comoda(q, 0.55, -1.3, 1.2);
  O.hidratante(q, 0.25, 0.78, -1.3, 1.6, 0.3); O.perfume(q, 0.85, 0.78, -1.3, 1.5); O.bone(q, 0.55, 0.78, -1.25, 1.4, 0.5);
  O.planta(q, -1.25, 0.9); O.quadro(q, 0.6, 1.7, "#7A4E2E", true);
  const leo = pessoa("leo", q, 0.2, 0.3, 0.785, { corrente: "ouro" }), F = leo.userData.foco;
  const frasco = O.perfume(q, 0, 0, 0, 0.45); frasco.rotation.y = 0.785; K.segura(frasco, F.maoD, [0, -0.06, 0]);
  const spray = O.borrifo(q); spray.scale.setScalar(0.35); const vb = new K.THREE.Vector3(), vp = new K.THREE.Vector3();
  K.depois(() => { frasco.userData.bico.getWorldPosition(vb); q.worldToLocal(vb); F.pulso.getWorldPosition(vp); q.worldToLocal(vp); spray.position.copy(vb); spray.rotation.y = Math.atan2(-(vp.z - vb.z), vp.x - vb.x); });
  const quente = O.particulas(q, "quente", { segue: F.pulso }), cheiro = O.particulas(q, "cheiro", { segue: F.pulso }), brilho = O.particulas(q, "brilho", { segue: F.corrente, raio: 0.07 });
  const st = { borrifa: 0, esfrega: 0, pulso: 0, cheira: 0, bate: 0 };
  quadro((t) => {
    leo.rotation.y = 0.785;
    if (st.esfrega > 0) { P.aplicarPose(leo, "esfrega", st.esfrega, "borrifa"); const k = Math.sin(t * 22) * 0.12 * st.esfrega * (1 - st.pulso); leo.userData.bD.ombro.rotation.y += k; leo.userData.bE.ombro.rotation.y -= k; }
    else P.aplicarPose(leo, "borrifa", st.borrifa, "segura");
    if (st.pulso > 0) P.aplicarPose(leo, "pulso", st.pulso, "esfrega");
    frasco.visible = st.esfrega < 0.5;
    P.expr(leo, st.cheira > 0.5 ? "cheirando" : st.bate > 0 ? "aberta" : "feliz");
    leo.userData.cabeca.rotation.x = 0.25 * st.cheira;
    leo.userData.pernas[1].rotation.x = -Math.max(0, Math.sin(t * 10)) * 0.25 * st.bate;
  });
  abre("quarto");
  camera(0, { alvo: [0.2, 0.7, 0.3], fov: 14 });
  tl.to(st, { borrifa: 1, duration: 0.5 }, 0.5);
  foco(0.7, leo, "maoD", { fov: 1.7, dur: 0.7 });
  foco(1.85, leo, "pulso", { fov: 1.0, dur: 0.3 });
  tl.to(spray.userData, { t: 1, duration: 0.5, ease: "power1.out" }, 1.4);
  tl.to(st, { esfrega: 1, duration: 0.35 }, 2.0);
  foco(2.0, leo, "pulso", { fov: 1.0, dur: 0.4 });
  tl.to(quente.userData, { forca: 1, duration: 0.3 }, 2.2); tl.to(quente.userData, { forca: 0, duration: 0.4 }, 3.3);
  tl.to(st, { pulso: 1, duration: 0.4 }, 3.2);
  tl.to(cheiro.userData, { forca: 1, duration: 0.4 }, 3.3); tl.to(cheiro.userData, { forca: 0, duration: 0.4 }, 4.9);
  foco(3.6, leo, "rosto", { dur: 0.9 });
  tl.to(st, { cheira: 1, duration: 0.2 }, 4.1); tl.to(st, { cheira: 0, duration: 0.2 }, 4.8);
  foco(4.9, leo, "corrente", { dur: 0.5 });
  tl.to(brilho.userData, { forca: 1, duration: 0.2 }, 5.1); tl.to(brilho.userData, { forca: 0, duration: 0.2 }, 5.8);
  foco(5.8, leo, "pes", { dur: 0.6, az: 0.3 });
  tl.to(st, { bate: 1, duration: 0.2 }, 6.0);
  camera(6.9, { alvo: [0.55, 0.92, -1.28], fov: 3.4, dur: 0.9, az: 0 });
}
