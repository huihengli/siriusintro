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
    var umsOut = $('#cashinUms'), pctOut = $('#cashinPct'),
        gradeOut = $('#cashinGrade'), note = $('#cashinNote');
    var segs = $$('.seg[data-cashin]');
    var kind = 'AS';

    var MODULES = [
      { id: 'P1', unit: 'AS', on: true, ums: 95 },
      { id: 'P2', unit: 'AS', on: true, ums: 92 },
      { id: 'M1', unit: 'AS', on: true, ums: 85 },
      { id: 'P3', unit: 'A2', on: true, ums: 96 },
      { id: 'P4', unit: 'A2', on: true, ums: 94 },
      { id: 'S1', unit: 'A2', on: false, ums: 70 }
    ];
    var MAX = 100;

    function band(pct) {
      if (pct >= 90) return 'A*';
      if (pct >= 80) return 'A';
      if (pct >= 70) return 'B';
      if (pct >= 60) return 'C';
      if (pct >= 50) return 'D';
      if (pct >= 40) return 'E';
      return 'U';
    }

    function render() {
      host.innerHTML = MODULES.map(function (m, i) {
        return '<div class="module' + (m.on ? '' : ' is-off') + '">' +
          '<label class="module__pick">' +
            '<input type="checkbox" data-i="' + i + '"' + (m.on ? ' checked' : '') + ' aria-label="选用模块 ' + m.id + '">' +
            '<span class="module__name">' + m.id + '</span>' +
            '<span class="module__type">' + m.unit + '</span>' +
          '</label>' +
          '<input type="range" min="0" max="100" step="1" value="' + m.ums + '" data-range="' + i + '" aria-label="' + m.id + ' 的 UMS">' +
          '<span class="module__val">' + m.ums + '</span>' +
        '</div>';
      }).join('');
    }

    function compute() {
      var picked = MODULES.filter(function (m) { return m.on; });
      var total = 0, max = 0, a2 = 0, a2max = 0;
      picked.forEach(function (m) {
        total += m.ums; max += MAX;
        if (m.unit === 'A2') { a2 += m.ums; a2max += MAX; }
      });
      var pct = max ? total / max * 100 : 0;
      var g = picked.length ? band(pct) : '—';

      if (kind === 'AS') {
        /* AS 合分等级上限为 A，永不产生 A* */
        if (g === 'A*') g = 'A';
      } else {
        /* A2 合分可达 A*：需总分 ≥90% 且 A2 部分 ≥90% */
        var a2pct = a2max ? a2 / a2max * 100 : 0;
        if (g === 'A*' && !(a2max && a2pct >= 90)) g = 'A';
      }

      umsOut.textContent = picked.length ? (total + ' / ' + max) : '—';
      pctOut.textContent = picked.length ? pct.toFixed(1) + '%' : '—';
      gradeOut.textContent = picked.length ? g : '—';
      gradeOut.style.color = g === 'A*' ? 'var(--amber)' : g === 'A' ? 'var(--cyan)' : '';

      if (note) {
        note.textContent = kind === 'AS'
          ? 'AS 合分等级上限为 A —— 即使 UMS 达到 90%，也只结算为 A，永不产生 A*。'
          : 'A2 合分可达 A*，但需总 UMS ≥90% 且 A2 部分同样 ≥90%；且必须先达到 A。';
      }
    }

    host.addEventListener('change', function (ev) {
      var cb = ev.target.closest ? ev.target.closest('input[type="checkbox"]') : null;
      if (!cb) return;
      var i = +cb.getAttribute('data-i');
      MODULES[i].on = cb.checked;
      var row = cb.closest ? cb.closest('.module') : null;
      if (row) row.classList.toggle('is-off', !cb.checked);
      compute();
    });
    host.addEventListener('input', function (ev) {
      var rg = ev.target.closest ? ev.target.closest('input[type="range"]') : null;
      if (!rg) return;
      var i = +rg.getAttribute('data-range');
      MODULES[i].ums = +rg.value;
      var val = rg.parentNode.querySelector('.module__val');
      if (val) val.textContent = rg.value;
      compute();
    });

    segs.forEach(function (b) {
      b.addEventListener('click', function () {
        kind = b.getAttribute('data-cashin');
        segs.forEach(function (o) { o.classList.toggle('is-active', o === b); });
        compute();
      });
    });

    render();
    compute();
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
