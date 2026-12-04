"""Overlay 분석 공통 함수 (단계 A에서 작성, 이후 단계에서 재사용)."""
import numpy as np
import pandas as pd


def load_measurements(path="measurements.csv"):
    return pd.read_csv(path)


def fit_linear(x, y, dx, dy):
    """dx = K1 + K3*x + K5*y, dy = K2 + K4*y + K6*x 를 X식/Y식 따로 최소제곱.
    x,y: mm, dx,dy: nm. 1 ppm*1 mm = 1 nm, 1 urad*1 mm = 1 nm 규약."""
    x = np.asarray(x, float); y = np.asarray(y, float)
    dx = np.asarray(dx, float); dy = np.asarray(dy, float)
    one = np.ones_like(x)
    (K1, K3, K5), *_ = np.linalg.lstsq(np.column_stack([one, x, y]), dx, rcond=None)
    (K2, K4, K6), *_ = np.linalg.lstsq(np.column_stack([one, y, x]), dy, rcond=None)
    return {"K1": float(K1), "K2": float(K2), "K3": float(K3),
            "K4": float(K4), "K5": float(K5), "K6": float(K6)}


def model(k, x, y):
    x = np.asarray(x, float); y = np.asarray(y, float)
    return (k["K1"] + k["K3"] * x + k["K5"] * y,
            k["K2"] + k["K4"] * y + k["K6"] * x)


def fit_wafers(df):
    """Lot·척(웨이퍼)별 K1~K6."""
    rows = []
    for (lot, chuck), g in df.groupby(["lot", "chuck"], sort=True):
        k = fit_linear(g.x_mm, g.y_mm, g.dx_nm, g.dy_nm)
        rows.append({"lot": int(lot), "chuck": int(chuck), **k})
    return rows


def lot_stats(df, dx_col="dx_nm", dy_col="dy_nm"):
    """Lot별(두 웨이퍼 합침) 평균, 3*표본표준편차(n-1)."""
    rows = []
    for lot, g in df.groupby("lot", sort=True):
        rows.append({"lot": int(lot),
                     "avrX": float(g[dx_col].mean()), "avrY": float(g[dy_col].mean()),
                     "sig3X": float(3 * g[dx_col].std(ddof=1)),
                     "sig3Y": float(3 * g[dy_col].std(ddof=1))})
    return rows


def synthetic_grid(radius=135.0, pitch=30.0):
    n = int(np.floor(radius / pitch))
    c = np.arange(-n, n + 1) * pitch
    X, Y = np.meshgrid(c, c)
    m = X**2 + Y**2 <= radius**2
    return X[m], Y[m]


def self_test():
    x, y = synthetic_grid()
    dx = 5 + 0.2 * x - 0.1 * y
    dy = -3 + 0.2 * y + 0.1 * x
    k = fit_linear(x, y, dx, dy)
    exp = {"K1": 5, "K2": -3, "K3": 0.2, "K4": 0.2, "K5": -0.1, "K6": 0.1}
    ok = all(abs(k[n] - exp[n]) < 1e-9 for n in exp)
    return k, ok, len(x)


# ---------- 단계 B: 잔차 기반 이상점 정제 ----------
def residuals(k, g):
    mx, my = model(k, g.x_mm, g.y_mm)
    return g.dx_nm.to_numpy(float) - mx, g.dy_nm.to_numpy(float) - my


def refine_wafer(g, limit=15.0):
    """한 웨이퍼: 피팅 -> |잔차X| 또는 |잔차Y| > limit 점 제외 -> 재피팅, 초과점 없을 때까지.
    반환: 최종 K, 남은 점 DataFrame(resX,resY 포함), 제외점 목록, 제거 차수 수(rounds), 피팅 횟수(fits)."""
    g = g.copy()
    removed, rnd, fits = [], 0, 0
    while True:
        k = fit_linear(g.x_mm, g.y_mm, g.dx_nm, g.dy_nm); fits += 1
        rx, ry = residuals(k, g)
        bad = (np.abs(rx) > limit) | (np.abs(ry) > limit)
        if not bad.any():
            break
        rnd += 1
        for (_, r), ex, ey in zip(g[bad].iterrows(), rx[bad], ry[bad]):
            removed.append({"lot": int(r.lot), "chuck": int(r.chuck), "field": int(r.field),
                            "mark": int(r.mark), "round": rnd, "resX": float(ex), "resY": float(ey),
                            "x_mm": float(r.x_mm), "y_mm": float(r.y_mm)})
        g = g[~bad]
    g["resX"], g["resY"] = rx, ry
    return k, g, removed, rnd, fits


def refine_all(df, limit=15.0):
    """웨이퍼(lot, chuck)별로 따로 정제. 반환: wafers, removed, lots, 남은 점 DataFrame."""
    wafers, removed, kept = [], [], []
    for (lot, chuck), g in df.groupby(["lot", "chuck"], sort=True):
        k, gk, rem, rnd, fits = refine_wafer(g, limit)
        wafers.append({"lot": int(lot), "chuck": int(chuck), **k,
                       "rsdX": float(3 * gk.resX.std(ddof=1)), "rsdY": float(3 * gk.resY.std(ddof=1)),
                       "rounds": rnd, "fits": fits, "n_kept": int(len(gk)), "n_removed": len(rem)})
        removed += rem
        kept.append(gk)
    kept = pd.concat(kept)
    wdf = pd.DataFrame(wafers)
    lots = []
    for s in lot_stats(kept):
        g = kept[kept.lot == s["lot"]]
        s["rsdX"] = float(3 * g.resX.std(ddof=1)); s["rsdY"] = float(3 * g.resY.std(ddof=1))
        w = wdf[wdf.lot == s["lot"]]
        for n in ["K1", "K2", "K3", "K4", "K5", "K6"]:
            s[n] = float(w[n].mean())
        lots.append(s)
    return wafers, removed, lots, kept
