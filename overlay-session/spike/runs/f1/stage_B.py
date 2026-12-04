import json
import pandas as pd
import overlay as ov

df = ov.load_measurements()
wafers, removed, lots, kept = ov.refine_all(df, 15.0)
json.dump({"stage": "B", "wafers": wafers, "removed": removed, "lots": lots},
          open("out/B.json", "w"), indent=1)
kept.to_csv("out/B_kept_points.csv", index=False)
A = json.load(open("out/A.json"))
wa = pd.DataFrame(A["wafers"]).set_index(["lot", "chuck"]).add_suffix("_A")
wb = pd.DataFrame(wafers).set_index(["lot", "chuck"]).add_suffix("_B")
cw = wa.join(wb); cw.to_csv("out/B_compare_wafers.csv")
la = pd.DataFrame(A["lots"]).set_index("lot").add_suffix("_A")
lb = pd.DataFrame(lots).set_index("lot").add_suffix("_B")
cl = la.join(lb); cl.to_csv("out/B_compare_lots.csv")
pd.set_option("display.width", 250)
print("removed", len(removed)); print(pd.DataFrame(removed).to_string())
print(cw.to_string()); print(cl.to_string())
