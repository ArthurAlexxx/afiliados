import numpy as np, wave, sys
SR=44100; import json; DUR=float(sys.argv[2]); ST=json.loads(sys.argv[3]); TP=json.loads(sys.argv[4])
rng=np.random.default_rng(7)
out=np.zeros(int(SR*DUR))
def put(sig,t,g=1.0):
    i=int(t*SR)
    if i<0: sig=sig[-i:]; i=0  # efeito que começaria antes do 0 (ex.: zoom no 1º quadro): corta o começo
    n=min(len(sig),len(out)-i)
    if n>0: out[i:i+n]+=sig[:n]*g
def env(n,a=0.003,d=0.15):
    t=np.arange(n)/SR; return np.minimum(t/a,1)*np.exp(-t/d)
def pop(f0=500,f1=1100,L=0.09):
    n=int(L*SR); t=np.arange(n)/SR; f=np.linspace(f0,f1,n); ph=2*np.pi*np.cumsum(f)/SR
    return np.sin(ph)*env(n,0.002,0.03)
def ding(f=1318.5,L=0.6):
    n=int(L*SR); t=np.arange(n)/SR
    s=np.sin(2*np.pi*f*t)+0.4*np.sin(2*np.pi*f*2.01*t)+0.2*np.sin(2*np.pi*f*3.0*t)
    return s*env(n,0.002,0.18)*0.5
def thud(L=0.35):
    n=int(L*SR); t=np.arange(n)/SR
    body=np.sin(2*np.pi*(90*np.exp(-t*8)+45)*t)*np.exp(-t/0.09)
    nz=rng.standard_normal(n); nz=np.convolve(nz,np.ones(30)/30,'same')*np.exp(-t/0.03)
    return body*0.9+nz*0.8
def whoosh(L=0.45,up=True):
    n=int(L*SR); t=np.arange(n)/SR; nz=rng.standard_normal(n)
    k=np.linspace(60,8,n) if up else np.linspace(8,60,n)
    y=np.zeros(n); acc=0
    for i in range(n): 
        a=1/k[i]; acc=acc+(nz[i]-acc)*a; y[i]=acc
    e=np.sin(np.pi*np.linspace(0,1,n))**2
    return y*e*2.2
def tick():
    n=int(0.03*SR); t=np.arange(n)/SR; return np.sin(2*np.pi*2400*t)*np.exp(-t/0.006)*0.35
def click(): return pop(1400,700,0.05)*0.8
def pluck(f,L=1.2,g=1.0):
    n=int(L*SR); p=int(SR/f); buf=rng.uniform(-1,1,p); y=np.zeros(n)
    for i in range(n):
        y[i]=buf[i%p]; buf[i%p]=0.5*(buf[i%p]+buf[(i+1)%p])*0.996
    return y*g

P=put
EV=json.loads(sys.argv[5]) if len(sys.argv)>5 else []
for t,k in EV:
    if k=="ding_baixo": P(ding(880),t,0.3)
    elif k=="ding_alto": P(ding(1567.98),t,0.35)
    elif k=="thud": P(thud(),t,0.6)
    elif k=="pop": P(pop(600,1300,0.08),t,0.3)
    elif k=="tique": P(tick(),t,0.25)
    elif k=="zoom": P(whoosh(0.22),t-0.08,0.22)
    elif k=="passos":
        for n in range(3): P(tick(),t+n*0.16,0.2)
for k,(t,tp) in enumerate(zip(ST,TP)):
    if k==0: P(pop(500,1100,0.09),0.4,0.3); continue
    if tp=="lugar": P(whoosh(0.45),t-0.3,0.4)
    else: P(whoosh(0.55),t-0.45,0.45)
    if tp=="celular":
        for d in (0.25,1.1,1.95): P(pop(380,900,0.1),t+d,0.35); P(ding(1318.5),t+d+0.05,0.15)
    if tp=="placar":
        for n in range(16): P(tick(),t+0.2+n*0.085,0.28)
        for n in range(5): P(pop(1200,1800,0.05),t+0.6+n*0.14,0.3)
        P(ding(),t+1.6,0.4)
    if tp=="chamada":
        P(pop(),t+0.3,0.4)
        for n in range(5): P(tick(),t+0.75+n*0.12,0.45)
        P(click(),t+1.5,0.6); P(ding(),t+1.6,0.3)
out=np.tanh(out*1.2)*0.6
pcm=(out*32767).astype('<i2')
w=wave.open(sys.argv[1],'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes()); w.close()
