import numpy as np, wave, sys
SR=44100; DUR=28.5
rng=np.random.default_rng(7)
out=np.zeros(int(SR*DUR))
def put(sig,t,g=1.0):
    i=int(t*SR); n=min(len(sig),len(out)-i); out[i:i+n]+=sig[:n]*g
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
for i in range(21): P(tick(),0.35+i*0.045,0.35)          # digitando busca
P(click(),1.8,0.7)
P(whoosh(0.5),2.15,0.35)                                  # barra vira card
P(pop(),2.6,0.4)
P(whoosh(0.35,False),3.2,0.25); P(whoosh(0.35,False),3.45,0.25)
P(thud(),4.2,0.7)                                         # carimbo
P(whoosh(0.55),4.7,0.4)                                   # circulo escuro
for i in range(3): P(pop(300+i*80,700+i*80,0.1),5.3+i*0.12,0.3)
for i in range(13): P(tick(),5.5+i*0.1,0.3)               # contador
P(ding(),6.82,0.35)
P(whoosh(0.4),7.45,0.3); P(whoosh(0.5,False),7.55,0.3)
P(pop(380,900,0.12),7.95,0.45); P(pop(600,1200,0.08),8.3,0.35)
for i in range(4): P(pop(500+i*90,1100+i*90,0.07),8.7+i*0.32,0.35); P(tick(),8.88+i*0.32,0.4)
P(pop(700,300,0.12),9.0,0.4)                              # take da cara preocupada
for t in (10.6,10.8,11.0): P(thud(0.25),t,0.35)           # flash tonal
P(whoosh(0.5,False),11.45,0.35); P(pop(380,900,0.12),12.3,0.4)
for i,t in enumerate((12.9,13.25,13.6)): P(ding(1318.5*(1+i*0.12)),t,0.25)
P(whoosh(0.7),14.4,0.4)                                   # mergulho
for t in (15.3,17.4,19.1,20.8,22.4): P(whoosh(0.45),t,0.25)
for a,b in ((16.0,16.8),(17.95,18.65),(19.7,20.4),(21.3,22.2)):
    t=a
    while t<b: P(tick(),t,0.22); t+=0.08
for t in (16.75,18.6,20.35): P(pop(600,1400,0.08),t,0.4)
P(ding(1567.98),22.15,0.3)
P(pop(),22.9,0.35)
for i in range(12): P(tick(),23.35+i*0.06,0.35)
P(click(),24.38,0.7); P(whoosh(0.4,False),24.5,0.3)
P(whoosh(0.45),25.15,0.3); P(pop(380,900,0.12),25.25,0.4)
P(click(),26.55,0.8)
for i in range(3): P(pop(700,1300,0.07),26.65+i*0.12,0.3)
out=np.tanh(out*1.2)*0.6
pcm=(out*32767).astype('<i2')
w=wave.open(sys.argv[1],'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes()); w.close()
