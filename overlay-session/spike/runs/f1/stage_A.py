import json
import overlay as ov

df = ov.load_measurements()
print("rows", len(df), "NaN", int(df.isna().sum().sum()),
      "dup", int(df.duplicated(["lot", "chuck", "field", "mark"]).sum()))
print(df.groupby(["lot", "chuck"]).size().to_string())
k, ok, n = ov.self_test()
print("self-test points", n, "pass", ok, k)
assert ok
out = {"stage": "A", "test": k, "wafers": ov.fit_wafers(df), "lots": ov.lot_stats(df)}
json.dump(out, open("out/A.json", "w"), indent=1)
import pandas as pd
print(pd.DataFrame(out["wafers"]).to_string()); print(pd.DataFrame(out["lots"]).to_string())
