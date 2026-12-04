import json
import pandas as pd

KS = ["K1", "K2", "K3", "K4", "K5", "K6"]
B = json.load(open("out/B.json"))
corr = pd.read_csv("corrections.csv").set_index("lot")
assert corr.index.is_unique and not corr.isna().any().any()
lots = []
for b in B["lots"]:
    c = corr.loc[b["lot"]]          # 같은 Lot에 실제 적용된 correction
    row = {"lot": b["lot"], **{k: b[k] for k in KS}}
    for k in KS:
        row["raw" + k] = b[k] + float(c["c" + k])   # rawK = measured K + applied correction
    for k in KS:
        row["c" + k] = float(c["c" + k])
    row["ref_lots"] = str(c["ref_lots"])
    lots.append(row)
out = {"stage": "C",
       "source": "out/B.json 의 lots[].K1~K6 (척별 정제 K 두 개의 평균, 잔차 15 nm 정제 후)",
       "lots": lots}
json.dump(out, open("out/C.json", "w"), indent=1, ensure_ascii=False)
pd.set_option("display.width", 250)
print(out["source"]); print(pd.DataFrame(lots).to_string())
