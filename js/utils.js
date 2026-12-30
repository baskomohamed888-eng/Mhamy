/* Utilities: escaping, local date math, Arabic NLP parser, markdown-lite, audio, confetti, CSV */
(function (global) {
  'use strict';

  const AR_LOCALE = 'ar-EG-u-nu-latn';

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  /* Local Date helpers (avoid UTC shift from toISOString) */
  function toDateKey(date) {
    const d = date instanceof Date ? date : new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function fromDateKey(key) {
    if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d, 0, 0, 0, 0);
  }

  function todayKey() {
    return toDateKey(new Date());
  }

  function addDays(key, days) {
    const d = fromDateKey(key) || new Date();
    d.setDate(d.getDate() + days);
    return toDateKey(d);
  }

  function addMonths(key, months) {
    const d = fromDateKey(key) || new Date();
    const targetDay = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + months);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(targetDay, lastDay));
    return toDateKey(d);
  }

  function addYears(key, years) {
    const d = fromDateKey(key) || new Date();
    d.setFullYear(d.getFullYear() + years);
    return toDateKey(d);
  }

  function diffDays(keyA, keyB) {
    const a = fromDateKey(keyA);
    const b = fromDateKey(keyB);
    if (!a || !b) return 0;
    return Math.round((a.getTime() - b.getTime()) / 86400000);
  }

  function formatDateAr(key, opts) {
    const d = fromDateKey(key);
    if (!d) return '';
    try {
      return new Intl.DateTimeFormat(AR_LOCALE, opts || { day: 'numeric', month: 'short' }).format(d);
    } catch {
      return key;
    }
  }

  function formatMonthYearAr(year, monthIndex) {
    const d = new Date(year, monthIndex, 1);
    try {
      return new Intl.DateTimeFormat(AR_LOCALE, { month: 'long', year: 'numeric' }).format(d);
    } catch {
      return `${year}-${monthIndex + 1}`;
    }
  }

  function formatRelativeDate(key) {
    if (!key) return '';
    const diff = diffDays(key, todayKey());
    if (diff === 0) return 'اليوم';
    if (diff === 1) return 'غداً';
    if (diff === 2) return 'بعد غد';
    if (diff === -1) return 'أمس';
    if (diff < -1) return `متأخر ${Math.abs(diff)} يوم`;
    if (diff <= 6) {
      return formatDateAr(key, { weekday: 'long' });
    }
    return formatDateAr(key, { day: 'numeric', month: 'short' });
  }

  function formatTimeAr(hhmm) {
    if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return '';
    const [h, m] = hhmm.split(':').map(Number);
    const suffix = h >= 12 ? 'م' : 'ص';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}س ${m}د`;
    if (m > 0) return `${m}د ${r > 0 ? r + 'ث' : ''}`.trim();
    return `${r}ث`;
  }

  function formatDateTimeShort(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat(AR_LOCALE, {
        day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'
      }).format(d);
    } catch {
      return iso;
    }
  }

  /* Priority metadata: internal 4=P1(urgent) .. 1=P4(low), 0=none */
  const PRIORITY_META = {
    4: { level: 4, code: 'P1', label: 'عاجلة', color: 'var(--p1)', cls: 'p-4' },
    3: { level: 3, code: 'P2', label: 'عالية', color: 'var(--p2)', cls: 'p-3' },
    2: { level: 2, code: 'P3', label: 'متوسطة', color: 'var(--p3)', cls: 'p-2' },
    1: { level: 1, code: 'P4', label: 'منخفضة', color: 'var(--p4)', cls: 'p-1' },
    0: { level: 0, code: '', label: 'بدون', color: 'var(--text-faint)', cls: 'p-0' }
  };

  const STATUS_META = {
    'todo': { id: 'todo', label: 'قيد الانتظار', color: '#64748b' },
    'in-progress': { id: 'in-progress', label: 'جاري التنفيذ', color: '#3b82f6' },
    'done': { id: 'done', label: 'مكتملة', color: '#10b981' }
  };

  const RECURRENCE_META = {
    'none': 'بدون تكرار',
    'daily': 'يومياً',
    'weekly': 'أسبوعياً',
    'monthly': 'شهرياً',
    'yearly': 'سنوياً',
    'custom': 'مخصص'
  };

  function normalizeArabicDigits(str) {
    return String(str || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  }

  function normalizeAr(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ً|ٌ|ٍ|َ|ُ|ِ|ّ|ْ/g, '');
  }

  /* Safe Markdown-lite renderer */
  function renderMarkdownLite(raw) {
    if (!raw) return '';
    let s = escapeHtml(raw);
    // Inline code
    s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    // Bold & italic
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    // Safe links [text](url)
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, text, url) => {
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>`;
    });
    // Bare URLs (avoid matching inside href="...")
    s = s.replace(/(^|[\s>])(https?:\/\/[^\s<]+)/g, (m, pre, url) => {
      return `${pre}<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
    });
    // Bullet lines
    const lines = s.split('\n');
    const out = [];
    let inList = false;
    for (const line of lines) {
      const m = line.match(/^\s*[-*•]\s+(.+)/);
      if (m) {
        if (!inList) { out.push('<ul>'); inList = true; }
        out.push(`<li>${m[1]}</li>`);
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(line === '' ? '<br>' : `<div>${line}</div>`);
      }
    }
    if (inList) out.push('</ul>');
    return out.join('');
  }

  /* Natural-language Quick Add Parser (Arabic + English) */
  const WEEKDAYS = [
    { day: 0, words: ['الاحد', 'احد', 'sunday', 'sun'] },
    { day: 1, words: ['الاثنين', 'اثنين', 'monday', 'mon'] },
    { day: 2, words: ['الثلاثاء', 'ثلاثاء', 'tuesday', 'tue'] },
    { day: 3, words: ['الاربعاء', 'اربعاء', 'wednesday', 'wed'] },
    { day: 4, words: ['الخميس', 'خميس', 'thursday', 'thu'] },
    { day: 5, words: ['الجمعه', 'جمعه', 'friday', 'fri'] },
    { day: 6, words: ['السبت', 'سبت', 'saturday', 'sat'] }
  ];

  function parseQuickInput(rawInput, projects = []) {
    let text = normalizeArabicDigits(String(rawInput || '')).trim();
    const tags = [];
    let priority = 0;
    let projectId = null;
    let matchedProjectName = '';
    let dueDate = null;
    let dueTime = '';
    let recurrence = 'none';
    let customIntervalDays = 2;

    if (!text) {
      return { title: '', tags, projectId, matchedProjectName, priority, dueDate, dueTime, recurrence, customIntervalDays, chips: [] };
    }

    // 1. Tags: #word
    text = text.replace(/(^|\s)#([^\s#@!]+)/g, (m, pre, tag) => {
      const clean = tag.trim();
      if (clean && !tags.includes(clean)) tags.push(clean);
      return pre;
    });

    // 2. Projects: @name
    text = text.replace(/(^|\s)@([^\s#@!]+)/g, (m, pre, projToken) => {
      const nTok = normalizeAr(projToken);
      const found = projects.find((p) => {
        const np = normalizeAr(p.name);
        return np === nTok || np.replace(/\s+/g, '') === nTok || np.includes(nTok);
      });
      if (found) {
        projectId = found.id;
        matchedProjectName = found.name;
        return pre;
      }
      return m;
    });

    // 3. Priority: !1 .. !4 (or p1..p4 standalone)
    text = text.replace(/(^|\s)(!([1-4])|[pP]([1-4]))(?=\s|$)/g, (m, pre, _all, bang, pNum) => {
      const n = Number(bang || pNum);
      // !1 -> level 4 (P1 urgent), !4 -> level 1 (P4 low)
      priority = 5 - n;
      return pre;
    });

    // 4. Recurrence phrases
    const recRules = [
      { re: /(^|\s)كل\s+(\d+)\s+(?:ايام|أيام|يوم)(?=\s|$)/i, fn: (m) => { recurrence = 'custom'; customIntervalDays = Math.max(1, Number(m[2])); } },
      { re: /(^|\s)(?:كل\s+يوم|يوميا|يومياً|daily)(?=\s|$)/i, fn: () => { recurrence = 'daily'; } },
      { re: /(^|\s)(?:كل\s+(?:اسبوع|أسبوع)|اسبوعيا|أسبوعياً|weekly)(?=\s|$)/i, fn: () => { recurrence = 'weekly'; } },
      { re: /(^|\s)(?:كل\s+شهر|شهريا|شهرياً|monthly)(?=\s|$)/i, fn: () => { recurrence = 'monthly'; } },
      { re: /(^|\s)(?:كل\s+(?:سنه|سنة)|سنويا|سنوياً|yearly)(?=\s|$)/i, fn: () => { recurrence = 'yearly'; } }
    ];
    for (const r of recRules) {
      const match = text.match(r.re);
      if (match) {
        r.fn(match);
        text = text.replace(r.re, '$1');
        break;
      }
    }

    // 5. Explicit ISO date YYYY-MM-DD
    text = text.replace(/(^|\s)(\d{4}-\d{2}-\d{2})(?=\s|$)/, (m, pre, iso) => {
      if (fromDateKey(iso)) {
        dueDate = iso;
        return pre;
      }
      return m;
    });

    // 6. Relative Arabic / English dates
    const tKey = todayKey();
    if (!dueDate) {
      const relRules = [
        { re: /(^|\s)(?:بعد\s+غد[اً]?|بعد\s+بكر[ةه]|day\s+after\s+tomorrow)(?=\s|$)/i, offset: 2 },
        { re: /(^|\s)(?:ال(?:أ|ا)سبوع\s+القادم|ال(?:أ|ا)سبوع\s+الجاي|next\s+week)(?=\s|$)/i, offset: 7 },
        { re: /(^|\s)(?:الشهر\s+القادم|next\s+month)(?=\s|$)/i, fn: () => addMonths(tKey, 1) },
        { re: /(^|\s)(?:غد(?:ا|اً)?|بكر[ةه]|tomorrow)(?=\s|$)/i, offset: 1 },
        { re: /(^|\s)(?:اليوم|today)(?=\s|$)/i, offset: 0 }
      ];
      for (const r of relRules) {
        if (r.re.test(text)) {
          dueDate = r.fn ? r.fn() : addDays(tKey, r.offset);
          text = text.replace(r.re, '$1');
          break;
        }
      }
    }

    // 7. Weekday names
    if (!dueDate) {
      const tokens = text.split(/\s+/);
      const todayDow = new Date().getDay();
      for (let i = 0; i < tokens.length; i++) {
        const norm = normalizeAr(tokens[i]);
        const wd = WEEKDAYS.find((w) => w.words.includes(norm));
        if (wd) {
          let delta = (wd.day - todayDow + 7) % 7;
          if (delta === 0) delta = 7;
          dueDate = addDays(tKey, delta);
          tokens.splice(i, 1);
          // Also remove optional "يوم" right before weekday
          if (i > 0 && normalizeAr(tokens[i - 1]) === 'يوم') {
            tokens.splice(i - 1, 1);
          }
          text = tokens.join(' ');
          break;
        }
      }
    }

    // 8. Time parsing: 5م / 5:30م / 5 مساء / 9ص / 9 صباحا / 17:00 / 5pm / 9:30 am
    const timeRegex = /(^|\s)(?:الساعة\s+)?(\d{1,2})(?::(\d{2}))?\s*(م|ص|مساءً|مساء|صباحا|صباحاً|pm|am)?(?=\s|$)/i;
    const parts = [];
    const tokensTime = text.split(/\s+/);
    // Match 2-token and 1-token forms carefully
    let timeMatched = false;
    text = text.replace(/(^|\s)(?:الساع[ةه]\s+)?(\d{1,2})(?::(\d{2}))?\s*(مساءً|مساء|صباحاً|صباحا|pm|am|م|ص)(?=\s|$)/i, (m, pre, hh, mm, mer) => {
      let h = Number(hh);
      const min = mm ? Number(mm) : 0;
      if (h < 1 || h > 23 || min > 59) return m;
      const lower = mer.toLowerCase();
      const isPm = lower === 'م' || lower.startsWith('مساء') || lower === 'pm';
      const isAm = lower === 'ص' || lower.startsWith('صباح') || lower === 'am';
      if (isPm && h < 12) h += 12;
      if (isAm && h === 12) h = 0;
      dueTime = `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
      timeMatched = true;
      return pre;
    });
    if (!timeMatched) {
      text = text.replace(/(^|\s)([01]?\d|2[0-3]):([0-5]\d)(?=\s|$)/, (m, pre, hh, mm) => {
        dueTime = `${String(Number(hh)).padStart(2, '0')}:${mm}`;
        timeMatched = true;
        return pre;
      });
    }
    void timeRegex; void parts; void tokensTime;

    const title = text.replace(/\s{2,}/g, ' ').trim();

    // Build preview chips
    const chips = [];
    if (dueDate) chips.push({ type: 'accent', text: `📅 ${formatRelativeDate(dueDate)}${dueTime ? ' ' + formatTimeAr(dueTime) : ''}` });
    else if (dueTime) chips.push({ type: 'accent', text: `⏰ ${formatTimeAr(dueTime)}` });
    if (priority > 0) {
      const pm = PRIORITY_META[priority];
      chips.push({ type: `p${5 - priority}`, text: `🚩 ${pm.code} ${pm.label}` });
    }
    if (matchedProjectName) chips.push({ type: 'default', text: `📁 ${matchedProjectName}` });
    if (recurrence !== 'none') {
      const recText = recurrence === 'custom' ? `كل ${customIntervalDays} يوم` : RECURRENCE_META[recurrence];
      chips.push({ type: 'default', text: `🔁 ${recText}` });
    }
    for (const t of tags) {
      chips.push({ type: 'default', text: `#${t}` });
    }

    return { title, tags, projectId, matchedProjectName, priority, dueDate, dueTime, recurrence, customIntervalDays, chips };
  }

  /* WebAudio Beep */
  function playBeep(freq = 660, duration = 0.22, volume = 0.14) {
    try {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
      setTimeout(() => { try { ctx.close(); } catch {} }, (duration + 0.1) * 1000);
    } catch {}
  }

  /* Lightweight Confetti Burst */
  let confettiAnim = null;
  let confettiParticles = [];

  function launchConfetti(originX, originY) {
    const canvas = document.getElementById('confettiCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const colors = ['#6366f1', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6'];
    const cx = originX != null ? originX : window.innerWidth / 2;
    const cy = originY != null ? originY : window.innerHeight * 0.4;

    for (let i = 0; i < 36; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 5.5;
      confettiParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 3.2,
        size: 5 + Math.random() * 5,
        color: colors[Math.floor(Math.random() * colors.length)],
        rot: Math.random() * 360,
        vrot: (Math.random() - 0.5) * 14,
        life: 1
      });
    }

    if (confettiAnim) return;
    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      confettiParticles = confettiParticles.filter((p) => p.life > 0.02);
      for (const p of confettiParticles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.16;
        p.rot += p.vrot;
        p.life -= 0.022;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size * 0.55);
        ctx.restore();
      }
      if (confettiParticles.length > 0) {
        confettiAnim = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        confettiAnim = null;
      }
    }
    confettiAnim = requestAnimationFrame(tick);
  }

  /* Download & CSV helpers */
  function downloadText(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function csvCell(val) {
    const s = String(val == null ? '' : val).replace(/"/g, '""');
    return `"${s}"`;
  }

  function tasksToCsv(tasks, projects) {
    const projMap = new Map(projects.map((p) => [p.id, p.name]));
    const headers = ['العنوان', 'الحالة', 'الأولوية', 'المشروع', 'الوسوم', 'تاريخ الاستحقاق', 'الوقت', 'التكرار', 'المهام الفرعية', 'الوقت المستغرق (دقيقة)', 'مثبتة', 'مؤرشفة', 'ملاحظات'];
    const rows = [headers.map(csvCell).join(',')];
    for (const t of tasks) {
      const doneSub = (t.subtasks || []).filter((s) => s.done).length;
      const totalSub = (t.subtasks || []).length;
      rows.push([
        t.title,
        STATUS_META[t.status]?.label || t.status,
        PRIORITY_META[t.priority]?.code || 'بدون',
        projMap.get(t.projectId) || '',
        (t.tags || []).join(' '),
        t.dueDate || '',
        t.dueTime || '',
        RECURRENCE_META[t.recurrence] || '',
        totalSub ? `${doneSub}/${totalSub}` : '',
        Math.round((t.timeSpentSec || 0) / 60),
        t.pinned ? 'نعم' : 'لا',
        t.archived ? 'نعم' : 'لا',
        t.notes || ''
      ].map(csvCell).join(','));
    }
    return '\uFEFF' + rows.join('\r\n');
  }

  global.TodoUtils = {
    AR_LOCALE,
    escapeHtml,
    uid,
    clone,
    toDateKey,
    fromDateKey,
    todayKey,
    addDays,
    addMonths,
    addYears,
    diffDays,
    formatDateAr,
    formatMonthYearAr,
    formatRelativeDate,
    formatTimeAr,
    formatDuration,
    formatDateTimeShort,
    PRIORITY_META,
    STATUS_META,
    RECURRENCE_META,
    parseQuickInput,
    renderMarkdownLite,
    normalizeAr,
    playBeep,
    launchConfetti,
    downloadText,
    tasksToCsv
  };
})(window);
