(function () {
  'use strict';

  const NS = (window.__SamadUnifiedNS__ = window.__SamadUnifiedNS__ || {});

  class CacheStore {
    constructor(ttlMs = NS.CONFIG.CACHE_TTL_MS) {
      this.ttlMs = ttlMs;
      this.programsBySlot = new Map();
      this.reservesBySlot = new Map();
      this.globalReservesByWeek = new Map();
    }

    slotKey(weekIso, selfId) {
      return `${weekIso}:${selfId}`;
    }

    isFresh(entry) {
      return Boolean(entry && Date.now() - entry.timestamp < this.ttlMs);
    }

    getPrograms(weekIso, selfId) {
      const entry = this.programsBySlot.get(this.slotKey(weekIso, selfId));
      return this.isFresh(entry) ? entry.data : null;
    }

    getReserves(weekIso, selfId) {
      const entry = this.reservesBySlot.get(this.slotKey(weekIso, selfId));
      return this.isFresh(entry) ? entry.data : null;
    }

    getGlobalReserves(weekIso) {
      const entry = this.globalReservesByWeek.get(weekIso);
      return this.isFresh(entry) ? entry.data : null;
    }

    storeSelfPayload(weekIso, selfId, payload) {
      const now = Date.now();
      const flatPrograms = [];
      (payload.selfWeekPrograms || []).forEach((grp) => {
        if (Array.isArray(grp)) grp.forEach((p) => flatPrograms.push(p));
      });

      const activeReserves = (payload.userWeekReserves || []).filter(
        (r) => r && r.selected && r.selectedCount > 0
      );

      this.programsBySlot.set(this.slotKey(weekIso, selfId), {
        timestamp: now,
        data: flatPrograms,
      });

      this.reservesBySlot.set(this.slotKey(weekIso, selfId), {
        timestamp: now,
        data: activeReserves,
      });

      const hasOtherSelfReserves = activeReserves.some(
        (r) => r.selfId != null && Number(r.selfId) !== Number(selfId)
      );
      if (hasOtherSelfReserves) {
        this.globalReservesByWeek.set(weekIso, {
          timestamp: now,
          data: activeReserves,
        });
        this.syncGlobalReservesToSlots(weekIso, activeReserves, now);
      }

      return { programs: flatPrograms, reserves: activeReserves };
    }

    syncGlobalReservesToSlots(weekIso, activeReserves, timestamp = Date.now()) {
      const prefix = `${weekIso}:`;
      for (const key of this.reservesBySlot.keys()) {
        if (key.startsWith(prefix)) {
          this.reservesBySlot.set(key, {
            timestamp,
            data: [...activeReserves],
          });
        }
      }
    }

    applyOptimisticCancel(weekIso, reserveId) {
      const targetId = Number(reserveId);
      const prefix = `${weekIso}:`;

      const globalEntry = this.globalReservesByWeek.get(weekIso);
      if (globalEntry) {
        globalEntry.data = globalEntry.data.filter((r) => Number(r.id) !== targetId);
      }

      for (const [key, entry] of this.reservesBySlot.entries()) {
        if (key.startsWith(prefix) && entry && Array.isArray(entry.data)) {
          entry.data = entry.data.filter((r) => Number(r.id) !== targetId);
        }
      }
    }

    applyOptimisticReserve(weekIso, selfId, reserveObj) {
      const prefix = `${weekIso}:`;
      const addUnique = (arr) => {
        const filtered = arr.filter(
          (r) =>
            Number(r.id) !== Number(reserveObj.id) &&
            !(Number(r.programId) === Number(reserveObj.programId) && Number(r.foodId) === Number(reserveObj.foodId))
        );
        return [...filtered, reserveObj];
      };

      const globalEntry = this.globalReservesByWeek.get(weekIso);
      if (globalEntry) {
        globalEntry.data = addUnique(globalEntry.data);
      }

      const slotEntry = this.reservesBySlot.get(this.slotKey(weekIso, selfId));
      if (slotEntry) {
        slotEntry.data = addUnique(slotEntry.data);
      } else {
        this.reservesBySlot.set(this.slotKey(weekIso, selfId), {
          timestamp: Date.now(),
          data: [reserveObj],
        });
      }

      if (globalEntry) {
        for (const [key, entry] of this.reservesBySlot.entries()) {
          if (key.startsWith(prefix) && entry && Array.isArray(entry.data)) {
            entry.data = addUnique(entry.data);
          }
        }
      }
    }

    invalidateSelf(weekIso, selfId) {
      this.programsBySlot.delete(this.slotKey(weekIso, selfId));
      this.reservesBySlot.delete(this.slotKey(weekIso, selfId));
      this.globalReservesByWeek.delete(weekIso);
    }

    invalidateWeek(weekIso) {
      const prefix = `${weekIso}:`;
      for (const key of Array.from(this.programsBySlot.keys())) {
        if (key.startsWith(prefix)) this.programsBySlot.delete(key);
      }
      for (const key of Array.from(this.reservesBySlot.keys())) {
        if (key.startsWith(prefix)) this.reservesBySlot.delete(key);
      }
      this.globalReservesByWeek.delete(weekIso);
    }

    clearAll() {
      this.programsBySlot.clear();
      this.reservesBySlot.clear();
      this.globalReservesByWeek.clear();
    }
  }

  class NetworkInterceptor {
    constructor() {
      this.authToken = NS.StorageService.get('cached_jwt', null);
      this.latestCreditRial = null;
      this.creditListeners = new Set();
      this.capturedMutations = [];
      this.initInterceptors();
      this.scanStorageForToken();
      this.exposeDebugHandle();
    }

    onCreditUpdate(callback) {
      this.creditListeners.add(callback);
    }

    setLatestCredit(creditRial) {
      if (typeof creditRial !== 'number' || !Number.isFinite(creditRial)) return;
      this.latestCreditRial = creditRial;
      this.creditListeners.forEach((cb) => {
        try {
          cb(creditRial);
        } catch {
          // Ignore listener errors
        }
      });
    }

    getLatestCredit() {
      return this.latestCreditRial;
    }

    saveToken(token) {
      if (token && String(token).startsWith('Bearer eyJ')) {
        this.authToken = String(token);
        NS.StorageService.set('cached_jwt', this.authToken);
      }
    }

    scanStorageForToken() {
      try {
        for (const storage of [localStorage, sessionStorage]) {
          for (let i = 0; i < storage.length; i++) {
            const val = storage.getItem(storage.key(i)) || '';
            const match = val.match(/eyJ[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+\.[A-Za-z0-9-_]+/);
            if (match) {
              this.saveToken(`Bearer ${match[0]}`);
              return;
            }
          }
        }
      } catch {
        // Ignore storage access errors
      }
    }

    inspectApiResponse(url, method, requestBody, status, responseText) {
      if (!url || !String(url).includes('/rest/')) return;

      const normalizedMethod = String(method || 'GET').toUpperCase();
      let parsedJson = null;

      try {
        parsedJson = responseText ? JSON.parse(responseText) : null;
      } catch {
        parsedJson = null;
      }

      if (parsedJson) {
        const candidate = parsedJson.payload || parsedJson;
        const creditValue = this.extractCreditField(candidate);
        if (creditValue !== null) {
          this.setLatestCredit(creditValue);
        }
      }

      if (normalizedMethod !== 'GET') {
        let parsedBody = requestBody;
        if (typeof requestBody === 'string') {
          try {
            parsedBody = JSON.parse(requestBody);
          } catch {
            // Keep raw string body
          }
        }

        const record = {
          timestamp: new Date().toISOString(),
          method: normalizedMethod,
          url: String(url),
          status,
          requestBody: parsedBody ?? null,
          responsePreview: parsedJson || String(responseText || '').slice(0, 300),
        };
        this.capturedMutations.push(record);
        if (this.capturedMutations.length > 30) {
          this.capturedMutations.shift();
        }
      }
    }

    extractCreditField(obj) {
      if (!obj || typeof obj !== 'object') return null;
      const keys = ['remainCredit', 'userCredit', 'credit', 'balance'];
      for (const key of keys) {
        if (typeof obj[key] === 'number' && Number.isFinite(obj[key])) {
          return obj[key];
        }
      }
      return null;
    }

    exposeDebugHandle() {
      const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
      try {
        Object.defineProperty(pageWindow, '__SAMAD_API_LOG__', {
          get: () => this.capturedMutations,
          configurable: true,
        });
      } catch {
        pageWindow.__SAMAD_API_LOG__ = this.capturedMutations;
      }
    }

    initInterceptors() {
      const self = this;
      const pageWindow = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

      const origFetch = pageWindow.fetch;
      if (origFetch) {
        pageWindow.fetch = function (...args) {
          const [resource, config] = args;
          const url = typeof resource === 'string' ? resource : resource && resource.url;
          const method = (config && config.method) || (resource && resource.method) || 'GET';
          const requestBody = config && config.body;

          if (config && config.headers) {
            const auth =
              config.headers.Authorization ||
              config.headers.authorization ||
              (typeof config.headers.get === 'function' && config.headers.get('Authorization'));
            if (auth) self.saveToken(auth);
          }

          const promise = origFetch.apply(this, args);
          promise
            .then((response) => {
              if (!response || !url || !String(url).includes('/rest/')) return;
              response
                .clone()
                .text()
                .then((text) => self.inspectApiResponse(url, method, requestBody, response.status, text))
                .catch(() => {});
            })
            .catch(() => {});
          return promise;
        };
      }

      const origOpen = pageWindow.XMLHttpRequest.prototype.open;
      pageWindow.XMLHttpRequest.prototype.open = function (method, url) {
        this._suMethod = method;
        this._suUrl = url;
        return origOpen.apply(this, arguments);
      };

      const origSetHeader = pageWindow.XMLHttpRequest.prototype.setRequestHeader;
      pageWindow.XMLHttpRequest.prototype.setRequestHeader = function (header, value) {
        if (String(header).toLowerCase() === 'authorization') {
          self.saveToken(value);
        }
        return origSetHeader.apply(this, arguments);
      };

      const origSend = pageWindow.XMLHttpRequest.prototype.send;
      pageWindow.XMLHttpRequest.prototype.send = function (body) {
        const xhr = this;
        const url = xhr._suUrl;
        const method = xhr._suMethod;

        if (url && String(url).includes('/rest/')) {
          xhr.addEventListener('load', () => {
            try {
              if (xhr.responseType === '' || xhr.responseType === 'text') {
                self.inspectApiResponse(url, method, body, xhr.status, xhr.responseText);
              }
            } catch {
              // Ignore inspection errors
            }
          });
        }
        return origSend.apply(this, arguments);
      };
    }

    getAuthHeader() {
      if (!this.authToken) this.scanStorageForToken();
      return this.authToken;
    }
  }

  class SamadApiClient {
    constructor(interceptor, cacheStore) {
      this.interceptor = interceptor;
      this.cache = cacheStore;
    }

    request(endpoint, options = {}) {
      const token = this.interceptor.getAuthHeader();
      const method = (options.method || 'GET').toUpperCase();
      const url = endpoint.startsWith('http') ? endpoint : `${NS.CONFIG.API_BASE_URL}${endpoint}`;

      const headers = {
        Accept: 'application/json',
        ...(token ? { Authorization: token } : {}),
        ...(method !== 'GET' ? { 'Content-Type': 'application/json' } : {}),
        ...(options.noCache ? { 'Cache-Control': 'no-cache', Pragma: 'no-cache' } : {}),
        ...(options.headers || {}),
      };

      const serializedBody =
        options.body !== undefined && typeof options.body !== 'string'
          ? JSON.stringify(options.body)
          : options.body;

      if (typeof GM_xmlhttpRequest === 'function') {
        return new Promise((resolve, reject) => {
          GM_xmlhttpRequest({
            method,
            url,
            headers,
            data: serializedBody,
            onload: (res) => {
              try {
                const json = JSON.parse(res.responseText);
                if (res.status >= 400 || json.type === 'ERROR') {
                  reject(new Error(json.messageFa || json.message || `خطای سرور (${res.status})`));
                } else {
                  resolve(json);
                }
              } catch {
                reject(new Error(`پاسخ نامعتبر از سرور (کد ${res.status})`));
              }
            },
            onerror: (err) => {
              console.error('[SamadUnified] GM Network Error:', err);
              reject(new Error('خطای شبکه در ارتباط با سرور سماد'));
            },
          });
        });
      }

      return fetch(url, {
        method,
        headers,
        body: serializedBody,
        mode: 'cors',
        credentials: 'omit',
        cache: options.noCache ? 'no-store' : 'default',
      }).then(async (res) => {
        const json = await res.json();
        if (!res.ok || json.type === 'ERROR') {
          throw new Error(json.messageFa || json.message || `خطای سرور (${res.status})`);
        }
        return json;
      });
    }

    async fetchAllowedSelfs() {
      const res = await this.request('/reservations/selfs');
      return (res && res.payload) || [];
    }

    async fetchSelfProgram(selfId, weekStartDateObj, { bypassCache = false } = {}) {
      const weekIso = NS.Utils.formatDateISO(weekStartDateObj);
      if (!bypassCache) {
        const cachedPrograms = this.cache.getPrograms(weekIso, selfId);
        const cachedReserves = this.cache.getGlobalReserves(weekIso) || this.cache.getReserves(weekIso, selfId);
        if (cachedPrograms && cachedReserves) {
          return { programs: cachedPrograms, reserves: cachedReserves, fromCache: true };
        }
      }

      const weekParam = NS.Utils.formatWeekStartParam(weekStartDateObj);
      const res = await this.request(
        `/reservations/programs/v2?selfId=${encodeURIComponent(selfId)}&weekStartDate=${weekParam}`,
        { noCache: bypassCache }
      );
      const payload = (res && res.payload) || { selfWeekPrograms: [], userWeekReserves: [] };
      const stored = this.cache.storeSelfPayload(weekIso, selfId, payload);
      return { ...stored, fromCache: false };
    }

    async fetchUserReserves(weekStartDateObj, { bypassCache = false } = {}) {
      const weekParam = NS.Utils.formatWeekStartParam(weekStartDateObj);
      const res = await this.request(`/reservations/reserves?weekStartDate=${weekParam}`, {
        noCache: bypassCache,
      });
      return (res && res.payload) || { weekDays: [], remainCredit: null };
    }

    async fetchUserCredit() {
      const intercepted = this.interceptor.getLatestCredit();
      if (intercepted !== null) return intercepted;

      const domCredit = NS.Utils.extractCreditFromDOM();
      if (domCredit !== null) return domCredit;

      try {
        const res = await this.request('/users/me', { noCache: true });
        const payload = (res && res.payload) || res;
        if (payload && typeof payload.remainCredit === 'number') return payload.remainCredit;
        if (payload && typeof payload.credit === 'number') return payload.credit;
      } catch {
        // Endpoint may not be exposed on this deployment
      }

      return null;
    }

    async reserveProgram(prog) {
      const foodTypeId = NS.Utils.resolveFoodTypeId(prog);
      if (!prog || !prog.programId || foodTypeId === null) {
        throw new Error('اطلاعات شناسه برنامه یا نوع غذا ناقص است.');
      }

      const body = {
        foodTypeId,
        mealTypeId: Number(prog.mealTypeId),
        selectedCount: 1,
        freeFoodSelected: false,
        selected: true,
      };

      const res = await this.request(`/reserves/${encodeURIComponent(prog.programId)}/reserve`, {
        method: 'PUT',
        body,
        noCache: true,
      });

      return (res && res.payload) || {};
    }

    async cancelReserve(reserveId) {
      if (!reserveId) {
        throw new Error('شناسه رزرو برای لغو یافت نشد.');
      }

      return this.request(`/reserves/${encodeURIComponent(reserveId)}`, {
        method: 'DELETE',
        noCache: true,
      });
    }
  }

  NS.CacheStore = CacheStore;
  NS.NetworkInterceptor = NetworkInterceptor;
  NS.SamadApiClient = SamadApiClient;
})();