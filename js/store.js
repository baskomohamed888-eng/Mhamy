/* Data Store: state, localStorage persistence, migrations, seed data, undo/redo, stats */
(function (global) {
  'use strict';

  const U = global.TodoUtils;
  const STORAGE_KEY = 'todopro.v1';
  const SCHEMA_VERSION = 1;
  const MAX_HISTORY = 40;

  const ACCENT_PRESETS = [
    '#6366f1', '#3b82f6', '#0ea5e9', '#10b981',
    '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#8b5cf6'
  ];

  const PROJECT_EMOJIS = ['📁', '💼', '🚀', '🏠', '📚', '💡', '🎯', '🛒', '💪', '🎨', '🔧', '💰', '✈️', '🌱', '⚡', '🧠'];

  function defaultQuranState() {
    const juz = [];
    for (let i = 1; i <= 30; i++) {
      juz.push({
        num: i,
        mem: [false, false, false, false],
        rev: [false, false, false, false],
        read: [false, false, false, false],
        lastRevAt: null
      });
    }
    return {
      splitMode: 'quarters', // 'quarters' | 'halves'
      khatmahCount: 0,
      history: {},
      juz
    };
  }

  function defaultSettings() {
    return {
      theme: 'auto', // 'light' | 'dark' | 'auto'
      accent: '#6366f1',
      sortBy: 'manual',
      groupBy: 'none',
      pomoFocusMin: 25,
      pomoShortMin: 5,
      pomoLongMin: 15,
      soundEnabled: true,
      confettiEnabled: true,
      notificationsEnabled: false,
      quran: defaultQuranState()
    };
  }

  function buildSeedState() {
    const today = U.todayKey();
    const tomorrow = U.addDays(today, 1);
    const in3 = U.addDays(today, 3);
    const in5 = U.addDays(today, 5);
    const yesterday = U.addDays(today, -1);
    const twoDaysAgo = U.addDays(today, -2);

    const projects = [
      { id: 'proj_work', name: 'العمل', color: '#6366f1', icon: '💼', isDemo: true },
      { id: 'proj_personal', name: 'شخصي', color: '#10b981', icon: '🏠', isDemo: true },
      { id: 'proj_learn', name: 'التطوير والتعلم', color: '#f59e0b', icon: '📚', isDemo: true },
      { id: 'proj_health', name: 'الصحة', color: '#ec4899', icon: '💪', isDemo: true }
    ];

    const nowIso = new Date().toISOString();

    const tasks = [
      {
        id: 't_demo_1',
        title: 'مراجعة خطة إطلاق المشروع للربع الجديد',
        notes: 'تأكد من مراجعة **أولويات الفريق** ومواعيد التسليم:\n- تحديث الجدول الزمني\n- تأكيد الميزانية\n- إرسال الملخص للإدارة',
        projectId: 'proj_work',
        tags: ['عمل', 'مهم'],
        priority: 4,
        status: 'in-progress',
        dueDate: today,
        dueTime: '14:00',
        reminder: '',
        recurrence: 'none',
        customIntervalDays: 2,
        subtasks: [
          { id: 'st1', title: 'مراجعة مؤشرات الأداء', done: true },
          { id: 'st2', title: 'إعداد عرض الشرائح', done: false },
          { id: 'st3', title: 'مناقشة الميزانية مع المدير', done: false }
        ],
        createdAt: nowIso,
        completedAt: null,
        order: 0,
        estimateMin: 60,
        timeSpentSec: 1500,
        pinned: true,
        archived: false,
        isDemo: true
      },
      {
        id: 't_demo_2',
        title: 'إرسال التقرير الأسبوعي للعميل',
        notes: 'تضمين الإنجازات والخطوات القادمة للأسبوع المقبل.',
        projectId: 'proj_work',
        tags: ['عمل', 'تقارير'],
        priority: 3,
        status: 'todo',
        dueDate: today,
        dueTime: '17:00',
        reminder: '',
        recurrence: 'weekly',
        customIntervalDays: 7,
        subtasks: [],
        createdAt: nowIso,
        completedAt: null,
        order: 1,
        estimateMin: 30,
        timeSpentSec: 0,
        pinned: false,
        archived: false,
        isDemo: true
      },
      {
        id: 't_demo_3',
        title: 'ممارسة رياضة المشي لمدة 30 دقيقة',
        notes: 'يفضل في الحديقة القريبة بعد العصر.',
        projectId: 'proj_health',
        tags: ['صحة', 'عادة'],
        priority: 2,
        status: 'todo',
        dueDate: today,
        dueTime: '18:30',
        reminder: '',
        recurrence: 'daily',
        customIntervalDays: 1,
        subtasks: [],
        createdAt: nowIso,
        completedAt: null,
        order: 2,
        estimateMin: 30,
        timeSpentSec: 0,
        pinned: false,
        archived: false,
        isDemo: true
      },
      {
        id: 't_demo_4',
        title: 'سداد فاتورة الإنترنت المنزلية',
        notes: '',
        projectId: 'proj_personal',
        tags: ['مالية'],
        priority: 4,
        status: 'todo',
        dueDate: yesterday,
        dueTime: '',
        reminder: '',
        recurrence: 'monthly',
        customIntervalDays: 30,
        subtasks: [],
        createdAt: nowIso,
        completedAt: null,
        order: 3,
        estimateMin: 10,
        timeSpentSec: 0,
        pinned: false,
        archived: false,
        isDemo: true
      },
      {
        id: 't_demo_5',
        title: 'إنهاء فصل البرمجة غير المتزامنة في الدورة',
        notes: 'تطبيق الأمثلة العملية وحل التمارين النهائية.',
        projectId: 'proj_learn',
        tags: ['تعلم', 'تطوير'],
        priority: 2,
        status: 'todo',
        dueDate: tomorrow,
        dueTime: '20:00',
        reminder: '',
        recurrence: 'none',
        customIntervalDays: 2,
        subtasks: [
          { id: 'st4', title: 'مشاهدة الدرس الأول', done: true },
          { id: 'st5', title: 'كتابة المشروع التطبيقي', done: false }
        ],
        createdAt: nowIso,
        completedAt: null,
        order: 4,
        estimateMin: 90,
        timeSpentSec: 600,
        pinned: false,
        archived: false,
        isDemo: true
      },
      {
        id: 't_demo_6',
        title: 'شراء مستلزمات المنزل الأسبوعية',
        notes: '- خضروات وفواكه\n- قهوة وشاي\n- مستلزمات تنظيف',
        projectId: 'proj_personal',
        tags: ['تسوق'],
        priority: 1,
        status: 'todo',
        dueDate: in3,
        dueTime: '',
        reminder: '',
        recurrence: 'none',
        customIntervalDays: 2,
        subtasks: [],
        createdAt: nowIso,
        completedAt: null,
        order: 5,
        estimateMin: 45,
        timeSpentSec: 0,
        pinned: false,
        archived: false,
        isDemo: true
      },
      {
        id: 't_demo_7',
        title: 'قراءة 25 صفحة من كتاب العادات الذرية',
        notes: 'تلخيص أهم النقاط في دفتر الملاحظات.',
        projectId: 'proj_learn',
        tags: ['قراءة', 'تعلم'],
        priority: 1,
        status: 'todo',
        dueDate: in5,
        dueTime: '',
        reminder: '',
        recurrence: 'none',
        customIntervalDays: 2,
        subtasks: [],
        createdAt: nowIso,
        completedAt: null,
        order: 6,
        estimateMin: 40,
        timeSpentSec: 0,
        pinned: false,
        archived: false,
        isDemo: true
      },
      {
        id: 't_demo_8',
        title: 'ترتيب المكتب وتنظيم الملفات الرقمية',
        notes: '',
        projectId: 'proj_work',
        tags: ['تنظيم'],
        priority: 2,
        status: 'done',
        dueDate: today,
        dueTime: '',
        reminder: '',
        recurrence: 'none',
        customIntervalDays: 2,
        subtasks: [],
        createdAt: new Date(Date.now() - 86400000).toISOString(),
        completedAt: new Date().toISOString(),
        order: 7,
        estimateMin: 25,
        timeSpentSec: 1200,
        pinned: false,
        archived: false,
        isDemo: true
      },
      {
        id: 't_demo_9',
        title: 'فحص دوري لدى طبيب الأسنان',
        notes: '',
        projectId: 'proj_health',
        tags: ['صحة'],
        priority: 3,
        status: 'done',
        dueDate: yesterday,
        dueTime: '',
        reminder: '',
        recurrence: 'none',
        customIntervalDays: 2,
        subtasks: [],
        createdAt: new Date(Date.now() - 3 * 86400000).toISOString(),
        completedAt: new Date(Date.now() - 86400000).toISOString(),
        order: 8,
        estimateMin: 45,
        timeSpentSec: 0,
        pinned: false,
        archived: false,
        isDemo: true
      },
      {
        id: 't_demo_10',
        title: 'تجربة أداة التصميم الجديدة مع الفريق',
        notes: '',
        projectId: 'proj_learn',
        tags: ['تطوير'],
        priority: 1,
        status: 'done',
        dueDate: twoDaysAgo,
        dueTime: '',
        reminder: '',
        recurrence: 'none',
        customIntervalDays: 2,
        subtasks: [],
        createdAt: new Date(Date.now() - 4 * 86400000).toISOString(),
        completedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
        order: 9,
        estimateMin: 30,
        timeSpentSec: 900,
        pinned: false,
        archived: false,
        isDemo: true
      }
    ];

    return {
      version: SCHEMA_VERSION,
      hasDemoData: true,
      tasks,
      projects,
      tags: [],
      settings: defaultSettings(),
      firedReminders: {}
    };
  }

  function migrate(raw) {
    if (!raw || typeof raw !== 'object') return buildSeedState();
    const s = Object.assign({
      version: SCHEMA_VERSION,
      hasDemoData: false,
      tasks: [],
      projects: [],
      tags: [],
      settings: defaultSettings(),
      firedReminders: {}
    }, raw);
    s.settings = Object.assign(defaultSettings(), raw.settings || {});
    if (!s.settings.quran || !Array.isArray(s.settings.quran.juz) || s.settings.quran.juz.length !== 30) {
      s.settings.quran = defaultQuranState();
    }
    s.tasks = Array.isArray(raw.tasks) ? raw.tasks.map((t, idx) => normalizeTask(t, idx)) : [];
    s.projects = Array.isArray(raw.projects) ? raw.projects : [];
    s.tags = Array.isArray(raw.tags) ? raw.tags : [];
    s.firedReminders = raw.firedReminders && typeof raw.firedReminders === 'object' ? raw.firedReminders : {};
    s.version = SCHEMA_VERSION;
    return s;
  }

  function normalizeTask(t, fallbackOrder = 0) {
    return {
      id: t.id || U.uid('t'),
      title: String(t.title || 'مهمة بدون عنوان'),
      notes: String(t.notes || ''),
      projectId: t.projectId || null,
      tags: Array.isArray(t.tags) ? t.tags.filter(Boolean).map(String) : [],
      priority: [0, 1, 2, 3, 4].includes(Number(t.priority)) ? Number(t.priority) : 0,
      status: ['todo', 'in-progress', 'done'].includes(t.status) ? t.status : 'todo',
      dueDate: t.dueDate || '',
      dueTime: t.dueTime || '',
      reminder: t.reminder || '',
      recurrence: ['none', 'daily', 'weekly', 'monthly', 'yearly', 'custom'].includes(t.recurrence) ? t.recurrence : 'none',
      customIntervalDays: Math.max(1, Number(t.customIntervalDays) || 2),
      subtasks: Array.isArray(t.subtasks) ? t.subtasks.map((st) => ({
        id: st.id || U.uid('st'),
        title: String(st.title || ''),
        done: Boolean(st.done)
      })) : [],
      createdAt: t.createdAt || new Date().toISOString(),
      completedAt: t.completedAt || null,
      order: typeof t.order === 'number' ? t.order : fallbackOrder,
      estimateMin: Math.max(0, Number(t.estimateMin) || 0),
      timeSpentSec: Math.max(0, Number(t.timeSpentSec) || 0),
      pinned: Boolean(t.pinned),
      archived: Boolean(t.archived),
      isDemo: Boolean(t.isDemo)
    };
  }

  class TodoStore {
    constructor() {
      this.state = this._load();
      this.undoStack = [];
      this.redoStack = [];
      this.listeners = new Set();
    }

    _load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          const seed = buildSeedState();
          localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
          return seed;
        }
        return migrate(JSON.parse(raw));
      } catch {
        return buildSeedState();
      }
    }

    _save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
      } catch {}
    }

    _snapshot() {
      return U.clone({
        tasks: this.state.tasks,
        projects: this.state.projects,
        tags: this.state.tags,
        hasDemoData: this.state.hasDemoData
      });
    }

    _pushUndo() {
      this.undoStack.push(this._snapshot());
      if (this.undoStack.length > MAX_HISTORY) this.undoStack.shift();
      this.redoStack = [];
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit(reason = 'update') {
      this._save();
      for (const fn of this.listeners) fn(this.state, reason);
    }

    canUndo() { return this.undoStack.length > 0; }
    canRedo() { return this.redoStack.length > 0; }

    undo() {
      if (!this.undoStack.length) return false;
      this.redoStack.push(this._snapshot());
      const prev = this.undoStack.pop();
      this.state.tasks = prev.tasks;
      this.state.projects = prev.projects;
      this.state.tags = prev.tags;
      this.state.hasDemoData = prev.hasDemoData;
      this.emit('undo');
      return true;
    }

    redo() {
      if (!this.redoStack.length) return false;
      this.undoStack.push(this._snapshot());
      const next = this.redoStack.pop();
      this.state.tasks = next.tasks;
      this.state.projects = next.projects;
      this.state.tags = next.tags;
      this.state.hasDemoData = next.hasDemoData;
      this.emit('redo');
      return true;
    }

    getTask(id) {
      return this.state.tasks.find((t) => t.id === id) || null;
    }

    getProject(id) {
      return this.state.projects.find((p) => p.id === id) || null;
    }

    getAllTagNames() {
      const counts = new Map();
      for (const t of this.state.tasks) {
        if (t.archived) continue;
        for (const tag of (t.tags || [])) {
          counts.set(tag, (counts.get(tag) || 0) + 1);
        }
      }
      return Array.from(counts.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ar'));
    }

    addTask(partial) {
      this._pushUndo();
      const maxOrder = this.state.tasks.reduce((m, t) => Math.max(m, t.order || 0), -1);
      const task = normalizeTask(Object.assign({
        id: U.uid('t'),
        createdAt: new Date().toISOString(),
        order: maxOrder + 1
      }, partial), maxOrder + 1);
      this.state.tasks.unshift(task);
      this.emit('task-add');
      return task;
    }

    updateTask(id, patch, opts = { recordUndo: true }) {
      const idx = this.state.tasks.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      if (opts.recordUndo !== false) this._pushUndo();
      const current = this.state.tasks[idx];
      const next = Object.assign({}, current, patch);
      if (patch.status === 'done' && current.status !== 'done') {
        next.completedAt = new Date().toISOString();
      } else if (patch.status && patch.status !== 'done') {
        next.completedAt = null;
      }
      if (patch.reminder && patch.reminder !== current.reminder) {
        delete this.state.firedReminders[id];
      }
      this.state.tasks[idx] = next;
      this.emit('task-update');
      return next;
    }

    addTimeSpent(id, seconds) {
      const t = this.getTask(id);
      if (!t || seconds <= 0) return;
      t.timeSpentSec = (t.timeSpentSec || 0) + Math.round(seconds);
      this.emit('timer-tick');
    }

    _computeNextDueDate(task) {
      const base = task.dueDate || U.todayKey();
      switch (task.recurrence) {
        case 'daily': return U.addDays(base, 1);
        case 'weekly': return U.addDays(base, 7);
        case 'monthly': return U.addMonths(base, 1);
        case 'yearly': return U.addYears(base, 1);
        case 'custom': return U.addDays(base, Math.max(1, Number(task.customIntervalDays) || 1));
        default: return '';
      }
    }

    toggleTaskComplete(id) {
      const task = this.getTask(id);
      if (!task) return null;
      this._pushUndo();
      let spawned = null;
      if (task.status !== 'done') {
        task.status = 'done';
        task.completedAt = new Date().toISOString();
        if (task.recurrence && task.recurrence !== 'none') {
          const nextDue = this._computeNextDueDate(task);
          let nextReminder = '';
          if (task.reminder && task.dueDate && nextDue) {
            const deltaDays = U.diffDays(nextDue, task.dueDate);
            const rDate = new Date(task.reminder);
            if (!isNaN(rDate.getTime())) {
              rDate.setDate(rDate.getDate() + deltaDays);
              const pad = (n) => String(n).padStart(2, '0');
              nextReminder = `${rDate.getFullYear()}-${pad(rDate.getMonth() + 1)}-${pad(rDate.getDate())}T${pad(rDate.getHours())}:${pad(rDate.getMinutes())}`;
            }
          }
          const maxOrder = this.state.tasks.reduce((m, t) => Math.max(m, t.order || 0), -1);
          spawned = normalizeTask({
            id: U.uid('t'),
            title: task.title,
            notes: task.notes,
            projectId: task.projectId,
            tags: U.clone(task.tags),
            priority: task.priority,
            status: 'todo',
            dueDate: nextDue,
            dueTime: task.dueTime,
            reminder: nextReminder,
            recurrence: task.recurrence,
            customIntervalDays: task.customIntervalDays,
            subtasks: (task.subtasks || []).map((st) => ({ id: U.uid('st'), title: st.title, done: false })),
            estimateMin: task.estimateMin,
            timeSpentSec: 0,
            pinned: task.pinned,
            archived: false,
            createdAt: new Date().toISOString(),
            completedAt: null,
            order: maxOrder + 1
          });
          this.state.tasks.unshift(spawned);
        }
      } else {
        task.status = 'todo';
        task.completedAt = null;
      }
      this.emit('task-toggle');
      return { task, spawned };
    }

    deleteTask(id) {
      const idx = this.state.tasks.findIndex((t) => t.id === id);
      if (idx === -1) return null;
      this._pushUndo();
      const [removed] = this.state.tasks.splice(idx, 1);
      delete this.state.firedReminders[id];
      this.emit('task-delete');
      return removed;
    }

    duplicateTask(id) {
      const task = this.getTask(id);
      if (!task) return null;
      this._pushUndo();
      const maxOrder = this.state.tasks.reduce((m, t) => Math.max(m, t.order || 0), -1);
      const copy = normalizeTask(Object.assign(U.clone(task), {
        id: U.uid('t'),
        title: `${task.title} (نسخة)`,
        status: 'todo',
        completedAt: null,
        timeSpentSec: 0,
        createdAt: new Date().toISOString(),
        order: maxOrder + 1,
        isDemo: false,
        subtasks: (task.subtasks || []).map((st) => ({ id: U.uid('st'), title: st.title, done: false }))
      }));
      this.state.tasks.unshift(copy);
      this.emit('task-add');
      return copy;
    }

    reorderTask(draggedId, targetId) {
      if (!draggedId || !targetId || draggedId === targetId) return;
      this._pushUndo();
      const sorted = [...this.state.tasks].sort((a, b) => (a.order || 0) - (b.order || 0));
      const fromIdx = sorted.findIndex((t) => t.id === draggedId);
      const toIdx = sorted.findIndex((t) => t.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return;
      const [item] = sorted.splice(fromIdx, 1);
      sorted.splice(toIdx, 0, item);
      sorted.forEach((t, i) => { t.order = i; });
      this.emit('task-reorder');
    }

    /* Subtasks */
    addSubtask(taskId, title) {
      const t = this.getTask(taskId);
      const clean = String(title || '').trim();
      if (!t || !clean) return null;
      this._pushUndo();
      const st = { id: U.uid('st'), title: clean, done: false };
      t.subtasks = t.subtasks || [];
      t.subtasks.push(st);
      this.emit('subtask-add');
      return st;
    }

    toggleSubtask(taskId, subId) {
      const t = this.getTask(taskId);
      if (!t) return;
      const st = (t.subtasks || []).find((s) => s.id === subId);
      if (!st) return;
      this._pushUndo();
      st.done = !st.done;
      this.emit('subtask-toggle');
    }

    deleteSubtask(taskId, subId) {
      const t = this.getTask(taskId);
      if (!t) return;
      this._pushUndo();
      t.subtasks = (t.subtasks || []).filter((s) => s.id !== subId);
      this.emit('subtask-delete');
    }

    /* Bulk operations */
    bulkComplete(ids) {
      if (!ids.length) return;
      this._pushUndo();
      const set = new Set(ids);
      const now = new Date().toISOString();
      for (const t of this.state.tasks) {
        if (set.has(t.id)) {
          t.status = 'done';
          t.completedAt = now;
        }
      }
      this.emit('bulk-update');
    }

    bulkMoveProject(ids, projectId) {
      if (!ids.length) return;
      this._pushUndo();
      const set = new Set(ids);
      for (const t of this.state.tasks) {
        if (set.has(t.id)) t.projectId = projectId || null;
      }
      this.emit('bulk-update');
    }

    bulkSetPriority(ids, priority) {
      if (!ids.length) return;
      this._pushUndo();
      const set = new Set(ids);
      for (const t of this.state.tasks) {
        if (set.has(t.id)) t.priority = Number(priority);
      }
      this.emit('bulk-update');
    }

    bulkArchive(ids) {
      if (!ids.length) return;
      this._pushUndo();
      const set = new Set(ids);
      for (const t of this.state.tasks) {
        if (set.has(t.id)) t.archived = true;
      }
      this.emit('bulk-update');
    }

    bulkDelete(ids) {
      if (!ids.length) return;
      this._pushUndo();
      const set = new Set(ids);
      this.state.tasks = this.state.tasks.filter((t) => !set.has(t.id));
      for (const id of ids) delete this.state.firedReminders[id];
      this.emit('bulk-delete');
    }

    /* Projects CRUD */
    addProject({ name, color, icon }) {
      const clean = String(name || '').trim();
      if (!clean) return null;
      this._pushUndo();
      const proj = { id: U.uid('proj'), name: clean, color: color || '#6366f1', icon: icon || '📁', isDemo: false };
      this.state.projects.push(proj);
      this.emit('project-add');
      return proj;
    }

    updateProject(id, patch) {
      const p = this.getProject(id);
      if (!p) return null;
      this._pushUndo();
      Object.assign(p, patch);
      this.emit('project-update');
      return p;
    }

    deleteProject(id) {
      this._pushUndo();
      this.state.projects = this.state.projects.filter((p) => p.id !== id);
      for (const t of this.state.tasks) {
        if (t.projectId === id) t.projectId = null;
      }
      this.emit('project-delete');
    }

    /* Settings */
    updateSettings(patch) {
      Object.assign(this.state.settings, patch);
      this.emit('settings');
    }

    /* Quran Tracker */
    getQuran() {
      if (!this.state.settings.quran || !Array.isArray(this.state.settings.quran.juz)) {
        this.state.settings.quran = defaultQuranState();
      }
      if (!this.state.settings.quran.history || typeof this.state.settings.quran.history !== 'object') {
        this.state.settings.quran.history = {};
      }
      return this.state.settings.quran;
    }

    _logQuranHistory(tab, delta) {
      if (!delta) return;
      const q = this.getQuran();
      const key = U.todayKey();
      if (!q.history[key]) q.history[key] = { mem: 0, rev: 0, read: 0 };
      q.history[key][tab] = Math.max(0, (Number(q.history[key][tab]) || 0) + delta);
    }

    setQuranSplitMode(mode) {
      const q = this.getQuran();
      q.splitMode = mode === 'halves' ? 'halves' : 'quarters';
      this.emit('quran-update');
    }

    toggleQuranPart(juzNum, tab, partIdx) {
      const q = this.getQuran();
      const item = q.juz.find((j) => j.num === Number(juzNum));
      if (!item || !['mem', 'rev', 'read'].includes(tab)) return;
      const before = item[tab].filter(Boolean).length;
      if (q.splitMode === 'halves') {
        const pair = partIdx === 0 ? [0, 1] : [2, 3];
        const nextVal = !(item[tab][pair[0]] && item[tab][pair[1]]);
        item[tab][pair[0]] = nextVal;
        item[tab][pair[1]] = nextVal;
      } else {
        item[tab][partIdx] = !item[tab][partIdx];
      }
      const after = item[tab].filter(Boolean).length;
      this._logQuranHistory(tab, after - before);
      if (tab === 'rev' && item.rev.some(Boolean)) {
        item.lastRevAt = new Date().toISOString();
      }
      this.emit('quran-update');
    }

    toggleQuranWholeJuz(juzNum, tab) {
      const q = this.getQuran();
      const item = q.juz.find((j) => j.num === Number(juzNum));
      if (!item || !['mem', 'rev', 'read'].includes(tab)) return;
      const before = item[tab].filter(Boolean).length;
      const allDone = item[tab].every(Boolean);
      item[tab] = [!allDone, !allDone, !allDone, !allDone];
      const after = item[tab].filter(Boolean).length;
      this._logQuranHistory(tab, after - before);
      if (tab === 'rev' && !allDone) {
        item.lastRevAt = new Date().toISOString();
      }
      this.emit('quran-update');
    }

    resetQuranCycle(tab) {
      const q = this.getQuran();
      if (tab === 'read') {
        const allRead = q.juz.every((j) => j.read.every(Boolean));
        if (allRead) q.khatmahCount = (q.khatmahCount || 0) + 1;
        q.juz.forEach((j) => { j.read = [false, false, false, false]; });
      } else if (tab === 'rev') {
        q.juz.forEach((j) => { j.rev = [false, false, false, false]; });
      }
      this.emit('quran-update');
    }

    markReminderFired(taskId, reminderValue) {
      this.state.firedReminders[taskId] = reminderValue;
      this._save();
    }

    clearDemoData() {
      this._pushUndo();
      this.state.tasks = this.state.tasks.filter((t) => !t.isDemo);
      const demoProjIds = new Set(this.state.projects.filter((p) => p.isDemo).map((p) => p.id));
      this.state.projects = this.state.projects.filter((p) => !p.isDemo);
      for (const t of this.state.tasks) {
        if (demoProjIds.has(t.projectId)) t.projectId = null;
      }
      this.state.hasDemoData = false;
      this.emit('clear-demo');
    }

    clearAllData() {
      this._pushUndo();
      this.state.tasks = [];
      this.state.projects = [];
      this.state.tags = [];
      this.state.firedReminders = {};
      this.state.hasDemoData = false;
      this.emit('clear-all');
    }

    exportJson() {
      return JSON.stringify(this.state, null, 2);
    }

    importJson(jsonStr) {
      const parsed = JSON.parse(jsonStr);
      if (!parsed || !Array.isArray(parsed.tasks)) {
        throw new Error('صيغة ملف JSON غير صالحة: يجب أن تحتوي على مصفوفة tasks');
      }
      this._pushUndo();
      const next = migrate(parsed);
      this.state = next;
      this.emit('import');
    }

    /* Smart list counts */
    getCounts() {
      const today = U.todayKey();
      const plus6 = U.addDays(today, 6);
      const active = this.state.tasks.filter((t) => !t.archived);
      const pending = active.filter((t) => t.status !== 'done');
      const byProject = {};
      for (const p of this.state.projects) byProject[p.id] = 0;
      for (const t of pending) {
        if (t.projectId && byProject[t.projectId] != null) byProject[t.projectId]++;
      }
      return {
        today: pending.filter((t) => t.dueDate === today).length,
        upcoming: pending.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= plus6).length,
        overdue: pending.filter((t) => t.dueDate && t.dueDate < today).length,
        pinned: pending.filter((t) => t.pinned).length,
        all: active.filter((t) => t.status !== 'done').length,
        done: active.filter((t) => t.status === 'done').length,
        archive: this.state.tasks.filter((t) => t.archived).length,
        byProject
      };
    }

    /* Filter + Sort tasks according to UI state */
    getFilteredTasks(ui) {
      const today = U.todayKey();
      const plus6 = U.addDays(today, 6);
      let list = [...this.state.tasks];

      // Primary navigation scope (if view === calendar/stats we still filter sensibly)
      if (ui.navType === 'smart') {
        switch (ui.navId) {
          case 'today':
            list = list.filter((t) => !t.archived && t.status !== 'done' && t.dueDate === today);
            break;
          case 'upcoming':
            list = list.filter((t) => !t.archived && t.status !== 'done' && t.dueDate && t.dueDate >= today && t.dueDate <= plus6);
            break;
          case 'overdue':
            list = list.filter((t) => !t.archived && t.status !== 'done' && t.dueDate && t.dueDate < today);
            break;
          case 'pinned':
            list = list.filter((t) => !t.archived && t.pinned);
            break;
          case 'done':
            list = list.filter((t) => !t.archived && t.status === 'done');
            break;
          case 'archive':
            list = list.filter((t) => t.archived);
            break;
          case 'all':
          default:
            list = list.filter((t) => !t.archived);
            break;
        }
      } else if (ui.navType === 'project') {
        list = list.filter((t) => !t.archived && t.projectId === ui.navId);
      } else if (ui.navType === 'tag') {
        list = list.filter((t) => !t.archived && (t.tags || []).includes(ui.navId));
      }

      // If in Calendar view, show non-archived tasks matching nav (even if in 'today' list, calendar wants broader set if user expects month tasks)
      if (ui.view === 'calendar' && ui.navType === 'smart' && ui.navId === 'today') {
        list = this.state.tasks.filter((t) => !t.archived);
      }

      // Instant search
      const q = (ui.search || '').trim();
      if (q) {
        const nq = U.normalizeAr(q.replace(/^#/, ''));
        list = list.filter((t) => {
          const hay = U.normalizeAr([t.title, t.notes, ...(t.tags || []), ...(t.subtasks || []).map((s) => s.title)].join(' '));
          return hay.includes(nq);
        });
      }

      // Advanced filters
      const f = ui.filters || {};
      if (f.priority !== '' && f.priority != null) list = list.filter((t) => String(t.priority) === String(f.priority));
      if (f.status) list = list.filter((t) => t.status === f.status);
      if (f.project) list = list.filter((t) => (f.project === '__none__' ? !t.projectId : t.projectId === f.project));
      if (f.tag) list = list.filter((t) => (t.tags || []).includes(f.tag));
      if (f.dateFrom) list = list.filter((t) => t.dueDate && t.dueDate >= f.dateFrom);
      if (f.dateTo) list = list.filter((t) => t.dueDate && t.dueDate <= f.dateTo);

      // Sort
      const sortBy = this.state.settings.sortBy || 'manual';
      list.sort((a, b) => {
        // Always float pinned items in manual sort when in same completion status
        if (sortBy === 'manual') {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return (a.order || 0) - (b.order || 0);
        }
        if (sortBy === 'due') {
          if (!a.dueDate && !b.dueDate) return b.priority - a.priority;
          if (!a.dueDate) return 1;
          if (!b.dueDate) return -1;
          if (a.dueDate !== b.dueDate) return a.dueDate.localeCompare(b.dueDate);
          return (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99');
        }
        if (sortBy === 'priority') {
          if (b.priority !== a.priority) return b.priority - a.priority;
          return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
        }
        if (sortBy === 'created') {
          return (b.createdAt || '').localeCompare(a.createdAt || '');
        }
        if (sortBy === 'title') {
          return a.title.localeCompare(b.title, 'ar');
        }
        return 0;
      });

      return list;
    }

    /* Statistics Dashboard */
    computeStats() {
      const today = U.todayKey();
      const nonArchived = this.state.tasks.filter((t) => !t.archived);
      const completedTasks = nonArchived.filter((t) => t.status === 'done');
      const completionRate = nonArchived.length ? Math.round((completedTasks.length / nonArchived.length) * 100) : 0;

      const completedDateKeys = new Set();
      const dailyCounts = new Map();
      let completedToday = 0;
      let completedWeek = 0;
      const weekAgoKey = U.addDays(today, -6);

      for (const t of this.state.tasks) {
        if (t.status === 'done' && t.completedAt) {
          const dk = U.toDateKey(new Date(t.completedAt));
          completedDateKeys.add(dk);
          dailyCounts.set(dk, (dailyCounts.get(dk) || 0) + 1);
          if (dk === today) completedToday++;
          if (dk >= weekAgoKey && dk <= today) completedWeek++;
        }
      }

      // Streak (consecutive days up to today or yesterday)
      let streak = 0;
      let cursor = completedDateKeys.has(today) ? today : U.addDays(today, -1);
      while (completedDateKeys.has(cursor)) {
        streak++;
        cursor = U.addDays(cursor, -1);
      }

      // 14-day history
      const last14 = [];
      for (let i = 13; i >= 0; i--) {
        const key = U.addDays(today, -i);
        last14.push({
          key,
          label: U.formatDateAr(key, { day: 'numeric', month: 'numeric' }),
          count: dailyCounts.get(key) || 0
        });
      }

      // Priority breakdown (pending + total)
      const priorityDist = [4, 3, 2, 1, 0].map((level) => ({
        level,
        label: level === 0 ? 'بدون أولوية' : `${U.PRIORITY_META[level].code} ${U.PRIORITY_META[level].label}`,
        color: level === 0 ? '#94a3b8' : U.PRIORITY_META[level].color,
        count: nonArchived.filter((t) => t.priority === level).length
      }));

      // Project breakdown
      const projectStats = this.state.projects.map((p) => {
        const items = nonArchived.filter((t) => t.projectId === p.id);
        const done = items.filter((t) => t.status === 'done').length;
        return {
          id: p.id,
          name: p.name,
          icon: p.icon,
          color: p.color,
          total: items.length,
          done,
          pct: items.length ? Math.round((done / items.length) * 100) : 0
        };
      });

      const totalTimeSec = this.state.tasks.reduce((sum, t) => sum + (t.timeSpentSec || 0), 0);
      const overdueCount = nonArchived.filter((t) => t.status !== 'done' && t.dueDate && t.dueDate < today).length;

      return {
        total: nonArchived.length,
        pending: nonArchived.length - completedTasks.length,
        completed: completedTasks.length,
        completedToday,
        completedWeek,
        overdueCount,
        streak,
        completionRate,
        totalTimeSec,
        last14,
        priorityDist,
        projectStats
      };
    }
  }

  global.TodoStore = TodoStore;
  global.ACCENT_PRESETS = ACCENT_PRESETS;
  global.PROJECT_EMOJIS = PROJECT_EMOJIS;
})(window);
