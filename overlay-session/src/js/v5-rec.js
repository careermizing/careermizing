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
    const S = V.S, pre = o => `<pre>${esc(JSON.stringify(o, null, 1))}</pre>`;
    return `<h5>판정 시도</h5>${S.p6.attempts.length ? pre(S.p6.attempts) : '<p class="small">없음</p>'}<h5>실행과 예측</h5>${S.p6.runs.length ? pre(S.p6.runs) : '<p class="small">없음</p>'}<h5>근거</h5>${S.board.length ? pre(S.board) : '<p class="small">없음</p>'}<h5>AI 계산 검증</h5>${pre({ first: S.p5.first, cond: S.p5.cond, how: S.p5.how, asked: S.p5.asked, tries: S.p5.tries.map(t => ({ ver: t.ver, diff: t.n })), adopted: S.p5.adopted })}<h5>보정 모델</h5>${pre({ exps: S.p7.exps.length, pick: S.p7.pick, valid: S.p7.valid, interp: S.p7.interp })}`;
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
