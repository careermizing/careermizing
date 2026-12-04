import sys, json, os
sys.path.insert(0, 'spike')
import verify
R = os.path.dirname(os.path.abspath(__file__))
ref = verify.reference('src/case-OVL-7F3K2.json')
for run in sys.argv[1:]:
    d = os.path.join(R, run)
    def t(n):
        try: return int(open(os.path.join(d, n)).read().strip())
        except Exception: return None
    ts = [t('t_start.txt'), t('t_A.txt'), t('t_B.txt'), t('t_C.txt')]
    dur = [(b - a) if a and b else None for a, b in zip(ts, ts[1:])]
    print('==', run, 'sec A/B/C', dur)
    for st in 'ABC':
        p = os.path.join(d, 'out', st + '.json')
        if not os.path.exists(p):
            print('  ', st, 'NO FILE'); continue
        try: art = json.load(open(p))
        except Exception as e:
            print('  ', st, 'BAD JSON', e); continue
        se = verify.schema(art, st)
        if se:
            print('  ', st, 'SCHEMA', len(se), se[:4]); continue
        mm = verify.compare(art, ref[st], st)
        if not mm: print('  ', st, 'OK')
        else:
            kinds = {}
            for m in mm: kinds.setdefault((m[0], m[2]), []).append(m)
            print('  ', st, 'MISMATCH', len(mm), {k: len(v) for k, v in kinds.items()})
            for m in mm[:3]: print('      ', m)
