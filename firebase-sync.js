/* Firebase Auth + Firestore Real-Time Sync + Friends/Cheers for مهامي Pro */
(function (global) {
  'use strict';

  const firebaseConfig = {
    apiKey: 'AIzaSyC8I1oEo2gg5J8XApiOcMNQXLzxr5rxfvI',
    authDomain: 'mhamy-42d7f.firebaseapp.com',
    projectId: 'mhamy-42d7f',
    storageBucket: 'mhamy-42d7f.firebasestorage.app',
    messagingSenderId: '938450937124',
    appId: '1:938450937124:web:5f54ca3b3a91bdbffdffb1'
  };

  function makeFriendCode(uid) {
    const clean = String(uid || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    return `MH-${clean.slice(0, 6).padEnd(6, 'X')}`;
  }

  class FirebaseSync {
    constructor(store, onStatusChange, onIncomingCheer) {
      this.store = store;
      this.onStatusChange = onStatusChange || function () {};
      this.onIncomingCheer = onIncomingCheer || function () {};
      this.app = null;
      this.auth = null;
      this.db = null;
      this.user = null;
      this.unsubscribeSnap = null;
      this.unsubscribeCheers = null;
      this.unsubscribeFriends = null;
      this.friendProfileUnsubs = new Map();
      this.friends = [];
      this.friendProfiles = new Map();
      this.cheers = [];
      this.seenCheerIds = new Set();
      this.initialCheersLoaded = false;
      this.pushTimer = null;
      this.isApplyingRemote = false;
      this.lastRemoteUpdatedAt = 0;
      this.status = 'idle'; // idle | signed-out | syncing | synced | offline | error
      this.statusText = 'المزامنة السحابية';
      this.lastError = '';
      this.available = false;
      this.friendCode = '';

      this._init();
    }

    _init() {
      if (typeof global.firebase === 'undefined') {
        this._setStatus('offline', 'غير متصل (Firebase)');
        return;
      }
      try {
        this.app = global.firebase.apps && global.firebase.apps.length
          ? global.firebase.app()
          : global.firebase.initializeApp(firebaseConfig);
        this.auth = global.firebase.auth();
        this.db = global.firebase.firestore();
        this.available = true;

        this.db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

        this.auth.onAuthStateChanged((user) => {
          this.user = user || null;
          if (this.user) {
            this.friendCode = makeFriendCode(this.user.uid);
            this._startListening();
            this._publishProfile();
            this._listenCheers();
            this._listenFriends();
          } else {
            this._stopListening();
            this.friendCode = '';
            this.friends = [];
            this.friendProfiles.clear();
            this.cheers = [];
            this._setStatus('signed-out', 'تسجيل الدخول للمزامنة');
          }
        });

        window.addEventListener('online', () => {
          if (this.user) this._setStatus('synced', 'متزامن');
        });
        window.addEventListener('offline', () => {
          if (this.user) this._setStatus('offline', 'وضع عدم الاتصال');
        });
      } catch (err) {
        this.lastError = err?.message || String(err);
        this._setStatus('error', 'خطأ في تهيئة Firebase');
      }
    }

    _setStatus(status, text) {
      this.status = status;
      this.statusText = text;
      this.onStatusChange({
        status,
        text,
        user: this.user,
        lastError: this.lastError,
        available: this.available,
        unreadCheers: this.cheers.filter((c) => !c.read).length
      });
    }

    _docRef() {
      if (!this.db || !this.user) return null;
      return this.db.collection('users').doc(this.user.uid).collection('data').doc('state');
    }

    _displayName() {
      if (!this.user) return 'مستخدم';
      return this.user.displayName || (this.user.email ? this.user.email.split('@')[0] : 'مستخدم مهامي');
    }

    _stopListening() {
      if (this.unsubscribeSnap) { this.unsubscribeSnap(); this.unsubscribeSnap = null; }
      if (this.unsubscribeCheers) { this.unsubscribeCheers(); this.unsubscribeCheers = null; }
      if (this.unsubscribeFriends) { this.unsubscribeFriends(); this.unsubscribeFriends = null; }
      for (const unsub of this.friendProfileUnsubs.values()) { try { unsub(); } catch {} }
      this.friendProfileUnsubs.clear();
      if (this.pushTimer) { clearTimeout(this.pushTimer); this.pushTimer = null; }
    }

    _startListening() {
      if (this.unsubscribeSnap) this.unsubscribeSnap();
      const ref = this._docRef();
      if (!ref) return;

      this._setStatus('syncing', 'جاري الاتصال بالسحابة...');

      this.unsubscribeSnap = ref.onSnapshot(
        (doc) => {
          if (doc.exists) {
            const data = doc.data();
            const remoteTs = Number(data?.updatedAt || 0);
            if (doc.metadata.hasPendingWrites) return;
            if (remoteTs && remoteTs <= this.lastRemoteUpdatedAt) {
              this._setStatus('synced', 'متزامن');
              return;
            }
            this.lastRemoteUpdatedAt = remoteTs || Date.now();
            this._applyRemoteState(data);
            this._setStatus('synced', 'متزامن');
          } else {
            this.pushNow();
          }
        },
        (err) => {
          this.lastError = err?.message || String(err);
          if (!navigator.onLine) this._setStatus('offline', 'وضع عدم الاتصال');
          else this._setStatus('error', 'تعذّر الاتصال بـ Firestore');
        }
      );
    }

    _applyRemoteState(data) {
      if (!data || !Array.isArray(data.tasks)) return;
      this.isApplyingRemote = true;
      try {
        const s = this.store.state;
        s.tasks = data.tasks;
        s.projects = Array.isArray(data.projects) ? data.projects : [];
        s.tags = Array.isArray(data.tags) ? data.tags : [];
        s.hasDemoData = Boolean(data.hasDemoData);
        if (data.settings && typeof data.settings === 'object') {
          s.settings = Object.assign({}, s.settings, data.settings);
        }
        this.store.emit('remote-sync');
      } finally {
        this.isApplyingRemote = false;
      }
    }

    schedulePush() {
      if (!this.user || !this.available || this.isApplyingRemote) return;
      if (this.pushTimer) clearTimeout(this.pushTimer);
      this._setStatus('syncing', 'جاري المزامنة...');
      this.pushTimer = setTimeout(() => this.pushNow(), 450);
    }

    async pushNow() {
      const ref = this._docRef();
      if (!ref) return;
      this._setStatus('syncing', 'جاري الحفظ السحابي...');
      try {
        const ts = Date.now();
        this.lastRemoteUpdatedAt = ts;
        const payload = {
          version: this.store.state.version || 1,
          hasDemoData: Boolean(this.store.state.hasDemoData),
          tasks: this.store.state.tasks || [],
          projects: this.store.state.projects || [],
          tags: this.store.state.tags || [],
          settings: this.store.state.settings || {},
          updatedAt: ts
        };
        await ref.set(payload);
        await this._publishProfile();
        this.lastError = '';
        this._setStatus('synced', 'متزامن');
      } catch (err) {
        this.lastError = err?.message || String(err);
        if (!navigator.onLine) this._setStatus('offline', 'محفوظ محلياً (غير متصل)');
        else this._setStatus('error', 'فشلت المزامنة');
      }
    }

    /* Friends / Public Progress Profile */
    async _publishProfile() {
      if (!this.db || !this.user) return;
      try {
        const stats = this.store.computeStats();
        const code = this.friendCode || makeFriendCode(this.user.uid);
        this.friendCode = code;
        const displayName = this._displayName();
        await this.db.collection('publicProfiles').doc(this.user.uid).set({
          uid: this.user.uid,
          displayName,
          friendCode: code,
          completedToday: stats.completedToday || 0,
          completedWeek: stats.completedWeek || 0,
          streak: stats.streak || 0,
          completionRate: Math.min(100, Math.max(0, stats.completionRate || 0)),
          totalCompleted: stats.completed || 0,
          updatedAt: Date.now()
        });
        await this.db.collection('friendCodes').doc(code).set({
          uid: this.user.uid,
          displayName,
          code
        });
      } catch {}
    }

    _listenFriends() {
      if (!this.db || !this.user) return;
      if (this.unsubscribeFriends) this.unsubscribeFriends();
      this.unsubscribeFriends = this.db
        .collection('users').doc(this.user.uid).collection('friends')
        .onSnapshot((snap) => {
          const next = [];
          const activeIds = new Set();
          snap.forEach((doc) => {
            const d = doc.data();
            next.push(d);
            activeIds.add(d.friendUid);
            if (!this.friendProfileUnsubs.has(d.friendUid)) {
              const u = this.db.collection('publicProfiles').doc(d.friendUid).onSnapshot((pDoc) => {
                if (pDoc.exists) {
                  this.friendProfiles.set(d.friendUid, pDoc.data());
                }
                window.dispatchEvent(new CustomEvent('todopro:friends-updated'));
              }, () => {});
              this.friendProfileUnsubs.set(d.friendUid, u);
            }
          });
          for (const [id, unsub] of this.friendProfileUnsubs.entries()) {
            if (!activeIds.has(id)) {
              try { unsub(); } catch {}
              this.friendProfileUnsubs.delete(id);
              this.friendProfiles.delete(id);
            }
          }
          this.friends = next;
          window.dispatchEvent(new CustomEvent('todopro:friends-updated'));
        }, () => {});
    }

    _listenCheers() {
      if (!this.db || !this.user) return;
      if (this.unsubscribeCheers) this.unsubscribeCheers();
      this.initialCheersLoaded = false;
      this.unsubscribeCheers = this.db
        .collection('cheers')
        .where('toUid', '==', this.user.uid)
        .onSnapshot((snap) => {
          const list = [];
          snap.forEach((doc) => {
            const data = Object.assign({ id: doc.id }, doc.data());
            list.push(data);
            if (this.initialCheersLoaded && !this.seenCheerIds.has(doc.id) && !data.read) {
              this.onIncomingCheer(data);
            }
            this.seenCheerIds.add(doc.id);
          });
          list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
          this.cheers = list.slice(0, 20);
          this.initialCheersLoaded = true;
          this._setStatus(this.status, this.statusText);
          window.dispatchEvent(new CustomEvent('todopro:friends-updated'));
        }, () => {});
    }

    async addFriendByCode(rawCode) {
      if (!this.db || !this.user) throw new Error('سجّل الدخول أولاً');
      const code = String(rawCode || '').trim().toUpperCase();
      if (!code) throw new Error('أدخل كود الصديق');
      if (code === this.friendCode) throw new Error('لا يمكنك إضافة نفسك');
      const doc = await this.db.collection('friendCodes').doc(code).get();
      if (!doc.exists) throw new Error('الكود غير موجود — تأكد من الكود أو أن صديقك سجّل الدخول');
      const data = doc.data();
      await this.db.collection('users').doc(this.user.uid).collection('friends').doc(data.uid).set({
        friendUid: data.uid,
        displayName: data.displayName || 'صديق',
        friendCode: code,
        addedAt: Date.now()
      });
      return data;
    }

    async removeFriend(friendUid) {
      if (!this.db || !this.user) return;
      await this.db.collection('users').doc(this.user.uid).collection('friends').doc(friendUid).delete();
    }

    async sendCheer(toUid, emoji = '👏', message = 'أحسنت! استمر في التقدّم 💪') {
      if (!this.db || !this.user) throw new Error('سجّل الدخول أولاً');
      if (toUid === this.user.uid) return;
      await this.db.collection('cheers').add({
        fromUid: this.user.uid,
        fromName: this._displayName(),
        toUid,
        emoji,
        message: String(message || '').slice(0, 200),
        createdAt: Date.now(),
        read: false
      });
    }

    async markCheersRead() {
      if (!this.db || !this.user) return;
      const unread = this.cheers.filter((c) => !c.read && c.id);
      for (const c of unread) {
        try {
          await this.db.collection('cheers').doc(c.id).update({ read: true });
        } catch {}
      }
    }

    async signInEmail(email, password) {
      if (!this.auth) throw new Error('Firebase غير جاهز');
      return this.auth.signInWithEmailAndPassword(email, password);
    }

    async signUpEmail(email, password) {
      if (!this.auth) throw new Error('Firebase غير جاهز');
      return this.auth.createUserWithEmailAndPassword(email, password);
    }

    async signInGoogle() {
      if (!this.auth) throw new Error('Firebase غير جاهز');
      const provider = new global.firebase.auth.GoogleAuthProvider();
      return this.auth.signInWithPopup(provider);
    }

    async signOut() {
      if (!this.auth) return;
      this._stopListening();
      await this.auth.signOut();
    }
  }

  global.FirebaseSync = FirebaseSync;
})(window);
