#!/usr/bin/env python3
"""Monta os 5 roteiros de 13/12 17:30 a 15/12 17:30 no molde do Arthur de 08/12 (noite):
gancho de baque em 2ª pessoa ("Sim, você mesma"), grupo no meio, trocadilho no fim que volta ao gancho,
closes de câmera e efeitos baixinhos. Cada um parte de uma desmontagem de engenharia-reversa/.

Uso: python3 roteiros-2026-12-13-a-15.py SAIDA.json   (MOTOR=/caminho/do/motor para validar com outro motor)
"""
import json, sys, os, pathlib
MOTOR = os.environ.get("MOTOR") or str(pathlib.Path(__file__).resolve().parent.parent / "motor")
sys.path.insert(0, MOTOR)
_args = sys.argv[:]; sys.argv = ["x"]
import gerar
sys.argv = _args

ER = "agente-instagram/engenharia-reversa/"
MOLDE = ("molde do Arthur (08/12, noite): gancho de baque em 2ª pessoa ('Sim, você mesma'), grupo só como um momento no meio "
         "(a amiga manda o link), trocadilho no fim que volta ao gancho, closes de câmera, efeitos baixinhos")
def ref(perfil, sc, arq, ideia):
    return {"perfil": perfil, "shortcode": sc, "url": f"https://www.instagram.com/reel/{sc}/", "arquivo": ER + arq,
            "ideia_copiada": ideia, "molde": MOLDE}

# preços da grade de 08/12 (Mais vendidos), produtos da semana
BOMBA = {"titulo": "Bomba Tira Leite Elétrica Portátil", "de": 115.99, "por": 59.90, "svg": "bomba", "emoji": "🍼", "mlb": "MLB4260596585", "link": "https://meli.la/2qJgxpf"}
NANINHA = {"titulo": "Naninha Ursinho Antialérgica", "de": 59.90, "por": 27.06, "svg": "naninha", "emoji": "🧸", "mlb": "MLB7191489506", "link": "https://meli.la/1piVvAk"}
BICI = {"titulo": "Bicicleta de Equilíbrio Brinq Kids", "de": 135.05, "por": 64.31, "svg": "bicicleta", "emoji": "🚲", "mlb": "MLB4020408443", "link": "https://meli.la/124T9mz"}
def of(o, hora): d = dict(o); d["hora"] = hora; return d

def P(quem, pos, expr="neutra", olha=None, entra=None, reacoes=()):
    p = {"quem": quem, "pos": pos, "expressao": expr}
    if olha: p["olha"] = olha
    if entra: p["entra"] = entra if isinstance(entra, dict) else {"de": entra}
    if reacoes: p["reacoes"] = list(reacoes)
    return p
def R(pal, expr=None, acao=None, forca=None):
    r = {"na_palavra": pal}
    if expr: r["expressao"] = expr
    if acao: r["acao"] = acao
    if forca: r["forca"] = forca
    return r
def L(cenario, fala, pers, legendas=False, **kw):
    c = {"tipo": "lugar", "cenario": cenario, "fala": fala, "legendas": legendas, "personagens": pers}
    c.update(kw); return c
def ET(lado, rot, valor, cor, pal, conta=False):
    e = {"lado": lado, "rotulo": rot, "valor": valor, "cor": cor, "na_palavra": pal}
    if conta: e["conta"] = True
    return e
def CAM(*movs):
    out = []
    for m in movs:
        pal, esc, foco, dur = m
        d = {"escala": esc, "foco": foco}
        if pal: d["na_palavra"] = pal; d["duracao"] = dur
        out.append(d)
    return out
def PR(svg, pal, x, y, tam=200): return {"svg": svg, "na_palavra": pal, "x": x, "y": y, "tam": tam}
def CEL(fala, hora, legenda): return {"tipo": "celular", "membros": "Ana, Bia, Júlia, Mari, você", "hora": hora, "fala": fala, "legendas": [legenda]}
def AMIGA(fala, legendas, texto="Entra nesse grupo, amiga 👇", cenario="sala", pal_link="link", pal_grupo="grupo"):
    """a Júlia manda o link do grupo (mesmo enquadramento dos dois vídeos aprovados de 09/12)"""
    return L(cenario, fala,
             [P("julia", "esq", "sorrindo", olha="dir", reacoes=[R("Júlia", acao="celular"), R(pal_link, "feliz", "aponta")]),
              P("mari", "dir", "desconfiada", olha="esq", reacoes=[R(pal_link, acao="celular"), R(pal_grupo, "surpresa")])],
             legendas=legendas, notificacao={"titulo": "Júlia", "texto": texto, "na_palavra": pal_link},
             camera=CAM((None, 1.6, "esq", 0), (pal_link, 1, "centro", 0), (pal_grupo, 1.6, "dir", 0.4)))
def CHAMADA(fala, legendas, pers=("mari", "julia"), marca="marca"):
    return {"tipo": "chamada", "personagens": list(pers), "marca_na_palavra": marca, "fala": fala, "legendas": legendas}

regs = []

# ---------------------------------------------------------------- 1) 13/12 17:30 · Um ano, três bicicletas
regs.append({
 "id": "2026-12-13-um-ano-tres-bicicletas", "data_post": "2026-12-13T17:30:00-03:00", "historia_id": 22,
 "titulo": "Seu bebê faz um ano", "marca_quem": "a madrinha que sempre acha mais barato",
 "referencia": ref("daumjeitoofc", "DgchANyxWY1", "2026-12-06-daumjeitoofc-DgchANyxWY1.md",
                   "etapas numeradas (primeiro, segundo, terceiro) numa escalada absurda até o exagero, e virada de sentido no fim"),
 "estrutura": "baque (1 ano) → primeiro: o marido paga preço cheio → segundo: a madrinha compra no grupo → terceiro: você compra outra → 3 bicicletas iguais → brincou com a caixa → chamada",
 "ofertas": [of(BICI, "10:14")],
 "cenas": [
  L("sala", "Seu bebê faz um ano semana que vem. Sim, o seu. E a família inteira quer saber o que dar de presente.",
    [P("mari", "centro", "neutra", reacoes=[R("ano", "surpresa"), R("seu", "triste", "suor", 1.6), R("presente", "desconfiada")])],
    legendas=["Seu bebê faz *1 ano* semana que vem.", "Sim, o *seu.* 👀", "E todo mundo quer saber o *presente.*"],
    camera=CAM(("ano", 1.45, "centro", 0.35), ("seu", 2.0, "centro", 0), ("família", 1, "centro", 0))),
  L("sala", "Você pede uma coisa só: uma bicicleta de equilíbrio. Aquela sem pedal.",
    [P("mari", "esq", "sorrindo", olha="dir", reacoes=[R("bicicleta", acao="aponta")]), P("pai", "dir", "feliz", olha="esq", reacoes=[R("pedal", "desconfiada")])],
    produto={"svg": "bicicleta", "na_palavra": "bicicleta"}),
  L("brinquedos", "Primeiro, o seu marido. Vai na loja de brinquedos e paga cento e trinta e cinco e cinco.",
    [P("pai", "esq", "feliz", entra="esq", reacoes=[R("paga", "sorrindo", "comemora")])],
    legendas=["R$ 135,05"], produto={"svg": "bicicleta"},
    etiquetas=[ET("dir", "LOJA", "R$ 135,05", "vermelho", "cento")], carimbo={"texto": "ERRO Nº 1", "na_palavra": "cinco"}),
  L("sala", "Segundo, a Júlia, a madrinha. Ela nem foi na loja: abriu o grupo de achadinhos.",
    [P("julia", "centro", "sorrindo", reacoes=[R("madrinha", "feliz", "acena"), R("abriu", acao="celular")])],
    notificacao={"titulo": "Achadinhos 2R · Mamãe & Bebê", "texto": "🚲 Bicicleta de equilíbrio: R$ 64,31", "na_palavra": "grupo"},
    camera=CAM((None, 1.5, "centro", 0), ("abriu", 1, "centro", 0))),
  CEL("A mesma bicicleta, de cento e trinta e cinco e cinco por sessenta e quatro e trinta e um.", "10:15", "de *R$* *135,05* por *R$* *64,31*"),
  L("sala", "Setenta reais a menos. Pela mesma bicicleta.",
    [P("julia", "dir", "feliz", reacoes=[R("menos", acao="comemora")]), P("pai", "esq", "neutra", reacoes=[R("setenta", "surpresa", "suor", 1.6)])],
    legendas=["R$ *70* a menos."], tremer="setenta",
    etiquetas=[ET("esq", "LOJA", "R$ 135,05", "vermelho", "setenta"), ET("dir", "GRUPO", "R$ 64,31", "verde", "setenta")]),
  L("brinquedos", "Terceiro: você. Que não sabia de nenhum dos dois... e comprou mais uma.",
    [P("mari", "esq", "sorrindo", entra="esq", reacoes=[R("comprou", "feliz"), R("mais", "surpresa", "suor", 1.5)])],
    produto={"svg": "bicicleta", "na_palavra": "comprou"}, carimbo={"texto": "ERRO Nº 2", "na_palavra": "uma"}),
  L("sala", "No aniversário, ele ganhou três bicicletas iguais.",
    [P("bebe", "centro", "surpresa", reacoes=[R("três", "feliz")])],
    legendas=["*3* bicicletas iguais."],
    produtos=[PR("bicicleta", "três", 170, 1010, 230), PR("bicicleta", "bicicletas", 540, 1010, 230), PR("bicicleta", "iguais", 910, 1010, 230)]),
  L("sala", "E passou a festa inteira brincando dentro da caixa.",
    [P("bebe", "centro", "feliz", reacoes=[R("caixa", acao="comemora", forca=1.4)])],
    legendas=["E brincou com a *caixa.* 📦"],
    produtos=[PR("caixa", "festa", 540, 1060, 300)],
    camera=CAM((None, 1, "centro", 0), ("caixa", 1.8, "centro", 0.35)), segura=1.2),
  CHAMADA("Comenta GRUPO que eu te mando o link. E marca a madrinha que sempre acha mais barato.",
          ["Comenta *GRUPO* que eu te mando o link.", "E *marca* a madrinha que sempre acha mais barato."]),
 ],
 "legenda_post": "Seu bebê faz 1 ano semana que vem. Sim, o seu 👀🎂\n\nA bicicleta de equilíbrio que todo mundo quer dar saiu por R$ 64,31 no grupo (na loja, R$ 135,05). Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n\nE marca a madrinha que sempre acha mais barato 😅\n\n#primeiroaniversario #maternidade #presentedebebe #achadinhos",
})

# ---------------------------------------------------------------- 2) 14/12 12:00 · Mãe pela primeira vez
regs.append({
 "id": "2026-12-14-mae-pela-primeira-vez", "data_post": "2026-12-14T12:00:00-03:00", "historia_id": 23,
 "titulo": "Você vai ser mãe pela primeira vez", "marca_quem": "a amiga que vai ser mãe esse ano",
 "referencia": ref("omundaoensina", "Df8djikhOHR", "2026-12-06-omundaoensina-Df8djikhOHR.md",
                   "fala direto com quem assiste nos 2 s, 'quase todo mundo erra', erros numerados e o certo resumido no fim"),
 "estrutura": "baque (mãe pela 1ª vez) → 3 erros que quase toda mãe comete (bodies RN, ursinhos, bomba na última hora a preço cheio) → amiga manda o grupo → R$ 56 a menos → 'só falta o mais fácil… parir' → chamada",
 "ofertas": [of(BOMBA, "15:02")],
 "cenas": [
  L("quarto", "Você vai ser mãe pela primeira vez esse ano. Sim, você mesma. E vai cometer os três erros que quase toda mãe de primeira viagem comete.",
    [P("mari", "centro", "neutra", reacoes=[R("mãe", "surpresa"), R("mesma", "triste", "suor", 1.7), R("erros", "desconfiada")])],
    legendas=["Você vai ser *mãe* pela primeira vez esse ano.", "Sim, você *mesma.* 👀", "E vai cometer *3* erros."],
    camera=CAM(("mãe", 1.45, "centro", 0.35), ("mesma", 2.1, "centro", 0), ("erros", 1, "centro", 0.5))),
  L("loja", "Erro número um: comprar trinta bodies tamanho RN. Em um mês, não serve mais nenhum.",
    [P("mari", "esq", "sorrindo", olha="dir", reacoes=[R("bodies", "feliz"), R("nenhum", "surpresa", "suor", 1.5)])],
    legendas=["*30* bodies RN", "em *1* mês, *nenhum* serve"],
    produtos=[PR("body", "trinta", 560, 1080, 190), PR("body", "bodies", 760, 1080, 190), PR("body", "RN", 660, 900, 190)],
    carimbo={"texto": "ERRO Nº 1", "na_palavra": "nenhum"}),
  L("brinquedos", "Erro número dois: dez ursinhos de pelúcia. Ele vai dormir agarrado em um só.",
    [P("mari", "esq", "feliz", olha="dir", reacoes=[R("só", "desconfiada")])],
    legendas=["*10* ursinhos", "ele vai querer *1* só"],
    produtos=[PR("naninha", "dez", 560, 1090, 190), PR("naninha", "ursinhos", 770, 1090, 190), PR("naninha", "pelúcia", 665, 910, 190)],
    carimbo={"texto": "ERRO Nº 2", "na_palavra": "só"}),
  L("farmacia", "Erro número três: deixar a bomba tira leite pra última hora. E pagar cento e quinze e noventa e nove na farmácia.",
    [P("mari", "esq", "desconfiada", entra="esq", reacoes=[R("hora", acao="suor"), R("pagar", "triste")])],
    legendas=["R$ 115,99"], produto={"svg": "bomba", "na_palavra": "bomba"},
    etiquetas=[ET("dir", "FARMÁCIA", "R$ 115,99", "vermelho", "cento", conta=True)], carimbo={"texto": "ERRO Nº 3", "na_palavra": "farmácia"}),
  AMIGA("Aí a Júlia, que já é mãe, te manda o link de um grupo de mães no WhatsApp.",
        ["Aí a *Júlia*, que já é mãe, te manda", "o link de um *grupo* de mães"]),
  CEL("A mesma bomba, de cento e quinze e noventa e nove por cinquenta e nove e noventa.", "15:03", "de *R$* *115,99* por *R$* *59,90*"),
  L("sala", "Cinquenta e seis reais a menos. Dá pra comprar a bomba e ainda levar um pacote de fralda.",
    [P("mari", "centro", "surpresa", reacoes=[R("menos", "feliz"), R("fralda", "feliz", "comemora", 1.4)])],
    legendas=["R$ *56* a menos."], tremer="cinquenta",
    etiquetas=[ET("esq", "FARMÁCIA", "R$ 115,99", "vermelho", "cinquenta"), ET("dir", "GRUPO", "R$ 59,90", "verde", "cinquenta")],
    produtos=[PR("fralda", "fralda", 820, 1080, 200)]),
  L("sala", "Pronto: enxoval sem nenhum erro. Agora só falta o mais fácil...",
    [P("mari", "esq", "feliz", olha="dir", reacoes=[R("pronto", acao="acena")]), P("pai", "dir", "sorrindo", olha="esq", reacoes=[R("fácil", "feliz")])],
    legendas=["Pronto: enxoval *sem erro.*", "Agora só falta o mais *fácil…*"]),
  L("sala", "Parir.",
    [P("mari", "esq", "feliz", olha="dir", reacoes=[R("parir", "surpresa", "suor", 2)]), P("pai", "dir", "sorrindo", olha="esq", reacoes=[R("parir", "surpresa", "suor", 1.6)])],
    legendas=["*Parir.* 😅"], tremer="parir",
    camera=CAM((None, 2.1, "esq", 0)), segura=1.4),
  CHAMADA("Comenta GRUPO que eu te mando o link. E manda pra amiga que vai ser mãe esse ano.",
          ["Comenta *GRUPO* que eu te mando o link.", "E *manda* pra amiga que vai ser mãe esse ano."], marca="manda"),
 ],
 "legenda_post": "Você vai ser mãe pela primeira vez esse ano. Sim, você mesma 👀🤰\n\nA bomba tira leite elétrica saiu por R$ 59,90 no grupo (na farmácia, R$ 115,99). Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n\nE manda pra amiga que vai ser mãe esse ano 😅\n\n#maedeprimeiraviagem #enxovaldebebe #gravidez #achadinhos",
})

# ---------------------------------------------------------------- 3) 14/12 17:30 · O marido sozinho com o bebê
regs.append({
 "id": "2026-12-14-marido-sozinho", "data_post": "2026-12-14T17:30:00-03:00", "historia_id": 24,
 "titulo": "Seu marido sozinho com o bebê", "marca_quem": "o pai que jura que se vira sozinho",
 "referencia": ref("daumjeitoofc", "DgfDSfkCrLP", "2026-12-06-daumjeitoofc-DgfDSfkCrLP.md",
                   "mico universal em 2ª pessoa, 'Erro.' seco depois de cada tentativa, solução em escalada e reenquadramento no fim"),
 "estrutura": "baque (o marido sozinho o dia inteiro) → 'eu me viro' → o bebê não dorme → a naninha tá na sua bolsa → ele paga preço cheio → a Júlia mostra o grupo → R$ 32 de diferença → 'ele se virou: com duas naninhas' → chamada",
 "ofertas": [of(NANINHA, "11:40")],
 "cenas": [
  L("sala", "Seu marido vai ficar sozinho com o bebê no sábado. Sim, o seu. O dia inteiro.",
    [P("pai", "centro", "feliz", reacoes=[R("sozinho", "surpresa"), R("seu", "triste", "suor", 1.8), R("inteiro", "surpresa", "suor", 2)])],
    legendas=["Seu marido vai ficar *sozinho* com o bebê.", "Sim, o *seu.* 👀", "O dia *inteiro.*"], tremer="inteiro",
    camera=CAM(("sozinho", 1.45, "centro", 0.35), ("seu", 2.1, "centro", 0), ("inteiro", 1, "centro", 0))),
  L("sala", "Você deixa tudo anotado. E ele: pode ir tranquila, eu me viro.",
    [P("mari", "esq", "desconfiada", olha="dir", reacoes=[R("anotado", acao="aponta")]), P("pai", "dir", "sorrindo", olha="esq", reacoes=[R("viro", "feliz", "acena")])],
    legendas=["\"Pode ir tranquila, eu me *viro.*\""],
    camera=CAM((None, 1, "centro", 0), ("viro", 1.7, "dir", 0.35))),
  L("quarto", "Uma hora depois, o bebê não dorme de jeito nenhum. Ele anda com ele pela casa inteira. Nada.",
    [P("bebe", "dir", "triste", reacoes=[R("nada", "triste", forca=1.4)]), P("pai", "esq", "neutra", olha="dir", reacoes=[R("anda", acao="anda"), R("nada", "triste", "suor", 1.6)])],
    selo={"texto": "1 hora depois", "na_palavra": "hora"}, carimbo={"texto": "ERRO Nº 1", "na_palavra": "nada"}),
  L("rua", "Aí ele descobre: o bebê só dorme com a naninha. E a naninha tá na sua bolsa.",
    [P("mari", "centro", "feliz", reacoes=[R("bolsa", "surpresa", "suor", 1.5)])],
    produtos=[PR("naninha", "naninha", 760, 1080, 200)],
    camera=CAM((None, 1, "centro", 0), ("bolsa", 1.8, "centro", 0))),
  L("brinquedos", "Erro número dois: ele corre na loja de brinquedos e paga cinquenta e nove e noventa numa naninha igual.",
    [P("pai", "esq", "neutra", entra="esq", reacoes=[R("paga", "sorrindo", "suor")])],
    legendas=["R$ 59,90"], produto={"svg": "naninha"},
    etiquetas=[ET("dir", "LOJA", "R$ 59,90", "vermelho", "cinquenta", conta=True)], carimbo={"texto": "ERRO Nº 2", "na_palavra": "igual"}),
  AMIGA("Enquanto isso, no café, a Júlia te mostra o grupo de achadinhos.", False,
        texto="Olha essa naninha no grupo 👇", cenario="cafe", pal_link="mostra", pal_grupo="grupo"),
  CEL("A mesma naninha, de cinquenta e nove e noventa por vinte e sete e seis.", "11:41", "de *R$* *59,90* por *R$* *27,06*"),
  L("cafe", "Trinta e dois reais de diferença. Pagos no desespero.",
    [P("julia", "esq", "sorrindo"), P("mari", "dir", "desconfiada", reacoes=[R("desespero", "surpresa", forca=1.5)])],
    legendas=["R$ *32* de diferença."], tremer="trinta",
    etiquetas=[ET("esq", "LOJA", "R$ 59,90", "vermelho", "trinta"), ET("dir", "GRUPO", "R$ 27,06", "verde", "trinta")]),
  L("sala", "Quando você volta, ele diz que foi tranquilo. Ele se virou mesmo... com duas naninhas.",
    [P("mari", "esq", "desconfiada", olha="dir", reacoes=[R("duas", "surpresa")]), P("pai", "dir", "sorrindo", olha="esq", reacoes=[R("tranquilo", acao="acena"), R("duas", "feliz", "comemora", 1.4)])],
    legendas=["Ele se *virou* mesmo…", "com *duas* naninhas. 🧸🧸"],
    produtos=[PR("naninha", "duas", 700, 1080, 180), PR("naninha", "naninhas", 880, 1080, 180)],
    camera=CAM((None, 1, "centro", 0), ("duas", 1.6, "dir", 0.35))),
  CHAMADA("Comenta GRUPO que eu te mando o link. E marca o pai que jura que se vira sozinho.",
          ["Comenta *GRUPO* que eu te mando o link.", "E *marca* o pai que jura que se vira sozinho."], pers=("mari", "pai")),
 ],
 "legenda_post": "Seu marido vai ficar sozinho com o bebê no sábado. Sim, o seu 👀\n\nA naninha antialérgica saiu por R$ 27,06 no grupo (na loja, R$ 59,90). Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n\nE marca o pai que jura que se vira sozinho 😅\n\n#paidemenino #maternidade #paternidade #achadinhos",
})

# ---------------------------------------------------------------- 4) 15/12 12:00 · A licença acaba segunda
regs.append({
 "id": "2026-12-15-fim-da-licenca", "data_post": "2026-12-15T12:00:00-03:00", "historia_id": 25,
 "titulo": "Sua licença acaba segunda", "marca_quem": "a amiga que volta da licença esse mês",
 "referencia": ref("engenhocurioso3d", "DgkaH1UxYAP", "2026-12-06-engenhocurioso3d-DgkaH1UxYAP.md",
                   "cadeia problema → solução → problema novo, que prende até o fim"),
 "estrutura": "baque (a licença acaba e o bebê fica com o marido) → leite na mão não rende → bomba a preço cheio → o marido quase desmaia com o preço → a Júlia manda o grupo → R$ 56 de diferença → 'só falta convencer o bebê que o pai não é um estranho' → chamada",
 "ofertas": [of(BOMBA, "08:47")],
 "cenas": [
  L("sala", "Sua licença acaba na segunda-feira. Sim, a sua. E o bebê vai ficar com o seu marido.",
    [P("mari", "esq", "neutra", olha="dir", reacoes=[R("licença", "surpresa"), R("sua", "triste", "suor", 1.7)]),
     P("pai", "dir", "feliz", olha="esq", reacoes=[R("marido", "surpresa", "suor", 2)])],
    legendas=["Sua *licença* acaba na segunda-feira.", "Sim, a *sua.* 👀", "E o bebê fica com o seu *marido.*"],
    camera=CAM(("licença", 1.45, "esq", 0.35), ("sua", 2.1, "esq", 0), ("marido", 2.1, "dir", 0)), tremer="marido"),
  L("quarto", "Problema número um: deixar leite pra semana inteira. Você tenta tirar na mão. Uma hora depois, nem meio pote.",
    [P("mari", "centro", "desconfiada", reacoes=[R("tenta", acao="suor"), R("nem", "triste", "suor", 1.6)])],
    selo={"texto": "1 hora depois", "na_palavra": "hora"}, carimbo={"texto": "ERRO Nº 1", "na_palavra": "pote"}),
  L("farmacia", "Solução: uma bomba elétrica. Na farmácia mais perto, cento e quinze e noventa e nove.",
    [P("mari", "esq", "sorrindo", entra="esq", reacoes=[R("bomba", acao="aponta"), R("cento", "surpresa")])],
    legendas=["R$ 115,99"], produto={"svg": "bomba", "na_palavra": "bomba"},
    etiquetas=[ET("dir", "FARMÁCIA", "R$ 115,99", "vermelho", "cento", conta=True)], carimbo={"texto": "ERRO Nº 2", "na_palavra": "noventa"}),
  L("sala", "Problema novo: o seu marido vê o preço e quase desmaia.",
    [P("mari", "esq", "sorrindo", olha="dir", reacoes=[R("preço", acao="aponta")]), P("pai", "dir", "neutra", olha="esq", reacoes=[R("preço", "surpresa"), R("desmaia", "triste", "suor", 2)])],
    produtos=[PR("bomba", "preço", 540, 1080, 190)], tremer="desmaia",
    camera=CAM((None, 1, "centro", 0), ("desmaia", 2.0, "dir", 0))),
  AMIGA("Aí a Júlia, que voltou a trabalhar ano passado, te manda o link de um grupo de mães.",
        ["Aí a *Júlia* te manda o link", "de um *grupo* de mães"]),
  CEL("A mesma bomba, de cento e quinze e noventa e nove por cinquenta e nove e noventa.", "08:48", "de *R$* *115,99* por *R$* *59,90*"),
  L("sala", "Cinquenta e seis reais de diferença. O seu marido acordou só pra perguntar se ainda dá pra trocar.",
    [P("mari", "esq", "feliz", olha="dir"), P("pai", "dir", "triste", olha="esq", reacoes=[R("acordou", "surpresa", forca=1.5), R("trocar", "feliz", "aponta")])],
    legendas=["R$ *56* de diferença."], tremer="cinquenta",
    etiquetas=[ET("esq", "FARMÁCIA", "R$ 115,99", "vermelho", "cinquenta"), ET("dir", "GRUPO", "R$ 59,90", "verde", "cinquenta")]),
  L("rua", "Na segunda-feira, você sai pro trabalho tranquila. O leite da semana tá garantido.",
    [P("mari", "centro", "feliz", reacoes=[R("sai", acao="anda"), R("garantido", "sorrindo", "acena")])],
    produtos=[PR("bomba", "leite", 780, 1080, 180)]),
  L("sala", "Agora só falta o mais difícil: convencer o bebê de que o seu marido não é um estranho.",
    [P("pai", "esq", "sorrindo", olha="dir", reacoes=[R("estranho", "triste", "suor", 1.8)]), P("bebe", "dir", "desconfiada", reacoes=[R("bebê", "desconfiada", forca=1.4)])],
    legendas=["Agora só falta o mais *difícil:*", "convencer o bebê que o *pai* não é um estranho. 😅"],
    camera=CAM((None, 1, "centro", 0), ("bebê", 1.9, "dir", 0), ("estranho", 1.9, "esq", 0)), segura=1.2),
  CHAMADA("Comenta GRUPO que eu te mando o link. E manda pra amiga que volta da licença esse mês.",
          ["Comenta *GRUPO* que eu te mando o link.", "E *manda* pra amiga que volta da licença esse mês."], marca="manda"),
 ],
 "legenda_post": "Sua licença acaba na segunda-feira. Sim, a sua 👀\n\nA bomba tira leite elétrica saiu por R$ 59,90 no grupo (na farmácia, R$ 115,99). Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n\nE manda pra amiga que volta da licença esse mês 😅\n\n#licencamaternidade #amamentacao #maternidade #achadinhos",
})

# ---------------------------------------------------------------- 5) 15/12 17:30 · O presente com a etiqueta
regs.append({
 "id": "2026-12-15-presente-com-etiqueta", "data_post": "2026-12-15T17:30:00-03:00", "historia_id": 26,
 "titulo": "O presente com a etiqueta", "marca_quem": "quem ainda não tirou a etiqueta do presente",
 "referencia": ref("daumjeitoofc", "DgXaGhYCvFT", "2026-12-06-daumjeitoofc-DgXaGhYCvFT.md",
                   "mico com testemunha (alguém viu tudo) em etapas, reenquadrado no fim"),
 "estrutura": "baque (o filho abre o presente na frente da família, com a etiqueta) → o marido paga preço cheio → embrulha com a etiqueta → a família lê o preço → a Júlia, na mesa, abre o grupo → R$ 70 de diferença dito alto → 'ano que vem, compra no grupo e deixa a etiqueta' → chamada",
 "ofertas": [of(BICI, "19:22")],
 "cenas": [
  L("sala", "Seu filho vai abrir o seu presente de Natal na frente da família inteira. Sim, o seu. Com a etiqueta de preço.",
    [P("mari", "esq", "sorrindo", olha="dir", reacoes=[R("família", "surpresa"), R("seu", "triste", "suor", 1.7)]),
     P("bebe", "dir", "feliz", olha="esq")],
    legendas=["Seu filho vai abrir o seu *presente*", "na frente da *família inteira.*", "Sim, o *seu.* Com a *etiqueta.* 👀"], tremer="etiqueta",
    camera=CAM(("família", 1.45, "esq", 0.35), ("seu", 2.1, "esq", 0), ("etiqueta", 1, "centro", 0))),
  L("brinquedos", "Tudo começou quando o seu marido comprou uma bicicleta de equilíbrio. Na loja, cento e trinta e cinco e cinco.",
    [P("pai", "esq", "feliz", entra="esq", reacoes=[R("comprou", "sorrindo", "comemora")])],
    legendas=["R$ 135,05"], produto={"svg": "bicicleta", "na_palavra": "bicicleta"},
    etiquetas=[ET("dir", "LOJA", "R$ 135,05", "vermelho", "cento", conta=True)], carimbo={"texto": "ERRO Nº 1", "na_palavra": "cinco"}),
  L("sala", "Embrulhou com todo o cuidado. Laço, papel... e a etiqueta lá dentro.",
    [P("pai", "esq", "sorrindo", olha="dir", reacoes=[R("cuidado", acao="aponta"), R("dentro", "feliz")])],
    produtos=[PR("caixa", "embrulhou", 700, 1060, 280)], carimbo={"texto": "ERRO Nº 2", "na_palavra": "dentro"}),
  L("sala", "Noite de Natal. O bebê rasga o papel e a família inteira lê: cento e trinta e cinco e cinco.",
    [P("bebe", "dir", "feliz", reacoes=[R("rasga", acao="comemora")]), P("pai", "esq", "sorrindo", olha="dir", reacoes=[R("lê", "surpresa", "suor", 1.8)])],
    legendas=["R$ 135,05"], produto={"svg": "bicicleta", "na_palavra": "rasga"},
    etiquetas=[ET("dir", "ETIQUETA", "R$ 135,05", "vermelho", "cento")], tremer="cento"),
  AMIGA("Aí a Júlia, do outro lado da mesa, abre o grupo de achadinhos no celular.", False,
        texto="🚲 Bicicleta de equilíbrio: R$ 64,31", pal_link="abre", pal_grupo="grupo"),
  CEL("A mesma bicicleta, de cento e trinta e cinco e cinco por sessenta e quatro e trinta e um.", "19:23", "de *R$* *135,05* por *R$* *64,31*"),
  L("sala", "Setenta reais de diferença. E ela fala isso bem alto. No meio da ceia.",
    [P("julia", "esq", "feliz", olha="dir", reacoes=[R("alto", acao="aponta")]), P("mari", "dir", "neutra", olha="esq", reacoes=[R("setenta", "surpresa"), R("ceia", "triste", "suor", 1.8)])],
    legendas=["R$ *70* de diferença."], tremer="ceia",
    etiquetas=[ET("esq", "LOJA", "R$ 135,05", "vermelho", "setenta"), ET("dir", "GRUPO", "R$ 64,31", "verde", "setenta")]),
  L("sala", "O seu marido jurou que nunca mais esquece a etiqueta.",
    [P("pai", "esq", "triste", olha="dir", reacoes=[R("jurou", acao="suor", forca=1.6)]), P("mari", "dir", "desconfiada", olha="esq")],
    camera=CAM((None, 1.8, "esq", 0), ("etiqueta", 1, "centro", 0.4))),
  L("sala", "Ano que vem, você compra no grupo. E deixa a etiqueta da loja.",
    [P("mari", "centro", "sorrindo", reacoes=[R("grupo", acao="celular"), R("deixa", "feliz", "comemora", 1.4)])],
    legendas=["Ano que vem, compra no *grupo*…", "e *deixa* a etiqueta da loja. 😏"],
    camera=CAM((None, 1, "centro", 0), ("deixa", 1.9, "centro", 0)), segura=1.2),
  CHAMADA("Comenta GRUPO que eu te mando o link. E marca quem ainda não tirou a etiqueta do presente.",
          ["Comenta *GRUPO* que eu te mando o link.", "E *marca* quem ainda não tirou a etiqueta do presente."], pers=("mari", "pai")),
 ],
 "legenda_post": "Seu filho vai abrir o seu presente de Natal na frente da família inteira. Com a etiqueta 👀🎁\n\nA bicicleta de equilíbrio saiu por R$ 64,31 no grupo (na loja, R$ 135,05). Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n\nE marca quem ainda não tirou a etiqueta do presente 😅\n\n#natal #presentedenatal #maternidade #achadinhos",
})

comum = {"status": "roteiro", "palavra_chave": "GRUPO", "volume_sfx": 0.22,
         "narrador": "2ª pessoa, falando com quem assiste (gancho de baque), em tom sério de documentário: o humor vem do contraste",
         "regenerar": False, "erro": None}
quem = {"julia": "Júlia", "pai": "marido", "bebe": "bebê", "mari": "você (Mari)"}
for r in regs:
    for k, v in comum.items(): r.setdefault(k, v)
    r["gancho_tela"] = r["cenas"][0]["fala"]
    r["narracao"] = " ".join(c["fala"] for c in r["cenas"] if c.get("fala"))
    r["hashtags"] = [w for w in r["legenda_post"].split() if w.startswith("#")]
    ps = []
    for c in r["cenas"]:
        for p in c.get("personagens", []):
            q = quem[p if isinstance(p, str) else p["quem"]]
            if q not in ps: ps.append(q)
    r["personagens"] = ps
    W = gerar.tempos_estimados(r)
    r["duracao_estimada_s"] = round(W["duracao_s"] + sum(c.get("segura", 0) for c in r["cenas"]) + 2.0, 1)
    print(f'{r["id"]}: {len(r["cenas"])} cenas, {len(r["narracao"].split())} palavras, ~{r["duracao_estimada_s"]} s')
    import io, contextlib
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        gerar.montar(r, W, W["duracao_s"] + 0.5)
    if err.getvalue().strip(): print("   ", err.getvalue().strip().replace("\n", "\n    "))
json.dump(regs, open(sys.argv[1] if len(sys.argv) > 1 else "roteiros.json", "w"), ensure_ascii=False, indent=1)
