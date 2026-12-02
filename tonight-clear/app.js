/* 今晚清零 · 作业伴侣演示（离线、无依赖） */
(function () {
  'use strict';
  var KEY = 'tonight-clear-v1';
  var KID = '乐乐';
  var SUBJ = {
    cn: { name: '语文', color: '#C2492F' },
    ma: { name: '数学', color: '#2F67B8' },
    en: { name: '英语', color: '#3D8B3A' },
    rd: { name: '阅读', color: '#8A4FB8' },
    ot: { name: '其他', color: '#8A7A5C' }
  };
  var MODES = {
    teacher: { icon: '📝', name: '按老师布置的顺序', desc: '语文 → 数学 → 英语 → 阅读' },
    hard: { icon: '🧗', name: '先啃最烦的', desc: '难的趁有精神先做，后面越做越轻松' },
    quick: { icon: '🏃', name: '先做最快的热热身', desc: '先撕掉几张小的，找找感觉' }
  };

  function preset() {
    return [
      { id: 't1', s: 'cn', title: '生字抄写', det: '第 6 课生字，每个写 3 遍', min: 15, diff: 2 },
      { id: 't2', s: 'cn', title: '朗读课文 2 遍', det: '《花钟》，读给家里人听', min: 10, diff: 1 },
      { id: 't3', s: 'cn', title: '语文练习册', det: '第 12–13 页', min: 20, diff: 3 },
      { id: 't4', s: 'ma', title: '数学练习册', det: '第 24 页 · 两位数乘两位数', min: 20, diff: 3 },
      { id: 't5', s: 'en', title: '英语听读单词', det: 'Unit 3 单词，跟读 3 遍', min: 10, diff: 1 },
      { id: 't6', s: 'rd', title: '读课外书', det: '自己选的书，读 20 分钟', min: 20, diff: 1 }
    ];
  }
  function fresh() {
    var t = preset();
    return { tasks: t, order: t.map(function (x) { return x.id; }), done: {}, skips: {}, mode: 'teacher',
      started: false, startedAt: 0, finishedAt: 0, help: [], reward: false, seenWin: false, tab: 'tonight', seq: 7 };
  }
  var S;
  try { S = JSON.parse(localStorage.getItem(KEY)) || fresh(); } catch (e) { S = fresh(); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  var $ = function (q, el) { return (el || document).querySelector(q); };
  var view = $('#view'), overlay = $('#overlay'), sheet = $('#sheet'), mask = $('#sheetMask'), app = $('#app');
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var banner = null; // {icon,text,cls,pop}
  var restTimer = null, toastTimer = null;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function task(id) { for (var i = 0; i < S.tasks.length; i++) if (S.tasks[i].id === id) return S.tasks[i]; }
  function queue() { return S.order.filter(function (id) { return !S.done[id] && task(id); }); }
  function doneList() { return S.order.filter(function (id) { return S.done[id] && task(id); }); }
  function total() { return S.order.filter(task).length; }
  function allClear() { return total() > 0 && queue().length === 0; }
  function hhmm(ts) { var d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { var d = new Date(); return '周' + '日一二三四五六'[d.getDay()] + ' · ' + (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function dots(n) { var h = ''; for (var i = 1; i <= 3; i++) h += '<i class="' + (i <= n ? 'f' : '') + '"></i>'; return '<span class="diff" title="难度">' + h + '</span>'; }
  function sumMin(ids) { return ids.reduce(function (a, id) { return a + (task(id).min || 0); }, 0); }

  function toast(msg) {
    var old = $('.toast', app); if (old) old.remove();
    var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; app.appendChild(t);
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.remove(); }, 2200);
  }

  function reorder(mode) {
    S.mode = mode;
    var rest = queue(), dn = doneList();
    var base = S.tasks.map(function (t) { return t.id; });
    var idx = function (id) { return base.indexOf(id); };
    rest.sort(function (a, b) {
      var A = task(a), B = task(b);
      if (mode === 'hard') return (B.diff - A.diff) || (B.min - A.min) || (idx(a) - idx(b));
      if (mode === 'quick') return (A.min - B.min) || (A.diff - B.diff) || (idx(a) - idx(b));
      return idx(a) - idx(b);
    });
    S.order = dn.concat(rest);
  }

  /* ---------- 今晚 ---------- */
  function noteHTML(t, cls, pos, n) {
    var sk = S.skips[t.id] ? '<span class="flag">放过一次</span>' : '';
    return '<div class="note ' + cls + ' s-' + t.s + '" data-id="' + t.id + '">' +
      '<div class="lines"></div><div class="band"></div>' +
      '<div class="in"><div class="chiprow"><span class="chip">' + SUBJ[t.s].name + '</span><span class="idx">' + (cls === 'top' ? '第 ' + (doneList().length + 1) + ' 张 · 共 ' + n + ' 张' : '') + '</span></div>' +
      '<h2>' + esc(t.title) + '</h2><div class="det">' + esc(t.det || '') + '</div>' +
      '<div class="meta"><span>⏱ 约 ' + t.min + ' 分钟</span>' + dots(t.diff) + sk + '</div></div></div>';
  }
  function headerHTML() {
    var q = queue(), n = total(), d = n - q.length, segs = '';
    for (var i = 0; i < n; i++) segs += '<i class="' + (i < d ? 'd' : '') + '"></i>';
    return '<div class="hd"><div class="brand"><span class="mark"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" stroke="#C8402F" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></span>' +
      '<div><b>今晚清零</b><small>做完一项，撕掉一项。</small></div></div>' +
      '<button class="reset" data-act="reset">↺ 重置今晚</button></div>' +
      '<div class="count"><div class="big">还剩<em>' + q.length + '</em>项</div><div class="side">' + today() + '<br>已撕掉 ' + d + ' / ' + n + '</div></div>' +
      '<div class="segs">' + segs + '</div>';
  }
  function renderTonight(anim) {
    var q = queue(), n = total(), h = '<div class="page">' + headerHTML();
    if (allClear()) { renderCleared(h); return; }
    var b = banner || (S.started ? { icon: '✏️', text: '做完真的作业，再回来撕掉它', cls: 'calm' } : { icon: '👋', text: KID + '，今晚有 ' + n + ' 张小纸条，约 ' + sumMin(q) + ' 分钟', cls: 'calm' });
    h += '<div class="banner ' + (b.cls || '') + (b.pop ? ' pop' : '') + '"><span class="bi">' + b.icon + '</span><span>' + b.text + '</span></div>';
    if (banner) banner.pop = false;
    h += '<div class="stack ' + (S.started ? '' : 'pre ') + (anim || '') + '" id="stack"><div class="tape"></div>';
    var show = q.slice(0, 3);
    for (var i = show.length - 1; i >= 0; i--) h += noteHTML(task(show[i]), i === 0 ? 'top' : 'back b' + i, i, n);
    h += '</div>';
    if (!S.started) {
      h += '<div class="picker"><h3>今晚想怎么开始？</h3><div class="opts">';
      Object.keys(MODES).forEach(function (k) { var m = MODES[k];
        h += '<button class="opt' + (S.mode === k ? ' on' : '') + '" data-mode="' + k + '"><span class="oi">' + m.icon + '</span><span><b>' + m.name + '</b><small>' + m.desc + '</small></span><span class="ck"></span></button>'; });
      h += '</div><button class="btn pri big w" data-act="start">开始！先做第一张</button></div>';
    } else {
      h += '<div class="acts"><button class="btn pri big" data-act="done">✓ 做完了，撕掉！</button><button class="btn ghost big" data-act="stuck">我卡住了</button></div>';
      var rest = q.slice(1);
      h += '<div class="next">' + (rest.length ? '<b>接下来：</b>' : '<b>这是最后一张了！</b>撕掉它就清零。') + '<div class="row">';
      rest.forEach(function (id) { var t = task(id); h += '<span class="mini"><i style="background:' + SUBJ[t.s].color + '"></i>' + esc(t.title) + '</span>'; });
      doneList().forEach(function (id) { h += '<span class="mini done">' + esc(task(id).title) + '</span>'; });
      h += '</div></div>';
    }
    h += '</div>';
    view.innerHTML = h;
  }
  function renderCleared(h) {
    var dn = doneList(), mins = S.finishedAt && S.startedAt ? Math.max(1, Math.round((S.finishedAt - S.startedAt) / 60000)) : sumMin(dn);
    h += '<div class="cleared"><div class="seal"><span>清零</span><small>' + hhmm(S.finishedAt || Date.now()) + '</small></div>' +
      '<h2>今晚清零！</h2><p>' + dn.length + ' 张纸条全部撕掉了。<br>剩下的时间都是你自己的。</p><div class="pile">';
    dn.forEach(function (id) { var t = task(id); h += '<span class="mini done"><i style="background:' + SUBJ[t.s].color + '"></i>' + esc(t.title) + '</span>'; });
    h += '</div><div class="btns">' + (S.reward ? '<button class="btn dark big w" data-act="reward">🎴 看看今晚赢的单词卡</button>' : '<button class="btn pri big w" data-act="reward">🎁 领取奖励：奇妙单词卡包</button>') +
      '<button class="btn line w" data-act="reset">↺ 重置今晚（再演示一遍）</button></div></div></div>';
    view.innerHTML = h;
  }

  /* ---------- 撕纸动画 ---------- */
  function tear() {
    var q = queue(); if (!q.length) return;
    var id = q[0], top = $('.note.top', view), stack = $('#stack');
    if (!top || app.classList.contains('busy')) return;
    app.classList.add('busy');
    S.done[id] = Date.now(); if (!S.startedAt) S.startedAt = Date.now();
    var left = queue().length, last = left === 0;
    if (last) { S.finishedAt = Date.now(); S.parentSaw = false; }
    save();
    var ar = app.getBoundingClientRect(), r = top.getBoundingClientRect();
    var zig = [];
    for (var i = 0; i <= 10; i++) zig.push([(i % 2 ? 46 : 55) + (i === 0 || i === 10 ? 0 : (i % 3) - 1), i * 10]);
    var L = 'polygon(0 0,' + zig.map(function (p) { return p[0] + '% ' + p[1] + '%'; }).join(',') + ',0 100%)';
    var R = 'polygon(100% 0,' + zig.map(function (p) { return p[0] + '% ' + p[1] + '%'; }).join(',') + ',100% 100%)';
    var tape = $('.tape', stack); if (tape) tape.style.visibility = 'hidden';
    var pieces = [L, R].map(function (cp, k) {
      var c = top.cloneNode(true); c.classList.add('piece'); c.classList.remove('top');
      c.style.cssText = 'left:' + (r.left - ar.left) + 'px;top:' + (r.top - ar.top) + 'px;width:' + r.width + 'px;height:' + r.height + 'px;right:auto;clip-path:' + cp + ';-webkit-clip-path:' + cp + ';transform:rotate(-.6deg)';
      app.appendChild(c); return c;
    });
    top.style.visibility = 'hidden';
    var D = reduced ? 10 : 820;
    var a1 = pieces[0].animate([{ transform: 'rotate(-.6deg)' }, { transform: 'translate(-18px,-26px) rotate(-10deg)', offset: .25 }, { transform: 'translate(-260px,520px) rotate(-55deg)', opacity: .9 }], { duration: D, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' });
    pieces[1].animate([{ transform: 'rotate(-.6deg)' }, { transform: 'translate(20px,-34px) rotate(12deg)', offset: .25 }, { transform: 'translate(280px,480px) rotate(62deg)', opacity: .9 }], { duration: D, easing: 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' });
    confetti(r.left - ar.left + r.width / 2, r.top - ar.top + r.height / 3, last ? 0 : 70, 1300);
    var finished = false;
    var finish = function () {
      if (finished) return; finished = true;
      pieces.forEach(function (p) { p.remove(); });
      app.classList.remove('busy');
      if (last) { renderTonight(); showWin(); return; }
      var msgs = ['又清掉一项！', '撕得漂亮！', '又少一张！', '好样的，山又矮了！'];
      banner = { icon: '🎉', text: msgs[Object.keys(S.done).length % msgs.length] + ' 还剩 ' + left + ' 项', cls: 'win', pop: true };
      renderTonight('settle');
    };
    a1.onfinish = finish;
    setTimeout(finish, D + 400); // 兜底：动画事件丢失时也能继续
  }

  /* ---------- 纸屑 ---------- */
  var fx = $('#fx'), ctx = fx.getContext('2d'), parts = [], fxEnd = 0, raf = 0;
  var COLORS = ['#C8402F', '#2F67B8', '#3D8B3A', '#E0A21B', '#8A4FB8', '#FFE7A0', '#FF8A65'];
  function confetti(x, y, n, dur) {
    if (reduced || !n) return;
    var ar = app.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    fx.width = ar.width * dpr; fx.height = ar.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 7;
      parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 5, w: 6 + Math.random() * 6, h: 4 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: COLORS[i % COLORS.length] });
    }
    fxEnd = Math.max(fxEnd, performance.now() + dur);
    if (!raf) raf = requestAnimationFrame(tick);
  }
  function rain(n, dur) {
    if (reduced) return;
    var ar = app.getBoundingClientRect();
    confetti(ar.width / 2, -10, 0, dur);
    for (var i = 0; i < n; i++) parts.push({ x: Math.random() * ar.width, y: -20 - Math.random() * ar.height * .6, vx: (Math.random() - .5) * 2, vy: 2 + Math.random() * 3, w: 7 + Math.random() * 6, h: 4 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - .5) * .3, c: COLORS[i % COLORS.length] });
  }
  function tick(now) {
    var ar = app.getBoundingClientRect();
    ctx.clearRect(0, 0, ar.width, ar.height);
    if (now > fxEnd) { parts = []; raf = 0; return; }
    var fade = Math.min(1, (fxEnd - now) / 300);
    parts.forEach(function (p) {
      p.vy += .22; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.globalAlpha = fade; ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 1.3))); ctx.restore();
    });
    raf = requestAnimationFrame(tick);
  }

  /* ---------- 全部清零 ---------- */
  function showWin() {
    var dn = doneList(), mins = Math.max(1, Math.round((S.finishedAt - (S.startedAt || S.finishedAt)) / 60000));
    overlay.className = 'overlay ov-win'; overlay.hidden = false;
    overlay.innerHTML = '<div class="seal stamp"><span>清零</span><small>' + hhmm(S.finishedAt) + '</small></div>' +
      '<h1>今晚清零！</h1><p>' + KID + '，' + dn.length + ' 张纸条全部撕掉了！<br>今晚剩下的时间，都是你的。</p>' +
      '<div class="stats"><div><b>' + dn.length + '</b><small>撕掉的纸条</small></div><div><b>' + sumMin(dn) + '</b><small>计划分钟</small></div><div><b>' + Object.keys(S.skips).length + '</b><small>先放过的</small></div></div>' +
      '<div class="btns"><button class="btn pri big w" data-act="reward">🎁 领取奖励：奇妙单词卡包</button><button class="btn line w" data-act="closeov">先不领，回到今晚</button></div>';
    S.seenWin = true; save(); updateDot();
    setTimeout(function () { rain(140, 2600); }, reduced ? 0 : 250);
  }

  /* ---------- 卡包奖励 ---------- */
  var WORDS = [
    { w: 'star', zh: '星星', shiny: true, art: '<svg viewBox="0 0 64 64"><path d="M32 6l7.6 16.4 17.9 2-13.3 12.2 3.7 17.7L32 45.5 16.1 54.3l3.7-17.7L6.5 24.4l17.9-2z" fill="#F2C230" stroke="#C9921A" stroke-width="2.5" stroke-linejoin="round"/><circle cx="26" cy="31" r="2.6" fill="#5A3B10"/><circle cx="38" cy="31" r="2.6" fill="#5A3B10"/><path d="M27 38q5 4 10 0" stroke="#5A3B10" stroke-width="2.4" fill="none" stroke-linecap="round"/></svg>' },
    { w: 'moon', zh: '月亮', art: '<svg viewBox="0 0 64 64"><path d="M40 8a24 24 0 1 0 16 38A20 20 0 0 1 40 8z" fill="#FFE7A0" stroke="#D8B24A" stroke-width="2.5"/><circle cx="26" cy="30" r="2.4" fill="#6B5520"/><path d="M22 39q5 3 9 0" stroke="#6B5520" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>' },
    { w: 'book', zh: '书', art: '<svg viewBox="0 0 64 64"><path d="M8 14q12-4 24 4v36q-12-8-24-4z" fill="#D4E7FF" stroke="#2F67B8" stroke-width="2.5" stroke-linejoin="round"/><path d="M56 14q-12-4-24 4v36q12-8 24-4z" fill="#FFD9CF" stroke="#C2492F" stroke-width="2.5" stroke-linejoin="round"/><path d="M14 24q7-2 13 1M14 31q7-2 13 1M37 25q6-3 13-1M37 32q6-3 13-1" stroke="#7D8296" stroke-width="2" fill="none" stroke-linecap="round"/></svg>' }
  ];
  function showReward() {
    overlay.className = 'overlay ov-pack'; overlay.hidden = false;
    if (S.reward) { revealCards(false); return; }
    overlay.innerHTML = '<h2>作业清零，赢一个卡包！</h2><p>来自「奇妙单词卡」· 点一下卡包拆开</p>' +
      '<div class="packwrap"><button class="pack" data-act="openpack" aria-label="拆开卡包"><span class="crimp t"></span><span class="pi">✦</span><b>奇妙单词卡</b><small>夜空系列 · 3 张</small><span class="crimp b"></span></button></div>' +
      '<p class="rule">卡包只能靠完成作业和学习获得，不能花钱买。</p>';
  }
  function openPack() {
    var p = $('.pack', overlay); if (!p || p.classList.contains('shake')) return;
    p.classList.add('shake');
    setTimeout(function () {
      var f = document.createElement('div'); f.className = 'flash'; app.appendChild(f); setTimeout(function () { f.remove(); }, 520);
      S.reward = true; save(); revealCards(true);
      confetti(app.clientWidth / 2, app.clientHeight * .42, 60, 1100);
    }, reduced ? 0 : 500);
  }
  function revealCards(fresh) {
    var h = '<h2>' + (fresh ? '拆到了 3 张新卡！' : '今晚赢的单词卡') + '</h2><p>已收进单词卡图鉴，明天复习还能升级</p><div class="packwrap"><div class="cards">';
    WORDS.forEach(function (c) {
      h += '<div class="wcard' + (c.shiny ? ' shiny' : '') + '"' + (fresh ? '' : ' style="animation:none"') + '><div class="art">' + c.art + '</div><div class="w" lang="en">' + c.w + '</div><div class="zh">' + c.zh + '</div><span class="tag">' + (c.shiny ? '闪光' : '普通') + '</span><button class="say" data-say="' + c.w + '">🔊 读一读</button></div>';
    });
    h += '</div></div><div class="btns"><button class="btn light big w" data-act="closeov">收下，回到今晚</button></div><p class="rule">演示：真实产品里会接到「奇妙单词卡」的图鉴与复习。</p>';
    overlay.innerHTML = h;
  }
  function say(w) { try { var u = new SpeechSynthesisUtterance(w); u.lang = 'en-US'; u.rate = .85; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { toast('这个浏览器不支持发音'); } }

  /* ---------- 我卡住了 ---------- */
  function openSheet(html) { sheet.innerHTML = '<div class="grip"></div>' + html; sheet.hidden = false; mask.hidden = false; }
  function closeSheet() { sheet.hidden = true; mask.hidden = true; sheet.innerHTML = ''; }
  function stuck() {
    var q = queue(), t = task(q[0]); if (!t) return;
    openSheet('<h3>卡住了没关系</h3><p class="sub">「' + esc(t.title) + '」有点难？选一个办法：</p>' +
      '<button class="choice" data-act="skip"' + (q.length < 2 ? ' disabled' : '') + '><span class="ci" style="background:#E7F0FF">⏭️</span><span><b>先跳过，做下一项</b><small>' + (q.length < 2 ? '这是最后一张了，没有下一项可以先做' : '这张先放到最后，做完别的再回来') + '</small></span></button>' +
      '<button class="choice" data-act="rest"><span class="ci" style="background:#EAF5E6">🍵</span><span><b>休息 5 分钟</b><small>喝口水、动一动，倒计时结束再回来</small></span></button>' +
      '<button class="choice" data-act="callparent"><span class="ci" style="background:#FFF1CC">🙋</span><span><b>喊家长来看一眼</b><small>告诉爸爸妈妈你卡在哪一项</small></span></button>' +
      '<button class="btn line w" data-act="closesheet">不用了，我再试试</button>');
  }
  function skip() {
    var q = queue(); if (q.length < 2) return;
    var id = q[0]; S.skips[id] = (S.skips[id] || 0) + 1;
    S.order = S.order.filter(function (x) { return x !== id; }); S.order.push(id); save();
    closeSheet();
    banner = { icon: '⏭️', text: '「' + task(id).title + '」先放一放，最后再回来', cls: '', pop: true };
    renderTonight('settle');
  }
  function rest(sec) {
    closeSheet();
    var end = Date.now() + sec * 1000, C = 2 * Math.PI * 96;
    overlay.className = 'overlay ov-rest'; overlay.hidden = false;
    overlay.innerHTML = '<h2>休息一下</h2><p>纸条不会跑，休息好再回来撕它。</p>' +
      '<div class="ring"><svg viewBox="0 0 220 220"><circle cx="110" cy="110" r="96" stroke="rgba(255,255,255,.12)" stroke-width="12" fill="none"/><circle id="arc" cx="110" cy="110" r="96" stroke="#FFE7A0" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="' + C + '" stroke-dashoffset="0"/></svg><div class="t" id="rt">05:00</div></div>' +
      '<div class="tips"><span>💧 喝口水</span><span>🪟 看看窗外</span><span>🙆 伸个懒腰</span></div>' +
      '<div class="btns" id="restBtns"><button class="btn outl" data-act="skipwait">跳过等待（演示用）</button><button class="btn light big" data-act="endrest">提前回来，继续做</button></div>';
    var arc = $('#arc', overlay), rt = $('#rt', overlay);
    clearInterval(restTimer);
    function up() {
      var left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      rt.textContent = pad(Math.floor(left / 60)) + ':' + pad(left % 60);
      arc.setAttribute('stroke-dashoffset', String(C * (1 - left / sec)));
      if (left <= 0) { clearInterval(restTimer); restDone(); }
    }
    up(); restTimer = setInterval(up, 250);
  }
  function restDone() {
    clearInterval(restTimer);
    var rt = $('#rt', overlay); if (!rt) return;
    rt.textContent = '00:00'; $('#arc', overlay).setAttribute('stroke-dashoffset', String(2 * Math.PI * 96));
    $('h2', overlay).textContent = '休息好啦！';
    $('p', overlay).textContent = '回来继续「' + task(queue()[0]).title + '」，撕掉它！';
    $('#restBtns', overlay).innerHTML = '<button class="btn light big" data-act="endrest">回来继续做</button>';
  }
  function callParent() {
    var t = task(queue()[0]);
    S.help.push({ id: t.id, title: t.title, at: Date.now() }); save(); updateDot();
    openSheet('<h3>已经告诉爸爸妈妈啦 🙋</h3><p class="sub">家长手机上会看到这样一条提醒：</p>' +
      '<div class="helpnote">🔔 <b>' + KID + '需要你看一眼</b><br>卡在「' + esc(t.title) + '」（' + esc(t.det || '') + '）。<br>不是催进度，是孩子主动请你帮忙。</div>' +
      '<p class="sub">等家长来的时候，可以先把会的部分写完。</p><button class="btn dark big w" data-act="closesheet">好的，我等一下</button>');
  }

  /* ---------- 家长 ---------- */
  var pForm = { s: 'ma', diff: 2 };
  function renderParent() {
    var n = total(), q = queue(), d = n - q.length, pct = n ? Math.round(d / n * 100) : 0;
    var h = '<div class="page"><div class="ph"><h1>家长</h1><button class="reset" data-act="reset">↺ 重置今晚</button></div>';
    if (allClear() && S.finishedAt) h += '<div class="notif"><span class="ni">✓</span><span><b>今晚清完了</b><small>' + hhmm(S.finishedAt) + ' · ' + d + ' 项全部撕掉，夸夸' + KID + '吧</small></span></div>';
    S.help.forEach(function (x, i) {
      h += '<div class="notif help"><span class="ni">🙋</span><span><b>' + KID + '想请你看一眼</b><small>' + hhmm(x.at) + ' · 卡在「' + esc(x.title) + '」</small></span><button class="x" data-act="ackhelp" data-i="' + i + '">我来了</button></div>';
    });
    h += '<div class="promise"><b>我们的约定：</b>做作业的过程中，这里<b>不推送进度、也请先别催</b>。只有两种时候会提醒你：孩子主动喊你，或者全部完成时提示「今晚清完了」。</div>';
    h += '<div class="card"><h3>今晚进度 <small>' + d + ' / ' + n + ' 项 · ' + (S.started ? (allClear() ? '已清零' : '进行中') : '还没开始') + '</small></h3><div class="prog"><i style="width:' + pct + '%"></i></div><ul class="items">';
    S.order.forEach(function (id) {
      var t = task(id); if (!t) return; var dn = !!S.done[id];
      h += '<li class="' + (dn ? 'dn' : '') + '"><span class="st' + (dn ? ' d' : '') + '">' + (dn ? '✓' : '') + '</span><span class="tx"><b>' + SUBJ[t.s].name + ' · ' + esc(t.title) + '</b><small>' + esc(t.det || '') + ' · <span>约 ' + t.min + ' 分钟</span>' + (dn ? ' · <span>' + hhmm(S.done[id]) + ' 撕掉</span>' : '') + '</small></span>' +
        (dn ? '' : '<span class="op"><button class="sp" data-act="split" data-id="' + id + '">拆小块</button><button data-act="del" data-id="' + id + '" aria-label="删除">✕</button></span>') + '</li>';
    });
    h += '</ul></div>';
    h += '<div class="card"><h3>加一项作业</h3><div class="form">' +
      '<label>科目<div class="seg" id="fs">' + ['cn', 'ma', 'en', 'rd', 'ot'].map(function (k) { return '<button data-fs="' + k + '" class="' + (pForm.s === k ? 'on' : '') + '">' + SUBJ[k].name + '</button>'; }).join('') + '</div></label>' +
      '<label>作业内容<input id="ft" maxlength="14" placeholder="例如：口算练习"></label>' +
      '<label>具体要求（可选）<input id="fd" maxlength="24" placeholder="例如：口算本第 8 页"></label>' +
      '<div class="two"><label>大约几分钟<input id="fm" type="number" min="1" max="120" value="15" inputmode="numeric"></label>' +
      '<label>难度<div class="seg" id="fdf">' + [1, 2, 3].map(function (k) { return '<button data-fd="' + k + '" class="' + (pForm.diff === k ? 'on' : '') + '">' + ['', '轻松', '一般', '有点难'][k] + '</button>'; }).join('') + '</div></label></div>' +
      '<button class="btn dark w" data-act="add">加到今晚清单</button><p class="hint">小建议：一项最好不超过 20 分钟。大的作业点「拆小块」，孩子会更愿意开始。</p></div></div>';
    h += '</div>';
    view.innerHTML = h;
  }
  function addTask() {
    var title = $('#ft').value.trim(); if (!title) { toast('先写一下作业内容'); $('#ft').focus(); return; }
    var min = Math.max(1, Math.min(120, parseInt($('#fm').value, 10) || 15));
    var t = { id: 'n' + (S.seq++), s: pForm.s, title: title, det: $('#fd').value.trim(), min: min, diff: pForm.diff };
    S.tasks.push(t); S.order.push(t.id);
    if (allClear()) {} // impossible after push
    S.finishedAt = 0; save(); renderParent(); toast('已加到今晚清单：' + title);
  }
  function suggestSplit(t) {
    var m = /第\s*(\d+)\s*[–\-~至]\s*(\d+)\s*页/.exec(t.det || '');
    if (m) { var a = +m[1], b = +m[2], out = []; for (var i = a; i <= b && out.length < 6; i++) out.push(t.title + ' 第 ' + i + ' 页'); return out; }
    if (/抄写/.test(t.title)) return [t.title + '（前一半）', t.title + '（后一半）'];
    if (/(\d+)\s*遍/.test(t.title)) { var k = +RegExp.$1, o = []; for (var j = 1; j <= Math.min(k, 5); j++) o.push(t.title.replace(/\s*\d+\s*遍/, '') + ' 第 ' + j + ' 遍'); return o; }
    return [t.title + '（第一部分）', t.title + '（第二部分）'];
  }
  function splitSheet(id) {
    var t = task(id);
    openSheet('<h3>把「' + esc(t.title) + '」拆成小块</h3><p class="sub">一行一块，每块都能单独撕掉。时间会平均分（共约 ' + t.min + ' 分钟）。</p>' +
      '<div class="form"><textarea id="splitTx">' + esc(suggestSplit(t).join('\n')) + '</textarea>' +
      '<button class="btn dark w" data-act="dosplit" data-id="' + id + '">拆好了</button><button class="btn line w" data-act="closesheet">取消</button></div>');
  }
  function doSplit(id) {
    var t = task(id), lines = $('#splitTx').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 8);
    if (lines.length < 2) { toast('至少拆成 2 块'); return; }
    var each = Math.max(1, Math.round(t.min / lines.length));
    var ids = lines.map(function (title) { var n = { id: 'n' + (S.seq++), s: t.s, title: title.slice(0, 16), det: '从「' + t.title + '」拆出来', min: each, diff: Math.max(1, t.diff - 1) }; S.tasks.push(n); return n.id; });
    var pos = S.order.indexOf(id);
    S.order.splice.apply(S.order, [pos, 1].concat(ids));
    S.tasks = S.tasks.filter(function (x) { return x.id !== id; });
    save(); closeSheet(); renderParent(); toast('拆成了 ' + ids.length + ' 小块');
  }
  function delTask(id) {
    if (queue().length <= 1 && !S.done[id]) { toast('至少留一项'); return; }
    S.order = S.order.filter(function (x) { return x !== id; }); S.tasks = S.tasks.filter(function (x) { return x.id !== id; });
    if (allClear() && !S.finishedAt) S.finishedAt = Date.now();
    save(); renderParent();
  }

  /* ---------- 通用 ---------- */
  function updateDot() { $('#parentDot').classList.toggle('on', S.help.length > 0 || (allClear() && !!S.finishedAt && !S.parentSaw)); }
  function render(anim) {
    document.querySelectorAll('.tabbar button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === S.tab); });
    if (S.tab === 'parent') { if (allClear() && S.finishedAt) { S.parentSaw = true; save(); } renderParent(); } else renderTonight(anim);
    updateDot();
  }
  function closeOverlay() { clearInterval(restTimer); overlay.hidden = true; overlay.innerHTML = ''; overlay.className = 'overlay'; render(); }
  function askReset() {
    openSheet('<h3>重置今晚？</h3><p class="sub">会回到预置的 6 项作业，撕掉的纸条、求助记录和卡包都会清空，方便重新演示。</p>' +
      '<button class="btn pri big w" data-act="doreset">重置，重新开始</button><div style="height:10px"></div><button class="btn line w" data-act="closesheet">算了</button>');
  }
  function reset() {
    var tab = S.tab; S = fresh(); S.tab = tab; banner = null; save(); closeSheet(); closeOverlay(); view.scrollTop = 0; toast('已重置，今晚重新开始');
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) { if (e.target === mask) closeSheet(); return; }
    if (b.dataset.tab) { S.tab = b.dataset.tab; save(); view.scrollTop = 0; render(); return; }
    if (b.dataset.mode) { reorder(b.dataset.mode); save(); renderTonight('shuffle'); return; }
    if (b.dataset.say) { say(b.dataset.say); return; }
    if (b.dataset.fs) { pForm.s = b.dataset.fs; b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); e.preventDefault(); return; }
    if (b.dataset.fd) { pForm.diff = +b.dataset.fd; b.parentNode.querySelectorAll('button').forEach(function (x) { x.classList.toggle('on', x === b); }); e.preventDefault(); return; }
    switch (b.dataset.act) {
      case 'start': S.started = true; S.startedAt = Date.now(); banner = { icon: '✏️', text: '先去做「' + task(queue()[0]).title + '」，做完回来撕掉它', cls: '', pop: true }; save(); renderTonight('settle'); break;
      case 'done': tear(); break;
      case 'stuck': stuck(); break;
      case 'skip': skip(); break;
      case 'rest': rest(300); break;
      case 'skipwait': end_rest_now(); break;
      case 'endrest': closeOverlay(); banner = { icon: '💪', text: '回来啦！继续「' + task(queue()[0]).title + '」', cls: '', pop: true }; renderTonight(); break;
      case 'callparent': callParent(); break;
      case 'closesheet': closeSheet(); break;
      case 'reward': showReward(); break;
      case 'openpack': openPack(); break;
      case 'closeov': closeOverlay(); break;
      case 'reset': askReset(); break;
      case 'doreset': reset(); break;
      case 'add': addTask(); break;
      case 'split': splitSheet(b.dataset.id); break;
      case 'dosplit': doSplit(b.dataset.id); break;
      case 'del': delTask(b.dataset.id); break;
      case 'ackhelp': S.help.splice(+b.dataset.i, 1); save(); renderParent(); updateDot(); toast('好的，' + KID + '会看到你来了'); break;
    }
  });
  function end_rest_now() { clearInterval(restTimer); restDone(); }
  window.addEventListener('resize', function () { if (!raf) return; var ar = app.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; fx.width = ar.width * dpr; fx.height = ar.height * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); });
  render();
})();
