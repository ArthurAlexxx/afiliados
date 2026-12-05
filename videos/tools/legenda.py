import sys,re,subprocess,json
mp3=sys.argv[1]
S=[
 [("produto de bebê","PRODUTO DE <span class=\"k\">BEBÊ</span>"),("tá caro","TÁ <span class=\"k\">CARO?</span>")],
 [("fralda","<span class=\"k\">FRALDA</span>"),("shampoo","<span class=\"k\">SHAMPOO</span>"),("lencinho","<span class=\"k\">LENCINHO</span>")],
 [("tudo junto","TUDO JUNTO"),("quase trezentos reais","QUASE <span class=\"k\">R$ 300!</span>")],
 [("agora olha","AGORA OLHA"),("esse grupo","ESSE <span class=\"k\">GRUPO</span>")],
 [("fralda huggies","FRALDA <span class=\"k\">HUGGIES</span>"),("cento e doze unidades","<span class=\"k\">112</span> UNIDADES"),("vinte e seis por cento de desconto","<span class=\"k\">26%</span> DE DESCONTO")],
 [("shampoo johnsons","SHAMPOO <span class=\"k\">JOHNSON'S</span>"),("de setecentos e cinquenta ml","DE <span class=\"k\">750 ML</span>"),("pela metade do preço","PELA <span class=\"k\">METADE</span> DO PREÇO!")],
 [("e o lencinho huggies","E O <span class=\"k\">LENCINHO</span>"),("trinta e três por cento mais barato","<span class=\"k\">33%</span> MAIS BARATO")],
 [("só nesses três","SÓ NESSES TRÊS"),("quase cem reais","QUASE <span class=\"k\">R$ 100</span>"),("de economia","DE <span class=\"k\">ECONOMIA</span>")],
 [("quer fazer parte","QUER FAZER <span class=\"k\">PARTE?</span>")],
 [("entra no grupo","<span class=\"k\">ENTRA</span> NO GRUPO"),("é grátis","É <span class=\"k\">GRÁTIS!</span>")],
]
dur=float(subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",mp3],capture_output=True,text=True).stdout)
log=subprocess.run(["ffmpeg","-i",mp3,"-af","silencedetect=noise=-35dB:d=0.18","-f","null","-"],capture_output=True,text=True).stderr
st=[float(x) for x in re.findall(r"silence_start: ([\d.]+)",log)]; en=[float(x) for x in re.findall(r"silence_end: ([\d.]+)",log)]
# speech segments
segs=[];cur=0.0
for a,b in zip(st,en):
    if a>cur+0.05: segs.append([cur,a])
    cur=b
if dur>cur+0.05: segs.append([cur,dur])
print("segments",len(segs),[(round(a,2),round(b,2)) for a,b in segs],file=sys.stderr)
# merge segments to sentence count if more than needed: merge shortest gaps
while len(segs)>len(S):
    gaps=[segs[i+1][0]-segs[i][1] for i in range(len(segs)-1)]
    i=gaps.index(min(gaps)); segs[i]=[segs[i][0],segs[i+1][1]]; del segs[i+1]
assert len(segs)==len(S),len(segs)
caps=[];sent=[]
for (a,b),groups in zip(segs,S):
    tot=sum(len(g[0]) for g in groups); t=a; sent.append(round(a,2))
    for spoken,html in groups:
        d=(b-a)*len(spoken)/tot; caps.append([round(t,2),html]); t+=d
for i in range(len(caps)):
    caps[i].append(caps[i+1][0] if i+1<len(caps) else round(dur+0.5,2))
json.dump({"dur":dur,"sent":sent,"caps":[[c[0],c[2]] for c in caps]},open("/home/user/tools/timing.json","w"))
src=open(sys.argv[2]).read()
divs="\n".join(f'    <div id="cap{i}" class="cap">{c[1]}</div>' for i,c in enumerate(caps))
pops="\n".join(f'    pop("#cap{i}", {max(c[0]-0.05,0.02):.2f}, {c[2]:.2f});' for i,c in enumerate(caps))
src=re.sub(r'(data-height="1920">\n).*?(\n  </div>)',lambda m:m.group(1)+divs+m.group(2),src,flags=re.S)
src=re.sub(r'(    pop\("#cap0".*?\n)(?=\s*(?:window|</script>|tl\.))',pops+"\n",src,flags=re.S)
open(sys.argv[2],"w").write(src)
print(json.dumps({"dur":round(dur,2),"sent":sent,"caps":[(c[0],re.sub('<[^>]+>','',c[1])) for c in caps]},ensure_ascii=False))
