(function () {
  'use strict';

  const NS = (window.__SamadUnifiedNS__ = window.__SamadUnifiedNS__ || {});

  class Utils {
    static debounce(fn, delayMs) {
      let timer = null;
      return function (...args) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delayMs);
      };
    }

    static normalizeDigits(str) {
      return String(str || '')
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
    }

    static rialToToman(rial) {
      return Math.trunc((Number(rial) || 0) / 10);
    }

    static formatPrice(num) {
      return Number(num || 0).toLocaleString('fa-IR');
    }

    static toPersianDate(isoDateStr) {
      if (!isoDateStr) return '';
      try {
        const [y, m, d] = isoDateStr.split('-').map(Number);
        return new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric' }).format(
          new Date(y, m - 1, d)
        );
      } catch {
        return isoDateStr;
      }
    }

    static getSaturdayOfWeek(referenceDate = new Date()) {
      const date = new Date(referenceDate);
      const day = date.getDay();
      const diff = day === 6 ? 0 : -(day + 1);
      date.setDate(date.getDate() + diff);
      date.setHours(0, 0, 0, 0);
      return date;
    }

    static addDays(dateObj, days) {
      const result = new Date(dateObj);
      result.setDate(result.getDate() + days);
      return result;
    }

    static formatDateISO(dateObj) {
      const y = dateObj.getFullYear();
      const m = String(dateObj.getMonth() + 1).padStart(2, '0');
      const d = String(dateObj.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }

    static formatWeekStartParam(dateObj) {
      return `${this.formatDateISO(dateObj)}+00:00:00`;
    }

    static getDefaultSelfCategory(selfName) {
      const name = String(selfName || '').trim();
      if (/فروشگاه|دیلی\s*مارکت|تعاونی/.test(name)) {
        return 'STORE';
      }
      const isComplementaryKeyword = /تریا|کافه|فود|ویونا|مکمل/.test(name);
      if (!isComplementaryKeyword && (/خوابگاه/.test(name) || (/غذاخوری/.test(name) && /مرکزی/.test(name)))) {
        return 'MAIN';
      }
      return 'COMPLEMENTARY';
    }

    static normalizePersianText(str) {
      return String(str || '')
        .replace(/ي/g, 'ی')
        .replace(/ك/g, 'ک')
        .replace(/\u200c/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    static normalizeFoodKey(foodName) {
      return this.normalizePersianText(foodName).replace(/\s+/g, '').toLowerCase();
    }

    static isVoucherFoodName(foodName) {
      const normalized = this.normalizePersianText(foodName);
      return /^(خرید(\s|$)|بن(\s|$)|اعتبار(\s|$))/.test(normalized);
    }

    static resolveFoodTypeId(prog) {
      if (!prog) return null;
      const firstType = Array.isArray(prog.programFoodTypes) ? prog.programFoodTypes[0] : null;
      const raw =
        prog.foodTypeId ??
        (firstType ? firstType.foodTypeId ?? firstType.id : null) ??
        prog.foodId;
      return raw != null ? Number(raw) : null;
    }

    static getReserveKey(programId, foodId) {
      return `${programId}_${foodId ?? ''}`;
    }

    static getDayKeyFromReserve(reserve, programsBySelf = {}) {
      const { DAYS_ORDER, DAYS_FA } = NS.CONFIG;
      if (!reserve) return null;

      if (reserve.dayTranslated && DAYS_FA[reserve.dayTranslated]) {
        return reserve.dayTranslated;
      }

      if (reserve.programId) {
        for (const progs of Object.values(programsBySelf)) {
          const match = (progs || []).find((p) => Number(p.programId) === Number(reserve.programId));
          if (match && match.dayTranslated && DAYS_FA[match.dayTranslated]) {
            return match.dayTranslated;
          }
        }
      }

      if (typeof reserve.programDateTime === 'number' && Number.isFinite(reserve.programDateTime)) {
        try {
          const enWeekday = new Intl.DateTimeFormat('en-US', {
            weekday: 'long',
            timeZone: 'Asia/Tehran',
          }).format(new Date(reserve.programDateTime));
          if (DAYS_ORDER.includes(enWeekday)) return enWeekday;
        } catch {
          // Fall through to string date parsing
        }
      }

      if (typeof reserve.programDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(reserve.programDate)) {
        const [y, m, d] = reserve.programDate.slice(0, 10).split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        if (!Number.isNaN(dt.getTime())) {
          const jsMap = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          return jsMap[dt.getDay()] || null;
        }
      }

      return null;
    }

    static getPersianWeekdayFromReserve(reserve, programsBySelf = {}) {
      const dayKey = this.getDayKeyFromReserve(reserve, programsBySelf);
      if (dayKey && NS.CONFIG.DAYS_FA[dayKey]) {
        return NS.CONFIG.DAYS_FA[dayKey];
      }
      return '—';
    }

    static extractCreditFromDOM() {
      if (!document.body) return null;
      const excludedIds = new Set(['samad-unified-modal', 'samad-unified-trigger']);
      const regex = /اعتبار\s*شما\s*[:：]?\s*([-−]?\s*[0-9۰-۹٠-٩,٬]+\s*[-−]?)\s*(تومان|ریال)?/;

      for (const child of Array.from(document.body.children)) {
        if (
          excludedIds.has(child.id) ||
          child.classList.contains('su-submodal-backdrop') ||
          child.classList.contains('su-toast-container')
        ) {
          continue;
        }
        const text = child.innerText || child.textContent || '';
        const match = text.match(regex);
        if (match) {
          const normalized = this.normalizeDigits(match[1])
            .replace(/[,٬\s]/g, '')
            .replace(/−/g, '-');
          const isNegative = normalized.includes('-');
          const digitsOnly = normalized.replace(/-/g, '');
          if (!digitsOnly) continue;
          const numericValue = Number(digitsOnly) * (isNegative ? -1 : 1);
          if (!Number.isFinite(numericValue)) continue;
          const unit = match[2] || 'تومان';
          return unit === 'ریال' ? numericValue : numericValue * 10;
        }
      }

      return null;
    }

    static async runWithConcurrency(items, limit, worker) {
      if (!items.length) return [];
      const results = new Array(items.length);
      let cursor = 0;

      const runner = async () => {
        while (cursor < items.length) {
          const idx = cursor++;
          results[idx] = await worker(items[idx], idx);
        }
      };

      const poolSize = Math.min(Math.max(1, limit), items.length);
      await Promise.all(Array.from({ length: poolSize }, () => runner()));
      return results;
    }

    static escapeHtml(str) {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
    }
  }

  NS.Utils = Utils;
})();