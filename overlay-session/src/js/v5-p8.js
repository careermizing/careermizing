/* PART 8 PT와 제출: 왼쪽에 내가 남긴 결과를 자동으로 모으고, 가운데에 답안을 쓰고, 오른쪽 AI로 점검한다. 제출 기록은 지금까지의 기록에서 만든다. */
(function () {
  'use strict';
  const V = window.V5, C = V.C, esc = V.esc, fx = V.fx, LN = V.LN;
  const $ = id => document.getElementById(id);
  const P = () => V.S.p8;
  const status = (id, msg, bad) => { const e = $(id); if (!e) return; e.textContent = msg || ''; e.classList.toggle('bad', !!bad); };
  const NF = C.nLots + C.nFut;
  const ITEMS = [['1', '문제 정의', '어느 Lot부터 몇 개 Lot이 기준을 넘었는지 숫자로 적어 보세요.'], ['2', '원인 분석', '변화가 시작된 Lot, 바뀐 K와 크기, 직전 이벤트를 넣어 보세요.'], ['3', '확인 방법', 'AI 계산을 어떤 예제로 검증했는지, 어떤 자료로 원인을 가렸는지 적어 보세요.'], ['4', '조치', '참조를 어떻게 바꿨고 spec in이 몇 Lot에서 몇 Lot이 됐는지 적어 보세요.'], ['5', '재발 방지', '누구에게 무엇을 요청하는지, 보정 모델 점수가 얼마에서 얼마가 됐는지 적어 보세요.']];
  const QA = ['변화가 시작된 Lot을 어떻게 찾았습니까? 측정값이 아니라 보정 전 오차를 본 이유는 무엇입니까?', '그 이벤트를 원인으로 본 근거는 무엇이고, 원인이 아니라고 본 이벤트는 왜 뺐습니까?', '그 웨이퍼만의 이상이라고 판단한 근거는 무엇이고, 장비 변화와 어떻게 구분했습니까?', '참조를 끊거나 빼지 않았다면 어떤 Lot이 어떻게 됐습니까?', 'AI 결과를 어떻게 검증했고, AI가 틀린 곳은 어디였습니까?', '보정 모델의 학습 점수와 검증 점수가 다른 이유는 무엇입니까?', '같은 일이 되풀이되지 않게 하려면 누구에게 무엇을 요청하겠습니까?'];
  const numsIn = t => (String(t || '').match(/[-−]?\d+(?:\.\d+)?/g) || []).map(x => parseFloat(x.replace('−', '-')));
  const finalAtt = () => { const p = V.S.p6; return p.final ? p.attempts.find(a => a.no === p.final.att) : p.attempts[p.attempts.length - 1] || null; };

  // 내 결과 모으기 (모두 내가 남긴 기록에서 온다)
  function mineData() {
    const S = V.S, a = finalAtt(), out = [];
    const bad = C.lots.filter(l => !l.pass).map(l => l.n);
    out.push(['사건', [`측정된 ${C.nLots} Lot 가운데 spec out ${bad.length}개 (${bad.map(LN).join(', ')})`, '관리 기준: 웨이퍼마다 X, Y 각각 3sig 8 nm, |avr| 3 nm']]);
    const p5 = S.p5;
    if (p5.adopted && p5.adopted.ok) {
      const first = V.condOf(p5.first || {}), wrong = Object.keys(V.COND_OK).filter(k => first[k] !== V.COND_OK[k]);
      out.push(['AI 계산 검증 (PART 5)', [`AI가 처음 계산에서 정의와 다르게 처리한 것 ${wrong.length}가지${wrong.length ? ': ' + wrong.map(k => V.p5.NAME[k]).join(', ') : ''}`, `예제 ${Object.keys(p5.tests).filter(k => p5.tests[k].runs.length).length}개로 확인, 채택 시도 ${p5.tries.length}번`].concat(p5.memo ? ['내 정리: ' + p5.memo] : [])]);
    } else out.push(['AI 계산 검증 (PART 5)', ['아직 채택하지 않음 (STEP 5-4)']]);
    if (a) {
      const li = a.rule.cuts.map(n => `${LN(n)}부터 참조 초기화. 원인: ${a.cuts[n].cause || '적지 않음'}. 바뀐 성분: ${a.cuts[n].comp || '적지 않음'}. 이유: ${a.cuts[n].why}`).concat(a.rule.excl.map(n => `${LN(n)} 척 ${a.excl[n].chuck} 웨이퍼 이상, 참조 제외. 이유: ${a.excl[n].why}`));
      if (a.vic) li.push('이상 자재 뒤 Lot이 넘은 이유: ' + a.vic);
      out.push([`내 판정 (PART 6, ${a.no}차${S.p6.final ? ', 최종' : ''})`, li]);
      const r = S.p6.runs.find(x => x.att === a.no), b = V.replay({ cuts: [], excl: [] });
      if (r) out.push(['다시 돌려본 결과', [`spec in ${r.pass}/${NF} (그대로 두었을 때 ${b.pass}/${NF})`, `spec out으로 남은 Lot: ${r.out.split('').map((c, i) => (c === 'x' ? LN(i + 1) : '')).filter(Boolean).join(', ') || '없음'}`]]);
    } else out.push(['내 판정 (PART 6)', ['아직 확정한 판정 없음 (STEP 6-4)']]);
    const ev = V.board.items();
    if (ev.length) out.push(['내 근거', ev.map((e, i) => `근거 ${i + 1} ${e.title}: ${e.obs || '적어 둔 관찰 없음'}`)]);
    if (S.p6.report) out.push(['사수 보고에서 요청한 것', S.p6.report.reqs.length ? S.p6.report.reqs.map(r => `${r.to}: ${r.text}`) : ['요청 사항 없음']]);
    const p7 = S.p7, v = p7.valid[p7.valid.length - 1];
    if (v && V.p7) { const b = V.p7.base(); out.push(['보정 모델 (PART 7)', [`고른 설정: ${V.p7.name(v.ctl)}`, `학습 점수 ${fx(b.train, 2)} → ${fx(v.train, 2)} nm`, `검증 점수 ${fx(v.baseValid, 2)} → ${fx(v.valid, 2)} nm`].concat(p7.interp.limit ? ['막지 못하는 Lot: ' + p7.interp.limit] : [])]); }
    else out.push(['보정 모델 (PART 7)', ['아직 검증하지 않음 (STEP 7-5)']]);
    return out;
  }
  function drawMine() { const box = $('v5-pt-mine'); if (!box) return; box.innerHTML = mineData().map(([h, li]) => `<div class="g"><h5>${esc(h)}</h5>${li.map(x => `<p>${esc(x)}</p>`).join('')}</div>`).join(''); }
  function counter(i) { const t = (P().pt[i] || '').trim(), n = numsIn(t).length, el = document.querySelector(`[data-ptc="${i}"]`); if (!el) return; el.textContent = t ? `${t.length}자 · 숫자 ${n}개` + (n ? '' : ' · 숫자가 없으면 듣는 사람이 확인할 수 없습니다') : ''; el.classList.toggle('warn', !!t && !n); }
  function drawPT() { const lock = !!P().submitted; ITEMS.forEach(([i]) => { const ta = $('v5-pt-' + i); if (!ta) return; ta.value = P().pt[i] || ''; ta.disabled = lock; counter(i); }); }
  // 내 기록에 있는 숫자 모으기(답안의 숫자가 어디서 왔는지 보기 위해)
  function knownNums() {
    const S = V.S, txt = [], a = finalAtt();
    V.board.items().forEach(e => txt.push(e.obs)); if (a) { Object.values(a.cuts).forEach(c => txt.push(c.cause, c.comp, c.why)); Object.values(a.excl).forEach(c => txt.push(c.why)); txt.push(a.vic); }
    if (S.p6.report) txt.push(S.p6.report.text, S.p6.report.a); txt.push(S.p5.memo, S.p7.interp.gap, S.p7.interp.limit, S.p7.interp.rsd, (S.p7.obs || {}).a, (S.p7.obs || {}).b);
    let ns = numsIn(txt.join(' ')).concat([NF, C.nLots, 8, 3, 15, 135]); S.p6.runs.forEach(r => ns.push(r.pass)); ns.push(V.replay({ cuts: [], excl: [] }).pass);
    S.p7.exps.forEach(e => ns.push(+e.train.toFixed(2), +e.train.toFixed(1), +e.mine.toFixed(2))); S.p7.valid.forEach(v => ns.push(+v.valid.toFixed(2), +v.valid.toFixed(1), +v.baseValid.toFixed(2), +v.baseValid.toFixed(1), +v.train.toFixed(1)));
    Object.values(S.p5.tests).forEach(t => t.runs.forEach(r => ns.push(r.exp, +r.out.toFixed(2))));
    return ns;
  }
  function review() {
    const pt = P().pt, known = knownNums(), near = v => known.some(k => Math.abs(k - v) < 0.051 || Math.abs(Math.abs(k) - Math.abs(v)) < 0.051);
    const need = { 2: [[/lot\s*\d/i, '변화가 시작된 Lot'], [/k\s*[1-6]/i, '바뀐 K'], [/t\d|이벤트|작업|교체|교정|정비/i, '직전 이벤트']], 3: [[/예제|검증|확인/, 'AI 계산을 검증한 방법'], [/추세|지도|이미지|rsd|보정\s*전/i, '원인을 가린 자료']], 4: [[/참조|초기화|제외/, '참조를 어떻게 바꿨는지'], [/\/\s*13|spec\s*in|spec\s*out/i, '다시 돌려본 결과']], 5: [[/요청|공유|확인/, '누구에게 무엇을 요청하는지']] };
    const lines = ITEMS.map(([i, nm, tip]) => {
      const t = (pt[i] || '').trim(); if (!t) return `- **${nm}**: 비어 있습니다. ${tip}`;
      const ns = numsIn(t), miss = (need[i] || []).filter(([re]) => !re.test(t)).map(x => x[1]), odd = [...new Set(ns.filter(v => String(v).indexOf('.') >= 0 && !near(v)))].slice(0, 3);
      const msg = []; if (!ns.length) msg.push('숫자가 없습니다. ' + tip); if (miss.length) msg.push(`다음 내용이 보이지 않습니다: ${miss.join(', ')}.`); if (odd.length) msg.push(`${odd.join(', ')}은(는) 내 근거 메모나 결과 기록에서 찾지 못한 숫자입니다. 어느 자료에서 본 값인지 확인해 보세요.`);
      return `- **${nm}**: ${msg.length ? msg.join(' ') : '숫자와 필요한 내용이 들어 있습니다.'}`; });
    V.log('pt_review', { filled: ITEMS.filter(([i]) => (pt[i] || '').trim()).length });
    return { say: '답안을 항목별로 점검했습니다. 형식과 숫자의 출처만 봅니다. 내용이 맞는지는 판단하지 않습니다.\n' + lines.join('\n'), kind: 'pt_review' };
  }
  function handler(t) {
    if (/(답안|pt).{0,12}(써\s*줘|작성해|만들어|대신)|대신\s*써/i.test(t)) return { say: '답안은 대신 쓰지 않습니다. 발표와 질의에서 내 말로 설명해야 하기 때문입니다.\n대신 왼쪽 ‘내 결과’에 지금까지 남긴 판정과 숫자가 모여 있습니다. 다 쓴 뒤 “답안 점검해 줘”라고 하면 숫자와 근거가 들어 있는지 봐 드립니다.', kind: 'refuse' };
    if (/(점검|검토|체크|피드백|빠진|첨삭)/.test(t) && /(답안|항목|pt|내\s*답|숫자)/i.test(t)) return review();
    if (/예상\s*질문|질문.{0,8}(해\s*줘|내\s*줘|하나)|면접관/.test(t)) { const qa = P().qa, i = QA.findIndex((q, k) => !(qa[k] || '').trim()), k = i < 0 ? Math.floor(Math.random() * QA.length) : i;
      V.log('qa_ask', { q: k + 1 }); return { say: `예상 질문 ${k + 1}번입니다.\n**“${QA[k]}”**\n소리 내어 답해 본 뒤, 가운데 화면(STEP 8-3)의 ${k + 1}번 칸에 답의 뼈대를 적어 보세요.`, kind: 'qa' }; }
    return null;
  }

  // ---------- 제출 ----------
  function checks() {
    const S = V.S, pt = P().pt;
    return [['PART 5에서 AI 계산 결과를 검증해 채택했다', !!(S.p5.adopted && S.p5.adopted.ok), false], ['PART 6에서 판정을 최종 확정했다', !!S.p6.final, true], ['사수 보고를 보내고 되물음에 답했다', !!(S.p6.report && S.p6.report.a), false], ['PART 7에서 검증하고 해석을 남겼다', !!S.p7.done, false], ['PT 답안 다섯 항목을 모두 썼다', ITEMS.every(([i]) => (pt[i] || '').trim().length >= 20), true]];
  }
  function drawSubmit() {
    const box = $('v5-sub-out'); if (!box) return; const S = V.S, sub = P().submitted, ck = checks();
    document.querySelectorAll('.v5-todo[data-todo="submit"]').forEach(ul => { ul.innerHTML = ck.map(([t, ok, req]) => `<li class="${ok ? 'ok' : ''}"><i aria-hidden="true"></i>${t}${req ? '' : ' <small>(권장)</small>'}<span class="sr">${ok ? ' (완료)' : ' (아직)'}</span></li>`).join(''); });
    $('v5-submit').hidden = !!sub; $('v5-unsubmit').hidden = !sub;
    if (!sub) { box.innerHTML = '<p class="locked">최종 제출을 누르면 제출 기록이 여기에 만들어집니다.</p>'; return; }
    const a = finalAtt(), r = a && S.p6.runs.find(x => x.att === a.no), rows = a ? V.p6.judge(a).filter(x => !x.sub) : [], cnt = t => S.log.filter(e => e.type === t).length, v = S.p7.valid[S.p7.valid.length - 1];
    const stat = [['행동 기록', S.log.length + '건'], ['AI에게 요청', cnt('ai_ask') + '번'], ['담은 근거', S.board.length + '건'], ['판정 확정', S.p6.attempts.length + '번'], ['보정 모델 실험', S.p7.exps.length + '건'], ['검증', S.p7.valid.length + '번']];
    const tb = [['사건', `${C.code} · ${new Date(sub.t).toLocaleString('ko-KR')} 제출`],
      ['AI 계산 검증', S.p5.adopted && S.p5.adopted.ok ? `${S.p5.adopted.ver}차 계산을 채택. 채택 시도 ${S.p5.tries.length}번, 예제 확인 ${cnt('test_run')}번, 계산 방식 질문 ${cnt('method_ask')}번` : '채택하지 않고 진행'],
      ['처음 가설', S.p6.hypo ? S.p6.hypo.text : '남기지 않음'],
      ['최종 판정', a ? V.p6.ruleText(a.rule) + ` (확신: ${V.p6.CONF[a.conf]})` : '없음'],
      ['다시 돌려본 결과', r ? `spec in ${r.pass}/${NF}. 첫 예측에서 실제와 달랐던 Lot ${S.p6.runs[0].miss.length}개` : '없음'],
      ['자동 판정', rows.length ? `주요 판정 ${rows.length}건 가운데 ${rows.filter(x => x.v[1] === 'ok').length}건 일치` : '없음'],
      ['보정 모델', v && V.p7 ? `${V.p7.name(v.ctl)}. 학습 ${fx(v.train, 2)} nm, 검증 ${fx(v.valid, 2)} nm (예측 ${fx(v.pred, 2)} nm)` : '검증하지 않음'],
      ['PT 답안', ITEMS.map(([i, nm]) => `${nm} ${(P().pt[i] || '').trim().length}자`).join(', ')]];
    box.innerHTML = `<div class="v5-stats">${stat.map(([k, n]) => `<div><small>${k}</small><b>${n}</b></div>`).join('')}</div><div class="v3-tblwrap"><table class="v3-tbl"><thead><tr><th>항목</th><th>제출 기록에 담긴 내용</th></tr></thead><tbody>${tb.map(([k, x]) => `<tr><td>${k}</td><td>${esc(x)}</td></tr>`).join('')}</tbody></table></div>
      <p>제출 기록에는 위 요약과 함께, 무엇을 요청하고 무엇을 보고 어떻게 판단했는지의 과정 전체가 순서대로 들어 있습니다. 현직자는 결과가 아니라 이 과정을 보고 피드백을 드립니다.</p>
      <div class="v5-row"><button type="button" id="v5-sub-rec">제출 기록 자세히 보기</button><button type="button" id="v5-sub-dl">제출 기록 내려받기 (.json)</button></div>`;
  }
  function submit() {
    const ck = checks().filter(c => c[2] && !c[1]);
    if (ck.length) return status('v5-submit-st', '아직 끝내지 않은 것이 있습니다: ' + ck.map(c => c[0]).join(', '), true);
    P().submitted = { t: Date.now() }; V.log('submit', { log: V.S.log.length }); V.save(); status('v5-submit-st', '제출했습니다.'); if (window.V3) V3.markDone('s-8-3'); draw();
  }
  function drawQA() {
    const box = $('v5-qa'); if (!box || box.dataset.ready) return; box.dataset.ready = '1';
    box.innerHTML = QA.map((q, i) => `<div class="v5-qa"><label class="v5-lab" for="v5-qa-${i}"><b>${i + 1}.</b> ${esc(q)}</label><textarea id="v5-qa-${i}" data-qa="${i}" rows="2" placeholder="내 기록의 숫자를 넣어 답의 뼈대를 적어 보세요.">${esc(P().qa[i] || '')}</textarea></div>`).join('');
  }
  function draw() { drawMine(); drawPT(); drawSubmit(); drawQA(); }
  function init() {
    if (!$('v5-pt-mine')) return;
    draw();
    document.querySelector('.v5-pt-c').addEventListener('input', e => { const i = e.target.dataset.pt; if (!i) return; P().pt[i] = e.target.value; V.save(); counter(i); });
    document.querySelector('.v5-pt-c').addEventListener('change', e => { const i = e.target.dataset.pt; if (i) V.log('pt_edit', { item: +i, len: e.target.value.trim().length }); });
    $('v5-qa').addEventListener('input', e => { const i = e.target.dataset.qa; if (i == null) return; P().qa[i] = e.target.value; V.save(); });
    const qaLen = {}; $('v5-qa').addEventListener('change', e => { const i = e.target.dataset.qa; if (i == null) return; const n = e.target.value.trim().length; if (qaLen[i] === n) return; qaLen[i] = n; V.log('qa_answer', { q: +i + 1, len: n }); });
    $('v5-submit').addEventListener('click', submit);
    $('v5-unsubmit').addEventListener('click', () => { P().submitted = null; V.log('unsubmit', {}); V.save(); status('v5-submit-st', '제출을 취소했습니다. 고친 뒤 다시 제출하세요.'); draw(); });
    $('v5-sub-out').addEventListener('click', e => { if (e.target.closest('#v5-sub-rec') && V.rec) V.rec.open(); if (e.target.closest('#v5-sub-dl') && V.rec) V.rec.download(); });
    V.ai.handlers.pt = handler;
    if (window.V3) ['s-8-2', 's-8-3'].forEach(id => V3.onShow(id, draw));
  }
  V.p8 = { init, draw, QA, review };
})();
