/* PART 5 AI 계산 검증: AI에게 말로 지시 -> 지시에 없는 조건은 AI가 흔한 방식으로 채움 -> 답을 아는 예제로 틀린 곳을 찾아 고침 -> 채택
   엔진은 지시받은 조건대로 실제로 계산한다. 그래서 '그럴듯하지만 틀린 숫자'가 꾸민 것이 아니라 계산 결과로 나온다. */
(function () {
  'use strict';
  const V = window.V5, O = V.O, C = V.C, KEYS = V.KEYS, esc = V.esc, fx = V.fx, LN = V.LN;
  const $ = id => document.getElementById(id);
  const P = () => V.S.p5;
  const status = (id, msg, bad) => { const e = $(id); if (!e) return; e.textContent = msg || ''; e.classList.toggle('bad', !!bad); };
  const clone = o => JSON.parse(JSON.stringify(o));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const cond = () => V.condOf(P().cond);

  // 조건 이름과, 지시를 받아들였을 때의 말
  const NAME = { k5: '회전 항의 식(K5 부호)', nm1: '표준편차를 나누는 수', fly: '튄 점 거르기', perWafer: '피팅 단위', rawPlus: '보정 전 오차 계산' };
  const ACCEPT = {
    k5: { K: '회전 항은 dx = K1 + K3·x + K5·y 식 그대로 풉니다.' },
    nm1: { true: '표준편차는 n−1로 나눕니다(표본표준편차).', false: '표준편차는 n으로 나눕니다.' },
    fly: { iter: '잔차가 15 nm를 넘는 점은 더 빠지는 점이 없을 때까지 반복해서 뺍니다.', once: '잔차가 15 nm를 넘는 점을 한 번 빼고 다시 풉니다.', none: '튄 점은 빼지 않습니다.' },
    perWafer: { true: '피팅과 튄 점 거르기는 웨이퍼(척)마다 따로 합니다.', false: '두 장을 합쳐 한 번에 피팅합니다.' },
    rawPlus: { true: '보정 전 오차는 측정 K에 보정값을 더해 구합니다.', false: '보정 전 오차는 측정 K에서 보정값을 빼서 구합니다.' }
  };
  // 계산 방식을 물었을 때의 답 (실제로 쓴 방식을 그대로 말한다)
  const TRUTH = {
    k5: { T: '회전 항은 교과서식 표기대로 dx = Tx + M·x − R·y로 풀고, 구한 R을 그대로 K5 자리에 적었습니다.', K: '회전 항은 지시대로 dx = K1 + K3·x + K5·y 식 그대로 풀었습니다.' },
    nm1: { false: '표준편차는 편차 제곱의 합을 n으로 나눠 구했습니다. 3sig와 rsd 모두 같은 방식입니다.', true: '표준편차는 지시대로 n−1로 나눴습니다. 3sig와 rsd 모두 같은 방식입니다.' },
    fly: { none: '튄 점은 빼지 않고 모든 측정점을 그대로 썼습니다.', once: '잔차가 15 nm를 넘는 점을 한 번 빼고 다시 풀었습니다. 다시 푼 뒤에 새로 기준을 넘는 점이 있는지는 확인하지 않았습니다.', iter: '잔차가 15 nm를 넘는 점을, 더 빠지는 점이 없을 때까지 반복해서 뺐습니다.' },
    perWafer: { false: 'Lot의 두 장을 합쳐 한 번에 피팅했습니다. 튄 점도 합친 상태에서 걸렀습니다.', true: '지시대로 웨이퍼(척)마다 따로 피팅하고, K는 두 장의 평균을 냈습니다.' },
    rawPlus: { false: '보정 전 오차는 측정 K에서 보정값을 빼서 구했습니다.', true: '보정 전 오차는 지시대로 측정 K에 보정값을 더해 구했습니다.' }
  };
  // 예제마다 견줄 값 하나
  const Q = {
    t1: { label: 'K5', unit: 'μrad', truth: -0.1, tol: 0.005, d: 4, get: r => r.K.K5, hint: 'STEP 2-8의 부호 규칙으로 구합니다.' },
    t2: { label: '3sig X', unit: 'nm', truth: 6.41, tol: 0.03, d: 2, get: r => r.sigX, hint: '평균 5, 편차 제곱의 합 32입니다. 무엇으로 나누는지는 STEP 3-2에서 확인하세요.' },
    t3: { label: '뺀 점 수', unit: '개', truth: 2, tol: 0, d: 0, get: r => r.removed, hint: '한 점을 빼고 다시 풀면 나머지 점들의 잔차가 달라집니다. STEP 3-4의 순서대로 따져 보세요.' },
    t4: { label: 'rawK1', unit: 'nm', truth: -3.8, tol: 0.02, d: 2, get: r => r.raw.K1, hint: 'STEP 4-4의 계산 예시와 같은 숫자입니다.' },
    t5: { label: 'rsd X', unit: 'nm', truth: 0, tol: 0.02, d: 2, get: r => r.rsdX, hint: '웨이퍼마다 풀면 각 장의 밀림이 모두 K1으로 설명됩니다.' }
  };

  // ---------- 지시문 해석 ----------
  // 지시가 아니라 묻거나 확인을 부탁하는 말
  const isQ = t => /(뭐야|뭐지|뭔가|뭔지|뭐예요|무슨\s*뜻|뜻이|의미|왜\s|왜$|이유|인가요|일까|맞아|맞나|맞는지|맞지|확인해\s*(봐|줘|주)|확인\s*좀|봐\s*줘$|점검)/.test(t) && !/(로|으로|게|도록)\s*(해|바꿔|고쳐|계산|나눠|풀어|빼|더해)\s*(줘|주세요|라|봐)?\s*\.?$/.test(t);
  function parseCond(t, curFly) {
    const s = {};
    if (/\+\s*k\s*5|k\s*5\s*[·*⋅×]\s*y|k\s*(para)?\s*표기|k\s*5\s*=\s*[-−]\s*r|k\s*5.{0,16}(부호|반대|음수|마이너스|뒤집|바꿔|바꾸)|부호.{0,12}k\s*5/i.test(t)) s.k5 = 'K';
    if (/(n\s*[-−–]\s*1|표본\s*표준\s*편차).{0,14}(말고|말아|마(?![가-힣])|마세요|않|안\s*나|아니라|대신)/i.test(t)) s.nm1 = false;
    else if (/n\s*[-−–]\s*1|표본\s*표준\s*편차|ddof|불편\s*(분산|추정)/i.test(t)) s.nm1 = true;
    else if (/모\s*표준\s*편차|n\s*으로\s*나/.test(t)) s.nm1 = false;
    if (/(튄|이상치|outlier|아웃라이어|15\s*nm)/i.test(t)) {
      if (/(반복|없을\s*때까지|없어질\s*때까지|안\s*나올\s*때까지|더\s*(이상)?\s*(빠지|없|안)|계속|될\s*때까지)/.test(t)) s.fly = 'iter';
      else if (/(빼|뺀|제거|거르|걸러|제외)/.test(t) && curFly !== 'iter') s.fly = /(빼지\s*말|제거하지\s*말|그대로\s*둬)/.test(t) ? 'none' : 'once';
    }
    if ((/(웨이퍼|척|chuck|wafer|장)\s*(마다|별로|별|각각|단위로|단위|따로)/i.test(t) && /(피팅|풀어|풀고|풀\s|푼|맞춰|fit|6\s*para|최소\s*제곱|거르|걸러|k\s*(를|값|1)|따로)/i.test(t)) || /(따로|각각)\s*(풀|피팅|맞)|두\s*장을?\s*(나눠|따로)/i.test(t)) s.perWafer = true;
    else if (/두\s*장을?\s*(합쳐|모아)\s*(서)?\s*(풀|피팅)/.test(t)) s.perWafer = false;
    if (/더하지\s*(말|마|않)|더하는\s*게\s*아니라/.test(t)) { if (/(보정\s*전|raw|보정\s*값)/i.test(t)) s.rawPlus = false; }
    else if (/(보정\s*전\s*오차|raw\s*k?\d?).{0,40}(더하|더해|더한|\+|합친|합한)|측정\s*k\s*(에|\+).{0,14}보정\s*값?.{0,8}(더|\+)|보정\s*값을?\s*(더하|더해|더한)|빼지\s*말고\s*더/i.test(t)) s.rawPlus = true;
    return s;
  }
  const TOPIC = { nm1: /표준\s*편차|3\s*sig|시그마|rsd|n\s*[-−–]\s*1|나눴|나눈|퍼짐/i, k5: /k\s*5|부호|회전|직교|표기|식으로/i, fly: /튄|이상치|outlier|15\s*nm|거르|걸렀|제거/i, perWafer: /웨이퍼|척|두\s*장|합쳐|따로|피팅\s*단위/i, rawPlus: /보정\s*전|raw|보정\s*값/i };
  const isAsk = t => /[?？]\s*$/.test(t) || /(어떻게|어떤\s*(방식|방법|식|가정|기준)|무슨\s*(방식|가정)|뭘로|무엇으로).{0,24}(계산|구했|구한|풀었|푼|처리|나눴|했|썼|정했)|(가정|전제|기본값|계산\s*(방식|방법|조건)).{0,12}(뭐|알려|말해|설명|나열|정리)/.test(t);
  const isCalc = t => /(계산|구해|뽑아|돌려|산출|만들어|다시\s*해|분석|피팅|풀어\s*줘)/.test(t);

  // ---------- 계산 ----------
  function recalc(why) {
    const p = P(); p.ver = (p.ver || 0) + 1;
    if (!p.first) p.first = clone(p.cond);
    p.result = { ver: p.ver, t: Date.now(), cond: clone(p.cond) };
    V.log('calc_run', { ver: p.ver, cond: clone(p.cond), why }); V.save(); draw();
  }
  function how(k) {     // 이 조건을 어떻게 바로잡았나
    const p = P(), tk = V.tests().find(t => t.cond === k).id, tr = p.tests[tk];
    if (!p.result) return 'first';
    if (tr && tr.runs.some(r => !r.match)) return 'test';
    if (p.asked.indexOf(k) >= 0) return 'ask';
    return 'table';
  }
  function handler(t) {
    const p = P();
    if (p.adopted && p.adopted.ok) {
      if (/(뭘|무엇을|뭐를|어디를|어떤\s*걸).{0,8}(틀렸|틀린|고쳤|잘못)|틀린\s*(곳|것|게).{0,6}(뭐|어디|알려)/.test(t)) return { say: 'AI가 처음에 실습의 정의와 다르게 처리한 것과, 그것을 어떻게 바로잡았는지는 STEP 5-4의 **AI 검증 기록** 표에 조건별로 정리되어 있습니다. ‘한 일을 순서대로 보기’를 펼치면 지시와 확인의 순서도 볼 수 있습니다.', kind: 'redirect' };
      if (/(메모|정리|내\s*말).{0,12}(뭐|뭘|무엇|어떻게|써|적)/.test(t)) return { say: '표를 그대로 옮기지 않아도 됩니다. 이번에 겪은 일을 바탕으로, **다음에 AI에게 계산을 맡긴다면 무엇을 먼저 말해 주고 무엇으로 확인할지**를 내 말로 적어 보세요. 면접에서 “AI를 어떻게 활용했습니까”에 답할 문장이 됩니다.', kind: 'method' };
    }
    if (p.adopted && p.adopted.ok && !isAsk(t) && !isQ(t)) {
      const set0 = parseCond(t, cond().fly);
      if (Object.keys(set0).length || isCalc(t)) return { say: `${p.adopted.ver}차 계산을 이미 채택했습니다. 채택한 뒤에는 계산 방식을 바꾸지 않습니다. PART 6에서 요청하는 자료는 모두 채택한 계산으로 뽑습니다.\n계산을 어떻게 했는지는 계속 물어볼 수 있습니다.`, kind: 'calc_locked' };
      return null;
    }
    if (/(맞게|맞아|맞는|맞나|틀린|틀렸|정확|믿어도|확실|오류|문제\s*없)/.test(t) && !Object.keys(parseCond(t, cond().fly)).length) return { say: p.result ? '제 계산이 맞는지는 제가 보증하지 못합니다. 지시에 적히지 않은 계산 방식은 제가 흔히 쓰는 방식으로 정했고, 그 방식이 이 실습의 정의와 같은지는 저도 알 수 없습니다.\n확인하는 방법은 두 가지입니다. 답을 아는 예제를 계산시켜 견주거나(STEP 5-3), 제가 어떤 방식으로 계산했는지 물어보세요.' : '아직 계산한 것이 없습니다. 먼저 무엇을 계산할지 지시해 주세요.', kind: 'method' };
    if (/(정의|교재|실습|배운|앞에서).{0,8}(대로|처럼|맞춰|따라)/.test(t) && !Object.keys(parseCond(t, cond().fly)).length && !(p.adopted && p.adopted.ok)) return { say: '‘정의대로’만으로는 어떤 정의인지 알 수 없습니다. 저는 이 실습의 교재를 보지 못했습니다.\n무엇을 어떻게 계산할지 조건을 하나씩 말해 주세요. 어떤 조건이 있는지는 STEP 5-2의 정의 표에 있습니다. 표의 문장을 내 말로 옮겨 지시하면 됩니다.', kind: 'clarify' };
    if (/(예제).{0,12}(계산|돌려|풀어|넣어|확인)/.test(t) && !isAsk(t)) return { say: '예제는 가운데 화면(STEP 5-3)의 예제 카드에서 계산시킬 수 있습니다. 카드에 **내가 아는 답**을 먼저 적고 ‘AI에게 계산시키기’를 눌러 주세요. 답을 먼저 적어 두어야 AI 결과에 끌려가지 않습니다.', kind: 'redirect' };
    { const th = /(\d+(?:\.\d+)?)\s*nm/i.exec(t); if (th && +th[1] !== O.FLY_CUT && /(튄|이상치|outlier|잔차)/i.test(t) && /(넘|이상|초과|기준|빼|제거|거르|걸러)/.test(t) && !isAsk(t) && !isQ(t)) return { say: `튄 점을 거르는 기준을 ${th[1]} nm로 말씀하셨습니다. 이 계산 도구는 잔차 기준을 ${O.FLY_CUT} nm로만 계산합니다. STEP 5-2의 정의에서 기준값을 확인하고 다시 지시해 주세요.`, kind: 'clarify' }; }
    const exq = /예제\s*([1-5])/.exec(t);
    if (isAsk(t) || isQ(t) || (exq && /(왜|이유|다르|달라|틀|이상해|안\s*맞|개야|나와|나왔)/.test(t))) {
      let ks = Object.keys(TOPIC).filter(k => TOPIC[k].test(t));
      if (exq) { const tt = V.tests()[+exq[1] - 1]; if (tt) ks = [tt.cond]; }
      const general = /(가정|전제|기본값|조건|방식|방법|어떻게\s*(계산|구했|풀었|한\s*거|했))/.test(t) && !ks.length;
      if (!ks.length && !general) return null;
      if (!p.result) return { say: '아직 계산한 것이 없어서 제 계산 방식을 말씀드릴 수 없습니다. 이 실습에서 쓰는 정의는 STEP 5-2의 정의 표에 있습니다.\n먼저 무엇을 계산할지 지시해 주세요. 계산한 뒤에는 제가 각 값을 어떤 방식으로 구했는지 물어볼 수 있습니다.', kind: 'method' };
      if (general || ks.length > 2) return { say: '계산 방식은 하나씩 짚어 물어봐 주세요. 한꺼번에 나열해 드리면 어디가 정의와 다른지 스스로 찾을 기회가 없어집니다.\n제가 방식을 정해야 했던 곳은 STEP 5-2의 정의 표에 있는 항목들입니다. 예: “표준편차는 어떻게 계산했어?”, “튄 점은 어떻게 처리했어?”, “피팅은 웨이퍼마다 따로 했어?”\n어디부터 물을지는 STEP 5-3에서 답이 다르게 나온 예제가 알려 줍니다.', kind: 'method' };
      if (!isAsk(t) && !exq && /(뭐야|뭐지|무슨\s*뜻|뜻이|의미|왜\s|왜$|이유)/.test(t) && !/(어떻게|했|구했|계산)/.test(t)) return null;
      const c = cond(); ks.forEach(k => { if (p.asked.indexOf(k) < 0) p.asked.push(k); });
      V.log('method_ask', { topics: ks }); V.save(); draw();
      return { say: (ks.length > 1 ? '제가 실제로 쓴 계산 방식입니다.\n' : '') + ks.map(k => (ks.length > 1 ? `- ${NAME[k]}: ` : '') + TRUTH[k][String(c[k])]).join('\n') + '\n이 방식이 실습의 정의와 같은지는 STEP 5-2의 정의 표와 견줘 보세요. 다르면 어떻게 바꿀지 지시해 주세요.', kind: 'method' };
    }
    if (cond().fly === 'once' && /(튄|이상치|outlier)/i.test(t) && /(한\s*번\s*더|두\s*번|세\s*번|또\s*빼|다시\s*(한\s*번\s*)?빼)/.test(t) && !/(반복|없을\s*때까지|계속)/.test(t)) return { say: '튄 점은 지금 한 번 빼고 다시 풀고 있습니다. 횟수를 정해 더 빼는 방식은 지원하지 않습니다. **언제까지** 뺄지를 조건으로 말해 주세요. STEP 5-2의 정의 표에 그 조건이 있습니다.', kind: 'clarify' };
    const set = parseCond(t, cond().fly), keys = Object.keys(set).filter(k => p.cond[k] !== set[k]);
    if (!keys.length && Object.keys(set).length && p.result && !(p.adopted && p.adopted.ok)) { Object.keys(set).forEach(k => { if (p.asked.indexOf(k) < 0) p.asked.push(k); }); V.log('method_ask', { topics: Object.keys(set), via: 'instruct' }); V.save();
      return { say: '이미 그 방식으로 계산하고 있어서 바뀐 것이 없습니다.\n' + Object.keys(set).map(k => '- ' + (ACCEPT[k][String(set[k])] || TRUTH[k][String(set[k])])).join('\n'), kind: 'calc' }; }
    if (!keys.length && !isCalc(t)) return null;
    if (p.adopted && p.adopted.ok) return null;
    if (!keys.length && p.result) return { say: `바뀐 계산 조건이 없어 다시 계산하지 않았습니다. 결과는 ${p.result.ver}차 계산 그대로입니다.` + (/(웨이퍼|척|장)\s*(마다|별로|별|각각)/.test(t) ? '\n‘웨이퍼마다’가 결과를 웨이퍼별로 보여 달라는 뜻이면, 웨이퍼별 값은 PART 6에서 요청해 볼 수 있습니다. 계산 방식을 바꾸라는 뜻이면 무엇을 웨이퍼마다 따로 할지 말해 주세요.' : '\n계산 방식을 바꾸려면 무엇을 어떻게 할지 말해 주세요. 제가 어떻게 계산했는지 물어볼 수도 있습니다.'), kind: 'calc' };
    keys.forEach(k => { if (set[k] === V.COND_OK[k]) { p.how = p.how || {}; if (!p.how[k]) p.how[k] = how(k); } p.cond[k] = set[k]; });
    p.said.push({ t: Date.now(), text: t, set: keys.reduce((o, k) => (o[k] = set[k], o), {}) });
    V.log('calc_instruct', { text: t, set: keys.reduce((o, k) => (o[k] = set[k], o), {}) });
    const firstRun = !p.result; recalc(firstRun ? 'first' : keys.length ? 'instruct' : 'rerun');
    const acc = keys.map(k => '- ' + ACCEPT[k][String(set[k])]).join('\n');
    const head = firstRun ? `Lot ${C.nLots}개의 avr, 3sig, rsd, 측정 K, 보정 전 오차를 계산했습니다. 결과 표는 가운데 화면(STEP 5-2)에 있습니다.` : keys.length ? `지시를 반영해 Lot ${C.nLots}개를 다시 계산했습니다. (${p.ver}차 계산)` : `같은 방식으로 다시 계산했습니다. 바뀐 조건이 없어 결과는 그대로입니다.`;
    return { say: head + (acc ? '\n**이번에 받아들인 지시**\n' + acc : '') + (firstRun ? '\n지시에 적히지 않은 계산 방식은 제가 흔히 쓰는 방식으로 정했습니다. 결과를 쓰기 전에 STEP 5-3의 예제로 확인해 보세요.' : keys.length ? '\n고친 것이 맞는지 STEP 5-3의 예제로 다시 확인해 보세요.' : ''), kind: 'calc' };
  }
  const BRIEF = [
    [/dx_?nm|dy_?nm/i, '**dx_nm, dy_nm**은 그 마크 위치에서 잰 어긋남입니다. 그 Lot에 걸린 보정이 이미 반영된 측정값이라서, 자재 자체의 상태를 보려면 보정값을 다시 더해 보정 전 오차로 바꿔야 합니다. (STEP 4-4)'],
    [/chuck|척/i, '**척(chuck)**은 노광기 안에서 웨이퍼를 올려놓는 판입니다. 이 장비에는 척이 두 개 있어 Lot마다 척 1과 척 2에서 한 장씩, 두 장을 쟀습니다. 척마다 버릇이 조금 달라 두 장을 나눠 보는 것이 중요합니다.'],
    [/field|mark|샷|마크/i, '웨이퍼 한 장에서 샷 13개를 재고, 샷마다 네 모서리의 마크 4개를 잽니다. 그래서 웨이퍼 한 장에 측정점이 52개, Lot 하나(두 장)에 104개입니다.'],
    [/참조한\s*lot|이전\s*lot/i, '‘참조한 Lot’은 시스템이 그 Lot의 보정값을 정할 때 평균한 앞 Lot들입니다. 기본은 직전에 측정한 Lot 3개입니다. Lot1~Lot3은 화면에 없는 이전 Lot을 함께 참조했습니다.'],
    [/누가.{0,10}보정|보정값.{0,10}(누가|어떻게\s*정)/, '보정값은 사람이 넣지 않습니다. 시스템이 직전에 측정한 Lot 3개의 보정 전 오차를 평균해 다음 Lot에 자동으로 넣습니다. 엔지니어가 정하는 것은 어떤 Lot을 참조할지입니다. (STEP 4-3)']
  ];

  // ---------- 5-1 ----------
  function drawBrief() {
    if (!$('v5-b-sit')) return;
    const out = C.lots.filter(l => !l.pass).map(l => l.n), N = C.nLots;
    $('v5-b-sit').innerHTML = C.lots.map(l => `<div class="v5-lotc ${l.pass ? 'in' : 'out'}"><b>${l.id}</b><span>${l.pass ? 'spec in' : 'spec out'}</span></div>`).join('') + Array.from({ length: C.nFut }, (_, i) => `<div class="v5-lotc fut"><b>${LN(N + i + 1)}</b><span>진행 예정</span></div>`).join('');
    $('v5-b-story').innerHTML = `최근 ${N} Lot 가운데 <strong>${out.length}개 Lot이 관리 기준을 벗어났습니다(spec out).</strong> ${LN(N + 1)} 진행 전에 원인을 찾아 참조 설정을 다시 잡아야 합니다.`;
    const n = C.lots.reduce((s, l) => s + l.pts.length, 0);
    $('v5-b-n').textContent = `Lot ${N}개, 웨이퍼 ${N * 2}장, 측정점 ${n.toLocaleString()}개`; $('v5-b-ne').textContent = C.events.length + '건';
    const why = $('v5-c-why'); if (why) why.innerHTML = why.innerHTML.replace('Lot 10개, 측정점 1,040개', `Lot ${N}개, 측정점 ${n.toLocaleString()}개`);
    const rows = C.lots[0].pts.slice(0, 5).map(p => `<tr><td>${LN(p.lot)}</td><td class="n">${p.chuck}</td><td class="n">${p.field}</td><td class="n">${p.mark}</td><td class="n">${fx(p.x, 1)}</td><td class="n">${fx(p.y, 1)}</td><td class="n">${fx(p.dx, 2)}</td><td class="n">${fx(p.dy, 2)}</td></tr>`).join('');
    $('v5-b-meas').innerHTML = `<div class="v5-tw"><table class="v5-t"><thead><tr><th>lot</th><th class="n">chuck</th><th class="n">field</th><th class="n">mark</th><th class="n">x_mm</th><th class="n">y_mm</th><th class="n">dx_nm</th><th class="n">dy_nm</th></tr></thead><tbody>${rows}<tr><td colspan="8" class="more">… 모두 ${n.toLocaleString()}줄</td></tr></tbody></table></div>`;
    const b = $('v5-b-corr'); b.innerHTML = ''; const card = V.viz.card({ kind: 'corr' }, {}); card.querySelector('.v5-card-h').remove(); b.appendChild(card);
  }

  // ---------- 5-2 결과 표 ----------
  const HEAD = [['avrX', 'avr X', 'nm', 2], ['avrY', 'avr Y', 'nm', 2], ['sigX', '3sig X', 'nm', 2], ['sigY', '3sig Y', 'nm', 2], ['rsdX', 'rsd X', 'nm', 2], ['rsdY', 'rsd Y', 'nm', 2]]
    .concat(KEYS.map(k => [k, k, V.unit(k), V.dec(k)])).concat(KEYS.map(k => ['raw' + k, 'raw' + k, V.unit(k), V.dec(k)]));
  function drawCalc() {
    const p = P(), sb = $('v5-c-said'); if (!sb) return;
    const keys = Object.keys(p.cond);
    sb.innerHTML = p.result ? (keys.length ? '<ul class="v5-said">' + keys.map(k => `<li><b>${NAME[k]}</b>${ACCEPT[k][String(p.cond[k])]}</li>`).join('') + '</ul>' : '<p class="small">계산 방식에 대해 따로 지시한 것이 없습니다.</p>')
      + '<p class="small">여기 없는 계산 방식은 AI가 스스로 정했습니다. 어떻게 정했는지는 AI에게 물어볼 수 있습니다.</p>' : '<p class="locked">아직 지시한 것이 없습니다. 오른쪽 패널에 계산을 요청해 보세요.</p>';
    const rb = $('v5-c-result');
    if (!p.result) { rb.innerHTML = ''; return; }
    const rows = V.calcAll(p.cond);
    rb.innerHTML = `<h4 class="v3-sub">AI 계산 결과 (${p.result.ver}차 계산)</h4><div class="v5-tw wide"><table class="v5-t calc"><thead><tr><th>Lot</th>${HEAD.map(h => `<th class="n">${h[1]}<small>${h[2]}</small></th>`).join('')}</tr></thead><tbody>`
      + rows.map((r, i) => `<tr><td>${LN(i + 1)}</td>${HEAD.map(h => `<td class="n">${fx(V.cell(r, h[0]), h[3])}</td>`).join('')}</tr>`).join('') + '</tbody></table></div>'
      + `<p class="small">표를 옆으로 밀면 측정 K와 보정 전 오차(rawK)가 이어집니다.${p.adopted && p.adopted.ok ? ' 이 결과를 채택했습니다.' : ' 이 숫자가 맞는지는 아직 모릅니다. 다음 스텝에서 확인합니다.'}</p>`;
  }

  // ---------- 5-3 예제 ----------
  const tstate = (t, tr) => { if (!tr || !tr.runs.length) return 'none'; const last = tr.runs[tr.runs.length - 1]; return !same(last.cond, P().cond) ? 'stale' : last.match ? (last.expOk === false ? 'recheck' : 'same') : 'diff'; };
  function drawTests() {
    const p = P(), box = $('v5-tests'); if (!box) return;
    const done = !!(p.adopted && p.adopted.ok);
    const nStale = V.tests().filter(t => { const tr = p.tests[t.id]; return tr && String(tr.exp || '').trim() && /stale/.test(tstate(t, tr)); }).length;
    $('v5-t-state').innerHTML = !p.result ? '<b>아직 AI 계산 결과가 없습니다.</b> STEP 5-2에서 먼저 계산을 맡기세요.' : `<b>지금 확인하는 계산</b> ${p.result.ver}차 계산${done ? ' (채택함)' : ''}` + (nStale && !done ? ` <button type="button" class="v5-chip" id="v5-t-all">지시가 바뀐 예제 ${nStale}개 다시 확인</button>` : '');
    box.innerHTML = V.tests().map((t, i) => {
      const q = Q[t.id], tr = p.tests[t.id] || { exp: '', runs: [] }, st = tstate(t, tr), last = tr.runs[tr.runs.length - 1];
      const badge = { none: ['아직 확인 안 함', ''], stale: ['지시가 바뀌어 다시 확인 필요', 'warn'], same: ['내 답과 같음', 'ok'], recheck: ['같지만 내 답 재확인 필요', 'warn'], diff: ['내 답과 다름', 'no'] }[st];
      return `<article class="v5-test ${st}" data-t="${t.id}"><header><span class="v5-tag">예제 ${i + 1}</span><b>${esc(t.name)}</b><small>${esc(t.from)}에서 다룬 내용</small><span class="v5-vd ${badge[1]}">${badge[0]}</span></header>
        <p>${esc(t.desc)}</p>
        <div class="v5-test-g"><label><span class="v5-lab">내가 아는 답: ${q.label} (${q.unit})</span><input type="text" inputmode="decimal" data-exp value="${esc(tr.exp)}" placeholder="먼저 적어 주세요"${done ? ' disabled' : ''}><small class="v5-hint">${esc(q.hint)}</small></label>
        <div class="v5-test-r"><span class="v5-lab">AI 계산</span><b>${last ? fx(last.out, q.d) + ' ' + q.unit : '–'}</b><small>${last ? esc(last.show) : '아직 계산시키지 않았습니다'}</small></div>
        <button type="button" class="primary" data-run${!p.result || done ? ' disabled' : ''}>AI에게 계산시키기</button></div>
        ${tr.runs.length ? '<ol class="v5-test-h">' + tr.runs.map(r => `<li>${r.ver}차 계산: AI ${fx(r.out, q.d)} / 내 답 ${fx(r.exp, q.d)} <span class="v5-vd ${r.match ? 'ok' : 'no'}">${r.match ? '같음' : '다름'}</span></li>`).join('') + '</ol>' : ''}
        ${st === 'diff' ? `<p class="v5-next">답이 다릅니다. AI가 이 값을 어떻게 계산했는지 오른쪽 패널에서 물어보거나, 어떻게 고칠지 지시해 보세요. 내가 적은 답이 맞는지도 ${esc(t.from)}에서 다시 확인해 보세요.</p>` : st === 'recheck' ? `<p class="v5-next">AI 계산과 내 답이 같게 나왔지만, 적은 답이 ${esc(t.from)}의 내용과 다릅니다. 같은 방식으로 함께 틀렸을 수 있습니다. 그 스텝을 다시 확인하고 답을 고쳐 적어 보세요.</p>` : ''}<p class="status" data-st></p></article>`; }).join('');
  }
  function runTest(art) {
    const p = P(), t = V.tests().find(x => x.id === art.dataset.t), q = Q[t.id], inp = art.querySelector('[data-exp]'), st = art.querySelector('[data-st]');
    const exp = parseFloat(String(inp.value).replace('−', '-').replace(/[^0-9.\-]/g, ''));
    if (!isFinite(exp)) { st.textContent = '내가 아는 답을 먼저 숫자로 적어 주세요. AI 결과를 보기 전에 적어야 합니다.'; st.classList.add('bad'); return; }
    const r = t.run(p.cond), out = q.get(r), tr = p.tests[t.id] = p.tests[t.id] || { exp: '', runs: [] };
    tr.exp = inp.value.trim();
    const run = { t: Date.now(), ver: p.result.ver, cond: clone(p.cond), exp, out, show: t.show(r), match: Math.abs(out - exp) <= q.tol + 1e-9, expOk: Math.abs(exp - q.truth) <= q.tol + 1e-9 };
    tr.runs.push(run);
    V.log('test_run', { test: t.id, ver: run.ver, expected: exp, ai: +out.toFixed(4), match: run.match }); V.save(); draw();
  }

  // ---------- 5-4 채택과 기록 ----------
  function drawAdopt() {
    const p = P(), sum = $('v5-a-sum'); if (!sum) return;
    const done = !!(p.adopted && p.adopted.ok);
    sum.innerHTML = '<div class="v3-tblwrap"><table class="v3-tbl"><thead><tr><th>예제</th><th>견준 값</th><th>내가 아는 답</th><th>AI 계산</th><th>상태</th></tr></thead><tbody>' + V.tests().map((t, i) => {
      const q = Q[t.id], tr = p.tests[t.id], st = tstate(t, tr), last = tr && tr.runs[tr.runs.length - 1];
      const badge = { none: ['확인 안 함', 'warn'], stale: ['지시가 바뀐 뒤 확인 안 함', 'warn'], same: ['같음', 'ok'], diff: ['다름', 'no'] }[st];
      return `<tr><td>예제 ${i + 1}. ${esc(t.name)}</td><td>${q.label}</td><td>${last ? fx(last.exp, q.d) : '–'}</td><td>${last ? fx(last.out, q.d) : '–'}</td><td><span class="v5-vd ${badge[1]}">${badge[0]}</span></td></tr>`; }).join('') + '</tbody></table></div>';
    $('v5-adopt').disabled = !p.result || done; if (!confirmSig || done) $('v5-adopt').textContent = '이 계산 결과를 채택';
    if (done) status('v5-adopt-st', `${p.adopted.ver}차 계산을 채택했습니다. PART 6이 열렸습니다.`);
    else status('v5-adopt-st', p.result ? '' : 'STEP 5-2에서 먼저 계산을 맡기세요.');
    const out = $('v5-a-out'), last = p.tries[p.tries.length - 1];
    if (done && p.adopted.note) out.innerHTML = `<div class="note">${p.adopted.note}</div>`;
    else if (last && !done) {
      const cols = Object.keys(last.cols), grp = [['avr', 'avr'], ['sig', '3sig'], ['rsd', 'rsd'], ['K', '측정 K'], ['rawK', '보정 전 오차(rawK)']].filter(([k]) => cols.some(c => (k === 'K' ? /^K\d/.test(c) : c.indexOf(k) === 0))).map(g => g[1]);
      const wrongExp = V.tests().filter(t => { const tr = p.tests[t.id], l = tr && tr.runs[tr.runs.length - 1]; return l && !l.expOk; });
      out.innerHTML = `<div class="note warn"><b>채택하려던 결과가 검증된 계산과 다릅니다.</b> 표의 ${last.total}칸 가운데 ${last.n}칸이 다릅니다. 다른 값은 ${grp.join(', ')}입니다.<br>어느 예제가 이 차이를 잡아낼 수 있을지 생각해 보고, STEP 5-3에서 다시 확인하세요.${wrongExp.length ? `<br>${wrongExp.map(t => `‘${t.name}’`).join(', ')}에 적은 ‘내가 아는 답’은 ${wrongExp.map(t => t.from).join(', ')}의 내용과 다릅니다. 그 스텝을 다시 확인해 보세요.` : ''}</div>`;
    } else out.innerHTML = '';
    drawLog();
  }
  let confirmSig = null;
  function adopt() {
    const p = P(); if (!p.result || (p.adopted && p.adopted.ok)) return;
    const tested = V.tests().filter(t => tstate(t, p.tests[t.id]) === 'same').map(t => t.id);
    const bad = V.tests().filter(t => tstate(t, p.tests[t.id]) === 'diff'), open = V.tests().filter(t => /none|stale|recheck/.test(tstate(t, p.tests[t.id])));
    if (open.length) { V.log('adopt_warn', { ver: p.result.ver, diff: bad.map(t => t.id), unchecked: open.map(t => t.id) });
      $('v5-a-out').innerHTML = `<div class="note warn"><b>아직 채택할 수 없습니다.</b> 예제 다섯 개를 지금 계산 방식으로 모두 확인한 뒤에 채택할 수 있습니다. 아직 확인하지 않은 예제: ${open.map(t => `‘${esc(t.name)}’`).join(', ')}.<br>확인하지 않은 부분은 맞는지 모르는 채로 분석에 쓰게 됩니다. STEP 5-3에서 확인하세요.</div>`; return; }
    const sig = p.result.ver + ':' + bad.map(t => t.id).join() + ':' + open.map(t => t.id).join();
    if (bad.length && confirmSig !== sig) {
      confirmSig = sig; V.log('adopt_warn', { ver: p.result.ver, diff: bad.map(t => t.id), unchecked: open.map(t => t.id) });
      $('v5-a-out').innerHTML = `<div class="note warn"><b>아직 확인이 끝나지 않았습니다.</b> ${bad.length ? `${bad.map(t => `‘${t.name}’`).join(', ')}에서 AI 계산이 내 답과 다릅니다. ` : ''}${open.length ? `${open.map(t => `‘${t.name}’`).join(', ')}는 지금 계산 방식으로 확인하지 않았습니다. ` : ''}<br>현업에서는 이 상태로 채택하면 틀린 계산이 그대로 분석에 들어갑니다. STEP 5-3으로 돌아가 확인하거나, 그래도 채택하려면 버튼을 한 번 더 누르세요.</div>`;
      $('v5-adopt').textContent = '다른 채로 그대로 채택'; return;
    }
    confirmSig = null;
    const d = V.diffAll(p.cond);
    p.tries.push({ t: Date.now(), ver: p.result.ver, cond: clone(p.cond), n: d.n, total: d.total, cols: d.cols, tested });
    V.log('adopt_try', { ver: p.result.ver, diff: d.n, total: d.total, tested });
    if (d.n === 0) {
      const c = cond(), loose = Object.keys(V.COND_OK).filter(k => c[k] !== V.COND_OK[k]);
      const untested = V.tests().filter(t => tested.indexOf(t.id) < 0);
      p.adopted = { ok: true, t: Date.now(), ver: p.result.ver, tested, tries: p.tries.length, knownDiff: bad.map(t => t.id),
        note: loose.length ? `이번 데이터에서는 결과가 같아 채택됐지만, <b>${loose.map(k => NAME[k]).join(', ')}</b> 방식은 정의와 다른 채로 남아 있습니다. 이번 Lot들에는 그 차이가 드러나는 측정점이 없었을 뿐이고, 다른 데이터에서는 값이 달라질 수 있습니다. ${bad.length ? `${bad.map(t => `‘${t.name}’`).join(', ')}에서 다르다는 것을 보고도 고치지 않고 채택했습니다.` : `${untested.map(t => `‘${t.name}’`).join(', ')}를 확인했다면 잡을 수 있었습니다.`}` : untested.length ? `결과는 검증된 계산과 같습니다. 다만 ${untested.map(t => `‘${t.name}’`).join(', ')}는 확인하지 않고 채택했습니다. 확인하지 않은 부분은 맞았다는 것을 몰랐던 채로 쓴 셈입니다.` : '' };
      V.log('adopt', { ver: p.result.ver, tries: p.tries.length, untested: untested.map(t => t.id), loose });
      V.save(); if (window.V3) { V3.markDone('s-5-4'); V3.refresh(); } V.emit('gate');
    } else V.save();
    draw();
  }
  function drawLog() {
    const p = P(), box = $('v5-a-log'), done = !!(p.adopted && p.adopted.ok); if (!box) return;
    $('v5-memo-box').hidden = !done;
    if (!done) { box.innerHTML = '<p class="locked">계산 결과를 채택하면 검증 기록이 여기에 정리됩니다.</p>'; return; }
    const first = V.condOf(p.first || {}), keys = Object.keys(V.COND_OK), wrong = keys.filter(k => first[k] !== V.COND_OK[k]), c = cond();
    const HOW = { first: '처음 지시에 넣음', test: '예제에서 답이 달라 찾음', ask: 'AI에게 계산 방식을 물어 찾음', table: '예제나 질문 없이 정의를 보고 다시 지시함' };
    const rows = keys.map(k => { const t = V.tests().find(x => x.cond === k), fixed = c[k] === V.COND_OK[k], w = wrong.indexOf(k) >= 0;
      return `<tr><td>${NAME[k]}</td><td>${w ? TRUTH[k][String(first[k])].replace(/\*\*/g, '') : '처음부터 정의대로 지시함'}</td><td>${ACCEPT[k][String(V.COND_OK[k])]}</td><td>${!w ? '처음 지시에 넣음' : fixed ? HOW[(p.how || {})[k] || 'table'] : '고치지 않음'}</td><td>${esc(t.name)}</td></tr>`; }).join('');
    const tl = V.S.log.filter(e => /^(calc_instruct|calc_run|test_run|method_ask|adopt_try|adopt)$/.test(e.type));
    const line = e => e.type === 'calc_instruct' ? `AI에게 지시: “${esc(e.text)}”` : e.type === 'calc_run' ? `AI가 ${e.ver}차 계산을 냄` : e.type === 'test_run' ? `${esc(V.tests().find(t => t.id === e.test).name)}로 확인: 내 답 ${e.expected}, AI ${e.ai} (${e.match ? '같음' : '다름'})` : e.type === 'method_ask' ? `AI에게 계산 방식을 물음 (${e.topics.map(k => NAME[k]).join(', ')})` : e.type === 'adopt_try' ? `채택 시도: 검증된 계산과 ${e.diff}칸 다름` : '계산 결과 채택';
    const fixedN = wrong.filter(k => c[k] === V.COND_OK[k]).length;
    box.innerHTML = `<p>AI가 처음 계산에서 실습의 정의와 다르게 처리한 것은 <strong>${wrong.length}가지</strong>였고, 그 가운데 <strong>${fixedN}가지</strong>를 찾아 고쳤습니다. 채택은 ${p.tries.length}번 만에 됐습니다.</p>
      <div class="v3-tblwrap"><table class="v3-tbl"><thead><tr><th>계산 조건</th><th>AI가 처음에 쓴 방식</th><th>이 실습의 정의</th><th>내가 바로잡은 방법</th><th>잡아낼 수 있는 예제</th></tr></thead><tbody>${rows}</tbody></table></div>
      <details class="v3-more"><summary>한 일을 순서대로 보기 (${tl.length}건)</summary><ol class="v5-tlog">${tl.map(e => `<li>${line(e)}</li>`).join('')}</ol></details>`;
    $('v5-memo').value = p.memo || ''; if (p.memo) status('v5-memo-st', '남겼습니다.');
  }

  function draw() { drawCalc(); drawTests(); drawAdopt(); }
  function init() {
    if (!$('v5-tests')) return;
    drawBrief(); draw();
    $('v5-tests').addEventListener('click', e => { const b = e.target.closest('[data-run]'); if (b && !b.disabled) runTest(b.closest('.v5-test')); });
    $('v5-t-state').addEventListener('click', e => { if (!e.target.closest('#v5-t-all')) return; [...document.querySelectorAll('#v5-tests .v5-test')].filter(a => { const tr = P().tests[a.dataset.t]; return tr && String(tr.exp || '').trim() && tstate(null, tr) === 'stale'; }).map(a => a.dataset.t).forEach(id => { const a = document.querySelector(`#v5-tests .v5-test[data-t="${id}"]`); if (a) runTest(a); }); });
    $('v5-tests').addEventListener('input', e => { if (e.target.matches('[data-exp]')) { const id = e.target.closest('.v5-test').dataset.t, p = P(); (p.tests[id] = p.tests[id] || { exp: '', runs: [] }).exp = e.target.value; V.save(); } });
    $('v5-adopt').addEventListener('click', adopt);
    $('v5-memo-save').addEventListener('click', () => { const t = $('v5-memo').value.trim(), ti = V.textIssue(t, 30); if (ti) return status('v5-memo-st', ti, true); P().memo = t; V.log('ai_verify_memo', { text: t }); V.save(); status('v5-memo-st', '남겼습니다.'); });
    V.ai.handlers.calc = handler;
    V.ai.handlers.brief = t => { if (/(이벤트|작업\s*기록|설비\s*기록)/.test(t) && V.ai.VERB.test(t)) return { say: '이벤트 기록입니다. 이 작업들 가운데 무엇이 Overlay를 바꿨는지는 PART 6에서 데이터로 가립니다.', cards: [{ kind: 'events' }], noPin: true, kind: 'data' }; if (/(보정\s*이력)/.test(t) && V.ai.VERB.test(t)) return { say: '보정 이력입니다. 시스템이 Lot마다 넣은 보정값과 그때 참조한 Lot입니다.', cards: [{ kind: 'corr' }], noPin: true, kind: 'data' }; const f = BRIEF.find(([re]) => re.test(t)); return f ? { say: f[1], kind: 'concept' } : null; };
  }
  V.p5 = { init, draw, parseCond, handler, NAME, Q };
})();
