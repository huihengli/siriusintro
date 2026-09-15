/* ============================================================
   Sirius 介绍页 · 交互与滚动编排
   纯原生实现（无外部依赖），全部动效仅使用 transform / opacity
   ============================================================ */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reduced = reduceQuery.matches;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var absTop = function (el) { return el.getBoundingClientRect().top + (window.scrollY || window.pageYOffset); };

  /* ==========================================================
     1. 星空背景
     ========================================================== */
  var Stars = (function () {
    var cvs = $('#stars');
    if (!cvs) return { render: function () {} };
    var ctx = cvs.getContext('2d');
    var W = 0, H = 0, list = [], raf = null, t0 = 0;
    var TINTS = ['233,239,251', '233,239,251', '233,239,251', '95,227,212', '76,141,255', '255,184,77'];

    function build() {
      var n = clamp(Math.round((W * H) / 8200), 70, 240);
      list = [];
      for (var i = 0; i < n; i++) {
        list.push({
          x: Math.random() * W,
          y: Math.random() * H * 1.45,
          r: Math.random() * 1.25 + 0.28,
          depth: Math.random() * 0.85 + 0.15,
          phase: Math.random() * Math.PI * 2,
          speed: Math.random() * 1.1 + 0.35,
          tint: TINTS[(Math.random() * TINTS.length) | 0]
        });
      }
    }

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      cvs.width = Math.round(W * dpr);
      cvs.height = Math.round(H * dpr);
      cvs.style.width = W + 'px';
      cvs.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
    }

    function paint(scrollY, time) {
      ctx.clearRect(0, 0, W, H);
      var span = H * 1.45;
      for (var i = 0; i < list.length; i++) {
        var s = list[i];
        var y = (s.y - scrollY * s.depth * 0.14) % span;
        if (y < 0) y += span;
        y -= H * 0.22;
        if (y < -20 || y > H + 20) continue;
        var tw = reduced ? 0.62 : 0.3 + 0.5 * (0.5 + 0.5 * Math.sin(time * 0.0011 * s.speed + s.phase));
        ctx.beginPath();
        ctx.arc(s.x, y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + s.tint + ',' + tw.toFixed(3) + ')';
        ctx.fill();
      }
    }

    function loop(time) {
      if (!t0) t0 = time;
      paint(window.scrollY, time - t0);
      raf = window.requestAnimationFrame(loop);
    }

    resize();
    window.addEventListener('resize', function () {
      resize();
      if (reduced) paint(window.scrollY, 0);
    }, { passive: true });

    document.addEventListener('visibilitychange', function () {
      if (reduced) return;
      if (document.hidden) {
        if (raf) { window.cancelAnimationFrame(raf); raf = null; }
      } else if (!raf) {
        raf = window.requestAnimationFrame(loop);
      }
    });

    if (reduced) { paint(0, 0); } else { raf = window.requestAnimationFrame(loop); }

    return {
      render: function () { if (reduced) paint(window.scrollY, 0); }
    };
  })();

  /* ==========================================================
     2. 通用：揭示动画 / 数字滚动 / 光斑 / 3D 倾斜
     基于矩形检测（在既有 rAF 帧内执行），不依赖 IntersectionObserver，
     保证任何滚动方式（含程序化滚动、锚点跳转）都能正确揭示内容。
     ========================================================== */
  var Reveal = (function () {
    var items = $$('.reveal');
    var counters = $$('[data-count]');
    var pendItems = items.slice();
    var pendCounts = counters.slice();

    function runCounter(el) {
      var target = parseFloat(el.getAttribute('data-count')) || 0;
      if (reduced || !window.requestAnimationFrame) { el.textContent = String(target); return; }
      var dur = 1100, start = null;
      var step = function (ts) {
        if (start === null) start = ts;
        var p = clamp((ts - start) / dur, 0, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = String(Math.round(target * eased));
        if (p < 1) window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    }

    if (reduced) {
      items.forEach(function (el) { el.classList.add('in'); });
      counters.forEach(function (el) { el.textContent = el.getAttribute('data-count'); });
      return { check: function () {} };
    }

    function check() {
      var H = window.innerHeight;
      var i, r;
      for (i = pendItems.length - 1; i >= 0; i--) {
        r = pendItems[i].getBoundingClientRect();
        if (r.top < H * 0.95 && r.bottom > 0) {
          pendItems[i].classList.add('in');
          pendItems.splice(i, 1);
        }
      }
      for (i = pendCounts.length - 1; i >= 0; i--) {
        r = pendCounts[i].getBoundingClientRect();
        if (r.top < H * 0.9 && r.bottom > 0) {
          runCounter(pendCounts[i]);
          pendCounts.splice(i, 1);
        }
      }
    }

    return { check: check };
  })();

  function initSpotlight() {
    if (window.matchMedia('(hover: none)').matches) return;
    $$('.spot').forEach(function (card) {
      card.addEventListener('pointermove', function (ev) {
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', ((ev.clientX - r.left) / r.width * 100).toFixed(2) + '%');
        card.style.setProperty('--my', ((ev.clientY - r.top) / r.height * 100).toFixed(2) + '%');
      });
    });
  }

  /* ==========================================================
     3. 导航 / 进度条 / 侧边轨道
     ========================================================== */
  var Nav = (function () {
    var nav = $('#nav'), bar = $('#navProgress'), links = $$('.nav__links a');
    var map = links.map(function (a) { return { a: a, el: $(a.getAttribute('href')) }; });

    return {
      update: function (scrollY, progress) {
        if (nav) nav.classList.toggle('is-stuck', scrollY > 24);
        if (bar) bar.style.width = (progress * 100).toFixed(2) + '%';
        var mid = scrollY + window.innerHeight * 0.4, best = null;
        map.forEach(function (m) {
          if (!m.el) return;
          var top = absTop(m.el), bottom = top + m.el.offsetHeight;
          if (mid >= top && mid < bottom) best = m.a;
        });
        links.forEach(function (a) { a.classList.toggle('is-active', a === best); });
      }
    };
  })();

  var Rail = (function () {
    var rail = $('#railList');
    if (!rail) return { update: function () {} };
    var items = $$('li', rail).map(function (li) {
      return { li: li, el: document.getElementById(li.getAttribute('data-to')) };
    });
    items.forEach(function (it) {
      it.li.addEventListener('click', function () {
        if (it.el) it.el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      });
    });
    return {
      update: function (scrollY) {
        var mid = scrollY + window.innerHeight * 0.4, best = null, last = null;
        items.forEach(function (it) {
          if (!it.el) return;
          var top = absTop(it.el), bottom = top + it.el.offsetHeight;
          last = it;
          if (mid >= top && mid < bottom) best = it;
        });
        /* 越过最后一个站点（如 CTA / 页脚）时保留末项高亮 */
        if (!best && scrollY + window.innerHeight * 0.4 > absTop(last.el)) best = last;
        items.forEach(function (it) { it.li.classList.toggle('is-active', it === best); });
      }
    };
  })();

  /* ==========================================================
     4. Hero：轨道随滚动旋转
     ========================================================== */
  var Orbit = (function () {
    var orbit = $('#orbit');
    if (!orbit) return { update: function () {} };
    var nodes = $$('.onode', orbit);
    var total = nodes.length;

    return {
      update: function (scrollY) {
        var p = clamp(scrollY / (window.innerHeight * 1.15), 0, 1);
        orbit.style.setProperty('--rot', (p * 46).toFixed(2) + 'deg');
        if (reduced) return;
        var idx = Math.min(total - 1, Math.floor(p * total));
        for (var i = 0; i < total; i++) nodes[i].classList.toggle('is-on', i === idx);
      }
    };
  })();

  /* ==========================================================
     5. 定位区：散落 → 收敛（scroll scrub）
     ========================================================== */
  var Scatter = (function () {
    var el = $('#scatter');
    if (!el) return { update: function () {} };
    return {
      update: function () {
        var r = el.getBoundingClientRect();
        var start = window.innerHeight * 1.02;
        var end = window.innerHeight * 0.32;
        var p = clamp((start - r.top) / (start - end), 0, 1);
        el.style.setProperty('--p', p.toFixed(4));
      }
    };
  })();

  /* ==========================================================
     6. 档案链：横向 pinned 轨道
     ========================================================== */
  var Chain = (function () {
    var section = $('#chain');
    if (!section) return { update: function () {}, refresh: function () {} };
    var track = $('#chainTrack'), bar = $('#chainBar'), now = $('#chainNow');
    var stages = $$('.stage', section);
    var travel = 0, total = 0, pinned = false;

    function refresh() {
      pinned = window.innerWidth >= 900 && !reduced;
      root.classList.toggle('pin-on', pinned);
      if (!pinned) {
        section.style.removeProperty('--chain-h');
        if (track) track.style.removeProperty('--tx');
        stages.forEach(function (s) { s.classList.remove('is-active'); });
        return;
      }
      travel = Math.max(0, track.scrollWidth - window.innerWidth);
      section.style.setProperty('--chain-h', (window.innerHeight + travel) + 'px');
      total = Math.max(1, section.offsetHeight - window.innerHeight);
    }

    return {
      refresh: refresh,
      update: function () {
        if (!pinned) return;
        var r = section.getBoundingClientRect();
        var p = clamp(-r.top / total, 0, 1);
        if (track) track.style.setProperty('--tx', (-p * travel).toFixed(1) + 'px');
        if (bar) bar.style.width = (p * 100).toFixed(2) + '%';
        var idx = clamp(Math.floor(p * stages.length), 0, stages.length - 1);
        if (now) now.textContent = pad(idx + 1);
        stages.forEach(function (s, i) { s.classList.toggle('is-active', i === idx); });
      }
    };
  })();

  /* ==========================================================
     7. 角色切换
     ========================================================== */
  function initRoles() {
    var tabs = $$('.rtab');
    if (!tabs.length) return;
    function select(tab) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) {
          panel.classList.toggle('is-active', on);
          if (on) { panel.removeAttribute('hidden'); } else { panel.setAttribute('hidden', ''); }
        }
      });
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab); });
      tab.addEventListener('keydown', function (ev) {
        var d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        ev.preventDefault();
        var next = tabs[(i + d + tabs.length) % tabs.length];
        next.focus();
        select(next);
      });
    });
  }

  /* ==========================================================
     8. 引擎 A：加权 GPA
     ========================================================== */
  function initGpa() {
    var toggle = $('#gpaAp'), table = $('#gpaTable'), wOut = $('#gpaWeighted'),
        uOut = $('#gpaUnweighted'), bar = $('#gpaBar'), rule = $('#gpaRule');
    if (!toggle || !table) return;
    var tbody = $('tbody', table);

    /* 14 档字母等级的两套换算（Regular 上限 4.0 / AP 上限 5.0） */
    var MAP = {
      'A+': [4.0, 5.0], 'A': [4.0, 5.0], 'A-': [3.7, 4.7], 'B+': [3.3, 4.3],
      'B': [3.0, 4.0], 'B-': [2.7, 3.7], 'C+': [2.3, 3.3], 'C': [2.0, 3.0],
      'C-': [1.7, 2.7], 'D+': [1.3, 2.3], 'D': [1.0, 2.0], 'D-': [0.7, 1.7],
      'E': [0.5, 1.5], 'F': [0, 0]
    };
    var COURSES = [
      { code: 'AP CALC AB', name: 'AP Calculus AB', ap: true, credit: 1, grade: 'A' },
      { code: 'ENG 11', name: 'English Literature', ap: false, credit: 1, grade: 'B+' },
      { code: 'PHY 11', name: 'Physics', ap: false, credit: 1, grade: 'A-' },
      { code: 'HIST 11', name: 'World History', ap: false, credit: 0.5, grade: 'A' }
    ];

    function render() {
      var hasAp = toggle.checked;
      var sumU = 0, sumW = 0, sumC = 0;
      var rows = '';

      COURSES.forEach(function (c) {
        var isAp = c.ap && hasAp;
        var m = MAP[c.grade] || [0, 0];
        var gu = m[0];
        /* 规则：学年内存在任意 AP 课程 → 全科按 AP 换算 */
        var gw = hasAp ? m[1] : m[0];
        sumU += gu * c.credit;
        sumW += gw * c.credit;
        sumC += c.credit;

        rows += '<tr>' +
          '<td>' + c.name + '<br><small class="reg">' + c.code + '</small></td>' +
          '<td><span class="' + (isAp ? 'ap' : 'reg') + '">' + (isAp ? 'AP' : 'Regular') + '</span></td>' +
          '<td class="num">' + c.credit + '</td>' +
          '<td class="num">' + c.grade + '</td>' +
          '<td class="num">' + gu.toFixed(1) + '</td>' +
          '<td class="num ' + (hasAp ? 'ap' : '') + '">' + gw.toFixed(1) + '</td>' +
        '</tr>';
      });

      tbody.innerHTML = rows;
      var gpaU = sumC ? sumU / sumC : 0;
      var gpaW = sumC ? sumW / sumC : 0;
      uOut.textContent = gpaU.toFixed(2);
      wOut.textContent = gpaW.toFixed(2);
      if (bar) bar.style.width = (gpaW / 5 * 100).toFixed(1) + '%';
      if (rule) {
        rule.textContent = hasAp
          ? '存在 AP 课程 → 全科按 5.0 制换算'
          : '无 AP 课程 → 加权与不加权完全一致';
      }
    }

    toggle.addEventListener('change', render);
    render();
  }

  /* ==========================================================
     9. 引擎 B：A-Level 合分
     ========================================================== */
  function initCashin() {
    var host = $('#cashinModules');
    if (!host) return;
    var optHost = $('#cashinOpts');
    var umsOut = $('#cashinUms'), pctOut = $('#cashinPct'),
        gradeOut = $('#cashinGrade'), note = $('#cashinNote'),
        composeOut = $('#cashinCompose');
    var typeSegs = $$('.seg[data-cashin]');
    var ruleSegs = $$('.seg[data-rule]');

    var MAX = 100;                       /* 每个单元满分 UMS（示意） */
    var UMS = {
      'Unit 1': 92, 'Unit 2': 89, 'Unit 3': 87, 'Unit 4': 91, 'Unit 5': 95, 'Unit 6': 90,
      'P1': 95, 'P2': 92, 'P3': 96, 'P4': 94,
      'FP1': 90, 'FP2': 93, 'FP3': 88,
      'S1': 85, 'S2': 88, 'S3': 82,
      'M1': 91, 'M2': 86, 'M3': 89,
      'D1': 80
    };

    var MATH_OPTIONS = ['S1', 'S2', 'M1', 'M2', 'D1'];
    /* 数学允许的应用单元组合 */
    var MATH_ALLOWED = [['S1', 'S2'], ['M1', 'M2'], ['S1', 'M1'], ['S1', 'D1'], ['M1', 'D1']];
    var FM_OPTIONS = ['S1', 'S2', 'S3', 'M1', 'M2', 'M3', 'D1'];

    var state = {
      type: 'AS',
      rule: 'standard',
      stdUnits: 6,
      mathPick: ['S1', 'M1'],
      fp2: true,
      fp3: true,
      fmPick: ['S2', 'S3', 'D1']
    };

    /* ---------- 动效：分段控件滑块 / 面板进出场 / 读数滚动 ---------- */
    var swapTimer = null;
    var readout = null;          /* 上一帧读数，用于判断是否需要播放滚动动效 */
    var umsAnim = 0, pctAnim = 0; /* 连续切换时只让最新一次动画写入 */

    function allSegmented() {
      return $$('.segmented', $('#engine-cashin') || document);
    }
    /* 让滑块指示器对齐当前激活项；animate=false 用于首次定位 */
    function syncPill(seg, animate) {
      var pill = seg.querySelector('.segmented__pill');
      var active = seg.querySelector('.seg.is-active');
      if (!pill || !active) return;
      if (!animate) pill.style.transition = 'none';
      pill.style.width = active.offsetWidth + 'px';
      pill.style.transform = 'translateX(' + active.offsetLeft + 'px)';
      if (!animate) {
        void pill.offsetWidth;          /* 强制回流，让首次定位不产生动画 */
        pill.style.transition = '';
      }
    }
    function syncAllPills(animate) {
      allSegmented().forEach(function (seg) { syncPill(seg, animate); });
    }

    /* 规则切换：先淡出旧内容，渲染后从下方淡入 */
    function swapContent(doRender) {
      var els = [optHost, host].filter(Boolean);
      if (reduced || !els.length) { doRender(); return; }
      window.clearTimeout(swapTimer);
      els.forEach(function (el) {
        el.classList.remove('is-in');
        el.classList.add('is-out');
      });
      swapTimer = window.setTimeout(function () {
        doRender();
        els.forEach(function (el) {
          el.classList.remove('is-out');
          el.classList.add('is-in');
        });
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () {
            els.forEach(function (el) { el.classList.remove('is-in'); });
          });
        });
      }, 170);
    }

    /* 数字滚动 */
    function animateNumber(from, to, dur, write) {
      if (reduced || from === to || !window.requestAnimationFrame) { write(to); return; }
      var t0 = null;
      var step = function (ts) {
        if (t0 === null) t0 = ts;
        var p = Math.min(1, (ts - t0) / dur);
        var e = 1 - Math.pow(1 - p, 3);
        write(from + (to - from) * e);
        if (p < 1) window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
    }
    function playOnce(el, cls) {
      if (!el || reduced) return;
      el.classList.remove(cls);
      void el.offsetWidth;
      el.classList.add(cls);
    }

    /* ---------- 规则工具 ---------- */
    function endsWithOne(u) { return /1$/.test(u); }
    function highest(list) {
      var best = null;
      list.forEach(function (u) { if (best === null || UMS[u] > UMS[best]) best = u; });
      return best;
    }
    function mathPartners(u) {
      var out = [];
      MATH_ALLOWED.forEach(function (p) {
        if (p[0] === u) out.push(p[1]);
        else if (p[1] === u) out.push(p[0]);
      });
      return out;
    }
    /* 数学：P1–P4 固定，另两门必须构成允许组合。
       anchor 表示用户刚刚改动的那一项，另一项需要被自动修正。 */
    function normalizeMath(anchor) {
      var a = state.mathPick[0], b = state.mathPick[1];
      if (MATH_OPTIONS.indexOf(a) === -1) a = MATH_OPTIONS[0];
      if (MATH_OPTIONS.indexOf(b) === -1) b = MATH_OPTIONS[1];
      var ok = MATH_ALLOWED.some(function (p) {
        return (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a);
      });
      if (!ok) {
        if (anchor === 1) a = mathPartners(b)[0];   /* 改的是第二项 → 修正第一项 */
        else b = mathPartners(a)[0];                /* 改的是第一项 → 修正第二项 */
      }
      state.mathPick = [a, b];
    }
    /* 进阶数学：FP1 必选，FP2 / FP3 至少选一个，其余槽位选应用单元；
       应用单元不可与数学重复、彼此也不可重复。合计恒为 6 个单元。 */
    function fmAvailable() {
      return FM_OPTIONS.filter(function (u) { return state.mathPick.indexOf(u) === -1; });
    }
    function fmAppCount() {
      return 6 - 1 - (state.fp2 ? 1 : 0) - (state.fp3 ? 1 : 0);
    }
    function normalizeFm() {
      var avail = fmAvailable(), n = fmAppCount(), out = [];
      for (var i = 0; i < n; i++) {
        var want = state.fmPick[i];
        if (want && avail.indexOf(want) !== -1 && out.indexOf(want) === -1) out.push(want);
        else {
          var free = avail.filter(function (u) { return out.indexOf(u) === -1; });
          out.push(free[0] || avail[0]);
        }
      }
      state.fmPick = out;
    }

    /* ---------- 按规则解出「全部单元」与「AS 单元」 ---------- */
    function resolve() {
      var all = [], as = [], info = {};
      if (state.rule === 'standard') {
        var n = state.stdUnits;
        for (var i = 1; i <= n; i++) all.push('Unit ' + i);
        /* 4 单元模式 AS 取前 2 个，6 单元模式取前 3 个 */
        var asCount = n === 4 ? 2 : 3;
        as = all.slice(0, asCount);
        info.asCount = asCount;
      } else if (state.rule === 'maths') {
        all = ['P1', 'P2', 'P3', 'P4'].concat(state.mathPick);
        /* AS = P1 + P2 + 应用单元中最高分的「以 1 结尾」单元 */
        var m1 = highest(state.mathPick.filter(endsWithOne));
        as = ['P1', 'P2'];
        if (m1) as.push(m1);
        info.third = m1;
        info.noOne = !m1;
      } else {
        all = ['FP1'];
        if (state.fp2) all.push('FP2');
        if (state.fp3) all.push('FP3');
        all = all.concat(state.fmPick);          /* 合计恒为 6 个单元 */
        /* AS = FP1 + 应用单元中最高分的「以 1 结尾」单元 + 其余中最高分的应用单元 */
        var f1 = highest(state.fmPick.filter(endsWithOne));
        var f2 = highest(state.fmPick.filter(function (u) { return u !== f1; }));
        as = ['FP1'];
        if (f1) as.push(f1);
        if (f2) as.push(f2);
        info.first = f1;
        info.second = f2;
        info.noOne = !f1;
      }
      return { all: all, as: as, info: info };
    }

    function band(pct) {
      if (pct >= 90) return 'A*';
      if (pct >= 80) return 'A';
      if (pct >= 70) return 'B';
      if (pct >= 60) return 'C';
      if (pct >= 50) return 'D';
      if (pct >= 40) return 'E';
      return 'U';
    }
    function sum(list) {
      var t = 0;
      list.forEach(function (u) { t += UMS[u]; });
      return t;
    }

    /* ---------- 渲染：规则选项区 ---------- */
    function renderOpts() {
      if (!optHost) return;
      if (state.rule === 'standard') {
        optHost.innerHTML =
          '<div class="field"><span class="field__label">单元数量</span>' +
          '<span class="usel-wrap"><select class="usel" id="stdUnits" aria-label="标准规则单元数量">' +
            '<option value="4"' + (state.stdUnits === 4 ? ' selected' : '') + '>4 单元模式（Unit 1–4）</option>' +
            '<option value="6"' + (state.stdUnits === 6 ? ' selected' : '') + '>6 单元模式（Unit 1–6）</option>' +
          '</select></span></div>' +
          '<p class="field__note" style="margin-top:10px">' +
            '标准规则：AS 取<b>前 ' + (state.stdUnits === 4 ? 2 : 3) + ' 个单元</b>，A2 合计<b>全部 ' +
            state.stdUnits + ' 个单元</b>。' +
          '</p>';
      } else if (state.rule === 'maths') {
        optHost.innerHTML =
          '<p class="field__note">数学规则：<b>P1–P4 固定</b>，另加两门应用单元。' +
          '允许的组合只有 <b>S1+S2 / M1+M2 / S1+M1 / S1+D1 / M1+D1</b>；' +
          '若两项组合不合法，系统会自动修正另一项。' +
          'AS = P1 + P2 + 所选应用单元中<b>最高分的「以 1 结尾」单元</b>。</p>';
      } else {
        var nApp = fmAppCount();
        optHost.innerHTML =
          '<div class="field"><span class="field__label">基础单元</span>' +
            '<div class="fpset" role="group" aria-label="FP1 必选，FP2 与 FP3 至少选一个">' +
              '<span class="fpchip is-locked">FP1 必选</span>' +
              '<button type="button" class="fpchip' + (state.fp2 ? ' is-on' : '') +
                '" data-fp="FP2" aria-pressed="' + state.fp2 + '">FP2</button>' +
              '<button type="button" class="fpchip' + (state.fp3 ? ' is-on' : '') +
                '" data-fp="FP3" aria-pressed="' + state.fp3 + '">FP3</button>' +
            '</div>' +
            '<span class="field__hint" id="fpHint">FP2 / FP3 至少选一个</span>' +
          '</div>' +
          '<p class="field__note" style="margin-top:10px">' +
            '进阶数学规则：<b>FP1 必选</b>，<b>FP2 与 FP3 至少选一个</b>（可同时选），' +
            '余下 <b>' + nApp + ' 门</b>应用单元由下拉框选择 —— 不可与数学已选单元重复，' +
            '彼此也不可重复；<b>合计 6 个单元</b>。数学已占用：<b>' + state.mathPick.join('、') + '</b>。' +
            'AS = FP1 + 最高分的「以 1 结尾」应用单元 + 其余中最高分的应用单元；' +
            'A* 需总分 ≥480 / 600 且带「2 / 3」的单元中任意 3 门合计 ≥270 / 300。' +
          '</p>';
      }
    }

    /* ---------- 渲染：单元列表 ---------- */
    function selectOptions(slot, current) {
      var list = slot.kind === 'math' ? MATH_OPTIONS : fmAvailable();
      return list.map(function (u) {
        var disabled = false;
        if (slot.kind === 'fm') {
          disabled = state.fmPick.some(function (x, j) { return j !== slot.i && x === u; });
        }
        return '<option value="' + u + '"' + (u === current ? ' selected' : '') +
               (disabled ? ' disabled' : '') + '>' + u + '</option>';
      }).join('');
    }

    function rowSpecs() {
      var rows = [];
      if (state.rule === 'standard') {
        for (var i = 1; i <= state.stdUnits; i++) rows.push({ unit: 'Unit ' + i, slot: null });
      } else if (state.rule === 'maths') {
        ['P1', 'P2', 'P3', 'P4'].forEach(function (u) { rows.push({ unit: u, slot: null }); });
        state.mathPick.forEach(function (u, i) { rows.push({ unit: u, slot: { kind: 'math', i: i } }); });
      } else {
        rows.push({ unit: 'FP1', slot: null });
        if (state.fp2) rows.push({ unit: 'FP2', slot: null });
        if (state.fp3) rows.push({ unit: 'FP3', slot: null });
        state.fmPick.forEach(function (u, i) { rows.push({ unit: u, slot: { kind: 'fm', i: i } }); });
      }
      return rows;
    }

    function render() {
      normalizeMath();
      normalizeFm();
      renderOpts();

      var r = resolve(), asSet = r.as, isAs = state.type === 'AS';

      host.innerHTML = rowSpecs().map(function (row) {
        var unit = row.unit;
        var role = asSet.indexOf(unit) !== -1 ? 'as' : (isAs ? 'off' : 'a2');
        var badge = role === 'as' ? 'AS' : role === 'a2' ? 'A2' : '—';
        var label = row.slot
          ? '<span class="usel-wrap"><select class="usel" data-slot="' + row.slot.kind +
              '" data-i="' + row.slot.i + '" aria-label="应用单元 ' + (row.slot.i + 1) + '">' +
              selectOptions(row.slot, unit) + '</select></span>'
          : '<span class="module__name">' + unit + '</span>';
        return '<div class="module is-' + role + '" data-unit="' + unit + '">' +
          '<div class="module__label">' + label +
            '<span class="module__role">' + badge + '</span></div>' +
          '<input type="range" min="0" max="100" step="1" value="' + UMS[unit] +
            '" data-unit="' + unit + '" aria-label="' + unit + ' 的 UMS">' +
          '<span class="module__val">' + UMS[unit] + '</span>' +
        '</div>';
      }).join('');

      compute();
    }

    /* 数值变化时只更新标记与读数，避免重建 DOM 打断拖动 */
    function refreshRoles(r) {
      var asSet = r.as, isAs = state.type === 'AS';
      $$('.module', host).forEach(function (row) {
        var unit = row.getAttribute('data-unit');
        var role = asSet.indexOf(unit) !== -1 ? 'as' : (isAs ? 'off' : 'a2');
        row.classList.remove('is-as', 'is-a2', 'is-off');
        row.classList.add('is-' + role);
        var badge = row.querySelector('.module__role');
        var txt = role === 'as' ? 'AS' : role === 'a2' ? 'A2' : '—';
        if (badge && badge.textContent !== txt) {
          badge.textContent = txt;
          playOnce(badge, 'is-pop');
        }
      });
    }

    var composeSig = null;
    function chip(u, cls, i) {
      return '<span class="cchip' + (cls ? ' cchip--' + cls : '') + ' is-new" style="animation-delay:' +
             (i * 45) + 'ms">' + u + '</span>';
    }

    function compute() {
      var r = resolve(), asSet = r.as, isAs = state.type === 'AS';
      refreshRoles(r);

      var counted = isAs ? asSet : r.all;
      var total = sum(counted), max = counted.length * MAX;
      var pct = max ? total / max * 100 : 0;
      var g = counted.length ? band(pct) : '—';
      var a2Part = r.all.filter(function (u) { return asSet.indexOf(u) === -1; });
      var a2pct = a2Part.length ? sum(a2Part) / (a2Part.length * MAX) * 100 : 0;

      var capped = false;
      var p34 = UMS['P3'] + UMS['P4'];
      /* 进阶数学：单元名带「2」或「3」的即为 A2 单元，取其中分数最高的 3 门 */
      var fmA2 = state.rule === 'further'
        ? r.all.filter(function (u) { return /[23]/.test(u); })
        : [];
      var fmTop3 = fmA2.slice().sort(function (a, b) { return UMS[b] - UMS[a]; }).slice(0, 3);
      var fmTop3Sum = sum(fmTop3);

      if (isAs) {
        /* AS 合分等级上限为 A，永不产生 A* */
        if (g === 'A*') { g = 'A'; capped = true; }
      } else if (state.rule === 'standard') {
        /* 标准 A2 的 A*：总分 ≥80%（即已达 A）且 A2 部分 ≥90%。
           因此 A* 可以在总分 80%–90% 之间取得，只要 A2 部分够高。 */
        if (pct >= 80) g = (a2Part.length && a2pct >= 90) ? 'A*' : 'A';
      } else if (state.rule === 'maths') {
        /* 数学 A2 的 A*：总分 ≥480 / 600（即已达 A）且 P3 + P4 ≥180 */
        if (total >= 480) g = p34 >= 180 ? 'A*' : 'A';
      } else {
        /* 进阶数学 A2 的 A*：总分 ≥480 / 600（即已达 A）
           且带「2 / 3」的 A2 单元中任意 3 门合计 ≥270 / 300 */
        if (total >= 480) g = (fmTop3.length >= 3 && fmTop3Sum >= 270) ? 'A*' : 'A';
      }

      /* 读数滚动：只在数值真正变化时播放，拖动滑块时直接跟随 */
      var prev = readout;
      var rollUms = prev && (prev.total !== total || prev.max !== max);
      var rollPct = prev && Math.abs(prev.pct - pct) > 0.05;
      var flipGrade = prev && prev.grade !== g;

      umsOut.textContent = total + ' / ' + max;
      pctOut.textContent = pct.toFixed(1) + '%';
      gradeOut.textContent = g;
      gradeOut.style.color = g === 'A*' ? 'var(--amber)' : g === 'A' ? 'var(--cyan)' : '';

      if (rollUms) {
        /* 用一个 0→1 进度同时插值分子与分母 */
        var tkU = ++umsAnim;
        animateNumber(0, 1, 420, function (p) {
          if (tkU !== umsAnim) return;
          umsOut.textContent = Math.round(prev.total + (total - prev.total) * p) + ' / ' +
                               Math.round(prev.max + (max - prev.max) * p);
        });
      }
      if (rollPct) {
        var tkP = ++pctAnim;
        animateNumber(prev.pct, pct, 420, function (v) {
          if (tkP !== pctAnim) return;
          pctOut.textContent = v.toFixed(1) + '%';
        });
      }
      if (flipGrade) playOnce(gradeOut, 'is-flip');
      readout = { total: total, max: max, pct: pct, grade: g };

      if (composeOut) {
        var sig = isAs
          ? 'A|' + asSet.join(',')
          : 'B|' + asSet.join(',') + '#' + a2Part.join(',');
        if (sig !== composeSig) {                 /* 组成变化时才重建并逐颗入场 */
          composeSig = sig;
          composeOut.innerHTML = isAs
            ? '<span class="compose__grp">' +
                asSet.map(function (u, i) { return chip(u, 'as', i); }).join('') + '</span>'
            : '<span class="compose__grp"><em>AS</em>' +
                asSet.map(function (u, i) { return chip(u, 'as', i); }).join('') + '</span>' +
              '<span class="compose__grp"><em>A2</em>' +
                a2Part.map(function (u, i) { return chip(u, 'a2', asSet.length + i); }).join('') + '</span>';
        }
      }

      if (note) {
        var base;
        if (state.rule === 'standard') {
          base = isAs
            ? '标准规则 · ' + state.stdUnits + ' 单元模式：AS = 前 ' + r.info.asCount + ' 个单元（Unit 1–' + r.info.asCount + '）。'
            : '标准规则 · ' + state.stdUnits + ' 单元模式：A2 = 全部 ' + r.all.length +
              ' 个单元（AS 部分 + A2 部分）；当前 A2 部分 ' + a2pct.toFixed(1) + '%。';
        } else if (state.rule === 'maths') {
          base = '数学规则：AS = P1 + P2 + 应用单元中最高分的「以 1 结尾」单元（' +
                 (r.info.third || '无') + '）' +
                 (isAs ? '；A2 = 全部 6 个单元（P1–P4 + 两门应用单元）。'
                       : '；A2 = 全部 6 个单元，当前总 UMS ' + total + '、P3 + P4 = ' + p34 + '。');
        } else {
          var top3Txt;
          if (fmA2.length >= 3) {
            top3Txt = fmTop3.map(function (u) { return u + '（' + UMS[u] + '）'; }).join(' + ') +
                      ' = ' + fmTop3Sum + ' / 300，' + (fmTop3Sum >= 270 ? '达标' : '未达标');
          } else {
            top3Txt = '仅有 ' + fmA2.length + ' 门（不足 3 门，无法达成 A*）';
          }
          base = '进阶数学规则：AS = FP1 + 最高分的「以 1 结尾」应用单元（' + (r.info.first || '无') +
                 '）+ 其余中最高分的应用单元（' + (r.info.second || '无') + '）' +
                 (isAs ? '；A2 = 全部 6 个单元（FP1' +
                          (state.fp2 ? '、FP2' : '') + (state.fp3 ? '、FP3' : '') +
                          ' + ' + state.fmPick.length + ' 门应用单元）。'
                       : '；带「2 / 3」的 A2 单元中最佳 3 门：' + top3Txt + '。');
        }
        var tail;
        if (r.info.noOne) {
          tail = ' 注意：当前所选应用单元中没有「以 1 结尾」的单元，AS 无法构成完整组合 —— 实际系统中该选法会被合分规则校验拦截。';
        } else if (isAs) {
          tail = capped
            ? ' AS 合分等级上限为 A —— 即使 UMS 达到 90%，也只结算为 A，永不产生 A*。'
            : ' AS 合分永不产生 A*，等级上限为 A。';
        } else if (state.rule === 'standard') {
          tail = ' 标准 A2 的 A* 需同时满足：总分 ≥80%（即已达 A）且 A2 部分 ≥90%。';
        } else if (state.rule === 'maths') {
          tail = ' 数学 A2 的 A* 需同时满足：总分 ≥480 / 600（即已达 A）且 P3 + P4 ≥180 / 200。';
        } else {
          tail = ' 进阶数学 A2 的 A* 需同时满足：总分 ≥480 / 600（即已达 A）且带「2 / 3」的 A2 单元中任意 3 门合计 ≥270 / 300。';
        }
        note.textContent = base + tail;
        note.classList.toggle('is-warn', !!r.info.noOne);
      }
    }

    /* ---------- 事件 ---------- */
    if (optHost) {
      optHost.addEventListener('change', function (ev) {
        if (ev.target && ev.target.id === 'stdUnits') {
          state.stdUnits = +ev.target.value;
          swapContent(render);
        }
      });
      /* FP2 / FP3 开关：至少保留一个 */
      optHost.addEventListener('click', function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('.fpchip[data-fp]') : null;
        if (!btn) return;
        var which = btn.getAttribute('data-fp');
        var cur = which === 'FP2' ? state.fp2 : state.fp3;
        var other = which === 'FP2' ? state.fp3 : state.fp2;
        if (cur && !other) {
          var hint = $('#fpHint');
          if (hint) {
            hint.textContent = 'FP2 / FP3 至少要保留一个';
            hint.classList.add('is-warn');
            window.setTimeout(function () {
              hint.textContent = 'FP2 / FP3 至少选一个';
              hint.classList.remove('is-warn');
            }, 1600);
          }
          return;
        }
        if (which === 'FP2') state.fp2 = !state.fp2;
        else state.fp3 = !state.fp3;
        swapContent(render);
      });
    }

    host.addEventListener('input', function (ev) {
      var t = ev.target;
      if (!t || t.type !== 'range') return;    /* 下拉框交给 change 处理 */
      var unit = t.getAttribute('data-unit');
      UMS[unit] = +t.value;
      var val = t.parentNode.querySelector('.module__val');
      if (val) val.textContent = t.value;
      compute();
    });

    host.addEventListener('change', function (ev) {
      var sel = ev.target;
      if (!sel || sel.tagName !== 'SELECT') return;
      var kind = sel.getAttribute('data-slot');
      var i = +sel.getAttribute('data-i');
      if (kind === 'math') { state.mathPick[i] = sel.value; normalizeMath(i); }
      else if (kind === 'fm') { state.fmPick[i] = sel.value; normalizeFm(); }
      else return;
      /* 重建后把焦点交还给同一个下拉框，键盘操作不中断 */
      var keepKind = kind, keepI = String(i);
      render();
      var again = host.querySelector('.usel[data-slot="' + keepKind + '"][data-i="' + keepI + '"]');
      if (again) again.focus();
    });

    typeSegs.forEach(function (b) {
      b.addEventListener('click', function () {
        state.type = b.getAttribute('data-cashin');
        typeSegs.forEach(function (o) { o.classList.toggle('is-active', o === b); });
        syncAllPills(true);
        compute();
      });
    });

    ruleSegs.forEach(function (b) {
      b.addEventListener('click', function () {
        state.rule = b.getAttribute('data-rule');
        ruleSegs.forEach(function (o) { o.classList.toggle('is-active', o === b); });
        syncAllPills(true);
        swapContent(render);
      });
    });

    render();
    syncAllPills(false);
    /* 字体加载完成、窗口尺寸变化都会改变按钮宽度，需要重新对齐滑块 */
    window.addEventListener('resize', function () { syncAllPills(false); }, { passive: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { syncAllPills(false); });
    }
  }

  /* ==========================================================
     10. 引擎 C：时差放榜
     ========================================================== */
  function initPublish() {
    var range = $('#pubRange');
    if (!range) return;
    var clock = $('#pubClock'), state = $('#pubState');
    var marks = $$('.timeline li');
    var cards = [$('#lockStudent'), $('#lockTeacher')];
    var PUBLISH_AT = 72;

    function render() {
      var v = +range.value;
      var open = v >= PUBLISH_AT;

      marks.forEach(function (li) {
        li.classList.toggle('is-past', v >= +li.getAttribute('data-at'));
      });

      if (clock) {
        clock.textContent = v < 34 ? '报名窗口期'
          : v < 58 ? '考试进行中'
          : v < PUBLISH_AT ? '成绩录入与核对'
          : '已到放榜时间';
      }
      if (state) {
        state.textContent = open
          ? '已到达考季配置的放榜时间：放榜自动触发，学生与教师同步解锁，无需人工操作。'
          : '未到放榜时间：成绩已录入并可核对编辑，但学生与教师均不可见。';
      }

      cards.forEach(function (card) {
        if (!card) return;
        card.classList.toggle('is-open', open);
        var masked = card.querySelector('.masked');
        var st = card.querySelector('.lockcard__state');
        if (open) {
          masked.textContent = masked.getAttribute('data-real');
          st.textContent = '已放榜';
        } else {
          masked.textContent = '••• ••••';
          st.textContent = '未放榜';
        }
      });
    }

    range.addEventListener('input', render);
    render();
  }

  /* ==========================================================
     11. 引擎 D：退课四级审批链
     ========================================================== */
  function initApproval() {
    var flow = $('#approvalFlow');
    if (!flow) return;
    var steps = $$('li', flow);
    var approve = $('#approveBtn'), reject = $('#rejectBtn'), reset = $('#resetBtn'),
        state = $('#approvalState');
    var cur = 0, finished = false;

    function render() {
      steps.forEach(function (li, i) {
        li.classList.remove('is-done', 'is-active', 'is-rejected', 'is-dead');
        var sub = li.querySelector('span');
        if (finished === 'rejected') {
          if (i < cur) { li.classList.add('is-done'); }
          else if (i === cur) { li.classList.add('is-rejected'); }
          else { li.classList.add('is-dead'); }
        } else if (finished === 'archived') {
          li.classList.add('is-done');
        } else {
          if (i < cur) li.classList.add('is-done');
          if (i === cur) li.classList.add('is-active');
        }
        if (sub) {
          var base = ['审批中', '一次性链接 · 7 天', '审批中', '终审'][i];
          if (finished === 'archived') sub.textContent = '已通过';
          else if (finished === 'rejected' && i === cur) sub.textContent = '已驳回';
          else if (finished === 'rejected' && i > cur) sub.textContent = '流程终止';
          else if (i < cur) sub.textContent = '已通过';
          else sub.textContent = base;
        }
      });

      if (state) {
        if (finished === 'archived') {
          state.textContent = '全部环节通过：该选课进入「已归档」—— 数据完整保留，学生在「我的课程」中显示为已归档，成绩与退课入口均关闭，任何人不再可修改。';
        } else if (finished === 'rejected') {
          state.textContent = '在第 ' + (cur + 1) + ' 环节被驳回，整个流程即时终止。被驳回后学生可以重新提交退课申请——这是唯一的重新发起情形。';
        } else {
          state.textContent = '等待「' + ['升学指导', '家长（一次性链接）', '任课老师', '管理员'][cur] + '」处理。任一环节驳回即整体终止。';
        }
      }
      if (approve) approve.disabled = finished !== false;
      if (reject) reject.disabled = finished !== false;
    }

    if (approve) approve.addEventListener('click', function () {
      if (finished !== false) return;
      if (cur < steps.length - 1) { cur++; } else { finished = 'archived'; }
      render();
    });
    if (reject) reject.addEventListener('click', function () {
      if (finished !== false) return;
      finished = 'rejected';
      render();
    });
    if (reset) reset.addEventListener('click', function () {
      cur = 0; finished = false; render();
    });

    render();
  }

  /* ==========================================================
     12. 统一滚动编排
     ========================================================== */
  function initScrollEngine() {
    var ticking = false;
    function frame() {
      ticking = false;
      var y = window.scrollY || window.pageYOffset;
      var docH = root.scrollHeight - window.innerHeight;
      var progress = docH > 0 ? clamp(y / docH, 0, 1) : 0;

      Nav.update(y, progress);
      Rail.update(y);
      Orbit.update(y);
      Scatter.update();
      Chain.update();
      Reveal.check();
      Stars.render();
    }
    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(frame);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () {
      Chain.refresh();
      onScroll();
    }, { passive: true });
    window.addEventListener('orientationchange', function () {
      Chain.refresh();
      onScroll();
    }, { passive: true });

    Chain.refresh();
    frame();

    /* 字体加载完成后尺寸会变化，重新测量一次 */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { Chain.refresh(); onScroll(); });
    }
    window.addEventListener('load', function () { Chain.refresh(); onScroll(); });
  }

  /* ==========================================================
     Boot
     ========================================================== */
  function boot() {
    initSpotlight();
    initRoles();
    initGpa();
    initCashin();
    initPublish();
    initApproval();
    initScrollEngine();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

  if (reduceQuery.addEventListener) {
    reduceQuery.addEventListener('change', function () { window.location.reload(); });
  }
})();
