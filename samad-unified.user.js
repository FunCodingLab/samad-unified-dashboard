// ==UserScript==
// @name         Samad Unified Food Reservation Dashboard
// @namespace    https://github.com/FunCodingLab/samad-unified-dashboard
// @version      4.0.0
// @description  Modular unified multi-cafeteria dashboard with direct API reserve/cancel, separated cache, missing-meal detection, and keyboard-driven wizard for Samad.
// @author       FunCodingLab
// @match        https://samad.app/*
// @connect      stu.iust.ac.ir
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/FunCodingLab/samad-unified-dashboard/main/samad-unified.user.js
// @downloadURL  https://raw.githubusercontent.com/FunCodingLab/samad-unified-dashboard/main/samad-unified.user.js
// @require      https://raw.githubusercontent.com/FunCodingLab/samad-unified-dashboard/main/src/config.js
// @require      https://raw.githubusercontent.com/FunCodingLab/samad-unified-dashboard/main/src/utils.js
// @require      https://raw.githubusercontent.com/FunCodingLab/samad-unified-dashboard/main/src/storage.js
// @require      https://raw.githubusercontent.com/FunCodingLab/samad-unified-dashboard/main/src/network.js
// @require      https://raw.githubusercontent.com/FunCodingLab/samad-unified-dashboard/main/src/styles.js
// @require      https://raw.githubusercontent.com/FunCodingLab/samad-unified-dashboard/main/src/modals.js
// @require      https://raw.githubusercontent.com/FunCodingLab/samad-unified-dashboard/main/src/dashboard.js
// ==/UserScript==

(function () {
  'use strict';

  const NS = window.__SamadUnifiedNS__;
  if (!NS || !NS.UnifiedDashboard) {
    console.error('[SamadUnified] Required modules failed to load. Check @require paths and file URL permissions.');
    return;
  }

  const interceptor = new NS.NetworkInterceptor();
  const cacheStore = new NS.CacheStore();
  const apiClient = new NS.SamadApiClient(interceptor, cacheStore);

  function mountUI() {
    if (!document.body) {
      setTimeout(mountUI, 50);
      return;
    }
    new NS.AutoTabRetitler();
    new NS.UnifiedDashboard(apiClient, interceptor, cacheStore);
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', mountUI);
  } else {
    mountUI();
  }
})();