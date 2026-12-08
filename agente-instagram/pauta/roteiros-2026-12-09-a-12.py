#!/usr/bin/env python3
"""Monta os 8 roteiros de 09 a 12/12 no molde de 08/12 (formato do motor)."""
import json, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "motor"))
_args = sys.argv[:]; sys.argv = ["x"]
import gerar
sys.argv = _args

ER = "agente-instagram/engenharia-reversa/"
def ref(perfil, sc, arq):
    return {"perfil": perfil, "shortcode": sc, "url": f"https://www.instagram.com/reel/{sc}/", "arquivo": ER + arq,
            "molde": "regras do Arthur 08/12 (formato-video-diario.md): gancho em 2ª pessoa, escalada em cadeia, grupo só como um momento no meio, final que fecha a história, chamada só na legenda"}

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
def ET(lado, rot, valor, cor, pal): return {"lado": lado, "rotulo": rot, "valor": valor, "cor": cor, "na_palavra": pal}
CHAMADA = {"tipo": "chamada", "personagens": ["julia", "pai"], "fala": "", "duracao": 3.0, "legendas": False}

regs = []

# ---------------------------------------------------------------- 1) 09/12 12:00 · Cartão na mão (bomba)
regs.append({
 "id": "2026-12-09-bomba-tira-leite", "data_post": "2026-12-09T12:00:00-03:00", "historia_id": 18,
 "titulo": "Cartão na mão", "marca_quem": "a amiga que já inventou desculpa no caixa",
 "referencia": ref("daumjeitoofc", "DgfDSfkCrLP", "2026-12-06-daumjeitoofc-DgfDSfkCrLP.md"),
 "estrutura": "mico no caixa (situação → o que quase todo mundo faz → erro) em escalada em cadeia; final que volta na desculpa do começo",
 "ofertas": [of(BOMBA, "16:42")],
 "cenas": [
  L("caixa", "Você já estava no caixa, cartão na mão, quando descobriu que ia pagar o dobro?",
    [P("julia", "esq", "sorrindo", olha="dir", reacoes=[R("cartão", acao="celular"), R("dobro", "surpresa", forca=1.4)]), P("pai", "dir", "feliz")],
    legendas=["Você já estava no *caixa,* cartão na mão,", "quando descobriu que ia pagar o *dobro?*"],
    produto={"svg": "bomba"}),
  L("farmacia", "A Júlia e o marido foram comprar uma bomba tira leite. Cento e quinze e noventa e nove.",
    [P("julia", "esq", "neutra", entra="esq"), P("pai", "dir", "feliz", entra="dir")],
    legendas=["R$ 115,99"], produto={"svg": "bomba", "na_palavra": "bomba"},
    etiquetas=[ET("dir", "FARMÁCIA", "R$ 115,99", "vermelho", "cento")]),
  {"tipo": "celular", "membros": "Ana, Bia, Carla, Júlia, você", "hora": "16:43",
   "fala": "Na fila, o celular vibrou. No grupo de achadinhos, a mesma bomba, por cinquenta e nove e noventa.",
   "legendas": ["de *R$* *115,99* por *R$* *59,90*"]},
  L("caixa", "Ela fez o que quase todo mundo faz: disse que tinha esquecido a carteira. O marido, prestativo, tirou a dele do bolso.",
    [P("julia", "esq", "desconfiada", reacoes=[R("carteira", "sorrindo", "suor")]), P("pai", "dir", "feliz", reacoes=[R("bolso", "sorrindo", "comemora")])],
    carimbo={"texto": "ERRO Nº 1", "na_palavra": "bolso"}),
  L("caixa", "Pra escapar, ela disse que o bebê tinha alergia a plástico. Ele leu a caixa: sem BPA, amor.",
    [P("julia", "esq", "sorrindo", reacoes=[R("amor", "triste", "suor")]), P("pai", "dir", "neutra", reacoes=[R("leu", "feliz", "aponta")])],
    selo={"texto": "Sem BPA", "na_palavra": "sem"}),
  L("caixa", "Ela pagou. Cento e quinze e noventa e nove.",
    [P("julia", "esq", "triste")], legendas=["R$ 115,99"], produto={"svg": "bomba"},
    etiquetas=[ET("dir", "FARMÁCIA", "R$ 115,99", "vermelho", "cento")], carimbo={"texto": "ERRO Nº 2", "na_palavra": "pagou"}),
  L("sala", "Em casa, mostrou o grupo pro marido. Cinquenta e seis reais de diferença. Ele ficou em silêncio.",
    [P("julia", "dir", "desconfiada", reacoes=[R("mostrou", acao="celular")]), P("pai", "esq", "neutra", reacoes=[R("cinquenta", "surpresa", "suor", 1.6), R("silêncio", "triste")])],
    legendas=["R$ *56* de diferença."], tremer="cinquenta",
    etiquetas=[ET("esq", "FARMÁCIA", "R$ 115,99", "vermelho", "cinquenta"), ET("dir", "GRUPO", "R$ 59,90", "verde", "cinquenta")]),
  L("farmacia", "No dia seguinte, ele voltou na farmácia pra devolver a bomba. O atendente perguntou o motivo.",
    [P("pai", "centro", "neutra", entra="esq", reacoes=[R("motivo", "desconfiada", "suor")])],
    produto={"svg": "bomba"}, interrogacao="motivo"),
  L("farmacia", "Ele respondeu: esqueci a carteira.",
    [P("pai", "centro", "sorrindo", reacoes=[R("carteira", "feliz", "acena")])],
    legendas=["Ele respondeu: esqueci a *carteira.*"]),
  CHAMADA],
 "legenda_post": "Você já estava no caixa e descobriu que ia pagar o dobro? 😅💳\nA Júlia viu a mesma bomba tira leite por R$ 59,90 no grupo. Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n#maternidade #amamentacao #achadinhos #humordecasal",
})

# ---------------------------------------------------------------- 2) 09/12 17:30 · O desconto de 50% (naninha)
regs.append({
 "id": "2026-12-09-black-friday-falsa", "data_post": "2026-12-09T17:30:00-03:00", "historia_id": 9,
 "titulo": "O desconto de 50%", "marca_quem": "quem corre quando vê 50% de desconto",
 "referencia": ref("omundaoensina", "Df8djikhOHR", "2026-12-06-omundaoensina-Df8djikhOHR.md"),
 "estrutura": "pergunta ao espectador + 'quase todo mundo erra' (X vermelho) em escalada em cadeia; final responde a pergunta do gancho",
 "ofertas": [of(NANINHA, "20:05")],
 "cenas": [
  L("brinquedos", "Você vê uma placa de cinquenta por cento de desconto. Qual é a primeira coisa que você faz?",
    [P("pai", "esq", "surpresa", olha="dir", reacoes=[R("faz", "feliz", "aponta")])],
    legendas=["Você vê uma placa de *50%* de desconto.", "Qual é a *primeira* coisa que você faz?"],
    selo={"texto": "50% OFF", "na_palavra": "placa"}, produto={"svg": "naninha"}),
  L("brinquedos", "Quase todo mundo erra: corre pro caixa. Foi o que o marido da Júlia fez.",
    [P("pai", "esq", "feliz", reacoes=[R("corre", acao="anda")])],
    carimbo={"texto": "ERRO Nº 1", "na_palavra": "fez"}),
  L("caixa", "A naninha antialérgica, com cinquenta por cento de desconto, saiu por cinquenta e nove e noventa.",
    [P("pai", "dir", "feliz", reacoes=[R("saiu", acao="comemora")])],
    legendas=["R$ 59,90"], produto={"svg": "naninha"},
    etiquetas=[ET("esq", "LOJA", "R$ 59,90", "vermelho", "noventa")]),
  L("sala", "Em casa, a Júlia descolou o adesivo da etiqueta. Embaixo, o preço de antes: cinquenta e nove e noventa.",
    [P("julia", "dir", "desconfiada", reacoes=[R("embaixo", "surpresa", forca=1.4)]), P("pai", "esq", "sorrindo", reacoes=[R("antes", "surpresa", "suor")])],
    legendas=["Antes: R$ 59,90", "Depois: R$ 59,90"], produto={"svg": "naninha"},
    carimbo={"texto": "ERRO Nº 2", "na_palavra": "antes"}),
  {"tipo": "celular", "membros": "Ana, Bia, Carla, Júlia, você", "hora": "20:06",
   "fala": "Naquela noite, no grupo de achadinhos, chegou a mesma naninha, de cinquenta e nove e noventa por vinte e sete e seis.",
   "legendas": ["de *R$* *59,90* por *R$* *27,06*"]},
  L("sala", "Trinta e dois reais de diferença. Desconto de verdade. O marido pegou a naninha e saiu.",
    [P("julia", "dir", "feliz", reacoes=[R("verdade", acao="celular")]), P("pai", "esq", "neutra", reacoes=[R("trinta", "surpresa", "suor", 1.6), R("saiu", "desconfiada", "anda")])],
    legendas=["R$ *32* de diferença."], tremer="trinta",
    etiquetas=[ET("esq", "LOJA", "R$ 59,90", "vermelho", "trinta"), ET("dir", "GRUPO", "R$ 27,06", "verde", "trinta")]),
  L("brinquedos", "Voltou na loja pra reclamar. E saiu com outra naninha. Também com cinquenta por cento.",
    [P("pai", "centro", "desconfiada", entra="esq", reacoes=[R("outra", "feliz", "comemora")])],
    produto={"svg": "naninha", "na_palavra": "outra"}, selo={"texto": "50% OFF", "na_palavra": "cinquenta"}),
  L("sala", "Hoje, quando vê uma placa de cinquenta por cento, ele faz a coisa certa: tira foto e manda pra Júlia.",
    [P("pai", "esq", "sorrindo", reacoes=[R("certa", "feliz", "aponta")]), P("julia", "dir", "desconfiada", reacoes=[R("Júlia", "sorrindo", "celular")])],
    legendas=["Ele tira foto e manda pra *Júlia.*"]),
  CHAMADA],
 "legenda_post": "Você vê 50% de desconto. Qual é a primeira coisa que você faz? 🏷️👀\nNo grupo a gente só posta quando o desconto é de verdade: a naninha saiu por R$ 27,06. Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n#maternidade #achadinhos #blackfriday #humordecasal",
})

# ---------------------------------------------------------------- 3) 10/12 12:00 · O presente do chá de bebê (naninha)
regs.append({
 "id": "2026-12-10-cha-de-bebe", "data_post": "2026-12-10T12:00:00-03:00", "historia_id": 4,
 "titulo": "O presente do chá de bebê", "marca_quem": "a amiga que vai fazer chá de bebê",
 "referencia": ref("nuncafacaisso3d", "Df2wV7Ulfzr", "2026-12-06-nuncafacaisso3d-Df2wV7Ulfzr.md"),
 "estrutura": "'primeira vez' + nunca faça isso, contado como escalada em cadeia (cada regra quebrada vira o erro seguinte); final com troca inesperada",
 "ofertas": [of(NANINHA, "15:18")],
 "cenas": [
  L("sala", "Vai no primeiro chá de bebê de uma amiga? Então nunca deixe o marido escolher o presente.",
    [P("julia", "esq", "sorrindo", olha="dir", reacoes=[R("nunca", "desconfiada", "aponta")]), P("pai", "dir", "feliz", reacoes=[R("presente", acao="comemora")])],
    legendas=["Vai no primeiro *chá* *de* *bebê* de uma amiga?", "Então nunca deixe o *marido* escolher o presente."]),
  L("rua", "O marido da Júlia voltou com um ursinho do tamanho dele. Não cabia na porta.",
    [P("pai", "esq", "feliz", entra="esq", reacoes=[R("porta", "surpresa", "suor")])],
    produtos=[{"svg": "naninha", "x": 470, "y": 520, "tam": 640, "na_palavra": "ursinho"}],
    carimbo={"texto": "ERRO Nº 1", "na_palavra": "porta"}),
  L("brinquedos", "Ele trocou por uma naninha antialérgica, pequena e certinha. Cinquenta e nove e noventa. Pagou feliz.",
    [P("pai", "esq", "neutra", reacoes=[R("pagou", "feliz", "comemora")])],
    legendas=["R$ 59,90"], produto={"svg": "naninha", "na_palavra": "naninha"},
    etiquetas=[ET("dir", "LOJA", "R$ 59,90", "vermelho", "cinquenta")], carimbo={"texto": "ERRO Nº 2", "na_palavra": "pagou"}),
  {"tipo": "celular", "membros": "Ana, Bia, Carla, Júlia, você", "hora": "15:19",
   "fala": "Na mesma tarde, a Júlia abriu o grupo de achadinhos. A mesma naninha, por vinte e sete e seis.",
   "legendas": ["de *R$* *59,90* por *R$* *27,06*"]},
  L("sala", "Trinta e dois reais de diferença. O marido jurou que no chá ninguém ia saber.",
    [P("julia", "dir", "desconfiada", reacoes=[R("trinta", acao="celular")]), P("pai", "esq", "neutra", reacoes=[R("trinta", "surpresa", "suor", 1.6), R("jurou", "sorrindo", "acena")])],
    legendas=["R$ *32* de diferença."], tremer="trinta",
    etiquetas=[ET("esq", "LOJA", "R$ 59,90", "vermelho", "trinta"), ET("dir", "GRUPO", "R$ 27,06", "verde", "trinta")]),
  L("cafe", "No chá, a amiga abriu os presentes. Uma naninha. Outra naninha. Mais uma naninha.",
    [P("julia", "esq", "sorrindo", reacoes=[R("mais", "surpresa", forca=1.4)])],
    produtos=[{"svg": "naninha", "x": 330, "y": 800, "tam": 170, "na_palavra": "uma"},
              {"svg": "naninha", "x": 520, "y": 800, "tam": 170, "na_palavra": "outra"},
              {"svg": "naninha", "x": 710, "y": 800, "tam": 170, "na_palavra": "mais"}]),
  L("cafe", "Três convidadas tinham comprado no mesmo grupo. Por vinte e sete. O marido foi o único que pagou cinquenta e nove.",
    [P("pai", "dir", "sorrindo", entra="dir", reacoes=[R("único", "triste", "suor")])],
    legendas=["Elas: R$ 27,06", "Ele: R$ 59,90"], carimbo={"texto": "ERRO Nº 3", "na_palavra": "único"}),
  L("loja", "Na semana seguinte, a amiga trocou as quatro naninhas... por fralda.",
    [P("julia", "esq", "surpresa", reacoes=[R("fralda", "feliz", "acena")])],
    legendas=["Trocou as 4 naninhas... por *fralda.*"], produto={"svg": "fralda", "na_palavra": "fralda"}),
  CHAMADA],
 "legenda_post": "Vai no primeiro chá de bebê de uma amiga? Nunca deixe o marido escolher o presente 😅🧸\nA naninha antialérgica tava por R$ 27,06 no grupo. Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n#chadebebe #maternidade #achadinhos #humordecasal",
})

# ---------------------------------------------------------------- 4) 10/12 17:30 · A caixa escondida (bicicleta)
regs.append({
 "id": "2026-12-10-caixas-escondidas", "data_post": "2026-12-10T17:30:00-03:00", "historia_id": 15,
 "titulo": "A caixa escondida", "marca_quem": "quem esconde compra em casa",
 "referencia": ref("engenhocurioso3d", "DgkaH1UxYAP", "2026-12-06-engenhocurioso3d-DgkaH1UxYAP.md"),
 "estrutura": "cadeia solução → problema novo (cada esconderijo dá errado); grupo no meio; final com a inversão (agora é ele quem esconde)",
 "ofertas": [of(BICI, "10:27")],
 "cenas": [
  L("sala", "Você já tentou esconder uma compra do marido?",
    [P("julia", "esq", "sorrindo", olha="dir"), P("pai", "dir", "desconfiada", reacoes=[R("marido", "surpresa")])],
    legendas=["Você já tentou *esconder* uma compra do *marido?*"], produto={"svg": "caixa"}),
  L("sala", "A Júlia comprou o presente de Natal do filho e escondeu a caixa atrás do sofá. O marido achou em dez minutos.",
    [P("pai", "esq", "desconfiada", reacoes=[R("achou", "surpresa", "aponta")])],
    produtos=[{"svg": "caixa", "x": 600, "y": 900, "tam": 300, "na_palavra": "caixa"}],
    legendas=["10 minutos."], carimbo={"texto": "ERRO Nº 1", "na_palavra": "minutos"}),
  L("quarto", "Ela levou a caixa pro quarto e escreveu em cima: fralda. O marido achou ótimo e abriu pra trocar o bebê.",
    [P("pai", "esq", "feliz", reacoes=[R("abriu", acao="comemora")]), P("bebe", "dir", "surpresa")],
    produtos=[{"svg": "caixa", "x": 560, "y": 960, "tam": 260, "na_palavra": "caixa"}],
    selo={"texto": "FRALDA", "na_palavra": "fralda"}),
  L("quarto", "Dentro, uma bicicleta de equilíbrio. O marido perguntou: quanto foi isso?",
    [P("pai", "esq", "surpresa", reacoes=[R("quanto", "desconfiada", "suor")]), P("bebe", "dir", "feliz", reacoes=[R("bicicleta", acao="acena")])],
    produto={"svg": "bicicleta", "na_palavra": "bicicleta"}, carimbo={"texto": "ERRO Nº 2", "na_palavra": "quanto"}),
  L("sala", "Ela confessou. Ele fez as contas: na loja de brinquedos, cento e trinta e cinco reais.",
    [P("julia", "dir", "triste", reacoes=[R("confessou", acao="suor")]), P("pai", "esq", "desconfiada", reacoes=[R("cento", "surpresa", forca=1.4)])],
    legendas=["R$ 135,05"], etiquetas=[ET("esq", "LOJA", "R$ 135,05", "vermelho", "cento")]),
  {"tipo": "celular", "membros": "Ana, Bia, Carla, Júlia, você", "hora": "10:28",
   "fala": "Aí ela mostrou de onde veio: do grupo de achadinhos. A mesma bicicleta, por sessenta e quatro e trinta e um.",
   "legendas": ["de *R$* *135,05* por *R$* *64,31*"]},
  L("sala", "Setenta reais de diferença. O marido ficou em silêncio. E pediu o link.",
    [P("julia", "dir", "feliz", reacoes=[R("link", acao="celular")]), P("pai", "esq", "neutra", reacoes=[R("setenta", "surpresa", "suor", 1.6), R("link", "sorrindo")])],
    legendas=["R$ *70* de diferença."], tremer="setenta",
    etiquetas=[ET("esq", "LOJA", "R$ 135,05", "vermelho", "setenta"), ET("dir", "GRUPO", "R$ 64,31", "verde", "setenta")]),
  L("sala", "Uma semana depois, chegou outra caixa. Dessa vez, quem escondeu foi ele.",
    [P("pai", "esq", "sorrindo", entra="esq", reacoes=[R("escondeu", "feliz", "acena")]), P("julia", "dir", "desconfiada", reacoes=[R("ele", "surpresa", forca=1.3)])],
    legendas=["Dessa vez, quem escondeu foi *ele.*"],
    produtos=[{"svg": "caixa", "x": 120, "y": 980, "tam": 220, "na_palavra": "caixa"}]),
  CHAMADA],
 "legenda_post": "Você já tentou esconder uma compra do marido? 📦🤫\nA bicicleta de equilíbrio do Natal saiu por R$ 64,31 no grupo. Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n#natal #maternidade #achadinhos #humordecasal",
})

# ---------------------------------------------------------------- 5) 11/12 12:00 · A naninha esquecida (naninha)
regs.append({
 "id": "2026-12-11-primeiro-banho", "data_post": "2026-12-11T12:00:00-03:00", "historia_id": 19,
 "titulo": "A naninha esquecida", "marca_quem": "a mãe que já voltou pra buscar a naninha",
 "referencia": ref("daumjeitoofc", "DgchANyxWY1", "2026-12-06-daumjeitoofc-DgchANyxWY1.md"),
 "estrutura": "situação que toda mãe viveu + soluções em escalada (cada uma piora); grupo no meio; virada de palavra no fim (não comprou X, comprou Y)",
 "ofertas": [of(NANINHA, "22:31")],
 "cenas": [
  L("quarto", "Você já viajou e esqueceu a naninha do bebê em casa?",
    [P("julia", "esq", "surpresa", olha="dir", reacoes=[R("esqueceu", "triste", "suor")]), P("bebe", "dir", "triste")],
    legendas=["Você já viajou e esqueceu a *naninha* do bebê em casa?"]),
  L("quarto", "Na casa da avó, o bebê não dormia. Meia-noite. Uma da manhã. Duas.",
    [P("bebe", "dir", "triste", reacoes=[R("duas", "surpresa", forca=1.3)]), P("julia", "esq", "desconfiada", reacoes=[R("duas", "triste", "suor")])],
    legendas=["00:00", "01:00", "02:00"]),
  L("rua", "O marido teve uma ideia: voltar pra buscar. Duas horas de estrada.",
    [P("pai", "esq", "feliz", entra="esq", reacoes=[R("ideia", acao="aponta")])],
    selo={"texto": "2 horas depois", "na_palavra": "estrada"}, legendas=["2 horas de estrada."]),
  L("sala", "Chegou em casa. A naninha não estava lá. Estava na mala, desde o começo.",
    [P("pai", "esq", "surpresa", reacoes=[R("mala", "triste", "suor", 1.5)])],
    carimbo={"texto": "ERRO Nº 1", "na_palavra": "começo"}, produto={"svg": "naninha", "na_palavra": "mala"}),
  L("brinquedos", "No dia seguinte, pra garantir, ele comprou uma reserva. Cinquenta e nove e noventa.",
    [P("pai", "esq", "neutra", entra="esq", reacoes=[R("reserva", "feliz", "comemora")])],
    legendas=["R$ 59,90"], produto={"svg": "naninha", "na_palavra": "reserva"},
    etiquetas=[ET("dir", "LOJA", "R$ 59,90", "vermelho", "cinquenta")], carimbo={"texto": "ERRO Nº 2", "na_palavra": "noventa"}),
  {"tipo": "celular", "membros": "Ana, Bia, Carla, Júlia, você", "hora": "22:31",
   "fala": "À noite, a Júlia viu no grupo de achadinhos a mesma naninha antialérgica, por vinte e sete e seis.",
   "legendas": ["de *R$* *59,90* por *R$* *27,06*"]},
  L("sala", "Trinta e dois reais de diferença. Com o que ele pagou numa, dava pra comprar duas.",
    [P("julia", "dir", "desconfiada", reacoes=[R("trinta", acao="celular")]), P("pai", "esq", "neutra", reacoes=[R("trinta", "surpresa", "suor", 1.6), R("duas", "triste")])],
    legendas=["R$ *32* de diferença."], tremer="trinta",
    etiquetas=[ET("esq", "LOJA", "R$ 59,90", "vermelho", "trinta"), ET("dir", "GRUPO", "R$ 27,06", "verde", "trinta")]),
  L("quarto", "Hoje tem uma naninha na casa da avó, uma no carro e uma no berço. O bebê dorme em qualquer lugar.",
    [P("bebe", "dir", "feliz", reacoes=[R("dorme", "sorrindo")])],
    produtos=[{"svg": "naninha", "x": 120, "y": 760, "tam": 170, "na_palavra": "avó"},
              {"svg": "naninha", "x": 300, "y": 760, "tam": 170, "na_palavra": "carro"},
              {"svg": "naninha", "x": 480, "y": 760, "tam": 170, "na_palavra": "berço"}]),
  L("sala", "Ela não comprou três naninhas. Comprou três noites de sono.",
    [P("julia", "dir", "sorrindo", reacoes=[R("sono", "feliz", "acena")]), P("pai", "esq", "feliz")],
    legendas=["Ela não comprou 3 naninhas.", "Comprou 3 *noites* *de* *sono.*"]),
  CHAMADA],
 "legenda_post": "Você já viajou e esqueceu a naninha do bebê em casa? 🧸😴\nA naninha antialérgica saiu por R$ 27,06 no grupo. Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n#maternidade #sonodobebe #achadinhos #maedeprimeiraviagem",
})

# ---------------------------------------------------------------- 6) 11/12 17:30 · O teste do preço (as 3)
regs.append({
 "id": "2026-12-11-quanto-custa-o-primeiro-ano", "data_post": "2026-12-11T17:30:00-03:00", "historia_id": 16,
 "titulo": "O teste do preço", "marca_quem": "quem chutaria mais barato",
 "referencia": ref("omundaoensina", "Df2hpNZgSzo", "2026-12-06-omundaoensina-Df2hpNZgSzo.md"),
 "estrutura": "teste interativo (o espectador chuta junto) + escalada do marido; grupo no meio; final com a revanche do teste",
 "ofertas": [of(BOMBA, "18:02"), of(NANINHA, "18:05"), of(BICI, "18:09")],
 "cenas": [
  L("sala", "Faz esse teste: sem olhar o preço, chuta quanto custam essas três coisas do bebê.",
    [P("julia", "esq", "sorrindo", olha="dir", reacoes=[R("chuta", acao="aponta")])],
    legendas=["Faz esse *teste:* sem olhar o preço,", "chuta quanto custam essas *3* coisas do bebê."],
    produtos=[{"svg": "bomba", "x": 420, "y": 760, "tam": 190, "na_palavra": "três"},
              {"svg": "naninha", "x": 620, "y": 760, "tam": 190, "na_palavra": "coisas"},
              {"svg": "bicicleta", "x": 780, "y": 700, "tam": 260, "na_palavra": "bebê"}]),
  L("sala", "O marido da Júlia chutou cem reais. Bebê é pequeno, as coisas também. E apostou: se passar disso, eu pago.",
    [P("pai", "esq", "feliz", reacoes=[R("apostou", "sorrindo", "comemora")]), P("julia", "dir", "desconfiada")],
    legendas=["Chute: R$ 100"]),
  L("brinquedos", "Na loja, a bicicleta de equilíbrio: cento e trinta e cinco. Sozinha, já passou dos cem.",
    [P("pai", "esq", "neutra", entra="esq", reacoes=[R("passou", "surpresa", "suor", 1.4)])],
    legendas=["R$ 135,05"], produto={"svg": "bicicleta", "na_palavra": "bicicleta"},
    etiquetas=[ET("dir", "LOJA", "R$ 135,05", "vermelho", "cento")], carimbo={"texto": "ERRO Nº 1", "na_palavra": "cem"}),
  L("farmacia", "Na farmácia, a bomba tira leite: cento e quinze e noventa e nove. E a naninha, cinquenta e nove e noventa.",
    [P("pai", "esq", "triste", reacoes=[R("naninha", acao="suor")])],
    legendas=["R$ 115,99", "R$ 59,90"],
    produtos=[{"svg": "bomba", "x": 430, "y": 770, "tam": 190, "na_palavra": "bomba"},
              {"svg": "naninha", "x": 640, "y": 770, "tam": 190, "na_palavra": "naninha"}]),
  {"tipo": "placar", "valor": 310.94, "topo": "na loja", "rodape": "nas 3 coisas",
   "fala": "Ele pagou tudo, como prometeu. Trezentos e dez reais. Sem chorar.", "legendas": ["R$ *310,94*"]},
  {"tipo": "celular", "membros": "Ana, Bia, Carla, Júlia, você", "hora": "18:10",
   "fala": "Aí a Júlia abriu o grupo de achadinhos. As mesmas três coisas, por cento e cinquenta e um reais.",
   "legendas": ["As mesmas 3 coisas por *R$* *151,27*"]},
  {"tipo": "placar", "valor": 159.67, "topo": "de diferença", "rodape": "nas mesmas 3 coisas",
   "fala": "Cento e cinquenta e nove reais de diferença. O marido pediu revanche.", "legendas": ["R$ *159,67* de diferença."]},
  L("sala", "Chutou cento e cinquenta. Errou por um real e vinte e sete.",
    [P("pai", "esq", "sorrindo", reacoes=[R("errou", "surpresa", "suor")]), P("julia", "dir", "feliz", reacoes=[R("vinte", acao="comemora")])],
    legendas=["Chute: R$ 150", "Errou por *R$* *1,27.*"]),
  CHAMADA],
 "legenda_post": "Faz o teste: sem olhar o preço, quanto custam essas 3 coisas do bebê? Chuta aqui nos comentários 👇\nNo grupo as 3 saíram por R$ 151,27. Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n#maternidade #enxovaldebebe #achadinhos #gravidez",
})

# ---------------------------------------------------------------- 7) 12/12 12:00 · A mala da maternidade (bomba)
regs.append({
 "id": "2026-12-12-lista-da-maternidade", "data_post": "2026-12-12T12:00:00-03:00", "historia_id": 7,
 "titulo": "A mala da maternidade", "marca_quem": "a grávida do 3º trimestre",
 "referencia": ref("nuncafacaisso3d", "Df2wV7Ulfzr", "2026-12-06-nuncafacaisso3d-Df2wV7Ulfzr.md"),
 "estrutura": "'primeira vez' (mala da maternidade) em escalada em cadeia: exagero, esquecimento, preço cheio; grupo no meio; final afetivo que fecha a lista",
 "ofertas": [of(BOMBA, "23:47")],
 "cenas": [
  L("sala", "Você já deixou o marido fazer a mala da maternidade?",
    [P("julia", "esq", "sorrindo", olha="dir"), P("pai", "dir", "feliz", reacoes=[R("mala", acao="comemora")])],
    legendas=["Você já deixou o *marido* fazer a *mala* *da* *maternidade?*"]),
  L("sala", "O marido da Júlia imprimiu uma lista da internet. Oitenta e sete itens. E marcou um por um, de caneta.",
    [P("pai", "esq", "feliz", reacoes=[R("itens", acao="aponta")])],
    legendas=["*87* itens."], selo={"texto": "87 itens", "na_palavra": "oitenta"}),
  L("sala", "Levou tudo: fralda, lenço, body, naninha. A mala não fechou.",
    [P("pai", "esq", "sorrindo", reacoes=[R("fechou", "surpresa", "suor", 1.5)])],
    produtos=[{"svg": "fralda", "x": 420, "y": 840, "tam": 160, "na_palavra": "fralda"},
              {"svg": "lenco", "x": 590, "y": 840, "tam": 160, "na_palavra": "lenço"},
              {"svg": "body", "x": 760, "y": 840, "tam": 160, "na_palavra": "body"},
              {"svg": "naninha", "x": 590, "y": 670, "tam": 160, "na_palavra": "naninha"}],
    carimbo={"texto": "ERRO Nº 1", "na_palavra": "fechou"}),
  L("sala", "Ele tirou metade. Junto, saiu a única coisa que ela tinha pedido: a bomba tira leite.",
    [P("pai", "esq", "neutra", reacoes=[R("bomba", "surpresa", "suor")]), P("julia", "dir", "desconfiada", reacoes=[R("pedido", "triste")])],
    produto={"svg": "bomba", "na_palavra": "bomba"}, carimbo={"texto": "ERRO Nº 2", "na_palavra": "leite"}),
  L("farmacia", "Ele correu na farmácia vinte e quatro horas. Cento e quinze e noventa e nove. Pagou sem olhar.",
    [P("pai", "esq", "neutra", entra="esq", reacoes=[R("pagou", "triste", "suor")])],
    legendas=["24 horas.", "R$ 115,99"], produto={"svg": "bomba"},
    etiquetas=[ET("dir", "FARMÁCIA", "R$ 115,99", "vermelho", "cento")], carimbo={"texto": "ERRO Nº 3", "na_palavra": "olhar"}),
  {"tipo": "celular", "membros": "Ana, Bia, Carla, Júlia, você", "hora": "23:48",
   "fala": "Enquanto isso, a Júlia olhava o grupo de achadinhos. A mesma bomba, por cinquenta e nove e noventa.",
   "legendas": ["de *R$* *115,99* por *R$* *59,90*"]},
  L("sala", "Cinquenta e seis reais de diferença. Ela não disse nada. Tinha coisa mais importante pra fazer.",
    [P("julia", "dir", "sorrindo", reacoes=[R("importante", "feliz")]), P("pai", "esq", "neutra", reacoes=[R("cinquenta", "surpresa", "suor", 1.6)])],
    legendas=["R$ *56* de diferença."], tremer="cinquenta",
    etiquetas=[ET("esq", "FARMÁCIA", "R$ 115,99", "vermelho", "cinquenta"), ET("dir", "GRUPO", "R$ 59,90", "verde", "cinquenta")]),
  L("quarto", "Dos oitenta e sete itens da lista, o bebê só quis um: colo.",
    [P("julia", "esq", "sorrindo", reacoes=[R("colo", "feliz")]), P("bebe", "dir", "feliz", reacoes=[R("colo", acao="acena")])],
    legendas=["Dos 87 itens, o bebê só quis um: *colo.*"]),
  CHAMADA],
 "legenda_post": "Você já deixou o marido fazer a mala da maternidade? 🧳😅\nA bomba tira leite tava por R$ 59,90 no grupo. Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n#maternidade #gravidez #malamaternidade #achadinhos",
})

# ---------------------------------------------------------------- 8) 12/12 17:30 · O presente igual (bomba)
regs.append({
 "id": "2026-12-12-presente-de-natal", "data_post": "2026-12-12T17:30:00-03:00", "historia_id": 17,
 "titulo": "O presente igual", "marca_quem": "quem ainda não comprou o presente de Natal",
 "referencia": ref("daumjeitoofc", "DgXaGhYCvFT", "2026-12-06-daumjeitoofc-DgXaGhYCvFT.md"),
 "estrutura": "mico com testemunha (quem já viu tudo) em escalada em cadeia; grupo no meio; final em que os dois fingem",
 "ofertas": [of(BOMBA, "14:20")],
 "cenas": [
  L("sala", "Você já pediu um presente de Natal e descobriu que ia ganhar pelo dobro do preço?",
    [P("julia", "esq", "sorrindo", olha="dir", reacoes=[R("dobro", "surpresa", forca=1.4)]), P("pai", "dir", "feliz")],
    legendas=["Você já pediu um presente de *Natal*", "e descobriu que ia ganhar pelo *dobro* do preço?"]),
  L("sala", "A Júlia pediu uma bomba tira leite. Elétrica, portátil e silenciosa. O marido anotou e saiu na mesma hora.",
    [P("julia", "dir", "feliz", reacoes=[R("bomba", acao="aponta")]), P("pai", "esq", "feliz", reacoes=[R("saiu", acao="anda")])],
    produto={"svg": "bomba", "na_palavra": "bomba"}),
  L("farmacia", "Comprou na primeira farmácia que viu. Cento e quinze e noventa e nove.",
    [P("pai", "esq", "neutra", entra="esq", reacoes=[R("noventa", "feliz", "comemora")])],
    legendas=["R$ 115,99"], produto={"svg": "bomba"},
    etiquetas=[ET("dir", "FARMÁCIA", "R$ 115,99", "vermelho", "cento")], carimbo={"texto": "ERRO Nº 1", "na_palavra": "noventa"}),
  L("sala", "Embrulhou, e escondeu a caixa atrás do sofá. Com o laço pra fora. A Júlia viu na hora.",
    [P("pai", "esq", "sorrindo", reacoes=[R("escondeu", acao="suor")]), P("julia", "dir", "desconfiada", reacoes=[R("viu", "surpresa", forca=1.4)])],
    produtos=[{"svg": "caixa", "x": 380, "y": 980, "tam": 220, "na_palavra": "caixa"}],
    carimbo={"texto": "ERRO Nº 2", "na_palavra": "hora"}),
  {"tipo": "celular", "membros": "Ana, Bia, Carla, Júlia, você", "hora": "14:21",
   "fala": "Só que ela já tinha visto no grupo de achadinhos: a mesma bomba, por cinquenta e nove e noventa. E já tinha comprado.",
   "legendas": ["de *R$* *115,99* por *R$* *59,90*"]},
  L("sala", "Cinquenta e seis reais de diferença. E agora, duas bombas iguais na mesma casa.",
    [P("julia", "dir", "desconfiada", reacoes=[R("duas", "surpresa")]), P("pai", "esq", "neutra", reacoes=[R("cinquenta", "surpresa", "suor", 1.6)])],
    legendas=["R$ *56* de diferença."], tremer="cinquenta",
    etiquetas=[ET("esq", "FARMÁCIA", "R$ 115,99", "vermelho", "cinquenta"), ET("dir", "GRUPO", "R$ 59,90", "verde", "cinquenta")]),
  L("sala", "Na noite de Natal, ele entregou o presente, todo orgulhoso. Ela abriu devagar.",
    [P("pai", "esq", "sorrindo", reacoes=[R("entregou", acao="aponta")]), P("julia", "dir", "neutra", reacoes=[R("abriu", "feliz")])],
    produto={"svg": "bomba", "na_palavra": "abriu"}),
  L("sala", "E os dois fizeram a melhor cara de surpresa do ano.",
    [P("pai", "esq", "surpresa", reacoes=[R("surpresa", "surpresa", forca=1.6)]), P("julia", "dir", "surpresa", reacoes=[R("surpresa", "surpresa", forca=1.6)])],
    legendas=["A melhor cara de *surpresa* do ano."]),
  CHAMADA],
 "legenda_post": "Você já descobriu que ia ganhar o presente de Natal pelo dobro do preço? 🎁😂\nA bomba tira leite tava por R$ 59,90 no grupo. Comenta GRUPO que eu te mando o link do Achadinhos 2R · Mamãe & Bebê 💗\n#natal #maternidade #amamentacao #achadinhos",
})

comum = {"status": "roteiro", "palavra_chave": "GRUPO", "narrador": "gancho em 2ª pessoa, depois 3ª pessoa em tom sério de documentário (o humor vem do contraste)",
         "regenerar": False, "erro": None}
for r in regs:
    for k, v in comum.items(): r.setdefault(k, v)
    r["gancho_tela"] = r["cenas"][0]["fala"]
    r["narracao"] = " ".join(c["fala"] for c in r["cenas"] if c.get("fala"))
    r["hashtags"] = [w for w in r["legenda_post"].split() if w.startswith("#")]
    quem = {"julia": "Júlia", "pai": "marido", "bebe": "bebê", "mari": "Mari"}
    ps = []
    for c in r["cenas"]:
        for p in c.get("personagens", []):
            q = quem[p if isinstance(p, str) else p["quem"]]
            if q not in ps: ps.append(q)
    r["personagens"] = ps
    W = gerar.tempos_estimados(r)
    r["duracao_estimada_s"] = round(W["duracao_s"] + 3.0, 1)
    print(f'{r["id"]}: {len(r["cenas"])} cenas, {len(r["narracao"].split())} palavras, ~{r["duracao_estimada_s"]} s')
    import io, contextlib
    err = io.StringIO()
    with contextlib.redirect_stderr(err):
        gerar.montar(r, W, W["duracao_s"] + 0.5)
    if err.getvalue().strip(): print("   ", err.getvalue().strip().replace("\n", "\n    "))
json.dump(regs, open(sys.argv[1] if len(sys.argv) > 1 else "roteiros.json", "w"), ensure_ascii=False, indent=1)
