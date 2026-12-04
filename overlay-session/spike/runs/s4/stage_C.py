"""C: 보정 이력으로 Lot별 rawK.
rawK = K + cK  (K: B단계 flyer 제거 후 척별 6para의 Lot 평균)
검증: lot>=4 에서 cK(lot) == mean(rawK(ref_lots)) 가 반올림 오차(1e-6) 수준으로 성립하는지 확인.
"""
import json
import numpy as np
import pandas as pd
from common import KS

B = json.load(open("out/B.json"))
K = pd.DataFrame(B["wafers"]).groupby("lot")[KS].mean()
c = pd.read_csv("corrections.csv").set_index("lot")
C = c[["c" + k for k in KS]].copy()
C.columns = KS
raw = K + C

worst = 0.0
for lot in c.index:
    refs = [int(v) for v in c.loc[lot, "ref_lots"].split()]
    if all(r in raw.index for r in refs):
        worst = max(worst, float((C.loc[lot] - raw.loc[refs].mean()).abs().max()))
print("검증 max|cK - mean(rawK(ref))| =", worst)

lots = [{"lot": int(l), **{k: float(K.loc[l, k]) for k in KS}, **{"raw" + k: float(raw.loc[l, k]) for k in KS}}
        for l in K.index]
json.dump({"stage": "C", "lots": lots}, open("out/C.json", "w"), indent=1)
pd.set_option("display.width", 250)
print(pd.DataFrame(lots).round(4).to_string())
