/* v5 공통 계층: 사건 데이터, 진행 상태 저장, 행동 기록(로그), 기준값, PART 5용 조건별 계산
   실제 플랫폼에서는 기준값(key)과 기록 저장이 서버에 있고, 이 파일은 그 역할을 브라우저 안에서 흉내 낸다. */
(function () {
  'use strict';
  const O = window.OVLCORE, PACK = window.V5CASE, C = O.caseFromPack(PACK), KEYS = O.KEYS;
  const U = O.util, mean = U.mean;
  const SKEY = 'ovl5:' + C.code + ':' + C.fp;
  const blank = () => ({
    v: 3, seq: 0, log: [], chat: [], board: [],
    p5: { v: 3, runs: [], slots: { A: {}, B: {}, C: {} }, loaded: {}, cmp: {}, interp: {}, report: {}, sel: { lot: 1, chuck: 1, k: 'K2', view: 'meas', axis: 'X' }, busy: null, adopted: null, skip: false, memo: '', tests: {}, tries: [] },
    p6: { hypo: null, cuts: {}, excl: {}, vic: '', conf: 0, attempts: [], pred: null, runs: [], final: null, reflect: '', report: null, hints: 0 },
    p7: { exps: [], hyp: '', pick: null, valid: [], interp: { gap: '', limit: '', rsd: '' }, done: false },
    p8: { pt: {}, qa: {}, submitted: null }
  });
  let S = null;
  try { S = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { S = null; }
  if (!S || S.v !== 3) S = blank();
  let timer = null;
  const flush = () => { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) { } };
  const save = () => { clearTimeout(timer); timer = setTimeout(flush, 120); };
  addEventListener('pagehide', flush);
  const subs = [];
  const emit = topic => subs.forEach(f => { try { f(topic); } catch (e) { console.error(e); } });
  const cur = () => (window.V3 && V3.cur && V3.cur()) || '';
  // 행동 기록: 무엇을 요청했고, 무엇을 보았고, 무엇을 판단했는지 순서대로 남긴다. 고치지 않고 덧붙이기만 한다.
  const log = (type, data) => { const e = Object.assign({ id: ++S.seq, t: Date.now(), step: cur(), type }, data || {}); S.log.push(e); save(); emit('log'); return e; };

  // ---- 표기 ----
  const edge = (k, v) => (/K[12]$/.test(k) ? v : v * O.EDGE);     // 가장자리(135 mm) 환산 nm
  const unit = k => (/K[12]$/.test(k) ? 'nm' : /K[34]$/.test(k) ? 'ppm' : 'μrad');
  const dec = k => (/K[12]$/.test(k) ? 2 : 4);
  const fx = (v, d) => (v == null || !isFinite(v) ? '–' : (+v).toFixed(d == null ? 2 : d).replace('-', '−'));
  const LN = n => 'Lot' + n, TN = n => 'T' + (n - 1);
  // 숫자로 끝나는 말 뒤의 조사 (Lot3은 / Lot5는): 끝자리를 읽었을 때 받침이 있는지로 고른다
  const jo = (n, a, b) => ([1, 1, 0, 1, 0, 0, 1, 1, 1, 0][Math.abs(+n) % 10] ? a : b);
  // 받침에 따라 조사를 고른다 (‘자료’는 / ‘판정’은)
  const joK = (w, a, b) => { const s = String(w || '').replace(/[^0-9A-Za-z가-힣]+$/, ''), c = s.charCodeAt(s.length - 1); if (c >= 0xAC00 && c <= 0xD7A3) return (c - 0xAC00) % 28 ? a : b; if (/\d$/.test(s)) return jo(+s.slice(-1), a, b); return /[lmnr]$/i.test(s) ? a : b; };
  // 적은 글이 뜻이 통하는 문장인지 본다. 통과하면 null, 아니면 이유를 돌려준다. (내용이 맞는지는 보지 않는다)
  function textIssue(t, min) {
    t = String(t || '').trim(); min = min || 10;
    if (t.length < min) return '한 문장 이상 적어 주세요.';
    const syl = (t.match(/[가-힣]/g) || []).length, jamo = (t.match(/[ㄱ-ㅎㅏ-ㅣ]/g) || []).length, toks = t.split(/\s+/).filter(Boolean);
    const bad = syl < 4 || jamo > syl / 2 || new Set(t.replace(/\s/g, '')).size < 5 || toks.length < 2 || new Set(toks).size < Math.min(2, toks.length) || /(.)\1{5,}/.test(t) || /(.{2,6})\1{3,}/.test(t.replace(/\s/g, ''));
    return bad ? '뜻이 통하는 문장으로 적어 주세요. 이 글은 기록으로 남아 현직자가 읽습니다.' : null;
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const COMP = { K1: '병진', K2: '병진', K3: '배율', K4: '배율', K5: '회전·직교도', K6: '회전·직교도' };

  // ---- 기준값: 데이터에서 자동으로 찾는다 (사건 변형에도 그대로 쓰기 위해 손으로 적지 않는다) ----
  // 이상 웨이퍼: 한 척 웨이퍼만 rsd가 큰 경우. 변곡점: 이상 웨이퍼를 뺀 보정 전 오차가 두 Lot 이상 이어서 옮겨 간 경우.
  let keyCache = null;
  function key() {
    if (keyCache) return keyCache;
    const RSD = 6.5, STEP = 6;
    const wr = (l, w) => Math.max(l.stCh[w].rsdX, l.stCh[w].rsdY);
    const bad = {}; C.lots.forEach(l => [1, 2].forEach(w => { if (wr(l, w) > RSD && wr(l, 3 - w) <= RSD) bad[l.n] = w; }));
    const val = (n, k) => {
      if (n <= 0) return edge(k, C.prior[n][k]);
      const l = C.lots[n - 1], ws = [1, 2].filter(w => bad[n] !== w);
      return mean(ws.map(w => edge(k, l.rawEstCh[w][k])));
    };
    const cuts = [], comps = {}; let start = -2;
    for (let n = 2; n <= C.nLots; n++) {
      const base = k => { const a = []; for (let m = start; m < n; m++) a.push(val(m, k)); return mean(a); };
      const ks = KEYS.filter(k => { const b = base(k), d1 = val(n, k) - b, d2 = n < C.nLots ? val(n + 1, k) - b : d1; return Math.abs(d1) > STEP && Math.abs(d2) > STEP && d1 * d2 > 0; });
      if (ks.length) { cuts.push(n); comps[n] = ks; start = n; }
    }
    const events = {}; cuts.forEach(n => { const e = C.events.find(q => q.before === n); if (e) events[n] = e.id; });
    const excl = Object.keys(bad).map(Number).sort((a, b) => a - b);
    // 어떤 설정으로도 막을 수 없는 Lot: 변화가 처음 나타난 Lot과 이상 웨이퍼가 있는 Lot
    const unavoidable = [...new Set(cuts.concat(excl))].sort((a, b) => a - b);
    keyCache = { cuts, excl, chuck: bad, comps, events, unavoidable };
    return keyCache;
  }
  const replay = rule => O.replay(C, rule);
  const passStr = lots => lots.map(l => (l.pass ? 'o' : 'x')).join('');

  // ---- PART 5: 지시한 조건대로만 계산하는 엔진 ----
  // 지시에 없는 조건은 '흔한 기본값'으로 채운다. 그 기본값이 이 실습의 정의와 다르면 값이 틀어진다.
  //   k5: 'K'(dx에 +K5·y) | 'T'(교과서식 −R·y로 풀어 K5 부호가 반대)      nm1: 표본표준편차(n−1) 여부
  //   fly: 'iter'(15 nm 넘는 점을 없을 때까지 반복 제거) | 'once'(한 번만) | 'none'   perWafer: 웨이퍼(척)마다 따로 피팅
  //   rawPlus: 보정 전 오차 = 측정 K + 보정값 (false면 빼기)
  const COND_DEF = { k5: 'T', nm1: false, fly: 'none', perWafer: false, rawPlus: false };
  const COND_OK = { k5: 'K', nm1: true, fly: 'iter', perWafer: true, rawPlus: true };
  const condOf = c => Object.assign({}, COND_DEF, c || {});
  const sdOf = (a, nm1) => { const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - (nm1 ? 1 : 0))); };
  function cleanBy(pts, fly) {
    let kept = pts.slice(); const removed = [];
    if (fly === 'none') return { K: O.fit6(kept), kept, removed };
    for (let it = 0; it < 200; it++) {
      const K = O.fit6(kept), badp = O.resid(kept, K).filter(r => Math.abs(r.rx) > O.FLY_CUT || Math.abs(r.ry) > O.FLY_CUT).map(r => r.p);
      if (!badp.length) return { K, kept, removed };
      removed.push(...badp); kept = kept.filter(p => !badp.includes(p));
      if (fly === 'once') return { K: O.fit6(kept), kept, removed };
    }
    return { K: O.fit6(kept), kept, removed };
  }
  // pts: 한 Lot의 측정점(chuck 포함), Cn: 그 Lot에 걸린 보정값(없으면 0)
  function calcLot(pts, Cn, condIn) {
    const cd = condOf(condIn), groups = cd.perWafer ? [...new Set(pts.map(p => p.chuck))].map(w => pts.filter(p => p.chuck === w)) : [pts];
    const per = groups.map(g => cleanBy(g, cd.fly)), P = [].concat(...per.map(f => f.kept)), R = [].concat(...per.map(f => O.resid(f.kept, f.K)));
    const K = O.avgK(per.map(f => f.K)), Kout = Object.assign({}, K); if (cd.k5 !== 'K') Kout.K5 = -K.K5;
    const raw = {}; KEYS.forEach(k => { raw[k] = Kout[k] + (cd.rawPlus ? 1 : -1) * (Cn ? Cn[k] : 0); });
    return { avrX: mean(P.map(p => p.dx)), avrY: mean(P.map(p => p.dy)), sigX: 3 * sdOf(P.map(p => p.dx), cd.nm1), sigY: 3 * sdOf(P.map(p => p.dy), cd.nm1),
      rsdX: 3 * sdOf(R.map(q => q.rx), cd.nm1), rsdY: 3 * sdOf(R.map(q => q.ry), cd.nm1), K: Kout, raw, n: P.length, removed: per.reduce((s, f) => s + f.removed.length, 0) };
  }
  const COLS = ['avrX', 'avrY', 'sigX', 'sigY', 'rsdX', 'rsdY'].concat(KEYS).concat(KEYS.map(k => 'raw' + k));
  const cell = (r, c) => (/^raw/.test(c) ? r.raw[c.slice(3)] : /^K\d$/.test(c) ? r.K[c] : r[c]);
  const TOL = c => (/^avr/.test(c) ? 0.05 : /^(sig|rsd)/.test(c) ? 0.05 : /K[12]$/.test(c) ? 0.05 : 0.0006);
  const calcAll = cond => C.lots.map(l => calcLot(l.pts, l.C, cond));
  const truthAll = () => calcAll(COND_OK);
  // 채택한 결과가 기준 계산과 얼마나 다른지: 다른 칸 수와 열 목록
  function diffAll(cond) {
    const a = calcAll(cond), t = truthAll(), bad = {}; let n = 0;
    a.forEach((r, i) => COLS.forEach(c => { if (Math.abs(cell(r, c) - cell(t[i], c)) > TOL(c)) { n++; (bad[c] = bad[c] || []).push(i + 1); } }));
    return { n, total: a.length * COLS.length, cols: bad };
  }

  // ---- 답을 아는 예제(검증용 데이터) ----
  const grid = () => { const a = []; for (let x = -120; x <= 120; x += 30) for (let y = -120; y <= 120; y += 30) if (Math.hypot(x, y) <= 135) a.push([x, y]); return a; };
  const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const gauss = r => () => Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
  const mk = (xy, f, chuck) => xy.map(([x, y], i) => { const d = f(x, y, i); return { chuck: chuck || 1, x, y, dx: d[0], dy: d[1] }; });
  let testCache = null;
  function tests() {
    if (testCache) return testCache;
    const G = grid();
    // 1) 손 계산 예제: Tx 5, Ty −3, M 0.2, R 0.1 (STEP 2-7) → K 표기로 K5 = −0.1
    const t1 = mk(G, (x, y) => [5 + 0.2 * x - 0.1 * y, -3 + 0.2 * y + 0.1 * x]);
    // 2) 퍼짐 예제: 값 8개의 표본표준편차 × 3 (STEP 3-2)
    const v = [2, 4, 4, 4, 5, 5, 7, 9], t2 = v.map((d, i) => ({ chuck: 1, x: (i % 4) * 30 - 45, y: i < 4 ? 30 : -30, dx: d, dy: 0 }));
    // 3) 튄 점 예제: 큰 튄 점 하나가 피팅을 끌어, 한 번만 거르면 두 번째 튄 점이 남는다 (STEP 3-4)
    const g3 = gauss(rng(7)), t3 = mk(G, (x, y) => [2 + 0.03 * x + 0.02 * y + g3() * 0.8, -1 + 0.03 * y - 0.02 * x + g3() * 0.8]);
    const far = t3.reduce((b, p, i) => (p.x + p.y > t3[b].x + t3[b].y ? i : b), 0), near = t3.reduce((b, p, i) => (i !== far && Math.hypot(p.x - t3[far].x, p.y - t3[far].y) < Math.hypot(t3[b].x - t3[far].x, t3[b].y - t3[far].y) || b === far ? i : b), far === 0 ? 1 : 0);
    t3[far].dx += 120; t3[near].dx += 21;
    // 4) 보정 전 오차 예제: 측정 K1 +1.2, 걸린 보정값 −5.0 → −3.8 (STEP 4-4)
    const t4 = mk(G, () => [1.2, 0]), c4 = Object.assign(O.zeroK(), { K1: -5.0 });
    // 5) 두 웨이퍼 예제: 척 1은 +2 nm, 척 2는 −2 nm만 밀린 두 장. 웨이퍼마다 풀면 남는 것이 없다.
    const t5 = mk(G, () => [2, 0], 1).concat(mk(G, () => [-2, 0], 2));
    const run = (pts, Cn, cond) => calcLot(pts, Cn || null, cond);
    testCache = [
      { id: 't1', name: '손 계산 예제', from: 'STEP 2-7', what: '6para 피팅과 K5 부호', cond: 'k5',
        desc: 'Tx 5 nm, Ty −3 nm, 배율 0.2 ppm, 회전 0.1 μrad로 만든 노이즈 없는 지도', expect: 'K1 5.00, K2 −3.00, K3 0.2000, K4 0.2000, K5 −0.1000, K6 0.1000',
        show: r => KEYS.map(k => `${k} ${fx(r.K[k], dec(k))}`).join(', '), pass: r => Math.abs(r.K.K5 + 0.1) < 1e-3 && Math.abs(r.K.K1 - 5) < 1e-2, pts: t1, C: null },
      { id: 't2', name: '퍼짐 예제', from: 'STEP 3-2', what: '3sig의 n−1', cond: 'nm1',
        desc: 'dx 값 8개: 2, 4, 4, 4, 5, 5, 7, 9 (평균 5)', expect: '3sig X 6.41 (표본표준편차 2.138 × 3)',
        show: r => `3sig X ${fx(r.sigX, 2)}`, pass: r => Math.abs(r.sigX - 6.414) < 0.02, pts: t2, C: null },
      { id: 't3', name: '튄 점 예제', from: 'STEP 3-4', what: '튄 점을 없을 때까지 반복 제거', cond: 'fly',
        desc: '정상 점 사이에 크게 튄 점 1개와 그 옆에 덜 튄 점 1개가 있는 웨이퍼 한 장', expect: '뺀 점 2개',
        show: r => `뺀 점 ${r.removed}개, rsd X ${fx(r.rsdX, 1)} nm`, pass: r => r.removed === 2, pts: t3, C: null },
      { id: 't4', name: '보정 전 오차 예제', from: 'STEP 4-4', what: '보정값을 더하는지', cond: 'rawPlus',
        desc: '측정 K1 +1.2 nm, 그 Lot에 걸린 K1 보정값 −5.0 nm', expect: 'rawK1 −3.80 nm',
        show: r => `rawK1 ${fx(r.raw.K1, 2)} nm`, pass: r => Math.abs(r.raw.K1 + 3.8) < 0.01, pts: t4, C: c4 },
      { id: 't5', name: '두 웨이퍼 예제', from: 'STEP 5-2 정의', what: '웨이퍼마다 따로 피팅', cond: 'perWafer',
        desc: '척 1 웨이퍼는 +2 nm, 척 2 웨이퍼는 −2 nm만 한쪽으로 밀린 Lot 하나', expect: 'rsd X 0.00 nm (웨이퍼마다 풀면 남는 것이 없음)',
        show: r => `rsd X ${fx(r.rsdX, 2)} nm`, pass: r => r.rsdX < 0.01, pts: t5, C: null }
    ].map(t => Object.assign(t, { run: cond => run(t.pts, t.C, cond) }));
    return testCache;
  }

  // v4의 객관식 확인 문제 가운데 새로 만든 실습 스텝의 것은 뺀다(실습 스텝은 고르는 문제를 쓰지 않는다). 개념 스텝의 것은 그대로 둔다.
  if (window.V3_QUIZ) ['s-0-2', 's-5-1', 's-5-2', 's-5-3', 's-5-4', 's-5-5', 's-5-6', 's-6-1', 's-6-2', 's-6-3', 's-6-4', 's-6-5', 's-6-6', 's-6-7', 's-7-4', 's-7-5', 's-8-2', 's-8-3'].forEach(k => { delete window.V3_QUIZ[k]; });
  // 스텝 잠금: 앞에서 남겨야 할 것을 남기지 않으면 뒤 스텝이 열리지 않는다. 열려 있으면 null.
  function gateInfo(id) {
    if (S.p5.skip) return null;
    const sec = id ? document.getElementById(id) : null; if (id && (!sec || sec.dataset.need !== 'data')) return null;
    if (!(S.p5.adopted && S.p5.adopted.ok)) return { msg: '이 스텝은 PART 5에서 A, B, C 결과를 시뮬레이션에서 읽고, STEP 5-6에서 사수에게 보낼 보고 메모를 저장한 뒤에 열립니다.', btn: 'STEP 5-6으로 가기', go: 's-5-6' };
    if (!id) return null;
    if (/^s-6-[2-7]$/.test(id) && !S.p6.hypo) return { msg: '이 스텝은 STEP 6-1에서 첫 가설을 남긴 뒤에 열립니다. 자료를 보기 전의 생각을 먼저 남겨 두어야, 조사 뒤에 무엇이 생각을 바꿨는지 돌아볼 수 있습니다.', btn: 'STEP 6-1로 가기', go: 's-6-1' };
    if (id === 's-6-7' && !S.p6.final) return { msg: '이 스텝은 STEP 6-5에서 판정을 최종 확정한 뒤에 열립니다. 보고는 확정한 판정을 바탕으로 씁니다.', btn: 'STEP 6-5로 가기', go: 's-6-5' };
    if (/^s-(7-[45]|8-[23])$/.test(id) && !S.p6.final) return { msg: '이 스텝은 PART 6에서 사건 판정을 최종 확정한 뒤에 열립니다. 여기서 쓰는 숫자와 해석이 그 판정에서 나옵니다.', btn: S.p6.hypo ? 'STEP 6-4로 가기' : 'STEP 6-1로 가기', go: S.p6.hypo ? 's-6-4' : 's-6-1' };
    return null;
  }
  const gateOpen = id => !gateInfo(id);
  window.V5 = {
    O, C, KEYS, get S() { return S; }, save, flush, log, on: f => subs.push(f), emit, cur,
    edge, unit, dec, fx, LN, TN, jo, joK, textIssue, esc, COMP, key, replay, passStr,
    COND_DEF, COND_OK, condOf, calcLot, calcAll, truthAll, diffAll, COLS, cell, TOL, tests,
    gateOpen, gateInfo, skipGate() { S.p5.skip = true; log('gate_skip', {}); if (window.V3) V3.refresh(); emit('gate'); },
    reset() { S = blank(); flush(); try { localStorage.removeItem('ovl5-step'); localStorage.removeItem('ovl5-done'); } catch (e) { } location.hash = ''; location.reload(); },
    load(obj) { S = obj; flush(); location.reload(); }
  };
})();
