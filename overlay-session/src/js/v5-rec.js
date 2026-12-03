/* 기록 데이터 보기(운영자용 미리보기): 세션이 남기는 데이터를 그대로 보여 준다. 실제 플랫폼에서는 서버에 쌓이고 수강생 화면에는 없다. */
(function () {
  'use strict';
  const V = window.V5, esc = V.esc;
  const $ = id => document.getElementById(id);
  const TYPE = { step_view: '스텝 보기', ai_ask: 'AI에게 요청', ai_reply: 'AI 응답', ai_say: 'AI 안내', evidence_pin: '근거 담기', evidence_unpin: '근거 빼기', evidence_mark: '자료에 표시', evidence_note: '관찰 메모', view_zoom: '이미지 확대',
    hypothesis: '첫 가설', mark_cut: '변곡점 표시', mark_excl: '이상 자재 표시', claim_edit: '판정 이유 작성', claim_link: '판정에 근거 연결', decision_commit: '판정 확정', decision_reopen: '판정 고치기', predict: '결과 예측', replay_run: '다시 돌려보기', decision_final: '최종 확정', reflection: '돌아보기', report: '사수 보고', report_answer: '되물음에 답',
    calc_instruct: '계산 지시', calc_run: 'AI 계산', test_run: '예제로 확인', method_ask: '계산 방식 질문', adopt_try: '채택 시도', adopt_warn: '채택 전 경고', adopt: '결과 채택', ai_verify_memo: 'AI 검증 정리', gate_skip: '검토용 바로 열기',
    experiment: '실험', experiment_detail: '실험 뜯어보기', experiment_reading: '실험 해석', model_pick: '모델 고르기', validate: '검증', interpretation: '결과 해석', pt_edit: 'PT 답안 작성', pt_review: '답안 점검 요청', qa_ask: '예상 질문 요청', qa_answer: '예상 질의 답', submit: '최종 제출', unsubmit: '제출 취소' };
  const hhmm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0'); };
  const brief = e => { const o = Object.assign({}, e); delete o.id; delete o.t; delete o.step; delete o.type; const s = JSON.stringify(o); return s === '{}' ? '' : s.length > 220 ? s.slice(0, 220) + '…' : s; };
  let tab = 'sum';
  function summary() {
    const S = V.S, n = t => S.log.filter(e => e.type === t).length, steps = [...new Set(S.log.map(e => e.step))].length;
    const obj = [['첫 가설', S.p6.hypo ? 1 : 0, '자료를 보기 전의 생각. 최종 판정과 견줘 무엇이 생각을 바꿨는지 봅니다.'], ['근거 (Evidence)', S.board.length, '학습자가 요청해 고른 자료, 자료 위의 표시, 한 줄 관찰.'], ['판정 시도 (DecisionAttempt)', S.p6.attempts.length, '판정, 판정별 근거 연결, 이유, 확신도, 고친 이유. 처음 판정이 그대로 남습니다.'], ['실행 (ExecutionRun)', S.p6.runs.length, '실행 전 예측과 실제 결과, 예측이 빗나간 Lot.'], ['AI 검증 기록', S.p5.tries.length + n('test_run'), 'AI가 틀린 곳을 어떤 예제나 질문으로 찾았는지.'], ['실험 (Experiment)', S.p7.exps.length, '보정 모델 설정과 점수, 실험 전에 적은 가설.'], ['AI 사용 기록', n('ai_ask'), '무엇을 물었고 무엇을 받았는지. 힌트 단계와 판단을 대신 물은 횟수.'], ['글 (보고, 해석, PT)', (S.p6.report ? 1 : 0) + (S.p7.done ? 1 : 0) + Object.keys(S.p8.pt).filter(k => (S.p8.pt[k] || '').trim()).length, '내 말로 쓴 판단 근거와 해석.']];
    return `<p class="small">이 화면은 운영자용 미리보기입니다. 수강생이 세션을 푸는 동안 남는 데이터를 그대로 보여 줍니다. 실제 플랫폼에서는 서버에 저장되고 수강생 화면에는 없습니다. 지금은 이 브라우저에만 저장됩니다.</p>
      <div class="v5-stats"><div><small>행동 기록</small><b>${S.log.length}건</b></div><div><small>지나간 스텝</small><b>${steps}개</b></div><div><small>AI 요청</small><b>${n('ai_ask')}번</b></div><div><small>힌트 단계</small><b>${Math.min(S.p6.hints, 3)}</b></div></div>
      <table class="v5-t"><thead><tr><th>남는 데이터</th><th class="n">건수</th><th>담기는 것</th></tr></thead><tbody>${obj.map(([a, b, c]) => `<tr><td>${a}</td><td class="n">${b}</td><td class="tx">${c}</td></tr>`).join('')}</tbody></table>`;
  }
  function logTab() {
    const L = V.S.log.slice(-300).reverse();
    return L.length ? `<p class="small">최근 기록부터 ${L.length}건을 보여 줍니다. 기록은 고치지 않고 덧붙이기만 합니다.</p><table class="v5-t log"><thead><tr><th class="n">#</th><th>시각</th><th>스텝</th><th>종류</th><th>내용</th></tr></thead><tbody>${L.map(e => `<tr><td class="n">${e.id}</td><td>${hhmm(e.t)}</td><td>${esc((e.step || '').replace('s-', ''))}</td><td>${esc(TYPE[e.type] || e.type)}</td><td class="tx mono">${esc(brief(e))}</td></tr>`).join('')}</tbody></table>` : '<p class="locked">아직 기록이 없습니다.</p>';
  }
  function objTab() {
    const S = V.S, P6 = S.p6, LN = V.LN, CONF = (V.p6 && V.p6.CONF) || {}, rt = r => (V.p6 && V.p6.ruleText ? V.p6.ruleText(r) : JSON.stringify(r));
    const raw = (name, o) => `<details class="v5-raw"><summary>${name} 원본 (JSON)</summary><pre>${esc(JSON.stringify(o, null, 1))}</pre></details>`;
    const tbl = (head, rows) => `<div class="v5-tw"><table class="v5-t obj"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td class="tx">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const none = '<p class="small">아직 없습니다.</p>', lots = a => (a && a.length ? a.map(LN).join(', ') : '없음');
    const used = id => { const a = P6.attempts[P6.attempts.length - 1]; if (!a) return ''; const u = []; Object.keys(a.cuts).forEach(n => { if (a.cuts[n].ev.indexOf(id) >= 0) u.push(LN(n) + ' 변곡점'); }); Object.keys(a.excl).forEach(n => { if (a.excl[n].ev.indexOf(id) >= 0) u.push(LN(n) + ' 이상 자재'); }); return u.join(', '); };
    const NAME = (V.p5 && V.p5.NAME) || {}, how = { first: '처음 지시에 넣음', test: '예제에서 답이 달라 찾음', ask: 'AI에게 방식을 물어 찾음', table: '정의를 보고 지시함' };
    const cond = Object.keys(V.COND_OK).map(k => [esc(NAME[k] || k), String((S.p5.first || {})[k] === undefined ? V.COND_DEF[k] : S.p5.first[k]) === String(V.COND_OK[k]) ? '정의와 같음' : '정의와 다름', S.p5.result ? (String(V.condOf(S.p5.cond)[k]) === String(V.COND_OK[k]) ? '정의와 같음' : '정의와 다름') : '–', esc(how[(S.p5.how || {})[k]] || (S.p5.result && String(V.condOf(S.p5.cond)[k]) !== String(V.COND_OK[k]) ? '고치지 않음' : '–'))]);
    const pick = S.p7.exps.find(e => e.id === S.p7.pick);
    return `<p class="small">분석에 쓰는 단위로 정리한 기록입니다. 표는 읽기 좋게 줄인 것이고, 원본은 표 아래에 있습니다.</p>
      <h5>처음 가설</h5>${P6.hypo ? tbl(['가설', '확신', '글에서 읽은 이벤트'], [[esc(P6.hypo.text), esc(CONF[P6.hypo.conf] || ''), esc(P6.hypo.event || '읽지 못함')]]) : none}
      <h5>판정 시도 (DecisionAttempt)</h5>${P6.attempts.length ? tbl(['차수', '참조 설정', '확신', '연결한 근거', '그때까지 AI 요청 / 힌트', '고친 이유'], P6.attempts.map(a => [a.no + '차' + (P6.final && P6.final.att === a.no ? ' (최종)' : ''), esc(rt(a.rule)), esc(CONF[a.conf] || ''), Object.values(a.cuts).concat(Object.values(a.excl)).reduce((n, c) => n + c.ev.length, 0) + '건', `${a.aiAsks}번 / ${a.hints}단계`, esc(a.rev || '–')])) + raw('판정 시도', P6.attempts) : none}
      <h5>실행 (ExecutionRun)</h5>${P6.runs.length ? tbl(['판정', '실행 전 예측 (남을 Lot)', '실제로 남은 Lot', '예측이 빗나간 Lot', 'spec in', '예측 이유'], P6.runs.map(r => [r.att + '차', lots(r.pred), lots(r.out.split('').map((c, i) => (c === 'x' ? i + 1 : 0)).filter(Boolean)), lots(r.miss), r.pass + '/' + r.out.length, esc(r.why || '')])) + raw('실행', P6.runs) : none}
      <h5>근거 (Evidence)</h5>${S.board.length ? tbl(['번호', '자료', '표시한 곳', '한 줄 관찰', '담은 스텝', '쓰인 판정'], S.board.map((e, i) => ['근거 ' + (i + 1), esc(e.title), esc(e.marks.map(m => V.board.markLabel(m)).join(', ') || '–'), esc(e.obs || '–'), esc((e.step || '').replace('s-', '')), esc(used(e.id) || '–')])) + raw('근거', S.board) : none}
      <h5>AI 계산 검증</h5>${S.p5.result ? tbl(['계산 조건', 'AI의 처음 방식', '채택 시점', '바로잡은 방법'], cond) + `<p class="small">계산 지시 ${S.p5.said.length}번, 예제 확인 ${Object.values(S.p5.tests).reduce((n, t) => n + t.runs.length, 0)}번, 채택 시도 ${S.p5.tries.length}번${S.p5.adopted && S.p5.adopted.ok ? '' : ' (아직 채택 전)'}</p>` + raw('AI 계산 검증', { first: S.p5.first, cond: S.p5.cond, how: S.p5.how, asked: S.p5.asked, said: S.p5.said, tries: S.p5.tries.map(t => ({ ver: t.ver, diff: t.n, tested: t.tested })), adopted: S.p5.adopted }) : none}
      <h5>보정 모델 실험 (Experiment)</h5>${S.p7.exps.length ? tbl(['실험 수', '적어 둔 가설 수', '고른 설정', '검증 (예측 → 실제)'], [[S.p7.exps.length + '건', new Set(S.p7.exps.map(e => e.hyp).filter(Boolean)).size + '개', pick && V.p7 ? esc(V.p7.name(pick.ctl)) : '–', S.p7.valid.length ? S.p7.valid.map(v => `${(+v.pred).toFixed(2)} → ${v.valid.toFixed(2)} nm`).join(', ') : '–']]) + raw('보정 모델', { exps: S.p7.exps, pick: S.p7.pick, valid: S.p7.valid, obs: S.p7.obs, interp: S.p7.interp }) : none}`;
  }
  function toolTab() {
    return `<p class="small">검토할 때 쓰는 도구입니다.</p><div class="v5-tools">
      <div><b>기록 내려받기</b><p>지금까지의 기록 전체를 JSON 파일로 받습니다.</p><button type="button" data-do="dl">내려받기 (.json)</button></div>
      ${window.V5SAMPLE ? '<div><b>예시 진행 상태 불러오기</b><p>끝까지 진행한 예시 기록을 불러옵니다. 뒤쪽 스텝을 바로 확인할 때 씁니다. 지금 진행한 내용은 지워집니다.</p><button type="button" data-do="sample">예시 불러오기</button></div>' : ''}
      <div><b>처음부터 다시</b><p>이 브라우저에 저장된 진행 내용을 모두 지우고 처음 상태로 돌아갑니다.</p><button type="button" data-do="reset">처음부터 다시 시작</button></div></div>`;
  }
  function draw() {
    const d = $('v5-rec'); if (!d) return;
    d.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
    d.querySelector('.b').innerHTML = { sum: summary, log: logTab, obj: objTab, tool: toolTab }[tab]();
  }
  function download() {
    const blob = new Blob([JSON.stringify({ format: 'ovl-session-record-1', case: V.C.code, exported: new Date().toISOString(), state: V.S }, null, 1)], { type: 'application/json' }), a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `overlay-session-${V.C.code}.json`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function open() { const d = $('v5-rec'); if (!d) return; draw(); if (!d.open) d.showModal(); }
  function init() {
    const d = $('v5-rec'), btn = $('v5-rec-btn'); if (!d || !btn) return;
    btn.addEventListener('click', open);
    d.addEventListener('click', e => {
      const t = e.target.closest('[data-tab]'); if (t) { tab = t.dataset.tab; draw(); return; }
      if (e.target.closest('[data-close]') || e.target === d) { d.close(); return; }
      const b = e.target.closest('[data-do]'); if (!b) return;
      if (b.dataset.do === 'dl') download();
      if (b.dataset.do === 'reset' && confirm('진행한 내용을 모두 지우고 처음부터 다시 시작할까요?')) V.reset();
      if (b.dataset.do === 'sample' && confirm('예시 진행 상태를 불러오면 지금 진행한 내용이 지워집니다. 계속할까요?')) V.load(JSON.parse(JSON.stringify(window.V5SAMPLE)));
    });
  }
  V.rec = { init, open, download };
})();
