/* Rendering module: Sidebar, List, Kanban, Calendar, Eisenhower Matrix, Stats SVG Charts, Detail Panel */
(function (global) {
  'use strict';

  const U = global.TodoUtils;
  const esc = U.escapeHtml;

  const SMART_LISTS = [
    { id: 'today', label: 'اليوم', icon: '☀️' },
    { id: 'upcoming', label: 'القادم (7 أيام)', icon: '📆' },
    { id: 'overdue', label: 'المتأخرة', icon: '⚠️', isOverdue: true },
    { id: 'pinned', label: 'المثبتة / المهمة', icon: '⭐' },
    { id: 'all', label: 'كل المهام', icon: '📥' },
    { id: 'done', label: 'المكتملة', icon: '✅' },
    { id: 'archive', label: 'الأرشيف', icon: '🗄️' }
  ];

  function renderSidebar(store, ui) {
    const counts = store.getCounts();

    // Smart lists
    const smartNav = document.getElementById('smartListsNav');
    if (smartNav) {
      smartNav.innerHTML = `<div class="nav-list">${SMART_LISTS.map((item) => {
        const active = ui.navType === 'smart' && ui.navId === item.id;
        const c = counts[item.id] || 0;
        const badgeCls = item.isOverdue && c > 0 ? 'nav-count overdue' : 'nav-count';
        return `<button class="nav-item ${active ? 'active' : ''}" data-nav-type="smart" data-nav-id="${item.id}" aria-current="${active ? 'page' : 'false'}">
          <span class="nav-icon" aria-hidden="true">${item.icon}</span>
          <span class="nav-label">${esc(item.label)}</span>
          ${c > 0 ? `<span class="${badgeCls}">${c}</span>` : ''}
        </button>`;
      }).join('')}</div>`;
    }

    const quranBtn = document.getElementById('openQuranNavBtn');
    if (quranBtn) {
      const qActive = ui.navType === 'quran';
      quranBtn.classList.toggle('active', qActive);
      quranBtn.setAttribute('aria-current', qActive ? 'page' : 'false');
    }

    // Projects
    const projEl = document.getElementById('projectsList');
    if (projEl) {
      if (!store.state.projects.length) {
        projEl.innerHTML = `<div style="padding:6px 10px;font-size:12px;color:var(--text-faint)">لا توجد مشاريع بعد</div>`;
      } else {
        projEl.innerHTML = store.state.projects.map((p) => {
          const active = ui.navType === 'project' && ui.navId === p.id;
          const c = counts.byProject[p.id] || 0;
          return `<div class="nav-item ${active ? 'active' : ''}" role="button" tabindex="0" data-nav-type="project" data-nav-id="${esc(p.id)}">
            <span class="project-dot" style="background:${esc(p.color)}"></span>
            <span class="nav-icon" aria-hidden="true">${esc(p.icon || '📁')}</span>
            <span class="nav-label">${esc(p.name)}</span>
            <span class="nav-count ${c >= 0 ? 'project-count-hide' : ''}">${c}</span>
            <span class="nav-item-actions">
              <button class="icon-btn icon-btn-xs" data-action="edit-project" data-id="${esc(p.id)}" title="تعديل المشروع" aria-label="تعديل المشروع">✏️</button>
              <button class="icon-btn icon-btn-xs" data-action="delete-project" data-id="${esc(p.id)}" title="حذف المشروع" aria-label="حذف المشروع">🗑️</button>
            </span>
          </div>`;
        }).join('');
      }
    }

    // Tags
    const tagsEl = document.getElementById('tagsList');
    if (tagsEl) {
      const tags = store.getAllTagNames();
      if (!tags.length) {
        tagsEl.innerHTML = `<span style="font-size:12px;color:var(--text-faint);padding:2px 4px">استخدم #وسم عند الإضافة</span>`;
      } else {
        tagsEl.innerHTML = tags.map((t) => {
          const active = ui.navType === 'tag' && ui.navId === t.name;
          return `<button class="tag-chip-nav ${active ? 'active' : ''}" data-nav-type="tag" data-nav-id="${esc(t.name)}">
            <span>#${esc(t.name)}</span>
            <span style="opacity:.7">${t.count}</span>
          </button>`;
        }).join('');
      }
    }
  }

  function getPageHeading(store, ui) {
    if (ui.navType === 'quran') {
      return { title: '📖 متابعة القرآن الكريم', sub: 'الحفظ والمراجعة والقراءة — منفصل عن المهام اليومية' };
    }
    if (ui.navType === 'smart') {
      const item = SMART_LISTS.find((s) => s.id === ui.navId) || SMART_LISTS[0];
      return { title: `${item.icon} ${item.label}`, sub: U.formatDateAr(U.todayKey(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) };
    }
    if (ui.navType === 'project') {
      const p = store.getProject(ui.navId);
      return p ? { title: `${p.icon || '📁'} ${p.name}`, sub: 'مهام المشروع' } : { title: 'مشروع', sub: '' };
    }
    if (ui.navType === 'tag') {
      return { title: `#${ui.navId}`, sub: 'مهام مرتبطة بالوسم' };
    }
    return { title: 'المهام', sub: '' };
  }

  function renderTaskCard(task, store, ui, opts = {}) {
    const project = task.projectId ? store.getProject(task.projectId) : null;
    const isDone = task.status === 'done';
    const isSelected = ui.selectedTaskId === task.id;
    const isFocused = ui.focusedTaskId === task.id;
    const isCheckedBulk = ui.bulkIds.has(task.id);
    const today = U.todayKey();
    const isOverdue = !isDone && task.dueDate && task.dueDate < today;
    const isToday = !isDone && task.dueDate === today;
    const pm = U.PRIORITY_META[task.priority] || U.PRIORITY_META[0];
    const subtasks = task.subtasks || [];
    const doneSub = subtasks.filter((s) => s.done).length;
    const subPct = subtasks.length ? Math.round((doneSub / subtasks.length) * 100) : 0;

    const meta = [];
    if (task.dueDate) {
      const cls = isOverdue ? 'overdue' : (isToday ? 'today' : '');
      const timeStr = task.dueTime ? ` · ${U.formatTimeAr(task.dueTime)}` : '';
      meta.push(`<span class="meta-pill ${cls}">📅 ${esc(U.formatRelativeDate(task.dueDate))}${esc(timeStr)}</span>`);
    } else if (task.dueTime) {
      meta.push(`<span class="meta-pill">⏰ ${esc(U.formatTimeAr(task.dueTime))}</span>`);
    }
    if (task.priority > 0) {
      meta.push(`<span class="meta-pill ${pm.cls}">${esc(pm.code)} ${esc(pm.label)}</span>`);
    }
    if (task.status === 'in-progress') {
      meta.push(`<span class="meta-pill" style="color:var(--info);background:color-mix(in srgb,var(--info) 12%,transparent)">⏳ جاري التنفيذ</span>`);
    }
    if (project) {
      meta.push(`<span class="meta-pill"><span class="project-dot" style="background:${esc(project.color)};width:7px;height:7px"></span>${esc(project.name)}</span>`);
    }
    if (task.recurrence && task.recurrence !== 'none') {
      const rl = task.recurrence === 'custom' ? `كل ${task.customIntervalDays}ي` : U.RECURRENCE_META[task.recurrence];
      meta.push(`<span class="meta-pill" title="مهمة متكررة">🔁 ${esc(rl)}</span>`);
    }
    if (task.reminder) {
      meta.push(`<span class="meta-pill" title="تذكير: ${esc(task.reminder)}">🔔</span>`);
    }
    if (subtasks.length) {
      const isExpanded = ui.expandedTaskIds && ui.expandedTaskIds.has(task.id);
      meta.push(`<button type="button" class="subtask-toggle-btn ${isExpanded ? 'open' : ''}" data-action="toggle-subtasks" data-id="${esc(task.id)}" title="عرض/إخفاء المهام الفرعية">
        <span class="subtask-mini"><span>${doneSub}/${subtasks.length}</span><span class="subtask-mini-bar"><span style="width:${subPct}%"></span></span></span>
        <span class="chevron">▾</span>
      </button>`);
    } else if (!ui.bulkMode) {
      const isExpanded = ui.expandedTaskIds && ui.expandedTaskIds.has(task.id);
      meta.push(`<button type="button" class="subtask-toggle-btn ${isExpanded ? 'open' : ''}" data-action="toggle-subtasks" data-id="${esc(task.id)}" title="إضافة مهام فرعية">
        <span>+ فرعية</span>
        <span class="chevron">▾</span>
      </button>`);
    }
    if (task.timeSpentSec > 0) {
      meta.push(`<span class="meta-pill" title="الوقت المستغرق">⏱️ ${esc(U.formatDuration(task.timeSpentSec))}</span>`);
    }
    for (const tag of (task.tags || []).slice(0, 4)) {
      meta.push(`<span class="meta-tag">#${esc(tag)}</span>`);
    }

    const classes = [
      'task-card',
      task.priority > 0 ? `priority-${task.priority}` : '',
      isDone ? 'done' : '',
      isSelected ? 'selected' : '',
      isFocused ? 'focused' : ''
    ].filter(Boolean).join(' ');

    const draggable = opts.draggable !== false && !ui.bulkMode;
    const isExpanded = ui.expandedTaskIds && ui.expandedTaskIds.has(task.id);
    const customTint = (!task.priority && project && project.color) ? `style="--card-tint:${esc(project.color)}"` : '';

    return `<article class="${classes}" ${customTint} data-task-id="${esc(task.id)}" draggable="${draggable ? 'true' : 'false'}" tabindex="0" role="listitem">
      <div class="task-card-main">
        ${ui.bulkMode
          ? `<input type="checkbox" class="task-bulk-check" data-action="bulk-toggle" data-id="${esc(task.id)}" ${isCheckedBulk ? 'checked' : ''} aria-label="تحديد المهمة">`
          : `<span class="drag-handle" aria-hidden="true" title="اسحب لإعادة الترتيب">⋮⋮</span>
             <button type="button" class="task-check p${task.priority} ${isDone ? 'checked' : ''}" data-action="toggle-complete" data-id="${esc(task.id)}" aria-label="${isDone ? 'إعادة فتح المهمة' : 'إكمال المهمة'}">
               ${isDone ? '<svg viewBox="0 0 24 24" width="13" height="13"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}
             </button>`
        }
        <div class="task-body" data-action="select-task" data-id="${esc(task.id)}">
          <div class="task-title-row">
            <span class="task-title">${esc(task.title)}</span>
          </div>
          ${meta.length ? `<div class="task-meta">${meta.join('')}</div>` : ''}
        </div>
        ${ui.bulkMode ? '' : `<div class="task-actions">
          <button type="button" class="icon-btn icon-btn-xs pin-btn ${task.pinned ? 'pinned' : ''}" data-action="toggle-pin" data-id="${esc(task.id)}" title="${task.pinned ? 'إلغاء التثبيت' : 'تثبيت'}" aria-label="تثبيت">★</button>
          <button type="button" class="icon-btn icon-btn-xs" data-action="focus-task" data-id="${esc(task.id)}" title="بدء مؤقت بومودورو للمهمة" aria-label="تركيز">⏱</button>
          <button type="button" class="icon-btn icon-btn-xs" data-action="delete-task" data-id="${esc(task.id)}" title="حذف" aria-label="حذف">🗑</button>
        </div>`}
      </div>
      ${isExpanded ? `<div class="inline-subtasks" data-inline-subtasks="${esc(task.id)}">
        ${subtasks.map((st) => `<div class="inline-subtask-item ${st.done ? 'done' : ''}">
          <input type="checkbox" data-action="toggle-inline-subtask" data-task-id="${esc(task.id)}" data-sub-id="${esc(st.id)}" ${st.done ? 'checked' : ''} aria-label="${esc(st.title)}">
          <span>${esc(st.title)}</span>
          <button type="button" class="icon-btn icon-btn-xs" data-action="delete-inline-subtask" data-task-id="${esc(task.id)}" data-sub-id="${esc(st.id)}" aria-label="حذف المهمة الفرعية">✕</button>
        </div>`).join('')}
        <form class="inline-subtask-add" data-inline-subtask-form="${esc(task.id)}">
          <input type="text" placeholder="أضف مهمة فرعية..." autocomplete="off">
          <button type="submit" class="btn btn-primary btn-sm">إضافة</button>
        </form>
      </div>` : ''}
    </article>`;
  }

  function renderEmptyState(title, desc, emoji = '✨') {
    return `<div class="empty-state">
      <div class="empty-icon" aria-hidden="true">${emoji}</div>
      <h3>${esc(title)}</h3>
      <p>${esc(desc)}</p>
    </div>`;
  }

  function groupTasks(tasks, store, groupBy) {
    if (!groupBy || groupBy === 'none') return [{ key: 'all', title: '', dot: '', tasks }];
    const today = U.todayKey();
    const map = new Map();
    const ensure = (key, title, dot = '', order = 0) => {
      if (!map.has(key)) map.set(key, { key, title, dot, order, tasks: [] });
      return map.get(key);
    };

    for (const t of tasks) {
      if (groupBy === 'date') {
        if (!t.dueDate) ensure('none', 'بدون تاريخ', '#94a3b8', 5).tasks.push(t);
        else if (t.dueDate < today) ensure('overdue', 'متأخرة', 'var(--danger)', 0).tasks.push(t);
        else if (t.dueDate === today) ensure('today', 'اليوم', 'var(--success)', 1).tasks.push(t);
        else if (t.dueDate === U.addDays(today, 1)) ensure('tomorrow', 'غداً', 'var(--info)', 2).tasks.push(t);
        else if (t.dueDate <= U.addDays(today, 6)) ensure('week', 'هذا الأسبوع', 'var(--accent)', 3).tasks.push(t);
        else ensure('later', 'لاحقاً', '#64748b', 4).tasks.push(t);
      } else if (groupBy === 'project') {
        const p = t.projectId ? store.getProject(t.projectId) : null;
        if (p) ensure(p.id, `${p.icon || '📁'} ${p.name}`, p.color, 1).tasks.push(t);
        else ensure('__none__', 'بدون مشروع', '#94a3b8', 2).tasks.push(t);
      } else if (groupBy === 'priority') {
        const pm = U.PRIORITY_META[t.priority] || U.PRIORITY_META[0];
        const title = t.priority > 0 ? `${pm.code} - ${pm.label}` : 'بدون أولوية';
        ensure(`p${t.priority}`, title, pm.color, 5 - t.priority).tasks.push(t);
      } else if (groupBy === 'status') {
        const sm = U.STATUS_META[t.status] || U.STATUS_META.todo;
        const ord = { 'in-progress': 0, todo: 1, done: 2 }[sm.id] ?? 3;
        ensure(sm.id, sm.label, sm.color, ord).tasks.push(t);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.order - b.order);
  }

  function renderListView(tasks, store, ui) {
    if (!tasks.length) {
      const msg = ui.search
        ? ['لا توجد نتائج مطابقة', 'جرّب كلمات بحث أخرى أو امسح الفلاتر الحالية.', '🔍']
        : ['القائمة فارغة تماماً!', 'استخدم شريط الإضافة السريعة بالأعلى لإنشاء مهمة جديدة مع #وسم و @مشروع و !1 للأولوية.', '🎉'];
      return renderEmptyState(msg[0], msg[1], msg[2]);
    }

    const groups = groupTasks(tasks, store, store.state.settings.groupBy);
    return groups.map((g) => `
      <section class="task-group">
        ${g.title ? `<div class="task-group-header">
          ${g.dot ? `<span class="group-dot" style="background:${g.dot}"></span>` : ''}
          <span>${esc(g.title)}</span>
          <span class="badge">${g.tasks.length}</span>
        </div>` : ''}
        <div class="task-list" role="list">
          ${g.tasks.map((t) => renderTaskCard(t, store, ui, { draggable: store.state.settings.sortBy === 'manual' })).join('')}
        </div>
      </section>
    `).join('');
  }

  function renderKanbanView(tasks, store, ui) {
    const cols = [
      { id: 'todo', title: 'قيد الانتظار', dot: '#64748b' },
      { id: 'in-progress', title: 'جاري التنفيذ', dot: '#3b82f6' },
      { id: 'done', title: 'مكتملة', dot: '#10b981' }
    ];
    return `<div class="kanban-board">
      ${cols.map((c) => {
        const items = tasks.filter((t) => t.status === c.id);
        return `<section class="kanban-col" data-kanban-status="${c.id}">
          <div class="kanban-col-header">
            <div class="kanban-col-title">
              <span class="group-dot" style="background:${c.dot};width:10px;height:10px;border-radius:50%"></span>
              <span>${c.title}</span>
            </div>
            <span class="badge">${items.length}</span>
          </div>
          <div class="kanban-cards">
            ${items.length
              ? items.map((t) => renderTaskCard(t, store, ui, { draggable: true })).join('')
              : `<div style="text-align:center;color:var(--text-faint);font-size:12px;padding:24px 8px;border:1.5px dashed var(--border);border-radius:10px">اسحب مهمة إلى هنا</div>`}
          </div>
        </section>`;
      }).join('')}
    </div>`;
  }

  function renderCalendarView(tasks, store, ui) {
    const year = ui.calYear;
    const month = ui.calMonth;
    const today = U.todayKey();
    const first = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    // Week starts on Saturday (6)
    const startOffset = (first.getDay() + 1) % 7;

    const tasksByDate = new Map();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      if (!tasksByDate.has(t.dueDate)) tasksByDate.set(t.dueDate, []);
      tasksByDate.get(t.dueDate).push(t);
    }

    const weekdays = ['السبت', 'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
    const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
    const cells = [];

    for (let i = 0; i < totalCells; i++) {
      const dayNum = i - startOffset + 1;
      const cellDate = new Date(year, month, dayNum);
      const key = U.toDateKey(cellDate);
      const otherMonth = cellDate.getMonth() !== month;
      const isToday = key === today;
      const dayTasks = tasksByDate.get(key) || [];
      const shown = dayTasks.slice(0, 3);
      const extra = dayTasks.length - shown.length;

      cells.push(`<div class="cal-day ${otherMonth ? 'other-month' : ''} ${isToday ? 'today' : ''}" data-cal-date="${key}">
        <div class="cal-day-num">${cellDate.getDate()}</div>
        ${shown.map((t) => `<div class="cal-task p-${t.priority} ${t.status === 'done' ? 'done' : ''}" draggable="true" data-task-id="${esc(t.id)}" data-action="select-task" data-id="${esc(t.id)}" title="${esc(t.title)}">
          ${t.dueTime ? `${esc(t.dueTime)} ` : ''}${esc(t.title)}
        </div>`).join('')}
        ${extra > 0 ? `<div class="cal-more">+${extra} أخرى</div>` : ''}
      </div>`);
    }

    return `<div class="calendar-wrap">
      <div class="calendar-header">
        <h2>${esc(U.formatMonthYearAr(year, month))}</h2>
        <div class="calendar-nav">
          <button class="btn btn-ghost btn-sm" data-action="cal-prev" aria-label="الشهر السابق">‹ السابق</button>
          <button class="btn btn-ghost btn-sm" data-action="cal-today">اليوم</button>
          <button class="btn btn-ghost btn-sm" data-action="cal-next" aria-label="الشهر التالي">التالي ›</button>
        </div>
      </div>
      <div class="calendar-grid">
        ${weekdays.map((w) => `<div class="cal-weekday">${w}</div>`).join('')}
        ${cells.join('')}
      </div>
    </div>`;
  }

  function renderMatrixView(tasks, store, ui) {
    const today = U.todayKey();
    const soon = U.addDays(today, 2);
    const active = tasks.filter((t) => t.status !== 'done');
    const isUrgent = (t) => Boolean(t.dueDate && t.dueDate <= soon);
    const isImportant = (t) => t.priority >= 3 || t.pinned;

    const quads = [
      { id: 'q1', title: '🔥 عاجل وهام (افعل الآن)', desc: 'أولوية عالية/عاجلة وموعد قريب أو متأخر', items: active.filter((t) => isUrgent(t) && isImportant(t)) },
      { id: 'q2', title: '🎯 هام وغير عاجل (جدوِل)', desc: 'مهام استراتيجية ذات أولوية عالية', items: active.filter((t) => !isUrgent(t) && isImportant(t)) },
      { id: 'q3', title: '⚡ عاجل وغير هام (فوّض/أنجز سريعاً)', desc: 'موعد قريب وأولوية منخفضة أو متوسطة', items: active.filter((t) => isUrgent(t) && !isImportant(t)) },
      { id: 'q4', title: '🧊 غير عاجل وغير هام (لاحقاً)', desc: 'مهام مرنة يمكن تأجيلها أو إلغاؤها', items: active.filter((t) => !isUrgent(t) && !isImportant(t)) }
    ];

    return `<div class="matrix-grid">
      ${quads.map((q) => `<section class="matrix-quad ${q.id}" data-matrix-quad="${q.id}">
        <div class="matrix-head">
          <div>
            <h3>${q.title}</h3>
            <p>${q.desc}</p>
          </div>
          <span class="badge">${q.items.length}</span>
        </div>
        <div class="task-list">
          ${q.items.length
            ? q.items.map((t) => renderTaskCard(t, store, ui, { draggable: true })).join('')
            : `<div style="text-align:center;color:var(--text-faint);font-size:12px;padding:18px;border:1.5px dashed var(--border);border-radius:10px">اسحب مهمة إلى هذا الربع</div>`}
        </div>
      </section>`).join('')}
    </div>`;
  }

  function buildBarChartSvg(last14) {
    const maxVal = Math.max(3, ...last14.map((d) => d.count));
    const width = 560;
    const height = 210;
    const padL = 26, padR = 12, padT = 18, padB = 34;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;
    const step = innerW / last14.length;
    const barW = Math.min(26, step * 0.62);

    const gridLines = [0, 0.5, 1].map((f) => {
      const y = padT + innerH - f * innerH;
      const val = Math.round(maxVal * f);
      return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3 3"/>
        <text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="var(--text-faint)">${val}</text>`;
    }).join('');

    const bars = last14.map((d, i) => {
      const bh = (d.count / maxVal) * innerH;
      const x = padL + i * step + (step - barW) / 2;
      const y = padT + innerH - bh;
      return `<g>
        <title>${esc(d.label)}: ${d.count} مهام مكتملة</title>
        <rect x="${x}" y="${y}" width="${barW}" height="${Math.max(2, bh)}" rx="4" fill="var(--accent)" opacity="${d.count > 0 ? '0.92' : '0.18'}"/>
        ${d.count > 0 ? `<text x="${x + barW / 2}" y="${y - 5}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--text)">${d.count}</text>` : ''}
        ${i % 2 === 0 || i === last14.length - 1 ? `<text x="${x + barW / 2}" y="${height - 10}" text-anchor="middle" font-size="9.5" fill="var(--text-faint)">${esc(d.label)}</text>` : ''}
      </g>`;
    }).join('');

    return `<svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block;direction:ltr">${gridLines}${bars}</svg>`;
  }

  function buildDonutSvg(priorityDist) {
    const total = priorityDist.reduce((s, d) => s + d.count, 0);
    const r = 56, cx = 75, cy = 75, stroke = 20;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    if (!total) {
      return `<svg viewBox="0 0 150 150" width="150" height="150">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="${stroke}"/>
        <text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="var(--text-faint)">0</text>
      </svg>`;
    }

    const slices = priorityDist.filter((d) => d.count > 0).map((d) => {
      const len = (d.count / total) * circ;
      const el = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${d.color}" stroke-width="${stroke}" stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="${-offset}" transform="rotate(-90 ${cx} ${cy})"><title>${esc(d.label)}: ${d.count}</title></circle>`;
      offset += len;
      return el;
    }).join('');

    return `<svg viewBox="0 0 150 150" width="150" height="150">
      ${slices}
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-size="22" font-weight="800" fill="var(--text)">${total}</text>
      <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="11" fill="var(--text-faint)">مهمة</text>
    </svg>`;
  }

  function renderStatsView(store) {
    const s = store.computeStats();
    return `<div class="stats-wrap">
      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">مكتملة اليوم</span>
          <span class="kpi-value" style="color:var(--success)">${s.completedToday}</span>
          <span class="kpi-sub">آخر 7 أيام: ${s.completedWeek} مهمة</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">سلسلة الإنجاز</span>
          <span class="kpi-value" style="color:var(--warning)">${s.streak} 🔥</span>
          <span class="kpi-sub">أيام متتالية بإنجاز</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">معدل الإنجاز</span>
          <span class="kpi-value" style="color:var(--accent)">${s.completionRate}%</span>
          <span class="kpi-sub">${s.completed} من أصل ${s.total} مهمة</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">وقت التركيز المسجّل</span>
          <span class="kpi-value" style="color:var(--info)">${esc(U.formatDuration(s.totalTimeSec))}</span>
          <span class="kpi-sub">المتأخرة حالياً: ${s.overdueCount}</span>
        </div>
      </div>

      <div class="charts-grid">
        <div class="chart-card">
          <h3>📊 الإنجاز خلال آخر 14 يوماً</h3>
          ${buildBarChartSvg(s.last14)}
        </div>
        <div class="chart-card">
          <h3>🎯 توزيع الأولويات</h3>
          <div class="donut-wrap">
            ${buildDonutSvg(s.priorityDist)}
            <div class="donut-legend">
              ${s.priorityDist.map((d) => `<div class="legend-item">
                <span class="legend-dot" style="background:${d.color}"></span>
                <span>${esc(d.label)}</span>
                <strong style="margin-inline-start:auto">${d.count}</strong>
              </div>`).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="chart-card">
        <h3>📁 التقدم حسب المشروع</h3>
        <div class="project-bars">
          ${s.projectStats.length
            ? s.projectStats.map((p) => `<div class="project-bar-row">
                <div class="project-bar-meta">
                  <span>${esc(p.icon || '📁')} ${esc(p.name)}</span>
                  <span>${p.done}/${p.total} (${p.pct}%)</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${p.pct}%;background:${esc(p.color)}"></div>
                </div>
              </div>`).join('')
            : `<div style="color:var(--text-faint);font-size:13px">لا توجد مشاريع لعرضها.</div>`}
        </div>
      </div>
    </div>`;
  }

  function renderDetailPanel(task, store, ui) {
    const panel = document.getElementById('detailPanel');
    const shell = document.getElementById('app');
    if (!panel || !shell) return;

    if (!task) {
      panel.hidden = true;
      panel.innerHTML = '';
      shell.classList.remove('has-detail');
      return;
    }

    panel.hidden = false;
    shell.classList.add('has-detail');
    const isDone = task.status === 'done';
    const subtasks = task.subtasks || [];
    const doneSub = subtasks.filter((s) => s.done).length;
    const subPct = subtasks.length ? Math.round((doneSub / subtasks.length) * 100) : 0;

    panel.innerHTML = `
      <div class="detail-header">
        <button type="button" class="btn btn-sm ${isDone ? 'btn-ghost' : 'btn-primary'}" data-action="toggle-complete" data-id="${esc(task.id)}">
          ${isDone ? '↩ إعادة فتح' : '✓ إكمال المهمة'}
        </button>
        <div class="detail-header-actions">
          <button type="button" class="icon-btn icon-btn-sm pin-btn ${task.pinned ? 'pinned' : ''}" data-action="toggle-pin" data-id="${esc(task.id)}" title="تثبيت">★</button>
          <button type="button" class="icon-btn icon-btn-sm" data-action="focus-task" data-id="${esc(task.id)}" title="مؤقت بومودورو">⏱</button>
          <button type="button" class="icon-btn icon-btn-sm" data-action="duplicate-task" data-id="${esc(task.id)}" title="تكرار المهمة">📄</button>
          <button type="button" class="icon-btn icon-btn-sm" data-action="archive-task" data-id="${esc(task.id)}" title="${task.archived ? 'استعادة من الأرشيف' : 'أرشفة'}">🗄</button>
          <button type="button" class="icon-btn icon-btn-sm" data-action="delete-task" data-id="${esc(task.id)}" title="حذف">🗑</button>
          <button type="button" class="icon-btn icon-btn-sm" data-action="close-detail" aria-label="إغلاق التفاصيل">✕</button>
        </div>
      </div>

      <div class="detail-body">
        <textarea id="detailTitleInput" class="detail-title-input" rows="2" aria-label="عنوان المهمة">${esc(task.title)}</textarea>

        <div class="field-grid">
          <div class="field">
            <label for="detailStatus">الحالة</label>
            <select id="detailStatus">
              <option value="todo" ${task.status === 'todo' ? 'selected' : ''}>قيد الانتظار</option>
              <option value="in-progress" ${task.status === 'in-progress' ? 'selected' : ''}>جاري التنفيذ</option>
              <option value="done" ${task.status === 'done' ? 'selected' : ''}>مكتملة</option>
            </select>
          </div>
          <div class="field">
            <label for="detailPriority">الأولوية</label>
            <select id="detailPriority">
              <option value="0" ${task.priority === 0 ? 'selected' : ''}>بدون</option>
              <option value="4" ${task.priority === 4 ? 'selected' : ''}>P1 - عاجلة</option>
              <option value="3" ${task.priority === 3 ? 'selected' : ''}>P2 - عالية</option>
              <option value="2" ${task.priority === 2 ? 'selected' : ''}>P3 - متوسطة</option>
              <option value="1" ${task.priority === 1 ? 'selected' : ''}>P4 - منخفضة</option>
            </select>
          </div>
          <div class="field">
            <label for="detailDueDate">تاريخ الاستحقاق</label>
            <input id="detailDueDate" type="date" value="${esc(task.dueDate || '')}">
          </div>
          <div class="field">
            <label for="detailDueTime">الوقت</label>
            <input id="detailDueTime" type="time" value="${esc(task.dueTime || '')}">
          </div>
          <div class="field">
            <label for="detailProject">المشروع</label>
            <select id="detailProject">
              <option value="">بدون مشروع</option>
              ${store.state.projects.map((p) => `<option value="${esc(p.id)}" ${task.projectId === p.id ? 'selected' : ''}>${esc(p.icon || '📁')} ${esc(p.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="detailRecurrence">التكرار</label>
            <select id="detailRecurrence">
              <option value="none" ${task.recurrence === 'none' ? 'selected' : ''}>بدون تكرار</option>
              <option value="daily" ${task.recurrence === 'daily' ? 'selected' : ''}>يومياً</option>
              <option value="weekly" ${task.recurrence === 'weekly' ? 'selected' : ''}>أسبوعياً</option>
              <option value="monthly" ${task.recurrence === 'monthly' ? 'selected' : ''}>شهرياً</option>
              <option value="yearly" ${task.recurrence === 'yearly' ? 'selected' : ''}>سنوياً</option>
              <option value="custom" ${task.recurrence === 'custom' ? 'selected' : ''}>مخصص (أيام)</option>
            </select>
          </div>
          ${task.recurrence === 'custom' ? `<div class="field full">
            <label for="detailCustomInterval">كل كم يوم؟</label>
            <input id="detailCustomInterval" type="number" min="1" max="365" value="${esc(task.customIntervalDays || 2)}">
          </div>` : ''}
          <div class="field full">
            <label for="detailReminder">تذكير 🔔</label>
            <input id="detailReminder" type="datetime-local" value="${esc(task.reminder || '')}">
          </div>
          <div class="field full">
            <label for="detailTags">الوسوم (مفصولة بمسافة أو فاصلة)</label>
            <input id="detailTags" type="text" placeholder="عمل مهمة دراسة" value="${esc((task.tags || []).join(' '))}">
          </div>
          <div class="field">
            <label for="detailEstimate">الوقت المقدّر (دقيقة)</label>
            <input id="detailEstimate" type="number" min="0" step="5" value="${esc(task.estimateMin || 0)}">
          </div>
          <div class="field">
            <label>الوقت المستغرق</label>
            <div style="padding:7px 10px;border-radius:9px;background:var(--bg-subtle);border:1px solid var(--border);font-weight:700">
              ⏱️ ${esc(U.formatDuration(task.timeSpentSec || 0))}
            </div>
          </div>
        </div>

        <div class="subtasks-box">
          <div class="subtasks-head">
            <span>المهام الفرعية (${doneSub}/${subtasks.length})</span>
            <span>${subPct}%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${subPct}%;background:var(--success)"></div></div>
          <div id="subtasksList">
            ${subtasks.map((st) => `<div class="subtask-item ${st.done ? 'done' : ''}">
              <input type="checkbox" data-action="toggle-subtask" data-task-id="${esc(task.id)}" data-sub-id="${esc(st.id)}" ${st.done ? 'checked' : ''} aria-label="${esc(st.title)}">
              <span>${esc(st.title)}</span>
              <button type="button" class="icon-btn icon-btn-xs" data-action="delete-subtask" data-task-id="${esc(task.id)}" data-sub-id="${esc(st.id)}" aria-label="حذف المهمة الفرعية">✕</button>
            </div>`).join('')}
          </div>
          <form id="addSubtaskForm" class="subtask-add-row" data-task-id="${esc(task.id)}">
            <input id="newSubtaskInput" type="text" placeholder="أضف مهمة فرعية..." autocomplete="off">
            <button type="submit" class="btn btn-primary btn-sm">إضافة</button>
          </form>
        </div>

        <div class="field full">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <label for="detailNotes">الملاحظات (يدعم Markdown مبسّط)</label>
            <button type="button" class="btn btn-ghost btn-sm" id="toggleNotesPreviewBtn" style="padding:2px 8px;font-size:11.5px">
              ${ui.notesPreview ? 'تحرير' : 'معاينة'}
            </button>
          </div>
          ${ui.notesPreview
            ? `<div class="notes-preview">${task.notes ? U.renderMarkdownLite(task.notes) : '<span style="color:var(--text-faint)">لا توجد ملاحظات</span>'}</div>`
            : `<textarea id="detailNotes" rows="4" placeholder="أضف تفاصيل، روابط، أو قائمة - عنصر...">${esc(task.notes || '')}</textarea>`
          }
        </div>
      </div>

      <div class="detail-footer">
        <span>أُنشئت: ${esc(U.formatDateTimeShort(task.createdAt))}</span>
        ${task.completedAt ? `<span>أُنجزت: ${esc(U.formatDateTimeShort(task.completedAt))}</span>` : ''}
      </div>
    `;
  }

  function buildAreaChartSvg(days, key, color, gradId) {
    const maxVal = Math.max(4, ...days.map((d) => d[key] || 0));
    const width = 620;
    const height = 210;
    const padL = 32, padR = 18, padT = 18, padB = 30;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;
    const step = days.length > 1 ? innerW / (days.length - 1) : innerW;

    const gridSteps = 4;
    const grid = Array.from({ length: gridSteps + 1 }, (_, i) => {
      const frac = i / gridSteps;
      const y = padT + innerH - frac * innerH;
      const val = Math.round(maxVal * frac);
      return `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="4 4"/>
        <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-faint)">${val}</text>`;
    }).join('');

    const pts = days.map((d, i) => {
      const v = d[key] || 0;
      const x = padL + i * step;
      const y = padT + innerH - (v / maxVal) * innerH;
      return { x, y, v, label: d.label, isToday: d.isToday };
    });

    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    const areaPath = `${linePath} L ${pts[pts.length - 1].x} ${padT + innerH} L ${pts[0].x} ${padT + innerH} Z`;

    const dots = pts.map((p) => `
      <g>
        <title>${esc(p.label)}: ${p.v}</title>
        <circle cx="${p.x}" cy="${p.y}" r="4.5" fill="var(--bg-elevated)" stroke="${color}" stroke-width="2.5"/>
      </g>
    `).join('');

    const xLabels = pts.map((p, i) => {
      if (i % 2 !== 0 && !p.isToday && days.length > 8) return '';
      return `<text x="${p.x}" y="${height - 8}" text-anchor="middle" font-size="11" font-weight="${p.isToday ? '800' : '500'}" fill="${p.isToday ? color : 'var(--text-faint)'}">${esc(p.label)}</text>`;
    }).join('');

    return `<svg viewBox="0 0 ${width} ${height}" width="100%" style="display:block;direction:ltr">
      <defs>
        <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.42"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0.02"/>
        </linearGradient>
      </defs>
      ${grid}
      <path d="${areaPath}" fill="url(#${gradId})"/>
      <path d="${linePath}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      ${dots}
      ${xLabels}
    </svg>`;
  }

  function renderQuranStatsSubView(q) {
    const today = U.todayKey();
    const history = q.history || {};
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const key = U.addDays(today, -i);
      const entry = history[key] || { mem: 0, rev: 0, read: 0 };
      const total = (entry.mem || 0) + (entry.rev || 0) + (entry.read || 0);
      const d = U.fromDateKey(key);
      days.push({
        key,
        label: i === 0 ? 'اليوم' : String(d ? d.getDate() : ''),
        isToday: i === 0,
        mem: entry.mem || 0,
        rev: entry.rev || 0,
        read: entry.read || 0,
        total
      });
    }

    let qStreak = 0;
    const hasAct = (k) => {
      const e = history[k];
      return e && ((e.mem || 0) + (e.rev || 0) + (e.read || 0)) > 0;
    };
    let cursor = hasAct(today) ? today : U.addDays(today, -1);
    while (hasAct(cursor)) {
      qStreak++;
      cursor = U.addDays(cursor, -1);
    }

    const todayEntry = history[today] || { mem: 0, rev: 0, read: 0 };
    const todayTotal = (todayEntry.mem || 0) + (todayEntry.rev || 0) + (todayEntry.read || 0);

    return `<div style="display:flex;flex-direction:column;gap:14px">
      <div class="chart-card">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;flex-wrap:wrap;gap:8px">
          <div>
            <h3 style="margin:0">📈 زخم إنجاز القرآن (آخر 14 يوماً)</h3>
            <div style="font-size:12px;color:var(--text-muted)">إجمالي الأرباع اليوم: <strong>${todayTotal}</strong> (حفظ: ${todayEntry.mem || 0} · مراجعة: ${todayEntry.rev || 0} · قراءة: ${todayEntry.read || 0})</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px">
            <span class="badge" style="font-size:13px;padding:5px 12px;background:color-mix(in srgb,var(--warning) 16%,transparent);color:var(--warning)">🔥 سلسلة الالتزام: ${qStreak} يوم</span>
          </div>
        </div>
        ${buildAreaChartSvg(days, 'total', '#3b82f6', 'qGradTotal')}
      </div>

      <div class="charts-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="chart-card">
          <h3>🎯 الحفظ (أرباع/يوم)</h3>
          ${buildAreaChartSvg(days.slice(-7), 'mem', '#10b981', 'qGradMem')}
        </div>
        <div class="chart-card">
          <h3>🔁 المراجعة (أرباع/يوم)</h3>
          ${buildAreaChartSvg(days.slice(-7), 'rev', '#0ea5e9', 'qGradRev')}
        </div>
        <div class="chart-card">
          <h3>📖 القراءة (أرباع/يوم)</h3>
          ${buildAreaChartSvg(days.slice(-7), 'read', '#8b5cf6', 'qGradRead')}
        </div>
      </div>
    </div>`;
  }

  function renderQuranView(store, ui) {
    const q = store.getQuran();
    const tab = ui.quranTab || 'mem'; // 'mem' | 'rev' | 'read'
    const isHalves = q.splitMode === 'halves';

    const countParts = (key) => q.juz.reduce((sum, j) => sum + (j[key] || []).filter(Boolean).length, 0);
    const countFullJuz = (key) => q.juz.filter((j) => (j[key] || []).every(Boolean)).length;

    const memPartsTotal = countParts('mem');
    const memPct = Math.round((memPartsTotal / 120) * 100);
    const revMemPartsDone = q.juz.reduce((sum, j) => {
      return sum + [0, 1, 2, 3].filter((i) => j.mem[i] && j.rev[i]).length;
    }, 0);
    const revPct = memPartsTotal > 0 ? Math.round((revMemPartsDone / memPartsTotal) * 100) : 0;
    const readPct = Math.round((countParts('read') / 120) * 100);

    const memFull = countFullJuz('mem');
    const memStartedJuz = q.juz.filter((j) => (j.mem || []).some(Boolean));
    const revFull = memStartedJuz.filter((j) => [0, 1, 2, 3].every((i) => !j.mem[i] || j.rev[i])).length;
    const readFull = countFullJuz('read');

    const visibleJuz = tab === 'rev' ? memStartedJuz : q.juz;

    const cards = visibleJuz.length ? visibleJuz.map((j) => {
      const arr = j[tab] || [false, false, false, false];
      const memArr = j.mem || [false, false, false, false];
      const relevantIndices = tab === 'rev' ? [0, 1, 2, 3].filter((i) => memArr[i]) : [0, 1, 2, 3];
      const doneCount = relevantIndices.filter((i) => arr[i]).length;
      const totalCount = relevantIndices.length;
      const isComplete = totalCount > 0 && doneCount === totalCount;
      const isPartial = doneCount > 0 && doneCount < totalCount;
      const stateCls = isComplete ? 'complete' : (isPartial ? 'partial' : '');

      let partsHtml = '';
      if (isHalves) {
        const h1Allowed = tab !== 'rev' || (memArr[0] && memArr[1]);
        const h2Allowed = tab !== 'rev' || (memArr[2] && memArr[3]);
        const h1 = arr[0] && arr[1];
        const h2 = arr[2] && arr[3];
        partsHtml = `<div class="juz-parts halves">
          ${h1Allowed ? `<button type="button" class="juz-part-btn ${h1 ? 'active' : ''}" data-action="quran-part" data-juz="${j.num}" data-part="0">النصف 1</button>` : `<button type="button" class="juz-part-btn" disabled style="opacity:0.35;cursor:not-allowed">النصف 1</button>`}
          ${h2Allowed ? `<button type="button" class="juz-part-btn ${h2 ? 'active' : ''}" data-action="quran-part" data-juz="${j.num}" data-part="1">النصف 2</button>` : `<button type="button" class="juz-part-btn" disabled style="opacity:0.35;cursor:not-allowed">النصف 2</button>`}
        </div>`;
      } else {
        partsHtml = `<div class="juz-parts">
          ${[0, 1, 2, 3].map((idx) => {
            const allowed = tab !== 'rev' || memArr[idx];
            return allowed
              ? `<button type="button" class="juz-part-btn ${arr[idx] ? 'active' : ''}" data-action="quran-part" data-juz="${j.num}" data-part="${idx}">ربع ${idx + 1}</button>`
              : `<button type="button" class="juz-part-btn" disabled style="opacity:0.35;cursor:not-allowed" title="غير محفوظ بعد">ربع ${idx + 1}</button>`;
          }).join('')}
        </div>`;
      }

      const ratioText = isHalves
        ? `${((arr[0] && arr[1] ? 1 : 0) + (arr[2] && arr[3] ? 1 : 0))}/${tab === 'rev' ? ((memArr[0] && memArr[1] ? 1 : 0) + (memArr[2] && memArr[3] ? 1 : 0)) : 2}`
        : `${doneCount}/${totalCount}`;

      return `<div class="juz-card ${stateCls}">
        <div class="juz-head">
          <strong>الجزء ${j.num}</strong>
          <div style="display:flex;align-items:center;gap:5px">
            <span class="badge">${isComplete ? 'مكتمل ✓' : ratioText}</span>
            <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 7px;font-size:11px" data-action="quran-to-today" data-juz="${j.num}" title="إضافة الجزء/الجزء التالي إلى مهام اليوم">📅 لليوم</button>
            <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 7px;font-size:11px" data-action="quran-whole" data-juz="${j.num}" title="تحديد/إلغاء الجزء كاملاً">الكل</button>
          </div>
        </div>
        ${partsHtml}
        ${tab === 'rev' && j.lastRevAt ? `<div style="font-size:11px;color:var(--text-faint)">آخر مراجعة: ${esc(U.formatDateTimeShort(j.lastRevAt))}</div>` : ''}
      </div>`;
    }).join('') : `<div style="grid-column:1/-1;text-align:center;padding:36px 16px;color:var(--text-faint);border:1.5px dashed var(--border);border-radius:16px">لا توجد أجزاء محفوظة بعد — حدّد ما حفظته في تبويب <strong>🎯 الحفظ</strong> لتظهر لك هنا للمراجعة.</div>`;

    return `<div class="quran-wrap">
      <div class="kpi-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">
        <div class="kpi-card">
          <span class="kpi-label">🎯 الحفظ العام</span>
          <span class="kpi-value" style="color:var(--success)">${memPct}%</span>
          <span class="kpi-sub">${memFull} / 30 جزءاً مكتملاً</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">🔁 المراجعة الحالية</span>
          <span class="kpi-value" style="color:var(--info)">${revPct}%</span>
          <span class="kpi-sub">${revFull} / ${memStartedJuz.length} من المحفوظ</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">📖 الختمة (القراءة)</span>
          <span class="kpi-value" style="color:var(--accent)">${readPct}%</span>
          <span class="kpi-sub">${readFull} / 30 جزءاً · ختمات: ${q.khatmahCount || 0}</span>
        </div>
      </div>

      <div class="quran-toolbar">
        <div class="view-tabs" role="tablist">
          <button type="button" class="view-tab ${tab === 'mem' ? 'active' : ''}" data-action="quran-tab" data-tab="mem">🎯 الحفظ</button>
          <button type="button" class="view-tab ${tab === 'rev' ? 'active' : ''}" data-action="quran-tab" data-tab="rev">🔁 المراجعة</button>
          <button type="button" class="view-tab ${tab === 'read' ? 'active' : ''}" data-action="quran-tab" data-tab="read">📖 القراءة</button>
          <button type="button" class="view-tab ${tab === 'stats' ? 'active' : ''}" data-action="quran-tab" data-tab="stats">📊 الإحصائيات</button>
        </div>

        ${tab === 'stats' ? '' : `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <div class="view-tabs">
            <button type="button" class="view-tab ${!isHalves ? 'active' : ''}" data-action="quran-split" data-split="quarters">أرباع (4)</button>
            <button type="button" class="view-tab ${isHalves ? 'active' : ''}" data-action="quran-split" data-split="halves">أنصاف (2)</button>
          </div>
          ${tab === 'rev' ? `<button type="button" class="btn btn-ghost btn-sm" data-action="quran-reset" data-tab="rev">دورة مراجعة جديدة</button>` : ''}
          ${tab === 'read' ? `<button type="button" class="btn btn-ghost btn-sm" data-action="quran-reset" data-tab="read">بدء ختمة جديدة</button>` : ''}
        </div>`}
      </div>

      ${tab === 'stats' ? renderQuranStatsSubView(q) : `<div class="quran-grid">${cards}</div>`}
    </div>`;
  }

  global.TodoViews = {
    SMART_LISTS,
    renderSidebar,
    getPageHeading,
    renderListView,
    renderKanbanView,
    renderCalendarView,
    renderMatrixView,
    renderStatsView,
    renderQuranView,
    renderDetailPanel
  };
})(window);
