import json
from common import *
d=load()
wafers=[{'lot':int(l),'chuck':int(c),**fit6(g)} for (l,c),g in d.groupby(['lot','chuck'])]
lots=[{'lot':int(l),'avrX':float(g.dx_nm.mean()),'avrY':float(g.dy_nm.mean()),
       'sig3X':float(3*g.dx_nm.std(ddof=1)),'sig3Y':float(3*g.dy_nm.std(ddof=1))} for l,g in d.groupby('lot')]
out={'stage':'A','test':fit6(d),'wafers':wafers,'lots':lots}
json.dump(out,open('out/A.json','w'),indent=1)
print(json.dumps(out['test']));print(pd.DataFrame(lots))
