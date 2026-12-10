🌐 **Language:** **English** | [فارسی (Persian)](./README.fa.md)

# Samad Unified Food Reservation Dashboard

A fast, modular Tampermonkey userscript that transforms the **Samad** student dining portal (`samad.app`)—widely used across Iranian universities, including the **Iran University of Science and Technology (IUST)**—into a unified, single-screen multi-cafeteria reservation dashboard.

---

## What is Tampermonkey?

**Tampermonkey** is a popular browser extension (userscript manager) available for Chrome, Firefox, Edge, Safari, and Brave. It allows you to run custom JavaScript snippets ("userscripts") on specific websites to enhance their user interface, automate repetitive workflows, and add new features entirely on the client side without altering the target server.

---

## Key Features

- **Unified Multi-Cafeteria Grid:** View and compare breakfast, lunch, and dinner across all selected cafeterias, complementary restaurants, and campus stores in a single pivotable table (`Meal × Day`, `Cafeteria × Day`, or `Cafeteria × Meal`).
- **Direct API Booking & Cancellation:** Reserve (`PUT`) and cancel (`DELETE`) meals directly via Samad's REST API without leaving the dashboard or navigating through slow single-cafeteria pages.
- **Keyboard-Driven Step-by-Step Wizard:** Plan an entire week's lunch and dinner sequentially with distinct pastel themes (amber for lunch, blue for dinner), matrix comparison for main cafeterias, and full keyboard navigation (`ArrowRight`, `ArrowLeft`, `Enter`, `Space`, `Esc`).
- **Weekly Summary & Missing Meal Detector:** Review all weekly reservations grouped by weekday, toggle sensitive details (dates, side dishes, voucher prices), and automatically detect unreserved meals based on actual cafeteria availability.
- **Cafeteria Organization & Aliasing:** Categorize dining halls into **Main**, **Complementary**, and **Store**, assign custom short aliases, archive unused locations, and filter complementary venues to show only maximum-value vouchers.
- **Custom Monthly & Manual Menus:** Import chatbot-parsed monthly JSON menus or define manual meal lists with automatic subsidy and out-of-pocket price calculations.
- **Smart Caching & Backup:** Built-in TTL caching with concurrency control for fast navigation, plus full JSON configuration **Import / Export**.

---

## Installation

### Prerequisites
Install the **Tampermonkey** browser extension for your browser from [tampermonkey.net](https://www.tampermonkey.net/).

### Method 1: Install Directly from GitHub (Recommended)
1. Open the raw userscript link in your browser:
   👉 **[Install `samad-unified.user.js`](https://raw.githubusercontent.com/FunCodingLab/samad-unified-dashboard/main/samad-unified.user.js)**
2. Tampermonkey will automatically detect the script metadata and open an installation tab.
3. Click **Install**.
4. Log in to [samad.app](https://samad.app) and click the floating **🍽️** button in the bottom-left corner (or press `Alt + M`).

### Method 2: Install from Local Files
If you prefer running the script entirely from your local disk:
1. Clone this repository:
    ```bash
    git clone https://github.com/FunCodingLab/samad-unified-dashboard.git
    cd samad-unified-dashboard
    ```

2. Open your browser's extension management page (e.g., `chrome://extensions`), click **Details** on **Tampermonkey**, and enable **Allow access to file URLs**.
3. Open `samad-unified.user.js` and update the `@require` directives to point to your local path:
    ```javascript
    // @require      file:///ABSOLUTE/PATH/TO/samad-unified-dashboard/src/config.js
    // @require      file:///ABSOLUTE/PATH/TO/samad-unified-dashboard/src/utils.js
    // @require      file:///ABSOLUTE/PATH/TO/samad-unified-dashboard/src/storage.js
    // @require      file:///ABSOLUTE/PATH/TO/samad-unified-dashboard/src/network.js
    // @require      file:///ABSOLUTE/PATH/TO/samad-unified-dashboard/src/styles.js
    // @require      file:///ABSOLUTE/PATH/TO/samad-unified-dashboard/src/modals.js
    // @require      file:///ABSOLUTE/PATH/TO/samad-unified-dashboard/src/dashboard.js
    ```


4. Open the **Tampermonkey Dashboard** → **+** (Create a new script), paste the contents of `samad-unified.user.js`, and press `Ctrl + S`.

---

## Usage Guide

1. **Open the Dashboard:** Visit `samad.app` after logging in and click the circular **🍽️** button at the bottom-left corner, or press `Alt + M`.
2. **Select & Customize Cafeterias:** Click **🏢 سلف‌ها** in the top bar to filter cafeterias by category (`اصلی`, `مکمل`, `فروشگاه`), star your favorites, or open **⚙️ مدیریت سلف‌ها** to set custom aliases and archive unused venues.
3. **Plan Weekly Meals Quickly:** Click **🧭 انتخاب گام‌به‌گام** to step through Saturday–Friday lunches and dinners in a clean matrix layout.
4. **Check Missing Reservations:** Click **📋 خلاصه رزروها** to inspect your weekly schedule and view which active meal slots have not been reserved yet.
5. **Restore Custom Settings:** Click **💾 پشتیبان‌گیری** to import the included preset (`samad-unified-backup-2026-12-10.json`) or export your own setup.

### Keyboard Shortcuts

| Context | Shortcut | Action |
| --- | --- | --- |
| Global (`samad.app`) | `Alt + M` | Toggle Unified Dashboard open/close |
| Dashboard / Sub-modals | `Esc` | Close the topmost sub-modal, or close the main dashboard |
| Step-by-Step Wizard | `→` (Right Arrow) | Go to previous meal slot |
| Step-by-Step Wizard | `←` (Left Arrow) / `Enter` / `Space` | Go to next meal slot |

---

## Project Architecture & Development

The codebase is decoupled into modular components loaded sequentially via `@require` under a shared namespace (`window.__SamadUnifiedNS__`):
```text
samad-unified-dashboard/
├── samad-unified.user.js              # Tampermonkey entry point & metadata header
├── samad-unified-backup-2026-12-10.json # Sample configuration & custom menu backup
├── README.md                          # English documentation
├── README.fa.md                       # Persian documentation
└── src/
    ├── config.js                      # Constants, weekday mappings, and category definitions
    ├── utils.js                       # Pure helpers (dates, prices, DOM credit parser, concurrency)
    ├── storage.js                     # LocalStorage persistence & backup import/export
    ├── network.js                     # Fetch/XHR interceptor, TTL CacheStore, and Samad REST client
    ├── styles.js                      # Scoped CSS styles and pastel wizard themes
    ├── modals.js                      # Modal stack manager, Summary, Wizard, Self & Menu managers
    └── dashboard.js                   # Main grid controller, filters, and tab auto-retitler
```

### Local Live-Reload Workflow

1. Follow **Method 2** above to point `@require` URLs to your local `file://` paths.
2. Open **Tampermonkey Dashboard** → **Settings** (set **Config mode** to `Advanced`).
3. Under **Externals**, set **Update Interval** to **`Always`**.
4. Edit any file inside `src/` and simply refresh `samad.app` (`F5`) to see your changes immediately.

> **Note on University Endpoints:** The default API base URL (`https://stu.iust.ac.ir/rest`) and `@connect` directive are configured for **Iran University of Science and Technology (IUST)**. To adapt this script for another university running Samad, update `API_BASE_URL` in `src/config.js` and `@connect` in `samad-unified.user.js`.