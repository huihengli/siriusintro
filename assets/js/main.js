/* ============================================================
   Sirius 介绍页 · 交互、星图渲染与滚动编排
   纯原生实现（无外部依赖），全部动效优先使用 transform / opacity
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
     1. 深空星图 + 光标星座连线 + 流星系统
     ========================================================== */
  var Stars = (function () {
    var cvs = $('#stars');
    if (!cvs) return { render: function () {} };
    var ctx = cvs.getContext('2d');
    var W = 0, H = 0, list = [], meteors = [], raf = null, t0 = 0;
    var pointer = { x: -9999, y: -9999, active: false };
    var nextMeteorAt = 3200;
    var TINTS = ['238,243,255', '238,243,255', '238,243,255', '95,227,212', '76,141,255', '255,184,77', '169,140,255'];

    function build() {
      var n = clamp(Math.round((W * H) / 7600), 80, 260);
      list = [];
      for (var i = 0; i < n; i++) {
        var bright = Math.random() > 0.88;
        list.push({
          x: Math.random() * W,
          y: Math.random() * H * 1.45,
          r: bright ? (Math.random() * 1.15 + 1.25) : (Math.random() * 1.05 + 0.3),
          bright: bright,
          depth: Math.random() * 0.85 + 0.15,
          phase: Math.random() * Math.PI * 2,
          speed: Math.random() * 1.1 + 0.35,
          tint: TINTS[(Math.random() * TINTS.length) | 0]
        });
      }
    }

    function spawnMeteor(now) {
      var startX = W * (0.18 + Math.random() * 0.72);
      var startY = H * (0.04 + Math.random() * 0.34);
      var angle = (Math.PI * 0.16) + Math.random() * 0.14;
      var spd = 720 + Math.random() * 380;
      meteors.push({
        x: startX, y: startY,
        vx: -Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        len: 95 + Math.random() * 85,
        born: now,
        life: 680 + Math.random() * 340
      });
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

    function drawFlare(x, y, size, alpha, tint) {
      ctx.save();
      ctx.strokeStyle = 'rgba(' + tint + ',' + (alpha * 0.55).toFixed(3) + ')';
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(x - size, y); ctx.lineTo(x + size, y);
      ctx.moveTo(x, y - size); ctx.lineTo(x, y + size);
      ctx.stroke();
      ctx.restore();
    }

    function paint(scrollY, time) {
      ctx.clearRect(0, 0, W, H);
      var span = H * 1.45;
      var near = [];
      var maxDist = 148;
      var maxDistSq = maxDist * maxDist;

      for (var i = 0; i < list.length; i++) {
        var s = list[i];
        var y = (s.y - scrollY * s.depth * 0.14) % span;
        if (y < 0) y += span;
        y -= H * 0.22;
        if (y < -20 || y > H + 20) continue;

        var tw = reduced ? 0.65 : 0.28 + 0.58 * (0.5 + 0.5 * Math.sin(time * 0.0011 * s.speed + s.phase));
        ctx.beginPath();
        ctx.arc(s.x, y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + s.tint + ',' + tw.toFixed(3) + ')';
        ctx.fill();

        if (s.bright && tw > 0.52) {
          drawFlare(s.x, y, s.r * 3.8, tw, s.tint);
        }

        if (!reduced && pointer.active) {
          var dx = s.x - pointer.x, dy = y - pointer.y;
          var d2 = dx * dx + dy * dy;
          if (d2 < maxDistSq) {
            near.push({ x: s.x, y: y, d: Math.sqrt(d2) });
          }
        }
      }

      /* 光标周围微星座连线 */
      if (!reduced && pointer.active && near.length > 1) {
        ctx.lineWidth = 0.8;
        for (var a = 0; a < near.length && a < 18; a++) {
          var pa = near[a];
          var alphaP = (1 - pa.d / maxDist) * 0.28;
          ctx.beginPath();
          ctx.moveTo(pointer.x, pointer.y);
          ctx.lineTo(pa.x, pa.y);
          ctx.strokeStyle = 'rgba(95,227,212,' + alphaP.toFixed(3) + ')';
          ctx.stroke();

          for (var b = a + 1; b < near.length && b < 18; b++) {
            var pb = near[b];
            var bx = pa.x - pb.x, by = pa.y - pb.y;
            var bd = Math.sqrt(bx * bx + by * by);
            if (bd < 105) {
              ctx.beginPath();
              ctx.moveTo(pa.x, pa.y);
              ctx.lineTo(pb.x, pb.y);
              ctx.strokeStyle = 'rgba(76,141,255,' + ((1 - bd / 105) * 0.2).toFixed(3) + ')';
              ctx.stroke();
            }
          }
        }
      }

      /* 流星 */
      if (!reduced) {
        if (time > nextMeteorAt) {
          spawnMeteor(time);
          nextMeteorAt = time + 4800 + Math.random() * 5200;
        }
        for (var m = meteors.length - 1; m >= 0; m--) {
          var mt = meteors[m];
          var age = time - mt.born;
          if (age > mt.life) { meteors.splice(m, 1); continue; }
          var p = age / mt.life;
          var dtSec = age / 1000;
          var hx = mt.x + mt.vx * dtSec;
          var hy = mt.y + mt.vy * dtSec;
          var norm = Math.hypot(mt.vx, mt.vy) || 1;
          var tx = hx - (mt.vx / norm) * mt.len;
          var ty = hy - (mt.vy / norm) * mt.len;
          var fade = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
          var grad = ctx.createLinearGradient(hx, hy, tx, ty);
          grad.addColorStop(0, 'rgba(235,250,255,' + (fade * 0.85).toFixed(3) + ')');
          grad.addColorStop(0.3, 'rgba(95,227,212,' + (fade * 0.45).toFixed(3) + ')');
          grad.addColorStop(1, 'rgba(76,141,255,0)');
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.lineTo(tx, ty);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
    }

    function loop(time) {
      if (!t0) t0 = time;
      paint(window.scrollY, time - t0);
      raf = window.requestAnimationFrame(loop);
    }

    if (!window.matchMedia('(hover: none)').matches && !reduced) {
      window.addEventListener('pointermove', function (ev) {
        pointer.x = ev.clientX;
        pointer.y = ev.clientY;
        pointer.active = true;
      }, { passive: true });
      window.addEventListener('pointerleave', function () {
        pointer.active = false;
      }, { passive: true });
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
     2. 揭示动画 / 数字滚动 / 边框追光 / 3D 磁吸微倾
     ========================================================== */
  var Reveal = (function () {
    var items = $$('.reveal');
    var counters = $$('[data-count]');
    var pendItems = items.slice();
    var pendCounts = counters.slice();

    function runCounter(el) {
      var target = parseFloat(el.getAttribute('data-count')) || 0;
      if (reduced || !window.requestAnimationFrame) { el.textContent = String(target); return; }
      var dur = 1150, start = null;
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

  function initSpotlightAndTilt() {
    if (window.matchMedia('(hover: none)').matches) return;
    $$('.spot').forEach(function (card) {
      var isTilt = card.classList.contains('tilt') && !reduced;
      card.addEventListener('pointermove', function (ev) {
        var r = card.getBoundingClientRect();
        var px = (ev.clientX - r.left) / r.width;
        var py = (ev.clientY - r.top) / r.height;
        card.style.setProperty('--mx', (px * 100).toFixed(2) + '%');
        card.style.setProperty('--my', (py * 100).toFixed(2) + '%');
        if (isTilt) {
          card.style.setProperty('--rx', ((0.5 - py) * 5.2).toFixed(2) + 'deg');
          card.style.setProperty('--ry', ((px - 0.5) * 5.2).toFixed(2) + 'deg');
        }
      });
      if (isTilt) {
        card.addEventListener('pointerleave', function () {
          card.style.setProperty('--rx', '0deg');
          card.style.setProperty('--ry', '0deg');
        });
      }
    });
  }

  /* ==========================================================
     3. 导航 / 滑块指示器 / 进度激光 / 侧边轨道
     ========================================================== */
  var Nav = (function () {
    var nav = $('#nav'), bar = $('#navProgress'), linksWrap = $('#navLinks'),
        pill = $('#navPill'), links = $$('.nav__links a');
    var map = links.map(function (a) { return { a: a, el: $(a.getAttribute('href')) }; });
    var activeLink = null;

    function movePill(target) {
      if (!pill || !linksWrap) return;
      if (!target) {
        pill.classList.remove('is-shown');
        return;
      }
      pill.style.width = target.offsetWidth + 'px';
      pill.style.transform = 'translateX(' + target.offsetLeft + 'px)';
      pill.classList.add('is-shown');
    }

    if (linksWrap) {
      links.forEach(function (a) {
        a.addEventListener('mouseenter', function () { movePill(a); });
      });
      linksWrap.addEventListener('mouseleave', function () { movePill(activeLink); });
    }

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
        if (best !== activeLink) {
          activeLink = best;
          links.forEach(function (a) { a.classList.toggle('is-active', a === best); });
          movePill(best);
        }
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
        if (!best && last && scrollY + window.innerHeight * 0.4 > absTop(last.el)) best = last;
        items.forEach(function (it) { it.li.classList.toggle('is-active', it === best); });
      }
    };
  })();

  /* ==========================================================
     4. Hero 星轨仪：滚动自转 + 3D 视差 + 交互式实时遥测 HUD
     ========================================================== */
  var Orbit = (function () {
    var astrolabe = $('#astrolabe');
    var orbit = $('#orbit');
    if (!orbit) return { update: function () {} };
    var nodes = $$('.onode', orbit);
    var tethers = $$('.orbit__tethers line', orbit);
    var hud = $('#orbitHud'), hudTag = $('#hudTag'), hudStatus = $('#hudStatus'),
        hudTitle = $('#hudTitle'), hudDetail = $('#hudDetail');

    var DATA = [
      {
        tag: 'DOMAIN 01 · 学业管理', status: 'GPA 4.67',
        title: '课程选修与加权 GPA 全科升档',
        detail: '先修条件实时校验 → 成绩权重 100% 锁定 → Regular / AP 两套换算自动折算'
      },
      {
        tag: 'DOMAIN 02 · 校内考务', status: 'EMBARGO',
        title: 'A-Level 夏季考季 · 官方考点全流程',
        detail: '考场预设 → 开考 12h 自动冻结报名 → 监考出勤整场锁定 → 到点自动放榜'
      },
      {
        tag: 'DOMAIN 03 · 标化考试', status: 'VERIFIED',
        title: 'TOEFL / SAT 成绩上报与趋势追踪',
        detail: '固定小分模板自动生成 → 升学凭证审核入档 → 届别看板聚合分析'
      },
      {
        tag: 'DOMAIN 04 · 背景提升', status: '75h GOAL',
        title: '6 类活动履历与成长时间线甘特图',
        detail: '按季度自动绘制积累期与空窗期 · 志愿服务时数审核与毕业进度追踪'
      },
      {
        tag: 'DOMAIN 05 · 申请季协作', status: 'LOCKED',
        title: 'Bragsheet 锁定自动触发推荐信邀请',
        detail: '选校梯度管理 → 文书历史版本只增不改 → 逐题批注与预估分审计轨迹'
      },
      {
        tag: 'DOMAIN 06 · 系统治理', status: 'PASSKEY',
        title: '规则配置中心与全校业务开关',
        detail: '14 档等级区间 · 批量导入与一键升年级 · WebAuthn 通行密钥免密登录'
      }
    ];

    var current = 1;
    var manualLockUntil = 0;
    var timer = null;

    function activate(idx, flash) {
      idx = clamp(idx, 0, nodes.length - 1);
      if (idx === current && !flash) return;
      current = idx;
      nodes.forEach(function (n, i) { n.classList.toggle('is-on', i === idx); });
      tethers.forEach(function (l, i) { l.classList.toggle('is-on', i === idx); });
      var d = DATA[idx];
      if (d && hud) {
        if (hudTag) hudTag.textContent = d.tag;
        if (hudStatus) hudStatus.textContent = d.status;
        if (hudTitle) hudTitle.textContent = d.title;
        if (hudDetail) hudDetail.textContent = d.detail;
        if (flash && !reduced) {
          hud.classList.remove('is-flash');
          void hud.offsetWidth;
          hud.classList.add('is-flash');
        }
      }
    }

    nodes.forEach(function (node) {
      var idx = +node.getAttribute('data-idx');
      var pick = function () {
        manualLockUntil = Date.now() + 9000;
        activate(idx, true);
      };
      node.addEventListener('mouseenter', pick);
      node.addEventListener('click', pick);
      node.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); }
      });
    });

    /* 桌面端 3D 视差微倾 */
    if (astrolabe && !window.matchMedia('(hover: none)').matches && !reduced) {
      astrolabe.addEventListener('pointermove', function (ev) {
        var r = astrolabe.getBoundingClientRect();
        var px = (ev.clientX - r.left) / r.width - 0.5;
        var py = (ev.clientY - r.top) / r.height - 0.5;
        orbit.style.setProperty('--orx', (-py * 8).toFixed(2) + 'deg');
        orbit.style.setProperty('--ory', (px * 8).toFixed(2) + 'deg');
      });
      astrolabe.addEventListener('pointerleave', function () {
        orbit.style.setProperty('--orx', '0deg');
        orbit.style.setProperty('--ory', '0deg');
      });
    }

    /* 空闲时温柔轮播六个业务域 */
    if (!reduced) {
      timer = window.setInterval(function () {
        if (document.hidden || Date.now() < manualLockUntil || window.scrollY > window.innerHeight * 0.7) return;
        activate((current + 1) % nodes.length, true);
      }, 4600);
    }

    activate(1, false);

    return {
      update: function (scrollY) {
        var p = clamp(scrollY / (window.innerHeight * 1.15), 0, 1);
        orbit.style.setProperty('--rot', (p * 48).toFixed(2) + 'deg');
        if (reduced || Date.now() < manualLockUntil || scrollY < 40) return;
        var idx = Math.min(nodes.length - 1, Math.floor(p * nodes.length));
        activate(idx, false);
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
        var end = window.innerHeight * 0.34;
        var p = clamp((start - r.top) / (start - end), 0, 1);
        el.style.setProperty('--p', p.toFixed(4));
      }
    };
  })();

  /* ==========================================================
     6. 档案链：横向 pinned 轨道 + 8 站快速跳转
     ========================================================== */
  var Chain = (function () {
    var section = $('#chain');
    if (!section) return { update: function () {}, refresh: function () {} };
    var track = $('#chainTrack'), bar = $('#chainBar'), now = $('#chainNow');
    var stages = $$('.stage', section);
    var dots = $$('#chainDots .cdot');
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

    dots.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = +btn.getAttribute('data-goto');
        if (pinned) {
          var targetP = stages.length > 1 ? idx / (stages.length - 1) : 0;
          var targetY = absTop(section) + targetP * total;
          window.scrollTo({ top: targetY, behavior: reduced ? 'auto' : 'smooth' });
        } else if (stages[idx]) {
          stages[idx].scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
        }
      });
    });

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
        dots.forEach(function (d, i) { d.classList.toggle('is-active', i === idx); });
      }
    };
  })();

  /* ==========================================================
     7. 角色切换（滑块胶囊 + 权限范围 HUD）
     ========================================================== */
  function initRoles() {
    var wrap = $('.roles');
    var tabsWrap = $('#roleTabs');
    var pill = $('#rolePill');
    var scopeEl = $('#roleScope');
    var tabs = $$('.rtab');
    if (!tabs.length) return;

    var SCOPES = {
      student: 'SCOPE · 仅本人成长档案',
      teacher: 'SCOPE · 任教课程与监考场次',
      counselor: 'SCOPE · 全校学生画像与申请调度',
      admin: 'SCOPE · 全校规则引擎与参数配置'
    };

    function syncPill(tab, animate) {
      if (!pill || !tab) return;
      if (!animate) pill.style.transition = 'none';
      pill.style.width = tab.offsetWidth + 'px';
      pill.style.transform = 'translateX(' + tab.offsetLeft + 'px)';
      if (!animate) {
        void pill.offsetWidth;
        pill.style.transition = '';
      }
    }

    function select(tab, animate) {
      var role = tab.getAttribute('data-role') || 'student';
      if (wrap) wrap.setAttribute('data-active-role', role);
      if (scopeEl && SCOPES[role]) scopeEl.textContent = SCOPES[role];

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
      syncPill(tab, animate);
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab, true); });
      tab.addEventListener('keydown', function (ev) {
        var d = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        ev.preventDefault();
        var next = tabs[(i + d + tabs.length) % tabs.length];
        next.focus();
        select(next, true);
      });
    });

    select(tabs[0], false);
    window.addEventListener('resize', function () {
      var active = tabsWrap && tabsWrap.querySelector('.rtab.is-active');
      if (active) syncPill(active, false);
    }, { passive: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        var active = tabsWrap && tabsWrap.querySelector('.rtab.is-active');
        if (active) syncPill(active, false);
      });
    }
  }

  /* ==========================================================
     8. 引擎 A：加权 GPA（含 SVG 仪表盘 + 可点击等级测算）
     ========================================================== */
  function initGpa() {
    var toggle = $('#gpaAp'), table = $('#gpaTable'), wOut = $('#gpaWeighted'),
        uOut = $('#gpaUnweighted'), dOut = $('#gpaDelta'), deltaBox = $('#gpaDeltaBox'),
        bar = $('#gpaBar'), arc = $('#gpaArc'), rule = $('#gpaRule'),
        gauge = $('#gpaGauge'), gaugeLabel = $('#gpaGaugeLabel'), scaleEl = $('#gpaScale');
    if (!toggle || !table) return;
    var tbody = $('tbody', table);
    var ARC_LEN = 276.46;

    var GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+'];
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
      var maxScale = hasAp ? 5 : 4;
      var sumU = 0, sumW = 0, sumC = 0;
      var rows = '';

      COURSES.forEach(function (c, idx) {
        var isAp = c.ap && hasAp;
        var m = MAP[c.grade] || [0, 0];
        var gu = m[0];
        var gw = hasAp ? m[1] : m[0];
        sumU += gu * c.credit;
        sumW += gw * c.credit;
        sumC += c.credit;

        rows += '<tr>' +
          '<td>' + c.name + '<br><small class="reg">' + c.code + '</small></td>' +
          '<td><span class="' + (isAp ? 'ap' : 'reg') + '">' + (isAp ? 'AP' : 'Regular') + '</span></td>' +
          '<td class="num">' + c.credit + '</td>' +
          '<td><button type="button" class="grade-btn" data-ci="' + idx + '" title="点击切换该科等级">' + c.grade + '</button></td>' +
          '<td class="num">' + gu.toFixed(1) + '</td>' +
          '<td class="num ' + (hasAp ? 'ap' : '') + '">' + gw.toFixed(1) + '</td>' +
        '</tr>';
      });

      tbody.innerHTML = rows;
      var gpaU = sumC ? sumU / sumC : 0;
      var gpaW = sumC ? sumW / sumC : 0;
      var diff = gpaW - gpaU;
      var frac = clamp(gpaW / maxScale, 0, 1);

      uOut.textContent = gpaU.toFixed(2);
      wOut.textContent = gpaW.toFixed(2);
      if (dOut) dOut.textContent = (diff > 0 ? '+' : '') + diff.toFixed(2);
      if (deltaBox) deltaBox.classList.toggle('readout__item--hot', hasAp);
      if (gauge) gauge.classList.toggle('is-regular', !hasAp);
      if (gaugeLabel) gaugeLabel.textContent = hasAp ? '加权 GPA' : '常规 GPA';
      if (scaleEl) scaleEl.textContent = '/ ' + maxScale.toFixed(2);
      if (bar) {
        bar.style.width = (frac * 100).toFixed(1) + '%';
        bar.classList.toggle('is-regular', !hasAp);
      }
      if (arc) {
        arc.style.strokeDashoffset = (ARC_LEN * (1 - frac)).toFixed(2);
      }
      if (rule) {
        rule.textContent = hasAp
          ? '存在 AP 课程 → 全科按 5.0 制换算'
          : '无 AP 课程 → 加权与不加权一致（4.0 制）';
      }
    }

    tbody.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('.grade-btn') : null;
      if (!btn) return;
      var ci = +btn.getAttribute('data-ci');
      var curIdx = GRADES.indexOf(COURSES[ci].grade);
      COURSES[ci].grade = GRADES[(curIdx + 1) % GRADES.length];
      render();
    });

    toggle.addEventListener('change', render);
    render();
  }

  /* ==========================================================
     9. 引擎 B：A-Level 合分（完整规则校验 + 动态进度滑块 + 等级光晕）
     ========================================================== */
  function initCashin() {
    var host = $('#cashinModules');
    if (!host) return;
    var optHost = $('#cashinOpts');
    var umsOut = $('#cashinUms'), pctOut = $('#cashinPct'),
        gradeOut = $('#cashinGrade'), gradeBox = $('#cashinGradeBox'),
        note = $('#cashinNote'), composeOut = $('#cashinCompose');
    var typeSegs = $$('.seg[data-cashin]');
    var ruleSegs = $$('.seg[data-rule]');

    var MAX = 100;
    var UMS = {
      'Unit 1': 92, 'Unit 2': 89, 'Unit 3': 87, 'Unit 4': 91, 'Unit 5': 95, 'Unit 6': 90,
      'P1': 95, 'P2': 92, 'P3': 96, 'P4': 94,
      'FP1': 90, 'FP2': 93, 'FP3': 88,
      'S1': 85, 'S2': 88, 'S3': 82,
      'M1': 91, 'M2': 86, 'M3': 89,
      'D1': 80
    };

    var MATH_OPTIONS = ['S1', 'S2', 'M1', 'M2', 'D1'];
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

    var swapTimer = null;
    var readout = null;
    var umsAnim = 0, pctAnim = 0;

    function allSegmented() {
      return $$('.segmented', $('#engine-cashin') || document);
    }
    function syncPill(seg, animate) {
      var pill = seg.querySelector('.segmented__pill');
      var active = seg.querySelector('.seg.is-active');
      if (!pill || !active) return;
      if (!animate) pill.style.transition = 'none';
      pill.style.width = active.offsetWidth + 'px';
      pill.style.transform = 'translateX(' + active.offsetLeft + 'px)';
      if (!animate) {
        void pill.offsetWidth;
        pill.style.transition = '';
      }
    }
    function syncAllPills(animate) {
      allSegmented().forEach(function (seg) { syncPill(seg, animate); });
    }

    function swapContent(doRender) {
      var els = [optHost, host].filter(Boolean);
      if (reduced || !els.length) { doRender(); return; }
      window.clearTimeout(swapTimer);
      els.forEach(function (el) { el.classList.remove('is-in'); el.classList.add('is-out'); });
      swapTimer = window.setTimeout(function () {
        doRender();
        els.forEach(function (el) { el.classList.remove('is-out'); el.classList.add('is-in'); });
        window.requestAnimationFrame(function () {
          window.requestAnimationFrame(function () {
            els.forEach(function (el) { el.classList.remove('is-in'); });
          });
        });
      }, 170);
    }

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
    function normalizeMath(anchor) {
      var a = state.mathPick[0], b = state.mathPick[1];
      if (MATH_OPTIONS.indexOf(a) === -1) a = MATH_OPTIONS[0];
      if (MATH_OPTIONS.indexOf(b) === -1) b = MATH_OPTIONS[1];
      var ok = MATH_ALLOWED.some(function (p) {
        return (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a);
      });
      if (!ok) {
        if (anchor === 1) a = mathPartners(b)[0];
        else b = mathPartners(a)[0];
      }
      state.mathPick = [a, b];
    }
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

    function resolve() {
      var all = [], as = [], info = {};
      if (state.rule === 'standard') {
        var n = state.stdUnits;
        for (var i = 1; i <= n; i++) all.push('Unit ' + i);
        var asCount = n === 4 ? 2 : 3;
        as = all.slice(0, asCount);
        info.asCount = asCount;
      } else if (state.rule === 'maths') {
        all = ['P1', 'P2', 'P3', 'P4'].concat(state.mathPick);
        var m1 = highest(state.mathPick.filter(endsWithOne));
        as = ['P1', 'P2'];
        if (m1) as.push(m1);
        info.third = m1;
        info.noOne = !m1;
      } else {
        all = ['FP1'];
        if (state.fp2) all.push('FP2');
        if (state.fp3) all.push('FP3');
        all = all.concat(state.fmPick);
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
            '" style="--pct:' + UMS[unit] + '%" data-unit="' + unit + '" aria-label="' + unit + ' 的 UMS">' +
          '<span class="module__val">' + UMS[unit] + '</span>' +
        '</div>';
      }).join('');

      compute();
    }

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
      var fmA2 = state.rule === 'further'
        ? r.all.filter(function (u) { return /[23]/.test(u); })
        : [];
      var fmTop3 = fmA2.slice().sort(function (a, b) { return UMS[b] - UMS[a]; }).slice(0, 3);
      var fmTop3Sum = sum(fmTop3);

      if (isAs) {
        if (g === 'A*') { g = 'A'; capped = true; }
      } else if (state.rule === 'standard') {
        if (pct >= 80) g = (a2Part.length && a2pct >= 90) ? 'A*' : 'A';
      } else if (state.rule === 'maths') {
        if (total >= 480) g = p34 >= 180 ? 'A*' : 'A';
      } else {
        if (total >= 480) g = (fmTop3.length >= 3 && fmTop3Sum >= 270) ? 'A*' : 'A';
      }

      var prev = readout;
      var rollUms = prev && (prev.total !== total || prev.max !== max);
      var rollPct = prev && Math.abs(prev.pct - pct) > 0.05;
      var flipGrade = prev && prev.grade !== g;

      umsOut.textContent = total + ' / ' + max;
      pctOut.textContent = pct.toFixed(1) + '%';
      gradeOut.textContent = g;
      gradeOut.style.color = g === 'A*' ? 'var(--amber)' : g === 'A' ? 'var(--cyan)' : '';
      if (gradeBox) {
        gradeBox.classList.toggle('is-astar', g === 'A*');
        gradeBox.classList.toggle('is-a', g === 'A');
      }

      if (rollUms) {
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
        if (sig !== composeSig) {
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

    if (optHost) {
      optHost.addEventListener('change', function (ev) {
        if (ev.target && ev.target.id === 'stdUnits') {
          state.stdUnits = +ev.target.value;
          swapContent(render);
        }
      });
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
      if (!t || t.type !== 'range') return;
      var unit = t.getAttribute('data-unit');
      UMS[unit] = +t.value;
      t.style.setProperty('--pct', t.value + '%');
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
    window.addEventListener('resize', function () { syncAllPills(false); }, { passive: true });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { syncAllPills(false); });
    }
  }

  /* ==========================================================
     10. 引擎 C：时差放榜（含倒计时 HUD + 激光时间轴）
     ========================================================== */
  function initPublish() {
    var range = $('#pubRange');
    if (!range) return;
    var clock = $('#pubClock'), state = $('#pubState'), fill = $('#pubFill');
    var hud = $('#pubHud'), badge = $('#pubBadge'), timer = $('#pubTimer');
    var marks = $$('.timeline li');
    var cards = [$('#lockStudent'), $('#lockTeacher')];
    var PUBLISH_AT = 72;

    function render() {
      var v = +range.value;
      var open = v >= PUBLISH_AT;

      range.style.setProperty('--pub-p', v + '%');
      if (fill) fill.style.width = v + '%';

      marks.forEach(function (li) {
        li.classList.toggle('is-past', v >= +li.getAttribute('data-at'));
      });

      if (hud) hud.classList.toggle('is-open', open);
      if (badge) badge.textContent = open ? 'RELEASED · AUTO UNLOCKED' : 'EMBARGO ACTIVE · SEALED';
      if (timer) {
        if (open) {
          timer.textContent = 'T + ' + pad(v - PUBLISH_AT) + ':00:00 · LIVE';
        } else {
          var remain = PUBLISH_AT - v;
          timer.textContent = 'T - ' + pad(remain) + ':00:00';
        }
      }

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
     11. 引擎 D：退课四级审批链 + 实时留痕日志
     ========================================================== */
  function initApproval() {
    var flow = $('#approvalFlow');
    if (!flow) return;
    var steps = $$('li', flow);
    var approve = $('#approveBtn'), reject = $('#rejectBtn'), reset = $('#resetBtn'),
        state = $('#approvalState'), logHost = $('#approvalLog');
    var NAMES = ['升学指导', '家长（一次性链接）', '任课老师', '管理员'];
    var cur = 0, finished = false, logs = [];

    function stamp() {
      var d = new Date();
      return pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds());
    }

    function pushLog(type, text) {
      logs.push({ t: stamp(), type: type, text: text });
      if (logs.length > 4) logs.shift();
      if (!logHost) return;
      logHost.innerHTML = logs.map(function (it) {
        var cls = it.type === 'ok' ? 'ok' : it.type === 'no' ? 'no' : 'wait';
        var lbl = it.type === 'ok' ? 'PASS' : it.type === 'no' ? 'HALT' : 'WAIT';
        return '<div class="audit-log__entry">' +
          '<span class="audit-log__t">[' + it.t + ']</span>' +
          '<span class="audit-log__s audit-log__s--' + cls + '">' + lbl + '</span>' +
          '<span>' + it.text + '</span>' +
        '</div>';
      }).join('');
    }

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
          state.textContent = '等待「' + NAMES[cur] + '」处理。任一环节驳回即整体终止。';
        }
      }
      if (approve) approve.disabled = finished !== false;
      if (reject) reject.disabled = finished !== false;
    }

    if (approve) approve.addEventListener('click', function () {
      if (finished !== false) return;
      var actor = NAMES[cur];
      if (cur < steps.length - 1) {
        pushLog('ok', actor + ' 已通过 → 流转至 ' + NAMES[cur + 1]);
        cur++;
      } else {
        finished = 'archived';
        pushLog('ok', actor + ' 终审通过 → 选课已归档锁定');
      }
      render();
    });
    if (reject) reject.addEventListener('click', function () {
      if (finished !== false) return;
      finished = 'rejected';
      pushLog('no', NAMES[cur] + ' 已驳回 → 审批链即时终止');
      render();
    });
    if (reset) reset.addEventListener('click', function () {
      cur = 0; finished = false; logs = [];
      pushLog('wait', '退课申请已提交 → 等待升学指导初审');
      render();
    });

    pushLog('wait', '退课申请已提交 → 等待升学指导初审');
    render();
  }

  /* ==========================================================
     12. 官方产出物版式预览弹窗
     ========================================================== */
  function initDocModal() {
    var modal = $('#docModal');
    if (!modal) return;
    var titleEl = $('#docModalTitle'), extEl = $('#docModalExt'),
        bodyEl = $('#docModalBody'), byEl = $('#docModalBy');
    var lastTrigger = null;

    var SPECS = {
      transcript: {
        ext: 'PDF', title: '官方成绩单 · 中英双语版式示意', by: '生成角色：升学指导 / 管理员',
        html:
          '<div class="specimen">' +
            '<div class="specimen__hdr">' +
              '<div><h4>OFFICIAL ACADEMIC TRANSCRIPT / 官方学业成绩单</h4><small>Sirius International Curriculum High School · CEEB / Centre Code</small></div>' +
              '<span class="specimen__badge">AP / A-Level 3种版式</span>' +
            '</div>' +
            '<div class="specimen__meta">' +
              '<div><span>Student Name</span><b>LI, Ming (李明)</b></div>' +
              '<div><span>Program</span><b>AP Track · 3-Year</b></div>' +
              '<div><span>Cumulative GPA</span><b>4.67 (W) / 3.67 (UW)</b></div>' +
            '</div>' +
            '<table class="specimen__tbl">' +
              '<thead><tr><th>Course Code</th><th>Course Title</th><th>Type</th><th>Credit</th><th>Grade</th></tr></thead>' +
              '<tbody>' +
                '<tr><td>AP CALC AB</td><td>AP Calculus AB</td><td>AP</td><td>1.0</td><td><b>A</b></td></tr>' +
                '<tr><td>PHY 11</td><td>Physics</td><td>Regular</td><td>1.0</td><td><b>A-</b></td></tr>' +
                '<tr><td>ENG 11</td><td>English Literature</td><td>Regular</td><td>1.0</td><td><b>B+</b></td></tr>' +
                '<tr><td>HIST 11</td><td>World History</td><td>Regular</td><td>0.5</td><td><b>A</b></td></tr>' +
              '</tbody>' +
            '</table>' +
            '<div class="specimen__sign"><span>Registrar / Academic Counselor Signature: ________________</span><span class="specimen__stamp">OFFICIAL SEAL</span></div>' +
          '</div>'
      },
      predicted: {
        ext: 'PDF', title: '官方预估成绩单 · 三表合集版式示意', by: '生成角色：升学指导 / 管理员',
        html:
          '<div class="specimen">' +
            '<div class="specimen__hdr">' +
              '<div><h4>OFFICIAL PREDICTED GRADES STATEMENT</h4><small>Centre No. 92408 · Candidate No. 0412 · UCI: 924080260412X</small></div>' +
              '<span class="specimen__badge">全科锁定后生成</span>' +
            '</div>' +
            '<table class="specimen__tbl">' +
              '<thead><tr><th>Subject (Predicted A2)</th><th>Board</th><th>Predicted Grade</th><th>Status</th></tr></thead>' +
              '<tbody>' +
                '<tr><td>Mathematics (IAL)</td><td>Edexcel</td><td><b>A*</b></td><td>Locked</td></tr>' +
                '<tr><td>Further Mathematics (IAL)</td><td>Edexcel</td><td><b>A*</b></td><td>Locked</td></tr>' +
                '<tr><td>Physics (IAL)</td><td>Edexcel</td><td><b>A</b></td><td>Locked</td></tr>' +
              '</tbody>' +
            '</table>' +
            '<p style="font-size:11.5px;color:#475569">同步自动附带：表二「已结算 A2 科目」与表三「仅结算 AS 科目」完整合分明细。</p>' +
            '<div class="specimen__sign"><span>Head of Center / Counselor Sign: ________________</span><span class="specimen__stamp">CENTRE VERIFIED</span></div>' +
          '</div>'
      },
      recommendation: {
        ext: 'PDF', title: '推荐信 · 官方信头自动排版示意', by: '生成角色：任课老师 / 升学指导',
        html:
          '<div class="specimen">' +
            '<div class="specimen__hdr">' +
              '<div><h4>LETTER OF RECOMMENDATION</h4><small>School Official Letterhead · Auto-Paginated Formal Layout</small></div>' +
              '<span class="specimen__badge">定稿锁定导出</span>' +
            '</div>' +
            '<p style="margin-bottom:10px;color:#334155"><b>To the Admissions Committee,</b></p>' +
            '<p style="margin-bottom:10px;color:#334155">It is my distinct pleasure to recommend Ming Li for admission to your undergraduate program. Throughout AP Calculus AB and our independent research seminar, Ming demonstrated uncommon analytical clarity...</p>' +
            '<p style="color:#64748B;font-size:12px">撰写过程中老师可于右侧折叠查阅该生已锁定的 Bragsheet 素材，经升学指导双向批注与定稿后，一键导出含官方信头与签字区的正式 PDF。</p>' +
            '<div class="specimen__sign"><span>Sincerely, Dr. Chen · Mathematics Dept.</span><span class="specimen__stamp">FINALIZED</span></div>' +
          '</div>'
      },
      bragsheet: {
        ext: 'PDF', title: 'Bragsheet 个人素材表 · A4 表格示意', by: '生成角色：升学指导 / 推荐人老师',
        html:
          '<div class="specimen">' +
            '<div class="specimen__hdr">' +
              '<div><h4>STUDENT BRAGSHEET · 升学个人素材表</h4><small>G11 锁定版本 v3 · 已自动触发推荐信邀请</small></div>' +
              '<span class="specimen__badge">A4 中文排版支持</span>' +
            '</div>' +
            '<table class="specimen__tbl">' +
              '<thead><tr><th style="width:28%">题目模块</th><th>学生定稿内容摘要</th></tr></thead>' +
              '<tbody>' +
                '<tr><td><b>Q1 学术兴趣与探索</b></td><td>围绕应用数学与物理建模完成两项校内课题，在 AMC / Euclid 竞赛中取得前 5% 成绩。</td></tr>' +
                '<tr><td><b>Q2 领导力与社群贡献</b></td><td>创立校内 STEM 互助社，累计组织 16 期朋辈答疑并完成 82 小时志愿服务。</td></tr>' +
                '<tr><td><b>Q3 个人特质关键词</b></td><td>结构化思考 · 抗压自驱 · 乐于协作（附升学指导逐题批注留痕）。</td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>'
      },
      'users-xlsx': {
        ext: 'XLSX', title: '用户批量导入模板 · 逐行校验示意', by: '生成角色：管理员',
        html:
          '<div class="specimen">' +
            '<div class="specimen__hdr">' +
              '<div><h4>USERS_BATCH_IMPORT.XLSX</h4><small>按角色自动区分列结构 · 导入成功自动发送 24h 激活邮件</small></div>' +
              '<span class="specimen__badge">逐行校验回执</span>' +
            '</div>' +
            '<table class="specimen__tbl">' +
              '<thead><tr><th>Row</th><th>Role</th><th>Full Name</th><th>Auto Username</th><th>Validation</th></tr></thead>' +
              '<tbody>' +
                '<tr><td>2</td><td>Student (G10)</td><td>Li Ming</td><td>lming</td><td style="color:#059669"><b>✓ 通过 · 已发激活信</b></td></tr>' +
                '<tr><td>3</td><td>Teacher</td><td>Chen Wei</td><td>cwei</td><td style="color:#059669"><b>✓ 通过 · 已发激活信</b></td></tr>' +
                '<tr><td>4</td><td>Student (G11)</td><td>Zhang Yu</td><td>zyu</td><td style="color:#DC2626"><b>✕ 邮箱格式异常（返回原因）</b></td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>'
      },
      'candidate-xlsx': {
        ext: 'XLSX', title: '考生凭证导入模板 · 唯一性校验示意', by: '生成角色：升学指导 / 管理员',
        html:
          '<div class="specimen">' +
            '<div class="specimen__hdr">' +
              '<div><h4>CANDIDATE_RECORDS.XLSX</h4><small>用户名 / 4位考生号 / 13位 UCI 强规则校验</small></div>' +
              '<span class="specimen__badge">唯一性防冲突</span>' +
            '</div>' +
            '<table class="specimen__tbl">' +
              '<thead><tr><th>Username</th><th>Candidate No. (4位)</th><th>UCI (13位)</th><th>Status</th></tr></thead>' +
              '<tbody>' +
                '<tr><td>lming</td><td>0412</td><td>924080260412X</td><td style="color:#059669"><b>✓ 唯一且格式有效</b></td></tr>' +
                '<tr><td>zwang</td><td>0413</td><td>924080260413A</td><td style="color:#059669"><b>✓ 唯一且格式有效</b></td></tr>' +
              '</tbody>' +
            '</table>' +
          '</div>'
      }
    };

    function open(key, trigger) {
      var spec = SPECS[key];
      if (!spec) return;
      lastTrigger = trigger || null;
      if (extEl) extEl.textContent = spec.ext;
      if (titleEl) titleEl.textContent = spec.title;
      if (byEl) byEl.textContent = spec.by;
      if (bodyEl) bodyEl.innerHTML = spec.html;
      modal.removeAttribute('hidden');
      document.body.classList.add('modal-open');
      var closeBtn = modal.querySelector('.modal__close');
      if (closeBtn) closeBtn.focus();
    }

    function close() {
      if (modal.hasAttribute('hidden')) return;
      modal.setAttribute('hidden', '');
      document.body.classList.remove('modal-open');
      if (lastTrigger) lastTrigger.focus();
    }

    $$('.outputs .file[data-doc]').forEach(function (card) {
      var key = card.getAttribute('data-doc');
      card.addEventListener('click', function () { open(key, card); });
      card.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(key, card); }
      });
    });

    $$('[data-close]', modal).forEach(function (el) {
      el.addEventListener('click', close);
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') close();
    });
  }

  /* ==========================================================
     13. 统一滚动编排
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

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { Chain.refresh(); onScroll(); });
    }
    window.addEventListener('load', function () { Chain.refresh(); onScroll(); });
  }

  /* ==========================================================
     Boot
     ========================================================== */
  function boot() {
    initSpotlightAndTilt();
    initRoles();
    initGpa();
    initCashin();
    initPublish();
    initApproval();
    initDocModal();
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
