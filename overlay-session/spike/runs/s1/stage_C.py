import json
from common import *
c=pd.read_csv('corrections.csv').set_index('lot')
B=pd.DataFrame(json.load(open('out/B.json'))['lots']).set_index('lot')[KS]
lots=[]
for l in B.index:
    r={'lot':int(l),**{k:float(B.loc[l,k]) for k in KS}}
    r.update({'raw'+k:float(B.loc[l,k]+c.loc[l,'c'+k]) for k in KS})
    lots.append(r)
json.dump({'stage':'C','lots':lots},open('out/C.json','w'),indent=1)
print(pd.DataFrame(lots).round(4).to_string())
# 일관성 확인: lot n의 cK == ref_lots rawK 평균 ?
R=pd.DataFrame(lots).set_index('lot')
for l in c.index:
    refs=[int(v) for v in c.loc[l,'ref_lots'].split()]
    if all(v in R.index for v in refs):
        print(l,float(np.abs(R.loc[refs,['raw'+k for k in KS]].mean().to_numpy()-c.loc[l,['c'+k for k in KS]].to_numpy(float)).max()))
