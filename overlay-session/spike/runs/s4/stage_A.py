import json
import numpy as np
from common import load, fit6, KS

d = load()
print("flyer 제외 점수:", int(d.flyer.sum()), "/", len(d))
print(d[d.flyer].to_string())
c = d[~d.flyer]

wafers = []
for (lot, chuck), g in c.groupby(["lot", "chuck"]):
    wafers.append({"lot": int(lot), "chuck": int(chuck), **fit6(g)})
lots = []
for lot, g in c.groupby("lot"):
    lots.append({"lot": int(lot),
                 "avrX": float(g.dx_nm.mean()), "avrY": float(g.dy_nm.mean()),
                 "sig3X": float(3 * g.dx_nm.std(ddof=1)), "sig3Y": float(3 * g.dy_nm.std(ddof=1))})
out = {"stage": "A", "test": fit6(c), "wafers": wafers, "lots": lots}
json.dump(out, open("out/A.json", "w"), indent=1)
import pandas as pd
pd.set_option("display.width", 200)
print(pd.DataFrame(wafers).round(4).to_string()); print(pd.DataFrame(lots).round(3).to_string()); print(out["test"])
