// Modelos low poly das peças do nicho (referências do Arthur em 10/12, em grupo-acessorios-masculinos/referencias-3d/).
// Cada peça é modelada UMA vez aqui e usada em todos os vídeos: no corpo do personagem (pecas.js) e solta em cena (kit.js, O.*).
// Estilo: faces chapadas, cantos chanfrados (bisel de 1 segmento), cores foscas. Peça nova segue o mesmo molde, sem referência.
// Escala: a do personagem (pessoa ≈ 1,3 de altura). Para close ou vitrine, aumente o grupo com scale.
export function criarModelos(THREE) {
  const F = (c, r = 0.7, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: metal, flatShading: true, ...extra });
  const add = (p, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; p.add(m); return m; };
  const grupo = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); if (p) p.add(g); return g; };
  const V = (x, y) => new THREE.Vector2(x, y);
  // contornos: polígono regular (lado reto em cima) e retângulo de cantos cortados
  const poli = (n, r, rot = Math.PI / n) => Array.from({ length: n }, (_, i) => V(Math.cos(rot + (i * 2 * Math.PI) / n) * r, Math.sin(rot + (i * 2 * Math.PI) / n) * r));
  const chanf = (w, h, c) => [[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]].map(([x, y]) => V(x, y));
  // extrusão com bisel facetado, centrada: o contorno fica em XY e a espessura em Z
  function ext(pts, prof, bis = 0, furo = null) {
    const s = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts); if (furo) s.holes.push(new THREE.Path(furo));
    const g = new THREE.ExtrudeGeometry(s, { depth: prof, bevelEnabled: bis > 0, bevelSegments: 1, bevelSize: bis, bevelThickness: bis, curveSegments: 6 });
    g.translate(0, 0, -prof / 2); return g;
  }
  const deitado = (g) => g.rotateX(-Math.PI / 2); // contorno visto de cima (y do contorno vira -z), espessura para cima
  const deLado = (g) => g.rotateY(-Math.PI / 2); // contorno visto de lado (x do contorno vira z), espessura em x
  const caixa = (w, h, d, b = 0) => ext(chanf(w - 2 * b, h - 2 * b, Math.min(w, h) * 0.12), d - 2 * b, b);
  const prisma = (r1, r2, h, n = 8) => new THREE.CylinderGeometry(r1, r2, h, n, 1, false, Math.PI / n);

  // ---------- relógio de pulso: caixa octogonal, índices claros, ponteiro de segundos laranja, pulseira grossa com passador e fivela
  // origem no centro do pulso; o braço corre no eixo y (mão em -y); o mostrador olha para +z. R = raio do pulso.
  function relogio(o = {}) {
    const c = { pulseira: "#2E2627", caixa: "#3B3235", mostrador: "#2A2325", indice: "#EBD2C6", seg: "#F07A1E", fivela: "#B9A7A0", R: 0.036, ...o };
    const g = grupo(), pul = F(c.pulseira, 0.85), cx = F(c.caixa, 0.6, 0.15), claro = F(c.indice, 0.45, 0, { emissive: c.indice, emissiveIntensity: 0.35 }), lar = F(c.seg, 0.5, 0, { emissive: c.seg, emissiveIntensity: 0.3 });
    const anel = (r, e, w, mat, y = 0) => add(g, new THREE.LatheGeometry([V(r, -w / 2), V(r + e, -w / 2), V(r + e, w / 2), V(r, w / 2), V(r, -w / 2)], 12, Math.PI / 12), mat, 0, y, 0);
    anel(c.R, 0.009, 0.042, pul);
    const zc = c.R + 0.013;
    // os dois ombros que ligam a caixa à pulseira (em 12 h e 6 h, que no pulso ficam em ±x)
    for (const sx of [-1, 1]) { const l = add(g, caixa(0.016, 0.04, 0.014, 0.003), cx, sx * 0.03, 0, c.R + 0.007); l.rotation.y = sx * 0.6; }
    const face = grupo(g, 0, 0, zc); face.rotation.z = -Math.PI / 2; // 12 h aponta para +x; a coroa (3 h) fica do lado da mão
    add(face, ext(poli(8, 0.031), 0.012, 0.003), cx);
    add(face, ext(poli(8, 0.0325), 0.004, 0.002, poli(8, 0.0255)), cx, 0, 0, 0.0085);
    add(face, ext(poli(8, 0.027), 0.002), F(c.mostrador, 0.75), 0, 0, 0.0065);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, m = add(face, new THREE.BoxGeometry(0.0042, i % 3 ? 0.0085 : 0.0105, 0.0016), claro, Math.sin(a) * 0.019, Math.cos(a) * 0.019, 0.0086); m.rotation.z = -a; }
    const pont = (w, l, mat, z) => { const p = grupo(face, 0, 0, z); add(p, new THREE.BoxGeometry(w, l, 0.0012), mat, 0, l / 2 - 0.002, 0); return p; };
    const h = pont(0.0042, 0.0135, claro, 0.0092), m = pont(0.0036, 0.0195, claro, 0.0104), s = pont(0.0014, 0.024, lar, 0.0116);
    add(face, prisma(0.003, 0.003, 0.004, 8).rotateX(Math.PI / 2), lar, 0, 0, 0.011);
    add(face, prisma(0.006, 0.006, 0.008, 8).rotateZ(Math.PI / 2), F(c.fivela, 0.45, 0.4), 0.0385, 0, 0.001); // coroa
    // atrás do pulso: passador, fivela e os furos
    add(g, caixa(0.014, 0.05, 0.008, 0.002), pul, 0, 0, -(c.R + 0.009));
    const fv = add(g, caixa(0.012, 0.05, 0.01, 0.002), F(c.fivela, 0.45, 0.4), 0.028, 0, -(c.R - 0.006)); fv.rotation.y = -0.85;
    for (let i = 0; i < 3; i++) { const a = Math.PI + 0.5 + i * 0.28, f = add(g, new THREE.BoxGeometry(0.006, 0.008, 0.003), F("#141012", 0.9), Math.sin(a) * (c.R + 0.0092), 0, Math.cos(a) * (c.R + 0.0092)); f.rotation.y = a; }
    const hora = (hh, mm, ss = 35) => { m.rotation.z = -(mm / 60) * Math.PI * 2; h.rotation.z = -((hh % 12) / 12 + mm / 720) * Math.PI * 2; s.rotation.z = -(ss / 60) * Math.PI * 2; };
    hora(10, 10); g.userData = { face, ponteiros: { h, m, s }, hora };
    return g;
  }

  // ---------- tênis robusto: sola grossa chanfrada, cabedal facetado, língua alta, duas tiras de velcro com passador
  // origem no chão, embaixo do tornozelo; bico para +z. lado = -1 (pé esquerdo) ou 1 (direito): os passadores ficam por fora
  function tenis(o = {}) {
    const c = { cor: "#EFE7EA", sola: "#F6F1F2", dentro: "#3A3340", lado: 1, ...o };
    const g = grupo(), up = F(c.cor, 0.8), sl = F(c.sola, 0.85);
    add(g, deitado(ext(chanf(0.142, 0.262, 0.04), 0.034, 0.006)), sl, 0, 0.023, 0.033);
    const perfil = [[-0.088, 0.042], [0.142, 0.042], [0.158, 0.058], [0.14, 0.08], [0.062, 0.096], [0.0, 0.112], [-0.03, 0.106], [-0.058, 0.122], [-0.088, 0.122]].map(([z, y]) => V(z, y));
    add(g, deLado(ext(perfil, 0.104, 0.008)), up);
    add(g, caixa(0.07, 0.012, 0.07, 0.002).rotateX(Math.PI / 2), F(c.dentro, 0.9), 0, 0.118, -0.05); // a boca do tênis
    const lingua = add(g, caixa(0.064, 0.056, 0.026, 0.004), up, 0, 0.125, 0.004); lingua.rotation.x = -0.35;
    [[0.117, 0.03], [0.104, 0.074]].forEach(([y, z]) => { const t = add(g, caixa(0.136, 0.02, 0.032, 0.004), up, 0, y, z); t.rotation.x = 0.25;
      const ps = add(g, caixa(0.008, 0.026, 0.026, 0.002), up, c.lado * 0.064, y - 0.012, z + 0.002); ps.rotation.x = 0.25; });
    add(g, new THREE.BoxGeometry(0.121, 0.05, 0.003), F("#D9CFD3", 0.85), 0, 0.068, 0.108).rotation.x = -0.85; // a costura da biqueira
    return g;
  }

  // ---------- boné de seis gomos: copa facetada, botão em cima, aba curva, ajuste atrás
  // origem no centro da base da copa; a aba aponta para +z. r = raio da copa (a cabeça do personagem pede ≈ 0,24)
  function bone(o = {}) {
    const c = { cor: "#4A3E44", r: 0.17, ...o }, g = grupo(), m = F(c.cor, 0.85), r = c.r;
    const copa = add(g, new THREE.SphereGeometry(r, 6, 3, Math.PI / 6, Math.PI * 2, 0, Math.PI / 2), m); copa.scale.set(1, 0.9, 1.08);
    add(g, prisma(r * 1.01, r * 1.01, r * 0.14, 6), m, 0, r * 0.05, 0).scale.set(1, 1, 1.08);
    add(g, prisma(r * 0.13, r * 0.13, r * 0.1, 8), m, 0, r * 0.93, 0);
    const aba = new THREE.Shape(); aba.moveTo(-r * 0.86, 0); [[-r * 0.8, r * 0.52], [-r * 0.42, r * 0.86], [r * 0.42, r * 0.86], [r * 0.8, r * 0.52], [r * 0.86, 0]].forEach(([x, y]) => aba.lineTo(x, y)); aba.lineTo(-r * 0.86, 0);
    const ab = add(g, deitado(ext(aba, r * 0.05, r * 0.02)).scale(1, 1, -1), m, 0, r * 0.03, r * 0.82); ab.rotation.x = 0.22; ab.material = F(c.cor, 0.85, 0, { side: THREE.DoubleSide });
    add(g, caixa(r * 0.5, r * 0.16, r * 0.06, r * 0.01), F("#6A5C60", 0.8), 0, r * 0.1, -r * 1.07);
    return g;
  }

  // ---------- perfume: vidro quadrado grosso, líquido âmbar, gola dourada, tampa preta facetada
  // em pé, base em y = 0, frente para +z; topo a y ≈ 0,25
  function perfume(o = {}) {
    const c = { liquido: "#E8962A", tampa: "#25222B", ...o }, g = grupo();
    add(g, ext(chanf(0.118, 0.138, 0.01), 0.05, 0.006), new THREE.MeshStandardMaterial({ color: "#FFE9C4", roughness: 0.08, transparent: true, opacity: 0.38, flatShading: true }), 0, 0.075, 0).castShadow = false;
    const liquido = add(g, ext(chanf(0.096, 0.104, 0.012), 0.034, 0.004), F(c.liquido, 0.3), 0, 0.083, 0);
    add(g, new THREE.CylinderGeometry(0.024, 0.024, 0.026, 12), F("#E0A93A", 0.3, 0.7), 0, 0.163, 0);
    const tampa = add(g, ext(chanf(0.088, 0.05, 0.014), 0.058, 0.007), F(c.tampa, 0.55), 0, 0.208, 0);
    g.userData = { tampa, liquido, bico: grupo(g, 0, 0.176, 0) };
    return g;
  }

  // ---------- hidratante: frasco creme facetado, rótulo azul-marinho com onda, válvula pump azul
  // em pé, base em y = 0, frente para +z; o bico da válvula aponta para +x; topo a y ≈ 0,3
  function hidratante(o = {}) {
    const c = { frasco: "#ECDDC7", rotulo: "#293B70", ...o }, g = grupo(), fr = F(c.frasco, 0.8), az = F(c.rotulo, 0.7);
    const corpo = grupo(g); corpo.scale.z = 0.62;
    add(corpo, prisma(0.056, 0.066, 0.02, 8), fr, 0, 0.01, 0); add(corpo, prisma(0.066, 0.066, 0.17, 8), fr, 0, 0.105, 0); add(corpo, prisma(0.045, 0.066, 0.03, 8), fr, 0, 0.205, 0);
    const r = new THREE.Shape(); r.moveTo(-0.04, 0.012); r.quadraticCurveTo(-0.01, 0.006, 0.01, 0.03); r.quadraticCurveTo(0.03, 0.05, 0.04, 0.044); r.lineTo(0.04, 0.118); r.lineTo(0.032, 0.126); r.lineTo(-0.032, 0.126); r.lineTo(-0.04, 0.118); r.lineTo(-0.04, 0.012);
    add(g, ext(r, 0.003), az, 0, 0.045, 0.0385);
    add(g, prisma(0.026, 0.026, 0.034, 8), az, 0, 0.236, 0); add(g, prisma(0.011, 0.011, 0.03, 8), az, 0, 0.266, 0);
    const pump = grupo(g, 0, 0.286, 0); add(pump, caixa(0.036, 0.02, 0.034, 0.003), az); const bico = add(pump, caixa(0.05, 0.014, 0.022, 0.002), az, 0.034, 0.001, 0); bico.rotation.z = -0.12;
    g.userData = { pump, bico: grupo(pump, 0.06, -0.008, 0) };
    return g;
  }

  // ---------- calça jeans (parte do quadril): cós com botão e passadores, braguilha, bolsos com filete. As pernas e as barras
  // dobradas ficam em pecas.js porque giram com o passo. Origem no chão do personagem.
  function calca(o = {}) {
    const c = { cor: "#2B3159", filete: "#5A5F8E", ...o }, g = grupo(), j = F(c.cor, 0.9), fl = F(c.filete, 0.85);
    const q = add(g, prisma(0.192, 0.176, 0.1, 8), j, 0, 0.405, 0); q.scale.z = 0.66;
    const cos = add(g, prisma(0.198, 0.198, 0.04, 8), j, 0, 0.462, 0); cos.scale.z = 0.66;
    const zf = 0.198 * Math.cos(Math.PI / 8) * 0.66;
    add(g, prisma(0.013, 0.013, 0.008, 8).rotateX(Math.PI / 2), fl, 0, 0.462, zf + 0.003);
    for (const sx of [-1, 1]) { add(g, caixa(0.02, 0.052, 0.01, 0.002), fl, sx * 0.058, 0.462, zf + 0.002);
      const b = add(g, new THREE.BoxGeometry(0.008, 0.062, 0.004), fl, sx * 0.118, 0.412, zf - 0.016); b.rotation.set(0, sx * 0.42, sx * 0.5); }
    add(g, new THREE.BoxGeometry(0.032, 0.062, 0.004), j, 0, 0.408, zf - 0.006); add(g, new THREE.BoxGeometry(0.004, 0.062, 0.005), fl, 0.016, 0.408, zf - 0.005);
    return g;
  }

  // ---------- corrente grumet (cubana): elos facetados achatados e torcidos, terminais e fecho de lagosta (referências dourada e prata)
  // padrão: em gota, aberta no plano XY (vitrine, como na foto); curva = lista de pontos [x, y, z] (fechada) para pôr no pescoço
  const CORRENTE = { ouro: { cor: "#E8B830", rough: 0.22 }, prata: { cor: "#D6D9DE", rough: 0.18 } };
  function corrente(o = {}) {
    const c = { tipo: "ouro", elo: 0.012, curva: null, ...o }, k = CORRENTE[c.tipo] || { cor: c.tipo, rough: 0.25 };
    const met = F(k.cor, k.rough, 0.85), g = grupo();
    const pts = (c.curva || [[0, 0.2, 0], [0.1, 0.19, 0], [0.15, 0.1, 0], [0.12, -0.05, 0], [0.05, -0.15, 0], [0, -0.17, 0], [-0.05, -0.15, 0], [-0.12, -0.05, 0], [-0.15, 0.1, 0], [-0.1, 0.19, 0]])
      .map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curva = new THREE.CatmullRomCurve3(pts, true), comp = curva.getLength(), n = Math.max(12, Math.round(comp / (c.elo * 1.45)));
    const geo = new THREE.TorusGeometry(c.elo, c.elo * 0.42, 4, 6), up = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), tw = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const u = i / n; if (u < 0.022 || u > 0.978) continue; // o espaço do fecho (no ponto inicial da curva)
      const m = add(g, geo, met, ...curva.getPointAt(u).toArray()); m.scale.set(1.25, 0.8, 0.45);
      const tg = curva.getTangentAt(u); q.setFromUnitVectors(new THREE.Vector3(1, 0, 0), tg); m.quaternion.copy(q);
      tw.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (i % 2 ? 1 : -1) * 0.75); m.quaternion.multiply(tw); m.castShadow = false;
    }
    const p0 = curva.getPointAt(0), t0 = curva.getTangentAt(0), fecho = grupo(g, p0.x, p0.y, p0.z); fecho.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), t0);
    for (const sx of [-1, 1]) add(fecho, caixa(c.elo * 2.6, c.elo * 1.3, c.elo * 1.0, c.elo * 0.2), met, sx * c.elo * 2.6, 0, 0);
    add(fecho, new THREE.TorusGeometry(c.elo * 0.9, c.elo * 0.28, 4, 8), met).scale.set(1.3, 1, 0.6);
    return g;
  }

  return { F, add, grupo, corrente, V, poli, chanf, ext, deitado, deLado, caixa, prisma, relogio, tenis, bone, perfume, hidratante, calca };
}
