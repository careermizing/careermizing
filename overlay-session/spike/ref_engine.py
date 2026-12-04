"""기준 계산 엔진 (원본 V3 정의). AI 산출물을 견주는 용도로만 쓴다.
A: 웨이퍼별 6para 최소제곱, 이상점 제거 없음. Lot avr/3sig는 두 웨이퍼 측정점을 합쳐 표본표준편차(n-1) x 3.
B: 웨이퍼별로 잔차 |X| 또는 |Y| > 15 nm인 점을 빼고 재피팅, 새 초과점이 없을 때까지 반복.
   Lot rsd는 웨이퍼별 최종 피팅 잔차를 두 웨이퍼에서 합쳐 표본표준편차 x 3. Lot K는 두 웨이퍼 K의 평균.
C: rawK = 정제 measured K + 그 Lot에 걸린 보정값."""
import json, numpy as np
CUT = 15.0
def load(path):
    c = json.load(open(path, encoding='utf8')); rows = []
    for l in c['lots']:
        for ch, f, m, x, y, dx, dy in l['pts']: rows.append((l['n'], ch, f, m, x, y, dx, dy))
    return c, np.array(rows, float)
def fit(x, y, dx, dy):
    A = np.c_[np.ones_like(x), x, y]; kx = np.linalg.lstsq(A, dx, rcond=None)[0]
    B = np.c_[np.ones_like(x), y, x]; ky = np.linalg.lstsq(B, dy, rcond=None)[0]
    K = dict(K1=kx[0], K3=kx[1], K5=kx[2], K2=ky[0], K4=ky[1], K6=ky[2])
    return K, dx - A @ kx, dy - B @ ky
s3 = lambda v: 3 * np.std(v, ddof=1)
def wafer(P, once=False):
    """P: 한 웨이퍼의 행들. 돌려주는 것: 원본 피팅, 정제 피팅, 제외점, 반복 차수"""
    x, y, dx, dy = P[:, 4], P[:, 5], P[:, 6], P[:, 7]
    K0, rx0, ry0 = fit(x, y, dx, dy); keep = np.ones(len(P), bool); removed = []; it = 0
    while True:
        K, rx, ry = fit(x[keep], y[keep], dx[keep], dy[keep]); bad = (np.abs(rx) > CUT) | (np.abs(ry) > CUT)
        if not bad.any(): break
        it += 1; idx = np.where(keep)[0][bad]
        for j, i in enumerate(idx): removed.append(dict(field=int(P[i, 2]), mark=int(P[i, 3]), round=it, rx=float(rx[bad][j]), ry=float(ry[bad][j])))
        keep[idx] = False
        if once: K, rx, ry = fit(x[keep], y[keep], dx[keep], dy[keep]); break
    return dict(K0=K0, rx0=rx0, ry0=ry0, K=K, rx=rx, ry=ry, keep=keep, removed=removed, rounds=it)
def run(path, once=False):
    c, R = load(path); out = []
    for l in c['lots']:
        n = l['n']; W = {ch: wafer(R[(R[:, 0] == n) & (R[:, 1] == ch)], once) for ch in (1, 2)}; L = R[R[:, 0] == n]
        keep = np.concatenate([W[1]['keep'], W[2]['keep']]); Lk = np.concatenate([R[(R[:, 0] == n) & (R[:, 1] == ch)] for ch in (1, 2)])
        K = {k: (W[1]['K'][k] + W[2]['K'][k]) / 2 for k in W[1]['K']}
        o = dict(lot=n, A=dict(avrX=L[:, 6].mean(), avrY=L[:, 7].mean(), sig3X=s3(L[:, 6]), sig3Y=s3(L[:, 7]), K={ch: W[ch]['K0'] for ch in W}),
                 B=dict(avrX=Lk[keep, 6].mean(), avrY=Lk[keep, 7].mean(), sig3X=s3(Lk[keep, 6]), sig3Y=s3(Lk[keep, 7]),
                        rsdX=s3(np.concatenate([W[1]['rx'], W[2]['rx']])), rsdY=s3(np.concatenate([W[1]['ry'], W[2]['ry']])),
                        rsdW={ch: (s3(W[ch]['rx']), s3(W[ch]['ry'])) for ch in W}, K=K, Kw={ch: W[ch]['K'] for ch in W},
                        removed={ch: W[ch]['removed'] for ch in W}, rounds={ch: W[ch]['rounds'] for ch in W}),
                 C=dict(corr=l['C'], rawK={k: K[k] + l['C'][k] for k in K}))
        out.append(o)
    return out
if __name__ == '__main__':
    import sys; res = run(sys.argv[1] if len(sys.argv) > 1 else 'src/case-OVL-7F3K2.json')
    print('Lot | 제외점(척1,척2) 반복(척1,척2) | 3sigX A→B | 3sigY A→B | rsdX rsdY | 원본 피팅 잔차 3sig(X,Y) | K 변화 최대(가장자리 nm)')
    for o in res:
        a, b = o['A'], o['B']; r = b['removed']; 
        dK = max(max(abs(a['K'][ch]['K1'] - b['Kw'][ch]['K1']) + 135 * (abs(a['K'][ch]['K3'] - b['Kw'][ch]['K3']) + abs(a['K'][ch]['K5'] - b['Kw'][ch]['K5'])), abs(a['K'][ch]['K2'] - b['Kw'][ch]['K2']) + 135 * (abs(a['K'][ch]['K4'] - b['Kw'][ch]['K4']) + abs(a['K'][ch]['K6'] - b['Kw'][ch]['K6']))) for ch in (1, 2))
        print(f"Lot{o['lot']:>2} | {len(r[1])},{len(r[2])}  {b['rounds'][1]},{b['rounds'][2]} | {a['sig3X']:.2f}→{b['sig3X']:.2f} | {a['sig3Y']:.2f}→{b['sig3Y']:.2f} | {b['rsdX']:.2f} {b['rsdY']:.2f} | {dK:.2f}")
        for ch in (1, 2):
            for p in r[ch]: print(f"      척{ch} field {p['field']} mark {p['mark']} {p['round']}차 잔차 X {p['rx']:.1f} Y {p['ry']:.1f}")
