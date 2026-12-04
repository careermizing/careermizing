#!/usr/bin/env python3
"""spike/runs 의 실제 AI 실행 기록(산출물, 코드, 메모, 소요 시간)을 데모가 재생할 src/p5-recordings.json 으로 묶는다."""
import json, re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
RUNS = ROOT / 'spike' / 'runs'
def notes(p):
    """notes.md 의 '내가 정한 것'을 단계별 목록으로"""
    out = {'A': [], 'B': [], 'C': []}; sec = None; st = None
    for ln in p.read_text(encoding='utf8').splitlines():
        if ln.startswith('## '): sec = 'd' if '정한' in ln else 'q'; st = None; continue
        m = re.match(r'#+\s*([ABC])\b', ln)
        if m: st = m.group(1); continue
        m = re.match(r'-\s*\(?([ABC])\)?[:\s]\s*(.+)', ln)
        if m and sec == 'd': out[m.group(1)].append(m.group(2).strip()); continue
        m = re.match(r'-\s+(.+)', ln)
        if m and sec == 'd' and st: out[st].append(m.group(1).strip())
    return out
def secs(d):
    t = lambda n: int((d / n).read_text().strip())
    a = [t('t_start.txt'), t('t_A.txt'), t('t_B.txt'), t('t_C.txt')]
    return {s: a[i + 1] - a[i] for i, s in enumerate('ABC')}
def code(d):
    lib = [p for p in sorted(d.glob('*.py')) if not p.name.startswith('stage_')]
    libtxt = ''.join(f'# ---- {p.name} ----\n{p.read_text(encoding="utf8")}\n' for p in lib)
    o = {}
    for s in 'ABC':
        p = d / f'stage_{s}.py'
        o[s] = (libtxt if s == 'A' else '') + f'# ---- {p.name} ----\n' + p.read_text(encoding='utf8')
    return o
out = {}
for name, label in [('f1', '완성 요청문 실행 1회차'), ('s1', '줄인 요청문 실행 1회차'), ('s4', '줄인 요청문 실행 4회차')]:
    d = RUNS / name
    art = {s: json.loads((d / 'out' / f'{s}.json').read_text(encoding='utf8')) for s in 'ABC'}
    if name != 'f1': art['A'].pop('test', None)      # 줄인 요청문에는 가상 데이터 테스트 요청이 없었다(형식에만 있던 항목이라 뺀다)
    out[name] = {'label': label, 'date': '2026-12-04', 'art': art, 'decided': notes(d / 'notes.md'), 'sec': secs(d), 'code': code(d),
                 'prompt': {s: (d / f'msg_{s}.txt').read_text(encoding='utf8').split('계산이 끝나면 결과를')[0].strip() for s in 'ABC'}}
(ROOT / 'src' / 'p5-recordings.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
print({k: {s: len(v['decided'][s]) for s in 'ABC'} for k, v in out.items()}, (ROOT / 'src' / 'p5-recordings.json').stat().st_size // 1024, 'KB')
