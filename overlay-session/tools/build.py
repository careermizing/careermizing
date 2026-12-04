#!/usr/bin/env python3
"""v4 원본(Part 0~4, 디자인, 패널)을 그대로 두고 Part 5~8과 AI 패널만 새로 끼워 한 파일로 조립한다.
   python3 tools/build.py  ->  dist/overlay-session-v5.html"""
import re, json, pathlib, sys, os

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, DIST = ROOT / 'src', ROOT / 'dist'
rd = lambda p: (SRC / p).read_text(encoding='utf8')
html = rd('v4-original.html')


def must(cond, msg):
    if not cond:
        sys.exit('build: ' + msg)


def sub1(s, old, new, what):
    must(s.count(old) == 1, f'{what}: 기대 1곳, 실제 {s.count(old)}곳')
    return s.replace(old, new)


def section(s, sid):
    m = re.search(r'<section class="st" id="%s".*?</section>' % re.escape(sid), s, re.S)
    must(m, f'section {sid} 없음')
    return m.group(0)


def inner(sec):
    return re.search(r'<div class="v3-body">(.*)</div>\s*</section>', sec, re.S).group(1)


# ---- 1. v4에서 그대로 가져올 본문 (전문가가 쓴 개념 설명) ----
keep = {sid: inner(section(html, sid)) for sid in ['s-7-1', 's-7-2', 's-7-3', 's-8-1', 's-8-4']}

# 그대로 가져오되, 외부 AI와 파일 내려받기를 전제로 한 문장만 고친다
def keep_sub(sid, old, new):
    must(keep[sid].count(old) == 1, f'KEEP {sid}: 기대 1곳, 실제 {keep[sid].count(old)}곳 ({old[:20]})')
    keep[sid] = keep[sid].replace(old, new)

m73 = re.search(r'  <div class="panel">\s*<b>학습 CSV</b>.*?</div>\s*<p class="status" id="b-dlstatus" aria-live="polite"></p>\s*</div>\n', keep['s-7-3'], re.S)
must(m73, 's-7-3 학습 CSV 패널 없음')
keep['s-7-3'] = keep['s-7-3'][:m73.start()] + keep['s-7-3'][m73.end():]
keep_sub('s-7-3', "<td>10 Lot, 웨이퍼 20장</td><td>아래 학습 CSV</td>", "<td>10 Lot, 웨이퍼 20장</td><td>AI가 학습 점수 계산에 씁니다</td>")
keep_sub('s-7-3', "<td>40 Lot, 웨이퍼 80장</td><td>아래 학습 CSV</td>", "<td>40 Lot, 웨이퍼 80장</td><td>AI가 학습 점수 계산에 씁니다</td>")
keep_sub('s-7-3', "<td>아래 '검증하기' (3회)</td>", "<td>STEP 7-5의 검증하기 (3회)</td>")
keep_sub('s-7-3', "<th>어디에</th>", "<th>어디에 쓰나</th>")
keep_sub('s-7-3', "<td>내 실습 데이터(위에서 분석한 10 Lot)</td>", "<td>내 사건 데이터(PART 6에서 분석한 10 Lot)</td>")
keep_sub('s-7-3', "<td>모든 학생에게 같은 고정 데이터. 같은 레이어의 다른 기간으로, 이벤트가 더 드문드문 섞여 있습니다.</td>", "<td>고정 데이터. 같은 레이어의 다른 기간으로, 이벤트가 더 드문드문 섞여 있습니다.</td>")
keep_sub('s-7-1', "이번 AI 과제입니다.</b> 보정 모델의 설정값을 베이지안 최적화로 찾습니다.", "이번 AI 과제입니다.</b> 보정 모델의 설정값을 실험으로 찾습니다.")
keep_sub('s-8-4', "AI가 보정 전 오차를 보정값을 빼서 구한 것을 페이지 대조로 찾아 고쳤다", "AI가 보정 전 오차를 보정값을 빼서 구한 것을 답을 아는 예제로 찾아 고쳤다")
keep_sub('s-8-4', "STEP 5-6에 적은 내용이 그대로 재료가 됩니다.", "PART 5의 실행과 확인 기록이 그대로 재료가 됩니다.")

# ---- 2. 옛 Part 5~8 섹션을 새 섹션으로 교체 ----
a = html.index('<section class="st" id="s-5-1"')
b = html.index('<section class="st st-ax" id="s-gloss"')
parts = ''.join(rd(f'parts/{p}.html') for p in ['p5', 'p6', 'p7', 'p8'])
for sid, body in keep.items():
    parts = parts.replace('<!--KEEP:%s-->' % sid, body)
must('<!--KEEP:' not in parts, 'KEEP 자리표시가 남음')
html = html[:a] + parts + html[b:]

# ---- 3. 옛 Part 5~8 스크립트 제거 ----
m = re.search(r"<script>\s*\(function \(\) \{\s*'use strict';\s*const \$ = id => document\.getElementById\(id\);\s*const O = window\.OVLCORE, E = window\.OVL, TEACHER.*?</script>\s*", html, re.S)
must(m, '옛 실습 스크립트를 찾지 못함')
html = html[:m.start()] + html[m.end():]

# ---- 4. 목차/잠금 스크립트 고치기 ----
html = sub1(html, "const loaded = () => { const b = document.getElementById('p2-body'); return !!b && !b.hidden; };",
            "const loaded = id => !!(window.V5 && V5.gateOpen && V5.gateOpen(id));", 'loaded')
html = sub1(html, "b.classList.toggle('lk', s.dataset.need === 'data' && !loaded());", "b.classList.toggle('lk', s.dataset.need === 'data' && !loaded(s.id));", '목차 잠금 표시')
html = sub1(html, "    const ok = loaded(), body = s.querySelector('.v3-body');\n    s.querySelector('.v3-lock').hidden = ok; if (body) body.hidden = !ok;",
            "    const g = window.V5 && V5.gateInfo ? V5.gateInfo(s.id) : null, ok = !g, body = s.querySelector('.v3-body'), lk = s.querySelector('.v3-lock');\n    if (g) { lk.querySelector('p').textContent = g.msg; lk.querySelector('button').textContent = g.btn; lk.dataset.go = g.go; }\n    lk.hidden = ok; if (body) body.hidden = !ok;", '스텝별 잠금')
html = sub1(html, "if (d > 0 && !(sc.dataset.need === 'data' && !loaded()))", "if (d > 0 && !(sc.dataset.need === 'data' && !loaded(sc.id)))", '다음 버튼 완료 표시')
html = sub1(html, "lk.innerHTML = '<p>이 스텝은 내 실습 데이터 파일을 연 뒤에 열립니다. STEP 5-1에서 받은 파일을 먼저 여십시오.</p><button type=\"button\" class=\"primary\">STEP 5-1로 가기</button>';\n      lk.querySelector('button').addEventListener('click', () => go('s-5-1'));",
            "lk.innerHTML = '<p>이 스텝은 PART 5에서 계산 결과를 확인해 확정한 뒤에 열립니다.</p><button type=\"button\" class=\"primary\">STEP 5-6으로 가기</button>';\n      lk.querySelector('button').addEventListener('click', () => go(lk.dataset.go || 's-5-2'));", 'lock 문구')
html = sub1(html, "window.V3 = { go, cur: () => cur, steps, onShow(id, f) { (hooks[id] = hooks[id] || []).push(f); }, loaded };",
            "window.V3 = { go, cur: () => cur, steps, onShow(id, f) { (hooks[id] = hooks[id] || []).push(f); }, loaded, refresh() { const s = document.getElementById(cur); if (s) lock(s); paint(); }, markDone(id) { done.add(id); ls.set('ovl3-done', JSON.stringify([...done])); paint(); } };", 'V3 공개 함수')
html = sub1(html, "'Overlay 보정 원리와 방법', '내 데이터와 AI 계산', '사건 풀기'", "'Overlay 보정 원리와 방법', '사건 자료와 AI 계산', '사건 풀기'", 'PART 이름')
html = sub1(html, "['‘' + t + '’은 현업에서 어떻게 쓰이나요?',", "['‘' + t + '’' + (window.V5 && V5.joK ? V5.joK(t, '은', '는') : '은') + ' 현업에서 어떻게 쓰이나요?',", '후속 질문 조사')
html = html.replace("'ovl3-step'", "'ovl5-step'").replace("'ovl3-done'", "'ovl5-done'")

# ---- 5. 에이전트 패널: 채팅을 실습 AI에 연결 ----
m = re.search(r"  const answer = text => \{.*?\n  \};\n(?=  form\.addEventListener\('submit')", html, re.S)
must(m, 'answer 함수를 찾지 못함')
html = html[:m.start()] + rd('js/agent-answer.js') + html[m.end():]
html = sub1(html, "clearFollow(); bubble('me', v, refs); answer(REPLY); input.value = '';",
            "clearFollow(); bubble('me', v, refs); (window.V5AI ? V5AI.send(v, refs.slice(), AG) : answer(REPLY)); input.value = '';", 'submit 연결')
html = sub1(html, "    questionsFor(sec).forEach(text => {", "    ((window.V5AI && V5AI.examples(sec)) || questionsFor(sec)).forEach(text => {", '입력 예시')
html = sub1(html, "    sug.appendChild(mk('ttl', '학습 과정에서 떠오른 질문을 자유롭게 나눠보세요'));\n    sug.appendChild(mk('dsc', '개념 이해부터 자료 해석, 분석 결과에 대한 인사이트와 결론 도출까지 자유롭게 질문해보세요'));",
            "    const intro = (window.V5AI && V5AI.intro(document.getElementById((window.V3 && V3.cur && V3.cur()) || ''))) || ['학습 과정에서 떠오른 질문을 자유롭게 나눠보세요', '개념 이해부터 자료 해석, 분석 결과에 대한 인사이트와 결론 도출까지 자유롭게 질문해보세요'];\n    sug.appendChild(mk('ttl', intro[0]));\n    sug.appendChild(mk('dsc', intro[1]));", '패널 안내 문구')

# ---- 6. 머리말, 제목, PART 0 안내문 ----
html = sub1(html, '<title>Overlay 보정 실습 (디자인 시스템 적용)</title>', '<title>Overlay 보정 실습 · AI 내장 세션 프로토타입</title>', 'title')
for old, new in json.loads(rd('patch-intro.json')):
    html = sub1(html, old, new, 'PART 0 문구: ' + old[:24])

# ---- 7. 새 스타일과 스크립트 ----
css = '<style>\n' + rd('css/v5.css') + '\n</style>\n'
html = sub1(html, '</head><body>', css + '</head><body>', 'head')
case = json.dumps(json.loads(rd('case-OVL-7F3K2.json')), ensure_ascii=False, separators=(',', ':'))
pre = json.dumps(json.loads(rd('case-OVL-7F3K2.pre.json')), ensure_ascii=False, separators=(',', ':'))
sample = (SRC / 'sample-state.json')
sample_js = ('window.V5SAMPLE = ' + json.dumps(json.loads(sample.read_text(encoding='utf8')), ensure_ascii=False, separators=(',', ':')) + ';\n') if sample.exists() else ''
rec = json.dumps(json.loads(rd('p5-recordings.json')), ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
core = '<script>\nwindow.V5CASE = ' + case + ';\nwindow.V5PRE = ' + pre + ';\nwindow.V5REC = ' + rec + ';\n' + sample_js + '</script>\n<script>\n' + rd('js/v5-core.js') + '\n</script>\n'
nav_at = html.index('<script>\n// v3 단계형 화면: 목차')
html = html[:nav_at] + core + html[nav_at:]
tail = ''.join('<script>\n' + rd(f'js/{f}.js') + '\n</script>\n' for f in ['v5-viz', 'v5-ai', 'v5-board', 'v5-p5', 'v5-p6', 'v5-p7', 'v5-p8', 'v5-rec', 'v5-boot'])
html = sub1(html, '<div id="v3-pop" role="dialog" hidden></div>', '<div id="v3-pop" role="dialog" hidden></div>\n' + rd('parts/extra.html'), 'extra')
end = html.rindex('</body>') if '</body>' in html else len(html)
html = html[:end] + tail + html[end:]

DIST.mkdir(exist_ok=True)
out = pathlib.Path(os.environ['V5_OUT']) if os.environ.get('V5_OUT') else DIST / 'overlay-session-v5.html'
out.write_text(html, encoding='utf8')
print(f'built {out.name}  {len(html.encode("utf8")) // 1024} KB')
