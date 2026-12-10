(function () {
  'use strict';

  const NS = (window.__SamadUnifiedNS__ = window.__SamadUnifiedNS__ || {});

  class AutoTabRetitler {
    constructor() {
      const keywords = ['خوابگاه', 'غذاخوری', 'تریا', 'فروشگاه', 'فود', 'طوبا'];
      const updateTitle = NS.Utils.debounce(() => {
        if (!location.pathname.includes('/food/reserve')) return;
        const els = document.querySelectorAll('button, div[role="button"], span');
        for (const el of els) {
          if (el.closest('#samad-unified-modal, .su-submodal-backdrop, #samad-unified-trigger')) {
            continue;
          }
          const t = (el.textContent || '').trim();
          if (t.length > 2 && t.length < 40 && keywords.some((kw) => t.includes(kw))) {
            const title = `سماد | ${t}`;
            if (document.title !== title) document.title = title;
            break;
          }
        }
      }, 400);

      const observer = new MutationObserver(updateTitle);
      observer.observe(document.body, { childList: true, subtree: true });
    }
  }

  class UnifiedDashboard {
    constructor(apiClient, interceptor, cacheStore) {
      this.api = apiClient;
      this.interceptor = interceptor;
      this.cache = cacheStore;
      this.modalManager = new NS.ModalManager();
      this.activeWizardRefresh = null;
      this.activeSummaryRefresh = null;
      this.pendingActions = new Set();

      this.state = {
        isOpen: false,
        weekStart: NS.Utils.getSaturdayOfWeek(new Date()),
        allowedSelfs: [],
        selectedSelfIds: NS.StorageService.getSelectedSelfIds(),
        favoriteSelfIds: NS.StorageService.getFavoriteSelfIds(),
        selfMetaMap: NS.StorageService.getSelfMetaMap(),
        uiPrefs: NS.StorageService.getUiPrefs(),
        drawerCategoryFilter: 'ALL',
        programsBySelf: {},
        reservesByKey: {},
        allWeekReservesList: [],
        remainCredit: null,
        pivotMode: 'AUTO',
        filters: {
          mealType: 'ALL',
          day: 'ALL',
          searchQuery: '',
          onlyReserved: false,
          hideExpired: false,
        },
      };

      this.interceptor.onCreditUpdate((creditRial) => {
        this.state.remainCredit = creditRial;
        if (this.modalEl) this.updateHeaderInfo();
      });

      NS.injectStyles();
      this.createFloatingTrigger();
      this.createModalContainer();
      this.bindShortcuts();
    }

    getSelfById(selfId) {
      return (
        this.state.allowedSelfs.find((s) => Number(s.id) === Number(selfId)) || {
          id: selfId,
          name: `سلف #${selfId}`,
        }
      );
    }

    getSelfCategory(selfId, fallbackName = '') {
      const meta = this.state.selfMetaMap[String(selfId)];
      if (meta && meta.category && NS.CONFIG.SELF_CATEGORIES[meta.category]) {
        return meta.category;
      }
      const name = fallbackName || this.getSelfById(selfId).name;
      return NS.Utils.getDefaultSelfCategory(name);
    }

    getSelfDisplayName(selfId, fallbackName = '') {
      const meta = this.state.selfMetaMap[String(selfId)];
      if (meta && meta.alias) return meta.alias;
      if (fallbackName) return fallbackName;
      return this.getSelfById(selfId).name;
    }

    isSelfArchived(selfId) {
      const meta = this.state.selfMetaMap[String(selfId)];
      return Boolean(meta && meta.archived);
    }

    getActiveSelectedSelfIds() {
      return this.state.selectedSelfIds.filter((id) => !this.isSelfArchived(id));
    }

    onSelfMetaChanged() {
      this.state.selfMetaMap = NS.StorageService.getSelfMetaMap();
      this.renderSelfSelector();
      this.reRenderActiveViews();
    }

    reloadFromStorage() {
      const { StorageService } = NS;
      this.state.selectedSelfIds = StorageService.getSelectedSelfIds();
      this.state.favoriteSelfIds = StorageService.getFavoriteSelfIds();
      this.state.selfMetaMap = StorageService.getSelfMetaMap();
      this.state.uiPrefs = StorageService.getUiPrefs();

      const prefs = this.state.uiPrefs;
      const toolbarEl = this.modalEl.querySelector('#su-toolbar');
      const toggleToolbarBtn = this.modalEl.querySelector('#su-toggle-toolbar-btn');
      const maxVoucherEl = this.modalEl.querySelector('#su-max-voucher');
      const customMenusEl = this.modalEl.querySelector('#su-show-custom-menus');

      if (toolbarEl) toolbarEl.classList.toggle('collapsed', Boolean(prefs.toolbarCollapsed));
      if (toggleToolbarBtn) toggleToolbarBtn.classList.toggle('su-btn-active', !prefs.toolbarCollapsed);
      if (maxVoucherEl) maxVoucherEl.checked = Boolean(prefs.onlyMaxVoucher);
      if (customMenusEl) customMenusEl.checked = Boolean(prefs.showCustomMenus);

      this.renderSelfSelector();
      this.loadAllData();
    }

    findReserveForProgram(prog) {
      if (!prog) return null;
      const directKey = NS.Utils.getReserveKey(prog.programId, prog.foodId);
      if (this.state.reservesByKey[directKey]) {
        return this.state.reservesByKey[directKey];
      }
      const resolvedFoodTypeId = NS.Utils.resolveFoodTypeId(prog);
      return (
        this.state.allWeekReservesList.find(
          (r) =>
            Number(r.programId) === Number(prog.programId) &&
            (r.foodId == null ||
              Number(r.foodId) === Number(prog.foodId) ||
              (resolvedFoodTypeId != null && Number(r.foodTypeId) === resolvedFoodTypeId))
        ) || null
      );
    }

    applyMaxVoucherFilter(progs, selfId) {
      if (!this.state.uiPrefs.onlyMaxVoucher) return progs;
      if (this.getSelfCategory(selfId) !== 'COMPLEMENTARY') return progs;

      const maxBySlot = new Map();
      progs.forEach((p) => {
        const mealId = Number(p.mealTypeId);
        if (mealId !== 2 && mealId !== 3) return;
        const slotKey = `${p.dayTranslated || p.date}_${mealId}`;
        const price = Number(p.price) || 0;
        const prev = maxBySlot.get(slotKey);
        if (prev === undefined || price > prev) {
          maxBySlot.set(slotKey, price);
        }
      });

      return progs.filter((p) => {
        const mealId = Number(p.mealTypeId);
        if (mealId !== 2 && mealId !== 3) return true;
        if (this.findReserveForProgram(p)) return true;
        const slotKey = `${p.dayTranslated || p.date}_${mealId}`;
        return (Number(p.price) || 0) === maxBySlot.get(slotKey);
      });
    }

    createFloatingTrigger() {
      const btn = document.createElement('button');
      btn.id = 'samad-unified-trigger';
      btn.type = 'button';
      btn.title = 'نمای جامع سلف‌ها (Alt+M)';
      btn.setAttribute('aria-label', 'نمای جامع سلف‌ها');
      btn.textContent = '🍽️';
      btn.addEventListener('click', () => this.toggleModal());
      document.body.appendChild(btn);

      this.toastContainer = document.createElement('div');
      this.toastContainer.className = 'su-toast-container';
      document.body.appendChild(this.toastContainer);
    }

    bindShortcuts() {
      window.addEventListener(
        'keydown',
        (e) => {
          if (e.altKey && (e.key === 'm' || e.key === 'M' || e.key === 'پ')) {
            e.preventDefault();
            this.toggleModal();
            return;
          }

          if (e.key === 'Escape') {
            if (this.modalManager.closeTopSubmodal()) {
              e.preventDefault();
              e.stopPropagation();
            } else if (this.state.isOpen) {
              e.preventDefault();
              e.stopPropagation();
              this.toggleModal(false);
            }
          }
        },
        true
      );
    }

    showToast(message, type = 'info', durationMs = 3500) {
      const el = document.createElement('div');
      el.className = `su-toast ${type}`;
      el.textContent = message;
      this.toastContainer.appendChild(el);
      setTimeout(() => el.remove(), durationMs);
    }

    createModalContainer() {
      const prefs = this.state.uiPrefs;
      const modal = document.createElement('div');
      modal.id = 'samad-unified-modal';
      modal.innerHTML = `
        <div class="su-panel">
          <div class="su-header">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <h2 class="su-title">داشبورد یکپارچه رزرو غذا</h2>
              <span class="su-credit-badge" id="su-credit-display">اعتبار: ...</span>
              <button class="su-btn su-btn-accent" id="su-wizard-btn" type="button">🧭 انتخاب گام‌به‌گام</button>
              <button class="su-btn" id="su-summary-btn" type="button">📋 خلاصه رزروها</button>
              <button class="su-btn" id="su-menus-btn" type="button">📖 مدیریت منوها</button>
              <button class="su-btn" id="su-toggle-selfs-btn" type="button">🏢 سلف‌ها</button>
              <button class="su-btn" id="su-backup-btn" type="button">💾 پشتیبان‌گیری</button>
              <button class="su-btn ${!prefs.toolbarCollapsed ? 'su-btn-active' : ''}" id="su-toggle-toolbar-btn" type="button">🎛️ فیلترها</button>
            </div>
            <div style="display:flex; align-items:center; gap:6px;">
              <button class="su-btn" id="su-prev-week" type="button">▶ هفته قبل</button>
              <span id="su-week-label" style="font-weight:700; font-size:12px; min-width:120px; text-align:center;"></span>
              <button class="su-btn" id="su-next-week" type="button">هفته بعد ◀</button>
              <button class="su-btn su-btn-primary" id="su-refresh-btn" type="button" title="پاکسازی کش و دریافت تازه">🔄 بروزرسانی</button>
              <button class="su-btn su-btn-danger" id="su-close-btn" type="button">✕ بستن</button>
            </div>
          </div>

          <div class="su-toolbar ${prefs.toolbarCollapsed ? 'collapsed' : ''}" id="su-toolbar">
            <div class="su-tabs" id="su-meal-tabs">
              <button class="su-tab active" data-meal="ALL" type="button">همه وعده‌ها</button>
              <button class="su-tab" data-meal="1" type="button">صبحانه</button>
              <button class="su-tab" data-meal="2" type="button">ناهار</button>
              <button class="su-tab" data-meal="3" type="button">شام</button>
            </div>
            <div class="su-filters">
              <select class="su-select" id="su-pivot-select" title="تغییر چینش سطر و ستون جدول">
                <option value="AUTO">چینش هوشمند (پیشنهادی)</option>
                <option value="MEAL_BY_DAY">سطر: وعده | ستون: روز</option>
                <option value="SELF_BY_DAY">سطر: سلف | ستون: روز</option>
                <option value="SELF_BY_MEAL">سطر: سلف | ستون: وعده</option>
              </select>
              <select class="su-select" id="su-day-filter">
                <option value="ALL">همه روزهای هفته</option>
                <option value="Saturday">شنبه</option>
                <option value="Sunday">یکشنبه</option>
                <option value="Monday">دوشنبه</option>
                <option value="Tuesday">سه‌شنبه</option>
                <option value="Wednesday">چهارشنبه</option>
                <option value="Thursday">پنجشنبه</option>
                <option value="Friday">جمعه</option>
              </select>
              <input type="text" class="su-input" id="su-search-input" placeholder="جستجوی غذا یا سلف..." />
              <label style="display:flex; align-items:center; gap:4px; font-size:12px; font-weight:600; cursor:pointer;">
                <input type="checkbox" id="su-only-reserved" /> فقط رزرو شده‌ها
              </label>
              <label style="display:flex; align-items:center; gap:4px; font-size:12px; font-weight:600; cursor:pointer;">
                <input type="checkbox" id="su-hide-expired" /> مخفی کردن مهلت‌گذشته
              </label>
              <label style="display:flex; align-items:center; gap:4px; font-size:12px; font-weight:600; cursor:pointer;" title="برای سلف‌های مکمل، فقط بیشترین مبلغ بن را در ناهار و شام نشان می‌دهد">
                <input type="checkbox" id="su-max-voucher" ${prefs.onlyMaxVoucher ? 'checked' : ''} /> فقط بن ماکسیمم مکمل‌ها
              </label>
              <label style="display:flex; align-items:center; gap:4px; font-size:12px; font-weight:600; cursor:pointer;">
                <input type="checkbox" id="su-show-custom-menus" ${prefs.showCustomMenus ? 'checked' : ''} /> منوهای کاستوم
              </label>
            </div>
          </div>

          <div class="su-self-drawer" id="su-self-drawer"></div>
          <div class="su-body" id="su-body-container"></div>
        </div>
      `;
      document.body.appendChild(modal);
      this.modalEl = modal;
      this.bindModalEvents();
    }

    bindModalEvents() {
      const { StorageService, Utils } = NS;
      const on = (selector, event, handler) => {
        const el = this.modalEl.querySelector(selector);
        if (!el) {
          console.warn(`[SamadUnified] Missing element for selector: ${selector}`);
          return null;
        }
        el.addEventListener(event, handler);
        return el;
      };

      on('#su-close-btn', 'click', () => this.toggleModal(false));
      on('#su-refresh-btn', 'click', () => {
        const weekIso = Utils.formatDateISO(this.state.weekStart);
        this.cache.invalidateWeek(weekIso);
        this.loadAllData({ forceRefresh: true });
      });
      on('#su-wizard-btn', 'click', () => NS.WizardModal.open(this));
      on('#su-summary-btn', 'click', () => NS.SummaryModal.open(this));
      on('#su-menus-btn', 'click', () => NS.MenuManagerModal.open(this));
      on('#su-backup-btn', 'click', () => NS.BackupModal.open(this));

      const toolbarEl = this.modalEl.querySelector('#su-toolbar');
      const toggleToolbarBtn = on('#su-toggle-toolbar-btn', 'click', () => {
        if (!toolbarEl) return;
        const nextCollapsed = !this.state.uiPrefs.toolbarCollapsed;
        this.state.uiPrefs = StorageService.setUiPrefs({ toolbarCollapsed: nextCollapsed });
        toolbarEl.classList.toggle('collapsed', nextCollapsed);
        toggleToolbarBtn.classList.toggle('su-btn-active', !nextCollapsed);
      });

      const selfDrawerEl = this.modalEl.querySelector('#su-self-drawer');
      const toggleSelfsBtn = on('#su-toggle-selfs-btn', 'click', () => {
        if (!selfDrawerEl) return;
        const isOpen = selfDrawerEl.classList.toggle('open');
        toggleSelfsBtn.classList.toggle('su-btn-active', isOpen);
      });

      on('#su-prev-week', 'click', () => {
        this.state.weekStart = Utils.addDays(this.state.weekStart, -7);
        this.loadAllData();
      });
      on('#su-next-week', 'click', () => {
        this.state.weekStart = Utils.addDays(this.state.weekStart, 7);
        this.loadAllData();
      });

      this.modalEl.querySelectorAll('#su-meal-tabs .su-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.modalEl.querySelectorAll('#su-meal-tabs .su-tab').forEach((b) => b.classList.remove('active'));
          btn.classList.add('active');
          const val = btn.getAttribute('data-meal');
          this.state.filters.mealType = val === 'ALL' ? 'ALL' : Number(val);
          this.renderGrid();
        });
      });

      on('#su-pivot-select', 'change', (e) => {
        this.state.pivotMode = e.target.value;
        this.renderGrid();
      });
      on('#su-day-filter', 'change', (e) => {
        this.state.filters.day = e.target.value;
        this.renderGrid();
      });

      const debouncedSearch = Utils.debounce((val) => {
        this.state.filters.searchQuery = val.trim();
        this.renderGrid();
      }, 150);

      on('#su-search-input', 'input', (e) => {
        debouncedSearch(e.target.value);
      });
      on('#su-only-reserved', 'change', (e) => {
        this.state.filters.onlyReserved = e.target.checked;
        this.renderGrid();
      });
      on('#su-hide-expired', 'change', (e) => {
        this.state.filters.hideExpired = e.target.checked;
        this.renderGrid();
      });
      on('#su-max-voucher', 'change', (e) => {
        this.state.uiPrefs = StorageService.setUiPrefs({ onlyMaxVoucher: e.target.checked });
        this.reRenderActiveViews();
      });
      on('#su-show-custom-menus', 'change', (e) => {
        this.state.uiPrefs = StorageService.setUiPrefs({ showCustomMenus: e.target.checked });
        this.reRenderActiveViews();
      });
    }

    async toggleModal(forceState) {
      const next = typeof forceState === 'boolean' ? forceState : !this.state.isOpen;
      if (!next) {
        this.modalManager.closeAllSubmodals();
      }

      this.state.isOpen = next;
      this.modalEl.classList.toggle('open', next);

      if (next) {
        const liveDomCredit = NS.Utils.extractCreditFromDOM();
        if (liveDomCredit !== null) {
          this.state.remainCredit = liveDomCredit;
          this.updateHeaderInfo();
        }
      }

      if (next && this.state.allowedSelfs.length === 0) {
        try {
          this.modalEl.querySelector('#su-body-container').innerHTML =
            '<div style="text-align:center; padding:40px; font-weight:bold; color:#16a34a;">⏳ در حال دریافت لیست سلف‌ها...</div>';
          this.state.allowedSelfs = await this.api.fetchAllowedSelfs();
          this.renderSelfSelector();
          await this.loadAllData();
        } catch (err) {
          this.showToast(`خطا: ${err.message}`, 'error');
        }
      } else if (next) {
        this.loadAllData();
      }
    }

    renderSelfSelector() {
      const { CONFIG, Utils, StorageService } = NS;
      const drawer = this.modalEl.querySelector('#su-self-drawer');
      const catFilter = this.state.drawerCategoryFilter;
      const showBadges = this.state.uiPrefs.showSelfCategoryBadges !== false;

      const activeSelfs = this.state.allowedSelfs.filter((s) => !this.isSelfArchived(s.id));
      const archivedCount = this.state.allowedSelfs.length - activeSelfs.length;

      const visibleSelfs = activeSelfs.filter((s) => {
        if (catFilter === 'ALL') return true;
        return this.getSelfCategory(s.id, s.name) === catFilter;
      });

      const scopeLabel =
        catFilter === 'ALL' ? '' : ` (${CONFIG.SELF_CATEGORIES[catFilter].label})`;

      drawer.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            <div class="su-tabs" id="su-cat-filter-tabs">
              <button class="su-tab ${catFilter === 'ALL' ? 'active' : ''}" data-cat-filter="ALL" type="button">همه (${Utils.formatPrice(activeSelfs.length)})</button>
              <button class="su-tab ${catFilter === 'MAIN' ? 'active' : ''}" data-cat-filter="MAIN" type="button">اصلی</button>
              <button class="su-tab ${catFilter === 'COMPLEMENTARY' ? 'active' : ''}" data-cat-filter="COMPLEMENTARY" type="button">مکمل</button>
              <button class="su-tab ${catFilter === 'STORE' ? 'active' : ''}" data-cat-filter="STORE" type="button">فروشگاه</button>
            </div>
            <button class="su-btn su-btn-primary" id="su-sel-favs" type="button">⭐ منتخب من</button>
            <button class="su-btn" id="su-sel-visible" type="button">انتخاب همه${scopeLabel}</button>
            <button class="su-btn" id="su-sel-none" type="button">حذف همه${scopeLabel}</button>
            <button class="su-btn" id="su-save-as-fav" type="button">💾 ذخیره به عنوان منتخب</button>
          </div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <label style="display:flex; align-items:center; gap:4px; font-size:11px; font-weight:600; cursor:pointer; color:#475569;">
              <input type="checkbox" id="su-toggle-cat-badges" ${showBadges ? 'checked' : ''} /> برچسب دسته‌ها
            </label>
            ${archivedCount > 0 ? `<span style="font-size:11px; color:#64748b;">${Utils.formatPrice(archivedCount)} سلف آرشیوشده</span>` : ''}
            <button class="su-btn" id="su-drawer-manage-btn" type="button">⚙️ مدیریت سلف‌ها</button>
          </div>
        </div>
        <div class="su-self-chips-wrap" id="su-chips-list"></div>
      `;

      drawer.querySelectorAll('[data-cat-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.state.drawerCategoryFilter = btn.getAttribute('data-cat-filter');
          this.renderSelfSelector();
        });
      });

      drawer.querySelector('#su-toggle-cat-badges').addEventListener('change', (e) => {
        this.state.uiPrefs = StorageService.setUiPrefs({ showSelfCategoryBadges: e.target.checked });
        this.renderSelfSelector();
      });

      drawer.querySelector('#su-drawer-manage-btn').addEventListener('click', () => {
        NS.SelfManagerModal.open(this);
      });

      const listEl = drawer.querySelector('#su-chips-list');
      visibleSelfs.forEach((s) => {
        const isSel = this.state.selectedSelfIds.includes(s.id);
        const isFav = this.state.favoriteSelfIds.includes(s.id);
        const catId = this.getSelfCategory(s.id, s.name);
        const catMeta = CONFIG.SELF_CATEGORIES[catId];
        const displayName = this.getSelfDisplayName(s.id, s.name);

        const chip = document.createElement('div');
        chip.className = `su-self-chip ${isSel ? 'selected' : ''}`;
        chip.title = displayName !== s.name ? `نام اصلی: ${s.name}` : s.name;
        chip.innerHTML = `
          <span class="su-fav-star ${isFav ? 'active' : ''}" data-fav-id="${s.id}" title="افزودن به لیست منتخب">★</span>
          <input type="checkbox" ${isSel ? 'checked' : ''} style="pointer-events:none;" />
          <span>${Utils.escapeHtml(displayName)}</span>
          ${showBadges ? `<span class="su-cat-pill ${catMeta.badgeClass}">${catMeta.label}</span>` : ''}
        `;

        chip.querySelector('[data-fav-id]').addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = this.state.favoriteSelfIds.indexOf(s.id);
          if (idx > -1) this.state.favoriteSelfIds.splice(idx, 1);
          else this.state.favoriteSelfIds.push(s.id);
          StorageService.setFavoriteSelfIds(this.state.favoriteSelfIds);
          this.renderSelfSelector();
        });

        chip.addEventListener('click', () => {
          const idx = this.state.selectedSelfIds.indexOf(s.id);
          if (idx > -1) this.state.selectedSelfIds.splice(idx, 1);
          else this.state.selectedSelfIds.push(s.id);
          StorageService.setSelectedSelfIds(this.state.selectedSelfIds);
          this.renderSelfSelector();
          this.loadAllData();
        });

        listEl.appendChild(chip);
      });

      drawer.querySelector('#su-sel-favs').addEventListener('click', () => {
        this.state.selectedSelfIds = this.state.favoriteSelfIds.filter((id) => !this.isSelfArchived(id));
        StorageService.setSelectedSelfIds(this.state.selectedSelfIds);
        this.renderSelfSelector();
        this.loadAllData();
      });

      drawer.querySelector('#su-sel-visible').addEventListener('click', () => {
        const merged = new Set(this.state.selectedSelfIds);
        visibleSelfs.forEach((s) => merged.add(s.id));
        this.state.selectedSelfIds = Array.from(merged);
        StorageService.setSelectedSelfIds(this.state.selectedSelfIds);
        this.renderSelfSelector();
        this.loadAllData();
      });

      drawer.querySelector('#su-sel-none').addEventListener('click', () => {
        const visibleIds = new Set(visibleSelfs.map((s) => s.id));
        this.state.selectedSelfIds = this.state.selectedSelfIds.filter((id) => !visibleIds.has(id));
        StorageService.setSelectedSelfIds(this.state.selectedSelfIds);
        this.renderSelfSelector();
        this.loadAllData();
      });

      drawer.querySelector('#su-save-as-fav').addEventListener('click', () => {
        this.state.favoriteSelfIds = [...this.getActiveSelectedSelfIds()];
        StorageService.setFavoriteSelfIds(this.state.favoriteSelfIds);
        this.renderSelfSelector();
        this.showToast('لیست منتخب شما بروزرسانی شد.', 'success');
      });
    }

    updateHeaderInfo() {
      const { Utils } = NS;
      const s = Utils.formatDateISO(this.state.weekStart);
      const e = Utils.formatDateISO(Utils.addDays(this.state.weekStart, 6));
      this.modalEl.querySelector('#su-week-label').textContent = `${Utils.toPersianDate(s)} تا ${Utils.toPersianDate(e)}`;

      if (this.state.remainCredit === null) {
        const domCredit = Utils.extractCreditFromDOM();
        if (domCredit !== null) this.state.remainCredit = domCredit;
      }

      const creditEl = this.modalEl.querySelector('#su-credit-display');
      if (this.state.remainCredit !== null) {
        creditEl.textContent = `اعتبار: ${Utils.formatPrice(Utils.rialToToman(this.state.remainCredit))} تومان`;
      } else {
        creditEl.textContent = 'اعتبار: نامشخص';
      }
    }

    rebuildReservesFromCache() {
      const { Utils } = NS;
      const weekIso = Utils.formatDateISO(this.state.weekStart);
      const activeIds = this.getActiveSelectedSelfIds();

      const reservesByKey = {};
      const reserveMapById = {};

      const globalReserves = this.cache.getGlobalReserves(weekIso);
      if (globalReserves) {
        globalReserves.forEach((r) => {
          if (r && r.selected && r.selectedCount > 0) {
            reservesByKey[Utils.getReserveKey(r.programId, r.foodId)] = r;
            reserveMapById[r.id] = r;
          }
        });
      } else {
        activeIds.forEach((selfId) => {
          const list = this.cache.getReserves(weekIso, selfId) || [];
          list.forEach((r) => {
            if (r && r.selected && r.selectedCount > 0) {
              reservesByKey[Utils.getReserveKey(r.programId, r.foodId)] = r;
              reserveMapById[r.id] = r;
            }
          });
        });
      }

      this.state.reservesByKey = reservesByKey;
      this.state.allWeekReservesList = Object.values(reserveMapById).sort(
        (a, b) => (a.programDateTime || 0) - (b.programDateTime || 0) || Number(a.mealTypeId) - Number(b.mealTypeId)
      );
    }

    reRenderActiveViews() {
      this.updateHeaderInfo();
      this.renderGrid();
      if (typeof this.activeWizardRefresh === 'function') {
        this.activeWizardRefresh();
      }
      if (typeof this.activeSummaryRefresh === 'function') {
        this.activeSummaryRefresh();
      }
    }

    async loadAllData({ forceRefresh = false } = {}) {
      const { Utils, CONFIG } = NS;
      const container = this.modalEl.querySelector('#su-body-container');
      const ids = this.getActiveSelectedSelfIds();
      this.updateHeaderInfo();

      if (ids.length === 0) {
        container.innerHTML =
          '<div style="text-align:center; padding:40px;">لطفاً از «🏢 سلف‌ها» حداقل یک سلف را انتخاب کنید.</div>';
        return;
      }

      const weekIso = Utils.formatDateISO(this.state.weekStart);
      const allInCache =
        !forceRefresh &&
        ids.every(
          (id) =>
            this.cache.getPrograms(weekIso, id) !== null &&
            (this.cache.getGlobalReserves(weekIso) !== null || this.cache.getReserves(weekIso, id) !== null)
        );

      if (!allInCache) {
        container.innerHTML =
          '<div style="text-align:center; padding:45px; font-weight:bold; color:#16a34a;">⏳ در حال دریافت برنامه‌های غذایی...</div>';
      }

      try {
        const [creditVal, selfPayloads] = await Promise.all([
          this.api.fetchUserCredit().catch(() => null),
          Utils.runWithConcurrency(ids, CONFIG.MAX_CONCURRENT_REQUESTS, (id) =>
            this.api
              .fetchSelfProgram(id, this.state.weekStart, { bypassCache: forceRefresh })
              .then((data) => ({ selfId: id, data }))
              .catch(() => ({ selfId: id, data: null }))
          ),
        ]);

        if (creditVal !== null) {
          this.state.remainCredit = creditVal;
        } else {
          const domCredit = Utils.extractCreditFromDOM();
          if (domCredit !== null) this.state.remainCredit = domCredit;
        }

        this.state.programsBySelf = {};
        selfPayloads.forEach(({ selfId, data }) => {
          if (!data) return;
          this.state.programsBySelf[selfId] = data.programs || [];
        });

        this.rebuildReservesFromCache();
        this.reRenderActiveViews();
      } catch (err) {
        this.showToast(`خطا در بارگذاری: ${err.message}`, 'error');
      }
    }

    getEffectivePivotMode() {
      if (this.state.pivotMode !== 'AUTO') return this.state.pivotMode;
      const { mealType, day } = this.state.filters;
      if (day !== 'ALL' && mealType === 'ALL') return 'SELF_BY_MEAL';
      if (mealType !== 'ALL' && day === 'ALL') return 'SELF_BY_DAY';
      return 'MEAL_BY_DAY';
    }

    renderGrid() {
      const { CONFIG, Utils, StorageService } = NS;
      const container = this.modalEl.querySelector('#su-body-container');
      const { mealType, day, searchQuery, onlyReserved, hideExpired } = this.state.filters;
      const mode = this.getEffectivePivotMode();
      const activeIds = this.getActiveSelectedSelfIds();

      const visibleDays = day === 'ALL' ? CONFIG.DAYS_ORDER : CONFIG.DAYS_ORDER.filter((d) => d === day);
      const visibleMeals = mealType === 'ALL' ? CONFIG.MEALS : CONFIG.MEALS.filter((m) => m.id === mealType);

      const dayDatesMap = {};
      CONFIG.DAYS_ORDER.forEach((dName, idx) => {
        dayDatesMap[dName] = Utils.formatDateISO(Utils.addDays(this.state.weekStart, idx));
      });

      const matchProgram = (prog, selfObj) => {
        const isReserved = Boolean(this.findReserveForProgram(prog));
        if (onlyReserved && !isReserved) return false;
        if (hideExpired && prog.reserveRuleViolated && !isReserved) return false;
        if (searchQuery) {
          const q = searchQuery.toLowerCase();
          const alias = this.getSelfDisplayName(selfObj.id, selfObj.name).toLowerCase();
          const resolved = this.state.uiPrefs.showCustomMenus
            ? StorageService.getResolvedMenuForProgram(prog)
            : null;
          const mTxt = resolved ? JSON.stringify(resolved).toLowerCase() : '';
          return (
            (prog.foodName || '').toLowerCase().includes(q) ||
            (selfObj.name || '').toLowerCase().includes(q) ||
            alias.includes(q) ||
            mTxt.includes(q)
          );
        }
        return true;
      };

      const filteredProgramsBySelf = {};
      activeIds.forEach((selfId) => {
        const selfObj = this.getSelfById(selfId);
        const raw = this.state.programsBySelf[selfId] || [];
        const maxFiltered = this.applyMaxVoucherFilter(raw, selfId);
        filteredProgramsBySelf[selfId] = maxFiltered.filter((p) => matchProgram(p, selfObj));
      });

      const table = document.createElement('table');
      table.className = 'su-grid-table';
      const thead = document.createElement('thead');
      const tbody = document.createElement('tbody');

      if (mode === 'MEAL_BY_DAY') {
        const hRow = document.createElement('tr');
        hRow.innerHTML = '<th class="su-row-header">وعده غذایی</th>';
        visibleDays.forEach((dName) => {
          hRow.innerHTML += `<th><div>${CONFIG.DAYS_FA[dName]}</div><div style="font-size:11px; font-weight:normal;">${Utils.toPersianDate(dayDatesMap[dName])}</div></th>`;
        });
        thead.appendChild(hRow);

        visibleMeals.forEach((mObj) => {
          const tr = document.createElement('tr');
          tr.innerHTML = `<td class="su-row-header"><span class="su-meal-badge su-meal-${mObj.id}" style="font-size:13px; padding:5px 12px;">${mObj.name}</span></td>`;

          visibleDays.forEach((dName) => {
            const td = document.createElement('td');
            const dateIso = dayDatesMap[dName];

            activeIds.forEach((selfId) => {
              const selfObj = this.getSelfById(selfId);
              const progs = (filteredProgramsBySelf[selfId] || []).filter(
                (p) => (p.dayTranslated === dName || p.date === dateIso) && Number(p.mealTypeId) === mObj.id
              );
              progs.forEach((prog) => {
                td.appendChild(this.createFoodCardElement(prog, selfObj, this.findReserveForProgram(prog), true));
              });
            });
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
      } else if (mode === 'SELF_BY_MEAL') {
        const hRow = document.createElement('tr');
        hRow.innerHTML = '<th class="su-row-header">سلف / رستوران</th>';
        visibleMeals.forEach((mObj) => {
          hRow.innerHTML += `<th>${mObj.name} (${day === 'ALL' ? 'همه روزها' : CONFIG.DAYS_FA[day]})</th>`;
        });
        thead.appendChild(hRow);

        activeIds.forEach((selfId) => {
          const selfObj = this.getSelfById(selfId);
          const tr = document.createElement('tr');
          tr.innerHTML = `<td class="su-row-header">${Utils.escapeHtml(this.getSelfDisplayName(selfId, selfObj.name))}</td>`;

          visibleMeals.forEach((mObj) => {
            const td = document.createElement('td');
            const progs = (filteredProgramsBySelf[selfId] || []).filter(
              (p) => visibleDays.includes(p.dayTranslated) && Number(p.mealTypeId) === mObj.id
            );
            progs.forEach((prog) => {
              td.appendChild(this.createFoodCardElement(prog, selfObj, this.findReserveForProgram(prog), false));
            });
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
      } else {
        const hRow = document.createElement('tr');
        hRow.innerHTML = '<th class="su-row-header">سلف / رستوران</th>';
        visibleDays.forEach((dName) => {
          hRow.innerHTML += `<th><div>${CONFIG.DAYS_FA[dName]}</div><div style="font-size:11px; font-weight:normal;">${Utils.toPersianDate(dayDatesMap[dName])}</div></th>`;
        });
        thead.appendChild(hRow);

        activeIds.forEach((selfId) => {
          const selfObj = this.getSelfById(selfId);
          const tr = document.createElement('tr');
          tr.innerHTML = `<td class="su-row-header">${Utils.escapeHtml(this.getSelfDisplayName(selfId, selfObj.name))}</td>`;

          visibleDays.forEach((dName) => {
            const td = document.createElement('td');
            const dateIso = dayDatesMap[dName];
            const progs = (filteredProgramsBySelf[selfId] || [])
              .filter(
                (p) =>
                  (p.dayTranslated === dName || p.date === dateIso) &&
                  (mealType === 'ALL' ? true : Number(p.mealTypeId) === mealType)
              )
              .sort((a, b) => Number(a.mealTypeId) - Number(b.mealTypeId));

            progs.forEach((prog) => {
              td.appendChild(this.createFoodCardElement(prog, selfObj, this.findReserveForProgram(prog), false));
            });
            tr.appendChild(td);
          });
          tbody.appendChild(tr);
        });
      }

      table.appendChild(thead);
      table.appendChild(tbody);
      container.innerHTML = '';
      container.appendChild(table);
    }

    createFoodCardElement(prog, selfObj, reserveObj, showSelfBadge = true) {
      const { Utils, StorageService } = NS;
      const isReserved = Boolean(reserveObj);
      const card = document.createElement('div');
      const isLocked = isReserved ? prog.cancelRuleViolated : prog.reserveRuleViolated;
      card.className = `su-food-card ${isReserved ? 'reserved' : ''} ${isLocked ? 'expired' : ''}`;

      const samadPayToman = Utils.rialToToman(prog.price);
      const subType = prog.programFoodTypes && prog.programFoodTypes[0];
      const beside = (subType && subType.besideFoodNames) || '';
      const displayName = this.getSelfDisplayName(selfObj.id, selfObj.name);

      let manualHtml = '';
      if (this.state.uiPrefs.showCustomMenus) {
        const resolvedMenu = StorageService.getResolvedMenuForProgram(prog);
        if (resolvedMenu && ((resolvedMenu.items && resolvedMenu.items.length > 0) || resolvedMenu.note)) {
          const worthToman = resolvedMenu.subsidyWorthToman || samadPayToman * 10;
          const rows = (resolvedMenu.items || [])
            .map((it) => {
              const orig = Number(it.originalPriceToman || it.priceToman) || 0;
              const extra =
                typeof it.extraPayToman === 'number' ? it.extraPayToman : Math.max(0, orig - worthToman);
              return `
                <div class="su-manual-item">
                  <span>• ${Utils.escapeHtml(it.name)}</span>
                  <span>
                    ${orig ? `<del style="color:#94a3b8; font-size:10px; margin-left:4px;">${Utils.formatPrice(orig)}</del>` : ''}
                    ${
                      extra === 0
                        ? '<span class="su-pay-free">صفر تومان</span>'
                        : `<span class="su-pay-badge">+${Utils.formatPrice(extra)} ت</span>`
                    }
                  </span>
                </div>
              `;
            })
            .join('');

          manualHtml = `
            <div class="su-manual-box">
              <div class="su-manual-header">
                <span>یارانه: ${Utils.formatPrice(worthToman)} ت</span>
                <span>پرداختی در محل:</span>
              </div>
              ${rows}
              ${resolvedMenu.note ? `<div style="margin-top:3px; font-style:italic;">${Utils.escapeHtml(resolvedMenu.note)}</div>` : ''}
            </div>
          `;
        }
      }

      card.innerHTML = `
        <div class="su-card-top">
          ${
            showSelfBadge
              ? `<span class="su-self-tag" title="${Utils.escapeHtml(selfObj.name)}">${Utils.escapeHtml(displayName)}</span>`
              : `<span class="su-meal-badge su-meal-${prog.mealTypeId}">${Utils.escapeHtml(prog.mealTypeName)}</span>`
          }
          <span style="color:#15803d; font-weight:700;">بن: ${Utils.formatPrice(samadPayToman)} ت</span>
        </div>
        <div class="su-food-name">${Utils.escapeHtml(prog.foodName)}</div>
        ${beside ? `<div class="su-beside">مخلفات: ${Utils.escapeHtml(beside)}</div>` : ''}
        ${manualHtml}
        <div class="su-card-actions" data-action-slot="1"></div>
      `;

      const slot = card.querySelector('[data-action-slot]');
      const actionKey = Utils.getReserveKey(prog.programId, prog.foodId);
      const isBusy = this.pendingActions.has(actionKey);

      if (isReserved) {
        if (prog.cancelRuleViolated) {
          slot.innerHTML = '<span class="su-status-tag su-status-reserved">✓ رزرو شده (قفل)</span>';
        } else {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'su-btn su-btn-danger';
          b.style.cssText = 'padding:2px 8px; font-size:11px;';
          b.disabled = isBusy;
          b.textContent = isBusy ? '⏳ ...' : '✕ لغو رزرو';
          b.addEventListener('click', () => this.handleReserveAction(prog, selfObj, 'CANCEL', reserveObj));
          slot.appendChild(b);
        }
      } else if (prog.reserveRuleViolated) {
        slot.innerHTML = '<span class="su-status-tag su-status-locked">🔒 مهلت گذشته</span>';
      } else {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'su-btn su-btn-primary';
        b.style.cssText = 'padding:2px 8px; font-size:11px;';
        b.disabled = isBusy;
        b.textContent = isBusy ? '⏳ ...' : '+ رزرو';
        b.addEventListener('click', () => this.handleReserveAction(prog, selfObj, 'RESERVE', null));
        slot.appendChild(b);
      }

      return card;
    }

    async handleReserveAction(prog, selfObj, actionType, existingReserve) {
      const { Utils } = NS;
      const actionKey = Utils.getReserveKey(prog.programId, prog.foodId);
      if (this.pendingActions.has(actionKey)) return;

      const weekIso = Utils.formatDateISO(this.state.weekStart);
      const priceRial = Number(prog.price) || 0;
      const prevCredit = this.state.remainCredit;

      this.pendingActions.add(actionKey);
      this.reRenderActiveViews();

      try {
        if (actionType === 'RESERVE') {
          const payload = await this.api.reserveProgram(prog);
          const newReserveId = payload && payload.id ? payload.id : Date.now();
          const subType = prog.programFoodTypes && prog.programFoodTypes[0];

          const optimisticReserve = {
            id: newReserveId,
            programId: prog.programId,
            foodId: prog.foodId,
            foodTypeId: Utils.resolveFoodTypeId(prog),
            selfId: selfObj.id,
            selfName: selfObj.name,
            foodNames: prog.foodName,
            besideFoodNames: (subType && subType.besideFoodNames) || '',
            mealTypeId: Number(prog.mealTypeId),
            price: priceRial,
            selected: true,
            selectedCount: 1,
            dayTranslated: prog.dayTranslated,
            programDate: prog.date,
            programDateStr: Utils.toPersianDate(prog.date),
            programDateTime: prog.date ? Date.parse(`${prog.date}T00:00:00Z`) : Date.now(),
          };

          this.cache.applyOptimisticReserve(weekIso, selfObj.id, optimisticReserve);
          if (typeof this.state.remainCredit === 'number') {
            this.state.remainCredit -= priceRial;
          }
          this.rebuildReservesFromCache();
          this.showToast(`«${prog.foodName}» با موفقیت رزرو شد.`, 'success', 2600);
        } else {
          const targetReserve = existingReserve || this.findReserveForProgram(prog);
          if (!targetReserve || !targetReserve.id) {
            throw new Error('شناسه رزرو برای لغو پیدا نشد. لطفاً یک بار بروزرسانی بزنید.');
          }

          await this.api.cancelReserve(targetReserve.id);
          this.cache.applyOptimisticCancel(weekIso, targetReserve.id);
          if (typeof this.state.remainCredit === 'number') {
            this.state.remainCredit += priceRial * (targetReserve.selectedCount || 1);
          }
          this.rebuildReservesFromCache();
          this.showToast(`رزرو «${prog.foodName}» لغو شد.`, 'info', 2600);
        }

        this.pendingActions.delete(actionKey);
        this.reRenderActiveViews();

        // Authoritative single-self sync with cache bypass to reconcile server truth
        try {
          const fresh = await this.api.fetchSelfProgram(selfObj.id, this.state.weekStart, {
            bypassCache: true,
          });
          if (fresh && fresh.programs) {
            this.state.programsBySelf[selfObj.id] = fresh.programs;
          }
          this.rebuildReservesFromCache();
          this.reRenderActiveViews();
        } catch {
          // Keep optimistic state if background sync fails transiently
        }
      } catch (err) {
        this.state.remainCredit = prevCredit;
        this.pendingActions.delete(actionKey);
        this.reRenderActiveViews();
        this.showToast(`خطا در عملیات: ${err.message}`, 'error', 4500);
      }
    }
  }

  NS.AutoTabRetitler = AutoTabRetitler;
  NS.UnifiedDashboard = UnifiedDashboard;
})();