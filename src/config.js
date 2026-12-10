(function () {
  'use strict';

  const NS = (window.__SamadUnifiedNS__ = window.__SamadUnifiedNS__ || {});

  NS.CONFIG = Object.freeze({
    API_BASE_URL: 'https://stu.iust.ac.ir/rest',
    STORAGE_PREFIX: 'samad_unified_v1_',
    DEFAULT_SELF_IDS: [1, 11, 30, 38, 4, 36],
    CACHE_TTL_MS: 5 * 60 * 1000,
    MAX_CONCURRENT_REQUESTS: 4,
    DAYS_ORDER: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    DAYS_FA: Object.freeze({
      Saturday: 'شنبه',
      Sunday: 'یکشنبه',
      Monday: 'دوشنبه',
      Tuesday: 'سه‌شنبه',
      Wednesday: 'چهارشنبه',
      Thursday: 'پنجشنبه',
      Friday: 'جمعه',
    }),
    WEEKDAYS_BY_JS_INDEX: Object.freeze([
      'یکشنبه',
      'دوشنبه',
      'سه‌شنبه',
      'چهارشنبه',
      'پنجشنبه',
      'جمعه',
      'شنبه',
    ]),
    MEALS: Object.freeze([
      { id: 1, name: 'صبحانه' },
      { id: 2, name: 'ناهار' },
      { id: 3, name: 'شام' },
    ]),
    SELF_CATEGORIES: Object.freeze({
      MAIN: { id: 'MAIN', label: 'اصلی', badgeClass: 'su-cat-main' },
      COMPLEMENTARY: { id: 'COMPLEMENTARY', label: 'مکمل', badgeClass: 'su-cat-comp' },
      STORE: { id: 'STORE', label: 'فروشگاه', badgeClass: 'su-cat-store' },
    }),
  });
})();