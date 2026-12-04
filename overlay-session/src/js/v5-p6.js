/* PART 6 사건 풀기: 첫 가설 -> 조사(근거 보드) -> 타임라인에 판정 표시 -> 근거 연결 -> 확정 -> 예측 -> 다시 돌려보기 -> 해설 -> 보고
   고르는 문제가 없다. 학습자는 데이터 위에 직접 표시하고, 내 말로 적고, 결과를 먼저 예측한다. 그 과정이 그대로 기록이 된다. */
(function () {
  'use strict';
  const V = window.V5, O = V.O, C = V.C, KEYS = V.KEYS, esc = V.esc, fx = V.fx, LN = V.LN, TN = V.TN;
  const $ = id => document.getElementById(id);
  const P = () => V.S.p6;
  const MAXA = 3;
  const nums = o => Object.keys(o).map(Number).sort((a, b) => a - b);
  const clone = o => JSON.parse(JSON.stringify(o));
  const ruleNow = () => ({ cuts: nums(P().cuts), excl: nums(P().excl) });
  const ruleText = r => { const a = r.cuts.map(n => `${LN(n)}부터 참조 초기화`).concat(r.excl.map(n => `${LN(n)} 참조 제외`)); return a.length ? a.join(', ') : '표시한 판정 없음'; };
  const lastAtt = () => P().attempts[P().attempts.length - 1] || null;
  const runOf = att => P().runs.find(r => r.att === att.no) || null;
  const locked = () => !!P().final || (P().attempts.length > 0 && !P().edit);
  const N = C.nLots, NF = C.nLots + C.nFut;
  const CONF = ['', '짐작에 가깝다', '반반이다', '꽤 확실하다', '확실하다'];
  const status = (id, msg, bad) => { const e = $(id); if (!e) return; e.textContent = msg || ''; e.classList.toggle('bad', !!bad); };
  const lotsText = a => (a.length ? a.map(LN).join(', ') : '없음');

  // ---------- 공통 부품 ----------
  function confUI(box, get, set, lock) {
    box.innerHTML = [1, 2, 3, 4].map(i => `<button type="button" data-v="${i}" class="${get() === i ? 'on' : ''}"${lock ? ' disabled' : ''}>${CONF[i]}</button>`).join('');
    box.onclick = e => { const b = e.target.closest('button[data-v]'); if (!b || lock) return; set(+b.dataset.v); confUI(box, get, set, lock); };
  }
  // 원인을 적은 글을 이벤트 기록과 짝짓는다(AI가 구조화하고, 학습자가 읽은 결과를 보고 고친다)
  let evWords = null;
  function matchEvent(t) {
    t = (t || '').toLowerCase(); if (!t.trim()) return null;
    const m = /(?:^|[^a-z])t\s*(\d)(?!\d)/.exec(t); if (m) { const e = C.events.find(q => q.before === +m[1] + 1); if (e) return e; }
    if (!evWords) {
      const words = e => [...new Set((e.kind + ' ' + e.text).toLowerCase().split(/[^0-9a-z가-힣]+/).filter(w => w.length >= 2))], cnt = {};
      C.events.forEach(e => words(e).forEach(w => { cnt[w] = (cnt[w] || 0) + 1; }));
      evWords = C.events.map(e => [e, words(e).filter(w => cnt[w] === 1)]);
    }
    let best = null, bs = 0;
    evWords.forEach(([e, ws]) => { const sc = ws.filter(w => t.indexOf(w) >= 0).length; if (sc > bs) { bs = sc; best = e; } });
    return best;
  }
  const evName = e => `${TN(e.before)} ${e.kind} 작업`;
  const readCause = t => { if (!(t || '').trim()) return ''; const e = matchEvent(t); return e ? `이벤트 기록의 ‘${evName(e)}’(${e.text.split(/[.(]/)[0]})으로 읽었습니다.` : '이벤트 기록에서 짝이 되는 작업을 찾지 못했습니다. 구간(T○)이나 작업 이름을 넣어 주세요.'; };
  const readComp = t => { if (!(t || '').trim()) return ''; const ks = V.ai.ksIn(t); return ks.length ? `${ks.map(k => `${k}(${V.COMP[k]})`).join(', ')}로 읽었습니다.` : '성분을 읽지 못했습니다. K1~K6 가운데 어떤 것인지 적어 주세요.'; };
  const vicKind = t => (/(보정|참조|평균|끌려|섞여|섞인|피드백|따라가)/.test(t) ? 'corr' : /(장비|노광기|설비|렌즈)/.test(t) ? 'tool' : /(자재|웨이퍼|불량|앞\s*공정)/.test(t) ? 'material' : '');

  // ---------- 6-1 상황과 첫 가설 ----------
  function drawSit() {
    const out = C.lots.filter(l => !l.pass).map(l => l.n);
    $('v5-sit').innerHTML = C.lots.map(l => `<div class="v5-lotc ${l.pass ? 'in' : 'out'}"><b>${l.id}</b><span>${l.pass ? 'spec in' : 'spec out'}</span></div>`).join('')
      + Array.from({ length: C.nFut }, (_, i) => `<div class="v5-lotc fut"><b>${LN(N + i + 1)}</b><span>진행 예정</span></div>`).join('');
    const run = out.length && out[out.length - 1] - out[0] === out.length - 1 ? `${LN(out[0])}~${LN(out[out.length - 1])}` : lotsText(out);
    $('v5-story').innerHTML = `최근 ${N} Lot 가운데 spec out된 Lot은 <strong>${out.length}개(${run})</strong>입니다. 이대로 두면 ${LN(N + 1)}~${LN(NF)}도 같은 참조로 진행됩니다. ${LN(N + 1)} 진행 전에 참조 설정을 다시 잡아야 합니다.`;
    const box = $('v5-ev0'); box.innerHTML = '';
    const spec = { kind: 'events' };
    box.appendChild(V.viz.card(spec, { actions: [{ label: V.board.has(spec) ? '근거 보드에 담음' : '근거로 담기', cls: 'pin', on(el, sp, btn) { if (V.board.pin(sp, null)) { btn.textContent = '근거 보드에 담음'; btn.disabled = true; } } }] }));
    if (V.board.has(spec)) box.querySelector('.v5-act').disabled = true;
  }
  let hypoConf = 0;
  function drawHypo() {
    const h = P().hypo, ta = $('v5-hypo-t');
    if (h) { ta.value = h.text; ta.disabled = true; $('v5-hypo-save').hidden = true; }
    confUI(document.querySelector('[data-conf="hypo"]'), () => (h ? h.conf : hypoConf), v => { hypoConf = v; }, !!h);
    const note = $('v5-hypo-note'); note.hidden = !h;
    if (h) note.textContent = '첫 가설을 남겼습니다. 이 가설은 고칠 수 없고, STEP 6-6에서 최종 판정과 나란히 놓입니다. 다음 스텝에서 자료를 요청해 조사를 시작하세요.';
  }
  function saveHypo() {
    const t = $('v5-hypo-t').value.trim();
    const note = $('v5-hypo-note'); note.hidden = false; note.classList.add('bad');
    { const ti = V.textIssue(t, 12); if (ti) { note.textContent = '의심되는 것과 이유: ' + ti + ' 첫 가설은 한 번 남기면 고칠 수 없습니다.'; return; } }
    if (!hypoConf) { note.textContent = '이 가설에 대한 확신을 표시해 주세요.'; return; }
    note.classList.remove('bad');
    P().hypo = { text: t, conf: hypoConf, t: Date.now(), event: (matchEvent(t) || {}).id || null };
    V.log('hypothesis', { text: t, conf: hypoConf }); V.save(); drawHypo(); V.emit('p6');
  }

  // ---------- 6-2, 6-3 조사 점검표 ----------
  function drawTodo() {
    const it = V.board.items(), tg = it.map(e => V.board.tags(e)), any = f => tg.some(f);
    const allObs = it.length > 0 && it.every(e => e.obs);
    const L = {
      inv1: [['관리 기준과 견준 측정값 자료를 담았다', any(t => t.meas)], ['보정 전 오차 자료를 담았다', any(t => t.raw)], ['이벤트 기록을 담고, 의심하는 작업에 표시했다', it.some(e => e.spec.kind === 'events' && e.marks.length)], ['담은 근거마다 본 것을 한 줄씩 적었다', allObs]],
      inv2: [['웨이퍼 이미지를 담고, 다르게 보이는 웨이퍼에 표시했다', it.some(e => e.spec.kind === 'img' && e.marks.length)], ['척별 rsd나 잔차 지도를 담았다', any(t => t.resid)], ['두 장을 따로 본 자료(척별)를 담았다', any(t => t.perWafer)], ['담은 근거마다 본 것을 한 줄씩 적었다', allObs]]
    };
    document.querySelectorAll('.v5-todo').forEach(ul => { if (!L[ul.dataset.todo]) return; ul.innerHTML = (L[ul.dataset.todo] || []).map(([t, ok]) => `<li class="${ok ? 'ok' : ''}"><i aria-hidden="true"></i>${t}<span class="sr">${ok ? ' (완료)' : ' (아직)'}</span></li>`).join(''); });
  }

  // ---------- 6-4 타임라인과 판정 카드 ----------
  function drawTL() {
    const p = P(), lk = locked(), cuts = nums(p.cuts); let seg = 1, h = '';
    for (let n = 1; n <= N; n++) {
      if (n > 1) { const ev = C.events.find(e => e.before === n), on = !!p.cuts[n]; if (on) seg++;
        h += `<button type="button" class="v5-tl-t${on ? ' on' : ''}${ev ? ' ev' : ''}" data-cut="${n}" aria-pressed="${on}" title="${TN(n)}: ${LN(n - 1)}${V.jo(n - 1, '과', '와')} ${LN(n)} 사이${ev ? '. ' + esc(ev.kind + ': ' + ev.text) : '. 기록된 작업 없음'}"${lk ? ' disabled' : ''}><b>${TN(n)}</b>${ev ? '<i></i>' : ''}<u aria-hidden="true">${on ? '✓' : '+'}</u><em>${on ? '초기화' : ''}</em></button>`; }
      const l = C.lots[n - 1], ex = p.excl[n];
      h += `<div class="v5-tl-lot ${l.pass ? 'in' : 'out'}${ex ? ' ex' : ''} g${(seg - 1) % 4}"><b>${l.id}</b><span class="s">${l.pass ? 'spec in' : 'spec out'}</span>`
        + [1, 2].map(w => `<button type="button" class="v5-tl-w${ex && ex.chuck === w ? ' on' : ''}" data-ex="${n}-${w}" aria-pressed="${!!(ex && ex.chuck === w)}"${lk ? ' disabled' : ''}>척 ${w}</button>`).join('') + `<span class="g">기준 ${seg}</span></div>`;
    }
    $('v5-tl').innerHTML = h;
    const r = ruleNow();
    $('v5-rule').innerHTML = (r.cuts.length || r.excl.length) ? `<b>지금 표시한 참조 설정</b> ${esc(ruleText(r))}` : '<b>지금 표시한 참조 설정</b> 없음. 구간(T)이나 웨이퍼를 눌러 표시해 보세요.';
  }
  const evChips = (sel, lk) => { const it = V.board.items(); return it.length ? it.map((e, i) => `<button type="button" class="v5-chip${sel.indexOf(e.id) >= 0 ? ' on' : ''}" data-evid="${e.id}" aria-pressed="${sel.indexOf(e.id) >= 0}"${lk ? ' disabled' : ''} title="${esc(e.obs || '적어 둔 관찰 없음')}">근거 ${i + 1} · ${esc(e.title)}<small>${esc(e.obs ? (e.obs.length > 34 ? e.obs.slice(0, 34) + '…' : e.obs) : '적어 둔 관찰 없음')}</small></button>`).join('') : '<span class="v5-hint">근거 보드가 비어 있습니다. STEP 6-2, 6-3에서 자료를 담아 오세요.</span>'; };
  function drawClaims() {
    const p = P(), r = ruleNow(), lk = locked(), box = $('v5-claims');
    if (!r.cuts.length && !r.excl.length) { box.innerHTML = '<p class="locked">타임라인에 표시하면 판정 카드가 여기에 생깁니다.</p>'; $('v5-vic-box').hidden = true; return; }
    const dis = lk ? ' disabled' : '';
    box.innerHTML = r.cuts.map(n => { const c = p.cuts[n];
      return `<article class="v5-claim cut" data-k="cut" data-n="${n}"><header><span class="v5-tag cut">변곡점</span><b>${LN(n)}부터 새 기준으로 삼는다</b><small>${TN(n)}에서 참조 초기화</small></header>
        <div class="v5-claim-g"><label><span class="v5-lab">원인으로 본 것</span><input type="text" data-f="cause" maxlength="80" placeholder="어떤 작업이 원인이라고 봅니까?" value="${esc(c.cause)}"${dis}><small class="v5-read" data-r="cause">${esc(readCause(c.cause))}</small></label>
        <label><span class="v5-lab">바뀐 성분과 크기</span><input type="text" data-f="comp" maxlength="80" placeholder="예) K○가 약 ○○ nm 바뀜" value="${esc(c.comp)}"${dis}><small class="v5-read" data-r="comp">${esc(readComp(c.comp))}</small></label></div>
        <div class="v5-lab">이 판정의 근거</div><div class="v5-evpick">${evChips(c.ev, lk)}</div>
        <label><span class="v5-lab">그렇게 본 이유</span><textarea data-f="why" rows="2" placeholder="연결한 근거에서 무엇을 보고 변곡점이라고 판단했는지 적어 보세요."${dis}>${esc(c.why)}</textarea></label></article>`; }).join('')
      + r.excl.map(n => { const c = p.excl[n];
        return `<article class="v5-claim ex" data-k="excl" data-n="${n}"><header><span class="v5-tag ex">이상 자재</span><b>${LN(n)} 척 ${c.chuck} 웨이퍼가 이상하다</b><small>${LN(n)}${V.jo(n, '을', '를')} 참조에서 제외</small></header>
        <div class="v5-lab">이 판정의 근거</div><div class="v5-evpick">${evChips(c.ev, lk)}</div>
        <label><span class="v5-lab">그렇게 본 이유</span><textarea data-f="why" rows="2" placeholder="그 웨이퍼만의 문제라고 본 이유를 적어 보세요. 장비 변화와는 어떻게 구분했습니까?"${dis}>${esc(c.why)}</textarea></label></article>`; }).join('');
    $('v5-vic-box').hidden = !r.excl.length; $('v5-vic').value = p.vic || ''; $('v5-vic').disabled = lk;
  }
  function drawCommit() {
    const p = P(), lk = locked(), n = p.attempts.length;
    confUI(document.querySelector('[data-conf="judge"]'), () => p.conf, v => { p.conf = v; V.save(); }, lk);
    $('v5-rev-box').hidden = !(p.edit && n > 0 && !p.final); $('v5-rev').value = p.revDraft || '';
    const btn = $('v5-commit'); btn.hidden = lk; btn.textContent = n ? `고친 판정 확정 (${n + 1}차)` : '판정 확정';
    $('v5-edit').hidden = !(lk && !p.final && n < MAXA);
    if (p.final) status('v5-commit-st', `${p.final.att}차 판정으로 최종 확정했습니다.`);
    else if (lk) status('v5-commit-st', `${n}차 판정을 확정했습니다. STEP 6-5에서 결과를 예측하고 다시 돌려봅니다.` + (n >= MAXA ? ' 판정은 세 번까지 확정할 수 있어 더 고칠 수 없습니다.' : ''));
    $('v5-attempts').innerHTML = n ? '<h4 class="v3-sub">판정 기록</h4><ol class="v5-atts">' + p.attempts.map(a => { const r = runOf(a);
      return `<li><b>${a.no}차 판정</b><span>${esc(ruleText(a.rule))}</span><small>확신: ${CONF[a.conf]}${r ? ` · 다시 돌려본 결과 spec in ${r.pass}/${NF}` : ' · 아직 돌려보지 않음'}${a.rev ? ` · 고친 이유: ${esc(a.rev)}` : ''}</small></li>`; }).join('') + '</ol>' : '';
  }
  const drawJudge = () => { drawTL(); drawClaims(); drawCommit(); drawPred(); };
  function commit() {
    const p = P(), r = ruleNow(), prev = lastAtt(), bad = m => status('v5-commit-st', m, true);
    if (p.final) return;
    if (!r.cuts.length && !r.excl.length) return bad('변곡점이나 이상 자재를 한 곳 이상 표시해야 확정할 수 있습니다.');
    const all = r.cuts.map(n => [LN(n) + ' 변곡점', p.cuts[n]]).concat(r.excl.map(n => [LN(n) + ' 이상 자재', p.excl[n]]));
    for (const [nm, c] of all) {
      if (!c.ev.length) return bad(`${nm} 판정에 근거를 한 건 이상 연결해 주세요.`);
      const noObs = c.ev.map(id => V.board.get(id)).filter(e => e && !(e.obs || '').trim());
      if (noObs.length) return bad(`${nm} 판정에 연결한 근거 ${V.board.noOf(noObs[0].id)}에 본 것이 적혀 있지 않습니다. STEP 6-2의 근거 보드에서 그 자료에서 무엇을 봤는지 한 줄 적어 주세요.`);
      const wi = V.textIssue(c.why, 12); if (wi) return bad(`${nm} 판정의 ‘그렇게 본 이유’: ${wi}`);
    }
    for (const n of r.cuts) { const c = p.cuts[n];
      if (!/[가-힣]{2,}|t\s*\d/i.test(c.cause || '')) return bad(`${LN(n)} 변곡점의 ‘원인으로 본 것’을 적어 주세요. 이벤트 기록의 어떤 작업인지, 기록된 작업이 없다고 보면 그렇게 적습니다.`);
      if (!V.ai.ksIn(c.comp || '').length) return bad(`${LN(n)} 변곡점에서 바뀐 성분을 적어 주세요. K1~K6 가운데 어떤 것이 얼마나 바뀌었는지 보정 전 오차 자료에서 읽어 적습니다.`);
      if (!/\d/.test((c.comp || '').replace(/k\s*[1-6]/gi, ''))) return bad(`${LN(n)} 변곡점에서 바뀐 크기를 숫자로 적어 주세요. 예: “K○가 약 ○○ nm 바뀜”`); }
    if (r.excl.length) { const vi = V.textIssue(p.vic, 12); if (vi) return bad('이상 자재 바로 뒤 Lot들이 왜 spec out됐는지: ' + vi); }
    if (!p.conf) return bad('이 판정에 대한 확신을 표시해 주세요.');
    const snap = { cuts: clone(p.cuts), excl: clone(p.excl), vic: p.vic };
    if (prev) {
      if (JSON.stringify(snap) === JSON.stringify({ cuts: prev.cuts, excl: prev.excl, vic: prev.vic })) return bad('이전 판정에서 바꾼 것이 없습니다.');
      { const ri = V.textIssue($('v5-rev').value, 12); if (ri) return bad('이전 판정에서 무엇을 왜 바꿨는지: ' + ri); }
    }
    const asks = V.S.log.filter(e => e.type === 'ai_ask' && /^s-6-/.test(e.step)).length;
    const a = Object.assign({ no: p.attempts.length + 1, t: Date.now(), rule: r, conf: p.conf, rev: prev ? $('v5-rev').value.trim() : '', evidence: V.board.items().map(e => e.id), aiAsks: asks, hints: p.hints }, snap);
    p.attempts.push(a); p.edit = false; p.revDraft = ''; p.pred = null; predSel = [];
    V.log('decision_commit', { attempt: a.no, rule: r, conf: a.conf, revision: a.rev || undefined, claims: all.length, evidence: [...new Set([].concat(...all.map(x => x[1].ev)))] });
    V.save(); drawJudge(); drawRuns(); V.emit('p6');
  }

  // ---------- 6-5 예측하고 다시 돌려보기 ----------
  let baseCache = null; const base = () => baseCache || (baseCache = V.replay({ cuts: [], excl: [] }));
  let predSel = null;
  function drawPred() {
    const p = P(), a = lastAtt(), ran = a && runOf(a), can = a && !ran && !p.final;
    $('v5-rule2').innerHTML = a ? `<b>${a.no}차 판정의 참조 설정</b> ${esc(ruleText(a.rule))}` : '<b>확정한 판정이 없습니다.</b> STEP 6-4에서 판정을 먼저 확정하세요.';
    if (!predSel || !can) predSel = ran ? ran.pred.slice() : (predSel && can ? predSel : []);
    $('v5-pred').innerHTML = Array.from({ length: NF }, (_, i) => { const n = i + 1, on = predSel.indexOf(n) >= 0;
      return `<button type="button" class="v5-lotc pick${on ? ' on' : ''}${n > N ? ' fut' : ''}" data-p="${n}" aria-pressed="${on}"${can ? '' : ' disabled'}><b>${LN(n)}</b><span>${on ? 'out 예상' : n > N ? '예정' : '　'}</span></button>`; }).join('');
    const why = $('v5-pred-why'); why.disabled = !can; if (ran) why.value = ran.why; else if (!can) why.value = '';
    $('v5-run').disabled = !can;
    status('v5-run-st', !a ? '' : ran ? `${a.no}차 판정은 이미 돌려봤습니다.` + (p.final ? '' : p.attempts.length < MAXA ? ' 판정을 고치면 다시 예측하고 돌려볼 수 있습니다.' : ' 세 번을 모두 썼습니다.') : `${a.no}차 판정을 돌려볼 차례입니다. (${p.attempts.length}/${MAXA}번째)`);
    $('v5-final').disabled = !(a && ran) || !!p.final; $('v5-revise').disabled = !!p.final || p.attempts.length >= MAXA || !a;
    if (p.final) status('v5-final-st', `${p.final.att}차 판정으로 최종 확정했습니다. STEP 6-6에서 해설을 확인하세요.`);
  }
  function run() {
    const p = P(), a = lastAtt(); if (!a || runOf(a) || p.final) return;
    const why = $('v5-pred-why').value.trim();
    { const wi = V.textIssue(why, 12); if (wi) return status('v5-run-st', '그 Lot들이 남는다고(또는 하나도 남지 않는다고) 본 이유: ' + wi, true); }
    const res = V.replay(a.rule), out = V.passStr(res.lots), pred = predSel.slice().sort((x, y) => x - y);
    const actual = res.lots.filter(l => !l.pass).map(l => l.n), miss = res.lots.map(l => l.n).filter(n => (pred.indexOf(n) >= 0) !== (actual.indexOf(n) >= 0));
    p.runs.push({ att: a.no, t: Date.now(), pred, why, out, pass: res.pass, miss });
    V.log('predict', { attempt: a.no, lots: pred, why }); V.log('replay_run', { attempt: a.no, rule: a.rule, out, pass: res.pass, predMiss: miss });
    predSel = null; V.save(); drawPred(); drawRuns(); drawCommit(); V.emit('p6');
  }
  const worst = (l, k, abs) => { const a = l.stCh[1][k], b = l.stCh[2][k]; return abs ? (Math.abs(a) >= Math.abs(b) ? a : b) : Math.max(a, b); };
  function runTable(res) {
    const b = base();
    const rows = res.lots.map((l, i) => { const ax = worst(l, 'avrX', 1), ay = worst(l, 'avrY', 1), sx = worst(l, 'sigX'), sy = worst(l, 'sigY'), o = (v, lim) => (Math.abs(v) > lim ? ' out' : '');
      return `<tr class="${l.n > N ? 'fut' : ''}"><td>${l.id}${l.n > N ? '<small>진행 예정</small>' : ''}</td><td class="tx">${esc(O.refLabel(l.refs)) || '없음'}</td><td class="n${o(ax, O.SPEC.avr)}">${fx(ax, 2)}</td><td class="n${o(ay, O.SPEC.avr)}">${fx(ay, 2)}</td><td class="n${o(sx, O.SPEC.sig)}">${fx(sx, 2)}</td><td class="n${o(sy, O.SPEC.sig)}">${fx(sy, 2)}</td><td class="${l.pass ? 'in' : 'out'}"><b>${l.pass ? 'spec in' : 'spec out'}</b></td><td class="${b.lots[i].pass ? 'in' : 'out'} base">${b.lots[i].pass ? 'spec in' : 'spec out'}</td></tr>`; }).join('');
    return `<div class="v5-tw"><table class="v5-t run"><thead><tr><th>Lot</th><th>참조한 Lot</th><th class="n">avr X<small>nm</small></th><th class="n">avr Y<small>nm</small></th><th class="n">3sig X<small>nm</small></th><th class="n">3sig Y<small>nm</small></th><th>판정</th><th>그대로 두었을 때</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  function drawRuns() {
    const p = P(), box = $('v5-runs');
    if (!p.runs.length) { box.innerHTML = '<p class="locked">판정을 확정하고 예측을 남기면 결과가 여기에 나옵니다.</p>'; return; }
    const b = base();
    box.innerHTML = p.runs.slice().reverse().map((r, idx) => {
      const a = p.attempts.find(x => x.no === r.att), res = V.replay(a.rule);
      const strip = res.lots.map(l => { const pr = r.pred.indexOf(l.n) >= 0, miss = r.miss.indexOf(l.n) >= 0;
        return `<div class="v5-lotc ${l.pass ? 'in' : 'out'}${miss ? ' miss' : ''}"><b>${l.id}</b><span>${l.pass ? 'spec in' : 'spec out'}</span><em>${pr ? '예측: out' : '예측: in'}</em></div>`; }).join('');
      const note = r.miss.length ? `예측과 실제가 다른 Lot은 <strong>${lotsText(r.miss)}</strong>입니다. 아래 결과표의 ‘참조한 Lot’ 열에서 그 Lot이 무엇을 참조했는지 확인해 보세요.` : '예측한 Lot과 실제로 남은 Lot이 모두 같습니다.';
      return `<details class="v5-run"${idx === 0 ? ' open' : ''}><summary><b>${r.att}차 판정</b><span>${esc(ruleText(a.rule))}</span><strong>spec in ${r.pass}/${NF}</strong><small>그대로 두었을 때 ${b.pass}/${NF}</small></summary>
        <h4 class="v3-sub">예측과 실제</h4><div class="v5-strip cmp">${strip}</div><p>${note}</p><p class="small">내가 적은 이유: ${esc(r.why)}</p>${runTable(res)}</details>`; }).join('');
  }
  function finalize() {
    const p = P(), a = lastAtt(); if (!a || !runOf(a) || p.final) return;
    p.final = { att: a.no, t: Date.now() }; p.edit = false;
    V.log('decision_final', { attempt: a.no, rule: a.rule, pass: runOf(a).pass }); V.save();
    if (window.V3) { V3.markDone('s-6-4'); V3.markDone('s-6-5'); }
    drawAll(); V.board.render(); V.emit('p6');
  }

  // ---------- 6-6 판정 해설 (자동 판정) ----------
  const rawStep = n => { const l = C.lots[n - 1].rawEst, q = n <= 1 ? C.prior[0] : C.lots[n - 2].rawEst; let bk = 'K1', bv = 0; KEYS.forEach(k => { const d = V.edge(k, l[k] - q[k]); if (Math.abs(d) > Math.abs(bv)) { bv = d; bk = k; } }); return { k: bk, v: bv }; };
  const wr = (n, w) => Math.max(C.lots[n - 1].stCh[w].rsdX, C.lots[n - 1].stCh[w].rsdY);
  function judge(a) {
    const K = V.key(), rows = [], cuts = a.rule.cuts, excl = a.rule.excl, used = new Set();
    const V_ = { ok: ['일치', 'ok'], near: ['한 Lot 어긋남', 'warn'], miss: ['놓침', 'no'], over: ['과잉', 'no'], part: ['일부 일치', 'warn'], diff: ['다름', 'no'], none: ['적지 않음', 'warn'] };
    K.cuts.forEach(n => {
      const st = rawStep(n), ks = K.comps[n], e = C.events.find(q => q.id === K.events[n]);
      const std = `${LN(n)}부터 raw${ks.join(', raw')} 변화${e ? `, 직전 ${TN(n)}에 ${e.kind} 작업` : ''}`;
      let mine = cuts.indexOf(n) >= 0 ? n : cuts.find(m => Math.abs(m - n) === 1 && K.cuts.indexOf(m) < 0 && !used.has(m));
      if (mine == null) { rows.push({ item: `변곡점 ${LN(n)}`, mine: '표시하지 않음', std, v: V_.miss, why: `${LN(n)}에서 보정 전 오차 ${st.k}가 직전 Lot보다 가장자리 기준 약 ${fx(Math.abs(st.v), 1)} nm 옮겨 가 뒤 Lot까지 이어집니다. 두 척이 같이 움직였습니다. 여기서 참조를 끊지 않으면 바뀌기 전 Lot이 계속 참조에 섞입니다.` }); return; }
      used.add(mine); const c = a.cuts[mine];
      rows.push({ item: `변곡점 ${LN(n)}`, mine: `${LN(mine)}부터 초기화`, std, v: mine === n ? V_.ok : V_.near,
        why: mine === n ? `보정 전 오차 ${st.k}가 ${LN(n)}에서 약 ${fx(Math.abs(st.v), 1)} nm(가장자리 기준) 옮겨 가 이어집니다.` : `변화가 처음 나타난 Lot은 ${LN(n)}입니다. ${mine > n ? `${LN(mine)}에서 끊으면 이미 바뀐 ${LN(n)}${V.jo(n, '이', '가')} 이전 구간에 남고, ${LN(mine)}${V.jo(mine, '은', '는')} 바뀌기 전 Lot을 참조하게 됩니다.` : `${LN(mine)}${V.jo(mine, '은', '는')} 아직 바뀌기 전 상태입니다. 여기서 끊으면 새 기준의 첫 참조가 바뀌기 전 값이 됩니다.`}` });
      const mk = V.ai.ksIn(c.comp || ''), hit = mk.filter(k => ks.indexOf(k) >= 0);
      rows.push({ sub: true, item: '바뀐 성분', mine: (c.comp || '').trim() || '적지 않음', std: ks.map(k => `${k}(${V.COMP[k]})`).join(', '), v: !mk.length ? V_.none : hit.length === ks.length && mk.length === ks.length ? V_.ok : hit.length ? V_.part : V_.diff,
        why: ks.map(k => { const d = V.edge(k, C.lots[n - 1].rawEst[k] - (n <= 1 ? C.prior[0] : C.lots[n - 2].rawEst)[k]); return `raw${k} ${fx(d, 1)} nm`; }).join(', ') + ' (직전 Lot 대비, 가장자리 기준)' });
      const me = matchEvent(c.cause || '');
      rows.push({ sub: true, item: '원인으로 본 작업', mine: (c.cause || '').trim() || '적지 않음', std: e ? `${evName(e)}: ${e.text.split('.')[0]}` : '직전 구간에 기록된 작업 없음', v: !(c.cause || '').trim() ? V_.none : (e && me && me.id === e.id) || (!e && !me) ? V_.ok : V_.diff,
        why: e ? `${TN(n)}의 작업 바로 다음 Lot부터 보정 전 오차가 바뀌었습니다. ‘검사 합격’은 그 작업의 기준을 통과했다는 뜻일 뿐입니다.` : '' });
    });
    cuts.filter(m => !used.has(m)).forEach(m => {
      const st = rawStep(m), isBad = K.excl.indexOf(m) >= 0, prevBad = K.excl.indexOf(m - 1) >= 0;
      rows.push({ item: `변곡점 ${LN(m)}`, mine: `${LN(m)}부터 초기화`, std: '변곡점 아님', v: V_.over,
        why: isBad ? `${LN(m)}${V.jo(m, '은', '는')} 척 ${K.chuck[m]} 웨이퍼만 튀었다가 다음 Lot에서 돌아옵니다. 뒤 Lot까지 이어지는 변화가 아니므로 변곡점이 아니라 이상 자재입니다.`
          : prevBad ? `${LN(m)}의 보정 전 오차는 ${LN(m - 1)}의 이상 웨이퍼를 빼고 보면 그 앞 Lot들과 같은 수준입니다. 장비가 바뀐 것이 아니라 앞 Lot 한 장이 튄 것입니다.`
          : `${LN(m)}에서 보정 전 오차는 직전 Lot 대비 가장 큰 성분(${st.k})도 약 ${fx(Math.abs(st.v), 1)} nm만 움직였고 이어지지 않습니다. 필요 없는 초기화는 참조할 Lot 수를 줄여 보정값이 노이즈에 흔들리게 합니다.` });
    });
    K.excl.forEach(n => {
      const w = K.chuck[n], c = a.excl[n], std = `${LN(n)} 척 ${w} 웨이퍼 (rsd ${fx(wr(n, w), 1)} nm, 다른 장 ${fx(wr(n, 3 - w), 1)} nm)`;
      if (!c) { rows.push({ item: `이상 자재 ${LN(n)}`, mine: '표시하지 않음', std, v: V_.miss, why: `${LN(n)}${V.jo(n, '은', '는')} 척 ${w} 웨이퍼 한 장만 rsd가 크고 이미지에도 이상이 보입니다. 이 Lot이 참조에 남으면 한 장의 이상이 뒤 Lot의 보정값에 섞입니다.` }); return; }
      rows.push({ item: `이상 자재 ${LN(n)}`, mine: `${LN(n)} 척 ${c.chuck} 웨이퍼`, std, v: c.chuck === w ? V_.ok : V_.part, why: c.chuck === w ? '한 장만 rsd가 크고, 다음 Lot에서 돌아옵니다.' : `Lot은 맞지만 이상한 웨이퍼는 척 ${w} 쪽입니다. 척별 rsd와 이미지를 다시 확인해 보세요.` });
    });
    excl.filter(n => K.excl.indexOf(n) < 0).forEach(n => {
      const c = a.excl[n], isCut = K.cuts.indexOf(n) >= 0, vict = K.excl.indexOf(n - 1) >= 0 || K.excl.indexOf(n - 2) >= 0;
      rows.push({ item: `이상 자재 ${LN(n)}`, mine: `${LN(n)} 척 ${c.chuck} 웨이퍼`, std: '정상 자재', v: V_.over,
        why: isCut ? `${LN(n)}${V.jo(n, '은', '는')} 두 척이 같이 바뀌어 뒤 Lot까지 이어집니다. 그 웨이퍼만의 이상이 아니라 장비 쪽 변화(변곡점)입니다.`
          : vict ? `${LN(n)}의 두 장은 rsd가 ${fx(wr(n, 1), 1)}, ${fx(wr(n, 2), 1)} nm로 정상입니다. 이 Lot이 기준을 넘은 것은 앞 Lot의 이상 웨이퍼가 참조에 섞여 보정값이 틀어졌기 때문입니다.`
          : `${LN(n)}의 두 장은 rsd가 ${fx(wr(n, 1), 1)}, ${fx(wr(n, 2), 1)} nm로 비슷하고 한 장만 튀지 않았습니다.` + (V.viz.decoys && V.viz.decoys()[n + '-' + c.chuck] ? ' 이미지에 옅은 자국이 보이지만 rsd와 잔차는 정상이라, Overlay에는 영향이 없는 겉모습의 차이입니다. 이미지만으로 판정하면 이런 웨이퍼를 잘못 뺍니다.' : '') });
    });
    if (K.excl.length) {
      const k = vicKind(a.vic || '');
      rows.push({ item: '이상 자재 뒤 Lot이 spec out된 이유', mine: (a.vic || '').trim() || '적지 않음', std: '보정값이 틀어진 결과', v: !(a.vic || '').trim() ? V_.none : k === 'corr' ? V_.ok : V_.diff,
        why: '뒤 Lot의 자재와 장비는 정상입니다. 이상 웨이퍼가 든 Lot이 참조에 들어가 평균이 끌려갔고, 그 틀어진 보정값이 뒤 Lot에 걸렸습니다. 판정은 글에 쓰인 낱말로 자동 분류한 것이라, 현직자 리뷰에서 다시 봅니다.' });
    }
    return rows;
  }
  function evidenceCheck(a) {
    const out = [], get = ids => ids.map(id => V.board.get(id)).filter(Boolean);
    a.rule.cuts.forEach(n => { const ev = get(a.cuts[n].ev), tg = ev.map(V.board.tags), raw = tg.some(t => t.raw), evt = tg.some(t => t.event);
      out.push({ name: `${LN(n)} 변곡점`, ev, ok: raw && evt, msg: raw && evt ? '보정 전 오차 자료와 이벤트 기록을 함께 연결했습니다. 변화의 시작과 원인 후보를 따로 확인한 근거입니다.' : !raw ? '보정 전 오차 자료가 연결되어 있지 않습니다. 측정값은 보정이 틀어져도 흔들리므로, 변곡점의 근거로는 보정 전 오차가 필요합니다.' : '이벤트 기록이 연결되어 있지 않습니다. 어떤 작업 뒤에 바뀌었는지를 보여 주는 근거가 있어야 원인을 말할 수 있습니다.' }); });
    a.rule.excl.forEach(n => { const ev = get(a.excl[n].ev), tg = ev.map(V.board.tags), pw = tg.some(t => t.perWafer), two = tg.some(t => t.img) && tg.some(t => t.resid);
      out.push({ name: `${LN(n)} 이상 자재`, ev, ok: pw && two, msg: pw && two ? '이미지와 잔차(rsd) 자료를 함께 연결했습니다. 눈으로 본 것과 숫자를 맞춰 본 근거입니다.' : !pw ? '웨이퍼를 한 장씩 나눠 본 자료가 연결되어 있지 않습니다. Lot 값만으로는 한 장만 이상한지 알 수 없습니다.' : '이미지와 잔차(rsd) 가운데 한쪽만 연결했습니다. 이미지만으로, 또는 숫자만으로 판정하면 놓치거나 잘못 볼 수 있습니다.' }); });
    return out;
  }
  function drawReview() {
    const p = P(), fin = p.final; $('v5-rev-lock').hidden = !!fin; $('v5-review').hidden = !fin; if (!fin) return;
    const a = p.attempts.find(x => x.no === fin.att), r = runOf(a), K = V.key(), PRE = window.V5PRE || null, rows = judge(a);
    const good = rows.filter(x => !x.sub && x.v[1] === 'ok').length, main = rows.filter(x => !x.sub).length;
    $('v5-rv-table').innerHTML = `<div class="v3-tblwrap"><table class="v3-tbl v5-rv"><thead><tr><th>항목</th><th>내 판정</th><th>기준</th><th>자동 판정</th><th>설명</th></tr></thead><tbody>${rows.map(x => `<tr class="${x.sub ? 'sub' : ''}"><td>${esc(x.item)}</td><td>${esc(x.mine)}</td><td>${esc(x.std)}</td><td><span class="v5-vd ${x.v[1]}">${x.v[0]}</span></td><td>${esc(x.why)}</td></tr>`).join('')}</tbody></table></div><p class="small">주요 판정 ${main}건 가운데 ${good}건이 기준과 일치합니다. 기준은 사건 데이터에서 계산한 값입니다.</p>`;
    const ec = evidenceCheck(a);
    const firstAsk = V.S.log.filter(e => e.type === 'ai_reply' && /^s-6-/.test(e.step)), nData = firstAsk.filter(e => e.kind === 'data').length, nRef = firstAsk.filter(e => e.kind === 'refuse').length;
    $('v5-rv-evid').innerHTML = '<h4 class="v3-sub">근거 점검</h4><ul class="v5-evck">' + ec.map(e => `<li class="${e.ok ? 'ok' : 'warn'}"><b>${esc(e.name)}</b><span class="ev">${e.ev.map(x => `근거 ${V.board.noOf(x.id)} ${esc(x.title)}`).join(' · ') || '연결한 근거 없음'}</span><p>${e.msg}</p></li>`).join('') + '</ul>'
      + `<p class="small">조사하는 동안 AI에게 자료를 ${nData}번 요청했고, ${p.hints ? `힌트는 ${Math.min(p.hints, 3)}단계까지 받았습니다` : '힌트는 받지 않았습니다'}.${nRef ? ` 판단을 대신 묻는 질문은 ${nRef}번 있었고 AI가 답하지 않았습니다.` : ''} 이 기록은 판정이 스스로 내린 것인지 보여 주는 자료로 함께 남습니다.</p>`;
    // 결과가 같아도 판단은 다를 수 있다
    let h = '';
    if (PRE) {
      const max = Math.max(...Object.values(PRE.hist)), eq = (x, y) => JSON.stringify(x) === JSON.stringify(y);
      const mineBest = r.pass >= PRE.best, same = eq(a.rule.cuts, K.cuts) && eq(a.rule.excl, K.excl);
      const alt = PRE.bestRules.find(q => !(K.cuts.every(n => q[0].indexOf(n) >= 0)) ) || PRE.bestRules.find(q => !eq(q[0], K.cuts));
      h += `<p>변곡점을 세 곳까지, 참조 제외를 두 곳까지 표시해 만들 수 있는 참조 설정은 모두 <strong>${PRE.total.toLocaleString()}가지</strong>입니다. 이 설정들을 전부 다시 돌려본 결과가 아래 분포입니다.</p>`;
      h += '<div class="v5-hist" role="img" aria-label="참조 설정별 spec in Lot 수 분포">' + Object.keys(PRE.hist).map(Number).sort((x, y) => x - y).map(k => `<div class="${k === r.pass ? 'me' : ''}"><span style="height:${Math.max(3, Math.round(PRE.hist[k] / max * 100))}%"></span><b>${k}/${NF}</b><small>${PRE.hist[k].toLocaleString()}가지</small>${k === r.pass ? '<em>내 결과</em>' : ''}</div>`).join('') + '</div>';
      h += `<p>가장 좋은 결과는 spec in <strong>${PRE.best}/${NF}</strong>이고, 여기에 닿는 설정이 <strong>${PRE.bestCount}가지</strong>나 됩니다. 기준 판정(${esc(ruleText({ cuts: K.cuts, excl: K.excl }))})은 그 가운데 하나일 뿐입니다.</p>`;
      if (alt) h += `<p>예를 들어 ‘${esc(ruleText({ cuts: alt[0], excl: alt[1] }))}’도 결과는 똑같이 ${PRE.best}/${NF}입니다. 변화가 없던 Lot을 변곡점으로 보거나 정상 자재를 뺀 판정인데도 결과 숫자로는 구분되지 않습니다.</p>`;
      h += `<div class="v3-key"><b>그래서 판정은 결과가 아니라 근거로 평가합니다</b><p>${same ? '내 판정은 기준 판정과 같습니다. 위 근거 점검에서 판정마다 맞는 종류의 근거를 연결했는지도 함께 보세요.' : mineBest ? `내 결과는 가장 좋은 ${PRE.best}/${NF}이지만, 판정은 기준과 다른 곳이 있습니다. 결과가 좋았던 것이 판단이 맞아서인지, 우연히 같은 결과가 나온 것인지는 위 표의 항목별 판정이 말해 줍니다.` : `내 결과는 ${r.pass}/${NF}로, 가장 좋은 결과보다 ${PRE.best - r.pass} Lot이 더 spec out으로 남았습니다. 위 표에서 놓치거나 어긋난 항목이 어느 Lot의 참조를 흐렸는지 STEP 6-5의 결과표와 맞춰 보세요.`}</p></div>`;
    }
    $('v5-rv-same').innerHTML = h;
    // 막을 수 없는 Lot
    const res = V.replay(a.rule), first = p.runs[0], stay = res.lots.filter(l => !l.pass).map(l => l.n), extra = stay.filter(n => K.unavoidable.indexOf(n) < 0);
    $('v5-rv-limit').innerHTML = `<p>피드백 보정은 그 Lot을 측정한 뒤에야 이상을 알 수 있습니다. 그래서 아래 Lot은 어떤 참조 설정으로도 spec out입니다. 참조 설정이 바꿀 수 있는 것은 그 뒤 Lot입니다.</p>
      <div class="v3-tblwrap"><table class="v3-tbl"><thead><tr><th>Lot</th><th>막을 수 없는 이유</th><th>내 첫 예측</th></tr></thead><tbody>${K.unavoidable.map(n => `<tr><td>${LN(n)}</td><td>${K.cuts.indexOf(n) >= 0 ? '장비 변화가 처음 나타난 Lot입니다. 측정하기 전에는 바뀐 것을 알 수 없습니다.' : `척 ${K.chuck[n]} 웨이퍼 자체가 이상한 Lot입니다. 보정으로 줄일 수 있는 오차가 아닙니다.`}</td><td>${first ? (first.pred.indexOf(n) >= 0 ? '남는다고 예측함' : '남지 않는다고 예측함') : '–'}</td></tr>`).join('')}</tbody></table></div>`
      + (extra.length ? `<p>내 최종 설정에서는 여기에 더해 <strong>${lotsText(extra)}</strong>이 spec out으로 남았습니다. 이 Lot들은 막을 수 있었던 Lot입니다.</p>` : '<p>내 최종 설정에서 spec out으로 남은 Lot은 위의 막을 수 없는 Lot뿐입니다.</p>')
      + (first ? `<p class="small">첫 예측에서 실제와 달랐던 Lot: ${lotsText(first.miss)}</p>` : '');
    const hy = p.hypo;
    $('v5-rv-hypo').innerHTML = `<div class="v5-two"><div><h4>자료를 보기 전의 첫 가설</h4><p>${hy ? esc(hy.text) : '남기지 않음'}</p><small>${hy ? '확신: ' + CONF[hy.conf] : ''}</small></div><div><h4>최종 판정</h4><p>${esc(ruleText(a.rule))}</p><small>확신: ${CONF[a.conf]} · 판정을 ${p.attempts.length}번 확정함</small></div></div>`
      + (p.attempts.length > 1 ? `<h4 class="v3-sub">판정이 바뀐 과정</h4><div class="v3-tblwrap"><table class="v3-tbl v5-traj"><thead><tr><th>차수</th><th>참조 설정</th><th>기준과 일치</th><th>spec in</th><th>고치면서 적은 이유</th></tr></thead><tbody>${p.attempts.map(x => { const jr = judge(x).filter(q => !q.sub), rr = runOf(x); return `<tr><td>${x.no}차${x.no === fin.att ? ' (최종)' : ''}</td><td>${esc(ruleText(x.rule))}</td><td>${jr.filter(q => q.v[1] === 'ok').length}/${jr.length}</td><td>${rr ? rr.pass + '/' + NF : '돌리지 않음'}</td><td>${esc(x.rev || '–')}</td></tr>`; }).join('')}</tbody></table></div><p class="small">처음 판정과 고친 판정이 모두 남습니다. 무엇을 보고 생각을 바꿨는지가 이 실습에서 가장 값진 기록입니다.</p>` : '');
    $('v5-reflect').value = p.reflect || ''; if (p.reflect) status('v5-reflect-st', '남겼습니다.');
  }

  // ---------- 6-7 사수 보고 ----------
  const TARGETS = [[/레티클|마스크/, '레티클 담당', '레티클'], [/렌즈|노광기|스캐너|dose|노광\s*장비|장비\s*엔지니어/i, '노광기 담당', '노광기'], [/트랙|robot|로봇|반송/i, '트랙 담당', '트랙'], [/앞\s*공정|전\s*공정|이전\s*공정|증착|cmp|식각|박막|막\s*두께/i, '앞 공정 담당', '앞공정'], [/계측|측정\s*장비/, '계측 담당', '계측']];
  function parseReport(text, a) {
    // 문장으로 나눈 뒤, 한 문장에 요청이 둘 이상 이어지면(…요청하고, …요청합니다) 절로 다시 나눈다
    const sents = text.split(/(?<=[.!?。])\s+|\n+/).reduce((o, x) => o.concat(x.split(/(?<=(?:하고|하며|드리고|드리며))\s*,?\s+/)), []).map(s => s.trim()).filter(Boolean);
    const myEv = a ? a.rule.cuts.map(n => (matchEvent(a.cuts[n].cause) || {}).id).filter(Boolean) : [];
    const reqs = [];
    sents.forEach(s => {
      if (!/(요청|확인|공유|의뢰|부탁|문의|점검|알리|전달)/.test(s)) return;
      const tg = TARGETS.find(([re]) => re.test(s)); if (!tg) return;
      const e = matchEvent(s) || (tg[2] === '앞공정' || tg[2] === '계측' ? null : C.events.find(q => q.kind === tg[2] && myEv.indexOf(q.id) >= 0) || C.events.find(q => q.kind === tg[2]));
      const mine = tg[2] === '앞공정' ? !!(a && a.rule.excl.length) : tg[2] === '계측' ? false : !!(e && myEv.indexOf(e.id) >= 0);
      // 최종 확정 뒤(해설을 본 뒤)에는 데이터에서 확인된 원인과 견준다. 그 전에는 내 판정과만 견준다.
      const K = P().final ? V.key() : null, keyEv = K ? Object.values(K.events) : [];
      const real = !K ? mine : tg[2] === '앞공정' ? K.excl.length > 0 : tg[2] === '계측' ? false : !!(e && keyEv.indexOf(e.id) >= 0);
      reqs.push({ to: tg[1], text: s, event: e ? e.id : null, ok: real, st: real ? (K && !mine ? 'review' : 'ok') : (K && mine ? 'mine' : 'none') });
    });
    const nums = (text.match(/[-−]?\d+(\.\d+)?\s*(nm|ppm|μrad|urad|㎚)/gi) || []).length, lots = V.ai.lotsIn(text);
    return { reqs, nums, lots };
  }
  function askBack(pr, a) {
    const bad = pr.reqs.find(r => !r.ok);
    if (bad) { const e = C.events.find(q => q.id === bad.event);
      if (bad.st === 'mine') return { kind: 'ruled_out_by_review', q: `${bad.to}에게 요청하겠다고 했는데, STEP 6-6 해설에서 ${e ? `${TN(e.before)}의 ${e.kind} 작업 뒤에는 보정 전 오차가 이어서 바뀌지 않은 것으로` : '그쪽은 원인이 아닌 것으로'} 확인됐습니다. 해설을 본 지금도 그 요청을 보내겠습니까? 그렇다면 어떤 자료가 근거입니까?` };
      return { kind: 'unsupported', q: `${bad.to}에게 요청하겠다고 했는데, ${e ? `${TN(e.before)}의 ${e.kind} 작업 뒤에 Overlay가 바뀌었다는` : '그쪽이 원인이라는'} 근거가 어느 자료에 있습니까? 근거가 없다면 그 요청은 빼는 것이 맞습니다.` }; }
    if (P().final) { const K = V.key(), asked = pr.reqs.map(r => r.event), missE = Object.values(K.events).map(id => C.events.find(q => q.id === id)).filter(e => e && asked.indexOf(e.id) < 0)[0];
      if (missE) return { kind: 'missing_request', q: `STEP 6-6 해설에서 ${TN(missE.before)}의 ${missE.kind} 작업 바로 다음 Lot부터 보정 전 오차가 바뀐 것으로 확인됐습니다. 이 작업에 대해서는 누구에게 무엇을 확인해 달라고 하겠습니까?` };
      if (K.excl.length && !pr.reqs.some(r => r.to === '앞 공정 담당')) return { kind: 'missing_request', q: `이상 웨이퍼가 ${K.excl.map(LN).join(', ')}에 있었습니다. 이 자재들에 대해서는 누구에게 무엇을 확인해 달라고 하겠습니까?` }; }
    if (pr.nums < 2) return { kind: 'numbers', q: '보고에 숫자가 거의 없습니다. 어느 Lot부터 어떤 값이 얼마나 바뀌었는지, 숫자로 다시 말해 주겠습니까?' };
    if (!pr.reqs.length) return { kind: 'norequest', q: '원인은 알겠습니다. 그래서 누구에게 무엇을 확인해 달라고 요청할 겁니까?' };
    const mine = a ? a.rule.cuts.map(n => (matchEvent(a.cuts[n].cause) || {}).id) : [], other = C.events.find(e => mine.indexOf(e.id) < 0);
    return other ? { kind: 'ruledout', q: `${TN(other.before)}에도 ${other.kind} 작업이 있었습니다. 그 작업은 왜 원인에서 뺐습니까? 어떤 자료로 확인했습니까?` } : { kind: 'recur', q: '같은 일이 다시 생기면 더 빨리 알아챌 방법이 있겠습니까?' };
  }
  function drawReport() {
    const p = P(), it = V.board.items(), rp = p.report;
    $('v5-rep-ev').innerHTML = it.length ? it.map((e, i) => `<div class="v5-rep-e"><b>근거 ${i + 1}</b> ${esc(e.title)}<p>${esc(e.obs || '적어 둔 관찰 없음')}</p>${e.marks.length ? `<small>표시: ${e.marks.map(m => esc(V.board.markLabel(m))).join(', ')}</small>` : ''}</div>`).join('') : '<p class="small">담은 근거가 없습니다.</p>';
    const ta = $('v5-report'); if (rp && !ta.value) ta.value = rp.text;
    const out = $('v5-rep-out'); if (!rp) { out.innerHTML = ''; return; }
    out.innerHTML = `<h4 class="v3-sub">AI가 보고에서 뽑은 요청 사항</h4>` + (rp.reqs.length ? `<div class="v3-tblwrap"><table class="v3-tbl"><thead><tr><th>대상</th><th>요청 내용</th><th>근거와의 연결</th></tr></thead><tbody>${rp.reqs.map(r => `<tr><td>${esc(r.to)}</td><td>${esc(r.text)}</td><td><span class="v5-vd ${r.ok ? 'ok' : 'warn'}">${{ ok: P().final ? '확인된 원인과 이어짐' : '내 판정과 이어짐', review: '해설에서 확인된 원인과 이어짐', mine: '내 판정에는 있었지만 해설에서 원인이 아님', none: P().final ? '확인된 원인과 이어지지 않음' : '내 판정에 근거 없음' }[r.st || (r.ok ? 'ok' : 'none')]}</span></td></tr>`).join('')}</tbody></table></div>` : '<p class="small">보고에서 요청 사항을 찾지 못했습니다. 누구에게 무엇을 요청하는지 문장으로 적어 주세요.</p>')
      + `<p class="small">보고에 단위가 붙은 숫자는 ${rp.nums}개이고, ${rp.lots.length ? '언급한 Lot은 ' + rp.lots.map(LN).join(', ') + '입니다' : '언급한 Lot은 없습니다'}. ${P().final ? '요청은 STEP 6-6 해설에서 확인된 원인과 견줬습니다. ' : ''}잘못 뽑힌 요청이 있으면 보고 문장을 고쳐 다시 보내세요.</p>`
      + `<div class="mentor"><small>사수의 되물음</small><span>${esc(rp.q)}</span></div><div class="v5-form"><label class="v5-lab" for="v5-rep-a">내 답</label><textarea id="v5-rep-a" rows="3" placeholder="근거가 된 자료와 숫자를 들어 답해 보세요.">${esc(rp.a || '')}</textarea><div class="v5-row"><button type="button" class="primary" id="v5-rep-a-save">답 남기기</button><p class="status" id="v5-rep-a-st">${rp.a ? '남겼습니다. PART 7로 넘어가도 됩니다.' : ''}</p></div></div>`;
  }
  function sendReport() {
    const p = P(), text = $('v5-report').value.trim(), a = p.final ? p.attempts.find(x => x.no === p.final.att) : lastAtt();
    { const ti = V.textIssue(text, 40); if (ti) return status('v5-report-st', text.length < 40 ? '판단 근거와 후속 조치를 두세 문장 이상 적어 주세요.' : ti, true); }
    if (!V.ai.lotsIn(text).length || !/\d+(\.\d+)?\s*(nm|ppm|μrad|urad)/i.test(text)) return status('v5-report-st', '보고에 어느 Lot인지와 단위가 붙은 숫자가 하나 이상 들어가야 합니다. 듣는 사람이 확인할 수 있게, 어느 Lot부터 어떤 값이 얼마나 바뀌었는지 적어 주세요.', true);
    const pr = parseReport(text, a), q = askBack(pr, a), ver = (p.report ? p.report.ver : 0) + 1;
    p.report = { text, t: Date.now(), ver, reqs: pr.reqs, nums: pr.nums, lots: pr.lots, q: q.q, qKind: q.kind, a: '' };
    V.log('report', { ver, text, requests: pr.reqs.map(r => ({ to: r.to, ok: r.ok, st: r.st })), numbers: pr.nums, followup: q.kind, basis: p.final ? 'review' : 'own' });
    V.save(); status('v5-report-st', '보고를 보냈습니다. 아래에서 사수의 되물음에 답해 보세요.'); drawReport();
    if (V.ai.say) V.ai.say(`보고를 정리했습니다. 요청 사항 ${pr.reqs.length}건을 뽑았고${pr.reqs.some(r => !r.ok) ? ', 그 가운데 근거와 이어지지 않는 요청이 있습니다' : ''}. 가운데 화면에서 사수의 되물음에 답해 보세요.`, { kind: 'report' });
  }

  // ---------- 그리기와 이벤트 ----------
  function drawAll() { drawSit(); drawHypo(); drawTodo(); drawJudge(); drawRuns(); drawReview(); drawReport(); }
  function init() {
    if (!$('v5-tl')) return;
    drawAll();
    $('v5-hypo-save').addEventListener('click', saveHypo);
    $('v5-tl').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || locked()) return; const p = P();
      if (b.dataset.cut) { const n = +b.dataset.cut; if (p.cuts[n]) delete p.cuts[n]; else p.cuts[n] = { cause: '', comp: '', ev: [], why: '' }; V.log('mark_cut', { lot: n, on: !!p.cuts[n] }); }
      else if (b.dataset.ex) { const [n, w] = b.dataset.ex.split('-').map(Number); if (p.excl[n] && p.excl[n].chuck === w) delete p.excl[n]; else if (p.excl[n]) p.excl[n].chuck = w; else p.excl[n] = { chuck: w, ev: [], why: '' }; V.log('mark_excl', { lot: n, chuck: w, on: !!p.excl[n] }); }
      V.save(); status('v5-commit-st', ''); drawJudge();
    });
    const claimOf = el => { const a = el.closest('.v5-claim'); return a ? P()[a.dataset.k === 'cut' ? 'cuts' : 'excl'][+a.dataset.n] : null; };
    $('v5-claims').addEventListener('input', e => { const f = e.target.dataset.f, c = claimOf(e.target); if (!f || !c) return; c[f] = e.target.value; V.save();
      const rd = e.target.parentNode.querySelector('.v5-read'); if (rd) rd.textContent = f === 'cause' ? readCause(c.cause) : readComp(c.comp); });
    $('v5-claims').addEventListener('change', e => { const f = e.target.dataset.f, c = claimOf(e.target); if (f && c) V.log('claim_edit', { kind: e.target.closest('.v5-claim').dataset.k, lot: +e.target.closest('.v5-claim').dataset.n, field: f, text: c[f] }); });
    $('v5-claims').addEventListener('click', e => { const b = e.target.closest('[data-evid]'), c = b && claimOf(b); if (!c || locked()) return;
      const i = c.ev.indexOf(b.dataset.evid); if (i >= 0) c.ev.splice(i, 1); else c.ev.push(b.dataset.evid);
      V.log('claim_link', { kind: b.closest('.v5-claim').dataset.k, lot: +b.closest('.v5-claim').dataset.n, ev: b.dataset.evid, on: i < 0 }); V.save(); b.classList.toggle('on', i < 0); b.setAttribute('aria-pressed', i < 0); });
    $('v5-vic').addEventListener('input', e => { P().vic = e.target.value; V.save(); });
    $('v5-rev').addEventListener('input', e => { P().revDraft = e.target.value; V.save(); });
    $('v5-commit').addEventListener('click', commit);
    const edit = () => { const p = P(); if (p.final || p.attempts.length >= MAXA || !p.attempts.length) return; p.edit = true; V.log('decision_reopen', { after: p.attempts.length }); V.save(); drawJudge(); status('v5-commit-st', '타임라인과 판정 카드를 고칠 수 있습니다. 고친 뒤 무엇을 왜 바꿨는지 적고 다시 확정하세요.'); };
    $('v5-edit').addEventListener('click', edit);
    $('v5-revise').addEventListener('click', () => { edit(); if (window.V3) V3.go('s-6-4'); });
    $('v5-pred').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b || b.disabled) return; const n = +b.dataset.p, i = predSel.indexOf(n); if (i >= 0) predSel.splice(i, 1); else predSel.push(n); drawPred(); });
    $('v5-run').addEventListener('click', run);
    $('v5-final').addEventListener('click', finalize);
    $('v5-reflect-save').addEventListener('click', () => { const t = $('v5-reflect').value.trim(), ti = V.textIssue(t, 15); if (ti) return status('v5-reflect-st', ti, true); P().reflect = t; V.log('reflection', { text: t }); V.save(); status('v5-reflect-st', '남겼습니다.'); if (window.V3) V3.markDone('s-6-6'); });
    $('v5-report-send').addEventListener('click', sendReport);
    $('v5-rep-out').addEventListener('click', e => { if (!e.target.closest('#v5-rep-a-save')) return; const t = $('v5-rep-a').value.trim(), ti = V.textIssue(t, 12); if (ti) return status('v5-rep-a-st', ti, true); P().report.a = t; V.log('report_answer', { kind: P().report.qKind, text: t }); V.save(); status('v5-rep-a-st', '남겼습니다. PART 7로 넘어가도 됩니다.'); if (window.V3) V3.markDone('s-6-7'); });
    V.on(topic => { if (topic === 'board') { drawTodo(); drawClaims(); drawReport(); } });
    // 첫 가설을 남기기 전에는 자료를 뽑아 주지 않는다(자료를 보기 전의 생각을 남겨야 하므로)
    V.ai.handlers['data:after'] = t => {
      const p = P(); if (!p.final || V.ai.VIEW.test(t) || V.ai.VERB.test(t)) return null;
      const L = V.ai.lotsIn(t); if (!L.length || !/(왜|이유|맞아|맞나|맞지|변곡|이상\s*(자재|웨이퍼)|원인|아니야|아닌|spec\s*out|넘었)/i.test(t)) return null;
      const a = p.attempts.find(x => x.no === p.final.att), K = V.key(), n = L[0], rows = judge(a).filter(r => !r.sub && (r.item === `변곡점 ${LN(n)}` || r.item === `이상 자재 ${LN(n)}`));
      const head = 'STEP 6-6 해설을 기준으로 답합니다. 최종 확정 뒤라 판정 내용을 말씀드립니다.\n';
      if (rows.length) return { say: head + rows.map(r => `- **${r.item}**: 기준은 “${r.std}”, 내 판정은 “${r.mine}”(${r.v[0]})입니다. ${r.why}`).join('\n'), kind: 'review' };
      const un = K.unavoidable.indexOf(n) >= 0, after = K.excl.filter(m => n > m && n <= m + 3);
      return { say: head + `${LN(n)}${V.jo(n, '은', '는')} 기준 판정에서 변곡점도 이상 자재도 아닙니다. ` + (after.length && !C.lots[n - 1].pass ? `이 Lot이 기준을 넘은 것은 자재나 장비가 아니라, 앞선 ${after.map(LN).join(', ')}의 이상 웨이퍼가 참조에 섞여 보정값이 틀어졌기 때문입니다. STEP 6-5 결과표의 ‘참조한 Lot’ 열에서 확인할 수 있습니다.` : !C.lots[n - 1].pass ? '이 Lot이 기준을 넘었다면, 어떤 Lot을 참조해 보정값이 만들어졌는지를 보정 이력과 STEP 6-5 결과표의 ‘참조한 Lot’ 열에서 확인해 보세요.' : '이 Lot은 관리 기준 안에 있었습니다.'), kind: 'review' }; };
    V.ai.handlers.data = t => (!P().hypo && !(V.ai.CONCEPTQ.test(t) && !V.ai.VIEW.test(t) && !V.ai.VERB.test(t)) && V.ai.parseData(t) ? { say: '자료를 뽑기 전에, 먼저 **STEP 6-1에서 첫 가설**을 남겨 주세요. 자료를 보기 전의 생각을 남겨 두어야 나중에 어떤 자료가 생각을 바꿨는지 돌아볼 수 있습니다. 개념이나 용어는 지금도 물어볼 수 있습니다.', kind: 'gate' } : null);
  }
  V.p6 = { init, drawAll, judge, matchEvent, ruleText, parseReport, CONF };
})();
