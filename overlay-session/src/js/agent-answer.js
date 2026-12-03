  // 답변 생성(실습 AI 연결): 글이나 Promise를 받아 생각하는 중 -> 스트리밍 -> 서식 적용 -> 뒤처리(자료 카드 붙이기)
  const answer = (src, after) => {
    busy = true; sendBtn.disabled = true;
    const d = document.createElement('div'); d.className = 'v3-msg sys'; d.setAttribute('aria-busy', 'true');
    const dots = document.createElement('span'); dots.className = 'v3-typing'; dots.setAttribute('role', 'status'); dots.setAttribute('aria-label', '답변을 생각하는 중'); dots.innerHTML = '<span class="t">생각하는 중</span><i></i><i></i><i></i>';
    d.appendChild(dots); chat.appendChild(d); sug.hidden = true; chat.scrollTop = chat.scrollHeight;
    const finish = text => {
      d.removeAttribute('aria-busy'); d.classList.remove('v3-stream');
      d.innerHTML = '<div class="body">' + md(text) + '</div>';
      busy = false; sendBtn.disabled = false;
      if (after) { try { after(d); } catch (e) { console.error(e); } }
      chat.scrollTop = chat.scrollHeight;
    };
    const t0 = Date.now();
    Promise.resolve(src).then(r => r, () => '답변을 만드는 중 문제가 생겼습니다. 다시 시도해 주세요.').then(text => {
      text = String(text == null ? '' : text);
      setTimeout(() => {
        if (reduceMotion() || window.V5FAST) { finish(text); return; }
        d.textContent = ''; d.classList.add('v3-stream');
        const chars = Array.from(text.replace(/\*\*/g, '')), stepN = Math.max(1, Math.round(chars.length / 70)); let n = 0;
        const tick = () => {
          n = Math.min(chars.length, n + stepN + (Math.random() < 0.35 ? 1 : 0));
          d.textContent = chars.slice(0, n).join(''); chat.scrollTop = chat.scrollHeight;
          if (n < chars.length) setTimeout(tick, 16 + Math.random() * 20); else finish(text);
        };
        tick();
      }, Math.max(0, (window.V5FAST ? 0 : 650) - (Date.now() - t0)));
    });
    return d;
  };
  // 실습 화면에서 패널을 쓰는 통로
  const AG = {
    answer, bubble, chat, md: t => md(t), busy: () => busy,
    open() { if (app.classList.contains('agent-off')) setAgent(true); document.querySelector('.v3-ag-tabs [data-ag=chat]').click(); },
    ask(text) { if (busy) return; AG.open(); input.value = text; grow(); form.requestSubmit(); },
    draft(text) { AG.open(); input.value = text; grow(); input.focus(); },
    addRef(t) { AG.open(); if (refs.indexOf(t) < 0) refs.push(t); renderRefs(); input.focus(); },
    push(node) { sug.hidden = true; chat.appendChild(node); chat.scrollTop = chat.scrollHeight; },
    clear() { chat.querySelectorAll('.v3-msg, .v5-chatnote').forEach(n => n.remove()); renderSug(); },
    resetSug() { renderSug(); }
  };
  window.V3AG = AG;
