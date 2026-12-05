import json
CSS='''<template>
  <style>
    #root { position: absolute; inset: 0; font-family: "Nunito", sans-serif; color: #3B2A3F; overflow: hidden; }
    .g-prod { position: absolute; width: 390px; height: 390px; border-radius: 44px; background: #fff; box-shadow: 0 24px 60px rgba(59,42,63,0.14); }
    .g-prod img { position: absolute; inset: 26px; width: calc(100% - 52px); height: calc(100% - 52px); object-fit: contain; }
    .g-big { left: 230px; top: 440px; width: 620px; height: 620px; border-radius: 60px; }
    .g-tag { position: absolute; left: 50%; bottom: -40px; margin-left: -135px; width: 270px; height: 92px; border-radius: 46px;
      background: #E0475B; color: #fff; font-size: 58px; font-weight: 900; text-align: center; line-height: 92px; }
    .g-big .g-tag { width: 420px; margin-left: -210px; height: 110px; line-height: 110px; border-radius: 55px; font-size: 70px; bottom: -50px; }
    .g-box { position: absolute; left: 140px; width: 800px; top: 1165px; height: 150px; border-radius: 36px; background: #3B2A3F; color: #fff; text-align: center; }
    .g-box .k1 { display: block; padding-top: 14px; font-size: 36px; font-weight: 700; color: #F8C8D4; }
    .g-box .v { display: block; font-size: 80px; font-weight: 900; line-height: 1.05; }
    .g-strike { position: absolute; left: 110px; top: 70px; width: 580px; height: 14px; border-radius: 7px; background: #E0475B; transform-origin: 0% 50%; }
    .g-stamp { position: absolute; padding: 6px 34px 12px; border: 10px solid #E0475B; border-radius: 26px; color: #E0475B; font-size: 120px; font-weight: 900;
      background: rgba(255,255,255,0.88); letter-spacing: 0.02em; }
    .g-pill { position: absolute; left: 50%; padding: 18px 44px; border-radius: 60px; background: #128C4A; color: #fff; font-size: 54px; font-weight: 900; white-space: nowrap; }
  </style>
  <div id="root" data-composition-id="gancho" data-width="1080" data-height="1920">
'''
END='''    window.__timelines["gancho"] = tl;
  </script>
</template>
'''
def build(v,t):
    c=t["hook_caps"]; s2=t["s2"]; ex=round(t["GD"]-0.55,2)
    if v=='b':
        body='''    <div id="g-p1" class="g-prod" style="left:345px;top:440px"><img src="assets/huggies.jpg" alt="" /><div class="g-tag">R$ 197</div></div>
    <div id="g-p2" class="g-prod" style="left:50px;top:680px"><img src="assets/shampoo.jpg" alt="" /><div class="g-tag">R$ 63</div></div>
    <div id="g-p3" class="g-prod" style="left:640px;top:680px"><img src="assets/lencos.jpg" alt="" /><div class="g-tag">R$ 39</div></div>
    <div id="g-total" class="g-box"><span class="k1">na loja, tudo junto</span><span id="g-v" class="v">R$ 299,97</span><div id="g-strike" class="g-strike"></div></div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
'''
        js=f'''    tl.fromTo("#g-total", {{ scale: 1.6, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.35, ease: "power4.out" }}, 0.1);
    tl.fromTo("#g-v", {{ x: 0 }}, {{ keyframes: {{ x: [0, -14, 12, -8, 5, 0] }}, duration: 0.4, ease: "none" }}, 0.5);
    ["#g-p1", "#g-p2", "#g-p3"].forEach((s, i) => {{
      const at = [{c[1]}, {c[2]}, {c[3]}][i];
      tl.fromTo(s, {{ scale: 0, rotation: [0, -18, 18][i] }}, {{ scale: 1, rotation: [0, -4, 4][i], duration: 0.4, ease: "back.out(2)" }}, at);
      tl.fromTo(s + " .g-tag", {{ scale: 0, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.3, ease: "back.out(1.5)" }}, at + 0.25);
    }});
    tl.fromTo("#g-strike", {{ scaleX: 0 }}, {{ scaleX: 1, duration: 0.3, ease: "power3.out" }}, {c[5]});
    tl.fromTo("#g-total", {{ rotation: 0 }}, {{ rotation: -3, duration: 0.25, ease: "back.out(2)" }}, {c[5]});
    tl.to(["#g-p1", "#g-p2", "#g-p3", "#g-total"], {{ y: 1500, duration: 0.35, ease: "power3.in", stagger: 0.04 }}, {ex});
'''
    if v=='c':
        body='''    <div id="g-p1" class="g-prod g-big"><img src="assets/huggies.jpg" alt="" /><div class="g-tag">R$ 197,75</div></div>
    <div id="g-stamp" class="g-stamp" style="left:300px;top:1180px">CARO!</div>
    <div id="g-pill" class="g-pill" style="top:1200px;margin-left:-330px;width:660px;text-align:center">👇 o grupo das mães</div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
'''
        js=f'''    tl.fromTo("#g-pill", {{ opacity: 0 }}, {{ opacity: 0, duration: 0.01 }}, 0);
    tl.fromTo("#g-p1", {{ scale: 0, rotation: -10 }}, {{ scale: 1, rotation: 0, duration: 0.45, ease: "back.out(1.8)" }}, 0.1);
    tl.fromTo("#g-p1 .g-tag", {{ scale: 0, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.3, ease: "back.out(1.6)" }}, {c[1]});
    tl.fromTo("#g-stamp", {{ scale: 2.4, opacity: 0, rotation: -14 }}, {{ scale: 1, opacity: 1, rotation: -8, duration: 0.25, ease: "power4.in" }}, {c[1]+0.35});
    tl.fromTo("#g-p1", {{ x: 0 }}, {{ keyframes: {{ x: [0, -16, 14, -9, 5, 0] }}, duration: 0.4, ease: "none" }}, {c[1]+0.6});
    tl.to(["#g-stamp"], {{ scale: 0.6, opacity: 0, duration: 0.25, ease: "power3.in" }}, {s2-0.1});
    tl.to("#g-p1", {{ scale: 0.8, y: -40, duration: 0.5, ease: "power3.inOut" }}, {s2-0.1});
    tl.fromTo("#g-pill", {{ opacity: 0, scale: 0.5, y: 40 }}, {{ opacity: 1, scale: 1, y: 0, duration: 0.4, ease: "back.out(2)" }}, {c[4]});
    tl.fromTo("#g-pill", {{ y: 0 }}, {{ y: 14, duration: 0.3, ease: "sine.inOut", yoyo: true, repeat: 2 }}, {c[4]+0.5});
    tl.to(["#g-p1", "#g-pill"], {{ y: 1500, duration: 0.35, ease: "power3.in", stagger: 0.04 }}, {ex});
'''
    if v=='d':
        body='''    <div id="g-p1" class="g-prod g-big"><img src="assets/huggies.jpg" alt="" /><div class="g-tag" style="background:#3B2A3F">preço cheio</div></div>
    <div id="g-total" class="g-box"><span class="k1">na loja</span><span id="g-v" class="v">R$ 0,00</span></div>
  </div>
  <script>
    const tl = gsap.timeline({ paused: true });
    const vEl = document.querySelector("#g-v"); const money = { v: 0 };
    const fmt = (n) => "R$ " + n.toFixed(2).replace(".", ",");
'''
        js=f'''    tl.fromTo("#g-p1", {{ scale: 0, rotation: 10 }}, {{ scale: 1, rotation: 0, duration: 0.45, ease: "back.out(1.8)" }}, 0.1);
    tl.fromTo("#g-p1 .g-tag", {{ scale: 0, opacity: 0, rotation: -10 }}, {{ scale: 1, opacity: 1, rotation: -3, duration: 0.3, ease: "back.out(1.8)" }}, {c[1]});
    tl.fromTo("#g-p1", {{ rotation: 0 }}, {{ keyframes: {{ rotation: [0, -3, 3, -2, 0] }}, duration: 0.5, ease: "none" }}, {c[2]});
    tl.fromTo("#g-total", {{ scale: 1.5, opacity: 0 }}, {{ scale: 1, opacity: 1, duration: 0.3, ease: "power4.out" }}, {c[3]});
    tl.fromTo(money, {{ v: 0 }}, {{ v: 197.75, duration: {round(c[5]-c[3]+0.6,2)}, ease: "power2.out", onUpdate: () => {{ vEl.textContent = fmt(money.v); }} }}, {c[3]+0.1});
    tl.fromTo("#g-v", {{ x: 0 }}, {{ keyframes: {{ x: [0, -14, 12, -8, 5, 0] }}, duration: 0.4, ease: "none" }}, {c[5]+0.5});
    tl.to(["#g-p1", "#g-total"], {{ y: 1500, duration: 0.35, ease: "power3.in", stagger: 0.04 }}, {ex});
'''
    open(f'/home/user/video-bebe/teste-{v}/compositions/gancho.html','w').write(CSS+body+js+END)
for v in 'bcd': build(v,json.load(open(f'/home/user/video-bebe/teste-{v}/timing.json')))
