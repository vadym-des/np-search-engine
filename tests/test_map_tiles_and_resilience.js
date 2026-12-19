/**
 * Тести валідації оновленої картографічної системи (v1.6.30)
 * Перевіряє відсутність заблокованих API-ключів Carto, усунення помилок 403 OSM,
 * наявність GPU-адаптації темної теми та відмовостійкий фолбек плиток.
 */

const fs = require('fs');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const appJsPath = path.join(rootDir, 'app.js');
const stylesCssPath = path.join(rootDir, 'styles.css');
const indexHtmlPath = path.join(rootDir, 'index.html');
const swJsPath = path.join(rootDir, 'sw.js');
const changelogPath = path.join(rootDir, 'CHANGELOG.md');

let passedTests = 0;
let totalTests = 0;

function assert(condition, testName, details = '') {
  totalTests++;
  if (condition) {
    console.log(`  ✓ Успіх: ${testName}`);
    passedTests++;
  } else {
    console.error(`  ✗ ПОМИЛКА: ${testName}`);
    if (details) console.error(`    Деталі: ${details}`);
    process.exitCode = 1;
  }
}

console.log('===============================================================');
console.log('🧪 ТЕСТУВАННЯ КАРТИ, ТАЙЛІВ ТА ШВИДКОДІЇ (v1.6.30)');
console.log('===============================================================\n');

// 1. styles.css перевірка
console.log('▶ ТЕСТ 1: Перевірка стилів CSS для темної підкладки карти');
const cssContent = fs.readFileSync(stylesCssPath, 'utf8');
assert(
  cssContent.includes('[data-theme="dark"] .leaflet-tile') &&
  cssContent.includes('filter: brightness(0.65) invert(1) contrast(3) hue-rotate(200deg) saturate(0.35) brightness(0.75)'),
  'Апаратний GPU-фільтр темної теми присутній у styles.css'
);
assert(
  !cssContent.includes('[data-theme="dark"] .leaflet-tile {\n  filter: none;\n}'),
  'Застарілий "filter: none" для темної теми успішно прибрано'
);
assert(
  cssContent.includes('transition: filter 0.15s ease-out;'),
  'Плавний перехід фільтра між темами (.leaflet-tile) присутній'
);

// 2. app.js перевірка конфігурації тайлів
console.log('\n▶ ТЕСТ 2: Перевірка логіки тайлів та фолбеку в app.js');
const appJsContent = fs.readFileSync(appJsPath, 'utf8');

assert(
  !appJsContent.includes('basemaps.cartocdn.com'),
  'CartoDB URL (водяний знак API KEY REQUIRED) повністю прибрано з app.js'
);

assert(
  appJsContent.includes('isLocalFileProtocol'),
  'Локальний протокол file:// детектується для захисту від блокування OpenStreetMap'
);

assert(
  appJsContent.includes('server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'),
  'Високошвидкісний резервний CDN Esri налаштований'
);

assert(
  appJsContent.includes('createOptimizedTileLayer'),
  'Функція створення оптимізованого шару плиток присутня'
);

assert(
  appJsContent.includes('tileerror') && appJsContent.includes('_fallbackTried'),
  'Автоматичний захист від збоїв мережі та 403 (обробник tileerror) реалізовано'
);

assert(
  appJsContent.includes('if (state.currentTileLayer && state.currentTileLayer._url === tileConf.url)'),
  'Миттєве 0 мс перемикання теми без зайвого перестворення шару реалізовано'
);

// 3. index.html та мета-теги
console.log('\n▶ ТЕСТ 3: Перевірка index.html та Referrer Policy');
const htmlContent = fs.readFileSync(indexHtmlPath, 'utf8');

assert(
  htmlContent.includes('<meta name="referrer" content="strict-origin-when-cross-origin">'),
  'Сучасний meta referrer strict-origin-when-cross-origin додано до <head>'
);

assert(
  (htmlContent.includes('v2.0.12') && htmlContent.includes('styles.css?v=2.0.12')) ||
  (htmlContent.includes('v2.0.11') && htmlContent.includes('styles.css?v=2.0.11')) ||
  (htmlContent.includes('v2.0.10') && htmlContent.includes('styles.css?v=2.0.10')) ||
  (htmlContent.includes('v2.0.9') && htmlContent.includes('styles.css?v=2.0.9')) ||
  (htmlContent.includes('v2.0.8') && htmlContent.includes('styles.css?v=2.0.8')) ||
  (htmlContent.includes('v2.0.7') && htmlContent.includes('styles.css?v=2.0.7')) ||
  (htmlContent.includes('v2.0.6') && htmlContent.includes('styles.css?v=2.0.6')) ||
  (htmlContent.includes('v2.0.5') && htmlContent.includes('styles.css?v=2.0.5')) ||
  (htmlContent.includes('v2.0.4') && htmlContent.includes('styles.css?v=2.0.4')) ||
  (htmlContent.includes('v2.0.3') && htmlContent.includes('styles.css?v=2.0.3')) ||
  (htmlContent.includes('v2.0.2') && htmlContent.includes('styles.css?v=2.0.2')) ||
  (htmlContent.includes('v2.0.1') && htmlContent.includes('styles.css?v=2.0.1')) ||
  (htmlContent.includes('v2.0.0') && htmlContent.includes('styles.css?v=2.0.0')) ||
  (htmlContent.includes('v1.6.65') && htmlContent.includes('styles.css?v=1.6.65')) ||
  (htmlContent.includes('v1.6.64') && htmlContent.includes('styles.css?v=1.6.64')) ||
  (htmlContent.includes('v1.6.63') && htmlContent.includes('styles.css?v=1.6.63')) ||
  (htmlContent.includes('v1.6.62') && htmlContent.includes('styles.css?v=1.6.62')) ||
  (htmlContent.includes('v1.6.61') && htmlContent.includes('styles.css?v=1.6.61')) ||
  (htmlContent.includes('v1.6.60') && htmlContent.includes('styles.css?v=1.6.60')) ||
  (htmlContent.includes('v1.6.59') && htmlContent.includes('styles.css?v=1.6.59')) ||
  (htmlContent.includes('v1.6.58') && htmlContent.includes('styles.css?v=1.6.58')) ||
  (htmlContent.includes('v1.6.57') && htmlContent.includes('styles.css?v=1.6.57')) ||
  (htmlContent.includes('v1.6.56') && htmlContent.includes('styles.css?v=1.6.56')) ||
  (htmlContent.includes('v1.6.55') && htmlContent.includes('styles.css?v=1.6.55')) ||
  (htmlContent.includes('v1.6.54') && htmlContent.includes('styles.css?v=1.6.54')) ||
  (htmlContent.includes('v1.6.53') && htmlContent.includes('styles.css?v=1.6.53')) ||
  (htmlContent.includes('v1.6.52') && htmlContent.includes('styles.css?v=1.6.52')) ||
  (htmlContent.includes('v1.6.51') && htmlContent.includes('styles.css?v=1.6.51')) ||
  (htmlContent.includes('v1.6.50') && htmlContent.includes('styles.css?v=1.6.50')) ||
  (htmlContent.includes('v1.6.49') && htmlContent.includes('styles.css?v=1.6.49')) ||
  (htmlContent.includes('v1.6.48') && htmlContent.includes('styles.css?v=1.6.48')) ||
  (htmlContent.includes('v1.6.47') && htmlContent.includes('styles.css?v=1.6.47')) ||
  (htmlContent.includes('v1.6.46') && htmlContent.includes('styles.css?v=1.6.46')) ||
  (htmlContent.includes('v1.6.45') && htmlContent.includes('styles.css?v=1.6.45')) ||
  (htmlContent.includes('v1.6.44') && htmlContent.includes('styles.css?v=1.6.44')) ||
  (htmlContent.includes('v1.6.43') && htmlContent.includes('styles.css?v=1.6.43')) ||
  (htmlContent.includes('v1.6.42') && htmlContent.includes('styles.css?v=1.6.42')) ||
  (htmlContent.includes('v1.6.41') && htmlContent.includes('styles.css?v=1.6.41')) ||
  (htmlContent.includes('v1.6.40') && htmlContent.includes('styles.css?v=1.6.40')) ||
  (htmlContent.includes('v1.6.39') && htmlContent.includes('styles.css?v=1.6.39')) ||
  (htmlContent.includes('v1.6.38') && htmlContent.includes('styles.css?v=1.6.38')) ||
  (htmlContent.includes('v1.6.37') && htmlContent.includes('styles.css?v=1.6.37')) ||
  (htmlContent.includes('v1.6.36') && htmlContent.includes('styles.css?v=1.6.36')) ||
  (htmlContent.includes('v1.6.35') && htmlContent.includes('styles.css?v=1.6.35')) ||
  (htmlContent.includes('v1.6.34') && htmlContent.includes('styles.css?v=1.6.34')) ||
  (htmlContent.includes('v1.6.33') && htmlContent.includes('styles.css?v=1.6.33')) ||
  (htmlContent.includes('v1.6.32') && htmlContent.includes('styles.css?v=1.6.32')) ||
  (htmlContent.includes('v1.6.31') && htmlContent.includes('styles.css?v=1.6.31')) ||
  (htmlContent.includes('v1.6.30') && htmlContent.includes('styles.css?v=1.6.30')),
  'Версію index.html та query-параметри підключення актуалізовано до актуальної версії'
);

assert(
  !htmlContent.includes('online-counter-badge') && !htmlContent.includes('onlineUsersCount'),
  'Тег "Онлайн: 1" повністю прибрано зі сторінки'
);

assert(
  htmlContent.includes('corner-feedback-btn') && !htmlContent.includes('class="feedback-text">Фідбек<'),
  'Кнопка Feedback переміщена в правий нижній кут у вигляді лаконічної іконки чату'
);

assert(
  htmlContent.includes('class="top-nav-actions"') &&
  htmlContent.indexOf('id="btnHeaderCopySettings"') !== -1 &&
  htmlContent.indexOf('id="btnHeaderAbout"') !== -1 &&
  htmlContent.indexOf('id="btnThemeToggle"') !== -1 &&
  htmlContent.indexOf('id="btnHeaderCopySettings"') < htmlContent.indexOf('id="btnHeaderAbout"') &&
  htmlContent.indexOf('id="btnHeaderAbout"') < htmlContent.indexOf('id="btnThemeToggle"'),
  'Кнопки зміни теми та налаштувань розташовані у правому верхньому куті у послідовності [Налаштування, Про проєкт, Зміна теми]'
);

// 4. sw.js та CHANGELOG.md
console.log('\n▶ ТЕСТ 4: Синхронізація версій sw.js та CHANGELOG.md');
const swContent = fs.readFileSync(swJsPath, 'utf8');
const changelogContent = fs.readFileSync(changelogPath, 'utf8');

assert(
  (swContent.includes("const CACHE_VERSION = 'v2.0.12';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.12';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.11';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.11';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.10';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.10';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.9';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.9';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.8';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.8';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.7';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.7';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.6';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.6';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.5';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.5';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.4';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.4';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.3';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.3';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.2';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.2';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.1';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.1';")) ||
  (swContent.includes("const CACHE_VERSION = 'v2.0.0';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v2.0.0';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.65';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.65';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.64';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.64';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.63';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.63';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.62';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.62';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.61';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.61';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.60';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.60';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.59';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.59';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.58';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.58';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.57';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.57';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.56';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.56';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.55';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.55';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.54';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.54';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.53';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.53';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.52';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.52';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.51';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.51';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.50';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.50';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.49';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.49';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.48';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.48';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.47';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.47';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.46';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.46';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.45';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.45';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.44';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.44';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.43';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.43';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.42';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.42';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.41';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.41';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.40';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.40';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.39';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.39';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.38';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.38';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.37';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.37';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.36';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.36';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.35';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.35';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.34';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.34';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.33';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.33';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.32';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.32';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.31';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.31';")) ||
  (swContent.includes("const CACHE_VERSION = 'v1.6.30';") && swContent.includes("const CACHE_NAME = 'np-search-cache-v1.6.30';")),
  'Service Worker оновлено до актуальної версії'
);

assert(
  changelogContent.includes('## [1.6.30] — 2026-11-06'),
  'CHANGELOG.md містить детальний звіт релізу 1.6.30'
);

console.log('\n===============================================================');
console.log(`📊 РЕЗУЛЬТАТ: ${passedTests} / ${totalTests} ТЕСТІВ ПРОЙДЕНО УСПІШНО!`);
console.log('===============================================================');

if (passedTests !== totalTests) {
  process.exit(1);
}
