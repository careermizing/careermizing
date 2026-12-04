"""검증기 점검: 흔한 계산 실수를 일부러 넣은 산출물을 만들어, 검증기가 잡는지 본다."""
import copy, numpy as np
import ref_engine as R, verify as V
CASE = 'src/case-OVL-7F3K2.json'
ref = V.reference(CASE)
def variant(name):
    o = copy.deepcopy(ref); c, rows = R.load(CASE)
    if name == 'n으로 나눔':
        res = R.run(CASE)
        for i, L in enumerate(c['lots']):
            P = rows[rows[:, 0] == L['n']]; f = np.sqrt((len(P) - 1) / len(P))
            for k in ('sig3X', 'sig3Y'): o['A']['lots'][i][k] *= f
    if name == 'K5 부호 반대':
        for st in 'ABC':
            for t in ('wafers', 'lots'):
                for r in o[st].get(t, []):
                    if 'K5' in r: r['K5'] = -r['K5']
        o['A']['test']['K5'] = 0.1
        for r in o['C']['lots']: r['rawK5'] = r['K5'] + c['lots'][r['lot'] - 1]['C']['K5']
    if name == '보정값을 뺌':
        for r in o['C']['lots']:
            for k in V.KS: r['raw' + k] = r[k] - c['lots'][r['lot'] - 1]['C'][k]
    if name == '보정 이력을 한 Lot 밀려 연결':
        for r in o['C']['lots']:
            for k in V.KS: r['raw' + k] = r[k] + c['lots'][max(0, r['lot'] - 2)]['C'][k]
    if name == '두 척을 합쳐 피팅':
        for st in 'AB':
            for r in o[st]['wafers']:
                P = rows[rows[:, 0] == r['lot']]; K, _, _ = R.fit(P[:, 4], P[:, 5], P[:, 6], P[:, 7]); r.update(K)
    if name == 'A에서 이상점을 미리 뺌':
        o['A'] = dict(stage='A', test=o['A']['test'], wafers=[{k: r[k] for k in ['lot', 'chuck'] + V.KS} for r in o['B']['wafers']], lots=[{k: r[k] for k in ['lot', 'avrX', 'avrY', 'sig3X', 'sig3Y']} for r in o['B']['lots']])
    if name == '이상점을 한 번만 제거':
        res = R.run(CASE, once=True); x = V.reference.__wrapped__(res) if hasattr(V.reference, '__wrapped__') else None
        import json, tempfile
        o['B']['wafers'] = [dict(lot=q['lot'], chuck=ch, **q['B']['Kw'][ch], rsdX=q['B']['rsdW'][ch][0], rsdY=q['B']['rsdW'][ch][1]) for q in res for ch in (1, 2)]
        o['B']['lots'] = [dict(lot=q['lot'], **{k: q['B'][k] for k in ('avrX', 'avrY', 'sig3X', 'sig3Y', 'rsdX', 'rsdY')}, **q['B']['K']) for q in res]
    if name == '잔차가 아니라 측정값 15 nm로 제거':
        for i, L in enumerate(c['lots']):
            P = rows[rows[:, 0] == L['n']]; keep = (np.abs(P[:, 6]) <= 15) & (np.abs(P[:, 7]) <= 15)
            o['B']['removed'] = [r for r in o['B']['removed'] if r['lot'] != L['n']] + [dict(lot=L['n'], chuck=int(p[1]), field=int(p[2]), mark=int(p[3]), round=1) for p in P[~keep]]
            if keep.sum() > 3: o['B']['lots'][i]['sig3X'] = R.s3(P[keep, 6]); o['B']['lots'][i]['sig3Y'] = R.s3(P[keep, 7])
    if name == 'Lot rsd를 두 웨이퍼 rsd의 평균으로':
        w = {(r['lot'], r['chuck']): r for r in o['B']['wafers']}
        for r in o['B']['lots']: r['rsdX'] = (w[(r['lot'], 1)]['rsdX'] + w[(r['lot'], 2)]['rsdX']) / 2; r['rsdY'] = (w[(r['lot'], 1)]['rsdY'] + w[(r['lot'], 2)]['rsdY']) / 2
    if name == '열 이름 누락(rsd)':
        for r in o['B']['lots']: r.pop('rsdX')
    return o
print(f"{'넣은 실수':<28} | 잡은 단계와 불일치 수 | 가장 많이 걸린 항목")
for n in ['(실수 없음)', 'n으로 나눔', 'K5 부호 반대', '두 척을 합쳐 피팅', 'A에서 이상점을 미리 뺌', '이상점을 한 번만 제거', '잔차가 아니라 측정값 15 nm로 제거', 'Lot rsd를 두 웨이퍼 rsd의 평균으로', '보정값을 뺌', '보정 이력을 한 Lot 밀려 연결', '열 이름 누락(rsd)']:
    o = variant(n); out = []; top = ''
    for st in 'ABC':
        e = V.schema(o[st], st); d = [] if e else V.compare(o[st], ref[st], st)
        if e: out.append(f'{st}: 형식 오류'); top = top or e[0]
        elif d: out.append(f'{st}: {len(d)}'); top = top or V.summarize(d)[0]
    print(f"{n:<28} | {', '.join(out) or '못 잡음'} | {top}")
