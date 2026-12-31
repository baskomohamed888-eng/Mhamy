/* Main Controller: events, DnD, Pomodoro, Reminders, Command Palette, Modals, Shortcuts, Themes, PWA */
(function () {
  'use strict';

  const U = window.TodoUtils;
  const V = window.TodoViews;
  const esc = U.escapeHtml;
  const store = new window.TodoStore();

  const ui = {
    navType: 'smart',
    navId: 'today',
    view: 'list', // list | kanban | calendar | matrix | stats
    search: '',
    filters: { priority: '', status: '', project: '', tag: '', dateFrom: '', dateTo: '' },
    selectedTaskId: null,
    focusedTaskId: null,
    notesPreview: false,
    quranTab: 'mem',
    expandedTaskIds: new Set(),
    bulkMode: false,
    bulkIds: new Set(),
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    cmdActiveIdx: 0,
    cmdItems: []
  };

  /* Theme & Accent */
  const mediaDark = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function applyTheme() {
    const { theme, accent } = store.state.settings;
    const isDark = theme === 'dark' || (theme === 'auto' && mediaDark && mediaDark.matches);
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    if (accent) {
      document.documentElement.style.setProperty('--accent', accent);
      document.documentElement.style.setProperty('--accent-hover', `color-mix(in srgb, ${accent} 85%, black)`);
      const meta = document.getElementById('metaThemeColor');
      if (meta) meta.setAttribute('content', accent);
    }
    const themeBtn = document.getElementById('themeToggleBtn');
    if (themeBtn) {
      const icon = theme === 'dark' ? '🌙' : (theme === 'light' ? '☀️' : '🌓');
      const label = theme === 'dark' ? 'داكن' : (theme === 'light' ? 'فاتح' : 'تلقائي');
      themeBtn.textContent = icon;
      themeBtn.title = `السمة: ${label} (اضغط للتبديل)`;
    }
  }

  if (mediaDark && mediaDark.addEventListener) {
    mediaDark.addEventListener('change', () => {
      if (store.state.settings.theme === 'auto') applyTheme();
    });
  }

  /* Toasts */
  function showToast(message, opts = {}) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    const text = document.createElement('span');
    text.textContent = message;
    el.appendChild(text);
    if (opts.actionLabel && typeof opts.onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-btn';
      btn.textContent = opts.actionLabel;
      btn.addEventListener('click', () => {
        opts.onAction();
        el.remove();
      });
      el.appendChild(btn);
    }
    container.appendChild(el);
    setTimeout(() => el.remove(), opts.duration || 4200);
  }

  /* Render Loop */
  function populateFilterSelects() {
    const projSel = document.getElementById('filterProject');
    if (projSel) {
      const cur = ui.filters.project;
      projSel.innerHTML = `<option value="">الكل</option><option value="__none__">بدون مشروع</option>` +
        store.state.projects.map((p) => `<option value="${esc(p.id)}">${esc(p.icon || '📁')} ${esc(p.name)}</option>`).join('');
      projSel.value = cur;
    }
    const tagSel = document.getElementById('filterTag');
    if (tagSel) {
      const cur = ui.filters.tag;
      tagSel.innerHTML = `<option value="">الكل</option>` +
        store.getAllTagNames().map((t) => `<option value="${esc(t.name)}">#${esc(t.name)}</option>`).join('');
      tagSel.value = cur;
    }
    const bulkProj = document.getElementById('bulkMoveProject');
    if (bulkProj) {
      bulkProj.innerHTML = `<option value="">نقل لمشروع...</option><option value="__none__">بدون مشروع</option>` +
        store.state.projects.map((p) => `<option value="${esc(p.id)}">${esc(p.icon || '📁')} ${esc(p.name)}</option>`).join('');
    }
  }

  function updateHeaderAndToolbar() {
    const heading = V.getPageHeading(store, ui);
    document.getElementById('pageTitle').textContent = heading.title;
    document.getElementById('pageSubtitle').textContent = heading.sub;

    document.getElementById('undoBtn').disabled = !store.canUndo();
    document.getElementById('redoBtn').disabled = !store.canRedo();

    document.getElementById('groupBySelect').value = store.state.settings.groupBy || 'none';
    document.getElementById('sortBySelect').value = store.state.settings.sortBy || 'manual';

    const isQuran = ui.navType === 'quran';
    const listControls = document.getElementById('listControls');
    listControls.hidden = isQuran || ui.view !== 'list';

    const quickAddSection = document.getElementById('quickAddSection');
    quickAddSection.hidden = isQuran || ui.view === 'stats';

    const viewTabsEl = document.querySelector('.toolbar .view-tabs');
    if (viewTabsEl) viewTabsEl.hidden = isQuran;

    document.querySelectorAll('.view-tab').forEach((btn) => {
      const active = btn.dataset.view === ui.view;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const hasFilters = Object.values(ui.filters).some((v) => v !== '' && v != null);
    document.getElementById('activeFilterDot').hidden = !hasFilters;

    const bulkBtn = document.getElementById('bulkModeBtn');
    bulkBtn.classList.toggle('btn-primary', ui.bulkMode);
    bulkBtn.classList.toggle('btn-ghost', !ui.bulkMode);
    bulkBtn.querySelector('span').textContent = ui.bulkMode ? 'إنهاء التحديد' : 'تحديد';

    const bulkBar = document.getElementById('bulkBar');
    bulkBar.hidden = !ui.bulkMode;
    document.getElementById('bulkCount').textContent = `${ui.bulkIds.size} محددة`;
  }

  function renderMain({ skipDetail = false } = {}) {
    V.renderSidebar(store, ui);
    populateFilterSelects();
    updateHeaderAndToolbar();

    const container = document.getElementById('viewContainer');
    const tasks = store.getFilteredTasks(ui);

    // Clean bulk selection for tasks no longer present
    for (const id of Array.from(ui.bulkIds)) {
      if (!store.getTask(id)) ui.bulkIds.delete(id);
    }

    if (ui.navType === 'quran') {
      container.innerHTML = V.renderQuranView(store, ui);
    } else {
      switch (ui.view) {
        case 'kanban': container.innerHTML = V.renderKanbanView(tasks, store, ui); break;
        case 'calendar': container.innerHTML = V.renderCalendarView(tasks, store, ui); break;
        case 'matrix': container.innerHTML = V.renderMatrixView(tasks, store, ui); break;
        case 'stats': container.innerHTML = V.renderStatsView(store); break;
        case 'list':
        default: container.innerHTML = V.renderListView(tasks, store, ui); break;
      }
    }

    if (!skipDetail) {
      const selected = ui.selectedTaskId ? store.getTask(ui.selectedTaskId) : null;
      if (!selected) ui.selectedTaskId = null;
      V.renderDetailPanel(selected, store, ui);
    }

    refreshPomodoroTaskOptions();
  }

  store.subscribe((_state, reason) => {
    if (reason === 'timer-tick') {
      // Only update detail time readout if visible
      return;
    }
    if (reason === 'settings') applyTheme();
    const activeInDetail = document.activeElement && document.getElementById('detailPanel')?.contains(document.activeElement);
    const skipDetail = activeInDetail && reason === 'task-update';
    renderMain({ skipDetail });
  });

  /* Quick Add NLP */
  const quickInput = document.getElementById('quickAddInput');
  const quickPreview = document.getElementById('quickAddPreview');

  function updateQuickPreview() {
    const val = quickInput.value.trim();
    if (!val) {
      quickPreview.hidden = true;
      quickPreview.innerHTML = '';
      return;
    }
    const parsed = U.parseQuickInput(val, store.state.projects);
    if (!parsed.chips.length) {
      quickPreview.hidden = true;
      return;
    }
    quickPreview.hidden = false;
    quickPreview.innerHTML = `<span style="color:var(--text-faint)">سيتم تعيين:</span>` +
      parsed.chips.map((c) => `<span class="preview-chip ${esc(c.type)}">${esc(c.text)}</span>`).join('');
  }

  quickInput.addEventListener('input', updateQuickPreview);

  document.getElementById('quickAddForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = quickInput.value.trim();
    if (!raw) return;
    const parsed = U.parseQuickInput(raw, store.state.projects);
    const title = parsed.title || raw;

    let defaultProject = parsed.projectId;
    if (!defaultProject && ui.navType === 'project') defaultProject = ui.navId;

    let defaultDate = parsed.dueDate;
    if (!defaultDate && ui.navType === 'smart' && ui.navId === 'today') {
      defaultDate = U.todayKey();
    }

    const tags = [...parsed.tags];
    if (ui.navType === 'tag' && !tags.includes(ui.navId)) tags.push(ui.navId);

    const task = store.addTask({
      title,
      tags,
      projectId: defaultProject || null,
      priority: parsed.priority,
      dueDate: defaultDate || '',
      dueTime: parsed.dueTime || '',
      recurrence: parsed.recurrence,
      customIntervalDays: parsed.customIntervalDays,
      pinned: ui.navType === 'smart' && ui.navId === 'pinned'
    });

    quickInput.value = '';
    updateQuickPreview();
    showToast(`تمت إضافة "${task.title}"`);
  });

  /* Sidebar Mobile Drawer */
  function toggleMobileSidebar(open) {
    const sb = document.getElementById('sidebar');
    const bd = document.getElementById('sidebarBackdrop');
    sb.classList.toggle('open', open);
    bd.hidden = !open;
  }

  document.getElementById('openSidebarBtn').addEventListener('click', () => toggleMobileSidebar(true));
  document.getElementById('closeSidebarBtn').addEventListener('click', () => toggleMobileSidebar(false));
  document.getElementById('sidebarBackdrop').addEventListener('click', () => toggleMobileSidebar(false));

  document.getElementById('sidebarNewTaskBtn').addEventListener('click', () => {
    toggleMobileSidebar(false);
    if (ui.view === 'stats') ui.view = 'list';
    renderMain();
    quickInput.focus();
  });

  /* Sidebar Navigation Clicks */
  document.getElementById('sidebar').addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      e.stopPropagation();
      const action = actionBtn.dataset.action;
      const id = actionBtn.dataset.id;
      if (action === 'edit-project') openProjectModal(store.getProject(id));
      if (action === 'delete-project') confirmDeleteProject(id);
      return;
    }
    const navEl = e.target.closest('[data-nav-type]');
    if (navEl) {
      ui.navType = navEl.dataset.navType;
      ui.navId = navEl.dataset.navId;
      ui.bulkIds.clear();
      if (ui.view === 'stats') ui.view = 'list';
      toggleMobileSidebar(false);
      renderMain();
    }
  });

  document.getElementById('addProjectBtn').addEventListener('click', () => openProjectModal(null));

  /* Search & Filters */
  const searchInput = document.getElementById('searchInput');
  const clearSearchBtn = document.getElementById('clearSearchBtn');

  searchInput.addEventListener('input', () => {
    ui.search = searchInput.value;
    clearSearchBtn.hidden = !ui.search;
    renderMain({ skipDetail: true });
  });

  clearSearchBtn.addEventListener('click', () => {
    searchInput.value = '';
    ui.search = '';
    clearSearchBtn.hidden = true;
    renderMain({ skipDetail: true });
  });

  document.getElementById('toggleFiltersBtn').addEventListener('click', () => {
    const fb = document.getElementById('filterBar');
    fb.hidden = !fb.hidden;
  });

  const bindFilter = (id, key) => {
    document.getElementById(id).addEventListener('change', (e) => {
      ui.filters[key] = e.target.value;
      renderMain({ skipDetail: true });
    });
  };
  bindFilter('filterPriority', 'priority');
  bindFilter('filterStatus', 'status');
  bindFilter('filterProject', 'project');
  bindFilter('filterTag', 'tag');
  bindFilter('filterDateFrom', 'dateFrom');
  bindFilter('filterDateTo', 'dateTo');

  document.getElementById('resetFiltersBtn').addEventListener('click', () => {
    ui.filters = { priority: '', status: '', project: '', tag: '', dateFrom: '', dateTo: '' };
    ['filterPriority', 'filterStatus', 'filterProject', 'filterTag', 'filterDateFrom', 'filterDateTo'].forEach((id) => {
      document.getElementById(id).value = '';
    });
    renderMain({ skipDetail: true });
  });

  /* Toolbar controls */
  document.querySelectorAll('.view-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      ui.view = tab.dataset.view;
      renderMain({ skipDetail: true });
    });
  });

  document.getElementById('groupBySelect').addEventListener('change', (e) => {
    store.updateSettings({ groupBy: e.target.value });
  });
  document.getElementById('sortBySelect').addEventListener('change', (e) => {
    store.updateSettings({ sortBy: e.target.value });
  });

  document.getElementById('undoBtn').addEventListener('click', () => {
    if (store.undo()) showToast('تم التراجع عن آخر إجراء');
  });
  document.getElementById('redoBtn').addEventListener('click', () => {
    if (store.redo()) showToast('تمت إعادة الإجراء');
  });

  document.getElementById('printBtn').addEventListener('click', () => window.print());

  /* Theme Cycle */
  document.getElementById('themeToggleBtn').addEventListener('click', () => {
    const order = ['light', 'dark', 'auto'];
    const cur = store.state.settings.theme;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    store.updateSettings({ theme: next });
    const names = { light: 'الفاتح', dark: 'الداكن', auto: 'التلقائي' };
    showToast(`تم التحويل إلى الوضع ${names[next]}`);
  });

  /* Bulk Actions */
  document.getElementById('bulkModeBtn').addEventListener('click', () => {
    ui.bulkMode = !ui.bulkMode;
    if (!ui.bulkMode) ui.bulkIds.clear();
    renderMain({ skipDetail: true });
  });

  document.getElementById('bulkCancelBtn').addEventListener('click', () => {
    ui.bulkMode = false;
    ui.bulkIds.clear();
    renderMain({ skipDetail: true });
  });

  document.getElementById('bulkSelectAll').addEventListener('change', (e) => {
    const tasks = store.getFilteredTasks(ui);
    if (e.target.checked) tasks.forEach((t) => ui.bulkIds.add(t.id));
    else ui.bulkIds.clear();
    renderMain({ skipDetail: true });
  });

  document.getElementById('bulkCompleteBtn').addEventListener('click', () => {
    const ids = Array.from(ui.bulkIds);
    if (!ids.length) return;
    store.bulkComplete(ids);
    ui.bulkIds.clear();
    ui.bulkMode = false;
    showToast(`تم إكمال ${ids.length} مهام`, { actionLabel: 'تراجع', onAction: () => store.undo() });
  });

  document.getElementById('bulkArchiveBtn').addEventListener('click', () => {
    const ids = Array.from(ui.bulkIds);
    if (!ids.length) return;
    store.bulkArchive(ids);
    ui.bulkIds.clear();
    ui.bulkMode = false;
    showToast(`تمت أرشفة ${ids.length} مهام`, { actionLabel: 'تراجع', onAction: () => store.undo() });
  });

  document.getElementById('bulkDeleteBtn').addEventListener('click', () => {
    const ids = Array.from(ui.bulkIds);
    if (!ids.length) return;
    store.bulkDelete(ids);
    ui.bulkIds.clear();
    ui.bulkMode = false;
    showToast(`تم حذف ${ids.length} مهام`, { actionLabel: 'تراجع', onAction: () => store.undo() });
  });

  document.getElementById('bulkMoveProject').addEventListener('change', (e) => {
    const val = e.target.value;
    if (!val || !ui.bulkIds.size) return;
    store.bulkMoveProject(Array.from(ui.bulkIds), val === '__none__' ? null : val);
    e.target.value = '';
    showToast('تم نقل المهام المحددة');
  });

  document.getElementById('bulkSetPriority').addEventListener('change', (e) => {
    const val = e.target.value;
    if (val === '' || !ui.bulkIds.size) return;
    store.bulkSetPriority(Array.from(ui.bulkIds), Number(val));
    e.target.value = '';
    showToast('تم تحديث الأولوية للمهام المحددة');
  });

  /* Complete / Delete Task Actions */
  function handleToggleComplete(id, evt) {
    const res = store.toggleTaskComplete(id);
    if (!res) return;
    if (res.task.status === 'done') {
      if (store.state.settings.confettiEnabled) {
        const rect = evt?.target?.getBoundingClientRect?.();
        U.launchConfetti(rect ? rect.left + rect.width / 2 : undefined, rect ? rect.top + rect.height / 2 : undefined);
      }
      if (store.state.settings.soundEnabled) U.playBeep(740, 0.14, 0.08);
      const msg = res.spawned
        ? `تم إكمال المهمة وإنشاء الموعد التالي (${U.formatRelativeDate(res.spawned.dueDate)})`
        : `أُنجزت "${res.task.title}" 🎉`;
      showToast(msg, { actionLabel: 'تراجع', onAction: () => store.undo() });
    } else {
      showToast(`أُعيد فتح "${res.task.title}"`);
    }
  }

  function handleDeleteTask(id) {
    const removed = store.deleteTask(id);
    if (!removed) return;
    if (ui.selectedTaskId === id) ui.selectedTaskId = null;
    if (ui.focusedTaskId === id) ui.focusedTaskId = null;
    showToast(`تم حذف "${removed.title}"`, { actionLabel: 'تراجع', onAction: () => store.undo() });
  }

  /* View Container Event Delegation */
  const viewContainer = document.getElementById('viewContainer');

  viewContainer.addEventListener('click', (e) => {
    const act = e.target.closest('[data-action]');
    if (act) {
      const action = act.dataset.action;
      const id = act.dataset.id;
      if (action === 'quran-tab') { ui.quranTab = act.dataset.tab; renderMain({ skipDetail: true }); return; }
      if (action === 'quran-split') { store.setQuranSplitMode(act.dataset.split); return; }
      if (action === 'quran-part') { store.toggleQuranPart(act.dataset.juz, ui.quranTab, Number(act.dataset.part)); return; }
      if (action === 'quran-whole') { store.toggleQuranWholeJuz(act.dataset.juz, ui.quranTab); return; }
      if (action === 'quran-to-today') {
        const juzNum = Number(act.dataset.juz);
        const q = store.getQuran();
        const item = q.juz.find((j) => j.num === juzNum);
        if (!item) return;
        const tabLabels = { mem: 'حفظ', rev: 'مراجعة', read: 'قراءة' };
        const actLabel = tabLabels[ui.quranTab] || 'ورد';
        const arr = item[ui.quranTab] || [false, false, false, false];
        let partLabel = '';
        if (q.splitMode === 'halves') {
          const h1 = arr[0] && arr[1];
          const h2 = arr[2] && arr[3];
          if (!h1) partLabel = 'النصف 1';
          else if (!h2) partLabel = 'النصف 2';
        } else {
          const idx = arr.findIndex((v) => !v);
          if (idx !== -1) partLabel = `ربع ${idx + 1}`;
        }
        const title = partLabel
          ? `${actLabel} الجزء ${juzNum} (${partLabel})`
          : `${actLabel} الجزء ${juzNum} كاملاً`;
        store.addTask({
          title,
          tags: ['قرآن'],
          dueDate: U.todayKey(),
          priority: 3
        });
        showToast(`تمت إضافة "${title}" إلى مهام اليوم 📅`);
        return;
      }
      if (action === 'quran-reset') {
        const t = act.dataset.tab;
        store.resetQuranCycle(t);
        showToast(t === 'read' ? 'بدأت ختمة جديدة 📖' : 'بدأت دورة مراجعة جديدة 🔁');
        return;
      }
      if (action === 'toggle-subtasks') {
        e.stopPropagation();
        if (ui.expandedTaskIds.has(id)) ui.expandedTaskIds.delete(id);
        else ui.expandedTaskIds.add(id);
        renderMain({ skipDetail: true });
        return;
      }
      if (action === 'delete-inline-subtask') {
        e.stopPropagation();
        store.deleteSubtask(act.dataset.taskId, act.dataset.subId);
        return;
      }
      if (action === 'toggle-inline-subtask') {
        e.stopPropagation();
        return;
      }
      if (action === 'toggle-complete') { e.stopPropagation(); handleToggleComplete(id, e); return; }
      if (action === 'toggle-pin') {
        e.stopPropagation();
        const t = store.getTask(id);
        if (t) store.updateTask(id, { pinned: !t.pinned });
        return;
      }
      if (action === 'delete-task') { e.stopPropagation(); handleDeleteTask(id); return; }
      if (action === 'focus-task') { e.stopPropagation(); openPomodoroForTask(id); return; }
      if (action === 'bulk-toggle') {
        e.stopPropagation();
        if (act.checked) ui.bulkIds.add(id);
        else ui.bulkIds.delete(id);
        updateHeaderAndToolbar();
        return;
      }
      if (action === 'select-task') {
        e.stopPropagation();
        if (ui.bulkMode) {
          if (ui.bulkIds.has(id)) ui.bulkIds.delete(id);
          else ui.bulkIds.add(id);
          renderMain({ skipDetail: true });
          return;
        }
        ui.selectedTaskId = id;
        ui.focusedTaskId = id;
        ui.notesPreview = false;
        renderMain();
        return;
      }
      if (action === 'cal-prev') {
        ui.calMonth--;
        if (ui.calMonth < 0) { ui.calMonth = 11; ui.calYear--; }
        renderMain({ skipDetail: true });
        return;
      }
      if (action === 'cal-next') {
        ui.calMonth++;
        if (ui.calMonth > 11) { ui.calMonth = 0; ui.calYear++; }
        renderMain({ skipDetail: true });
        return;
      }
      if (action === 'cal-today') {
        const now = new Date();
        ui.calYear = now.getFullYear();
        ui.calMonth = now.getMonth();
        renderMain({ skipDetail: true });
        return;
      }
    }

    if (e.target.closest('.inline-subtasks')) {
      e.stopPropagation();
      return;
    }

    const card = e.target.closest('.task-card[data-task-id]');
    if (card) {
      const id = card.dataset.taskId;
      if (ui.bulkMode) {
        if (ui.bulkIds.has(id)) ui.bulkIds.delete(id);
        else ui.bulkIds.add(id);
        renderMain({ skipDetail: true });
      } else {
        ui.selectedTaskId = id;
        ui.focusedTaskId = id;
        ui.notesPreview = false;
        renderMain();
      }
    }
  });

  viewContainer.addEventListener('change', (e) => {
    const act = e.target.closest('[data-action="toggle-inline-subtask"]');
    if (act) {
      e.stopPropagation();
      store.toggleSubtask(act.dataset.taskId, act.dataset.subId);
    }
  });

  viewContainer.addEventListener('submit', (e) => {
    const form = e.target.closest('[data-inline-subtask-form]');
    if (!form) return;
    e.preventDefault();
    e.stopPropagation();
    const taskId = form.dataset.inlineSubtaskForm;
    const input = form.querySelector('input');
    const val = input ? input.value.trim() : '';
    if (!val) return;
    store.addSubtask(taskId, val);
    setTimeout(() => {
      const nextInput = viewContainer.querySelector(`[data-inline-subtask-form="${taskId}"] input`);
      if (nextInput) nextInput.focus();
    }, 0);
  });

  /* Drag & Drop (List Reorder, Kanban Columns, Calendar Reschedule, Eisenhower Matrix) */
  let draggedTaskId = null;

  viewContainer.addEventListener('dragstart', (e) => {
    const el = e.target.closest('[data-task-id]');
    if (!el || ui.bulkMode) return;
    draggedTaskId = el.dataset.taskId;
    el.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', draggedTaskId);
  });

  viewContainer.addEventListener('dragend', () => {
    draggedTaskId = null;
    viewContainer.querySelectorAll('.dragging, .drag-over').forEach((n) => n.classList.remove('dragging', 'drag-over'));
  });

  viewContainer.addEventListener('dragover', (e) => {
    if (!draggedTaskId) return;
    const dropTarget = e.target.closest('[data-kanban-status], [data-cal-date], [data-matrix-quad], .task-card[data-task-id]');
    if (!dropTarget) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    viewContainer.querySelectorAll('.drag-over').forEach((n) => {
      if (n !== dropTarget) n.classList.remove('drag-over');
    });
    dropTarget.classList.add('drag-over');
  });

  viewContainer.addEventListener('drop', (e) => {
    if (!draggedTaskId) return;
    e.preventDefault();
    const id = draggedTaskId;
    draggedTaskId = null;
    viewContainer.querySelectorAll('.drag-over, .dragging').forEach((n) => n.classList.remove('drag-over', 'dragging'));

    // Kanban column
    const col = e.target.closest('[data-kanban-status]');
    if (col) {
      const status = col.dataset.kanbanStatus;
      const t = store.getTask(id);
      if (t && t.status !== status) {
        if (status === 'done') handleToggleComplete(id);
        else store.updateTask(id, { status });
      }
      return;
    }

    // Calendar date cell
    const calCell = e.target.closest('[data-cal-date]');
    if (calCell) {
      const newDate = calCell.dataset.calDate;
      store.updateTask(id, { dueDate: newDate });
      showToast(`تمت إعادة جدولة المهمة إلى ${U.formatRelativeDate(newDate)}`);
      return;
    }

    // Matrix quadrant
    const quad = e.target.closest('[data-matrix-quad]');
    if (quad) {
      const q = quad.dataset.matrixQuad;
      const today = U.todayKey();
      const later = U.addDays(today, 5);
      if (q === 'q1') store.updateTask(id, { priority: 4, dueDate: today });
      if (q === 'q2') store.updateTask(id, { priority: 3, dueDate: later });
      if (q === 'q3') store.updateTask(id, { priority: 2, dueDate: today });
      if (q === 'q4') store.updateTask(id, { priority: 1, dueDate: '' });
      return;
    }

    // List reorder
    const targetCard = e.target.closest('.task-card[data-task-id]');
    if (targetCard && ui.view === 'list' && store.state.settings.sortBy === 'manual') {
      const targetId = targetCard.dataset.taskId;
      if (targetId && targetId !== id) store.reorderTask(id, targetId);
    }
  });

  /* Detail Panel Events */
  const detailPanel = document.getElementById('detailPanel');

  detailPanel.addEventListener('click', (e) => {
    const previewBtn = e.target.closest('#toggleNotesPreviewBtn');
    if (previewBtn) {
      ui.notesPreview = !ui.notesPreview;
      renderMain();
      return;
    }
    const act = e.target.closest('[data-action]');
    if (!act) return;
    const action = act.dataset.action;
    const id = act.dataset.id || ui.selectedTaskId;
    if (action === 'close-detail') { ui.selectedTaskId = null; renderMain(); }
    if (action === 'toggle-complete') handleToggleComplete(id, e);
    if (action === 'toggle-pin') {
      const t = store.getTask(id);
      if (t) store.updateTask(id, { pinned: !t.pinned });
    }
    if (action === 'duplicate-task') {
      const copy = store.duplicateTask(id);
      if (copy) { ui.selectedTaskId = copy.id; showToast('تم إنشاء نسخة من المهمة'); }
    }
    if (action === 'archive-task') {
      const t = store.getTask(id);
      if (t) {
        store.updateTask(id, { archived: !t.archived });
        showToast(t.archived ? 'تمت استعادة المهمة من الأرشيف' : 'تمت أرشفة المهمة', { actionLabel: 'تراجع', onAction: () => store.undo() });
      }
    }
    if (action === 'delete-task') handleDeleteTask(id);
    if (action === 'focus-task') openPomodoroForTask(id);
    if (action === 'delete-subtask') store.deleteSubtask(act.dataset.taskId, act.dataset.subId);
  });

  detailPanel.addEventListener('change', (e) => {
    const tId = ui.selectedTaskId;
    if (!tId) return;
    const target = e.target;
    if (target.dataset.action === 'toggle-subtask') {
      store.toggleSubtask(target.dataset.taskId, target.dataset.subId);
      return;
    }
    if (target.id === 'detailStatus') {
      if (target.value === 'done' && store.getTask(tId)?.status !== 'done') handleToggleComplete(tId);
      else store.updateTask(tId, { status: target.value });
    }
    if (target.id === 'detailPriority') store.updateTask(tId, { priority: Number(target.value) });
    if (target.id === 'detailDueDate') store.updateTask(tId, { dueDate: target.value });
    if (target.id === 'detailDueTime') store.updateTask(tId, { dueTime: target.value });
    if (target.id === 'detailProject') store.updateTask(tId, { projectId: target.value || null });
    if (target.id === 'detailRecurrence') store.updateTask(tId, { recurrence: target.value });
    if (target.id === 'detailCustomInterval') store.updateTask(tId, { customIntervalDays: Math.max(1, Number(target.value) || 2) });
    if (target.id === 'detailReminder') store.updateTask(tId, { reminder: target.value });
    if (target.id === 'detailEstimate') store.updateTask(tId, { estimateMin: Math.max(0, Number(target.value) || 0) });
    if (target.id === 'detailTags') {
      const tags = target.value.split(/[\s,،]+/).map((s) => s.replace(/^#/, '').trim()).filter(Boolean);
      store.updateTask(tId, { tags: Array.from(new Set(tags)) });
    }
  });

  detailPanel.addEventListener('input', (e) => {
    const tId = ui.selectedTaskId;
    if (!tId) return;
    if (e.target.id === 'detailTitleInput') {
      const v = e.target.value;
      if (v.trim()) store.updateTask(tId, { title: v }, { recordUndo: false });
    }
    if (e.target.id === 'detailNotes') {
      store.updateTask(tId, { notes: e.target.value }, { recordUndo: false });
    }
  });

  detailPanel.addEventListener('submit', (e) => {
    if (e.target.id === 'addSubtaskForm') {
      e.preventDefault();
      const input = document.getElementById('newSubtaskInput');
      const val = input.value.trim();
      if (!val) return;
      store.addSubtask(e.target.dataset.taskId, val);
      input.value = '';
      setTimeout(() => document.getElementById('newSubtaskInput')?.focus(), 0);
    }
  });

  /* Pomodoro Timer */
  const pomo = {
    mode: 'focus', // focus | short | long
    running: false,
    remainingSec: store.state.settings.pomoFocusMin * 60,
    totalSec: store.state.settings.pomoFocusMin * 60,
    taskId: '',
    sessions: 0,
    intervalId: null
  };

  function getPomoDuration(mode) {
    if (mode === 'short') return (store.state.settings.pomoShortMin || 5) * 60;
    if (mode === 'long') return (store.state.settings.pomoLongMin || 15) * 60;
    return (store.state.settings.pomoFocusMin || 25) * 60;
  }

  function formatMMSS(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function renderPomo() {
    const txt = formatMMSS(pomo.remainingSec);
    document.getElementById('pomoTimeDisplay').textContent = txt;
    const badge = document.getElementById('sidebarTimerBadge');
    badge.hidden = !pomo.running;
    badge.textContent = txt;

    const ring = document.getElementById('pomoRingProgress');
    const circ = 2 * Math.PI * 52;
    ring.style.strokeDasharray = String(circ);
    const frac = pomo.totalSec > 0 ? pomo.remainingSec / pomo.totalSec : 0;
    ring.style.strokeDashoffset = String(circ * (1 - frac));

    document.getElementById('pomoToggleBtn').textContent = pomo.running ? 'إيقاف مؤقت' : 'بدء';
    document.getElementById('pomoSessionCount').textContent = `${pomo.sessions} جلسات`;
    document.querySelectorAll('.pomo-mode').forEach((b) => b.classList.toggle('active', b.dataset.mode === pomo.mode));

    const task = pomo.taskId ? store.getTask(pomo.taskId) : null;
    document.getElementById('pomoTaskLabel').textContent = task ? `مرتبط بـ: ${task.title}` : 'اختر مهمة لربط الوقت بها';
  }

  function refreshPomodoroTaskOptions() {
    const sel = document.getElementById('pomoTaskSelect');
    if (!sel) return;
    const pending = store.state.tasks.filter((t) => !t.archived && t.status !== 'done');
    sel.innerHTML = `<option value="">-- بدون مهمة محددة --</option>` +
      pending.map((t) => `<option value="${esc(t.id)}" ${pomo.taskId === t.id ? 'selected' : ''}>${esc(t.title)}</option>`).join('');
  }

  function stopPomo() {
    pomo.running = false;
    if (pomo.intervalId) { clearInterval(pomo.intervalId); pomo.intervalId = null; }
    renderPomo();
  }

  function switchPomoMode(mode) {
    stopPomo();
    pomo.mode = mode;
    pomo.totalSec = getPomoDuration(mode);
    pomo.remainingSec = pomo.totalSec;
    renderPomo();
  }

  function openPomodoroForTask(taskId) {
    pomo.taskId = taskId || '';
    document.getElementById('pomodoroWidget').hidden = false;
    refreshPomodoroTaskOptions();
    renderPomo();
  }

  document.getElementById('openPomodoroBtn').addEventListener('click', () => {
    const w = document.getElementById('pomodoroWidget');
    w.hidden = !w.hidden;
    if (!w.hidden) { refreshPomodoroTaskOptions(); renderPomo(); }
  });
  document.getElementById('closePomoBtn').addEventListener('click', () => {
    document.getElementById('pomodoroWidget').hidden = true;
  });
  document.getElementById('pomoTaskSelect').addEventListener('change', (e) => {
    pomo.taskId = e.target.value;
    renderPomo();
  });
  document.querySelectorAll('.pomo-mode').forEach((btn) => {
    btn.addEventListener('click', () => switchPomoMode(btn.dataset.mode));
  });
  document.getElementById('pomoResetBtn').addEventListener('click', () => switchPomoMode(pomo.mode));
  document.getElementById('pomoToggleBtn').addEventListener('click', () => {
    if (pomo.running) { stopPomo(); return; }
    pomo.running = true;
    renderPomo();
    pomo.intervalId = setInterval(() => {
      pomo.remainingSec -= 1;
      if (pomo.mode === 'focus' && pomo.taskId) {
        store.addTimeSpent(pomo.taskId, 1);
      }
      if (pomo.remainingSec <= 0) {
        stopPomo();
        if (store.state.settings.soundEnabled) {
          U.playBeep(880, 0.25, 0.16);
          setTimeout(() => U.playBeep(660, 0.3, 0.14), 260);
        }
        if (pomo.mode === 'focus') {
          pomo.sessions++;
          showToast('انتهت جلسة التركيز! حان وقت الاستراحة ☕');
          sendDesktopNotification('مهامي Pro', 'انتهت جلسة التركيز! خذ استراحة قصيرة.');
          switchPomoMode(pomo.sessions % 4 === 0 ? 'long' : 'short');
          renderMain();
        } else {
          showToast('انتهت الاستراحة! مستعد لجلسة جديدة؟ 💪');
          sendDesktopNotification('مهامي Pro', 'انتهت الاستراحة، حان وقت التركيز.');
          switchPomoMode('focus');
        }
      } else {
        renderPomo();
      }
    }, 1000);
  });

  /* Reminders & Desktop Notifications */
  function sendDesktopNotification(title, body) {
    if (!store.state.settings.notificationsEnabled) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    try { new Notification(title, { body, icon: './icon.svg' }); } catch {}
  }

  function checkReminders() {
    const now = Date.now();
    for (const t of store.state.tasks) {
      if (t.archived || t.status === 'done' || !t.reminder) continue;
      if (store.state.firedReminders[t.id] === t.reminder) continue;
      const ts = new Date(t.reminder).getTime();
      if (!isNaN(ts) && ts <= now && now - ts < 24 * 3600 * 1000) {
        store.markReminderFired(t.id, t.reminder);
        showToast(`🔔 تذكير: ${t.title}`, {
          duration: 8000,
          actionLabel: 'عرض',
          onAction: () => { ui.selectedTaskId = t.id; renderMain(); }
        });
        if (store.state.settings.soundEnabled) U.playBeep(580, 0.2, 0.12);
        sendDesktopNotification('تذكير مهمة — مهامي Pro', t.title);
      }
    }
  }
  setInterval(checkReminders, 30000);
  setTimeout(checkReminders, 2500);

  /* Generic Modal System */
  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalCard = document.getElementById('modalCard');

  function openModal(html) {
    modalCard.innerHTML = html;
    modalBackdrop.hidden = false;
  }
  function closeModal() {
    modalBackdrop.hidden = true;
    modalCard.innerHTML = '';
  }
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  function confirmModal(title, message, onConfirm, confirmLabel = 'تأكيد', danger = true) {
    openModal(`
      <div class="modal-header">
        <h2>${esc(title)}</h2>
        <button class="icon-btn icon-btn-sm" id="modalCloseBtn">✕</button>
      </div>
      <p style="margin:0;color:var(--text-muted)">${esc(message)}</p>
      <div class="modal-footer">
        <button class="btn btn-ghost" id="modalCancelBtn">إلغاء</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="modalConfirmBtn">${esc(confirmLabel)}</button>
      </div>
    `);
    document.getElementById('modalCloseBtn').onclick = closeModal;
    document.getElementById('modalCancelBtn').onclick = closeModal;
    document.getElementById('modalConfirmBtn').onclick = () => { closeModal(); onConfirm(); };
  }

  /* Project Create/Edit Modal */
  function openProjectModal(project) {
    const isEdit = Boolean(project);
    let selColor = project ? project.color : window.ACCENT_PRESETS[0];
    let selIcon = project ? (project.icon || '📁') : '📁';

    openModal(`
      <div class="modal-header">
        <h2>${isEdit ? 'تعديل المشروع' : 'مشروع جديد'}</h2>
        <button class="icon-btn icon-btn-sm" id="modalCloseBtn">✕</button>
      </div>
      <form id="projectForm" style="display:flex;flex-direction:column;gap:14px">
        <div class="field">
          <label for="projNameInput">اسم المشروع</label>
          <input id="projNameInput" type="text" required placeholder="مثال: تطوير التطبيق" value="${esc(project ? project.name : '')}">
        </div>
        <div class="field">
          <label>اللون</label>
          <div class="swatch-row" id="projColorRow">
            ${window.ACCENT_PRESETS.map((c) => `<button type="button" class="color-swatch ${c === selColor ? 'active' : ''}" data-color="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}
          </div>
        </div>
        <div class="field">
          <label>الأيقونة</label>
          <div class="emoji-grid" id="projEmojiRow">
            ${window.PROJECT_EMOJIS.map((em) => `<button type="button" class="emoji-btn ${em === selIcon ? 'active' : ''}" data-emoji="${em}">${em}</button>`).join('')}
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-ghost" id="modalCancelBtn">إلغاء</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'حفظ التغييرات' : 'إنشاء'}</button>
        </div>
      </form>
    `);

    document.getElementById('modalCloseBtn').onclick = closeModal;
    document.getElementById('modalCancelBtn').onclick = closeModal;
    document.getElementById('projColorRow').addEventListener('click', (e) => {
      const b = e.target.closest('[data-color]');
      if (!b) return;
      selColor = b.dataset.color;
      document.querySelectorAll('#projColorRow .color-swatch').forEach((n) => n.classList.toggle('active', n === b));
    });
    document.getElementById('projEmojiRow').addEventListener('click', (e) => {
      const b = e.target.closest('[data-emoji]');
      if (!b) return;
      selIcon = b.dataset.emoji;
      document.querySelectorAll('#projEmojiRow .emoji-btn').forEach((n) => n.classList.toggle('active', n === b));
    });
    document.getElementById('projectForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('projNameInput').value.trim();
      if (!name) return;
      if (isEdit) {
        store.updateProject(project.id, { name, color: selColor, icon: selIcon });
        showToast('تم تحديث المشروع');
      } else {
        const p = store.addProject({ name, color: selColor, icon: selIcon });
        if (p) { ui.navType = 'project'; ui.navId = p.id; }
        showToast('تم إنشاء المشروع');
      }
      closeModal();
    });
    setTimeout(() => document.getElementById('projNameInput')?.focus(), 0);
  }

  function confirmDeleteProject(id) {
    const p = store.getProject(id);
    if (!p) return;
    confirmModal(
      'حذف المشروع',
      `هل تريد حذف مشروع "${p.name}"؟ ستبقى المهام محفوظة بدون مشروع.`,
      () => {
        store.deleteProject(id);
        if (ui.navType === 'project' && ui.navId === id) {
          ui.navType = 'smart'; ui.navId = 'today';
        }
        showToast('تم حذف المشروع', { actionLabel: 'تراجع', onAction: () => store.undo() });
      },
      'حذف المشروع'
    );
  }

  /* Settings Modal */
  function openSettingsModal() {
    const st = store.state.settings;
    const notifPerm = ('Notification' in window) ? Notification.permission : 'unsupported';

    openModal(`
      <div class="modal-header">
        <h2>⚙️ الإعدادات والبيانات</h2>
        <button class="icon-btn icon-btn-sm" id="modalCloseBtn">✕</button>
      </div>

      <div class="settings-section">
        <h3>المظهر</h3>
        <div class="settings-row">
          <span>وضع السمة</span>
          <select id="setTheme">
            <option value="auto" ${st.theme === 'auto' ? 'selected' : ''}>تلقائي (حسب النظام)</option>
            <option value="light" ${st.theme === 'light' ? 'selected' : ''}>فاتح</option>
            <option value="dark" ${st.theme === 'dark' ? 'selected' : ''}>داكن</option>
          </select>
        </div>
        <div class="field">
          <label>لون التمييز</label>
          <div class="swatch-row" id="setAccentRow">
            ${window.ACCENT_PRESETS.map((c) => `<button type="button" class="color-swatch ${c === st.accent ? 'active' : ''}" data-color="${c}" style="background:${c}"></button>`).join('')}
          </div>
        </div>
        <div class="settings-row">
          <label class="checkbox-label"><input type="checkbox" id="setConfetti" ${st.confettiEnabled ? 'checked' : ''}><span>تأثير احتفال (Confetti) عند إكمال مهمة</span></label>
        </div>
        <div class="settings-row">
          <label class="checkbox-label"><input type="checkbox" id="setSound" ${st.soundEnabled ? 'checked' : ''}><span>تنبيهات صوتية خفيفة</span></label>
        </div>
      </div>

      <div class="settings-section">
        <h3>مؤقت بومودورو (بالدقائق)</h3>
        <div class="field-grid" style="grid-template-columns:repeat(3,1fr)">
          <div class="field"><label for="setPomoFocus">تركيز</label><input id="setPomoFocus" type="number" min="1" max="120" value="${st.pomoFocusMin}"></div>
          <div class="field"><label for="setPomoShort">راحة قصيرة</label><input id="setPomoShort" type="number" min="1" max="60" value="${st.pomoShortMin}"></div>
          <div class="field"><label for="setPomoLong">راحة طويلة</label><input id="setPomoLong" type="number" min="1" max="90" value="${st.pomoLongMin}"></div>
        </div>
      </div>

      <div class="settings-section">
        <h3>التذكيرات والإشعارات</h3>
        <div class="settings-row">
          <span style="font-size:12.5px;color:var(--text-muted)">حالة إذن المتصفح: <strong>${notifPerm === 'granted' ? 'مفعّل' : notifPerm === 'denied' ? 'مرفوض' : notifPerm === 'unsupported' ? 'غير مدعوم' : 'غير مطلوب بعد'}</strong></span>
          <button type="button" class="btn btn-ghost btn-sm" id="reqNotifBtn">تفعيل إشعارات المتصفح</button>
        </div>
      </div>

      <div class="settings-section">
        <h3>الاستيراد والتصدير والبيانات</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          <button type="button" class="btn btn-ghost btn-sm" id="exportJsonBtn">⬇ تصدير JSON</button>
          <button type="button" class="btn btn-ghost btn-sm" id="exportCsvBtn">📊 تصدير CSV</button>
          <button type="button" class="btn btn-ghost btn-sm" id="importJsonBtn">⬆ استيراد JSON</button>
          <button type="button" class="btn btn-ghost btn-sm" id="printModalBtn">🖨 طباعة</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px">
          ${store.state.hasDemoData ? `<button type="button" class="btn btn-ghost btn-sm" id="clearDemoBtn">حذف البيانات التجريبية</button>` : ''}
          <button type="button" class="btn btn-danger btn-sm" id="clearAllBtn">مسح جميع البيانات</button>
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-primary" id="modalCloseBtn2">تم</button>
      </div>
    `);

    document.getElementById('modalCloseBtn').onclick = closeModal;
    document.getElementById('modalCloseBtn2').onclick = closeModal;
    document.getElementById('setTheme').onchange = (e) => store.updateSettings({ theme: e.target.value });
    document.getElementById('setConfetti').onchange = (e) => store.updateSettings({ confettiEnabled: e.target.checked });
    document.getElementById('setSound').onchange = (e) => store.updateSettings({ soundEnabled: e.target.checked });

    document.getElementById('setAccentRow').addEventListener('click', (e) => {
      const b = e.target.closest('[data-color]');
      if (!b) return;
      store.updateSettings({ accent: b.dataset.color });
      document.querySelectorAll('#setAccentRow .color-swatch').forEach((n) => n.classList.toggle('active', n === b));
    });

    ['setPomoFocus', 'setPomoShort', 'setPomoLong'].forEach((id) => {
      document.getElementById(id).onchange = () => {
        store.updateSettings({
          pomoFocusMin: Math.max(1, Number(document.getElementById('setPomoFocus').value) || 25),
          pomoShortMin: Math.max(1, Number(document.getElementById('setPomoShort').value) || 5),
          pomoLongMin: Math.max(1, Number(document.getElementById('setPomoLong').value) || 15)
        });
        if (!pomo.running) switchPomoMode(pomo.mode);
      };
    });

    document.getElementById('reqNotifBtn').onclick = async () => {
      if (!('Notification' in window)) { showToast('المتصفح لا يدعم إشعارات سطح المكتب'); return; }
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        store.updateSettings({ notificationsEnabled: true });
        showToast('تم تفعيل الإشعارات بنجاح 🔔');
      } else {
        store.updateSettings({ notificationsEnabled: false });
        showToast('لم يتم منح إذن الإشعارات — ستظهر داخل التطبيق فقط');
      }
      openSettingsModal();
    };

    document.getElementById('exportJsonBtn').onclick = () => {
      U.downloadText(`todopro-backup-${U.todayKey()}.json`, store.exportJson(), 'application/json;charset=utf-8');
      showToast('تم تصدير النسخة الاحتياطية JSON');
    };
    document.getElementById('exportCsvBtn').onclick = () => {
      U.downloadText(`todopro-tasks-${U.todayKey()}.csv`, U.tasksToCsv(store.state.tasks, store.state.projects), 'text/csv;charset=utf-8');
      showToast('تم تصدير ملف CSV');
    };
    document.getElementById('importJsonBtn').onclick = () => document.getElementById('importFileInput').click();
    document.getElementById('printModalBtn').onclick = () => { closeModal(); setTimeout(() => window.print(), 120); };

    const demoBtn = document.getElementById('clearDemoBtn');
    if (demoBtn) {
      demoBtn.onclick = () => confirmModal('حذف البيانات التجريبية', 'سيتم حذف المهام والمشاريع التجريبية فقط مع الإبقاء على بياناتك.', () => {
        store.clearDemoData();
        showToast('تم حذف البيانات التجريبية', { actionLabel: 'تراجع', onAction: () => store.undo() });
      }, 'حذف التجريبية');
    }

    document.getElementById('clearAllBtn').onclick = () => confirmModal('مسح جميع البيانات', 'تحذير: سيتم مسح كافة المهام والمشاريع من هذا المتصفح. يمكنك التراجع فوراً بعد المسح.', () => {
      store.clearAllData();
      ui.selectedTaskId = null;
      showToast('تم مسح جميع البيانات', { actionLabel: 'تراجع', onAction: () => store.undo() });
    }, 'مسح الكل');
  }

  document.getElementById('settingsBtn').addEventListener('click', openSettingsModal);

  document.getElementById('importFileInput').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        store.importJson(String(reader.result || ''));
        closeModal();
        showToast('تم استيراد البيانات بنجاح!');
      } catch (err) {
        showToast(`فشل الاستيراد: ${err.message}`);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  });

  /* Shortcuts Help Modal */
  function openShortcutsModal() {
    const rows = [
      ['مهمة جديدة (إضافة سريعة)', 'N'],
      ['البحث الفوري', '/'],
      ['لوحة الأوامر السريعة', 'Ctrl + K'],
      ['تراجع / إعادة', 'Ctrl + Z / Y'],
      ['التبديل بين طرق العرض', '1 – 5'],
      ['تنقل بين المهام', '↑ / ↓'],
      ['إكمال المهمة المحددة', 'Space'],
      ['فتح تفاصيل المهمة', 'E'],
      ['حذف المهمة المحددة', 'Delete'],
      ['إغلاق اللوحات / النوافذ', 'Esc'],
      ['عرض هذه المساعدة', '?']
    ];
    openModal(`
      <div class="modal-header">
        <h2>⌨️ اختصارات لوحة المفاتيح</h2>
        <button class="icon-btn icon-btn-sm" id="modalCloseBtn">✕</button>
      </div>
      <div class="shortcuts-grid">
        ${rows.map(([label, key]) => `<div class="shortcut-row"><span>${esc(label)}</span><kbd>${esc(key)}</kbd></div>`).join('')}
      </div>
      <div class="modal-footer"><button class="btn btn-primary" id="modalCloseBtn2">إغلاق</button></div>
    `);
    document.getElementById('modalCloseBtn').onclick = closeModal;
    document.getElementById('modalCloseBtn2').onclick = closeModal;
  }

  document.getElementById('shortcutsBtn').addEventListener('click', openShortcutsModal);

  /* Command Palette (Ctrl+K) */
  const cmdModal = document.getElementById('cmdModal');
  const cmdInput = document.getElementById('cmdInput');
  const cmdResults = document.getElementById('cmdResults');

  function buildCmdItems(query) {
    const nq = U.normalizeAr((query || '').trim());
    const actions = [
      { icon: '➕', title: 'إضافة مهمة جديدة', meta: 'N', run: () => { if (ui.view === 'stats') ui.view = 'list'; renderMain(); quickInput.focus(); } },
      { icon: '📋', title: 'عرض القائمة', meta: '1', run: () => { ui.view = 'list'; renderMain(); } },
      { icon: '🗂️', title: 'عرض كانبان', meta: '2', run: () => { ui.view = 'kanban'; renderMain(); } },
      { icon: '📅', title: 'عرض التقويم', meta: '3', run: () => { ui.view = 'calendar'; renderMain(); } },
      { icon: '🎯', title: 'مصفوفة أيزنهاور', meta: '4', run: () => { ui.view = 'matrix'; renderMain(); } },
      { icon: '📊', title: 'لوحة الإحصائيات', meta: '5', run: () => { ui.view = 'stats'; renderMain(); } },
      { icon: '⏱️', title: 'فتح / إخفاء مؤقت بومودورو', meta: 'مؤقت', run: () => { document.getElementById('pomodoroWidget').hidden = !document.getElementById('pomodoroWidget').hidden; renderPomo(); } },
      { icon: '🌓', title: 'تبديل الوضع (فاتح / داكن / تلقائي)', meta: 'سمة', run: () => document.getElementById('themeToggleBtn').click() },
      { icon: '📁', title: 'إنشاء مشروع جديد', meta: 'مشروع', run: () => openProjectModal(null) },
      { icon: '⚙️', title: 'فتح الإعدادات والبيانات', meta: 'إعدادات', run: () => openSettingsModal() },
      { icon: '⌨️', title: 'اختصارات لوحة المفاتيح', meta: '?', run: () => openShortcutsModal() },
      { icon: '⬇', title: 'تصدير نسخة احتياطية JSON', meta: 'تصدير', run: () => U.downloadText(`todopro-backup-${U.todayKey()}.json`, store.exportJson(), 'application/json;charset=utf-8') }
    ];

    for (const s of V.SMART_LISTS) {
      actions.push({ icon: s.icon, title: `الانتقال إلى: ${s.label}`, meta: 'قائمة', run: () => { ui.navType = 'smart'; ui.navId = s.id; if (ui.view === 'stats') ui.view = 'list'; renderMain(); } });
    }
    for (const p of store.state.projects) {
      actions.push({ icon: p.icon || '📁', title: `مشروع: ${p.name}`, meta: 'مشروع', run: () => { ui.navType = 'project'; ui.navId = p.id; if (ui.view === 'stats') ui.view = 'list'; renderMain(); } });
    }
    if (nq) {
      for (const t of store.state.tasks.filter((x) => !x.archived).slice(0, 50)) {
        if (U.normalizeAr(t.title).includes(nq)) {
          actions.push({ icon: t.status === 'done' ? '✅' : '📝', title: t.title, meta: 'مهمة', run: () => { ui.selectedTaskId = t.id; renderMain(); } });
        }
      }
    }

    return nq ? actions.filter((a) => U.normalizeAr(a.title + ' ' + a.meta).includes(nq)) : actions;
  }

  function renderCmdResults() {
    if (!ui.cmdItems.length) {
      cmdResults.innerHTML = `<div style="padding:20px;text-align:center;color:var(--text-faint)">لا توجد أوامر مطابقة</div>`;
      return;
    }
    cmdResults.innerHTML = ui.cmdItems.slice(0, 24).map((item, i) => `
      <button type="button" class="cmd-item ${i === ui.cmdActiveIdx ? 'active' : ''}" data-cmd-idx="${i}">
        <span>${esc(item.icon)}</span>
        <span>${esc(item.title)}</span>
        <span class="cmd-meta">${esc(item.meta)}</span>
      </button>
    `).join('');
  }

  function openCmdPalette() {
    cmdModal.hidden = false;
    cmdInput.value = '';
    ui.cmdActiveIdx = 0;
    ui.cmdItems = buildCmdItems('');
    renderCmdResults();
    setTimeout(() => cmdInput.focus(), 0);
  }

  function closeCmdPalette() {
    cmdModal.hidden = true;
  }

  document.getElementById('cmdPaletteBtn').addEventListener('click', openCmdPalette);
  cmdModal.addEventListener('click', (e) => { if (e.target === cmdModal) closeCmdPalette(); });
  cmdInput.addEventListener('input', () => {
    ui.cmdItems = buildCmdItems(cmdInput.value);
    ui.cmdActiveIdx = 0;
    renderCmdResults();
  });
  cmdInput.addEventListener('keydown', (e) => {
    const shown = Math.min(ui.cmdItems.length, 24);
    if (e.key === 'ArrowDown' && shown) {
      e.preventDefault();
      ui.cmdActiveIdx = (ui.cmdActiveIdx + 1) % shown;
      renderCmdResults();
    } else if (e.key === 'ArrowUp' && shown) {
      e.preventDefault();
      ui.cmdActiveIdx = (ui.cmdActiveIdx - 1 + shown) % shown;
      renderCmdResults();
    } else if (e.key === 'Enter' && ui.cmdItems[ui.cmdActiveIdx]) {
      e.preventDefault();
      const fn = ui.cmdItems[ui.cmdActiveIdx].run;
      closeCmdPalette();
      fn();
    } else if (e.key === 'Escape') {
      closeCmdPalette();
    }
  });
  cmdResults.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cmd-idx]');
    if (!b) return;
    const item = ui.cmdItems[Number(b.dataset.cmdIdx)];
    closeCmdPalette();
    if (item) item.run();
  });

  /* Global Keyboard Shortcuts */
  document.addEventListener('keydown', (e) => {
    const isMod = e.ctrlKey || e.metaKey;
    const tag = (e.target.tagName || '').toLowerCase();
    const isEditing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;

    // Ctrl+K Command Palette (always)
    if (isMod && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (cmdModal.hidden) openCmdPalette();
      else closeCmdPalette();
      return;
    }

    // Undo / Redo when not typing inside text field
    if (isMod && !isEditing && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      if (store.undo()) showToast('تم التراجع');
      return;
    }
    if (isMod && !isEditing && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
      e.preventDefault();
      if (store.redo()) showToast('تمت الإعادة');
      return;
    }

    if (e.key === 'Escape') {
      if (!cmdModal.hidden) { closeCmdPalette(); return; }
      if (!modalBackdrop.hidden) { closeModal(); return; }
      if (ui.selectedTaskId) { ui.selectedTaskId = null; renderMain(); return; }
      toggleMobileSidebar(false);
      return;
    }

    if (isEditing || !cmdModal.hidden || !modalBackdrop.hidden) return;

    const key = e.key.toLowerCase();
    if (key === 'n') {
      e.preventDefault();
      if (ui.view === 'stats') ui.view = 'list';
      renderMain();
      quickInput.focus();
    } else if (e.key === '/') {
      e.preventDefault();
      searchInput.focus();
    } else if (e.key === '?') {
      e.preventDefault();
      openShortcutsModal();
    } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
      const views = ['list', 'kanban', 'calendar', 'matrix', 'stats'];
      ui.view = views[Number(e.key) - 1];
      renderMain({ skipDetail: true });
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const tasks = store.getFilteredTasks(ui);
      if (!tasks.length) return;
      e.preventDefault();
      const idx = tasks.findIndex((t) => t.id === ui.focusedTaskId);
      const next = e.key === 'ArrowDown'
        ? (idx < tasks.length - 1 ? idx + 1 : 0)
        : (idx > 0 ? idx - 1 : tasks.length - 1);
      ui.focusedTaskId = tasks[next].id;
      renderMain({ skipDetail: true });
    } else if (e.key === ' ' && ui.focusedTaskId) {
      e.preventDefault();
      handleToggleComplete(ui.focusedTaskId);
    } else if (key === 'e' && ui.focusedTaskId) {
      e.preventDefault();
      ui.selectedTaskId = ui.focusedTaskId;
      renderMain();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && ui.focusedTaskId) {
      e.preventDefault();
      handleDeleteTask(ui.focusedTaskId);
    }
  });

  /* Firebase Cloud Sync */
  let firebaseSync = null;

  function updateSyncButtonUI(info) {
    const iconEl = document.getElementById('syncBtnIcon');
    const textEl = document.getElementById('syncBtnText');
    if (!iconEl || !textEl) return;
    const map = {
      'synced': '✅',
      'syncing': '🔄',
      'offline': '📴',
      'error': '⚠️',
      'signed-out': '☁️',
      'idle': '☁️'
    };
    iconEl.textContent = map[info.status] || '☁️';
    textEl.textContent = info.user
      ? (info.status === 'synced' ? 'متزامن' : info.text)
      : 'المزامنة السحابية';
  }

  function openSyncModal() {
    if (!firebaseSync || !firebaseSync.available) {
      openModal(`
        <div class="modal-header">
          <h2>☁️ المزامنة السحابية</h2>
          <button class="icon-btn icon-btn-sm" id="modalCloseBtn">✕</button>
        </div>
        <p style="margin:0;color:var(--text-muted)">تعذّر تحميل Firebase. تأكد من اتصالك بالإنترنت ثم أعد تحميل الصفحة.</p>
        <div class="modal-footer"><button class="btn btn-primary" id="modalCloseBtn2">إغلاق</button></div>
      `);
      document.getElementById('modalCloseBtn').onclick = closeModal;
      document.getElementById('modalCloseBtn2').onclick = closeModal;
      return;
    }

    const user = firebaseSync.user;
    if (user) {
      openModal(`
        <div class="modal-header">
          <h2>☁️ الحساب والمزامنة السحابية</h2>
          <button class="icon-btn icon-btn-sm" id="modalCloseBtn">✕</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px">
          <div style="padding:12px;border-radius:10px;background:var(--bg-subtle);border:1px solid var(--border)">
            <div style="font-weight:700">${esc(user.displayName || 'مستخدم مهامي Pro')}</div>
            <div style="font-size:12.5px;color:var(--text-muted)">${esc(user.email || '')}</div>
            <div style="margin-top:6px;font-size:12px">الحالة: <strong>${esc(firebaseSync.statusText)}</strong></div>
            ${firebaseSync.lastError ? `<div style="margin-top:4px;font-size:11.5px;color:var(--danger)">${esc(firebaseSync.lastError)}</div>` : ''}
          </div>
          <p style="margin:0;font-size:12.5px;color:var(--text-muted)">
            تتم مزامنة مهامك ومشاريعك تلقائياً وفورياً بين جميع أجهزتك المسجّلة بنفس هذا الحساب.
          </p>
        </div>
        <div class="modal-footer" style="justify-content:space-between">
          <button type="button" class="btn btn-danger btn-sm" id="fbSignOutBtn">تسجيل الخروج</button>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-ghost btn-sm" id="fbPushNowBtn">مزامنة الآن</button>
            <button type="button" class="btn btn-primary btn-sm" id="modalCloseBtn2">إغلاق</button>
          </div>
        </div>
      `);
      document.getElementById('modalCloseBtn').onclick = closeModal;
      document.getElementById('modalCloseBtn2').onclick = closeModal;
      document.getElementById('fbPushNowBtn').onclick = async () => {
        await firebaseSync.pushNow();
        showToast('تمت المزامنة السحابية');
        openSyncModal();
      };
      document.getElementById('fbSignOutBtn').onclick = async () => {
        await firebaseSync.signOut();
        closeModal();
        showToast('تم تسجيل الخروج من الحساب السحابي');
      };
      return;
    }

    openModal(`
      <div class="modal-header">
        <h2>☁️ تسجيل الدخول للمزامنة</h2>
        <button class="icon-btn icon-btn-sm" id="modalCloseBtn">✕</button>
      </div>
      <p style="margin:0 0 12px;font-size:12.5px;color:var(--text-muted)">
        سجّل دخولك أو أنشئ حساباً مجانياً لمزامنة مهامك تلقائياً بين الكمبيوتر والهاتف.
      </p>
      <form id="fbAuthForm" style="display:flex;flex-direction:column;gap:10px">
        <div class="field">
          <label for="fbEmail">البريد الإلكتروني</label>
          <input id="fbEmail" type="email" required placeholder="name@example.com">
        </div>
        <div class="field">
          <label for="fbPassword">كلمة المرور</label>
          <input id="fbPassword" type="password" required minlength="6" placeholder="6 أحرف على الأقل">
        </div>
        <div id="fbAuthError" style="color:var(--danger);font-size:12px" hidden></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="submit" class="btn btn-primary" style="flex:1" id="fbSignInBtn">تسجيل الدخول</button>
          <button type="button" class="btn btn-ghost" style="flex:1" id="fbSignUpBtn">إنشاء حساب جديد</button>
        </div>
      </form>
      <div style="text-align:center;margin:12px 0;color:var(--text-faint);font-size:12px">أو</div>
      <button type="button" class="btn btn-ghost btn-block" id="fbGoogleBtn">الدخول بحساب Google</button>
    `);

    const errEl = document.getElementById('fbAuthError');
    const showAuthErr = (err) => {
      errEl.hidden = false;
      errEl.textContent = err?.message || 'حدث خطأ أثناء تسجيل الدخول';
    };

    document.getElementById('modalCloseBtn').onclick = closeModal;
    document.getElementById('fbAuthForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.hidden = true;
      try {
        await firebaseSync.signInEmail(
          document.getElementById('fbEmail').value.trim(),
          document.getElementById('fbPassword').value
        );
        closeModal();
        showToast('تم تسجيل الدخول وبدأت المزامنة السحابية ✅');
      } catch (err) {
        showAuthErr(err);
      }
    });
    document.getElementById('fbSignUpBtn').addEventListener('click', async () => {
      errEl.hidden = true;
      const email = document.getElementById('fbEmail').value.trim();
      const pass = document.getElementById('fbPassword').value;
      if (!email || pass.length < 6) {
        showAuthErr({ message: 'أدخل بريداً صحيحاً وكلمة مرور من 6 أحرف على الأقل' });
        return;
      }
      try {
        await firebaseSync.signUpEmail(email, pass);
        closeModal();
        showToast('تم إنشاء الحساب ورفع مهامك إلى السحابة 🎉');
      } catch (err) {
        showAuthErr(err);
      }
    });
    document.getElementById('fbGoogleBtn').addEventListener('click', async () => {
      errEl.hidden = true;
      try {
        await firebaseSync.signInGoogle();
        closeModal();
        showToast('تم تسجيل الدخول بحساب Google ✅');
      } catch (err) {
        showAuthErr(err);
      }
    });
  }

  function updateFriendsBadge(unreadCount) {
    const badge = document.getElementById('friendsAlertBadge');
    if (!badge) return;
    const n = Number(unreadCount || 0);
    badge.hidden = n <= 0;
    badge.textContent = String(n);
  }

  function openFriendsModal() {
    if (!firebaseSync || !firebaseSync.user) {
      openSyncModal();
      showToast('سجّل الدخول أولاً لإضافة أصدقائك ومتابعة التقدّم معاً');
      return;
    }

    firebaseSync.markCheersRead();
    const myCode = firebaseSync.friendCode || '';
    const friends = firebaseSync.friends || [];
    const cheers = firebaseSync.cheers || [];

    const friendCards = friends.length
      ? friends.map((f) => {
          const p = firebaseSync.friendProfiles.get(f.friendUid) || {};
          const name = p.displayName || f.displayName || 'صديق';
          const todayCount = p.completedToday ?? 0;
          const weekCount = p.completedWeek ?? 0;
          const streak = p.streak ?? 0;
          const rate = p.completionRate ?? 0;
          return `<div style="padding:12px;border:1px solid var(--border);border-radius:12px;background:var(--bg-subtle);display:flex;flex-direction:column;gap:8px">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
              <div>
                <strong>${esc(name)}</strong>
                <div style="font-size:11.5px;color:var(--text-faint)">${esc(f.friendCode || '')}</div>
              </div>
              <button type="button" class="icon-btn icon-btn-xs" data-remove-friend="${esc(f.friendUid)}" title="إزالة الصديق">✕</button>
            </div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;font-size:12px">
              <span class="badge">اليوم: ${todayCount}</span>
              <span class="badge">الأسبوع: ${weekCount}</span>
              <span class="badge">السلسلة: ${streak} 🔥</span>
              <span class="badge">الإنجاز: ${rate}%</span>
            </div>
            <div class="progress-track"><div class="progress-fill" style="width:${Math.min(100, rate)}%;background:var(--success)"></div></div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" data-cheer-uid="${esc(f.friendUid)}" data-cheer-emoji="👏" data-cheer-msg="أحسنت! استمر في التقدّم 👏">👏 أحسنت</button>
              <button type="button" class="btn btn-ghost btn-sm" data-cheer-uid="${esc(f.friendUid)}" data-cheer-emoji="🔥" data-cheer-msg="عاش! نشاط رائع اليوم 🔥">🔥 عاش</button>
              <button type="button" class="btn btn-ghost btn-sm" data-cheer-uid="${esc(f.friendUid)}" data-cheer-emoji="💪" data-cheer-msg="كمل بقوة، أنا أشاهد تقدمك 💪">💪 كمل</button>
            </div>
          </div>`;
        }).join('')
      : `<div style="text-align:center;padding:18px;color:var(--text-faint);border:1.5px dashed var(--border);border-radius:12px;font-size:13px">لا يوجد شركاء إنجاز بعد — شارك كودك مع صديقك أو أضف كوده بالأسفل!</div>`;

    const cheerRows = cheers.length
      ? cheers.slice(0, 6).map((c) => `
          <div style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:8px;background:var(--bg-subtle);font-size:12.5px">
            <span style="font-size:18px">${esc(c.emoji || '👏')}</span>
            <div style="flex:1;min-width:0">
              <strong>${esc(c.fromName || 'صديق')}</strong>: ${esc(c.message || '')}
            </div>
          </div>
        `).join('')
      : `<div style="font-size:12px;color:var(--text-faint)">لا توجد رسائل تشجيع بعد</div>`;

    openModal(`
      <div class="modal-header">
        <h2>🤝 شركاء الإنجاز</h2>
        <button class="icon-btn icon-btn-sm" id="modalCloseBtn">✕</button>
      </div>
      <div style="display:flex;flex-direction:column;gap:14px">
        <div style="padding:10px 12px;border-radius:10px;background:var(--accent-soft);border:1px solid var(--accent-border);display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <div style="font-size:12.5px">كودك لمشاركته مع أصدقائك: <strong style="direction:ltr;display:inline-block">${esc(myCode)}</strong></div>
          <button type="button" class="btn btn-primary btn-sm" id="copyMyCodeBtn">نسخ الكود</button>
        </div>

        <form id="addFriendForm" style="display:flex;gap:8px">
          <input id="friendCodeInput" type="text" placeholder="أدخل كود الصديق (مثال: MH-ABC123)" style="flex:1;padding:7px 10px;border:1px solid var(--border);border-radius:9px;background:var(--bg-subtle);direction:ltr">
          <button type="submit" class="btn btn-primary btn-sm">إضافة</button>
        </form>

        <div style="display:flex;flex-direction:column;gap:8px">
          <strong style="font-size:13px">أصدقاؤك (${friends.length})</strong>
          ${friendCards}
        </div>

        <div style="display:flex;flex-direction:column;gap:6px">
          <strong style="font-size:13px">آخر رسائل التشجيع</strong>
          ${cheerRows}
        </div>
      </div>
      <div class="modal-footer"><button class="btn btn-primary btn-sm" id="modalCloseBtn2">إغلاق</button></div>
    `);

    modalCard.dataset.modalType = 'friends';
    document.getElementById('modalCloseBtn').onclick = () => { modalCard.dataset.modalType = ''; closeModal(); };
    document.getElementById('modalCloseBtn2').onclick = () => { modalCard.dataset.modalType = ''; closeModal(); };

    document.getElementById('copyMyCodeBtn').onclick = async () => {
      try {
        await navigator.clipboard.writeText(myCode);
        showToast(`تم نسخ الكود: ${myCode}`);
      } catch {
        showToast(`كودك: ${myCode}`);
      }
    };

    document.getElementById('addFriendForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const input = document.getElementById('friendCodeInput');
      try {
        const added = await firebaseSync.addFriendByCode(input.value);
        input.value = '';
        showToast(`تمت إضافة "${added.displayName || 'صديق'}" 🎉`);
        openFriendsModal();
      } catch (err) {
        showToast(err?.message || 'تعذرت إضافة الصديق');
      }
    });

    modalCard.querySelectorAll('[data-cheer-uid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await firebaseSync.sendCheer(btn.dataset.cheerUid, btn.dataset.cheerEmoji, btn.dataset.cheerMsg);
          showToast('تم إرسال التشجيع لصديقك 🎉');
        } catch (err) {
          showToast(err?.message || 'فشل إرسال التشجيع');
        }
      });
    });

    modalCard.querySelectorAll('[data-remove-friend]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        await firebaseSync.removeFriend(btn.dataset.removeFriend);
        showToast('تمت إزالة الصديق');
        openFriendsModal();
      });
    });
  }

  document.getElementById('openSyncBtn').addEventListener('click', openSyncModal);
  document.getElementById('openFriendsBtn').addEventListener('click', openFriendsModal);

  window.addEventListener('todopro:friends-updated', () => {
    if (!modalBackdrop.hidden && modalCard.dataset.modalType === 'friends') {
      openFriendsModal();
    }
  });

  if (window.FirebaseSync) {
    firebaseSync = new window.FirebaseSync(
      store,
      (info) => {
        updateSyncButtonUI(info);
        updateFriendsBadge(info.unreadCheers);
      },
      (cheer) => {
        showToast(`${cheer.emoji || '👏'} ${cheer.fromName || 'صديق'}: ${cheer.message || ''}`, { duration: 7000 });
        if (store.state.settings.soundEnabled) U.playBeep(820, 0.16, 0.1);
        if (store.state.settings.confettiEnabled) U.launchConfetti();
      }
    );
    store.subscribe((_state, reason) => {
      if (reason !== 'remote-sync' && reason !== 'timer-tick') {
        firebaseSync.schedulePush();
      }
    });
  }

  /* PWA Service Worker (only on http/https) */
  if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  /* Initial boot */
  applyTheme();
  renderPomo();
  renderMain();
})();
