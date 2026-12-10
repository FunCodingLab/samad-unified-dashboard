(function () {
  'use strict';

  const NS = (window.__SamadUnifiedNS__ = window.__SamadUnifiedNS__ || {});

  NS.injectStyles = function injectStyles() {
    if (document.getElementById('samad-unified-styles')) return;
    const style = document.createElement('style');
    style.id = 'samad-unified-styles';
    style.textContent = `
      #samad-unified-trigger {
        position: fixed;
        bottom: 20px;
        left: 20px;
        z-index: 99990;
        width: 50px;
        height: 50px;
        padding: 0;
        background: linear-gradient(135deg, #1b7f43, #28a745);
        color: #fff;
        border: none;
        border-radius: 50%;
        font-size: 24px;
        line-height: 1;
        cursor: pointer;
        box-shadow: 0 6px 20px rgba(27, 127, 67, 0.4);
        display: flex;
        align-items: center;
        justify-content: center;
        transition: transform 0.15s ease, box-shadow 0.15s ease;
      }
      #samad-unified-trigger:hover {
        transform: scale(1.08);
        box-shadow: 0 8px 24px rgba(27, 127, 67, 0.5);
      }
      #samad-unified-modal {
        position: fixed;
        inset: 0;
        z-index: 99995;
        background: rgba(15, 23, 42, 0.75);
        backdrop-filter: blur(4px);
        display: none;
        flex-direction: column;
        direction: rtl;
        font-family: inherit;
        color: #1e293b;
      }
      #samad-unified-modal.open { display: flex; }
      .su-panel {
        background: #f8fafc;
        margin: 12px;
        border-radius: 16px;
        flex: 1;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        border: 1px solid #e2e8f0;
      }
      .su-header, .su-toolbar {
        background: #fff;
        padding: 10px 18px;
        border-bottom: 1px solid #e2e8f0;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .su-toolbar.collapsed { display: none; }
      .su-title { font-size: 16px; font-weight: 800; color: #15803d; margin: 0; }
      .su-credit-badge {
        background: #dcfce7;
        color: #166534;
        padding: 4px 12px;
        border-radius: 20px;
        font-size: 13px;
        font-weight: 700;
      }
      .su-tabs { display: flex; background: #f1f5f9; padding: 3px; border-radius: 10px; gap: 4px; }
      .su-tab {
        border: none;
        background: transparent;
        padding: 5px 12px;
        border-radius: 7px;
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        color: #475569;
        cursor: pointer;
      }
      .su-tab.active { background: #16a34a; color: #fff; }
      .su-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
      .su-input, .su-select {
        padding: 5px 9px;
        border: 1px solid #cbd5e1;
        border-radius: 8px;
        font-family: inherit;
        font-size: 12px;
        background: #fff;
      }
      .su-btn {
        padding: 5px 11px;
        border-radius: 8px;
        border: 1px solid #cbd5e1;
        background: #fff;
        color: #334155;
        font-family: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        gap: 5px;
      }
      .su-btn:hover { background: #f1f5f9; }
      .su-btn:disabled { opacity: 0.5; cursor: not-allowed; }
      .su-btn-active { background: #e0f2fe; border-color: #0284c7; color: #0369a1; }
      .su-btn-primary { background: #16a34a; color: #fff; border-color: #16a34a; }
      .su-btn-primary:hover { background: #15803d; }
      .su-btn-accent { background: #0284c7; color: #fff; border-color: #0284c7; }
      .su-btn-accent:hover { background: #0369a1; }
      .su-btn-danger { background: #ef4444; color: #fff; border-color: #ef4444; }
      .su-btn-danger:hover { background: #dc2626; }
      .su-self-drawer {
        background: #f8fafc;
        padding: 10px 18px;
        border-bottom: 1px solid #e2e8f0;
        display: none;
        flex-direction: column;
        gap: 8px;
        max-height: 210px;
        overflow-y: auto;
      }
      .su-self-drawer.open { display: flex; }
      .su-self-chips-wrap { display: flex; flex-wrap: wrap; gap: 6px; }
      .su-self-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 3px 9px;
        border-radius: 20px;
        font-size: 12px;
        background: #fff;
        border: 1px solid #cbd5e1;
        cursor: pointer;
        user-select: none;
      }
      .su-self-chip.selected { background: #dcfce7; border-color: #16a34a; color: #166534; font-weight: 600; }
      .su-fav-star { cursor: pointer; font-size: 14px; color: #cbd5e1; }
      .su-fav-star.active { color: #eab308; }
      .su-cat-pill { font-size: 10px; padding: 1px 6px; border-radius: 999px; font-weight: 700; }
      .su-cat-main { background: #dcfce7; color: #166534; }
      .su-cat-comp { background: #e0f2fe; color: #075985; }
      .su-cat-store { background: #fef3c7; color: #92400e; }
      .su-body { flex: 1; overflow: auto; padding: 12px; }
      .su-grid-table {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0;
        background: #fff;
        border-radius: 12px;
        overflow: hidden;
        border: 1px solid #e2e8f0;
      }
      .su-grid-table th, .su-grid-table td {
        border-bottom: 1px solid #e2e8f0;
        border-left: 1px solid #e2e8f0;
        padding: 8px;
        vertical-align: top;
      }
      .su-grid-table th {
        background: #16a34a;
        color: #fff;
        font-weight: 700;
        font-size: 12px;
        text-align: center;
        position: sticky;
        top: 0;
        z-index: 10;
      }
      .su-row-header {
        background: #f8fafc;
        font-weight: 800;
        font-size: 13px;
        color: #0f172a;
        width: 130px;
        min-width: 120px;
        position: sticky;
        right: 0;
        z-index: 5;
        text-align: center;
        vertical-align: middle !important;
      }
      .su-food-card {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 8px;
        margin-bottom: 8px;
        display: flex;
        flex-direction: column;
        gap: 5px;
        min-width: 190px;
      }
      .su-food-card:last-child { margin-bottom: 0; }
      .su-food-card.reserved { background: #f0fdf4; border: 2px solid #16a34a; }
      .su-food-card.expired { opacity: 0.62; }
      .su-card-top { display: flex; justify-content: space-between; align-items: center; font-size: 11px; gap: 4px; }
      .su-self-tag { background: #e2e8f0; color: #1e293b; padding: 2px 6px; border-radius: 5px; font-weight: 700; font-size: 10px; }
      .su-meal-badge { padding: 2px 6px; border-radius: 5px; font-weight: 700; font-size: 10px; display: inline-block; }
      .su-meal-1 { background: #fef3c7; color: #92400e; }
      .su-meal-2 { background: #dcfce7; color: #166534; }
      .su-meal-3 { background: #dbeafe; color: #1e40af; }
      .su-food-name { font-weight: 700; font-size: 12px; color: #0f172a; }
      .su-beside { font-size: 11px; color: #64748b; }
      .su-manual-box {
        background: #fffbeb;
        border: 1px solid #fcd34d;
        border-radius: 8px;
        padding: 6px;
        font-size: 11px;
        color: #78350f;
        max-height: 155px;
        overflow-y: auto;
      }
      .su-manual-header {
        font-weight: 700;
        color: #b45309;
        margin-bottom: 4px;
        border-bottom: 1px solid #fde68a;
        padding-bottom: 2px;
        display: flex;
        justify-content: space-between;
      }
      .su-manual-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 6px;
        padding: 2px 0;
        border-bottom: 1px dotted #fde68a;
      }
      .su-manual-item:last-child { border-bottom: none; }
      .su-pay-badge { background: #fef3c7; color: #92400e; padding: 1px 5px; border-radius: 4px; font-weight: 700; white-space: nowrap; }
      .su-pay-free { background: #dcfce7; color: #166534; padding: 1px 5px; border-radius: 4px; font-weight: 700; white-space: nowrap; }
      .su-card-actions { display: flex; align-items: center; justify-content: flex-end; gap: 6px; margin-top: 3px; }
      .su-status-tag { font-size: 10px; padding: 2px 6px; border-radius: 5px; font-weight: 700; }
      .su-status-locked { background: #f1f5f9; color: #64748b; }
      .su-status-reserved { background: #16a34a; color: #fff; }
      .su-toast-container {
        position: fixed;
        top: 20px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 99999;
        display: flex;
        flex-direction: column;
        gap: 8px;
        direction: rtl;
      }
      .su-toast {
        padding: 10px 18px;
        border-radius: 10px;
        color: #fff;
        font-size: 13px;
        font-weight: 600;
        box-shadow: 0 8px 15px rgba(0, 0, 0, 0.25);
      }
      .su-toast.info { background: #0284c7; }
      .su-toast.success { background: #16a34a; }
      .su-toast.error { background: #dc2626; }
      .su-submodal-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.6);
        z-index: 99998;
        display: flex;
        align-items: center;
        justify-content: center;
        direction: rtl;
        font-family: inherit;
      }
      .su-submodal {
        background: #fff;
        border-radius: 14px;
        width: 680px;
        max-width: 95vw;
        max-height: 90vh;
        overflow-y: auto;
        padding: 18px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .su-wizard-modal {
        width: 860px;
        max-width: 94vw;
        height: 640px;
        max-height: 86vh;
        overflow: hidden;
      }
      .su-wizard-body {
        flex: 1;
        overflow-y: auto;
        padding: 6px 2px;
        min-height: 0;
      }
      .su-wizard-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(225px, 1fr));
        gap: 10px;
        align-items: start;
      }
      .su-summary-table td {
        vertical-align: middle !important;
        text-align: center;
      }
      .su-day-group-even td { background: #ffffff; }
      .su-day-group-odd td { background: #f3f9f5; }
      .su-day-group-start td { border-top: 2px solid #cbd5e1; }
      .su-day-merged-cell {
        font-weight: 800;
        color: #0f172a;
        white-space: nowrap;
      }
      .su-summary-modal .su-detail-col { display: none; }
      .su-summary-modal.show-details .su-detail-col { display: table-cell; }
      .su-summary-modal .su-detail-inline { display: none; }
      .su-summary-modal.show-details .su-detail-inline { display: inline; }
      .su-missing-box {
        background: #fffbeb;
        border: 1px solid #fde68a;
        border-radius: 10px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .su-missing-box.hidden { display: none; }
      .su-missing-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .su-missing-chip {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 4px 9px;
        border-radius: 8px;
        font-size: 11px;
        font-weight: 700;
        background: #fff;
        border: 1px solid #fcd34d;
        color: #92400e;
      }
      .su-missing-chip.expired {
        background: #f8fafc;
        border-color: #cbd5e1;
        color: #64748b;
      }
      .su-manage-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
      }
      .su-manage-table th, .su-manage-table td {
        border-bottom: 1px solid #e2e8f0;
        padding: 7px 6px;
        text-align: right;
      }
      .su-manage-table th {
        background: #f1f5f9;
        color: #334155;
        font-weight: 700;
      }
      .su-manage-row-archived { opacity: 0.58; background: #f8fafc; }
      .su-wizard-modal.su-wizard-lunch {
        background: #fefce8;
        border: 2px solid #fde047;
      }
      .su-wizard-modal.su-wizard-dinner {
        background: #eff6ff;
        border: 2px solid #93c5fd;
      }
      .su-wiz-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 10px 14px;
        border-radius: 10px;
        flex-shrink: 0;
        gap: 10px;
      }
      .su-wizard-lunch .su-wiz-header {
        background: #fef3c7;
        border: 1px solid #fcd34d;
      }
      .su-wizard-dinner .su-wiz-header {
        background: #dbeafe;
        border: 1px solid #93c5fd;
      }
      .su-wiz-day-row {
        display: flex;
        align-items: center;
        gap: 10px;
        flex-wrap: wrap;
      }
      .su-wiz-weekday {
        font-size: 21px;
        font-weight: 900;
        letter-spacing: -0.2px;
      }
      .su-wizard-lunch .su-wiz-weekday { color: #78350f; }
      .su-wizard-dinner .su-wiz-weekday { color: #1e3a8a; }
      .su-wiz-date {
        font-size: 13px;
        font-weight: 700;
        color: #475569;
      }
      .su-wiz-meal-pill {
        padding: 4px 12px;
        border-radius: 999px;
        font-size: 13px;
        font-weight: 800;
        color: #fff;
      }
      .su-wiz-meal-lunch { background: #d97706; }
      .su-wiz-meal-dinner { background: #2563eb; }
      .su-wiz-sections {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .su-wiz-section {
        background: #fff;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .su-wiz-section-title {
        font-size: 12px;
        font-weight: 800;
        color: #334155;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .su-wiz-matrix {
        width: 100%;
        border-collapse: collapse;
        font-size: 12px;
      }
      .su-wiz-matrix th, .su-wiz-matrix td {
        border: 1px solid #e2e8f0;
        padding: 7px 8px;
        text-align: center;
        vertical-align: middle;
      }
      .su-wiz-matrix th {
        background: #f1f5f9;
        color: #0f172a;
        font-weight: 800;
        font-size: 12px;
      }
      .su-wiz-matrix td.su-wiz-food-col {
        text-align: right;
        width: 42%;
      }
      .su-wiz-cell-reserved {
        background: #f0fdf4;
        box-shadow: inset 0 0 0 2px #16a34a;
      }
      .su-wiz-cell-empty {
        color: #cbd5e1;
        font-size: 13px;
      }
      .su-wiz-cell-actions {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
      }
      .su-wiz-voucher-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
        gap: 8px;
      }
      .su-wiz-voucher-card {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 9px;
        padding: 8px 10px;
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .su-wiz-voucher-card.reserved {
        background: #f0fdf4;
        border: 2px solid #16a34a;
      }
      .su-wiz-voucher-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        font-size: 11px;
      }
    `;
    document.head.appendChild(style);
  };
})();