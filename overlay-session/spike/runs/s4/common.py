"""공통 함수: 6para 피팅과 flyer(이상점) 제거.
모델(단위: K1,K2 = nm / K3..K6 = nm/mm = ppm, urad):
  dx = K1 + K3*x + K5*y
  dy = K2 + K4*y + K6*x
"""
import numpy as np
import pandas as pd

KS = ["K1", "K2", "K3", "K4", "K5", "K6"]
FLYER_NSIG = 6.0  # robust sigma(1.4826*MAD) 의 6배 초과 잔차를 flyer 로 본다


def fit6(g, xcol="dx_nm", ycol="dy_nm"):
    A = np.c_[np.ones(len(g)), g.x_mm.values, g.y_mm.values]
    bx = np.linalg.lstsq(A, g[xcol].values, rcond=None)[0]
    by = np.linalg.lstsq(A, g[ycol].values, rcond=None)[0]
    k = dict(K1=bx[0], K2=by[0], K3=bx[1], K4=by[2], K5=bx[2], K6=by[1])
    return {n: float(k[n]) for n in KS}


def model(k, x, y):
    return k["K1"] + k["K3"] * x + k["K5"] * y, k["K2"] + k["K4"] * y + k["K6"] * x


def flag_flyers(d, xcol="dx_nm", ycol="dy_nm"):
    """웨이퍼(lot,chuck)별 6para 잔차 기준 반복 제거. dx/dy 중 하나라도 걸리면 그 점 전체를 제외."""
    fly = pd.Series(False, index=d.index)
    for _, g in d.groupby(["lot", "chuck"]):
        keep = np.ones(len(g), bool)
        for _ in range(10):
            k = fit6(g[keep], xcol, ycol)
            mx, my = model(k, g.x_mm.values, g.y_mm.values)
            bad = np.zeros(len(g), bool)
            for r in (g[xcol].values - mx, g[ycol].values - my):
                rk = r[keep]
                s = 1.4826 * np.median(np.abs(rk - np.median(rk)))
                bad |= np.abs(r) > FLYER_NSIG * s
            if (keep == ~bad).all():
                break
            keep = ~bad
        fly.loc[g.index] = ~keep
    return fly


def load():
    d = pd.read_csv("measurements.csv")
    d["flyer"] = flag_flyers(d)
    return d
