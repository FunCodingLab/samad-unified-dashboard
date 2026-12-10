(function () {
  'use strict';

  const NS = (window.__SamadUnifiedNS__ = window.__SamadUnifiedNS__ || {});

  class ModalManager {
    constructor() {
      this.stack = [];
    }

    openSubmodal(backdropEl, onClose = null) {
      const entry = { el: backdropEl, onClose };
      backdropEl.addEventListener('click', (e) => {
        if (e.target === backdropEl) {
          this.closeSubmodal(backdropEl);
        }
      });
      this.stack.push(entry);
      document.body.appendChild(backdropEl);
      return entry;
    }

    closeSubmodal(backdropEl) {
      const idx = this.stack.findIndex((item) => item.el === backdropEl);
      if (idx === -1) {
        if (backdropEl && backdropEl.parentNode) backdropEl.remove();
        return false;
      }
      const [entry] = this.stack.splice(idx, 1);
      if (entry.el && entry.el.parentNode) {
        entry.el.remove();
      }
      if (typeof entry.onClose === 'function') {
        entry.onClose();
      }
      return true;
    }

    closeTopSubmodal() {
      if (this.stack.length === 0) return false;
      const top = this.stack[this.stack.length - 1];
      return this.closeSubmodal(top.el);
    }

    closeAllSubmodals() {
      while (this.stack.length > 0) {
        this.closeTopSubmodal();
      }
    }

    isTopSubmodal(backdropEl) {
      return this.stack.length > 0 && this.stack[this.stack.length - 1].el === backdropEl;
    }
  }

  class SummaryModal {
    static computeMissingMeals(dashboard) {
      const { DAYS_ORDER, DAYS_FA } = NS.CONFIG;
      const { Utils } = NS;
      const { programsBySelf, allWeekReservesList, weekStart } = dashboard.state;

      const allPrograms = [];
      Object.values(programsBySelf).forEach((progs) => {
        if (Array.isArray(progs)) {
          progs.forEach((p) => allPrograms.push(p));
        }
      });

      const reservedSlots = new Set();
      let hasAnyBreakfastReserve = false;

      allWeekReservesList.forEach((r) => {
        if (Number(r.mealTypeId) === 1) {
          hasAnyBreakfastReserve = true;
        }
        const dayKey = Utils.getDayKeyFromReserve(r, programsBySelf);
        if (dayKey) {
          reservedSlots.add(`${dayKey}_${Number(r.mealTypeId)}`);
        }
      });

      const missing = [];

      const allBreakfastProgs = allPrograms.filter((p) => Number(p.mealTypeId) === 1);
      if (!hasAnyBreakfastReserve && allBreakfastProgs.length > 0) {
        const allExpired = allBreakfastProgs.every((p) => Boolean(p.reserveRuleViolated));
        missing.push({
          type: 'BREAKFAST_QUOTA',
          label: 'صبحانه (سهمیه ۱ وعده در هفته)',
          mealId: 1,
          isExpired: allExpired,
        });
      }

      const dayDatesMap = {};
      DAYS_ORDER.forEach((dName, idx) => {
        dayDatesMap[dName] = Utils.formatDateISO(Utils.addDays(weekStart, idx));
      });

      DAYS_ORDER.forEach((dayName) => {
        const dateIso = dayDatesMap[dayName];
        [
          { id: 2, name: 'ناهار' },
          { id: 3, name: 'شام' },
        ].forEach((meal) => {
          const matchingProgs = allPrograms.filter(
            (p) =>
              (p.dayTranslated === dayName || p.date === dateIso) &&
              Number(p.mealTypeId) === meal.id
          );

          if (matchingProgs.length === 0) return;
          if (reservedSlots.has(`${dayName}_${meal.id}`)) return;

          const allExpired = matchingProgs.every((p) => Boolean(p.reserveRuleViolated));
          missing.push({
            type: 'MEAL_SLOT',
            dayName,
            label: `${DAYS_FA[dayName]} — ${meal.name}`,
            mealId: meal.id,
            isExpired: allExpired,
          });
        });
      });

      return missing;
    }

    static open(dashboard) {
      const { Utils, StorageService, CONFIG } = NS;
      const backdrop = document.createElement('div');
      backdrop.className = 'su-submodal-backdrop';

      const render = () => {
        const list = dashboard.state.allWeekReservesList || [];
        const missingList = this.computeMissingMeals(dashboard);
        const prefs = dashboard.state.uiPrefs;

        let totalToman = 0;

        const groupedMap = new Map();
        list.forEach((r) => {
          const priceT = Utils.rialToToman(r.price) * (r.selectedCount || 1);
          totalToman += priceT;
          const dayKey = Utils.getDayKeyFromReserve(r, dashboard.state.programsBySelf) || 'OTHER';
          const dayFa = CONFIG.DAYS_FA[dayKey] || '—';
          const dateLabel = r.programDateStr || r.programDate || '—';
          const groupKey = `${dayKey}__${dateLabel}`;

          if (!groupedMap.has(groupKey)) {
            groupedMap.set(groupKey, {
              dayKey,
              dayFa,
              dateLabel,
              orderIdx: CONFIG.DAYS_ORDER.indexOf(dayKey),
              items: [],
            });
          }
          groupedMap.get(groupKey).items.push({ reserve: r, priceT });
        });

        const groups = Array.from(groupedMap.values()).sort((a, b) => {
          const oa = a.orderIdx === -1 ? 99 : a.orderIdx;
          const ob = b.orderIdx === -1 ? 99 : b.orderIdx;
          return oa - ob;
        });

        const rowsHtml = groups
          .map((group, groupIdx) => {
            group.items.sort((a, b) => Number(a.reserve.mealTypeId) - Number(b.reserve.mealTypeId));
            const groupClass = groupIdx % 2 === 0 ? 'su-day-group-even' : 'su-day-group-odd';
            const rowSpan = group.items.length;

            return group.items
              .map(({ reserve: r, priceT }, itemIdx) => {
                const mealName = r.mealTypeId === 1 ? 'صبحانه' : r.mealTypeId === 2 ? 'ناهار' : 'شام';
                const displaySelfName = dashboard.getSelfDisplayName(r.selfId, r.selfName);
                const isFirst = itemIdx === 0;
                const rowClasses = `${groupClass}${isFirst && groupIdx > 0 ? ' su-day-group-start' : ''}`;

                return `
                  <tr class="${rowClasses}">
                    ${isFirst ? `<td rowspan="${rowSpan}" class="su-day-merged-cell">${Utils.escapeHtml(group.dayFa)}</td>` : ''}
                    ${isFirst ? `<td rowspan="${rowSpan}" class="su-detail-col">${Utils.escapeHtml(group.dateLabel)}</td>` : ''}
                    <td><span class="su-meal-badge su-meal-${r.mealTypeId}">${mealName}</span></td>
                    <td><strong>${Utils.escapeHtml(displaySelfName)}</strong></td>
                    <td>${Utils.escapeHtml(r.foodNames)}</td>
                    <td class="su-detail-col">${Utils.escapeHtml(r.besideFoodNames || '—')}</td>
                    <td class="su-detail-col">${Utils.formatPrice(priceT)} ت</td>
                  </tr>
                `;
              })
              .join('');
          })
          .join('');

        const missingChipsHtml =
          missingList.length === 0
            ? '<span style="font-size:12px; color:#15803d; font-weight:700;">✓ تمام وعده‌های فعال این هفته رزرو شده‌اند.</span>'
            : missingList
                .map(
                  (m) => `
                  <span class="su-missing-chip ${m.isExpired ? 'expired' : ''}">
                    <span>${Utils.escapeHtml(m.label)}</span>
                    <small style="opacity:0.8;">(${m.isExpired ? 'مهلت گذشته' : 'قابل رزرو'})</small>
                  </span>
                `
                )
                .join('');

        backdrop.innerHTML = `
          <div class="su-submodal su-summary-modal ${prefs.showSummaryDetails ? 'show-details' : ''}" style="width:820px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <h3 style="margin:0; font-size:16px; color:#15803d;">📋 لیست کامل غذاهای رزرو شده در این هفته</h3>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button class="su-btn ${prefs.showMissingMeals ? 'su-btn-active' : ''}" id="su-sum-toggle-missing" type="button">
                  ${prefs.showMissingMeals ? '🙈 مخفی کردن رزرو نشده‌ها' : `⚠️ وعده‌های رزرو نشده (${Utils.formatPrice(missingList.length)})`}
                </button>
                ${
                  list.length > 0
                    ? `<button class="su-btn ${prefs.showSummaryDetails ? 'su-btn-active' : ''}" id="su-sum-toggle-details" type="button">
                        ${prefs.showSummaryDetails ? '🙈 مخفی کردن تاریخ، مخلفات و مبلغ' : '👁 نمایش تاریخ، مخلفات و مبلغ'}
                      </button>`
                    : ''
                }
              </div>
            </div>

            <div class="su-missing-box ${prefs.showMissingMeals ? '' : 'hidden'}" id="su-missing-box">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <strong style="font-size:12px; color:#92400e;">⚠️ وعده‌های رزرو نشده این هفته (${Utils.formatPrice(missingList.length)} مورد)</strong>
                <span style="font-size:10px; color:#78350f;">محاسبه‌شده بر اساس وعده‌های موجود در سلف‌های انتخاب‌شده</span>
              </div>
              <div class="su-missing-chips">${missingChipsHtml}</div>
            </div>

            ${
              list.length === 0
                ? '<div style="padding:20px; text-align:center; color:#64748b;">هیچ رزروی در سلف‌های انتخابی برای این هفته یافت نشد.</div>'
                : `
                  <table class="su-grid-table su-summary-table" style="font-size:12px;">
                    <thead>
                      <tr>
                        <th>روز هفته</th>
                        <th class="su-detail-col">تاریخ</th>
                        <th>وعده</th>
                        <th>سلف / رستوران</th>
                        <th>نام غذا</th>
                        <th class="su-detail-col">مخلفات</th>
                        <th class="su-detail-col">مبلغ بن</th>
                      </tr>
                    </thead>
                    <tbody>${rowsHtml}</tbody>
                  </table>
                `
            }

            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:4px;">
              <div style="font-weight:800; font-size:13px; color:#15803d;">
                تعداد کل: ${Utils.formatPrice(list.length)} وعده
                <span class="su-detail-inline"> | جمع کل بن‌ها: ${Utils.formatPrice(totalToman)} تومان</span>
              </div>
              <button class="su-btn su-btn-danger" id="su-sum-close" type="button">بستن</button>
            </div>
          </div>
        `;

        const modalCard = backdrop.querySelector('.su-summary-modal');
        const toggleDetailsBtn = backdrop.querySelector('#su-sum-toggle-details');
        if (toggleDetailsBtn) {
          toggleDetailsBtn.addEventListener('click', () => {
            const next = !dashboard.state.uiPrefs.showSummaryDetails;
            dashboard.state.uiPrefs = StorageService.setUiPrefs({ showSummaryDetails: next });
            modalCard.classList.toggle('show-details', next);
            toggleDetailsBtn.classList.toggle('su-btn-active', next);
            toggleDetailsBtn.textContent = next
              ? '🙈 مخفی کردن تاریخ، مخلفات و مبلغ'
              : '👁 نمایش تاریخ، مخلفات و مبلغ';
          });
        }

        const toggleMissingBtn = backdrop.querySelector('#su-sum-toggle-missing');
        const missingBox = backdrop.querySelector('#su-missing-box');
        toggleMissingBtn.addEventListener('click', () => {
          const next = !dashboard.state.uiPrefs.showMissingMeals;
          dashboard.state.uiPrefs = StorageService.setUiPrefs({ showMissingMeals: next });
          missingBox.classList.toggle('hidden', !next);
          toggleMissingBtn.classList.toggle('su-btn-active', next);
          toggleMissingBtn.textContent = next
            ? '🙈 مخفی کردن رزرو نشده‌ها'
            : `⚠️ وعده‌های رزرو نشده (${Utils.formatPrice(missingList.length)})`;
        });

        backdrop.querySelector('#su-sum-close').addEventListener('click', () => {
          dashboard.modalManager.closeSubmodal(backdrop);
        });
      };

      dashboard.activeSummaryRefresh = render;
      dashboard.modalManager.openSubmodal(backdrop, () => {
        if (dashboard.activeSummaryRefresh === render) {
          dashboard.activeSummaryRefresh = null;
        }
      });

      render();
    }
  }

  class WizardModal {
    static createCompactActionNode(dashboard, prog, selfObj, reserveObj) {
      const { Utils } = NS;
      const isReserved = Boolean(reserveObj);
      const actionKey = Utils.getReserveKey(prog.programId, prog.foodId);
      const isBusy = dashboard.pendingActions.has(actionKey);

      if (isReserved) {
        if (prog.cancelRuleViolated) {
          const span = document.createElement('span');
          span.className = 'su-status-tag su-status-reserved';
          span.textContent = '✓ قفل';
          return span;
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'su-btn su-btn-danger';
        btn.style.cssText = 'padding:2px 8px; font-size:11px;';
        btn.disabled = isBusy;
        btn.textContent = isBusy ? '⏳' : '✕ لغو';
        btn.addEventListener('click', () => dashboard.handleReserveAction(prog, selfObj, 'CANCEL', reserveObj));
        return btn;
      }

      if (prog.reserveRuleViolated) {
        const span = document.createElement('span');
        span.className = 'su-status-tag su-status-locked';
        span.textContent = '🔒 مهلت';
        return span;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'su-btn su-btn-primary';
      btn.style.cssText = 'padding:2px 9px; font-size:11px;';
      btn.disabled = isBusy;
      btn.textContent = isBusy ? '⏳' : '+ رزرو';
      btn.addEventListener('click', () => dashboard.handleReserveAction(prog, selfObj, 'RESERVE', null));
      return btn;
    }

    static buildMatrixSection(title, entries, dashboard) {
      const { Utils } = NS;
      const section = document.createElement('div');
      section.className = 'su-wiz-section';

      const header = document.createElement('div');
      header.className = 'su-wiz-section-title';
      header.innerHTML = `<span>${title}</span>`;
      section.appendChild(header);

      const selfOrder = [];
      const selfMap = new Map();
      const foodRows = new Map();

      entries.forEach(({ prog, selfObj }) => {
        if (!selfMap.has(selfObj.id)) {
          selfMap.set(selfObj.id, selfObj);
          selfOrder.push(selfObj);
        }

        const foodKey = Utils.normalizeFoodKey(prog.foodName);
        if (!foodRows.has(foodKey)) {
          const subType = prog.programFoodTypes && prog.programFoodTypes[0];
          foodRows.set(foodKey, {
            foodName: prog.foodName,
            beside: (subType && subType.besideFoodNames) || '',
            prices: new Set(),
            bySelf: new Map(),
          });
        }

        const row = foodRows.get(foodKey);
        row.prices.add(Utils.rialToToman(prog.price));
        if (!row.beside) {
          const subType = prog.programFoodTypes && prog.programFoodTypes[0];
          if (subType && subType.besideFoodNames) row.beside = subType.besideFoodNames;
        }
        if (!row.bySelf.has(selfObj.id)) {
          row.bySelf.set(selfObj.id, []);
        }
        row.bySelf.get(selfObj.id).push(prog);
      });

      const table = document.createElement('table');
      table.className = 'su-wiz-matrix';

      const thead = document.createElement('thead');
      const hRow = document.createElement('tr');
      hRow.innerHTML = '<th style="text-align:right;">غذا / مخلفات</th>';
      selfOrder.forEach((s) => {
        const displayName = dashboard.getSelfDisplayName(s.id, s.name);
        hRow.innerHTML += `<th title="${Utils.escapeHtml(s.name)}">${Utils.escapeHtml(displayName)}</th>`;
      });
      thead.appendChild(hRow);
      table.appendChild(thead);

      const tbody = document.createElement('tbody');
      foodRows.forEach((row) => {
        const tr = document.createElement('tr');
        const hasSinglePrice = row.prices.size === 1;
        const commonPrice = hasSinglePrice ? Array.from(row.prices)[0] : null;

        const foodTd = document.createElement('td');
        foodTd.className = 'su-wiz-food-col';
        foodTd.innerHTML = `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
            <strong style="color:#0f172a;">${Utils.escapeHtml(row.foodName)}</strong>
            ${
              commonPrice !== null
                ? `<span style="font-size:11px; color:#15803d; font-weight:700; white-space:nowrap;">${Utils.formatPrice(commonPrice)} ت</span>`
                : ''
            }
          </div>
          ${row.beside ? `<div class="su-beside" style="margin-top:2px;">مخلفات: ${Utils.escapeHtml(row.beside)}</div>` : ''}
        `;
        tr.appendChild(foodTd);

        selfOrder.forEach((s) => {
          const td = document.createElement('td');
          const cellProgs = row.bySelf.get(s.id) || [];

          if (cellProgs.length === 0) {
            td.className = 'su-wiz-cell-empty';
            td.textContent = '—';
          } else {
            const wrap = document.createElement('div');
            wrap.className = 'su-wiz-cell-actions';
            let hasReserved = false;

            cellProgs.forEach((prog) => {
              const reserve = dashboard.findReserveForProgram(prog);
              if (reserve) hasReserved = true;

              if (!hasSinglePrice) {
                const priceTag = document.createElement('span');
                priceTag.style.cssText = 'font-size:10px; color:#15803d; font-weight:700;';
                priceTag.textContent = `${Utils.formatPrice(Utils.rialToToman(prog.price))} ت`;
                wrap.appendChild(priceTag);
              }
              wrap.appendChild(this.createCompactActionNode(dashboard, prog, s, reserve));
            });

            if (hasReserved) td.classList.add('su-wiz-cell-reserved');
            td.appendChild(wrap);
          }
          tr.appendChild(td);
        });

        tbody.appendChild(tr);
      });

      table.appendChild(tbody);
      section.appendChild(table);
      return section;
    }

    static buildVoucherSection(title, entries, dashboard) {
      const { Utils, StorageService } = NS;
      const section = document.createElement('div');
      section.className = 'su-wiz-section';

      const header = document.createElement('div');
      header.className = 'su-wiz-section-title';
      header.innerHTML = `<span>${title}</span>`;
      section.appendChild(header);

      const grid = document.createElement('div');
      grid.className = 'su-wiz-voucher-grid';

      const bySelf = new Map();
      entries.forEach(({ prog, selfObj }) => {
        if (!bySelf.has(selfObj.id)) {
          bySelf.set(selfObj.id, { selfObj, progs: [] });
        }
        bySelf.get(selfObj.id).progs.push(prog);
      });

      bySelf.forEach(({ selfObj, progs }) => {
        const displayName = dashboard.getSelfDisplayName(selfObj.id, selfObj.name);
        const card = document.createElement('div');
        card.className = 'su-wiz-voucher-card';

        let anyReserved = false;
        const titleEl = document.createElement('div');
        titleEl.style.cssText = 'font-weight:800; font-size:12px; color:#0f172a;';
        titleEl.title = selfObj.name;
        titleEl.textContent = displayName;
        card.appendChild(titleEl);

        progs.forEach((prog) => {
          const reserve = dashboard.findReserveForProgram(prog);
          if (reserve) anyReserved = true;

          const row = document.createElement('div');
          row.className = 'su-wiz-voucher-row';

          const info = document.createElement('span');
          info.style.cssText = 'color:#475569; font-weight:600;';
          info.innerHTML = `${Utils.escapeHtml(prog.foodName)} <strong style="color:#15803d;">(${Utils.formatPrice(Utils.rialToToman(prog.price))} ت)</strong>`;
          row.appendChild(info);
          row.appendChild(this.createCompactActionNode(dashboard, prog, selfObj, reserve));
          card.appendChild(row);

          if (dashboard.state.uiPrefs.showCustomMenus) {
            const resolvedMenu = StorageService.getResolvedMenuForProgram(prog);
            if (resolvedMenu && ((resolvedMenu.items && resolvedMenu.items.length > 0) || resolvedMenu.note)) {
              const samadPayToman = Utils.rialToToman(prog.price);
              const worthToman = resolvedMenu.subsidyWorthToman || samadPayToman * 10;
              const itemsHtml = (resolvedMenu.items || [])
                .map((it) => {
                  const orig = Number(it.originalPriceToman || it.priceToman) || 0;
                  const extra =
                    typeof it.extraPayToman === 'number' ? it.extraPayToman : Math.max(0, orig - worthToman);
                  return `
                    <div class="su-manual-item">
                      <span>• ${Utils.escapeHtml(it.name)}</span>
                      ${
                        extra === 0
                          ? '<span class="su-pay-free">صفر</span>'
                          : `<span class="su-pay-badge">+${Utils.formatPrice(extra)} ت</span>`
                      }
                    </div>
                  `;
                })
                .join('');

              const menuBox = document.createElement('div');
              menuBox.className = 'su-manual-box';
              menuBox.style.maxHeight = '105px';
              menuBox.innerHTML = `
                ${itemsHtml}
                ${resolvedMenu.note ? `<div style="margin-top:2px; font-style:italic;">${Utils.escapeHtml(resolvedMenu.note)}</div>` : ''}
              `;
              card.appendChild(menuBox);
            }
          }
        });

        if (anyReserved) card.classList.add('reserved');
        grid.appendChild(card);
      });

      section.appendChild(grid);
      return section;
    }

    static open(dashboard) {
      const { CONFIG, Utils } = NS;
      const steps = [];
      CONFIG.DAYS_ORDER.forEach((dName, idx) => {
        const dateIso = Utils.formatDateISO(Utils.addDays(dashboard.state.weekStart, idx));
        [
          { id: 2, name: 'ناهار' },
          { id: 3, name: 'شام' },
        ].forEach((m) => {
          steps.push({ dayName: dName, dateIso, mealId: m.id, mealName: m.name });
        });
      });

      let currentStepIdx = 0;
      const backdrop = document.createElement('div');
      backdrop.className = 'su-submodal-backdrop';

      const goPrev = () => {
        if (currentStepIdx > 0) {
          currentStepIdx--;
          renderStep();
        }
      };

      const goNext = () => {
        if (currentStepIdx < steps.length - 1) {
          currentStepIdx++;
          renderStep();
        } else {
          dashboard.modalManager.closeSubmodal(backdrop);
        }
      };

      const handleKeyDown = (e) => {
        if (!dashboard.modalManager.isTopSubmodal(backdrop)) return;
        const tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

        if (e.key === 'ArrowRight') {
          e.preventDefault();
          goPrev();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goNext();
        } else if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          goNext();
        }
      };

      const renderStep = () => {
        const step = steps[currentStepIdx];
        const isLunch = step.mealId === 2;
        const themeClass = isLunch ? 'su-wizard-lunch' : 'su-wizard-dinner';
        const mealPillClass = isLunch ? 'su-wiz-meal-lunch' : 'su-wiz-meal-dinner';
        const mealIcon = isLunch ? '☀️' : '🌙';

        const mainEntries = [];
        const voucherEntries = [];
        const namedCompEntries = [];

        const activeSelectedIds = dashboard.getActiveSelectedSelfIds();

        activeSelectedIds.forEach((selfId) => {
          const selfObj = dashboard.getSelfById(selfId);
          const category = dashboard.getSelfCategory(selfId, selfObj.name);
          const rawProgs = (dashboard.state.programsBySelf[selfId] || []).filter(
            (p) => (p.dayTranslated === step.dayName || p.date === step.dateIso) && Number(p.mealTypeId) === step.mealId
          );
          const progs = dashboard.applyMaxVoucherFilter(rawProgs, selfId);

          progs.forEach((prog) => {
            if (category === 'MAIN') {
              mainEntries.push({ prog, selfObj });
            } else if (Utils.isVoucherFoodName(prog.foodName)) {
              voucherEntries.push({ prog, selfObj });
            } else {
              namedCompEntries.push({ prog, selfObj });
            }
          });
        });

        const totalCount = mainEntries.length + voucherEntries.length + namedCompEntries.length;

        backdrop.innerHTML = `
          <div class="su-submodal su-wizard-modal ${themeClass}">
            <div class="su-wiz-header">
              <div>
                <div style="font-size:11px; color:#64748b; margin-bottom:2px;">گام ${Utils.formatPrice(currentStepIdx + 1)} از ${Utils.formatPrice(steps.length)}</div>
                <div class="su-wiz-day-row">
                  <span class="su-wiz-weekday">${CONFIG.DAYS_FA[step.dayName]}</span>
                  <span class="su-wiz-date">(${Utils.toPersianDate(step.dateIso)})</span>
                  <span class="su-wiz-meal-pill ${mealPillClass}">${mealIcon} وعده ${step.mealName}</span>
                </div>
              </div>
              <button class="su-btn su-btn-danger" id="su-wiz-close" type="button">✕ خروج از ویزارد</button>
            </div>

            <div class="su-wizard-body" id="su-wiz-cards-slot"></div>

            <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid #cbd5e1; padding-top:10px; flex-shrink:0; gap:8px;">
              <button class="su-btn" id="su-wiz-prev" type="button" ${currentStepIdx === 0 ? 'disabled' : ''}>▶ وعده قبلی (→)</button>
              <span style="font-size:11px; color:#64748b; text-align:center;">
                کلیدها: <strong>→</strong> قبلی | <strong>←</strong> یا <strong>Enter</strong> یا <strong>Space</strong> بعدی | <strong>Esc</strong> خروج
              </span>
              <button class="su-btn su-btn-primary" id="su-wiz-next" type="button">
                ${currentStepIdx === steps.length - 1 ? '✓ اتمام برنامه‌ریزی' : 'وعده بعدی (←) ◀'}
              </button>
            </div>
          </div>
        `;

        const slot = backdrop.querySelector('#su-wiz-cards-slot');
        if (totalCount === 0) {
          slot.innerHTML =
            '<div style="height:100%; display:flex; align-items:center; justify-content:center; color:#64748b; font-size:13px;">در این وعده غذایی برای سلف‌های انتخاب‌شده تعریف نشده است.</div>';
        } else {
          const sectionsWrap = document.createElement('div');
          sectionsWrap.className = 'su-wiz-sections';

          if (mainEntries.length > 0) {
            sectionsWrap.appendChild(this.buildMatrixSection('🏛️ سلف‌های اصلی', mainEntries, dashboard));
          }
          if (voucherEntries.length > 0) {
            sectionsWrap.appendChild(this.buildVoucherSection('🎫 مکمل‌های بن (خرید غذا / تریا)', voucherEntries, dashboard));
          }
          if (namedCompEntries.length > 0) {
            sectionsWrap.appendChild(this.buildMatrixSection('🍽️ مکمل‌های غذا (منو مشخص)', namedCompEntries, dashboard));
          }

          slot.appendChild(sectionsWrap);
        }

        backdrop.querySelector('#su-wiz-close').addEventListener('click', () => {
          dashboard.modalManager.closeSubmodal(backdrop);
        });
        backdrop.querySelector('#su-wiz-prev').addEventListener('click', goPrev);
        backdrop.querySelector('#su-wiz-next').addEventListener('click', goNext);
      };

      window.addEventListener('keydown', handleKeyDown, true);
      dashboard.activeWizardRefresh = renderStep;

      dashboard.modalManager.openSubmodal(backdrop, () => {
        window.removeEventListener('keydown', handleKeyDown, true);
        if (dashboard.activeWizardRefresh === renderStep) {
          dashboard.activeWizardRefresh = null;
        }
      });

      renderStep();
    }
  }

  class SelfManagerModal {
    static open(dashboard) {
      const { CONFIG, Utils, StorageService } = NS;
      const backdrop = document.createElement('div');
      backdrop.className = 'su-submodal-backdrop';
      let showArchivedOnly = false;
      let searchTerm = '';

      const render = () => {
        const metaMap = StorageService.getSelfMetaMap();
        const selfs = dashboard.state.allowedSelfs.filter((s) => {
          const isArch = Boolean(metaMap[String(s.id)] && metaMap[String(s.id)].archived);
          if (showArchivedOnly && !isArch) return false;
          if (searchTerm) {
            const q = searchTerm.toLowerCase();
            const alias = (metaMap[String(s.id)] && metaMap[String(s.id)].alias) || '';
            return s.name.toLowerCase().includes(q) || alias.toLowerCase().includes(q) || String(s.id).includes(q);
          }
          return true;
        });

        const rowsHtml = selfs
          .map((s) => {
            const meta = metaMap[String(s.id)] || {};
            const cat = dashboard.getSelfCategory(s.id, s.name);
            const alias = meta.alias || '';
            const isArchived = Boolean(meta.archived);
            return `
              <tr class="${isArchived ? 'su-manage-row-archived' : ''}" data-self-row="${s.id}">
                <td><small style="color:#64748b;">#${s.id}</small> ${Utils.escapeHtml(s.name)}</td>
                <td>
                  <input type="text" class="su-input" data-alias-id="${s.id}" value="${Utils.escapeHtml(alias)}" placeholder="نام مستعار دلخواه..." style="width:150px;" />
                </td>
                <td>
                  <select class="su-select" data-cat-id="${s.id}">
                    <option value="MAIN" ${cat === 'MAIN' ? 'selected' : ''}>اصلی</option>
                    <option value="COMPLEMENTARY" ${cat === 'COMPLEMENTARY' ? 'selected' : ''}>مکمل</option>
                    <option value="STORE" ${cat === 'STORE' ? 'selected' : ''}>فروشگاه</option>
                  </select>
                </td>
                <td style="text-align:center;">
                  <button class="su-btn ${isArchived ? 'su-btn-primary' : ''}" data-arch-id="${s.id}" type="button" style="padding:3px 8px; font-size:11px;">
                    ${isArchived ? '♻️ بازگردانی' : '📦 آرشیو'}
                  </button>
                </td>
              </tr>
            `;
          })
          .join('');

        backdrop.innerHTML = `
          <div class="su-submodal" style="width:820px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <h3 style="margin:0; font-size:16px; color:#15803d;">⚙️ مدیریت سلف‌ها (دسته‌بندی، نام مستعار و آرشیو)</h3>
              <button class="su-btn su-btn-danger" id="su-sm-close" type="button">بستن</button>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <input type="text" class="su-input" id="su-sm-search" value="${Utils.escapeHtml(searchTerm)}" placeholder="جستجوی سلف..." style="width:220px;" />
              <label style="display:flex; align-items:center; gap:5px; font-size:12px; font-weight:600; cursor:pointer;">
                <input type="checkbox" id="su-sm-arch-only" ${showArchivedOnly ? 'checked' : ''} /> فقط آرشیوشده‌ها
              </label>
            </div>
            <div style="max-height:58vh; overflow-y:auto; border:1px solid #e2e8f0; border-radius:10px;">
              <table class="su-manage-table">
                <thead>
                  <tr>
                    <th>نام اصلی سلف</th>
                    <th>نام مستعار</th>
                    <th>دسته‌بندی</th>
                    <th style="text-align:center;">آرشیو</th>
                  </tr>
                </thead>
                <tbody>
                  ${rowsHtml || '<tr><td colspan="4" style="text-align:center; padding:18px; color:#64748b;">موردی یافت نشد.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
        `;

        backdrop.querySelector('#su-sm-close').addEventListener('click', () => {
          dashboard.modalManager.closeSubmodal(backdrop);
        });

        const searchEl = backdrop.querySelector('#su-sm-search');
        searchEl.addEventListener('input', (e) => {
          searchTerm = e.target.value;
          render();
          const newInput = backdrop.querySelector('#su-sm-search');
          if (newInput) {
            newInput.focus();
            newInput.setSelectionRange(newInput.value.length, newInput.value.length);
          }
        });

        backdrop.querySelector('#su-sm-arch-only').addEventListener('change', (e) => {
          showArchivedOnly = e.target.checked;
          render();
        });

        backdrop.querySelectorAll('[data-alias-id]').forEach((input) => {
          input.addEventListener('change', () => {
            const id = Number(input.getAttribute('data-alias-id'));
            StorageService.updateSelfMeta(id, { alias: input.value });
            dashboard.onSelfMetaChanged();
          });
        });

        backdrop.querySelectorAll('[data-cat-id]').forEach((select) => {
          select.addEventListener('change', () => {
            const id = Number(select.getAttribute('data-cat-id'));
            StorageService.updateSelfMeta(id, { category: select.value });
            dashboard.onSelfMetaChanged();
          });
        });

        backdrop.querySelectorAll('[data-arch-id]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = Number(btn.getAttribute('data-arch-id'));
            const currentMeta = StorageService.getSelfMetaMap()[String(id)] || {};
            const nextArchived = !currentMeta.archived;
            StorageService.updateSelfMeta(id, { archived: nextArchived });

            if (nextArchived) {
              dashboard.state.selectedSelfIds = dashboard.state.selectedSelfIds.filter((x) => x !== id);
              StorageService.setSelectedSelfIds(dashboard.state.selectedSelfIds);
            }

            dashboard.onSelfMetaChanged();
            render();
          });
        });
      };

      dashboard.modalManager.openSubmodal(backdrop);
      render();
    }
  }

  class MenuManagerModal {
    static open(dashboard) {
      const { CONFIG, Utils, StorageService } = NS;
      const backdrop = document.createElement('div');
      backdrop.className = 'su-submodal-backdrop';
      let activeTab = 'JSON';

      const render = () => {
        const savedSchemas = StorageService.getBulkSchemas();
        const savedSelfIds = Object.keys(savedSchemas);
        const allManual = StorageService.getAllManualMenus();
        const manualEntries = Object.entries(allManual);

        const activeSelfs = dashboard.state.allowedSelfs.filter((s) => !dashboard.isSelfArchived(s.id));

        const savedBadges = savedSelfIds
          .map((id) => {
            const name = dashboard.getSelfDisplayName(Number(id));
            return `<span class="su-self-chip selected">${Utils.escapeHtml(name)} <button class="su-btn su-btn-danger" style="padding:1px 5px; font-size:10px;" data-del-schema="${id}" type="button">حذف</button></span>`;
          })
          .join(' ');

        const manualListHtml = manualEntries
          .map(([key, val]) => {
            const [sId, scope, mId] = key.split('_');
            const selfName = dashboard.getSelfDisplayName(Number(sId));
            const mealObj = CONFIG.MEALS.find((m) => m.id === Number(mId));
            const scopeLabel = scope === 'GLOBAL' ? 'همه روزها' : Utils.toPersianDate(scope);
            return `
              <div style="display:flex; justify-content:space-between; align-items:center; padding:5px 8px; border:1px solid #e2e8f0; border-radius:8px; font-size:12px;">
                <span><strong>${Utils.escapeHtml(selfName)}</strong> | ${Utils.escapeHtml((mealObj && mealObj.name) || mId)} | ${Utils.escapeHtml(scopeLabel)} (${(val.items || []).length} غذا)</span>
                <button class="su-btn su-btn-danger" data-del-manual="${Utils.escapeHtml(key)}" type="button" style="padding:2px 6px; font-size:10px;">حذف</button>
              </div>
            `;
          })
          .join('');

        backdrop.innerHTML = `
          <div class="su-submodal" style="width:760px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <h3 style="margin:0; font-size:16px; color:#15803d;">📖 مدیریت منوهای کاستوم (ماهانه JSON و دستی)</h3>
              <div class="su-tabs">
                <button class="su-tab ${activeTab === 'JSON' ? 'active' : ''}" data-mm-tab="JSON" type="button">ورود ماهانه (JSON)</button>
                <button class="su-tab ${activeTab === 'MANUAL' ? 'active' : ''}" data-mm-tab="MANUAL" type="button">افزودن / مدیریت منوی دستی</button>
              </div>
            </div>

            ${
              activeTab === 'JSON'
                ? `
                  <div style="font-size:12px; color:#475569; line-height:1.6;">
                    خروجی JSON منوی ماهانه سلف‌های مکمل را در کادر زیر وارد کنید تا به‌صورت خودکار روی کارت‌های متناظر اعمال شود.
                  </div>
                  ${savedBadges ? `<div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;"><strong style="font-size:12px;">منوهای JSON فعال:</strong> ${savedBadges}</div>` : ''}
                  <textarea class="su-input" id="su-bulk-json-textarea" rows="10" style="direction:ltr; font-family:monospace; font-size:11px;" placeholder='{\n  "selfId": 38,\n  "note": "برنامه ماهانه کلین فود",\n  "tiers": { ... }\n}'></textarea>
                  <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
                    <button class="su-btn" id="su-copy-prompt-btn" type="button">📋 کپی پرامپت آماده برای چت‌بات</button>
                    <div style="display:flex; gap:8px;">
                      <button class="su-btn" id="su-mm-close" type="button">بستن</button>
                      <button class="su-btn su-btn-primary" id="su-bulk-save" type="button">💾 ثبت و اعمال منو</button>
                    </div>
                  </div>
                `
                : `
                  <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
                    <div>
                      <label style="font-size:11px; font-weight:700; display:block; margin-bottom:3px;">سلف / رستوران:</label>
                      <select class="su-select" id="su-m-self" style="width:100%;">
                        ${activeSelfs.map((s) => `<option value="${s.id}">${Utils.escapeHtml(dashboard.getSelfDisplayName(s.id, s.name))} (#${s.id})</option>`).join('')}
                      </select>
                    </div>
                    <div>
                      <label style="font-size:11px; font-weight:700; display:block; margin-bottom:3px;">وعده:</label>
                      <select class="su-select" id="su-m-meal" style="width:100%;">
                        <option value="2">ناهار</option>
                        <option value="3">شام</option>
                        <option value="1">صبحانه</option>
                      </select>
                    </div>
                    <div>
                      <label style="font-size:11px; font-weight:700; display:block; margin-bottom:3px;">دامنه تاریخ:</label>
                      <select class="su-select" id="su-m-date" style="width:100%;">
                        <option value="GLOBAL">تمام روزهای این وعده</option>
                        ${CONFIG.DAYS_ORDER.map((dName, idx) => {
                          const iso = Utils.formatDateISO(Utils.addDays(dashboard.state.weekStart, idx));
                          return `<option value="${iso}">${CONFIG.DAYS_FA[dName]} (${Utils.toPersianDate(iso)})</option>`;
                        }).join('')}
                      </select>
                    </div>
                  </div>
                  <label style="font-size:12px; font-weight:700;">ارزش واقعی یارانه به تومان (مثال: ۳۵۰۰۰۰):</label>
                  <input type="number" class="su-input" id="su-m-worth" value="350000" />
                  <label style="font-size:12px; font-weight:700;">لیست غذاها (هر خط: نام غذا | پرداختی در محل به تومان | قیمت اصلی اختیاری):</label>
                  <textarea class="su-input" id="su-m-items" rows="4" placeholder="لازانیا گوشت | 100000 | 489500&#10;پیتزا پپرونی | 0 | 385000"></textarea>
                  <label style="font-size:12px; font-weight:700;">یادداشت (اختیاری):</label>
                  <input type="text" class="su-input" id="su-m-note" placeholder="توضیحات کوتاه..." />
                  <div style="display:flex; justify-content:flex-end; gap:8px;">
                    <button class="su-btn" id="su-mm-close" type="button">بستن</button>
                    <button class="su-btn su-btn-primary" id="su-m-save" type="button">💾 ذخیره منوی دستی</button>
                  </div>
                  ${
                    manualEntries.length > 0
                      ? `<div style="display:flex; flex-direction:column; gap:5px; margin-top:6px; border-top:1px solid #e2e8f0; padding-top:8px;">
                          <strong style="font-size:12px;">منوهای دستی ذخیره‌شده:</strong>
                          ${manualListHtml}
                        </div>`
                      : ''
                  }
                `
            }
          </div>
        `;

        backdrop.querySelectorAll('[data-mm-tab]').forEach((btn) => {
          btn.addEventListener('click', () => {
            activeTab = btn.getAttribute('data-mm-tab');
            render();
          });
        });

        backdrop.querySelector('#su-mm-close').addEventListener('click', () => {
          dashboard.modalManager.closeSubmodal(backdrop);
        });

        if (activeTab === 'JSON') {
          backdrop.querySelectorAll('[data-del-schema]').forEach((btn) => {
            btn.addEventListener('click', () => {
              StorageService.deleteBulkSchema(btn.getAttribute('data-del-schema'));
              dashboard.renderGrid();
              render();
            });
          });

          backdrop.querySelector('#su-copy-prompt-btn').addEventListener('click', () => {
            const promptText = `لطفاً تصویر(های) منوی این رستوران دانشگاه را به یک JSON دقیق با ساختار زیر تبدیل کن.
قوانین:
1. فیلد selfId شماره سلف است (مثلاً برای کلین فود 38 است).
2. در بخش tiers کلیدها مبلغ بن سماد به تومان هستند (مثلاً برای یارانه 350 هزار تومانی کلید "35000" و برای 250 هزار تومانی کلید "25000").
3. روزها دقیقاً Saturday, Sunday, Monday, Tuesday, Wednesday, Thursday باشند.
4. برای هر غذا: name، originalPriceToman (تومان) و extraPayToman (تومان).

{
  "selfId": 38,
  "note": "منوی ماهانه",
  "tiers": {
    "35000": {
      "subsidyWorthToman": 350000,
      "days": {
        "Saturday": [
          { "name": "نام غذا", "originalPriceToman": 489500, "extraPayToman": 100000 }
        ]
      }
    }
  }
}`;
            navigator.clipboard.writeText(promptText);
            dashboard.showToast('پرامپت آماده در کلیپ‌بورد کپی شد.', 'success');
          });

          backdrop.querySelector('#su-bulk-save').addEventListener('click', () => {
            try {
              const raw = backdrop.querySelector('#su-bulk-json-textarea').value.trim();
              const parsed = JSON.parse(raw);
              StorageService.saveBulkSchema(parsed);
              dashboard.showToast('منوی ماهانه با موفقیت ثبت و اعمال شد.', 'success');
              dashboard.renderGrid();
              render();
            } catch (err) {
              dashboard.showToast(`خطا در فرمت JSON: ${err.message}`, 'error');
            }
          });
        } else {
          backdrop.querySelectorAll('[data-del-manual]').forEach((btn) => {
            btn.addEventListener('click', () => {
              StorageService.deleteManualMenuKey(btn.getAttribute('data-del-manual'));
              dashboard.renderGrid();
              render();
            });
          });

          backdrop.querySelector('#su-m-save').addEventListener('click', () => {
            const selfId = Number(backdrop.querySelector('#su-m-self').value);
            const mealTypeId = Number(backdrop.querySelector('#su-m-meal').value);
            const dateScope = backdrop.querySelector('#su-m-date').value;
            const worth = Number(backdrop.querySelector('#su-m-worth').value) || 0;
            const items = backdrop
              .querySelector('#su-m-items')
              .value.split('\n')
              .map((l) => l.trim())
              .filter(Boolean)
              .map((line) => {
                const [n, extraStr, origStr] = line.split('|').map((x) => x.trim());
                const extraPayToman = extraStr !== undefined ? Number(extraStr.replace(/,/g, '')) || 0 : 0;
                const originalPriceToman = origStr ? Number(origStr.replace(/,/g, '')) || 0 : 0;
                return { name: n, extraPayToman, originalPriceToman };
              });
            const note = backdrop.querySelector('#su-m-note').value.trim();
            StorageService.saveManualMenuForSlot(selfId, dateScope, mealTypeId, {
              subsidyWorthToman: worth,
              items,
              note,
            });
            dashboard.showToast('منوی دستی ذخیره شد.', 'success');
            dashboard.renderGrid();
            render();
          });
        }
      };

      dashboard.modalManager.openSubmodal(backdrop);
      render();
    }
  }

  class BackupModal {
    static open(dashboard) {
      const { Utils, StorageService } = NS;
      const backdrop = document.createElement('div');
      backdrop.className = 'su-submodal-backdrop';

      backdrop.innerHTML = `
        <div class="su-submodal" style="width:700px;">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #e2e8f0; padding-bottom:8px;">
            <h3 style="margin:0; font-size:16px; color:#15803d;">💾 پشتیبان‌گیری و بازیابی (Import / Export)</h3>
            <button class="su-btn su-btn-danger" id="su-bk-close" type="button">بستن</button>
          </div>

          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px; display:flex; flex-direction:column; gap:8px;">
            <strong style="font-size:13px; color:#0f172a;">خروجی گرفتن (Export)</strong>
            <div style="font-size:12px; color:#475569;">
              شامل نام‌های مستعار، دسته‌بندی و آرشیو سلف‌ها، سلف‌های منتخب، تنظیمات نمایش و تمام منوهای کاستوم (JSON و دستی).
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="su-btn su-btn-primary" id="su-bk-download" type="button">⬇️ دانلود فایل JSON</button>
              <button class="su-btn" id="su-bk-copy" type="button">📋 کپی در کلیپ‌بورد</button>
            </div>
          </div>

          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:12px; display:flex; flex-direction:column; gap:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <strong style="font-size:13px; color:#0f172a;">ورود و بازیابی (Import)</strong>
              <div>
                <input type="file" id="su-bk-file-input" accept=".json,application/json" style="display:none;" />
                <button class="su-btn" id="su-bk-pick-file" type="button">📂 انتخاب فایل JSON</button>
              </div>
            </div>

            <div style="display:flex; flex-wrap:wrap; gap:12px; font-size:12px; font-weight:600;">
              <label style="display:flex; align-items:center; gap:4px; cursor:pointer;">
                <input type="checkbox" id="su-bk-inc-selfs" checked /> تنظیمات سلف‌ها (نام مستعار، نوع، آرشیو و منتخب‌ها)
              </label>
              <label style="display:flex; align-items:center; gap:4px; cursor:pointer;">
                <input type="checkbox" id="su-bk-inc-menus" checked /> منوهای کاستوم (JSON و دستی)
              </label>
              <label style="display:flex; align-items:center; gap:4px; cursor:pointer;">
                <input type="checkbox" id="su-bk-merge" /> ادغام با داده‌های فعلی (به‌جای جایگزینی)
              </label>
            </div>

            <textarea class="su-input" id="su-bk-textarea" rows="8" style="direction:ltr; font-family:monospace; font-size:11px;" placeholder="محتوای JSON پشتیبان را اینجا Paste کنید یا از دکمه انتخاب فایل استفاده کنید..."></textarea>

            <div style="display:flex; justify-content:flex-end;">
              <button class="su-btn su-btn-accent" id="su-bk-import-btn" type="button">📥 اعمال و بازیابی اطلاعات</button>
            </div>
          </div>
        </div>
      `;

      dashboard.modalManager.openSubmodal(backdrop);

      backdrop.querySelector('#su-bk-close').addEventListener('click', () => {
        dashboard.modalManager.closeSubmodal(backdrop);
      });

      backdrop.querySelector('#su-bk-download').addEventListener('click', () => {
        const payload = StorageService.exportBackup();
        const jsonStr = JSON.stringify(payload, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `samad-unified-backup-${Utils.formatDateISO(new Date())}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        dashboard.showToast('فایل پشتیبان دانلود شد.', 'success');
      });

      backdrop.querySelector('#su-bk-copy').addEventListener('click', () => {
        const jsonStr = JSON.stringify(StorageService.exportBackup(), null, 2);
        navigator.clipboard.writeText(jsonStr);
        dashboard.showToast('متن JSON پشتیبان در کلیپ‌بورد کپی شد.', 'success');
      });

      const fileInput = backdrop.querySelector('#su-bk-file-input');
      const textarea = backdrop.querySelector('#su-bk-textarea');

      backdrop.querySelector('#su-bk-pick-file').addEventListener('click', () => {
        fileInput.click();
      });

      fileInput.addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          textarea.value = String(reader.result || '');
          dashboard.showToast(`فایل «${file.name}» بارگذاری شد. برای ثبت روی «اعمال و بازیابی» بزنید.`, 'info');
        };
        reader.onerror = () => {
          dashboard.showToast('خطا در خواندن فایل انتخاب‌شده.', 'error');
        };
        reader.readAsText(file, 'utf-8');
        fileInput.value = '';
      });

      backdrop.querySelector('#su-bk-import-btn').addEventListener('click', () => {
        try {
          const raw = textarea.value.trim();
          if (!raw) throw new Error('کادر JSON خالی است.');
          const parsed = JSON.parse(raw);

          const includeSelfSettings = backdrop.querySelector('#su-bk-inc-selfs').checked;
          const includeCustomMenus = backdrop.querySelector('#su-bk-inc-menus').checked;
          const merge = backdrop.querySelector('#su-bk-merge').checked;

          const importedKeys = StorageService.importBackup(parsed, {
            includeSelfSettings,
            includeCustomMenus,
            merge,
          });

          dashboard.reloadFromStorage();
          dashboard.modalManager.closeSubmodal(backdrop);
          dashboard.showToast(
            `بازیابی با موفقیت انجام شد (${Utils.formatPrice(importedKeys.length)} بخش بروزرسانی شد).`,
            'success'
          );
        } catch (err) {
          dashboard.showToast(`خطا در بازیابی: ${err.message}`, 'error', 4500);
        }
      });
    }
  }

  NS.ModalManager = ModalManager;
  NS.SummaryModal = SummaryModal;
  NS.WizardModal = WizardModal;
  NS.SelfManagerModal = SelfManagerModal;
  NS.MenuManagerModal = MenuManagerModal;
  NS.BackupModal = BackupModal;
})();