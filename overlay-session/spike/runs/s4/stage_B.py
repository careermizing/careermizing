"""B: 15 nm 기준 반복 제거 후 재피팅 + rsd.
- 원본 전체 점에서 시작 (A에서 쓴 MAD 기준 제거는 쓰지 않고, 수강생이 준 15 nm 기준으로 대체)
- 웨이퍼별 6para 피팅 -> |잔차X|>15 또는 |잔차Y|>15 인 점 모두 제거 -> 재피팅, 제거할 점이 없을 때까지 반복
"""
import json
import numpy as np
import pandas as pd
from common import fit6, model, KS

THR = 15.0


def resid(g, k, xcol="dx_nm", ycol="dy_nm"):
    mx, my = model(k, g.x_mm.values, g.y_mm.values)
    return g[xcol].values - mx, g[ycol].values - my


def rsd(r):
    return float(3 * np.std(r, ddof=1))


def clean(d, xcol="dx_nm", ycol="dy_nm"):
    """반환: keep(bool Series), removed 목록, 웨이퍼별 rounds"""
    keep = pd.Series(True, index=d.index)
    removed, rounds = [], {}
    for (lot, chuck), g in d.groupby(["lot", "chuck"]):
        k_ = np.ones(len(g), bool)
        rnd = 0
        while True:
            k = fit6(g[k_], xcol, ycol)
            rx, ry = resid(g, k, xcol, ycol)
            bad = k_ & ((np.abs(rx) > THR) | (np.abs(ry) > THR))
            if not bad.any():
                break
            rnd += 1
            for _, row in g[bad].iterrows():
                removed.append({"lot": int(lot), "chuck": int(chuck), "field": int(row.field),
                                "mark": int(row.mark), "round": rnd})
            k_ &= ~bad
        rounds[(lot, chuck)] = rnd
        keep.loc[g.index] = k_
    return keep, removed, rounds


def summarize(c, rounds, xcol="dx_nm", ycol="dy_nm"):
    wafers, lots = [], []
    for (lot, chuck), g in c.groupby(["lot", "chuck"]):
        k = fit6(g, xcol, ycol)
        rx, ry = resid(g, k, xcol, ycol)
        wafers.append({"lot": int(lot), "chuck": int(chuck), **k, "rsdX": rsd(rx), "rsdY": rsd(ry),
                       "rounds": int(rounds[(lot, chuck)])})
    for lot, g in c.groupby("lot"):
        k = fit6(g, xcol, ycol)  # Lot 단위(두 척 합쳐) 피팅
        rx, ry = resid(g, k, xcol, ycol)
        lots.append({"lot": int(lot), "avrX": float(g[xcol].mean()), "avrY": float(g[ycol].mean()),
                     "sig3X": float(3 * g[xcol].std(ddof=1)), "sig3Y": float(3 * g[ycol].std(ddof=1)),
                     "rsdX": rsd(rx), "rsdY": rsd(ry), **k})
    return wafers, lots


if __name__ == "__main__":
    d = pd.read_csv("measurements.csv")
    keep, removed, rounds = clean(d)
    wafers, lots = summarize(d[keep], rounds)
    json.dump({"stage": "B", "wafers": wafers, "removed": removed, "lots": lots}, open("out/B.json", "w"), indent=1)
    pd.set_option("display.width", 250)
    print(len(removed)); print(pd.DataFrame(removed).to_string())
    print(pd.DataFrame(wafers).round(4).to_string()); print(pd.DataFrame(lots).round(4).to_string())
