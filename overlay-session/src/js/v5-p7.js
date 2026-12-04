/* PART 7 보정 모델: AI에게 실험을 맡기고(설정 하나, 한 가지만 바꾸기, 전체 탐색), 결과를 읽고, 고른 설정을 예측 뒤에 검증한다.
   계산은 사건 풀기와 같은 계산 코어가 한다. 학습자가 하는 일은 무엇을 바꿔 볼지 정하고 결과를 해석하는 것이다. */
(function () {
  'use strict';
  const V = window.V5, O = V.O, C = V.C, esc = V.esc, fx = V.fx, LN = V.LN;
  const $ = id => document.getElementById(id);
  const P = () => { const p = V.S.p7; if (!p.interp) p.interp = {}; if (p.interp.risk === undefined) p.interp.risk = p.interp.rsd || ''; if (!p.obs) p.obs = {}; return p; };
  const DEF = { N: 3, a: 0, k: 0, split: false, r: 0 }, MAXV = 3;
  const status = (id, msg, bad) => { const e = $(id); if (!e) return; e.textContent = msg || ''; e.classList.toggle('bad', !!bad); };
  const mean = O.util.mean;
  let FT = null, FV = null;
  const fixTrain = () => FT || (FT = O.caseFromPack(window.OVLFIX.train));
  const fixValid = () => {
    if (FV) return FV;
    const k = 'ovl-valid-v1', b = atob(window.OVLFIX.valid), u = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i) ^ k.charCodeAt(i % k.length);
    return (FV = O.caseFromPack(JSON.parse(new TextDecoder().decode(u))));
  };
  const keyOf = c => [c.N, c.a, c.k, c.split ? 1 : 0, c.r].join('|');
  const name = c => `N=${c.N}, a=${c.a}, k=${c.k}, 척 분리 ${c.split ? '예' : '아니오'}, r=${c.r}`;
  const cache = {};
  function score(ctl) {
    const k = keyOf(ctl); if (cache[k]) return cache[k];
    const m = O.evalCtl(C, ctl), tr = O.segScore([C, fixTrain()], ctl);
    return (cache[k] = { train: tr.left, mine: m.left, pass: m.pass, lefts: m.lefts, out: m.lots.map(l => l.pass), rsd: mean(m.lots.slice(0, C.nLots).map(l => Math.max(l.st.rsdX, l.st.rsdY))) });
  }
  const validScore = ctl => O.segScore([fixValid()], ctl).left;
  const base = () => score(DEF);
  const best = () => P().exps.slice().sort((a, b) => a.train - b.train)[0] || null;
  const NF = C.nLots + C.nFut;

  // ---------- 요청 해석 ----------
  const SEP = '\\s*(?:값)?\\s*(?:=|:|을|를|은|는|이|가|to)?\\s*', NUM = '(\\d*\\.\\d+|\\d+)';
  const RX = {
    N: [new RegExp('(?:^|[^a-z])n' + SEP + NUM + '(?![\\d.])', 'i'), /참조\s*(?:lot\s*)?(?:수|개수)\s*(?:=|:|을|를|은|는)?\s*(\d*\.\d+|\d+)/i, /직전\s*(\d+)\s*(?:lot|개)/i],
    a: [new RegExp('(?:^|[^a-z])a' + SEP + NUM + '(?![\\d.])', 'i'), /최근\s*가중(?:치)?\s*(?:=|:|을|를|은|는)?\s*(\d*\.\d+|\d+)/],
    k: [/(?:^|[^a-z])k\s*(?:=|:|을|를|은|는)\s*(\d*\.\d+|\d+)/i, /(?:^|[^a-z])k\s+(\d*\.\d+|\d+)(?![\d.])/i, /이상치\s*거르기\s*(?:=|:|을|를|은|는)?\s*(\d*\.\d+|\d+)/],
    r: [/(?:^|[^a-z])r\s*(?:=|:|을|를|은|는)\s*(\d*\.\d+|\d+)/i, /(?:^|[^a-z])r\s+(\d*\.\d+|\d+)(?![\d.])/i, /(?:이상\s*웨이퍼\s*빼기|rsd\s*기준)\s*(?:=|:|을|를|은|는)?\s*(\d*\.\d+|\d+)/i]
  };
  function parseCtl(t) {
    const c = {};
    ['N', 'a', 'k', 'r'].forEach(k => { for (const re of RX[k]) { const m = re.exec(t); if (m) { c[k] = +m[1]; break; } } });
    if (/척\s*분리|split/i.test(t)) c.split = !/척\s*분리.{0,8}(끄|아니|off|없이|안\s*하|빼고|해제)|split\s*(=|:)?\s*(false|off)/i.test(t);
    return c;
  }
  // 범위를 벗어난 값은 슬쩍 맞추지 않고, 쓸 수 있는 범위를 알려 준다
  const rangeIssue = c => { const o = [];
    if ('N' in c && !(Number.isInteger(c.N) && c.N >= 1 && c.N <= 5)) o.push('N(참조 수)은 1~5 사이 정수');
    if ('a' in c && !(c.a >= 0 && c.a <= 0.9)) o.push('a(최근 가중)는 0~0.9');
    if ('k' in c && c.k !== 0 && !(c.k >= 2 && c.k <= 8)) o.push('k(자동 이상치 거르기)는 0(끔) 또는 2~8');
    if ('r' in c && c.r !== 0 && !(c.r >= 4 && c.r <= 10)) o.push('r(이상 웨이퍼 빼기)은 0(끔) 또는 4~10');
    return o; };
  const RANGE = { N: [1, 2, 3, 4, 5], a: [0, 0.2, 0.4, 0.6, 0.8], k: [0, 2, 3, 4, 6], r: [0, 4, 6, 8, 10] }, STEP = { N: 1, a: 0.2, k: 1, r: 2 };
  const SWN = [['N', '(?:n|참조\\s*(?:lot\\s*)?수)'], ['a', '(?:a|최근\\s*가중)'], ['k', '(?:k|이상치\\s*거르기)'], ['r', '(?:r|이상\\s*웨이퍼\\s*빼기)']];
  const swPre = re => '(?:^|[^a-z가-힣])' + re + '\\s*(?:값)?\\s*(?:을|를|은|는|만|=|:)?\\s*';
  const swLoose = (re, t) => new RegExp(swPre(re) + '(?!\\d)[^,.]{0,14}(바꿔|바꾸|변화|움직|늘려|늘리|줄여|줄이|키워|키우|낮춰|낮추|올려|올리|스윕|비교)', 'i').test(t);
  function parseSweep(t) {
    for (const [p, re] of SWN) {
      const pre = swPre(re);
      let m = new RegExp(pre + '(\\d+(?:\\.\\d+)?)\\s*(?:부터|에서|~|–|-)\\s*(\\d+(?:\\.\\d+)?)', 'i').exec(t);
      if (!m && /(\d+(?:\.\d+)?)\s*(간격|씩|단위)/.test(t) && new RegExp(pre, 'i').test(t)) { const st = +/(\d+(?:\.\d+)?)\s*(간격|씩|단위)/.exec(t)[1], R0 = RANGE[p], vals = []; if (st > 0) { for (let v = R0[0]; v <= R0[R0.length - 1] + 1e-9 && vals.length < 12; v += st) vals.push(+v.toFixed(2)); return { p, vals }; } }
      if (m) { const lo = +m[1], hi = +m[2], sm = /(\d+(?:\.\d+)?)\s*(간격|씩|단위)/.exec(t), st = sm ? +sm[1] : STEP[p], vals = [];
        for (let v = lo; v <= hi + 1e-9 && vals.length < 12; v += st) vals.push(+v.toFixed(2)); return { p, vals }; }
      m = new RegExp(pre + '((?:\\d+(?:\\.\\d+)?\\s*[,/]\\s*)+\\d+(?:\\.\\d+)?)', 'i').exec(t);
      if (m) return { p, vals: m[1].split(/[,/]/).map(Number).filter(isFinite).slice(0, 12) };
      if (swLoose(re, t)) return { p, vals: RANGE[p], loose: true, also: SWN.filter(x => x[0] !== p && swLoose(x[1], t)).map(x => x[0]) };
    }
    if (/척\s*분리.{0,16}(비교|켜고\s*끄|유무|켰을\s*때와|했을\s*때와|바꿔)/.test(t)) return { p: 'split', vals: [false, true] };
    return null;
  }
  function clean(c) {
    const o = Object.assign({}, DEF, c), notes = [];
    o.N = Math.min(5, Math.max(1, Math.round(o.N))); o.a = Math.min(0.9, Math.max(0, +(+o.a).toFixed(2)));
    if (o.k !== 0) o.k = Math.min(8, Math.max(2, o.k)); if (o.r !== 0) o.r = Math.min(10, Math.max(4, o.r));
    if (o.k > 0 && o.N < 3) notes.push('k는 N이 3 이상일 때만 작동합니다. 이 설정에서는 k가 쓰이지 않습니다.');
    if (o.a > 0 && o.N === 1) notes.push('N이 1이면 참조가 하나뿐이라 a는 쓰이지 않습니다.');
    return { ctl: o, notes };
  }
  function record(ctl, kind, grp) {
    const p = P(), k = keyOf(ctl), old = p.exps.find(e => keyOf(e.ctl) === k); if (old) return old;
    const s = score(ctl), e = { id: 'X' + (p.exps.length + 1), t: Date.now(), ctl, train: s.train, mine: s.mine, pass: s.pass, kind, grp: grp || null, hyp: (p.hyp || '').trim() };
    p.exps.push(e); V.log('experiment', { exp: e.id, kind, ctl, train: +s.train.toFixed(3), hyp: e.hyp || undefined }); return e;
  }
  const isDef = c => keyOf(c) === keyOf(DEF);
  // 직접 움직여 본 손잡이만 센다(전체 탐색이 남긴 기록은 세지 않는다)
  const knobs = () => { const ex = P().exps.filter(e => e.kind !== 'grid'); return { base: ex.some(e => isDef(e.ctl)), N: ex.some(e => e.ctl.N !== 3), a: ex.some(e => e.ctl.a > 0), k: ex.some(e => e.ctl.k > 0), r: ex.some(e => e.ctl.r > 0), split: ex.some(e => e.ctl.split) }; };
  const KN = { N: 'N(참조 수)', a: 'a(최근 가중)', k: 'k(자동 이상치 거르기)', r: 'r(이상 웨이퍼 빼기)', split: '척 분리' };
  const d2 = v => fx(v, 2);
  const hypIssue = h => V.textIssue(h, 8) || (/(n|a|k|r|참조|가중|이상치|척|웨이퍼|rsd|lot|점수|변곡|평균|최근|조합|탐색|설정|오차|보정)/i.test(h) ? null : '어떤 설정값을 바꿔 무엇을 보려는지가 드러나게 적어 주세요.');
  const finalV = () => { const p = P(); return p.valid.find(v => v.exp === p.final) || (p.valid.length === 1 ? p.valid[0] : null); };
  const vcache = {}; const vscore = ctl => { const k = keyOf(ctl); return vcache[k] == null ? (vcache[k] = validScore(ctl)) : vcache[k]; };
  // 세 데이터의 구성: 설정값의 효과가 데이터에 따라 달라지는 이유를 읽기 위한 요약 (검증 데이터는 요약만 보여 준다)
  let PROF = null;
  function profiles() {
    if (PROF) return PROF;
    const wr = (l, w) => Math.max(l.stCh[w].rsdX, l.stCh[w].rsdY);
    const prof = (c, name, sc) => { const L = c.lots.slice(0, c.nLots), bad = []; let jump = 0;
      L.forEach(l => [1, 2].forEach(w => { if (wr(l, w) > 6.5 && wr(l, 3 - w) <= 6.5) bad.push(wr(l, w)); }));
      for (let i = 1; i < L.length; i++) { const d = {}; O.KEYS.forEach(k => { d[k] = L[i].rawEst[k] - L[i - 1].rawEst[k]; }); if (O.leftover(d) > 5) jump++; }
      return { name, lots: L.length, bad: bad.sort((x, y) => y - x), jump, gaps: L.length - 1, base: sc }; };
    return (PROF = [prof(C, '내 사건 (학습)', base().mine), prof(fixTrain(), '고정 데이터 (학습)', O.segScore([fixTrain()], DEF).left), prof(fixValid(), '검증 데이터', vscore(DEF))]);
  }
  // 채팅에 붙이는 표
  const XCAP = `<p class="v5-cap">학습 점수는 내 사건 10 Lot과 고정 40 Lot을 합쳐 센 값입니다. ‘내 사건만’은 그 가운데 내 사건(Lot4~Lot${C.nLots})만 센 값이고, ‘다시 돌리면’은 이 설정으로 Lot1~Lot${NF}을 다시 돌렸을 때 관리 기준 안에 드는 Lot 수입니다.</p>`;
  function xtab(ids, p) {
    const ex = ids.map(id => P().exps.find(e => e.id === id)).filter(Boolean), b = base(), d = document.createElement('div'); d.className = 'v5-card k-x';
    const lab = { N: 'N', a: 'a', k: 'k', r: 'r', split: '척 분리' }[p];
    d.innerHTML = `<div class="v5-card-b"><div class="v5-tw"><table class="v5-t"><thead><tr><th>${p ? lab : '설정'}</th><th class="n">학습 점수<small>nm</small></th><th class="n">지금 시스템 대비</th><th class="n">내 사건만<small>nm</small></th><th class="n">다시 돌리면</th></tr></thead><tbody>${ex.map(e => `<tr><td>${p ? (p === 'split' ? (e.ctl.split ? '예' : '아니오') : e.ctl[p]) : esc(name(e.ctl))}</td><td class="n"><b>${d2(e.train)}</b></td><td class="n">${d2(e.train - b.train)}</td><td class="n">${d2(e.mine)}</td><td class="n">spec in ${e.pass}/${NF}</td></tr>`).join('')}</tbody></table></div>${XCAP}</div>`;
    return d;
  }
  function detail(ctl) {
    const s = score(ctl), b = base(), d = document.createElement('div'); d.className = 'v5-card k-x';
    d.innerHTML = `<div class="v5-card-h"><span class="v5-kind">Lot별</span><b>내 사건 Lot4~Lot${C.nLots}의 남은 오차 (${esc(name(ctl))})</b></div><div class="v5-card-b"><div class="v5-tw"><table class="v5-t"><thead><tr><th>Lot</th><th class="n">지금 시스템<small>nm</small></th><th class="n">이 설정<small>nm</small></th><th class="n">차이</th><th>이 설정의 판정</th></tr></thead><tbody>${s.lefts.map((v, i) => `<tr><td>${LN(i + 4)}</td><td class="n">${d2(b.lefts[i])}</td><td class="n"><b>${d2(v)}</b></td><td class="n">${d2(v - b.lefts[i])}</td><td class="${s.out[i + 3] ? 'in' : 'out'}">${s.out[i + 3] ? 'spec in' : 'spec out'}</td></tr>`).join('')}</tbody></table></div><p class="v5-cap">남은 오차는 그 Lot에 건 보정값이 보정 전 오차를 얼마나 못 맞췄는지를 가장자리(135 mm)의 nm로 바꾼 값입니다. 점수는 Lot4부터 세기 때문에 Lot1~Lot3은 표에 없습니다.</p></div>`;
    return d;
  }
  V.aiExtras = V.aiExtras || {}; V.aiExtra = st => (st && V.aiExtras[st.type] ? V.aiExtras[st.type](st) : null);
  V.aiExtras.xtab = st => xtab(st.ids, st.p); V.aiExtras.xdetail = st => detail(st.ctl);

  const KDEF = { n: '**N**은 참조할 직전 Lot 수입니다. 범위는 1~5이고 지금 시스템은 3입니다. 늘리면 흔들림은 줄지만 바뀐 상태를 늦게 따라갑니다.', a: '**a**는 최근 가중입니다. 0이면 단순 평균이고, 클수록 최근 Lot을 더 믿습니다. 범위는 0~0.9이고 지금 시스템은 0입니다.', k: '**k**는 자동 이상치 거르기입니다. 참조 Lot 가운데 성분별 중앙값에서 기준폭의 k배 넘게 벗어난 Lot을 자동으로 뺍니다. 0이면 끄고, 2~8을 쓰며, N이 3 이상일 때만 작동합니다.', r: '**r**은 이상 웨이퍼 빼기입니다. 웨이퍼 rsd(X, Y 중 큰 값)가 r nm를 넘으면 그 웨이퍼를 참조에서 뺍니다. 0이면 끄고, 4~10을 씁니다.', split: '**척 분리**는 척 1, 척 2 웨이퍼의 보정 전 오차를 따로 구해 척마다 따로 보정하는 설정입니다. 지금 시스템은 쓰지 않습니다.' };
  const knobAsk = t => { const kn = /(?:^|[^a-z가-힣])(n|a|k|r)\s*(?:이|가|은|는|란|값)?\s*(뭐|무엇|무슨|뜻|의미)/i.exec(t) || (/척\s*분리.{0,8}(뭐|무엇|뜻|의미)/.test(t) ? [0, 'split'] : null); return kn ? KDEF[String(kn[1]).toLowerCase()] : null; };
  const mineModel = () => { const p = P(), f = finalV(); if (f) return f.ctl; const e = p.exps.find(x => x.id === p.pick); return e ? e.ctl : null; };
  // 막혔을 때: 아직 움직여 보지 않은 손잡이를 짚어 준다(무엇이 좋은지는 말하지 않는다)
  function nextStep() {
    const p = P(), kb = knobs();
    if (V.cur() === 's-7-5') return p.valid.length ? '검증 결과가 나왔으면 ‘02. 결과 해석하기’의 세 질문에 내 기록의 숫자를 넣어 답합니다. 필요한 숫자는 “내 모델의 Lot별 남은 오차 보여줘”처럼 요청해 뽑을 수 있습니다. 학습과 검증에서 줄어든 폭이 왜 다른지는 가운데 화면의 ‘세 데이터의 구성’ 표에서 단서를 찾아보세요.' : '실험한 설정 가운데 하나를 내 모델로 고르고, 검증 점수가 얼마쯤 나올지와 그 이유를 먼저 적은 뒤 ‘검증하기’를 누릅니다. 예측의 단서는 가운데 화면의 ‘세 데이터의 구성’ 표에 있습니다.';
    if (!kb.base) return '먼저 지금 시스템을 재현합니다. “지금 시스템 설정으로 학습 점수 계산해 줘”라고 요청하고, 가운데 화면의 기준 점수와 같은지 확인하세요.';
    const todo = ['N', 'a', 'r', 'split', 'k'].filter(x => !kb[x]);
    if (todo.length) { const x = todo[0], EXQ = { N: '“N을 1부터 5까지 바꿔서 비교해 줘”', a: '“a를 0부터 0.8까지 0.2 간격으로 비교해 줘”', r: '“r을 0, 4, 6, 8, 10으로 비교해 줘”', split: '“척 분리를 켰을 때와 껐을 때를 비교해 줘”', k: '“k를 0, 2, 3, 4, 6으로 비교해 줘”' };
      return `아직 **${KN[x]}**${V.joK(KN[x].replace(/\(.*\)/, ''), '을', '를')} 직접 움직여 보지 않았습니다. ${KDEF[x.toLowerCase()] || KDEF.split}\n이 값을 바꾸면 점수가 어떻게 될지와 그 이유를 가운데 화면의 ‘이번 실험에서 확인하려는 것’에 먼저 적고, ${EXQ[x]}처럼 요청해 보세요. 한 번에 한 가지만 바꿔야 무엇 때문에 점수가 변했는지 알 수 있습니다.`; }
    return '손잡이를 모두 한 번씩 움직여 봤습니다. 이제 효과가 컸던 것들을 합친 설정을 직접 시험해 보거나(예: “N=2, a=0.4, r=6으로 계산해 줘”), “대표값 조합을 전부 탐색해 줘”로 넓게 훑어볼 수 있습니다. 그다음 ‘03. 실험에서 읽은 것’에 숫자를 넣어 정리하세요.';
  }
  function pre(t) {
    if (/(힌트|막혔|막막|모르겠|어떻게\s*시작|어디서부터|뭐부터|무엇부터|뭘\s*(실험|바꿔)|무엇을\s*(실험|바꿔)|다음.{0,8}(실험|뭘|뭐|무엇)|이제\s*(뭘|뭐|무엇))/.test(t) && !Object.keys(parseCtl(t)).length) return { say: nextStep(), kind: 'hint' };
    if (/(왜|이유|굳이|꼭).{0,14}(가설|확인하려는|먼저\s*적|예측)|(가설|예측).{0,10}(왜|꼭|굳이|안\s*적|없이)/.test(t)) return { say: '결과를 보기 전에 생각을 적어 두어야, 결과가 나왔을 때 내 생각과 무엇이 달랐는지를 볼 수 있기 때문입니다. 결과를 먼저 보면 어떤 결과든 그럴 듯하게 느껴져서 배운 것이 남지 않습니다.\n현업에서 조건을 바꾸는 실험을 할 때도 무엇을 확인하려는 실험인지를 먼저 적습니다. 가설은 맞히는 칸이 아니고 틀려도 됩니다. 어떤 설정값을 바꾸면 무엇이 어떻게 될 것 같은지 한 줄이면 됩니다.', kind: 'method' };
    if (/(왜|이유|때문)/.test(t) && /(점수|좋아|나빠|낮아|높아|줄어|줄었|늘어|늘었|차이|효과|달라|다른|다르|그대로|안\s*변|변하지|똑같|같아)/.test(t) && !(V.ai.faq && V.ai.faq(t)))
      return { say: '왜 그렇게 나왔는지를 찾는 것이 이 스텝의 해석이라, 제가 대신 답하지 않습니다. 단서를 찾는 순서는 이렇습니다.\n- 그 설정의 **Lot별 남은 오차**를 지금 시스템과 나란히 놓고, 어느 Lot에서 줄거나 늘었는지 봅니다.\n- 그 Lot이 PART 6에서 본 변곡점, 이상 웨이퍼가 든 Lot, 그 바로 뒤 Lot 가운데 어디에 해당하는지 맞춰 봅니다.\n- 그 설정값의 뜻(STEP 7-2)과 이어서 내 말로 설명해 봅니다.\n요청 예: “N=2의 Lot별 남은 오차 보여줘”' + (V.cur() === 's-7-5' ? '\n학습과 검증에서 줄어든 폭이 다른 이유는 가운데 화면의 ‘세 데이터의 구성’ 표에서 찾아보세요.' : ''), kind: 'method' };
    return null;
  }
  function handler(t) {
    const p = P(), hi = hypIssue(p.hyp || ''), hasHyp = !hi, b = base(), step = V.cur();
    const needHyp = { say: (p.hyp || '').trim() ? `가운데 화면에 적은 ‘이번 실험에서 확인하려는 것’을 실험 기록으로 남기기 어렵습니다. ${hi}\n예: “최근 Lot을 더 믿으면 변곡점 뒤를 빨리 따라갈 것 같다. a를 키워 본다.”` : '실험을 돌리기 전에, 가운데 화면(STEP 7-4)의 **이번 실험에서 확인하려는 것**을 한 줄로 적어 주세요. 어떤 설정값을 바꾸면 무엇이 어떻게 될 것 같은지를 적습니다. 결과와 함께 기록됩니다.', kind: 'gate' };
    if (/검증/.test(t) && /(데이터|구간|자료|lot)/i.test(t) && /(보여|뽑아|알려|줘|볼\s*수|뭐가|어떤|어떻게\s*생)/.test(t) && !/(뭐야|무슨\s*뜻|왜\s*나)/.test(t)) return { say: '검증 데이터는 **점수와 구성 요약**만 볼 수 있습니다. Lot별 값까지 보면서 설정을 고르면 검증 데이터에 맞추게 되어, 처음 보는 데이터로 확인한다는 뜻이 사라지기 때문입니다.\n구성 요약(Lot 수, 이상 웨이퍼 수, 큰 변화 횟수)은 STEP 7-5의 ‘세 데이터의 구성’ 표에 있고, 검증 데이터 줄은 첫 검증을 돌린 뒤에 열립니다.', kind: 'refuse' };
    if (/검증/.test(t) && /(해\s*줘|돌려|계산|점수\s*(알려|보여))/.test(t)) return { say: '검증은 세 번으로 제한되어 있어서 채팅으로는 돌리지 않습니다. 가운데 화면(STEP 7-5)에서 설정을 고르고, 검증 점수 예측과 이유를 적은 뒤 ‘검증하기’를 눌러 주세요.', kind: 'redirect' };
    if (/실험.{0,12}(지워|삭제|없애|취소)|(지워|삭제).{0,6}실험/.test(t)) return { say: '실험 기록은 지우지 않습니다. 잘못 돌린 실험도 무엇을 시도했는지 보여 주는 과정의 일부로 남습니다. 같은 설정을 다시 요청하면 새로 쌓이지 않고 앞선 기록을 그대로 씁니다.', kind: 'refuse' };
    { const m = /(\d{1,2})\s*번(?:째)?\s*실험/.exec(t); if (m && /(보여|다시|결과|어땠|뭐였|알려|뜯어|lot)/i.test(t)) { const e = p.exps[+m[1] - 1];
      if (!e) return { say: `실험 기록에 ${m[1]}번은 없습니다. 지금까지 ${p.exps.length}건을 남겼습니다.`, kind: 'clarify' };
      if (/(lot|뜯어|남은\s*오차)/i.test(t)) return { say: `${m[1]}번 실험(${name(e.ctl)})의 Lot별 남은 오차입니다.`, node: () => detail(e.ctl), store: { type: 'xdetail', ctl: e.ctl }, kind: 'data' };
      return { say: `${m[1]}번 실험은 **${name(e.ctl)}**이고 학습 점수는 **${d2(e.train)} nm**입니다.${e.hyp ? ` 확인하려던 것: “${e.hyp}”` : ''}`, node: () => xtab([e.id]), store: { type: 'xtab', ids: [e.id] }, kind: 'data' }; } }
    const ctlIn = parseCtl(t), issues = rangeIssue(ctlIn);
    const target = () => { if (Object.keys(ctlIn).length && !issues.length) return clean(ctlIn).ctl; if (/(내|고른|최종|검증한)\s*(모델|설정)/.test(t) && mineModel()) return mineModel(); if (/(가장|제일)\s*좋|최고|best|베스트/i.test(t) && best()) return best().ctl; if (step === 's-7-5' && mineModel()) return mineModel(); const last = p.exps[p.exps.length - 1]; return last ? last.ctl : DEF; };
    if (/rsd/i.test(t) && !/r\s*(=|을|를)\s*\d/i.test(t) && !/rsd\s*기준\s*\d/i.test(t)) { const c = target(), s = score(c);
      return { say: `내 사건 10 Lot의 rsd 평균(X, Y 중 큰 쪽)입니다.\n- 지금 시스템: **${d2(b.rsd)} nm**\n- ${name(c)}: **${d2(s.rsd)} nm**\n왜 이렇게 나오는지는 STEP 7-1의 내용과 함께 직접 해석해 보세요.`, kind: 'data' }; }
    if (/(lot\s*(별|마다)|어느\s*lot|뜯어|남은\s*오차).{0,24}(보여|알려|뽑아|표|어때|비교)|lot\s*별\s*남은/i.test(t)) { const c = target();
      V.log('experiment_detail', { ctl: c }); return { say: `${name(c)}의 Lot별 남은 오차입니다. 지금 시스템과 나란히 놓았습니다.`, node: () => detail(c), store: { type: 'xdetail', ctl: c }, kind: 'data' }; }
    if (/(전체|모든|전부)\s*(조합|경우|설정)|조합.{0,6}(전부|모두|전체)|탐색|최적화|베이지안|bayes|그리드|grid|자동으로\s*찾|알아서\s*찾/i.test(t)) {
      const kb = knobs(), need = [!kb.base && '지금 시스템 재현', !kb.N && 'N', !kb.a && 'a', !(kb.r || kb.k || kb.split) && 'r, k, 척 분리 가운데 하나'].filter(Boolean);
      if (need.length) return { say: `탐색은 손잡이를 직접 움직여 본 뒤에 하는 것이 순서입니다. 아직 해 보지 않은 것이 있습니다: **${need.join(', ')}**.\n각 손잡이가 점수를 어떻게 바꾸는지 먼저 봐 두어야, 탐색이 찾아 준 설정이 왜 좋은지 해석할 수 있습니다. 탐색이 남긴 기록은 ‘직접 움직여 본 것’으로 치지 않습니다.`, kind: 'gate' };
      if (!hasHyp) return needHyp;
      return new Promise(res => {
        const G = O.CTL_GRID, out = []; let i = 0;
        const stepF = () => { const t0 = Date.now(); while (i < G.length && Date.now() - t0 < 40) { const c = G[i++]; out.push([c, score(c).train]); } if (i < G.length) setTimeout(stepF, 0); else done(); };
        const done = () => { out.sort((x, y) => x[1] - y[1]); const grp = 'G' + Date.now(), top = out.slice(0, 5).map(([c]) => record(c, 'grid', grp)); p.hyp = ''; V.save(); draw();
          res({ say: `대표값 조합 **${G.length}가지**를 계산했습니다(N 1~5, a 0~0.8의 0.2 간격, k 0·2·3·4·6, 척 분리 예·아니오, r 0·6). 학습 점수가 낮은 순서로 상위 5개를 실험 기록에 남겼습니다. 가장 낮은 것은 ${name(top[0].ctl)}의 **${d2(top[0].train)} nm**입니다.\n대표값만 훑은 것이라 그 사이 값(예: r=4, a=0.9)은 들어 있지 않습니다. 더 나은 값이 사이에 있을 수 있으니 직접 시험해 볼 수 있습니다. 조합이 훨씬 많을 때는 앞선 결과를 보고 다음 값을 고르는 베이지안 최적화를 씁니다.\n학습 점수가 가장 낮다는 것은 **이 학습 데이터에서** 가장 잘 맞았다는 뜻입니다. 다른 데이터에서도 그런지는 STEP 7-5에서 검증합니다.`, node: () => xtab(top.map(e => e.id)), store: { type: 'xtab', ids: top.map(e => e.id) }, kind: 'grid' }); };
        setTimeout(stepF, 30);
      });
    }
    { const ka = knobAsk(t); if (ka) return { say: ka + ' (STEP 7-2)\n점수에 어떤 영향을 주는지는 실험으로 확인해 보세요.', kind: 'concept' }; }
    if (/(실험\s*(기록|목록|결과)|지금까지\s*(한|돌린)).{0,8}(보여|알려|뭐)/.test(t)) return { say: p.exps.length ? `실험 기록은 가운데 화면(STEP 7-4)의 ‘02. 실험 기록’에 있습니다. 지금까지 ${p.exps.length}건을 남겼습니다.` : '아직 남긴 실험이 없습니다. “지금 시스템 설정으로 학습 점수 계산해 줘”부터 요청해 보세요.', kind: 'redirect' };
    let sw = parseSweep(t); if (sw && sw.loose && sw.p in ctlIn) sw = null;
    if (!Object.keys(ctlIn).length && !sw && /(?:^|[^a-z가-힣])(n|a|k|r|참조\s*수|최근\s*가중|척\s*분리)\s*(?:을|를|이|가|값을)?\s*(줄이|늘리|키우|올리|낮추|바꾸|켜|끄).{0,6}(면|으면).{0,14}(어떻게|어때|될까|되나|좋아|나아)/i.test(t))
      return { say: '그 예상이 맞는지는 실험으로 확인하는 것이 이 스텝의 일입니다. 먼저 어떻게 될지와 그 이유를 가운데 화면의 ‘이번 실험에서 확인하려는 것’에 적고, 값을 바꿔 가며 비교해 달라고 요청하세요.\n예: “N을 1부터 5까지 바꿔서 비교해 줘”, “a를 0부터 0.8까지 0.2 간격으로”', kind: 'method' };
    if (!sw && !('r' in ctlIn) && !('k' in ctlIn) && /(이상\s*웨이퍼\s*빼기|이상치\s*거르기|(?:^|[^a-z가-힣])[rk])\s*(?:을|를|도)?\s*(켜|사용|적용|넣)/i.test(t)) { const isR = /이상\s*웨이퍼|(?:^|[^a-z가-힣])r\s*(?:을|를|도)?\s*(켜|사용|적용|넣)/i.test(t);
      return { say: isR ? '**r(이상 웨이퍼 빼기)**은 켜고 끄는 것이 아니라, rsd가 몇 nm를 넘는 웨이퍼를 뺄지 **값**을 정해야 합니다. 4~10 사이에서 골라 주세요.\n예: “r=6으로 계산해 줘”, 여러 값을 견주려면 “r을 4, 6, 8, 10으로 비교해 줘”' : '**k(자동 이상치 거르기)**는 기준폭의 몇 배를 넘는 Lot을 뺄지 **값**을 정해야 합니다. 2~8 사이에서 골라 주세요.\n예: “k=3으로 계산해 줘”, 여러 값을 견주려면 “k를 2, 3, 4, 6으로 비교해 줘”', kind: 'clarify' }; }
    if (issues.length && !sw) return { say: `쓸 수 있는 범위를 벗어난 값이 있습니다. ${issues.join(', ')}입니다. 범위 안의 값으로 다시 요청해 주세요. (STEP 7-2)`, kind: 'clarify' };
    if (sw) {
      const swBad = sw.p === 'split' ? [] : [...new Set([].concat(...sw.vals.map(v => rangeIssue({ [sw.p]: v }))))];
      if (swBad.length) return { say: `비교하려는 값 가운데 쓸 수 있는 범위를 벗어난 것이 있습니다. ${swBad.join(', ')}입니다. 범위 안의 값으로 다시 요청해 주세요.`, kind: 'clarify' };
      if (!hasHyp) return needHyp;
      const rest = Object.assign({}, ctlIn); delete rest[sw.p]; if (rangeIssue(rest).length) return { say: `함께 말한 값이 범위를 벗어났습니다. ${rangeIssue(rest).join(', ')}입니다.`, kind: 'clarify' };
      const from = /(가장|제일)\s*좋|최고|best|베스트/i.test(t) && best() ? best().ctl : DEF, grp = 'S' + Date.now();
      const ex = sw.vals.map(v => record(clean(Object.assign({}, from, rest, { [sw.p]: v })).ctl, 'sweep', grp)); p.hyp = ''; V.save(); draw();
      const fixed = Object.assign({}, from, rest), others = ['N', 'a', 'k', 'split', 'r'].filter(x => x !== sw.p).map(x => (x === 'split' ? `척 분리 ${fixed.split ? '예' : '아니오'}` : `${x}=${fixed[x]}`)).join(', ');
      return { say: `**${sw.p === 'split' ? '척 분리' : sw.p}**만 바꿔 가며 계산했습니다. 나머지는 ${others}로 두었습니다. 실험 기록에 ${ex.length}건을 남겼습니다.` + (sw.also && sw.also.length ? `\n${sw.also.join(', ')}도 함께 말씀하셨지만, 한 번에 한 가지만 바꿔야 무엇 때문에 점수가 변했는지 알 수 있어 ${sw.p}부터 했습니다. ${sw.also.join(', ')}${V.joK(sw.also[sw.also.length - 1], '은', '는')} 확인하려는 것을 새로 적고 따로 요청해 주세요.` : ''), node: () => xtab(ex.map(e => e.id), sw.p), store: { type: 'xtab', ids: ex.map(e => e.id), p: sw.p }, kind: 'sweep' };
    }
    if (!Object.keys(ctlIn).length && /((가장|제일)\s*(좋|나은|낮)|최적|추천|뭘\s*골라|무엇을\s*골라|어떤\s*설정.{0,10}(골라|좋|써야|고를))/.test(t)) {
      const bs = best();
      return { say: !bs ? '아직 실험한 설정이 없습니다. 먼저 지금 시스템 설정부터 계산해 보세요.' : `어떤 설정을 쓸지는 제가 정하지 않습니다. 지금까지 실험한 ${p.exps.length}건 가운데 학습 점수가 가장 낮은 것은 **${name(bs.ctl)}**(${d2(bs.train)} nm)입니다.\n다만 학습 점수가 가장 낮다는 것은 이 학습 데이터에서 가장 잘 맞았다는 뜻일 뿐입니다. 점수가 비슷한 설정이 여럿이면, 어느 쪽이 처음 보는 데이터에서도 통할지 이유를 세워 고르고 STEP 7-5에서 검증하세요.`, kind: 'refuse' };
    }
    const c = ctlIn, isBase = /지금\s*시스템|현재\s*(시스템|설정)|기본\s*설정|기준선|기준\s*(점수|설정)|baseline|그대로/i.test(t);
    if (Object.keys(c).length || isBase) {
      if (!/(계산|점수|해\s*줘|돌려|구해|어때|해\s*봐|보여|알려|으로$|로$|켜|끄|분리|하고|해서|set)/i.test(t) && !isBase && !(t.length <= 48 && !/(뭐|무엇|뜻|의미|왜)/.test(t))) return null;
      const fromBest = /(가장|제일)\s*좋|최고|best|베스트/i.test(t) && best() ? best().ctl : DEF, cl = clean(Object.assign({}, fromBest, c)), def = isDef(cl.ctl);
      if (!def && !hasHyp) return needHyp;
      const e = record(cl.ctl, def ? 'baseline' : 'single'); if (!def) p.hyp = ''; V.save(); draw();
      const miss = ['N', 'a', 'k', 'split', 'r'].filter(x => !(x in c));
      return { say: def ? `지금 시스템 설정(${name(DEF)})의 학습 점수는 **${d2(e.train)} nm**입니다. 가운데 화면의 기준 점수와 같은지 확인해 보세요. 실험 기록에 ${e.id.replace('X', '#')}로 남겼습니다.`
        : `**${name(cl.ctl)}**의 학습 점수는 **${d2(e.train)} nm**입니다. 지금 시스템(${d2(b.train)} nm)보다 ${d2(Math.abs(e.train - b.train))} nm ${e.train < b.train ? '낮습니다' : '높습니다'}. 내 사건 10 Lot만 보면 ${d2(e.mine)} nm이고, 이 설정으로 Lot1~Lot${NF}을 다시 돌리면 spec in은 ${e.pass}/${NF}입니다. 실험 기록에 ${e.id.replace('X', '#')}로 남겼습니다.`
          + (miss.length && miss.length < 5 ? `\n말하지 않은 설정값은 ${fromBest === DEF ? '지금 시스템 값' : '가장 좋았던 설정의 값'}으로 두었습니다.` : '') + (cl.notes.length ? '\n' + cl.notes.join(' ') : ''), kind: 'experiment' };
    }
    return null;
  }

  // ---------- 가운데 화면: 7-4 ----------
  function drawExps() {
    const p = P(), box = $('v5-x-table'); if (!box) return;
    const b = base(), bst = best();
    $('v5-x-base').innerHTML = `지금 시스템(${name(DEF)})의 학습 점수는 <strong>${d2(b.train)} nm</strong>입니다. 이 값은 플랫폼이 미리 계산해 둔 기준 점수입니다. AI에게 같은 설정을 계산시켜 이 값이 나오는지부터 확인하세요. 계산 도구가 맞는지 먼저 확인하는 PART 5의 순서 그대로입니다.`;
    if (!p.exps.length) box.innerHTML = '<p class="locked">아직 실험이 없습니다. 오른쪽 AI에게 “지금 시스템 설정으로 학습 점수 계산해 줘”부터 요청해 보세요.</p>';
    else box.innerHTML = `<div class="v5-tw"><table class="v5-t exp"><thead><tr><th>#</th><th class="n">N</th><th class="n">a</th><th class="n">k</th><th>척 분리</th><th class="n">r</th><th class="n">학습 점수<small>nm</small></th><th class="n">지금 시스템 대비</th><th class="n">내 사건만<small>nm</small></th><th class="n">다시 돌리면</th><th>확인하려던 것</th></tr></thead><tbody>${p.exps.map((e, i) => `<tr class="${bst && e.id === bst.id ? 'best' : ''}"><td>${i + 1}${isDef(e.ctl) ? '<small>지금 시스템</small>' : e.kind === 'grid' ? '<small>탐색</small>' : ''}</td><td class="n">${e.ctl.N}</td><td class="n">${e.ctl.a}</td><td class="n">${e.ctl.k}</td><td>${e.ctl.split ? '예' : '아니오'}</td><td class="n">${e.ctl.r}</td><td class="n"><b>${d2(e.train)}</b>${bst && e.id === bst.id ? '<small>가장 낮음</small>' : ''}</td><td class="n">${d2(e.train - b.train)}</td><td class="n">${d2(e.mine)}</td><td class="n">${e.pass}/${NF}</td>${i > 0 && e.hyp && e.hyp === p.exps[i - 1].hyp ? '<td class="tx same">위와 같음</td>' : `<td class="tx">${esc(e.hyp || '–')}</td>`}</tr>`).join('')}</tbody></table></div>${XCAP}`;
    const kb = knobs();
    document.querySelectorAll('.v5-todo[data-todo="exp"]').forEach(ul => { ul.innerHTML = [['지금 시스템을 재현해 기준 점수와 같은지 확인했다', kb.base], ['N(참조 수)을 직접 바꿔 봤다', kb.N], ['a(최근 가중)를 직접 바꿔 봤다', kb.a], ['r(이상 웨이퍼 빼기)이나 척 분리를 직접 켜 봤다', kb.r || kb.split], ['k(자동 이상치 거르기)를 직접 켜 봤다', kb.k]].map(([t, ok]) => `<li class="${ok ? 'ok' : ''}"><i aria-hidden="true"></i>${t}<span class="sr">${ok ? ' (완료)' : ' (아직)'}</span></li>`).join(''); });
    $('v5-x-hyp').value = p.hyp || ''; const ob = p.obs || {}; if (document.activeElement !== $('v5-x-o1')) $('v5-x-o1').value = ob.a || ''; if (document.activeElement !== $('v5-x-o2')) $('v5-x-o2').value = ob.b || ''; if (ob.t) status('v5-x-ost', '남겼습니다. STEP 7-5에서 설정을 골라 검증합니다.');
  }
  function saveObs() {
    const p = P(), a = $('v5-x-o1').value.trim(), b = $('v5-x-o2').value.trim(), kb = knobs(), bad = m => status('v5-x-ost', m, true);
    const need = [!kb.base && '지금 시스템 재현', !kb.N && 'N', !kb.a && 'a', !(kb.r || kb.k || kb.split) && 'r, k, 척 분리 가운데 하나'].filter(Boolean);
    if (need.length) return bad(`읽은 것을 정리하기 전에 실험이 더 필요합니다. 아직 직접 해 보지 않은 것: ${need.join(', ')}. 위 점검표를 확인하세요.`);
    const ia = V.textIssue(a, 15), ib = V.textIssue(b, 15);
    if (ia || ib) return bad(`${ia ? '첫째' : '둘째'} 질문: ${ia || ib}`);
    if (!/\d/.test(a) || !/\d/.test(b)) return bad(`${!/\d/.test(a) ? '첫째' : '둘째'} 질문의 답에 숫자가 없습니다. 실험 기록의 점수를 넣어, 무엇이 얼마에서 얼마로 달라졌는지 적어 주세요.`);
    p.obs = { a, b, t: Date.now() }; V.log('experiment_reading', { a, b }); V.save(); status('v5-x-ost', '남겼습니다. STEP 7-5에서 설정을 골라 검증합니다.'); if (window.V3) V3.markDone('s-7-4');
  }

  // ---------- 가운데 화면: 7-5 ----------
  function drawData() {
    const box = $('v5-v-data'); if (!box) return; const p = P(), pr = profiles(), open = p.valid.length > 0;
    box.innerHTML = `<h4 class="v3-sub">세 데이터의 구성</h4><div class="v5-tw"><table class="v5-t"><thead><tr><th>데이터</th><th class="n">Lot 수</th><th>한 장만 rsd가 큰 웨이퍼</th><th>직전 Lot보다 5 nm 넘게 바뀐 곳</th><th class="n">지금 시스템 점수<small>nm</small></th></tr></thead><tbody>${pr.map((q, i) => (i === 2 && !open) ? `<tr><td>${q.name}</td><td class="n">${q.lots}</td><td colspan="3" class="tx same">첫 검증을 돌리면 열립니다</td></tr>` : `<tr><td>${q.name}</td><td class="n">${q.lots}</td><td>${q.bad.length}장${q.bad.length ? ` (rsd ${q.bad.map(v => fx(v, 1)).join(', ')} nm)` : ''}</td><td>Lot 사이 ${q.gaps}곳 가운데 ${q.jump}곳</td><td class="n">${d2(q.base)}</td></tr>`).join('')}</tbody></table></div><p class="v5-cap">‘5 nm 넘게 바뀐 곳’은 보정 전 오차가 직전 Lot보다 가장자리 기준 5 nm 넘게 달라진 횟수입니다. 장비 변화와 이상 웨이퍼가 모두 여기에 잡힙니다. 설정값이 얼마나 효과를 내는지는 데이터에 이런 일이 얼마나 들어 있는지에 따라 달라집니다.</p>`;
  }
  function drawValid() {
    const p = P(), box = $('v5-v-pick'); if (!box) return;
    drawData();
    const b = base(), left = MAXV - p.valid.length, list = p.exps.filter(e => !isDef(e.ctl)).sort((x, y) => x.train - y.train).slice(0, 8), vdone = id => p.valid.some(v => v.exp === id);
    box.innerHTML = list.length ? `<div class="v5-tw"><table class="v5-t exp"><thead><tr><th>설정</th><th class="n">학습 점수<small>nm</small></th><th class="n">지금 시스템 대비</th><th></th></tr></thead><tbody>${list.map(e => `<tr class="${p.pick === e.id ? 'best' : ''}"><td>${esc(name(e.ctl))}</td><td class="n"><b>${d2(e.train)}</b></td><td class="n">${d2(e.train - b.train)}</td><td>${vdone(e.id) ? '<span class="v5-vd">검증함</span>' : `<button type="button" class="v5-chip${p.pick === e.id ? ' on' : ''}" data-pick="${e.id}" aria-pressed="${p.pick === e.id}"${left <= 0 ? ' disabled' : ''}>${p.pick === e.id ? '검증할 설정으로 고름' : '이 설정을 검증'}</button>`}</td></tr>`).join('')}</tbody></table></div><p class="small">내가 실험한 설정 가운데 학습 점수가 낮은 순서로 8개까지 보입니다. 지금 시스템 설정은 비교 기준이라 목록에 넣지 않았습니다.</p>` : '<p class="locked">STEP 7-4에서 지금 시스템과 다른 설정을 먼저 실험하세요.</p>';
    const canRun = left > 0 && !!p.pick && !vdone(p.pick);
    $('v5-v-run').disabled = !canRun; $('v5-v-run').textContent = `검증하기 (남은 ${Math.max(0, left)}회)`; $('v5-v-pred').disabled = left <= 0; $('v5-v-why').disabled = left <= 0;
    const out = $('v5-v-out'), fv = finalV();
    if (!p.valid.length) out.innerHTML = '';
    else { const bv = p.valid[0].baseValid;
      out.innerHTML = `<h4 class="v3-sub">검증 결과</h4><div class="v5-tw"><table class="v5-t exp"><thead><tr><th>설정</th><th class="n">학습 점수<small>nm</small></th><th class="n">검증 점수<small>nm</small></th><th class="n">내 예측<small>nm</small></th><th class="n">예측과의 차이</th><th>최종 모델</th></tr></thead><tbody><tr><td>지금 시스템<small>${esc(name(DEF))}</small></td><td class="n">${d2(b.train)}</td><td class="n">${d2(bv)}</td><td class="n">–</td><td class="n">–</td><td></td></tr>${p.valid.map((v, i) => `<tr class="${fv === v ? 'best' : ''}"><td>${i + 1}번째 검증<small>${esc(name(v.ctl))}</small></td><td class="n">${d2(v.train)}</td><td class="n"><b>${d2(v.valid)}</b></td><td class="n">${d2(v.pred)}</td><td class="n">${d2(v.valid - v.pred)}</td><td><button type="button" class="v5-chip${fv === v ? ' on' : ''}" data-final="${v.exp}" aria-pressed="${fv === v}"${p.done ? ' disabled' : ''}>${fv === v ? '최종 모델' : '최종 모델로 정하기'}</button></td></tr>`).join('')}</tbody></table></div>`
        + (fv ? `<p>최종 모델(${esc(name(fv.ctl))})은 <strong>학습 데이터에서 ${d2(b.train)} → ${d2(fv.train)} nm</strong>, <strong>검증 데이터에서 ${d2(bv)} → ${d2(fv.valid)} nm</strong>가 됐습니다. 두 데이터에서 줄어든 폭이 같은지, 다르다면 왜 다른지를 위 ‘세 데이터의 구성’ 표와 함께 아래 해석에 적어 보세요.</p>` : '<p class="v5-next">검증한 설정이 둘 이상입니다. 어느 것을 최종 모델로 할지 표에서 정해 주세요. 왜 그것을 골랐는지는 아래 해석에 적습니다.</p>')
        + (p.valid.length > 1 ? '<p class="small">검증 점수를 보고 최종 모델을 고르면, 그만큼은 검증 데이터도 고르는 데 쓴 셈입니다. 그래서 검증 횟수를 세 번으로 묶어 두었습니다.</p>' : ''); }
    const it = p.interp; ['gap', 'limit', 'risk'].forEach(k => { const el = $('v5-i-' + k); if (document.activeElement !== el) el.value = it[k] || ''; });
    if (p.done) status('v5-i-st', '해석을 남겼습니다. 아래 해설과 견줘 본 뒤 PART 8로 넘어가세요.');
    drawReview();
  }
  function validate() {
    const p = P(), e = p.exps.find(x => x.id === p.pick), bad = m => status('v5-v-st', m, true); if (!e || p.valid.length >= MAXV) return;
    if (p.valid.some(v => v.exp === e.id)) return bad('이 설정은 이미 검증했습니다.');
    const raw = String($('v5-v-pred').value).trim(), why = $('v5-v-why').value.trim();
    if (!/^\d+(\.\d+)?\s*(nm)?$/i.test(raw)) return bad('검증 점수가 얼마쯤 나올지 먼저 숫자로 적어 주세요. (예측을 남긴 뒤에만 검증 점수를 볼 수 있습니다)');
    const pred = parseFloat(raw); if (!(pred > 0 && pred < 30)) return bad('점수는 남은 오차의 평균(nm)입니다. 0보다 크고 30보다 작은 값으로 적어 주세요.');
    const wi = V.textIssue(why, 10); if (wi) return bad('그렇게 예측한 이유: ' + wi);
    const v = { t: Date.now(), exp: e.id, ctl: e.ctl, train: e.train, valid: vscore(e.ctl), pred, why, baseValid: vscore(DEF) };
    p.valid.push(v); if (p.valid.length === 1) p.final = e.id; else if (!p.done) p.final = null;
    V.log('validate', { exp: e.id, ctl: e.ctl, train: +e.train.toFixed(3), valid: +v.valid.toFixed(3), predicted: pred, why, nth: p.valid.length }); V.save();
    status('v5-v-st', `${p.valid.length}번째 검증을 돌렸습니다.`); $('v5-v-pred').value = ''; $('v5-v-why').value = ''; p.pick = null; drawValid();
  }
  // 해석 해설: 내 최종 모델과 내가 쓴 글을 데이터와 견줘 보여 준다. 글의 옳고 그름은 판정하지 않고, 견줄 숫자를 옆에 놓는다.
  const numsIn = t => (String(t || '').match(/\d+(?:\.\d+)?/g) || []).map(Number);
  function reviewData() {
    const p = P(), v = finalV(); if (!v) return null;
    const b = base(), bv = v.baseValid, dT = b.train - v.train, dV = bv - v.valid, s = score(v.ctl);
    const abl = ['N', 'a', 'k', 'split', 'r'].filter(k => v.ctl[k] !== DEF[k]).map(k => { const c2 = Object.assign({}, v.ctl, { [k]: DEF[k] }); return { k, tr: score(c2).train - v.train, va: vscore(c2) - v.valid }; });
    const top = s.lefts.map((x, i) => [i + 4, x]).sort((x, y) => y[1] - x[1]).slice(0, 2);
    return { v, b, bv, dT, dV, abl, top, s };
  }
  function drawReview() {
    const box = $('v5-i-out'); if (!box) return; const p = P(), R = p.done ? reviewData() : null;
    if (!R) { box.innerHTML = ''; return; }
    const K = V.key(), it = p.saved || p.interp, pr = profiles(), near = (x, y) => Math.abs(x - y) < 0.06;
    const known = [R.dT, R.dV, R.b.train, R.v.train, R.bv, R.v.valid, R.v.pred], gn = numsIn(it.gap).filter(x => String(x).indexOf('.') >= 0), hit = gn.filter(x => known.some(k => near(k, x))), odd = gn.filter(x => !known.some(k => near(k, x)));
    const role = n => (K.cuts.indexOf(n) >= 0 ? '변화가 처음 나타난 Lot' : K.excl.indexOf(n) >= 0 ? '이상 웨이퍼가 든 Lot' : (K.excl.indexOf(n - 1) >= 0 || K.cuts.indexOf(n - 1) >= 0) ? `${LN(n - 1)} 바로 뒤 Lot` : '그 밖의 Lot');
    const myLots = V.ai.lotsIn(it.limit), topL = R.top.map(x => x[0]), bothUn = topL.every(n => K.unavoidable.indexOf(n) >= 0);
    const named = ['N', 'a', 'k', 'split', 'r'].filter(k => (k === 'split' ? /척\s*분리|split/i : new RegExp('(?:^|[^a-z])' + k + '(?![a-z])|' + { N: '참조\\s*수', a: '최근\\s*가중', k: '이상치\\s*거르기', r: '이상\\s*웨이퍼\\s*빼기' }[k], 'i')).test(it.risk));
    const weak = R.abl.filter(x => x.tr > 0.05 && x.va < x.tr * 0.4).map(x => x.k);
    let h = '<h4 class="v3-sub">해석 해설</h4><p class="small">내가 쓴 해석이 맞는지 틀린지를 판정하지 않습니다. 같은 질문에 대해 데이터가 보여 주는 숫자를 옆에 놓았습니다. 내 글과 견줘 보세요.</p>';
    h += `<div class="v5-rvw"><h5>1. 학습과 검증에서 줄어든 폭</h5><div class="v5-tw"><table class="v5-t"><thead><tr><th>데이터</th><th class="n">지금 시스템<small>nm</small></th><th class="n">내 모델<small>nm</small></th><th class="n">줄어든 폭<small>nm</small></th><th class="n">줄어든 비율</th></tr></thead><tbody><tr><td>학습 (내 사건 + 고정)</td><td class="n">${d2(R.b.train)}</td><td class="n">${d2(R.v.train)}</td><td class="n"><b>${d2(R.dT)}</b></td><td class="n">${fx(R.dT / R.b.train * 100, 0)}%</td></tr><tr><td>검증</td><td class="n">${d2(R.bv)}</td><td class="n">${d2(R.v.valid)}</td><td class="n"><b>${d2(R.dV)}</b></td><td class="n">${fx(R.dV / R.bv * 100, 0)}%</td></tr></tbody></table></div>`
      + `<p>${R.dV <= 0 ? '검증 데이터에서는 지금 시스템보다 나아지지 않았습니다. 학습 데이터에서 본 효과가 다른 데이터로 옮겨 가지 않은 것입니다.' : R.dV < R.dT * 0.75 ? `검증 데이터에서도 나아졌지만, 줄어든 폭은 학습의 ${fx(R.dV / R.dT * 100, 0)}% 수준입니다.` : R.dV > R.dT * 1.25 ? '검증 데이터에서 줄어든 폭이 학습보다 큽니다. 내 설정값이 잡는 일이 검증 데이터에 더 많이 들어 있었다는 뜻입니다.' : '학습과 검증에서 줄어든 폭이 비슷합니다. 내 설정값의 효과가 다른 데이터에서도 비슷하게 통했습니다.'} 내 예측은 ${d2(R.v.pred)} nm였고 실제 검증 점수와 ${d2(Math.abs(R.v.valid - R.v.pred))} nm 차이가 났습니다.</p>`
      + `<p class="small">내 글의 숫자 가운데 기록과 맞는 것: ${hit.length ? hit.join(', ') : '없음'}${odd.length ? ` · 기록에서 찾지 못한 숫자: ${odd.join(', ')}` : ''}</p></div>`;
    h += `<div class="v5-rvw"><h5>2. 설정값마다, 학습에서의 효과와 검증에서의 효과</h5>` + (R.abl.length ? `<div class="v5-tw"><table class="v5-t"><thead><tr><th>내 모델에서 이 설정값만 지금 시스템 값으로 되돌리면</th><th class="n">학습 점수가 나빠지는 폭<small>nm</small></th><th class="n">검증 점수가 나빠지는 폭<small>nm</small></th></tr></thead><tbody>${R.abl.map(x => `<tr><td>${KN[x.k]} ${x.k === 'split' ? '예' : R.v.ctl[x.k]} → ${x.k === 'split' ? '아니오' : DEF[x.k]}</td><td class="n">${d2(x.tr)}</td><td class="n">${d2(x.va)}</td></tr>`).join('')}</tbody></table></div><p>나빠지는 폭이 클수록 그 설정값이 한 일이 많다는 뜻입니다. ${weak.length ? `<strong>${weak.map(k => KN[k]).join(', ')}</strong>${V.joK(KN[weak[weak.length - 1]].replace(/\(.*\)/, ''), '은', '는')} 학습 데이터에서는 효과가 있었지만 검증 데이터에서는 그 효과가 절반에도 못 미쳤습니다. 이 사건 데이터에 맞춰졌을 위험이 큰 설정값입니다.` : '학습에서만 효과가 있고 검증에서는 사라진 설정값은 없었습니다.'}</p>` : '<p>내 모델은 지금 시스템과 설정값이 같습니다.</p>')
      + (R.v.ctl.r > 0 ? `<p>r=${R.v.ctl.r}은 rsd가 ${R.v.ctl.r} nm를 넘는 웨이퍼만 뺍니다. 한 장만 rsd가 큰 웨이퍼 가운데 이 기준에 걸리는 것은 ${pr.map(q => `${q.name.replace(/\s*\(.*\)/, '')} ${q.bad.length}장 가운데 ${q.bad.filter(x => x > R.v.ctl.r).length}장`).join(', ')}입니다. ${pr.every(q => q.bad.every(x => x > R.v.ctl.r)) ? `이번 임계값에는 세 데이터의 이상 웨이퍼가 모두 걸렸습니다. 다만 임계값을 내 사건의 이상 웨이퍼 크기(${fx(Math.min(...pr[0].bad), 1)} nm 이상)에 맞춰 올렸다면, 그보다 작은 다른 데이터의 이상 웨이퍼는 그대로 지나갔을 것입니다.` : '임계값을 내 사건의 이상 웨이퍼 크기에 맞추면, 크기가 다른 이상 웨이퍼는 그대로 지나갑니다. 이 기준에 걸리지 않은 웨이퍼가 있는 데이터에서는 r의 효과가 그만큼 작습니다.'}</p>` : '')
      + `<p class="small">내 글에서 위험하다고 든 설정값: ${named.length ? named.map(k => KN[k]).join(', ') : '읽지 못함'}</p></div>`;
    h += `<div class="v5-rvw"><h5>3. 내 모델로도 남은 오차가 큰 Lot</h5><div class="v5-tw"><table class="v5-t"><thead><tr><th>Lot</th><th class="n">지금 시스템<small>nm</small></th><th class="n">내 모델<small>nm</small></th><th>PART 6에서 확인한 것</th></tr></thead><tbody>${R.top.map(([n, x]) => `<tr><td>${LN(n)}</td><td class="n">${d2(R.b.lefts[n - 4])}</td><td class="n"><b>${d2(x)}</b></td><td>${role(n)}</td></tr>`).join('')}</tbody></table></div><p>${bothUn ? `남은 오차가 가장 큰 두 Lot은 모두 PART 6에서 ‘어떤 참조 설정으로도 막을 수 없는 Lot’(${K.unavoidable.map(LN).join(', ')})으로 확인한 Lot입니다. ` : ''}보정 모델은 앞 Lot들로 다음 보정값을 정합니다. 그래서 변화가 처음 나타난 Lot과 이상 웨이퍼가 든 Lot은 설정값을 어떻게 골라도 미리 맞출 수 없습니다. 모델이 줄이는 것은 그 뒤 Lot에 번지는 오차입니다.</p>`
      + `<p class="small">내 글에서 든 Lot: ${myLots.length ? myLots.map(LN).join(', ') : '없음'} · 실제로 남은 오차가 가장 큰 Lot: ${topL.map(LN).join(', ')}</p></div>`;
    h += '<div class="v3-key"><b>그래서 학습 점수만 보고 설정을 정하지 않습니다</b><p>설정값의 효과는 그 데이터에 어떤 일이 얼마나 들어 있는지에 달려 있습니다. 학습 점수가 가장 낮은 설정은 학습 데이터의 구성에 가장 잘 맞은 설정이고, 다른 기간의 데이터에서도 통하는지는 따로 확인해야 압니다. 현업에서도 조건을 바꿀 때 한 기간의 결과만 보지 않고 다른 기간, 다른 장비의 데이터로 다시 확인합니다.</p></div>';
    box.innerHTML = h;
  }
  function saveInterp() {
    const p = P(), it = p.interp, bad = m => status('v5-i-st', m, true);
    if (!p.valid.length) return bad('먼저 검증을 한 번 이상 돌려 주세요.');
    if (!finalV()) return bad('검증한 설정 가운데 어느 것을 최종 모델로 할지 위 표에서 정해 주세요.');
    const NM = { gap: '첫째 질문(줄어든 폭)', limit: '둘째 질문(남은 오차가 큰 Lot)', risk: '셋째 질문(위험이 큰 설정값)' };
    for (const k of ['gap', 'limit', 'risk']) { const i = V.textIssue(it[k], 15); if (i) return bad(`${NM[k]}: ${i}`); }
    if (numsIn(it.gap).filter(x => String(x).indexOf('.') >= 0).length < 2) return bad(`${NM.gap}: 학습에서 줄어든 폭과 검증에서 줄어든 폭을 각각 숫자(nm)로 적어 주세요. 위 검증 결과 표에서 계산할 수 있습니다.`);
    if (!V.ai.lotsIn(it.limit).length || !/\d+\.\d/.test(it.limit)) return bad(`${NM.limit}: 어느 Lot인지와 남은 오차가 몇 nm인지 적어 주세요. 오른쪽 AI에게 “내 모델의 Lot별 남은 오차 보여줘”라고 요청하면 뽑을 수 있습니다.`);
    if (!/(?:^|[^a-z])[nakr](?![a-z])|참조|가중|이상치|이상\s*웨이퍼|척\s*분리/i.test(it.risk)) return bad(`${NM.risk}: N, a, k, 척 분리, r 가운데 어떤 설정값인지 적어 주세요.`);
    p.done = true; p.saved = { gap: it.gap, limit: it.limit, risk: it.risk, t: Date.now(), model: finalV().exp };
    const R = reviewData();
    V.log('interpretation', { gap: it.gap, limit: it.limit, risk: it.risk, model: finalV().ctl, drop: { train: +R.dT.toFixed(3), valid: +R.dV.toFixed(3) } }); V.save(); if (window.V3) V3.markDone('s-7-5');
    drawValid(); status('v5-i-st', '해석을 남겼습니다. 아래 해설과 견줘 본 뒤 PART 8로 넘어가세요.');
  }
  function draw() { if (!$('v5-x-table')) return; drawExps(); drawValid(); }
  function init() {
    if (!$('v5-x-table')) return;
    $('v5-x-hyp').addEventListener('input', e => { P().hyp = e.target.value; V.save(); });
    $('v5-x-osave').addEventListener('click', saveObs);
    $('v5-v-pick').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (!b || b.disabled) return; P().pick = b.dataset.pick; V.log('model_pick', { exp: b.dataset.pick }); V.save(); drawValid(); });
    $('v5-v-out').addEventListener('click', e => { const b = e.target.closest('[data-final]'); if (!b || b.disabled) return; P().final = b.dataset.final; V.log('model_final', { exp: b.dataset.final }); V.save(); drawValid(); });
    $('v5-v-run').addEventListener('click', validate);
    ['gap', 'limit', 'risk'].forEach(k => $('v5-i-' + k).addEventListener('input', e => { const p = P(); p.interp[k] = e.target.value; V.save(); if (p.done) status('v5-i-st', '고친 내용은 ‘해석 남기기’를 다시 눌러야 기록에 반영됩니다.'); }));
    $('v5-i-save').addEventListener('click', saveInterp);
    V.ai.handlers.exp = handler; V.ai.handlers['exp:pre'] = pre;
    // 개념 스텝(7-1~7-3)에서는 설정값 뜻만 답하고, 실험 요청은 7-4로 보낸다
    (V.ai.tutorExtras = V.ai.tutorExtras || []).push(t => {
      if (!/^s-7-[123]$/.test(V.cur())) return null;
      const ka = knobAsk(t); if (ka) return { say: ka + ' (STEP 7-2)', kind: 'concept' };
      if ((Object.keys(parseCtl(t)).length || parseSweep(t) || /지금\s*시스템.{0,10}(계산|점수)|탐색/.test(t)) && /(계산|돌려|비교|해\s*줘|해\s*봐|탐색|구해)/.test(t)) return { say: '실험은 **STEP 7-4**에서 요청할 수 있습니다. 지금 스텝에서는 설정값의 뜻과 점수 계산 방법을 익힙니다. 궁금한 용어는 이름으로 물어보세요.', kind: 'redirect' };
      return null; });
    draw();
    if (window.V3) ['s-7-4', 's-7-5'].forEach(id => V3.onShow(id, draw));
  }
  V.p7 = { init, draw, score, base, best, name, DEF, parseCtl, parseSweep, handler, validScore, finalV, profiles, knobs };
})();
