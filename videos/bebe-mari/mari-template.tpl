<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=1080, height=1920" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
  /* Direção (motion-art-direction): Playful / cinético-suave.
     Entradas back.out(1.7) · saídas power3.in · movimentos power3.out · unidade 0,3 s.
     Herói por cena: A = Mari preocupada + preço · B = celular/avisos · C = frase · D = botão. Um "uau": a Mari surpresa. */
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; background: #FDEEE6; }
  #root { position: absolute; inset: 0; overflow: hidden; font-family: "Nunito", sans-serif; color: #4A2333; }
  #bg { position: absolute; inset: 0; background: #FDEEE6; }
  .abs { position: absolute; }
  .layer { position: absolute; inset: 0; }
  .wipe { position: absolute; width: 200px; height: 200px; margin: -100px 0 0 -100px; border-radius: 50%; transform: scale(0); }
  .pill { display: inline-block; padding: 4px 34px 14px; border-radius: 34px; }

  #mari { left: 170px; top: 500px; width: 507px; height: 760px; overflow: visible; z-index: 30; transform-origin: 50% 100%; }
  #mari svg { width: 100%; height: 100%; overflow: visible; }

  /* A */
  #a-t { left: 0; right: 0; top: 300px; text-align: center; font-size: 100px; font-weight: 900; line-height: 1.08; letter-spacing: -0.03em; }
  #a-t .pill { background: #D9485F; color: #fff; }
  #tag { left: 610px; top: 640px; padding: 14px 30px 20px; border-radius: 24px; background: #fff; border: 7px solid #4A2333; font-size: 56px; font-weight: 900; color: #D9485F; transform: rotate(8deg); box-shadow: 0 12px 0 #4A2333; white-space: nowrap; }
  #tag small { display: block; font-size: 30px; color: #8A5A6A; font-weight: 800; }

  /* B */
  #b-t { left: 0; right: 0; top: 300px; text-align: center; font-size: 84px; font-weight: 900; letter-spacing: -0.03em; }
  #b-t .pill { background: #158C48; color: #fff; }
  .card { position: absolute; left: 510px; width: 380px; height: 150px; border-radius: 34px; background: #fff; box-shadow: 0 16px 40px rgba(74,35,51,0.16); opacity: 0; }
  .card img { position: absolute; left: 14px; top: 14px; width: 122px; height: 122px; object-fit: contain; }
  .card b { position: absolute; left: 148px; top: 22px; font-size: 32px; font-weight: 900; white-space: nowrap; }
  .card i { position: absolute; left: 148px; top: 70px; font-style: normal; font-size: 46px; font-weight: 900; color: #D9485F; white-space: nowrap; }

  /* C */
  #c-t { left: 0; right: 0; top: 310px; text-align: center; font-weight: 900; letter-spacing: -0.03em; }
  #c-t .l1 { display: block; font-size: 96px; line-height: 1.1; }
  #c-t .l2 { margin-top: 14px; font-size: 80px; background: #6B3049; color: #fff; }
  #c-t .l3 { display: block; margin-top: 22px; font-size: 46px; font-weight: 800; color: #6B3049; }
  #c-t .w { display: inline-block; }
  .heart { position: absolute; width: 80px; height: 80px; opacity: 0; }

  /* D */
  #d-logo { left: 450px; top: 288px; width: 180px; height: 180px; border-radius: 48px; box-shadow: 0 16px 40px rgba(74,35,51,0.2); opacity: 0; }
  #d-t { left: 0; right: 0; top: 482px; text-align: center; font-size: 64px; font-weight: 900; line-height: 1.08; letter-spacing: -0.02em; opacity: 0; }
  #d-btnwrap { left: 0; right: 0; top: 636px; text-align: center; }
  #d-btn { display: inline-flex; align-items: center; justify-content: center; padding: 24px 60px 30px; border-radius: 80px; background: #158C48; color: #fff; font-size: 56px; font-weight: 900; letter-spacing: 0.01em; box-shadow: 0 12px 0 #0E6B35; white-space: nowrap; opacity: 0; }
  #d-s { left: 0; right: 0; top: 772px; text-align: center; font-size: 42px; font-weight: 800; color: #8A5A6A; opacity: 0; }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="13.6" data-width="1080" data-height="1920">
  <div id="bg"></div>
  <audio id="trilha" src="assets/som/trilha-sfx.wav" data-start="0" data-duration="13.6" data-track-index="20" data-volume="1"></audio>

  <svg width="0" height="0" style="position:absolute"><defs>
    <symbol id="i-heart" viewBox="0 0 100 100"><path d="M50 88C16 62 8 42 19 27c10-13 25-9 31 4c6-13 21-17 31-4c11 15 3 35-31 61z" fill="#D47C89" stroke="#4A2333" stroke-width="6" stroke-linejoin="round"/></symbol>
  </defs></svg>

  <!-- wipes -->
  <div id="w-lilac" class="wipe" style="left:500px;top:780px;background:#ECE0F6;z-index:10"></div>
  <div id="w-cream" class="wipe" style="left:540px;top:900px;background:#FDEEE6;z-index:11"></div>

  <!-- A: dor -->
  <div id="sa" class="layer" style="z-index:5">
    <div id="a-t" class="abs">Fralda cara<br><span class="pill" id="a-pill">de novo?</span></div>
    <div id="tag" class="abs" data-layout-allow-overlap><small>preço cheio</small>R$ 197,75</div>
  </div>

  <!-- B: o grupo avisa -->
  <div id="sb" class="layer" style="z-index:6">
    <div id="b-t" class="abs" style="opacity:0">O grupo <span class="pill">avisou!</span></div>
    <div class="card" id="c1" style="top:470px"><img src="assets/huggies.jpg"><b>Huggies XG</b><i>−26% hoje</i></div>
    <div class="card" id="c2" style="top:640px"><img src="assets/shampoo.jpg"><b>Johnson's</b><i>−50% hoje</i></div>
    <div class="card" id="c3" style="top:810px"><img src="assets/lencos.jpg"><b>Lenços</b><i>−33% no Pix</i></div>
  </div>

  <!-- C: frase -->
  <div id="sc" class="layer" style="z-index:12">
    <div id="c-t" class="abs">
      <span class="l1"><span class="w">Ofertas</span> <span class="w">de</span> <span class="w">bebê</span></span>
      <span class="pill l2 w">de mãe pra mãe</span>
      <span class="l3 w">todo dia no WhatsApp</span>
    </div>
    <svg class="heart" id="h1" style="left:150px;top:900px"><use href="#i-heart"/></svg>
    <svg class="heart" id="h2" style="left:800px;top:820px"><use href="#i-heart"/></svg>
    <svg class="heart" id="h3" style="left:200px;top:1100px;width:56px;height:56px"><use href="#i-heart"/></svg>
    <svg class="heart" id="h4" style="left:780px;top:1060px;width:60px;height:60px"><use href="#i-heart"/></svg>
  </div>

  <!-- D: chamada -->
  <div id="sd" class="layer" style="z-index:13">
    <img id="d-logo" class="abs" src="assets/logo-mamae-bebe.jpg">
    <div id="d-t" class="abs">2R Promos<br>Mamãe &amp; Bebê</div>
    <div id="d-btnwrap" class="abs"><span id="d-btn">ENTRAR NO GRUPO</span></div>
    <div id="d-s" class="abs">É grátis · ofertas todo dia</div>
  </div>

  <!-- Mari: um SVG só, corpo conectado, fica por cima de todas as cenas -->
  <div id="mari" class="abs">{{MARI}}</div>
</div>

<script>
  window.__timelines = window.__timelines || {};
  const tl = gsap.timeline({ paused: true });
  const IN = "back.out(1.7)", OUT = "power3.in", MOVE = "power3.out";
  const M = (c) => "#mari ." + c;
  const face = (t, on) => {
    const all = ["eyes-open","eyes-happy","eyes-closed","brow-ok","brow-sad","m-smile","m-sad","m-o","m-big"];
    all.forEach((c) => tl.set(M(c), { opacity: on.includes(c) ? 1 : 0 }, t));
  };
  const blink = (t, base) => { face(t, base.filter((c) => c !== "eyes-open").concat(["eyes-closed"])); face(t + 0.1, base); };
  const exitEl = (sel, t) => tl.to(sel, { scale: 0.9, opacity: 0, duration: 0.25, ease: OUT }, t);
  const HEAD = { svgOrigin: "300 400" }, ARMR = { svgOrigin: "416 468" }, ARML = { svgOrigin: "184 468" };

  /* ---------- A (0 – 3.0): Mari preocupada, preço cheio ---------- */
  const SAD = ["eyes-open","brow-sad","m-sad"];
  face(0, SAD);
  tl.set(M("sweat"), { opacity: 1 }, 0);
  tl.fromTo(M("sweat"), { y: 0 }, { y: 30, duration: 1.2, ease: "power1.in" }, 0.2);
  tl.to(M("sweat"), { opacity: 0, duration: 0.2 }, 1.3);
  tl.from("#a-pill", { scale: 0.85, duration: 0.45, ease: IN }, 0);
  tl.from("#tag", { scale: 0, rotation: -30, duration: 0.45, ease: IN }, 0.45);
  tl.to("#tag", { rotation: 14, duration: 0.08, yoyo: true, repeat: 5, ease: "sine.inOut" }, 1.0);
  tl.to(M("head"), { rotation: -4, ...HEAD, duration: 0.3, ease: "sine.inOut" }, 0.6);
  tl.to(M("head"), { rotation: 4, ...HEAD, duration: 0.3, ease: "sine.inOut" }, 0.9);
  tl.to(M("head"), { rotation: 0, ...HEAD, duration: 0.3, ease: "sine.inOut" }, 1.2);
  blink(2.1, SAD);
  exitEl("#a-t", 2.7); exitEl("#tag", 2.7);
  tl.set("#sa", { opacity: 0 }, 2.96);

  /* ---------- B (3.0 – 6.6): pega o celular, o grupo avisa ---------- */
  tl.to("#mari", { x: -130, y: -40, scale: 0.85, duration: 0.6, ease: MOVE }, 2.8);
  face(3.0, ["eyes-open","brow-ok","m-smile"]);
  tl.to(M("arm-r"), { rotation: 10, ...ARMR, duration: 0.15, ease: "power2.out" }, 3.0);
  tl.set(M("phone"), { opacity: 1 }, 3.15);
  tl.set(M("phone"), { rotation: 125, svgOrigin: "456 664" }, 3.15);
  tl.to(M("arm-r"), { rotation: -125, ...ARMR, duration: 0.45, ease: IN }, 3.15);
  tl.to(M("arm-l"), { rotation: 12, ...ARML, duration: 0.45, ease: MOVE }, 3.15);
  tl.to("#b-t", { opacity: 1, duration: 0.3, ease: MOVE }, 3.3);
  tl.from("#b-t", { y: 40, duration: 0.45, ease: IN }, 3.3);
  ["#c1","#c2","#c3"].forEach((c, i) => {
    tl.fromTo(c, { opacity: 0, scale: 0.6, y: 40 }, { opacity: 1, scale: 1, y: 0, duration: 0.45, ease: IN }, 3.7 + i * 0.3);
  });
  // a take da surpresa: antecipação, squash, cara nova, acomoda
  tl.to(M("head"), { scaleY: 0.94, scaleX: 1.03, ...HEAD, duration: 0.12, ease: "power2.out" }, 3.75);
  face(3.87, ["eyes-open","brow-ok","m-o"]);
  tl.to(M("head"), { scaleY: 1.05, scaleX: 0.98, ...HEAD, duration: 0.15, ease: "power2.out" }, 3.87);
  tl.to(M("head"), { scaleY: 1, scaleX: 1, ...HEAD, duration: 0.3, ease: IN }, 4.02);
  face(4.75, ["eyes-happy","brow-ok","m-big"]);
  tl.to("#mari", { y: -70, duration: 0.15, ease: "power2.out" }, 4.75);
  tl.to("#mari", { y: -40, duration: 0.3, ease: IN }, 4.9);
  tl.to(M("head"), { rotation: 5, ...HEAD, duration: 0.6, ease: "sine.inOut" }, 5.2);
  exitEl("#b-t", 6.25); ["#c1","#c2","#c3"].forEach((c) => exitEl(c, 6.25));
  tl.set("#sb", { opacity: 0 }, 6.52);

  /* ---------- wipe lilás (6.55 – 6.95) ---------- */
  tl.to("#w-lilac", { scale: 13, duration: 0.4, ease: "power2.in" }, 6.55);
  tl.set("#bg", { backgroundColor: "#ECE0F6" }, 6.95);
  tl.set("#w-lilac", { opacity: 0 }, 6.97);

  /* ---------- C (6.6 – 10.2): a frase ---------- */
  tl.to(M("arm-r"), { rotation: 0, ...ARMR, duration: 0.45, ease: MOVE }, 6.6);
  tl.to(M("arm-l"), { rotation: 0, ...ARML, duration: 0.45, ease: MOVE }, 6.6);
  tl.set(M("phone"), { opacity: 0 }, 6.8);
  tl.to(M("head"), { rotation: 0, ...HEAD, duration: 0.3, ease: MOVE }, 6.6);
  tl.to("#mari", { x: 117, y: -10, scale: 0.8, duration: 0.6, ease: MOVE }, 6.6);
  face(6.6, ["eyes-open","brow-ok","m-smile"]);
  tl.set("#c-t .w", { opacity: 0 }, 0);
  gsap.utils.toArray("#c-t .w").forEach((w, i) => {
    tl.fromTo(w, { opacity: 0, y: 30, filter: "blur(12px)" }, { opacity: 1, y: 0, filter: "blur(0px)", duration: 0.3, ease: MOVE }, 6.85 + i * 0.08);
  });
  face(7.9, ["eyes-happy","brow-ok","m-big"]);
  tl.to(M("head"), { rotation: -4, ...HEAD, duration: 0.6, ease: "sine.inOut" }, 7.9);
  tl.to(M("head"), { rotation: 3, ...HEAD, duration: 0.6, ease: "sine.inOut" }, 8.5);
  ["#h1","#h2","#h3","#h4"].forEach((h, i) => {
    tl.fromTo(h, { opacity: 0, scale: 0.4, y: 0 }, { opacity: 1, scale: 1, duration: 0.3, ease: IN }, 7.6 + i * 0.2);
    tl.to(h, { y: -90, duration: 1.4, ease: "sine.out" }, 7.6 + i * 0.2);
  });
  exitEl("#c-t", 9.85); ["#h1","#h2","#h3","#h4"].forEach((h) => tl.to(h, { opacity: 0, duration: 0.2, ease: OUT }, 9.85));
  tl.set("#sc", { opacity: 0 }, 10.12);

  /* ---------- wipe creme (9.55 – 10.55) ---------- */
  tl.to("#w-cream", { scale: 13, duration: 0.4, ease: "power2.in" }, 10.15);
  tl.set("#bg", { backgroundColor: "#FDEEE6" }, 10.55);
  tl.set("#w-cream", { opacity: 0 }, 10.57);

  /* ---------- D (9.6 – 13.6): chamada, Mari acena ---------- */
  tl.to(M("head"), { rotation: 0, ...HEAD, duration: 0.3, ease: MOVE }, 10.2);
  tl.to("#mari", { x: 117, y: -10, scale: 0.5, duration: 0.6, ease: MOVE }, 10.2);
  face(10.2, ["eyes-open","brow-ok","m-big"]);
  tl.fromTo("#d-logo", { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.45, ease: IN }, 10.55);
  tl.fromTo("#d-t", { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.45, ease: IN }, 10.7);
  tl.fromTo("#d-btn", { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.45, ease: IN }, 10.9);
  tl.fromTo("#d-s", { opacity: 0 }, { opacity: 1, duration: 0.3, ease: MOVE }, 11.1);
  tl.to(M("arm-r"), { rotation: -140, ...ARMR, duration: 0.45, ease: IN }, 10.8);
  tl.to(M("arm-r"), { rotation: -112, ...ARMR, duration: 0.25, yoyo: true, repeat: 5, ease: "sine.inOut" }, 11.25);
  tl.to(M("head"), { rotation: -5, ...HEAD, duration: 0.5, ease: "sine.inOut" }, 11.25);
  blink(12.2, ["eyes-open","brow-ok","m-big"]);
  tl.to("#d-btn", { scale: 1.06, duration: 0.15, yoyo: true, repeat: 1, ease: "sine.inOut" }, 12);
  tl.to(M("arm-r"), { rotation: 0, ...ARMR, duration: 0.45, ease: MOVE }, 12.75);
  face(12.8, ["eyes-happy","brow-ok","m-big"]);
  tl.set({}, {}, 13.6);

  window.__timelines["main"] = tl;
</script>
</body>
</html>
