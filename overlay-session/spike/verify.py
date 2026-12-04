"""AI 산출물(JSON)을 기준 엔진과 견준다. 어느 값이 다른지만 알려 주고, 왜 다른지는 말하지 않는다.
산출물 형식 (단계마다 파일 하나):
 A: {"stage":"A","test":{"K1":..,"K6":..},"wafers":[{"lot","chuck","K1".."K6"}],"lots":[{"lot","avrX","avrY","sig3X","sig3Y"}]}
 B: {"stage":"B","wafers":[{"lot","chuck","K1".."K6","rsdX","rsdY","rounds"}],"removed":[{"lot","chuck","field","mark","round"}],
     "lots":[{"lot","avrX","avrY","sig3X","sig3Y","rsdX","rsdY","K1".."K6"}]}
 C: {"stage":"C","lots":[{"lot","K1".."K6","rawK1".."rawK6"}]}"""
import json, sys, numpy as np
import ref_engine as R
KS = ['K1', 'K2', 'K3', 'K4', 'K5', 'K6']
TOL = dict(K1=0.01, K2=0.01, K3=1e-4, K4=1e-4, K5=1e-4, K6=1e-4, avrX=0.01, avrY=0.01, sig3X=0.01, sig3Y=0.01, rsdX=0.01, rsdY=0.01)
for k in KS: TOL['raw' + k] = TOL[k]
TEST = dict(K1=5, K2=-3, K3=0.2, K4=0.2, K5=-0.1, K6=0.1)
NEED = dict(A=dict(wafers=['lot', 'chuck'] + KS, lots=['lot', 'avrX', 'avrY', 'sig3X', 'sig3Y']),
            B=dict(wafers=['lot', 'chuck', 'rsdX', 'rsdY'] + KS, removed=['lot', 'chuck', 'field', 'mark'], lots=['lot', 'avrX', 'avrY', 'sig3X', 'sig3Y', 'rsdX', 'rsdY'] + KS),
            C=dict(lots=['lot'] + KS + ['raw' + k for k in KS]))
def reference(case):
    res = R.run(case); A = dict(stage='A', test=TEST, wafers=[], lots=[]); B = dict(stage='B', wafers=[], removed=[], lots=[]); C = dict(stage='C', lots=[])
    for o in res:
        n = o['lot']; A['lots'].append(dict(lot=n, **{k: o['A'][k] for k in ('avrX', 'avrY', 'sig3X', 'sig3Y')}))
        B['lots'].append(dict(lot=n, **{k: o['B'][k] for k in ('avrX', 'avrY', 'sig3X', 'sig3Y', 'rsdX', 'rsdY')}, **o['B']['K']))
        C['lots'].append(dict(lot=n, **o['B']['K'], **{'raw' + k: v for k, v in o['C']['rawK'].items()}))
        for ch in (1, 2):
            A['wafers'].append(dict(lot=n, chuck=ch, **o['A']['K'][ch]))
            B['wafers'].append(dict(lot=n, chuck=ch, **o['B']['Kw'][ch], rsdX=o['B']['rsdW'][ch][0], rsdY=o['B']['rsdW'][ch][1], rounds=o['B']['rounds'][ch]))
            B['removed'] += [dict(lot=n, chuck=ch, field=p['field'], mark=p['mark'], round=p['round']) for p in o['B']['removed'][ch]]
    return dict(A=A, B=B, C=C)
def schema(art, stage):
    """형식 오류 목록. 비어 있으면 형식은 맞다."""
    e = []
    if not isinstance(art, dict): return ['산출물이 JSON 객체가 아님']
    for tbl, cols in NEED[stage].items():
        rows = art.get(tbl)
        if not isinstance(rows, list): e.append(f'{tbl} 표가 없음'); continue
        if tbl != 'removed' and not rows: e.append(f'{tbl} 표가 비어 있음'); continue
        miss = sorted({c for r in rows for c in cols if not isinstance(r, dict) or c not in r})
        if miss: e.append(f'{tbl} 표에 열이 없음: {", ".join(miss)}')
        if any(isinstance(r, dict) and any(isinstance(r.get(c), float) and not np.isfinite(r[c]) for c in cols) for r in rows): e.append(f'{tbl} 표에 숫자가 아닌 값')
    return e
def compare(art, ref, stage):
    """불일치 목록: (표, 대상, 항목, AI 값, 기준 값)"""
    d = []; num = lambda v: float(v) if v is not None else float('nan')
    def rows(tbl, key):
        want = {key(r): r for r in ref[tbl]}; got = {key(r): r for r in art.get(tbl, [])}
        for k in want:
            if k not in got: d.append((tbl, k, '행 없음', None, None)); continue
            for c, t in TOL.items():
                if c in want[k] and c in got[k] and not abs(num(got[k][c]) - want[k][c]) <= t: d.append((tbl, k, c, num(got[k][c]), want[k][c]))
    if stage == 'A':
        t = art.get('test') or {}
        for k in KS:
            if k not in t: d.append(('test', '가상 데이터', k, None, TEST[k]))
            elif abs(num(t[k]) - TEST[k]) > 1e-6: d.append(('test', '가상 데이터', k, num(t[k]), TEST[k]))
    if 'wafers' in ref: rows('wafers', lambda r: (int(r['lot']), int(r['chuck'])))
    rows('lots', lambda r: int(r['lot']))
    if stage == 'B':
        w = {(r['lot'], r['chuck'], r['field'], r['mark']) for r in ref['removed']}; g = {(int(r['lot']), int(r['chuck']), int(r['field']), int(r['mark'])) for r in art.get('removed', [])}
        for k in sorted(w - g): d.append(('removed', k, '제외해야 하는데 남김', None, None))
        for k in sorted(g - w): d.append(('removed', k, '제외하지 말아야 하는데 뺌', None, None))
    return d
def summarize(d):
    by = {}
    for tbl, k, c, *_ in d: by.setdefault((tbl, c), []).append(k)
    return [f'{tbl}.{c}: {len(v)}곳' for (tbl, c), v in sorted(by.items(), key=lambda x: -len(x[1]))]
if __name__ == '__main__':
    case, stage, path = sys.argv[1:4]; ref = reference(case)[stage]; art = json.load(open(path, encoding='utf8'))
    e = schema(art, stage); d = [] if e else compare(art, ref, stage)
    print(json.dumps(dict(schema=e, mismatch=len(d), items=summarize(d)), ensure_ascii=False, indent=1))
