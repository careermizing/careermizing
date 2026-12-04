/* 기록 데이터 보기(운영자용 미리보기): 세션이 남기는 데이터를 그대로 보여 준다. 실제 플랫폼에서는 서버에 쌓이고 수강생 화면에는 없다. */
(function () {
  'use strict';
  const V = window.V5, esc = V.esc;
  const $ = id => document.getElementById(id);
  const TYPE = { step_view: '스텝 보기', ai_ask: 'AI에게 요청', ai_reply: 'AI 응답', ai_say: 'AI 안내', evidence_pin: '근거 담기', evidence_unpin: '근거 빼기', evidence_mark: '자료에 표시', evidence_note: '관찰 메모', view_zoom: '이미지 확대',
    hypothesis: '첫 가설', mark_cut: '변곡점 표시', mark_excl: '이상 자재 표시', claim_edit: '판정 이유 작성', claim_link: '판정에 근거 연결', decision_commit: '판정 확정', decision_reopen: '판정 고치기', predict: '결과 예측', replay_run: '다시 돌려보기', decision_final: '최종 확정', reflection: '돌아보기', report: '사수 보고', report_answer: '되물음에 답',
    p5_put: '요청문을 입력창에 넣기', p5_run: 'AI 계산 실행', p5_load: '결과 파일을 시뮬레이션에 넣기', p5_view: '시뮬레이션 탐색', p5_interp: '해석 남기기', p5_compare: '모범 요청문과 견주기', p5_report: '사수 보고 메모 저장',
    calc_instruct: '계산 지시', calc_run: 'AI 계산', test_run: '예제로 확인', method_ask: '계산 방식 질문', adopt_try: '채택 시도', adopt_warn: '채택 전 경고', adopt: '결과 채택', ai_verify_memo: 'AI 검증 정리', gate_skip: '검토용 바로 열기',
    experiment: '실험', experiment_detail: '실험 뜯어보기', experiment_reading: '실험 해석', model_pick: '모델 고르기', validate: '검증', interpretation: '결과 해석', model_final: '최종 모델 정하기', pt_edit: 'PT 답안 작성', pt_review: '답안 점검 요청', qa_ask: '예상 질문 요청', qa_answer: '예상 질의 답', qa_review: '질의 답 점검 요청', submit: '최종 제출', unsubmit: '제출 취소' };
  const KIND = { data: '자료 요청', table: '자료 요청', trend: '자료 요청', img: '자료 요청', map: '자료 요청', delta: '자료 요청', compare: '자료 요청', corr: '자료 요청', events: '자료 요청', spec: '자료 요청', numbers: '자료 요청', concept: '개념 질문', method: '방법 질문', usage: '방법 질문', session: '방법 질문', step: '방법 질문', hint: '힌트', calc: '계산 지시', exec: '계산 요청', nofile: '계산 요청 (조건 미충족)', order: '계산 요청 (조건 미충족)', busy: '계산 요청 (조건 미충족)', experiment: '실험', sweep: '실험', grid: '실험', refuse: '판단을 대신 물음 (거절)', ruledout: '판단을 대신 물음 (거절)', fallback: '이해하지 못함', unsupported: '이해하지 못함', norequest: '이해하지 못함', clarify: '되물음', redirect: '다른 스텝 안내', locked: '잠긴 스텝', gate: '잠긴 스텝', calc_locked: '잠긴 스텝', pt_review: '답안 점검', qa_review: '답안 점검', qa: '예상 질문', review: '결과 설명', smalltalk: '인사' };
  const PARTS = ['PART 0', 'PART 1', 'PART 2', 'PART 3', 'PART 4', 'PART 5', 'PART 6', 'PART 7', 'PART 8'];
  const hhmm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0'); };
  const brief = e => { const o = Object.assign({}, e); delete o.id; delete o.t; delete o.step; delete o.type; const s = JSON.stringify(o); return s === '{}' ? '' : s.length > 220 ? s.slice(0, 220) + '…' : s; };
  let tab = 'sum';
  function summary() {
    const S = V.S, n = t => S.log.filter(e => e.type === t).length, steps = [...new Set(S.log.map(e => e.step))].length;
    const obj = [['첫 가설', S.p6.hypo ? 1 : 0, '자료를 보기 전의 생각. 최종 판정과 견줘 무엇이 생각을 바꿨는지 봅니다.'], ['근거 (Evidence)', S.board.length, '학습자가 요청해 고른 자료, 자료 위의 표시, 한 줄 관찰.'], ['판정 시도 (DecisionAttempt)', S.p6.attempts.length, '판정, 판정별 근거 연결, 이유, 확신도, 고친 이유. 처음 판정이 그대로 남습니다.'], ['실행 (ExecutionRun)', S.p6.runs.length, '실행 전 예측과 실제 결과, 예측이 빗나간 Lot.'], ['AI 계산 요청 (AnalysisRun)', (S.p5.runs || []).length, '요청문에 직접 적은 조건과 AI가 정한 조건, 받은 결과 파일, 모범 요청문과 다른 조건.'], ['PART 5 해석과 보고 메모', Object.values(S.p5.interp || {}).filter(x => (x || '').trim()).length + (S.p5.report && S.p5.report.t ? 1 : 0), '결과를 읽고 남긴 해석, 사수에게 보낸 사실·추측·다음 확인 자료.'], ['실험 (Experiment)', S.p7.exps.length, '보정 모델 설정과 점수, 실험 전에 적은 가설.'], ['AI 사용 기록', n('ai_ask'), '무엇을 물었고 무엇을 받았는지. 힌트 단계와 판단을 대신 물은 횟수.'], ['글 (보고, 해석, PT)', (S.p6.report ? 1 : 0) + (S.p7.done ? 1 : 0) + Object.keys(S.p8.pt).filter(k => (S.p8.pt[k] || '').trim()).length, '내 말로 쓴 판단 근거와 해석.']];
    return `<p class="small">이 화면은 운영자용 미리보기입니다. 수강생이 세션을 푸는 동안 남는 데이터를 그대로 보여 줍니다. 실제 플랫폼에서는 서버에 저장되고 수강생 화면에는 없습니다. 지금은 이 브라우저에만 저장됩니다.</p>
      <div class="v5-stats"><div><small>행동 기록</small><b>${S.log.length}건</b></div><div><small>지나간 스텝</small><b>${steps}개</b></div><div><small>AI 요청</small><b>${n('ai_ask')}번</b></div><div><small>힌트 단계</small><b>${Math.min(S.p6.hints, 3)}</b></div></div>
      <table class="v5-t"><thead><tr><th>남는 데이터</th><th class="n">건수</th><th>담기는 것</th></tr></thead><tbody>${obj.map(([a, b, c]) => `<tr><td>${a}</td><td class="n">${b}</td><td class="tx">${c}</td></tr>`).join('')}</tbody></table>
      <h5>AI를 어떻게 썼는가</h5>${aiUse()}
      <h5>PART별 머문 시간</h5>${timeUse()}
      <h5>살펴볼 곳</h5>${flags()}`;
  }
  // AI 요청을 응답 종류로 묶는다: 자료를 뽑았는지, 개념을 물었는지, 판단을 대신 물었는지
  function aiUse() {
    const S = V.S, rep = S.log.filter(e => e.type === 'ai_reply'), by = {}; rep.forEach(e => { const k = KIND[e.kind] || '그 밖'; by[k] = (by[k] || 0) + 1; });
    const rows = Object.keys(by).sort((a, b) => by[b] - by[a]);
    if (!rows.length) return '<p class="small">아직 AI에게 요청한 적이 없습니다.</p>';
    const perPart = {}; S.log.filter(e => e.type === 'ai_ask').forEach(e => { const m = /^s-(\d)/.exec(e.step || ''); if (m) perPart[m[1]] = (perPart[m[1]] || 0) + 1; });
    return `<div class="v5-tw"><table class="v5-t"><thead><tr><th>요청 종류</th><th class="n">횟수</th><th class="n">비율</th></tr></thead><tbody>${rows.map(k => `<tr><td>${esc(k)}</td><td class="n">${by[k]}</td><td class="n">${Math.round(by[k] / rep.length * 100)}%</td></tr>`).join('')}</tbody></table></div>
      <p class="small">PART별 요청 수: ${Object.keys(perPart).sort().map(p => `PART ${p} ${perPart[p]}번`).join(', ') || '없음'}. 응답 종류는 규칙으로 분류한 값입니다.</p>`;
  }
  function timeUse() {
    const sec = {}; V.S.log.filter(e => e.type === 'step_view' && e.from).forEach(e => { const m = /^s-(\d)/.exec(e.from); if (m) sec[m[1]] = (sec[m[1]] || 0) + Math.min(e.sec || 0, 1800); });
    const ks = Object.keys(sec).sort(); if (!ks.length) return '<p class="small">아직 스텝을 옮긴 기록이 없습니다.</p>';
    const mm = s => (s >= 60 ? Math.floor(s / 60) + '분 ' : '') + (s % 60) + '초';
    return `<div class="v5-tw"><table class="v5-t"><thead><tr>${ks.map(k => `<th class="n">${PARTS[k]}</th>`).join('')}</tr></thead><tbody><tr>${ks.map(k => `<td class="n">${mm(sec[k])}</td>`).join('')}</tr></tbody></table></div><p class="small">스텝을 옮길 때마다 직전 스텝에 머문 시간을 더한 값입니다. 한 스텝에 30분 넘게 머문 것은 30분으로 셉니다.</p>`;
  }
  // 리뷰하는 사람이 먼저 볼 곳: 기록에서 기계적으로 뽑을 수 있는 신호만
  function flags() {
    const S = V.S, o = [], n = t => S.log.filter(e => e.type === t).length, rep = S.log.filter(e => e.type === 'ai_reply');
    const ref = rep.filter(e => /refuse|ruledout/.test(e.kind || '')).length, fb = rep.filter(e => /fallback|unsupported|norequest/.test(e.kind || '')).length;
    if (S.p5.skip) o.push('검토용으로 잠금을 풀고 진행했습니다. 앞 단계의 결과 없이 뒤 스텝을 봤을 수 있습니다.');
    if (ref) o.push(`판단을 AI에게 대신 물은 것이 ${ref}번입니다.`);
    if (fb) o.push(`AI가 요청을 이해하지 못한 것이 ${fb}번입니다. 행동 기록에서 어떤 말이었는지 볼 수 있습니다.`);
    if (S.p6.hints) o.push(`PART 6에서 힌트를 ${Math.min(S.p6.hints, 3)}단계까지 받았습니다.`);
    if (S.p6.attempts.length > 1) o.push(`판정을 ${S.p6.attempts.length - 1}번 고쳤습니다. 고친 이유는 ‘판정과 근거’에 있습니다.`);
    { const p = S.p5, ld = ['A', 'B', 'C'].map(k => (p.runs || []).find(r => r.id === (p.loaded || {})[k])).filter(Boolean); const df = ld.filter(r => r.mis); if (p.report && p.report.t && df.length) o.push(`PART 5에서 모범 요청문과 조건이 다른 결과로 보고 메모를 썼습니다 (${df.map(r => r.id).join(', ')}).`); const ni = ['A', 'B', 'C'].filter(k => (p.loaded || {})[k] && !((p.interp || {})[k] || '').trim()); if (ni.length) o.push(`PART 5에서 해석을 남기지 않은 단계가 있습니다 (${ni.join(', ')}).`); }
    const noObs = S.board.filter(e => !(e.obs || '').trim()).length; if (noObs) o.push(`관찰을 적지 않은 근거가 ${noObs}건입니다.`);
    if (S.p8.submitted && S.p8.submitted.flagged) o.push(`제출한 PT 답안 중 형식 점검에서 확인이 필요한 항목이 ${S.p8.submitted.flagged}개입니다.`);
    if (n('unsubmit')) o.push(`제출을 ${n('unsubmit')}번 취소하고 고쳤습니다.`);
    return o.length ? `<ul class="v5-flags">${o.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p class="small">기록에서 따로 짚을 신호가 없습니다.</p>';
  }
  // 학습자가 직접 쓴 글을 한곳에: 현직자 리뷰에서 가장 먼저 읽는 것
  function txtTab() {
    const S = V.S, P6 = S.p6, LN = V.LN, row = (a, b) => `<tr><td>${a}</td><td class="tx">${b ? esc(b) : '<span class="v5-dim">적지 않음</span>'}</td></tr>`, box = (h, rows) => `<h5>${h}</h5><div class="v5-tw"><table class="v5-t wr"><tbody>${rows.join('')}</tbody></table></div>`;
    const a = P6.attempts[P6.attempts.length - 1], it = S.p7.saved || S.p7.interp || {}, ob = S.p7.obs || {}, rp = P6.report, ITEMS = (V.p8 && V.p8.ITEMS) || [], QA = (V.p8 && V.p8.QA) || [];
    let h = '<p class="small">학습자가 자기 말로 쓴 글만 모았습니다. 현직자 리뷰와 이후 분석에서 가장 먼저 읽는 자료입니다.</p>';
    { const ip = S.p5.interp || {}, rp5 = S.p5.report || {}; h += box('PART 5. 해석과 사수 보고 메모', [row('A 6para 피팅 해석', ip.A), row('B 이상점 정제 해석', ip.B), row('C rawK 복원 해석', ip.C), row('보고: 한 줄 요약', rp5.sum), row('보고: 확인한 사실', rp5.fact), row('보고: 의심되는 지점', rp5.guess), row('보고: 다음에 확인할 자료', rp5.next)]); }
    h += box('PART 6. 가설과 판정', [row('처음 가설', P6.hypo && P6.hypo.text)].concat(a ? Object.keys(a.cuts).map(n => row(`${LN(n)} 변곡점 (${a.no}차)`, [a.cuts[n].why, a.cuts[n].comp && '바뀐 성분: ' + a.cuts[n].comp, a.cuts[n].cause && '원인: ' + a.cuts[n].cause].filter(Boolean).join(' / '))).concat(Object.keys(a.excl).map(n => row(`${LN(n)} 이상 자재 (${a.no}차)`, a.excl[n].why))) : []).concat([row('고친 이유', P6.attempts.map(x => x.rev).filter(Boolean).join(' / ')), row('돌아보기', P6.reflect), row('사수 보고', rp && rp.text), row(rp && rp.q ? '되물음: ' + esc(rp.q) : '되물음에 답', rp && rp.a)]));
    h += box('PART 7. 실험과 해석', [row('실험 가설', [...new Set(S.p7.exps.map(e => e.hyp).filter(Boolean))].join(' / ')), row('실험에서 본 것', [ob.a, ob.b].filter(Boolean).join(' / ')), row('검증 전 예측 이유', S.p7.valid.map(v => v.why).filter(Boolean).join(' / ')), row('줄어든 폭', it.gap), row('남은 오차가 큰 Lot', it.limit), row('위험이 큰 설정값', it.risk)]);
    h += box('PART 8. PT 답안' + (S.p8.submitted ? ` (${S.p8.submitted.ver || 1}차 제출)` : ' (제출 전)'), ITEMS.map(([i, nm]) => row(esc(nm), S.p8.pt[i])));
    h += box('PART 8. 예상 질의 답', QA.map((q, k) => row(`${k + 1}. ${esc(q)}`, S.p8.qa[k])));
    return h;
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
    const used = id => { const u = []; P6.attempts.forEach(a => { Object.keys(a.cuts).forEach(n => { if (a.cuts[n].ev.indexOf(id) >= 0) u.push(`${a.no}차 ${LN(n)} 변곡점`); }); Object.keys(a.excl).forEach(n => { if (a.excl[n].ev.indexOf(id) >= 0) u.push(`${a.no}차 ${LN(n)} 이상 자재`); }); }); return u.join(', '); };
    const evLabel = id => { const e = V.C.events.find(x => x.id === id); return e ? `T${e.before - 1} ${e.text.split(/[.(]/)[0]}` : ''; };
    const p5r = S.p5.runs || [], p5c = r => { const src = r.src || {}, ks = Object.keys(src); return `${ks.filter(k => src[k] === 'me').length} / ${ks.length}`; };
    const fin = V.p7 && V.p7.finalV ? V.p7.finalV() : null;
    return `<p class="small">분석에 쓰는 단위로 정리한 기록입니다. 표는 읽기 좋게 줄인 것이고, 원본은 표 아래에 있습니다.</p>
      <h5>처음 가설</h5>${P6.hypo ? tbl(['가설', '확신', '글에서 읽은 이벤트'], [[esc(P6.hypo.text), esc(CONF[P6.hypo.conf] || ''), esc(evLabel(P6.hypo.event) || '읽지 못함')]]) : none}
      <h5>판정 시도 (DecisionAttempt)</h5>${P6.attempts.length ? tbl(['차수', '참조 설정', '확신', '연결한 근거', '그때까지 AI 요청 / 힌트', '고친 이유'], P6.attempts.map(a => [a.no + '차' + (P6.final && P6.final.att === a.no ? ' (최종)' : ''), esc(rt(a.rule)), esc(CONF[a.conf] || ''), Object.values(a.cuts).concat(Object.values(a.excl)).reduce((n, c) => n + c.ev.length, 0) + '건', `${a.aiAsks}번 / ${a.hints}단계`, esc(a.rev || '–')])) + raw('판정 시도', P6.attempts) : none}
      <h5>실행 (ExecutionRun)</h5>${P6.runs.length ? tbl(['판정', '실행 전 예측 (남을 Lot)', '실제로 남은 Lot', '예측이 빗나간 Lot', 'spec in', '예측 이유'], P6.runs.map(r => [r.att + '차', lots(r.pred), lots(r.out.split('').map((c, i) => (c === 'x' ? i + 1 : 0)).filter(Boolean)), lots(r.miss), r.pass + '/' + r.out.length, esc(r.why || '')])) + raw('실행', P6.runs) : none}
      <h5>근거 (Evidence)</h5>${S.board.length ? tbl(['번호', '자료', '표시한 곳', '한 줄 관찰', '담은 스텝', '쓰인 판정'], S.board.map((e, i) => ['근거 ' + (i + 1), esc(e.title), esc(e.marks.map(m => V.board.markLabel(m)).join(', ') || '–'), esc(e.obs || '–'), esc((e.step || '').replace('s-', '')), esc(used(e.id) || '–')])) + raw('근거', S.board) : none}
      <h5>AI 계산 실행 (AnalysisRun)</h5>${p5r.length ? tbl(['결과 파일', '요청문에 직접 적은 조건', '바탕', '모범 요청문과 다른 조건 (자동)', '시뮬레이션에 넣음', '견줘 봄', '보고에 쓰임'], p5r.map(r => [r.id, p5c(r), Object.keys(r.base || {}).sort().map(k => r.base[k]).join(', ') || '–', r.mis ? r.mis + '가지' : '없음', r.loaded ? '넣음' : '–', r.cmp ? '봄' : '–', (S.p5.loaded || {})[r.st] === r.id ? '예' : '–'])) + '<p class="small">조건이 모범 요청문과 같은지는 자동으로 견준 것이고, 학습자가 이해했는지는 해석과 보고 메모로 따로 봅니다. 이 프로토타입의 AI 계산은 모의입니다.</p>' + raw('AI 계산 실행', p5r) : none}
      <h5>보정 모델 실험 (Experiment)</h5>${S.p7.exps.length ? tbl(['번호', '설정', '학습 점수', '실험 전 가설', '방식'], S.p7.exps.slice(0, 40).map((e, i) => ['실험 ' + (i + 1), V.p7 ? esc(V.p7.name(e.ctl)) : '', (+e.train).toFixed(2) + ' nm', esc(e.hyp || '–'), ({ grid: '조합 탐색', sweep: '값 바꿔 보기', baseline: '기준', single: '직접' })[e.kind] || esc(e.kind || '직접')]))
        + tbl(['검증한 설정', '예측', '실제 검증 점수', '예측 이유', '최종 모델'], S.p7.valid.length ? S.p7.valid.map(v => [V.p7 ? esc(V.p7.name(v.ctl)) : '', (+v.pred).toFixed(2) + ' nm', v.valid.toFixed(2) + ' nm', esc(v.why || '–'), fin && fin === v ? '예' : '']) : [['아직 검증하지 않음', '', '', '', '']]) + raw('보정 모델', { exps: S.p7.exps, final: S.p7.final, valid: S.p7.valid, obs: S.p7.obs, interp: S.p7.saved || S.p7.interp }) : none}`;
  }
  function toolTab() {
    return `<p class="small">검토할 때 쓰는 도구입니다.</p><div class="v5-tools">
      <div><b>기록 내려받기</b><p>지금까지의 기록 전체를 JSON 파일로 받습니다.</p><button type="button" data-do="dl">내려받기 (.json)</button></div>
      ${window.V5SAMPLE ? '<div><b>예시 진행 상태 불러오기</b><p>끝까지 진행한 예시 기록을 불러옵니다. 뒤쪽 스텝을 바로 확인할 때 씁니다. 지금 진행한 내용은 지워집니다.</p><button type="button" data-do="sample">예시 불러오기</button></div>' : ''}
      <div><b>잠긴 스텝 모두 열기</b><p>앞 단계를 끝내지 않아도 뒤 스텝 화면을 볼 수 있게 엽니다. 화면 검토용이고, 연 사실은 기록에 남습니다.</p><button type="button" data-do="skip"${V.S.p5.skip ? ' disabled' : ''}>${V.S.p5.skip ? '이미 열려 있습니다' : '잠금 모두 풀기'}</button></div>
      <div><b>처음부터 다시</b><p>이 브라우저에 저장된 진행 내용을 모두 지우고 처음 상태로 돌아갑니다.</p><button type="button" data-do="reset">처음부터 다시 시작</button></div></div>`;
  }
  function draw() {
    const d = $('v5-rec'); if (!d) return;
    d.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab));
    d.querySelector('.b').innerHTML = { sum: summary, log: logTab, obj: objTab, txt: txtTab, tool: toolTab }[tab]();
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
      if (b.dataset.do === 'skip') { V.skipGate(); draw(); V.board.toast('잠긴 스텝을 모두 열었습니다.'); }
      if (b.dataset.do === 'reset' && confirm('진행한 내용을 모두 지우고 처음부터 다시 시작할까요?')) V.reset();
      if (b.dataset.do === 'sample' && confirm('예시 진행 상태를 불러오면 지금 진행한 내용이 지워집니다. 계속할까요?')) V.load(JSON.parse(JSON.stringify(window.V5SAMPLE)));
    });
  }
  V.rec = { init, open, download };
})();
