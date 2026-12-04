/* PART 7 보정 모델: AI에게 실험을 맡기고(설정 하나, 한 가지만 바꾸기, 전체 탐색), 결과를 읽고, 고른 설정을 예측 뒤에 검증한다.
   계산은 사건 풀기와 같은 계산 코어가 한다. 학습자가 하는 일은 무엇을 바꿔 볼지 정하고 결과를 해석하는 것이다. */
(function () {
  'use strict';
  const V = window.V5, O = V.O, C = V.C, esc = V.esc, fx = V.fx, LN = V.LN;
  const $ = id => document.getElementById(id);
  const P = () => V.S.p7;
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
  function parseCtl(t) {
    const c = {}; let m; const sep = '\\s*(?:값)?\\s*(?:=|:|을|를|은|는|이|가)?\\s*';
    if ((m = new RegExp('(?:^|[^a-z])n' + sep + '([1-5])(?![\\d.])', 'i').exec(t)) || (m = /참조\s*(?:lot\s*)?(?:수|개수)\s*(?:=|:|을|를|은|는)?\s*([1-5])/i.exec(t)) || (m = /직전\s*([1-5])\s*(?:lot|개)/i.exec(t))) c.N = +m[1];
    if ((m = new RegExp('(?:^|[^a-z])a' + sep + '(0?\\.\\d+|[01])(?![\\d.])', 'i').exec(t)) || (m = /최근\s*가중\s*(?:=|:|을|를|은|는)?\s*(0?\.\d+|[01])/.exec(t))) c.a = +m[1];
    if ((m = new RegExp('(?:^|[^a-z])k\\s*(?:=|:|을|를|은|는)\\s*(\\d+(?:\\.\\d+)?)', 'i').exec(t)) || (m = /이상치\s*거르기\s*(?:=|:|을|를|은|는)?\s*(\d+(?:\.\d+)?)/.exec(t))) c.k = +m[1];
    if ((m = new RegExp('(?:^|[^a-z])r\\s*(?:=|:|을|를|은|는)\\s*(\\d+(?:\\.\\d+)?)', 'i').exec(t)) || (m = /(?:이상\s*웨이퍼\s*빼기|rsd\s*기준)\s*(?:=|:|을|를|은|는)?\s*(\d+(?:\.\d+)?)/i.exec(t))) c.r = +m[1];
    if (/척\s*분리|split/i.test(t)) c.split = !/척\s*분리.{0,8}(끄|아니|off|없이|안\s*하|빼고|해제)|split\s*(=|:)?\s*(false|off)/i.test(t);
    return c;
  }
  const RANGE = { N: [1, 2, 3, 4, 5], a: [0, 0.2, 0.4, 0.6, 0.8], k: [0, 2, 3, 4, 6], r: [0, 4, 6, 8, 10] }, STEP = { N: 1, a: 0.2, k: 1, r: 2 };
  function parseSweep(t) {
    const names = [['N', '(?:n|참조\\s*(?:lot\\s*)?수)'], ['a', '(?:a|최근\\s*가중)'], ['k', '(?:k|이상치\\s*거르기)'], ['r', '(?:r|이상\\s*웨이퍼\\s*빼기)']];
    for (const [p, re] of names) {
      const pre = '(?:^|[^a-z가-힣])' + re + '\\s*(?:값)?\\s*(?:을|를|은|는|만|=|:)?\\s*';
      let m = new RegExp(pre + '(\\d+(?:\\.\\d+)?)\\s*(?:부터|에서|~|–|-)\\s*(\\d+(?:\\.\\d+)?)', 'i').exec(t);
      if (!m && /(\d+(?:\.\d+)?)\s*(간격|씩|단위)/.test(t) && new RegExp(pre, 'i').test(t)) { const st = +/(\d+(?:\.\d+)?)\s*(간격|씩|단위)/.exec(t)[1], R0 = RANGE[p], vals = []; if (st > 0) { for (let v = R0[0]; v <= R0[R0.length - 1] + 1e-9 && vals.length < 12; v += st) vals.push(+v.toFixed(2)); return { p, vals }; } }
      if (m) { const lo = +m[1], hi = +m[2], sm = /(\d+(?:\.\d+)?)\s*(간격|씩|단위)/.exec(t), st = sm ? +sm[1] : STEP[p], vals = [];
        for (let v = lo; v <= hi + 1e-9 && vals.length < 12; v += st) vals.push(+v.toFixed(2)); return { p, vals }; }
      m = new RegExp(pre + '((?:\\d+(?:\\.\\d+)?\\s*[,/]\\s*)+\\d+(?:\\.\\d+)?)', 'i').exec(t);
      if (m) return { p, vals: m[1].split(/[,/]/).map(Number).filter(isFinite).slice(0, 12) };
      if (new RegExp(pre + '(?!\\d)[^,.]{0,14}(바꿔|바꾸|변화|움직|늘려|줄여|키워|낮춰|스윕|비교)', 'i').test(t)) return { p, vals: RANGE[p] };
    }
    if (/척\s*분리.{0,16}(비교|켜고\s*끄|유무|켰을\s*때와|했을\s*때와|바꿔)/.test(t)) return { p: 'split', vals: [false, true] };
    return null;
  }
  function clean(c) {
    const o = Object.assign({}, DEF, c), notes = [];
    o.N = Math.min(5, Math.max(1, Math.round(o.N))); o.a = Math.min(0.9, Math.max(0, +(+o.a).toFixed(2)));
    if (o.k !== 0 && (o.k < 2 || o.k > 8)) { notes.push('k는 0(끔)이거나 2~8이어야 해서 가까운 값으로 맞췄습니다.'); o.k = o.k < 2 ? 2 : 8; }
    if (o.r !== 0 && (o.r < 4 || o.r > 10)) { notes.push('r은 0(끔)이거나 4~10이어야 해서 가까운 값으로 맞췄습니다.'); o.r = o.r < 4 ? 4 : 10; }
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
  const knobs = () => { const ex = P().exps; return { base: ex.some(e => isDef(e.ctl)), N: ex.some(e => e.ctl.N !== 3), a: ex.some(e => e.ctl.a > 0), k: ex.some(e => e.ctl.k > 0), r: ex.some(e => e.ctl.r > 0 || e.ctl.split) }; };
  const d2 = v => fx(v, 2);
  // 채팅에 붙이는 표
  function xtab(ids, p) {
    const ex = ids.map(id => P().exps.find(e => e.id === id)).filter(Boolean), b = base(), d = document.createElement('div'); d.className = 'v5-card k-x';
    const lab = { N: 'N', a: 'a', k: 'k', r: 'r', split: '척 분리' }[p];
    d.innerHTML = `<div class="v5-card-b"><div class="v5-tw"><table class="v5-t"><thead><tr><th>${p ? lab : '설정'}</th><th class="n">학습 점수<small>nm</small></th><th class="n">지금 시스템 대비</th><th class="n">내 10 Lot<small>nm</small></th><th class="n">spec in</th></tr></thead><tbody>${ex.map(e => `<tr><td>${p ? (p === 'split' ? (e.ctl.split ? '예' : '아니오') : e.ctl[p]) : esc(name(e.ctl))}</td><td class="n"><b>${d2(e.train)}</b></td><td class="n">${d2(e.train - b.train)}</td><td class="n">${d2(e.mine)}</td><td class="n">${e.pass}/${NF}</td></tr>`).join('')}</tbody></table></div></div>`;
    return d;
  }
  function detail(ctl) {
    const s = score(ctl), b = base(), d = document.createElement('div'); d.className = 'v5-card k-x';
    d.innerHTML = `<div class="v5-card-h"><span class="v5-kind">Lot별</span><b>내 10 Lot의 남은 오차 (${esc(name(ctl))})</b></div><div class="v5-card-b"><div class="v5-tw"><table class="v5-t"><thead><tr><th>Lot</th><th class="n">지금 시스템<small>nm</small></th><th class="n">이 설정<small>nm</small></th><th class="n">차이</th><th>이 설정의 판정</th></tr></thead><tbody>${s.lefts.map((v, i) => `<tr><td>${LN(i + 4)}</td><td class="n">${d2(b.lefts[i])}</td><td class="n"><b>${d2(v)}</b></td><td class="n">${d2(v - b.lefts[i])}</td><td class="${s.out[i + 3] ? 'in' : 'out'}">${s.out[i + 3] ? 'spec in' : 'spec out'}</td></tr>`).join('')}</tbody></table></div><p class="v5-cap">남은 오차는 그 Lot에 건 보정값이 보정 전 오차를 얼마나 못 맞췄는지를 가장자리(135 mm)의 nm로 바꾼 값입니다. 점수는 Lot4부터 셉니다.</p></div>`;
    return d;
  }
  V.aiExtras = V.aiExtras || {}; V.aiExtra = st => (st && V.aiExtras[st.type] ? V.aiExtras[st.type](st) : null);
  V.aiExtras.xtab = st => xtab(st.ids, st.p); V.aiExtras.xdetail = st => detail(st.ctl);

  function handler(t) {
    const p = P(), hasHyp = (p.hyp || '').trim().length >= 8, b = base();
    const needHyp = { say: '실험을 돌리기 전에, 가운데 화면(STEP 7-4)의 **이번 실험에서 확인하려는 것**을 한 줄로 적어 주세요. 무엇을 보려는 실험인지가 결과와 함께 기록됩니다.', kind: 'gate' };
    if (/검증/.test(t) && /(해\s*줘|돌려|계산|점수\s*(알려|보여))/.test(t)) return { say: '검증은 세 번으로 제한되어 있어서 채팅으로는 돌리지 않습니다. 가운데 화면(STEP 7-5)에서 설정을 고르고, 검증 점수 예측을 적은 뒤 ‘검증하기’를 눌러 주세요.', kind: 'redirect' };
    const target = () => { const c = parseCtl(t); if (Object.keys(c).length) return clean(c).ctl; if (/(가장|제일)\s*좋|최고|best|베스트/i.test(t) && best()) return best().ctl; const last = p.exps[p.exps.length - 1]; return last ? last.ctl : DEF; };
    if (/rsd/i.test(t) && !/r\s*(=|을|를)\s*\d/i.test(t)) { const c = target(), s = score(c);
      return { say: `내 10 Lot의 rsd 평균(X, Y 중 큰 쪽)입니다.\n- 지금 시스템: **${d2(b.rsd)} nm**\n- ${name(c)}: **${d2(s.rsd)} nm**\n왜 이렇게 나오는지는 STEP 7-1의 내용과 함께 직접 해석해 보세요.`, kind: 'data' }; }
    if (/(lot\s*(별|마다)|어느\s*lot|뜯어|남은\s*오차).{0,24}(보여|알려|뽑아|표|어때|비교)|lot\s*별\s*남은/i.test(t)) { const c = target();
      V.log('experiment_detail', { ctl: c }); return { say: `${name(c)}의 Lot별 남은 오차입니다. 지금 시스템과 나란히 놓았습니다.`, node: () => detail(c), store: { type: 'xdetail', ctl: c }, kind: 'data' }; }
    if (/(전체|모든|전부)\s*(조합|경우|설정)|탐색|최적화|베이지안|bayes|그리드|grid|자동으로\s*찾|알아서\s*찾/i.test(t)) {
      const kb = knobs(), n = ['N', 'a', 'k', 'r'].filter(x => kb[x]).length;
      if (!kb.base || n < 2) return { say: `전체 탐색은 손잡이를 직접 움직여 본 뒤에 하는 것이 순서입니다. ${!kb.base ? '먼저 지금 시스템을 재현해 기준 점수를 확인하고, ' : ''}설정값을 **두 가지 이상** 하나씩 바꿔 본 다음 다시 요청해 주세요. 각 손잡이가 무엇을 바꾸는지 알아야, 탐색이 찾아 준 설정이 왜 좋은지 해석할 수 있습니다.`, kind: 'gate' };
      if (!hasHyp) return needHyp;
      return new Promise(res => {
        const G = O.CTL_GRID, out = []; let i = 0;
        const step = () => { const t0 = Date.now(); while (i < G.length && Date.now() - t0 < 40) { const c = G[i++]; out.push([c, score(c).train]); } if (i < G.length) setTimeout(step, 0); else done(); };
        const done = () => { out.sort((x, y) => x[1] - y[1]); const grp = 'G' + Date.now(), top = out.slice(0, 5).map(([c]) => record(c, 'grid', grp)); p.hyp = ''; V.save(); draw();
          res({ say: `설정 조합 **${G.length}가지**를 모두 계산했습니다. 학습 점수가 낮은 순서로 상위 5개를 실험 기록에 남겼습니다. 가장 낮은 것은 ${name(top[0].ctl)}의 **${d2(top[0].train)} nm**입니다.\n이 프로토타입은 조합이 적어 전부 계산했습니다. 조합이 훨씬 많을 때는 앞선 결과를 보고 다음 값을 고르는 베이지안 최적화를 씁니다.\n학습 점수가 가장 낮다고 가장 좋은 설정이라는 보장은 없습니다. STEP 7-5에서 검증합니다.`, node: () => xtab(top.map(e => e.id)), store: { type: 'xtab', ids: top.map(e => e.id) }, kind: 'grid' }); };
        setTimeout(step, 30);
      });
    }
    const kn = /(?:^|[^a-z가-힣])(n|a|k|r)\s*(?:이|가|은|는|란|값)?\s*(뭐|무엇|무슨|뜻|의미)/i.exec(t) || (/척\s*분리.{0,8}(뭐|무엇|뜻|의미)/.test(t) ? [0, 'split'] : null);
    if (kn) { const K = { n: '**N**은 참조할 직전 Lot 수입니다. 범위는 1~5이고 지금 시스템은 3입니다. 늘리면 흔들림은 줄지만 바뀐 상태를 늦게 따라갑니다.', a: '**a**는 최근 가중입니다. 0이면 단순 평균이고, 클수록 최근 Lot을 더 믿습니다. 범위는 0~0.9이고 지금 시스템은 0입니다.', k: '**k**는 자동 이상치 거르기입니다. 참조 Lot 가운데 성분별 중앙값에서 기준폭의 k배 넘게 벗어난 Lot을 자동으로 뺍니다. 0이면 끄고, 2~8을 쓰며, N이 3 이상일 때만 작동합니다.', r: '**r**은 이상 웨이퍼 빼기입니다. 웨이퍼 rsd(X, Y 중 큰 값)가 r nm를 넘으면 그 웨이퍼를 참조에서 뺍니다. 0이면 끄고, 4~10을 씁니다.', split: '**척 분리**는 척 1, 척 2 웨이퍼의 보정 전 오차를 따로 구해 척마다 따로 보정하는 설정입니다. 지금 시스템은 쓰지 않습니다.' };
      return { say: K[String(kn[1]).toLowerCase()] + ' (STEP 7-2)\n점수에 어떤 영향을 주는지는 실험으로 확인해 보세요.', kind: 'concept' }; }
    if (/(실험\s*(기록|목록|결과)|지금까지\s*(한|돌린)).{0,8}(보여|알려|뭐)/.test(t)) return { say: p.exps.length ? `실험 기록은 가운데 화면(STEP 7-4)의 ‘02. 실험 기록’에 있습니다. 지금까지 ${p.exps.length}건을 남겼습니다.` : '아직 남긴 실험이 없습니다. “지금 시스템 설정으로 학습 점수 계산해 줘”부터 요청해 보세요.', kind: 'redirect' };
    if (!Object.keys(parseCtl(t)).length && !parseSweep(t) && /(?:^|[^a-z가-힣])(n|a|k|r|참조\s*수|최근\s*가중|척\s*분리)\s*(?:을|를|이|가|값을)?\s*(줄이|늘리|키우|올리|낮추|바꾸|켜|끄).{0,6}(면|으면).{0,14}(어떻게|어때|될까|되나|좋아|나아)/i.test(t))
      return { say: '그 예상이 맞는지는 실험으로 확인하는 것이 이 스텝의 일입니다. 먼저 어떻게 될지와 그 이유를 가운데 화면의 ‘이번 실험에서 확인하려는 것’에 적고, 값을 바꿔 가며 비교해 달라고 요청하세요.\n예: “N을 1부터 5까지 바꿔서 비교해 줘”, “a를 0부터 0.8까지 0.2 간격으로”', kind: 'method' };
    const sw = parseSweep(t);
    if (sw) {
      if (!hasHyp) return needHyp;
      const rest = parseCtl(t); delete rest[sw.p];
      const from = /(가장|제일)\s*좋|최고|best|베스트/i.test(t) && best() ? best().ctl : DEF, grp = 'S' + Date.now();
      const ex = sw.vals.map(v => record(clean(Object.assign({}, from, rest, { [sw.p]: v })).ctl, 'sweep', grp)); p.hyp = ''; V.save(); draw();
      const fixed = Object.assign({}, from, rest), others = ['N', 'a', 'k', 'split', 'r'].filter(x => x !== sw.p).map(x => (x === 'split' ? `척 분리 ${fixed.split ? '예' : '아니오'}` : `${x}=${fixed[x]}`)).join(', ');
      return { say: `**${sw.p === 'split' ? '척 분리' : sw.p}**만 바꿔 가며 계산했습니다. 나머지는 ${others}로 두었습니다. 실험 기록에 ${ex.length}건을 남겼습니다.`, node: () => xtab(ex.map(e => e.id), sw.p), store: { type: 'xtab', ids: ex.map(e => e.id), p: sw.p }, kind: 'sweep' };
    }
    if (!Object.keys(parseCtl(t)).length && /((가장|제일)\s*(좋|나은|낮)|최적|추천|뭘\s*골라|무엇을\s*골라|어떤\s*설정.{0,10}(골라|좋|써야|고를))/.test(t)) {
      const bs = best();
      return { say: !bs ? '아직 실험한 설정이 없습니다. 먼저 지금 시스템 설정부터 계산해 보세요.' : `어떤 설정을 쓸지는 제가 정하지 않습니다. 지금까지 실험한 ${p.exps.length}건 가운데 학습 점수가 가장 낮은 것은 **${name(bs.ctl)}**(${d2(bs.train)} nm)입니다.\n다만 학습 점수가 가장 낮다고 가장 좋은 설정은 아닙니다. 점수가 비슷한 설정이 여럿이면, 어느 쪽이 처음 보는 데이터에서도 통할지 이유를 세워 고르고 STEP 7-5에서 검증하세요.`, kind: 'refuse' };
    }
    const c = parseCtl(t), isBase = /지금\s*시스템|현재\s*(시스템|설정)|기본\s*설정|기준선|기준\s*(점수|설정)|baseline|그대로/i.test(t);
    if (Object.keys(c).length || isBase) {
      if (!/(계산|점수|해\s*줘|돌려|구해|어때|해\s*봐|보여|알려|으로$|로$|켜|끄|분리)/.test(t) && !isBase && !(t.length <= 48 && !/(뭐|무엇|뜻|의미|왜)/.test(t))) return null;
      const fromBest = /(가장|제일)\s*좋|최고|best|베스트/i.test(t) && best() ? best().ctl : DEF, cl = clean(Object.assign({}, fromBest, c)), def = isDef(cl.ctl);
      if (!def && !hasHyp) return needHyp;
      const e = record(cl.ctl, def ? 'baseline' : 'single'); if (!def) p.hyp = ''; V.save(); draw();
      const miss = ['N', 'a', 'k', 'split', 'r'].filter(x => !(x in c));
      return { say: def ? `지금 시스템 설정(${name(DEF)})의 학습 점수는 **${d2(e.train)} nm**입니다. 가운데 화면의 기준 점수와 같은지 확인해 보세요. 실험 기록에 ${e.id.replace('X', '#')}로 남겼습니다.`
        : `**${name(cl.ctl)}**의 학습 점수는 **${d2(e.train)} nm**입니다. 지금 시스템(${d2(b.train)} nm)보다 ${d2(Math.abs(e.train - b.train))} nm ${e.train < b.train ? '낮습니다' : '높습니다'}. 내 10 Lot만 보면 ${d2(e.mine)} nm이고, 다시 돌렸을 때 spec in은 ${e.pass}/${NF}입니다. 실험 기록에 ${e.id.replace('X', '#')}로 남겼습니다.`
          + (miss.length && miss.length < 5 ? `\n말하지 않은 설정값은 ${fromBest === DEF ? '지금 시스템 값' : '가장 좋았던 설정의 값'}으로 두었습니다.` : '') + (cl.notes.length ? '\n' + cl.notes.join(' ') : ''), kind: 'experiment' };
    }
    return null;
  }

  // ---------- 가운데 화면 ----------
  function drawExps() {
    const p = P(), box = $('v5-x-table'); if (!box) return;
    const b = base(), bst = best();
    $('v5-x-base').innerHTML = `지금 시스템(${name(DEF)})의 학습 점수는 <strong>${d2(b.train)} nm</strong>입니다. 이 값은 플랫폼이 미리 계산해 둔 기준 점수입니다. AI에게 같은 설정을 계산시켜 이 값이 나오는지부터 확인하세요. 계산 도구가 맞는지 먼저 확인하는 PART 5의 순서 그대로입니다.`;
    if (!p.exps.length) box.innerHTML = '<p class="locked">아직 실험이 없습니다. 오른쪽 AI에게 “지금 시스템 설정으로 학습 점수 계산해 줘”부터 요청해 보세요.</p>';
    else box.innerHTML = `<div class="v5-tw"><table class="v5-t exp"><thead><tr><th>#</th><th class="n">N</th><th class="n">a</th><th class="n">k</th><th>척 분리</th><th class="n">r</th><th class="n">학습 점수<small>nm</small></th><th class="n">지금 시스템 대비</th><th class="n">내 10 Lot<small>nm</small></th><th class="n">spec in</th><th>확인하려던 것</th></tr></thead><tbody>${p.exps.map((e, i) => `<tr class="${bst && e.id === bst.id ? 'best' : ''}"><td>${i + 1}${isDef(e.ctl) ? '<small>지금 시스템</small>' : e.kind === 'grid' ? '<small>전체 탐색</small>' : ''}</td><td class="n">${e.ctl.N}</td><td class="n">${e.ctl.a}</td><td class="n">${e.ctl.k}</td><td>${e.ctl.split ? '예' : '아니오'}</td><td class="n">${e.ctl.r}</td><td class="n"><b>${d2(e.train)}</b>${bst && e.id === bst.id ? '<small>가장 낮음</small>' : ''}</td><td class="n">${d2(e.train - b.train)}</td><td class="n">${d2(e.mine)}</td><td class="n">${e.pass}/${NF}</td>${e.hyp && i > 0 && p.exps[i - 1].hyp === e.hyp ? '<td class="tx same">위와 같음</td>' : `<td class="tx">${esc(e.hyp || '')}</td>`}</tr>`).join('')}</tbody></table></div><p class="small">실험 ${p.exps.length}건. 학습 점수는 내 10 Lot과 고정 40 Lot을 합친 점수이고, ‘내 10 Lot’은 그 가운데 내 사건 구간만 본 점수입니다.</p>`;
    const kb = knobs();
    document.querySelectorAll('.v5-todo[data-todo="exp"]').forEach(ul => { ul.innerHTML = [['지금 시스템을 재현해 기준 점수와 같은지 확인했다', kb.base], ['N(참조 수)을 바꿔 봤다', kb.N], ['a(최근 가중)를 바꿔 봤다', kb.a], ['r(이상 웨이퍼 빼기)이나 척 분리를 켜 봤다', kb.r], ['k(자동 이상치 거르기)를 켜 봤다', kb.k]].map(([t, ok]) => `<li class="${ok ? 'ok' : ''}"><i aria-hidden="true"></i>${t}<span class="sr">${ok ? ' (완료)' : ' (아직)'}</span></li>`).join(''); });
    $('v5-x-hyp').value = p.hyp || ''; const ob = p.obs || {}; $('v5-x-o1').value = ob.a || ''; $('v5-x-o2').value = ob.b || ''; if (ob.t) status('v5-x-ost', '남겼습니다.');
  }
  function drawValid() {
    const p = P(), box = $('v5-v-pick'); if (!box) return;
    const b = base(), left = MAXV - p.valid.length, list = p.exps.slice().sort((x, y) => x.train - y.train).slice(0, 8);
    box.innerHTML = list.length ? `<div class="v5-tw"><table class="v5-t exp"><thead><tr><th>설정</th><th class="n">학습 점수<small>nm</small></th><th class="n">지금 시스템 대비</th><th></th></tr></thead><tbody>${list.map(e => `<tr class="${p.pick === e.id ? 'best' : ''}"><td>${esc(name(e.ctl))}${isDef(e.ctl) ? '<small>지금 시스템</small>' : ''}</td><td class="n"><b>${d2(e.train)}</b></td><td class="n">${d2(e.train - b.train)}</td><td><button type="button" class="v5-chip${p.pick === e.id ? ' on' : ''}" data-pick="${e.id}" aria-pressed="${p.pick === e.id}"${left <= 0 ? ' disabled' : ''}>${p.pick === e.id ? '내 모델로 고름' : '내 모델로 고르기'}</button></td></tr>`).join('')}</tbody></table></div><p class="small">내가 실험한 설정 가운데 학습 점수가 낮은 순서로 8개까지 보입니다.</p>` : '<p class="locked">STEP 7-4에서 실험을 먼저 해 보세요. 실험한 설정이 여기에 모입니다.</p>';
    $('v5-v-run').disabled = left <= 0 || !p.pick; $('v5-v-run').textContent = `검증하기 (남은 ${Math.max(0, left)}회)`; $('v5-v-pred').disabled = left <= 0;
    const out = $('v5-v-out');
    if (!p.valid.length) out.innerHTML = '';
    else { const bv = p.valid[0].baseValid;
      out.innerHTML = `<h4 class="v3-sub">검증 결과</h4><div class="v5-tw"><table class="v5-t exp"><thead><tr><th>설정</th><th class="n">학습 점수<small>nm</small></th><th class="n">검증 점수<small>nm</small></th><th class="n">내 예측<small>nm</small></th><th class="n">예측과의 차이</th></tr></thead><tbody><tr><td>지금 시스템<small>${esc(name(DEF))}</small></td><td class="n">${d2(b.train)}</td><td class="n">${d2(bv)}</td><td class="n">–</td><td class="n">–</td></tr>${p.valid.map((v, i) => `<tr class="${i === p.valid.length - 1 ? 'best' : ''}"><td>${i + 1}번째 검증<small>${esc(name(v.ctl))}</small></td><td class="n">${d2(v.train)}</td><td class="n"><b>${d2(v.valid)}</b></td><td class="n">${d2(v.pred)}</td><td class="n">${d2(v.valid - v.pred)}</td></tr>`).join('')}</tbody></table></div>`
        + (() => { const v = p.valid[p.valid.length - 1]; return `<p>내 모델의 검증 점수는 <strong>${d2(v.valid)} nm</strong>로, 지금 시스템(${d2(bv)} nm)보다 ${v.valid < bv ? d2(bv - v.valid) + ' nm 낮습니다' : d2(v.valid - bv) + ' nm 높습니다'}. 학습 점수는 ${d2(b.train)} → ${d2(v.train)} nm로 ${d2(b.train - v.train)} nm 달라졌습니다. 두 데이터에서 줄어든 폭이 왜 다른지 아래 해석에 적어 보세요.</p>`; })(); }
    const it = p.interp; $('v5-i-gap').value = it.gap || ''; $('v5-i-limit').value = it.limit || ''; $('v5-i-rsd').value = it.rsd || ''; if (p.done) status('v5-i-st', '해석을 남겼습니다. PART 8로 넘어가세요.');
  }
  function validate() {
    const p = P(), e = p.exps.find(x => x.id === p.pick); if (!e || p.valid.length >= MAXV) return;
    const pred = parseFloat(String($('v5-v-pred').value).replace(/[^0-9.]/g, ''));
    if (!isFinite(pred)) return status('v5-v-st', '검증 점수가 얼마쯤 나올지 먼저 숫자로 적어 주세요.', true);
    const v = { t: Date.now(), exp: e.id, ctl: e.ctl, train: e.train, valid: validScore(e.ctl), pred, baseValid: validScore(DEF) };
    p.valid.push(v); V.log('validate', { exp: e.id, ctl: e.ctl, train: +e.train.toFixed(3), valid: +v.valid.toFixed(3), predicted: pred, nth: p.valid.length }); V.save();
    status('v5-v-st', `${p.valid.length}번째 검증을 돌렸습니다.`); $('v5-v-pred').value = ''; drawValid();
  }
  function draw() { if (!$('v5-x-table')) return; drawExps(); drawValid(); }
  function init() {
    if (!$('v5-x-table')) return;
    $('v5-x-hyp').addEventListener('input', e => { P().hyp = e.target.value; V.save(); });
    $('v5-x-osave').addEventListener('click', () => { const a = $('v5-x-o1').value.trim(), b = $('v5-x-o2').value.trim(); if (a.length < 10 || b.length < 10) return status('v5-x-ost', '두 질문 모두 한 문장 이상 적어 주세요.', true); P().obs = { a, b, t: Date.now() }; V.log('experiment_reading', { a, b }); V.save(); status('v5-x-ost', '남겼습니다.'); if (window.V3) V3.markDone('s-7-4'); });
    $('v5-v-pick').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (!b || b.disabled) return; P().pick = b.dataset.pick; V.log('model_pick', { exp: b.dataset.pick }); V.save(); drawValid(); });
    $('v5-v-run').addEventListener('click', validate);
    ['gap', 'limit', 'rsd'].forEach(k => $('v5-i-' + k).addEventListener('input', e => { P().interp[k] = e.target.value; V.save(); }));
    $('v5-i-save').addEventListener('click', () => { const p = P(), it = p.interp;
      if (!p.valid.length) return status('v5-i-st', '먼저 검증을 한 번 이상 돌려 주세요.', true);
      const short = [['gap', '학습과 검증의 차이'], ['limit', '막지 못하는 Lot'], ['rsd', 'rsd']].filter(([k]) => (it[k] || '').trim().length < 15).map(x => x[1]);
      if (short.length) return status('v5-i-st', `${short.join(', ')} 항목을 한 문장 이상 적어 주세요.`, true);
      const noNum = [['gap', '학습과 검증의 차이'], ['limit', '막지 못하는 Lot']].filter(([k]) => !/\d/.test(it[k])).map(x => x[1]);
      p.done = true; V.log('interpretation', { gap: it.gap, limit: it.limit, rsd: it.rsd }); V.save(); if (window.V3) V3.markDone('s-7-5');
      status('v5-i-st', '해석을 남겼습니다.' + (noNum.length ? ` ${noNum.join(', ')} 항목에는 숫자가 없습니다. 숫자를 넣으면 듣는 사람이 확인할 수 있습니다.` : ' PART 8로 넘어가세요.')); });
    V.ai.handlers.exp = handler;
    if (window.V3) ['s-7-4', 's-7-5'].forEach(id => V3.onShow(id, draw));
  }
  V.p7 = { init, draw, score, base, best, name, DEF, parseCtl, parseSweep, handler, validScore };
})();
