import json
from common import *
TH=15.0
d=load()
wafers=[];removed=[];kept=[]
for (l,c),g in d.groupby(['lot','chuck']):
    g=g.copy(); rnd=0
    while True:
        k=fit6(g); mx,my=model(g,k)
        g['rx']=g.dx_nm-mx; g['ry']=g.dy_nm-my
        bad=(g.rx.abs()>TH)|(g.ry.abs()>TH)
        if not bad.any(): break
        rnd+=1
        for _,r in g[bad].iterrows():
            removed.append({'lot':int(l),'chuck':int(c),'field':int(r.field),'mark':int(r.mark),'round':rnd})
        g=g[~bad].copy()
    wafers.append({'lot':int(l),'chuck':int(c),**k,'rsdX':float(3*g.rx.std(ddof=1)),'rsdY':float(3*g.ry.std(ddof=1)),'rounds':rnd})
    kept.append(g)
kept=pd.concat(kept)
kept.to_csv('B_kept.csv',index=False)
W=pd.DataFrame(wafers)
lots=[]
for l,g in kept.groupby('lot'):
    lk=W[W.lot==l][KS].mean()
    lots.append({'lot':int(l),'avrX':float(g.dx_nm.mean()),'avrY':float(g.dy_nm.mean()),
      'sig3X':float(3*g.dx_nm.std(ddof=1)),'sig3Y':float(3*g.dy_nm.std(ddof=1)),
      'rsdX':float(3*g.rx.std(ddof=1)),'rsdY':float(3*g.ry.std(ddof=1)),**{a:float(lk[a]) for a in KS}})
json.dump({'stage':'B','wafers':wafers,'removed':removed,'lots':lots},open('out/B.json','w'),indent=1)
pd.set_option('display.width',250)
print(W.round(4));print(pd.DataFrame(removed));print(pd.DataFrame(lots).round(4))
