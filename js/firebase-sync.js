/* Firebase Auth + Firestore Real-Time Sync for مهامي Pro */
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

  class FirebaseSync {
    constructor(store, onStatusChange) {
      this.store = store;
      this.onStatusChange = onStatusChange || function () {};
      this.app = null;
      this.auth = null;
      this.db = null;
      this.user = null;
      this.unsubscribeSnap = null;
      this.pushTimer = null;
      this.isApplyingRemote = false;
      this.lastRemoteUpdatedAt = 0;
      this.status = 'idle'; // idle | signed-out | syncing | synced | offline | error
      this.statusText = 'المزامنة السحابية';
      this.lastError = '';
      this.available = false;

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

        // Best-effort offline persistence
        this.db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

        this.auth.onAuthStateChanged((user) => {
          this.user = user || null;
          if (this.user) {
            this._startListening();
          } else {
            this._stopListening();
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
        available: this.available
      });
    }

    _docRef() {
      if (!this.db || !this.user) return null;
      return this.db.collection('users').doc(this.user.uid).collection('data').doc('state');
    }

    _stopListening() {
      if (this.unsubscribeSnap) {
        this.unsubscribeSnap();
        this.unsubscribeSnap = null;
      }
      if (this.pushTimer) {
        clearTimeout(this.pushTimer);
        this.pushTimer = null;
      }
    }

    _startListening() {
      this._stopListening();
      const ref = this._docRef();
      if (!ref) return;

      this._setStatus('syncing', 'جاري الاتصال بالسحابة...');

      this.unsubscribeSnap = ref.onSnapshot(
        (doc) => {
          if (doc.exists) {
            const data = doc.data();
            const remoteTs = Number(data?.updatedAt || 0);
            // Skip echo of our own write
            if (doc.metadata.hasPendingWrites) return;
            if (remoteTs && remoteTs <= this.lastRemoteUpdatedAt) {
              this._setStatus('synced', 'متزامن');
              return;
            }
            this.lastRemoteUpdatedAt = remoteTs || Date.now();
            this._applyRemoteState(data);
            this._setStatus('synced', 'متزامن');
          } else {
            // First login on this account: upload current local tasks to cloud
            this.pushNow();
          }
        },
        (err) => {
          this.lastError = err?.message || String(err);
          if (!navigator.onLine) {
            this._setStatus('offline', 'وضع عدم الاتصال');
          } else {
            this._setStatus('error', 'تعذّر الاتصال بـ Firestore');
          }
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
        this.lastError = '';
        this._setStatus('synced', 'متزامن');
      } catch (err) {
        this.lastError = err?.message || String(err);
        if (!navigator.onLine) {
          this._setStatus('offline', 'محفوظ محلياً (غير متصل)');
        } else {
          this._setStatus('error', 'فشلت المزامنة');
        }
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
