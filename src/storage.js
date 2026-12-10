(function () {
  'use strict';

  const NS = (window.__SamadUnifiedNS__ = window.__SamadUnifiedNS__ || {});

  class StorageService {
    static get(key, defaultValue = null) {
      try {
        const raw = localStorage.getItem(NS.CONFIG.STORAGE_PREFIX + key);
        return raw !== null ? JSON.parse(raw) : defaultValue;
      } catch {
        return defaultValue;
      }
    }

    static set(key, value) {
      try {
        localStorage.setItem(NS.CONFIG.STORAGE_PREFIX + key, JSON.stringify(value));
      } catch (err) {
        console.error('[SamadUnified] Storage Error:', err);
      }
    }

    static getSelectedSelfIds() {
      return this.get('selected_selfs', NS.CONFIG.DEFAULT_SELF_IDS);
    }

    static setSelectedSelfIds(ids) {
      this.set('selected_selfs', ids);
    }

    static getFavoriteSelfIds() {
      return this.get('favorite_selfs', NS.CONFIG.DEFAULT_SELF_IDS);
    }

    static setFavoriteSelfIds(ids) {
      this.set('favorite_selfs', ids);
    }

    static getSelfMetaMap() {
      return this.get('self_meta_map', {});
    }

    static setSelfMetaMap(map) {
      this.set('self_meta_map', map);
    }

    static updateSelfMeta(selfId, patch) {
      const map = this.getSelfMetaMap();
      const key = String(selfId);
      const current = map[key] || {};
      const next = { ...current, ...patch };

      if (next.alias !== undefined) {
        next.alias = String(next.alias || '').trim();
        if (!next.alias) delete next.alias;
      }
      if (!next.category) delete next.category;
      if (!next.archived) delete next.archived;

      if (Object.keys(next).length === 0) {
        delete map[key];
      } else {
        map[key] = next;
      }
      this.setSelfMetaMap(map);
      return map;
    }

    static getUiPrefs() {
      return {
        showCustomMenus: true,
        onlyMaxVoucher: false,
        toolbarCollapsed: false,
        showMissingMeals: true,
        showSummaryDetails: false,
        showSelfCategoryBadges: true,
        ...this.get('ui_prefs', {}),
      };
    }

    static setUiPrefs(patch) {
      const next = { ...this.getUiPrefs(), ...patch };
      this.set('ui_prefs', next);
      return next;
    }

    static getBulkSchemas() {
      return this.get('bulk_menu_schemas', {});
    }

    static saveBulkSchema(schemaObj) {
      if (!schemaObj || !schemaObj.selfId) {
        throw new Error('فیلد selfId در JSON الزامی است.');
      }
      const all = this.getBulkSchemas();
      all[String(schemaObj.selfId)] = schemaObj;
      this.set('bulk_menu_schemas', all);
    }

    static deleteBulkSchema(selfId) {
      const all = this.getBulkSchemas();
      delete all[String(selfId)];
      this.set('bulk_menu_schemas', all);
    }

    static getAllManualMenus() {
      return this.get('manual_menus', {});
    }

    static saveManualMenuForSlot(selfId, dateOrGlobal, mealTypeId, data) {
      const all = this.getAllManualMenus();
      const key = `${selfId}_${dateOrGlobal}_${mealTypeId}`;
      all[key] = data;
      this.set('manual_menus', all);
    }

    static deleteManualMenuKey(key) {
      const all = this.getAllManualMenus();
      delete all[key];
      this.set('manual_menus', all);
    }

    static getResolvedMenuForProgram(prog) {
      const allBulk = this.getBulkSchemas();
      const selfSchema = allBulk[String(prog.selfId)];
      const samadPriceToman = NS.Utils.rialToToman(prog.price);

      if (selfSchema && selfSchema.tiers) {
        const tier =
          selfSchema.tiers[String(samadPriceToman)] ||
          selfSchema.tiers[String(prog.price)] ||
          selfSchema.tiers.DEFAULT;
        if (tier && tier.days && Array.isArray(tier.days[prog.dayTranslated])) {
          return {
            source: 'BULK',
            subsidyWorthToman: tier.subsidyWorthToman || samadPriceToman * 10,
            items: tier.days[prog.dayTranslated],
            note: selfSchema.note || '',
          };
        }
      }

      const allManual = this.getAllManualMenus();
      const slotManual =
        allManual[`${prog.selfId}_${prog.date}_${prog.mealTypeId}`] ||
        allManual[`${prog.selfId}_GLOBAL_${prog.mealTypeId}`];

      if (slotManual) {
        return {
          source: 'MANUAL',
          subsidyWorthToman: slotManual.subsidyWorthToman || samadPriceToman * 10,
          items: slotManual.items || [],
          note: slotManual.note || '',
        };
      }
      return null;
    }

    static exportBackup() {
      return {
        app: 'SamadUnified',
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        data: {
          selected_selfs: this.getSelectedSelfIds(),
          favorite_selfs: this.getFavoriteSelfIds(),
          self_meta_map: this.getSelfMetaMap(),
          ui_prefs: this.getUiPrefs(),
          bulk_menu_schemas: this.getBulkSchemas(),
          manual_menus: this.getAllManualMenus(),
        },
      };
    }

    static importBackup(
      rawPayload,
      { includeSelfSettings = true, includeCustomMenus = true, merge = false } = {}
    ) {
      if (!rawPayload || typeof rawPayload !== 'object') {
        throw new Error('ساختار فایل پشتیبان نامعتبر است.');
      }

      const data =
        rawPayload.data && typeof rawPayload.data === 'object' ? rawPayload.data : rawPayload;
      const importedKeys = [];

      if (includeSelfSettings) {
        if (Array.isArray(data.selected_selfs)) {
          this.setSelectedSelfIds(data.selected_selfs.map(Number).filter(Number.isFinite));
          importedKeys.push('selected_selfs');
        }
        if (Array.isArray(data.favorite_selfs)) {
          this.setFavoriteSelfIds(data.favorite_selfs.map(Number).filter(Number.isFinite));
          importedKeys.push('favorite_selfs');
        }
        if (
          data.self_meta_map &&
          typeof data.self_meta_map === 'object' &&
          !Array.isArray(data.self_meta_map)
        ) {
          const nextMeta = merge
            ? { ...this.getSelfMetaMap(), ...data.self_meta_map }
            : data.self_meta_map;
          this.setSelfMetaMap(nextMeta);
          importedKeys.push('self_meta_map');
        }
        if (data.ui_prefs && typeof data.ui_prefs === 'object' && !Array.isArray(data.ui_prefs)) {
          this.setUiPrefs(data.ui_prefs);
          importedKeys.push('ui_prefs');
        }
      }

      if (includeCustomMenus) {
        if (
          data.bulk_menu_schemas &&
          typeof data.bulk_menu_schemas === 'object' &&
          !Array.isArray(data.bulk_menu_schemas)
        ) {
          const nextBulk = merge
            ? { ...this.getBulkSchemas(), ...data.bulk_menu_schemas }
            : data.bulk_menu_schemas;
          this.set('bulk_menu_schemas', nextBulk);
          importedKeys.push('bulk_menu_schemas');
        }
        if (
          data.manual_menus &&
          typeof data.manual_menus === 'object' &&
          !Array.isArray(data.manual_menus)
        ) {
          const nextManual = merge
            ? { ...this.getAllManualMenus(), ...data.manual_menus }
            : data.manual_menus;
          this.set('manual_menus', nextManual);
          importedKeys.push('manual_menus');
        }
      }

      if (importedKeys.length === 0) {
        throw new Error('هیچ داده معتبری مطابق گزینه‌های انتخاب‌شده در JSON یافت نشد.');
      }

      return importedKeys;
    }
  }

  NS.StorageService = StorageService;
})();

