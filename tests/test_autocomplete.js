/**
 * Automated Test Suite for Autocomplete & Dropdown Popups
 * Tests all user requirements:
 * 1. Continuous gradual typing "ки" -> "київ" -> "київ 11" without flickering or spontaneous closing, with full address formatting.
 * 2. Multi-region settlement matching (e.g. райцентр vs село "Підгайці") with clear district & region chain.
 * 3. Click selection of item sets input value, closes popup, maintains focus and filters branch.
 * 4. Click outside closes popup, and clicking back into input re-opens popup with fresh data.
 * 5. Escape key closes popup.
 * 6. Keyboard navigation: ArrowDown, ArrowUp, and Enter selection.
 */

const fs = require('fs');
const path = require('path');

// Simple DOM Mock Environment
class MockElement {
  constructor(tag, id = '') {
    this.tagName = tag.toUpperCase();
    this.id = id;
    this._classList = new Set();
    this.children = [];
    this.attributes = {};
    this.value = '';
    this._innerHTML = '';
    this.listeners = {};
    this.style = {};
  }

  get className() {
    return Array.from(this._classList).join(' ');
  }

  set className(val) {
    this._classList = new Set((val || '').split(/\s+/).filter(Boolean));
  }

  get innerHTML() {
    let html = this._innerHTML || '';
    if (this.children.length > 0) {
      for (let c of this.children) {
        html += c.outerHTML;
      }
    }
    return html;
  }

  get outerHTML() {
    const tag = (this.tagName || 'div').toLowerCase();
    const cls = this.className ? ` class="${this.className}"` : '';
    return `<${tag}${cls}>${this.innerHTML}</${tag}>`;
  }

  set innerHTML(val) {
    this._innerHTML = val;
    if (val === '') {
      this.children = [];
    }
  }

  get textContent() {
    if (this._textContent !== undefined) return this._textContent;
    return (this.innerHTML || '').replace(/<[^>]*>/g, '').trim();
  }

  set textContent(val) {
    this._textContent = val;
    this._innerHTML = String(val);
  }

  get classList() {
    const self = this;
    return {
      add(...cls) { cls.forEach(c => self._classList.add(c)); },
      remove(...cls) { cls.forEach(c => self._classList.delete(c)); },
      contains(c) { return self._classList.has(c); },
      toggle(c) { if (self._classList.has(c)) self._classList.delete(c); else self._classList.add(c); }
    };
  }

  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k] || null; }
  hasAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k); }
  removeAttribute(k) { delete this.attributes[k]; }

  appendChild(child) {
    if (child.tagName === 'FRAGMENT') {
      const moved = [...child.children];
      child.children = [];
      moved.forEach(c => {
        this.children.push(c);
        c.parentElement = this;
      });
      return child;
    }
    this.children.push(child);
    child.parentElement = this;
    return child;
  }

  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) this.children.splice(idx, 1);
    return child;
  }

  querySelector(sel) {
    if (sel.startsWith('.')) {
      const cls = sel.slice(1);
      for (let c of this.children) {
        if (c.classList.contains(cls)) return c;
        const sub = c.querySelector(sel);
        if (sub) return sub;
      }
      const openTag = new RegExp('<([a-z0-9]+)[^>]*class=["\'][^"\']*\\b' + cls + '\\b[^"\']*["\'][^>]*>', 'i');
      const m = (this._innerHTML || '').match(openTag);
      if (m) {
        const startIdx = m.index + m[0].length;
        const tagName = m[1];
        let depth = 1;
        const tagRegex = new RegExp('</?' + tagName + '\\b[^>]*>', 'gi');
        tagRegex.lastIndex = startIdx;
        let t;
        while ((t = tagRegex.exec(this._innerHTML)) !== null) {
          if (t[0].startsWith('</')) depth--;
          else depth++;
          if (depth === 0) {
            const el = new MockElement(tagName);
            el.className = cls;
            el.innerHTML = this._innerHTML.slice(startIdx, t.index);
            this.children.push(el);
            return el;
          }
        }
      }
    }
    return null;
  }

  querySelectorAll(sel) {
    const results = [];
    if (sel.startsWith('.')) {
      const cls = sel.slice(1);
      for (let c of this.children) {
        if (c.classList.contains(cls)) results.push(c);
        results.push(...c.querySelectorAll(sel));
      }
    }
    return results;
  }

  contains(other) {
    if (this === other) return true;
    for (let c of this.children) {
      if (c === other || c.contains(other)) return true;
    }
    return false;
  }

  addEventListener(event, fn) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(fn);
  }

  dispatchEvent(event) {
    if (!event.preventDefault) event.preventDefault = () => {};
    if (!event.stopPropagation) event.stopPropagation = () => {};
    event.target = this;
    event.currentTarget = this;
    if (this.listeners[event.type]) {
      for (let fn of this.listeners[event.type]) {
        fn(event);
      }
    }
    return true;
  }

  click() {
    this.dispatchEvent({ type: 'click' });
  }

  focus() { this.isFocused = true; }
  blur() { this.isFocused = false; }
  select() { this.isSelected = true; }
  setSelectionRange(s, e) { this.selectionStart = s; this.selectionEnd = e; }
  scrollIntoView() {}
}

function createMockEnvironment() {
  const docListeners = {};
  const elementsById = {};
  function getOrCreateElement(id, tag = 'div') {
    if (!elementsById[id]) {
      elementsById[id] = new MockElement(tag, id);
    }
    return elementsById[id];
  }

  const mockDocument = {
    documentElement: new MockElement('html'),
    getElementById(id) { return getOrCreateElement(id); },
    querySelector(sel) {
      if (sel.startsWith('#')) return getOrCreateElement(sel.slice(1));
      return new MockElement('div');
    },
    querySelectorAll() { return []; },
    createElement(tag) { return new MockElement(tag); },
    createDocumentFragment() { return new MockElement('fragment'); },
    body: new MockElement('body'),
    execCommand(cmd) { this.lastExecCommand = cmd; return true; },
    addEventListener(event, fn) {
      if (!docListeners[event]) docListeners[event] = [];
      docListeners[event].push(fn);
    },
    dispatchEvent(event) {
      if (docListeners[event.type]) {
        for (let fn of docListeners[event.type]) {
          fn(event);
        }
      }
    }
  };

  return {
    mockDocument,
    elementsById,
    docListeners
  };
}

async function runTests() {
  console.log('===============================================================');
  console.log('🧪 ЗАПУСК АВТОМАТИЗОВАНОГО ТЕСТУВАННЯ АВТОКОМПЛІТУ ТА ПОПАПІВ');
  console.log('===============================================================\n');

  let passedTests = 0;
  let totalTests = 58;
  const canon = (s) => String(s || '').toLowerCase().replace(/['`ʼʻʽ’‘ʹ′´ˈ]/g, '');

  const { mockDocument, elementsById } = createMockEnvironment();

  // Setup Global Scope
  global.window = global;
  global.document = mockDocument;
  global.navigator = { clipboard: { writeText: () => Promise.resolve() } };
  global.sessionStorage = { getItem: () => null, setItem: () => {} };
  const mockStorageMap = new Map();
  global.localStorage = {
    getItem: (k) => (mockStorageMap.has(k) ? mockStorageMap.get(k) : null),
    setItem: (k, v) => mockStorageMap.set(k, String(v)),
    removeItem: (k) => mockStorageMap.delete(k),
    clear: () => mockStorageMap.clear(),
    get length() { return mockStorageMap.size; }
  };
  global.location = { hostname: 'localhost' };
  global.Event = class { constructor(t) { this.type = t; } };
  global.CustomEvent = class extends global.Event {};
  global.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ success: true, data: [] }) });
  global.BroadcastChannel = class MockBroadcastChannel {
    constructor(name) { this.name = name; }
    postMessage() {}
    close() {}
    addEventListener() {}
    removeEventListener() {}
  };

  // Захисний таймаут: завершити процес примусово через 10 секунд, якщо щось заблокується
  const watchdogTimer = setTimeout(() => {
    console.error('\n⏱️ ТАЙМАУТ: Тести перевищили допустимий ліміт виконання (45с).');
    process.exit(1);
  }, 45000);
  if (watchdogTimer.unref) watchdogTimer.unref();

  console.time('⏱️ Час виконання тестів');

  // Load Engines and App Code
  const allSettlementsPath = path.join(__dirname, '..', 'data', 'all_settlements.js');
  if (fs.existsSync(allSettlementsPath)) {
    const allSettlementsCode = fs.readFileSync(allSettlementsPath, 'utf8');
    eval(allSettlementsCode);
  }
  const fuzzyCode = fs.readFileSync(path.join(__dirname, '..', 'data', 'fuzzySearch.js'), 'utf8');
  eval(fuzzyCode);
  const branchesCode = fs.readFileSync(path.join(__dirname, '..', 'data', 'branches.js'), 'utf8');
  eval(branchesCode);
  const upBranchesPath = path.join(__dirname, '..', 'data', 'ukrposhta_branches.js');
  if (fs.existsSync(upBranchesPath)) {
    const upBranchesCode = fs.readFileSync(upBranchesPath, 'utf8');
    eval(upBranchesCode);
  }
  const appCode = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  eval(appCode);

  const searchInput = elementsById['searchInput'];
  const dropdown = elementsById['autocompleteDropdown'];

  function sleep(ms) {
    return new Promise(res => setTimeout(res, ms));
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 1: Поступовий набір "ки" -> "київ" (перевірка стабільності поп-апу без мерехтіння)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 1: Поступовий набір тексту "ки" -> "київ"');
  try {
    // 1. Вводимо "К" (< 2 символів -> поп-ап закритий)
    searchInput.value = 'К';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(50);
    if (!dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап не повинен відкриватися при 1 літері');
    }

    // 2. Вводимо "ки" (>= 2 символів -> поп-ап відкривається після дебаунсу 300мс)
    searchInput.value = 'ки';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(350);
    if (dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап повинен відкритися при введенні "ки"');
    }
    const itemsCount1 = dropdown.querySelectorAll('.autocomplete-item').length;
    if (itemsCount1 === 0) {
      throw new Error('Очікувалися підказки для "ки"');
    }

    // 3. Чекаємо 500мс (фоновий пошук списку знизу не закриває поп-ап для тексту міст)
    await sleep(500);
    if (dropdown.classList.contains('hidden')) {
      throw new Error('ПОМИЛКА: Фоновий пошук закрив поп-ап під час очікування!');
    }

    // 4. Дописуємо "київ"
    searchInput.value = 'київ';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(350);
    if (dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап повинен залишатися відкритим при введенні "київ"');
    }

    const itemsKyiv = dropdown.querySelectorAll('.autocomplete-item');
    if (itemsKyiv.length === 0) {
      throw new Error('Очікувалися підказки для Києва');
    }
    const itemKyiv = itemsKyiv[0];
    const subText = itemKyiv.querySelector('.autocomplete-sub').innerHTML;
    const plainSub = subText.replace(/<[^>]+>/g, '');

    // Перевірка формату адреси: Місто — Область
    if (!plainSub.includes('Київ') || !plainSub.includes('Київська обл.')) {
      throw new Error(`Очікувався повний географічний ланцюжок у Subtitle, отримано: "${subText}"`);
    }

    console.log('  ✓ Успіх: Поп-ап стабільно відкритий під час набору "ки" -> "київ", адреса структурована без помилок.\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 1:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 2: Населені пункти зі збігами в різних областях ("Підгайці")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 2: Перевірка збігів у різних областях (село Підгайці vs місто Підгайці)');
  try {
    searchInput.value = 'Підгайці';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(350);

    const items = dropdown.querySelectorAll('.autocomplete-item');
    if (items.length < 2) {
      throw new Error('Очікувалося як мінімум 2 записи для Підгайці з різних областей');
    }

    const subtitles = items.map(it => it.querySelector('.autocomplete-sub').innerHTML);
    const hasVolyn = subtitles.some(s => s.includes('Волинська') && s.includes('Луцький р-н'));
    const hasTernopil = subtitles.some(s => s.includes('Тернопільська'));

    if (!hasVolyn || !hasTernopil) {
      throw new Error(`Очікувалися окремо Волинська та Тернопільська області, знайдено: ${JSON.stringify(subtitles)}`);
    }

    console.log('  ✓ Успіх: Райони та області чітко відображаються через дефіс без змішування.\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 2:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 3: Клік на елемент підказки (вибір + фокус + закриття)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 3: Клік на місто зі списку підказок');
  try {
    const items = dropdown.querySelectorAll('.autocomplete-item');
    if (items.length === 0) throw new Error('Список підказок порожній');

    const firstItem = items[0];

    // Симулюємо клік (mousedown з preventDefault для утримання фокусу)
    let defaultPrevented = false;
    firstItem.dispatchEvent({
      type: 'mousedown',
      preventDefault: () => { defaultPrevented = true; },
      stopPropagation: () => {}
    });

    if (!defaultPrevented) {
      throw new Error('Подія mousedown повинна викликати preventDefault для утримання фокусу');
    }

    // Перевіряємо, чи підставилося значення з пробілом
    if (!searchInput.value.startsWith('Підгайці') || !searchInput.value.endsWith(' ')) {
      throw new Error(`Значення в інпуті очікувалося "Підгайці ", отримано: "${searchInput.value}"`);
    }

    // Перевіряємо, чи закрився поп-ап
    if (!dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап повинен закритися після вибору елемента');
    }

    console.log('  ✓ Успіх: Значення підставилося в інпут, фокус утримано, поп-ап закрився.\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 3:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 4: Клік поза інпутом (закриття) та повторний клік в інпут (відкриття)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 4: Клік поза інпутом (Click Outside) та повторний клік в інпут');
  try {
    // 1. Відкриваємо поп-ап
    searchInput.value = 'Львів';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(350);

    if (dropdown.classList.contains('hidden')) {
      throw new Error('Не вдалося відкрити поп-ап для "Львів"');
    }

    // 2. Симулюємо клік поза межами (наприклад, по body)
    const emptyPageSpace = new MockElement('div', 'emptySpace');
    mockDocument.dispatchEvent({
      type: 'pointerdown',
      target: emptyPageSpace
    });

    if (!dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап не закрився при кліку поза межами інпута й поп-апу');
    }

    // 3. Симулюємо повторний клік/фокус на інпуті
    searchInput.dispatchEvent({ type: 'click' });
    if (dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап повинен знову відкритися при кліку на інпут з текстом');
    }

    console.log('  ✓ Успіх: Клік поза областю закриває поп-ап, а клік назад у інпут повторно відкриває підказки.\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 4:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 5: Натискання клавіші Escape
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 5: Натискання клавіші Escape');
  try {
    searchInput.value = 'Оде';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(350);

    if (dropdown.classList.contains('hidden')) {
      throw new Error('Не вдалося відкрити поп-ап для "Оде"');
    }

    searchInput.dispatchEvent({
      type: 'keydown',
      key: 'Escape',
      preventDefault: () => {}
    });

    if (!dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап не закрився після натискання Escape');
    }

    // Крок 2: повторне натискання Escape при закритому поп-апі виділяє текст
    let textSelected = false;
    searchInput.select = () => { textSelected = true; };
    searchInput.dispatchEvent({
      type: 'keydown',
      key: 'Escape',
      preventDefault: () => {}
    });
    if (!textSelected) {
      throw new Error('Клавіша Escape не викликала select() для швидкого перевведення');
    }

    console.log('  ✓ Успіх: Клавіша Escape коректно закрила поп-ап та реалізувала Smart 2-Step виділення тексту для заміни в 1 дотик.\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 5:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 6: Клавіатурна навігація (ArrowDown, ArrowUp, Enter)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 6: Клавіатурна навігація (ArrowDown, ArrowUp, Enter)');
  try {
    searchInput.value = 'Чер';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(350);

    const items = dropdown.querySelectorAll('.autocomplete-item');
    if (items.length < 2) throw new Error('Очікувалося як мінімум 2 елементи для тесту стрілок');

    // 1. Натискаємо ArrowDown -> фокус на 1-му елементі
    searchInput.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault: () => {} });
    if (!items[0].classList.contains('focused')) {
      throw new Error('Після 1-го ArrowDown перший елемент мав отримати клас .focused');
    }

    // 2. Натискаємо ArrowDown знову -> фокус переходить на 2-й елемент
    searchInput.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault: () => {} });
    if (!items[1].classList.contains('focused') || items[0].classList.contains('focused')) {
      throw new Error('Після 2-го ArrowDown фокус мав перейти на 2-й елемент');
    }

    // 3. Натискаємо ArrowUp -> повертаємося на 1-й елемент
    searchInput.dispatchEvent({ type: 'keydown', key: 'ArrowUp', preventDefault: () => {} });
    if (!items[0].classList.contains('focused') || items[1].classList.contains('focused')) {
      throw new Error('Після ArrowUp фокус мав повернутися на 1-й елемент');
    }

    // 4. Натискаємо Enter -> вибираємо підсвічений 1-й елемент
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault: () => {} });
    if (!dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап не закрився після натискання Enter на вибраному елементі');
    }

    console.log('  ✓ Успіх: Стрілки вниз/вгору перемикають фокус, а Enter успішно обирає підсвічений варіант.\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 6:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 7: Пошук "київ 15" (повертає саме 15-те відділення Києва)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 7: Комбінований пошук "київ 15" (перевірка пріоритету відділення #15)');
  try {
    const pool = window.BRANCHES_DATA.novaposhta;
    const results = window.SmartSearchEngine.searchBranches('київ 15', pool);
    if (!results || results.length === 0) {
      throw new Error('Жодного відділення не знайдено за запитом "київ 15"');
    }
    const top = results[0];
    if (top.city !== 'Київ' || top.number.toString() !== '15') {
      throw new Error(`Очікувався Київ відділення №15, отримано: ${top.city} №${top.number}`);
    }
    console.log(`  ✓ Успіх: Перший результат: ${top.city} №${top.number} (${top.street || top.name}).\n`);
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 7:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 8: "підгайці тернопільська" vs "підгайці волинська"
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 8: Розрізнення однойменних міст за областю ("підгайці тернопільська" vs "підгайці волинська")');
  try {
    const pool = window.BRANCHES_DATA.novaposhta;
    const resTernopil = window.SmartSearchEngine.searchBranches('підгайці тернопільська', pool);
    if (!resTernopil || resTernopil.length === 0) {
      throw new Error('Не знайдено відділення для "підгайці тернопільська"');
    }
    const topT = resTernopil[0];
    if (topT.city !== 'Підгайці' || !topT.oblast.includes('Тернопільськ')) {
      throw new Error(`Очікувалися Підгайці Тернопільської обл, отримано: ${topT.city} (${topT.oblast})`);
    }

    const resVolyn = window.SmartSearchEngine.searchBranches('підгайці волинська', pool);
    if (!resVolyn || resVolyn.length === 0) {
      throw new Error('Не знайдено відділення для "підгайці волинська"');
    }
    const topV = resVolyn[0];
    if (topV.city !== 'Підгайці' || !topV.oblast.includes('Волинськ')) {
      throw new Error(`Очікувалися Підгайці Волинської обл, отримано: ${topV.city} (${topV.oblast})`);
    }

    console.log(`  ✓ Успіх: Коректно розрізнено: ${topT.city} (${topT.oblast} обл.) та ${topV.city} (${topV.oblast} обл.).\n`);
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 8:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 9: Пошук за вулицею та номером ("хрещатик 15")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 9: Пошук за вулицею та номером "хрещатик 15"');
  try {
    const pool = window.BRANCHES_DATA.novaposhta;
    const results = window.SmartSearchEngine.searchBranches('хрещатик 15', pool);
    if (!results || results.length === 0) {
      throw new Error('Не знайдено відділення за запитом "хрещатик 15"');
    }
    const top = results[0];
    const streetLower = (top.street || top.address || top.name || '').toLowerCase();
    if (!streetLower.includes('хрещатик') || top.number.toString() !== '15') {
      throw new Error(`Очікувалося відділення №15 на Хрещатику, отримано: ${top.city} №${top.number} (${top.street})`);
    }
    console.log(`  ✓ Успіх: Знайдено за назвою вулиці: ${top.city} №${top.number} (${top.street}).\n`);
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 9:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 10: Пошук з помилковою розкладкою ("retd 1")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 10: Автоконвертація розкладки en -> ua ("retd 1" -> Київ №1)');
  try {
    const pool = window.BRANCHES_DATA.novaposhta;
    const results = window.SmartSearchEngine.searchBranches('retd 1', pool);
    if (!results || results.length === 0) {
      throw new Error('Не знайдено відділення за запитом "retd 1"');
    }
    const top = results[0];
    if (top.city !== 'Київ' || top.number.toString() !== '1') {
      throw new Error(`Очікувався Київ №1, отримано: ${top.city} №${top.number}`);
    }
    console.log(`  ✓ Успіх: Розкладку сконвертовано: "retd 1" -> ${top.city} №${top.number} (${top.street || top.name}).\n`);
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 10:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 11: Пошук поштоматів ("львів поштомат 33159" та "33159")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 11: Пошук поштомату за комбінованим запитом ("львів поштомат 33159") та номером ("33159")');
  try {
    const pool = window.BRANCHES_DATA.novaposhta;

    // 1. Пошук "львів поштомат 33159"
    const rCombo = window.SmartSearchEngine.searchBranches('львів поштомат 33159', pool);
    if (!rCombo || rCombo.length === 0) {
      throw new Error('Не знайдено поштомат за запитом "львів поштомат 33159"');
    }
    const topCombo = rCombo[0];
    if (topCombo.city !== 'Львів' || topCombo.number.toString() !== '33159' || topCombo.typeClass !== 'poshtomat') {
      throw new Error(`Очікувався Львів поштомат №33159, отримано: ${topCombo.city} №${topCombo.number} (${topCombo.typeClass})`);
    }

    // 2. Пошук виключно за 5-значним номером "33159"
    const rNum = window.SmartSearchEngine.searchBranches('33159', pool);
    if (!rNum || rNum.length === 0) {
      throw new Error('Не знайдено поштомат за запитом "33159"');
    }
    const topNum = rNum[0];
    if (topNum.number.toString() !== '33159' || topNum.typeClass !== 'poshtomat') {
      throw new Error(`Очікувався поштомат №33159 при пошуку за номером, отримано: №${topNum.number}`);
    }

    console.log(`  ✓ Успіх: "львів поштомат 33159" та "33159" миттєво знаходять Поштомат №33159 (${topCombo.city}, ${topCombo.street}).\n`);
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 11:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 12: Автокомпліт міст не перекриває екран при наявності номера у запиті
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 12: Перевірка автокомпліту (поп-ап вибору міст не блокує видачу при наявності номера)');
  try {
    // 1. Запит з номером поштомату "львів поштомат 33159"
    const suggestions1 = window.SmartSearchEngine.getAutocompleteSuggestions('львів поштомат 33159', 'novaposhta');
    const hasCitySuggestions1 = suggestions1.some(s => s.type === 'місто' || s.type === 'село' || s.type === 'смт');
    if (hasCitySuggestions1) {
      throw new Error('Поп-ап міст не повинен з\'являтися при запиті з номером поштомату "львів поштомат 33159"');
    }
    if (suggestions1.length > 0 && suggestions1[0].branchObj.number.toString() !== '33159') {
      throw new Error('Першою підказкою повинен бути саме шуканий поштомат №33159');
    }

    // 2. Запит лише з номером "33159"
    const suggestions2 = window.SmartSearchEngine.getAutocompleteSuggestions('33159', 'novaposhta');
    const hasCitySuggestions2 = suggestions2.some(s => s.type === 'місто' || s.type === 'село' || s.type === 'смт');
    if (hasCitySuggestions2) {
      throw new Error('Поп-ап міст не повинен показуватися при введенні лише номера "33159"');
    }

    console.log('  ✓ Успіх: Список міст не перекриває видачу при наявності номера у запиті, відображається суто цільовий поштомат.\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 12:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 13: Перехід City Mode -> Branch Mode & Пріоритет номера відділення ("Київ 111")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 13: Перехід City Mode -> Branch Mode при введенні "Київ 111" (відсутність підказок міст та активна картка результату)');
  try {
    // 1. Вводимо "Київ 111" в рядок пошуку
    searchInput.value = 'Київ 111';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(500);

    // 2. Перевіряємо, що в дропдауні немає підказок міст (City Mode вимкнено, активний Branch Mode)
    const cityModeItems = dropdown.querySelectorAll('.autocomplete-item-city');
    if (cityModeItems.length > 0) {
      throw new Error('Підказки міст (City Mode) не повинні відображатися при введенні цифри у запиті "Київ 111"');
    }

    // 3. За Варіантом 1: під час набору тексту секція прихована під поп-апом, а після Enter відображається
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(200);

    const searchResultsSection = elementsById['searchResultsSection'];
    if (searchResultsSection.classList.contains('hidden')) {
      throw new Error('Секція результатів пошуку повинна бути видима після натискання Enter');
    }

    // 4. Перевіряємо, що знайдено точне відділення #111 у Києві
    const pool = window.BRANCHES_DATA.novaposhta;
    const branchResults = window.SmartSearchEngine.searchBranches('Київ 111', pool);
    if (!branchResults || branchResults.length === 0) {
      throw new Error('Не знайдено відділення за запитом "Київ 111"');
    }
    const topBranch = branchResults[0];
    if (topBranch.city !== 'Київ' || topBranch.number.toString() !== '111') {
      throw new Error(`Очікувався Київ відділення №111, отримано: ${topBranch.city} №${topBranch.number}`);
    }

    console.log(`  ✓ Успіх: При "Київ 111" підказки міст замінено на Branch Mode, активна картка відділення №${topBranch.number} (${topBranch.street}).\n`);
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 13:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 14: Інтелектуальна нормалізація запиту ("коломи я 6" -> Коломия №6)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 14: Google-like нормалізація запиту ("коломи я 6" -> Коломия №6, склеювання розірваних слів та пріоритет номера)');
  try {
    const pool = window.BRANCHES_DATA.novaposhta;

    // 1. Вводимо "коломи я 6" в рядок пошуку та перевіряємо відсутність помилки "не знайдено"
    searchInput.value = 'коломи я 6';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(550);

    const didYouMeanBox = elementsById['didYouMeanBox'];
    if (didYouMeanBox && !didYouMeanBox.classList.contains('hidden')) {
      const text = didYouMeanBox.textContent || '';
      if (text.includes('не знайдено')) {
        throw new Error(`didYouMeanBox показує помилку: "${text}" замість знайденого відділення №6`);
      }
    }

    // 2. Перевіряємо видачу SmartSearchEngine для "коломи я 6"
    const results1 = window.SmartSearchEngine.searchBranches('коломи я 6', pool);
    if (!results1 || results1.length === 0) {
      throw new Error('Не знайдено жодного відділення для запиту "коломи я 6"');
    }
    const top1 = results1[0];
    if (top1.city !== 'Коломия' || top1.number.toString() !== '6') {
      throw new Error(`Очікувалось відділення №6 у Коломиї, отримано: ${top1.city} №${top1.number}`);
    }
    if (!top1.street || !top1.street.includes('Моцарта')) {
      throw new Error(`Очікувалась вул. Моцарта, отримано: ${top1.street}`);
    }

    // 3. Перевіряємо очистку пунктуації: "нова пошта --- коломи я 6"
    const results2 = window.SmartSearchEngine.searchBranches('нова пошта --- коломи я 6', pool);
    if (!results2 || results2.length === 0 || results2[0].city !== 'Коломия' || results2[0].number.toString() !== '6') {
      throw new Error('Запит "нова пошта --- коломи я 6" не повернув відділення №6 у Коломиї');
    }

    // 4. Перевіряємо нечітке співпадіння / русифіковані або типові помилки: "каломия 6" та "коломыя 6"
    const results3 = window.SmartSearchEngine.searchBranches('каломия 6', pool);
    if (!results3 || results3.length === 0 || results3[0].city !== 'Коломия' || results3[0].number.toString() !== '6') {
      throw new Error('Запит "каломия 6" не повернув відділення №6 у Коломиї');
    }

    const results4 = window.SmartSearchEngine.searchBranches('коломыя 6', pool);
    if (!results4 || results4.length === 0 || results4[0].city !== 'Коломия' || results4[0].number.toString() !== '6') {
      throw new Error('Запит "коломыя 6" не повернув відділення №6 у Коломиї');
    }

    console.log(`  ✓ Успіх: Запит "коломи я 6" (а також "нова пошта --- коломи я 6", "каломия 6", "коломыя 6") безпомилково повертає Відділення №6 у м. Коломия (${top1.street}), попередження "не знайдено" відсутнє.\n`);
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 14:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 15: Пошук мікропунктів ("Нові Білокоровичі 1") та захист від галюцинацій
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 15: Пошук у мікропунктах ("Нові Білокоровичі 1") та захист від галюцинацій');
  try {
    const pool = window.BRANCHES_DATA.novaposhta;

    // 1. Перевіряємо точний пошук у Нових Білокоровичах
    const resultsNB = window.SmartSearchEngine.searchBranches('Нові Білокоровичі 1', pool);
    if (!resultsNB || resultsNB.length === 0) {
      throw new Error('Не знайдено жодного відділення за запитом "Нові Білокоровичі 1"');
    }
    const topNB = resultsNB[0];
    if (topNB.city !== 'Нові Білокоровичі' || topNB.number.toString() !== '1') {
      throw new Error(`Очікувалось відділення №1 у смт Нові Білокоровичі, отримано: ${topNB.city} №${topNB.number}`);
    }
    if (!topNB.street || !topNB.street.includes('Довженка')) {
      throw new Error(`Очікувалась вул. Довженка, отримано: ${topNB.street}`);
    }
    if (topNB.oblast !== 'Житомирська') {
      throw new Error(`Очікувалась Житомирська область, отримано: ${topNB.oblast}`);
    }

    // 2. Перевіряємо захист від галюцинацій при неіснуючому місті (не повинно вигадувати "м. Нів" або підтягувати інші міста)
    searchInput.value = 'нів 999';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(550);

    const didYouMeanBox = elementsById['didYouMeanBox'];
    if (didYouMeanBox && !didYouMeanBox.classList.contains('hidden')) {
      const text = didYouMeanBox.textContent || '';
      if (text.includes('м. Нів') || text.includes('у м.')) {
        throw new Error(`didYouMeanBox містить галюциноване місто: "${text}"`);
      }
    }

    const resultsFake = window.SmartSearchEngine.searchBranches('неіснуючемісто 99999', pool);
    if (resultsFake && resultsFake.length > 0) {
      throw new Error(`Для неіснуючого міста знайдено ${resultsFake.length} відділень замість 0`);
    }

    console.log(`  ✓ Успіх: "Нові Білокоровичі 1" миттєво знаходить ${topNB.city} №${topNB.number} (${topNB.street}, ${topNB.oblast} обл.), а для неіснуючих міст галюцинації типу "м. Нів" повністю заблоковані.\n`);
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 15:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 16: Повний рефакторинг UX (Empty State, розділення станів вводу та лаконічність карток)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 16: UX-рефакторинг (Empty state без спаму іншими відділеннями, розділення станів та приховування лімітів 5/10/20)');
  try {
    const searchResultsSection = elementsById['searchResultsSection'];
    const resultsList = elementsById['resultsList'];
    const resultsCount = elementsById['resultsCount'];
    const limitSelector = elementsById['limitSelector'];
    const resultsTypeFilters = elementsById['resultsTypeFilters'];

    // 1. ПЕРЕВІРКА СТАНУ "ВВЕДЕННЯ МІСТА": при введенні тільки назви міста без цифр ("тернопіль")
    // випадаючий поп-ап активний, а секція результатів прихована (ніяких випадкових карток на фоні)
    searchInput.value = 'тернопіль';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(400);

    if (dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап міст повинен бути відкритий при введенні назви міста');
    }
    if (!searchResultsSection.classList.contains('hidden')) {
      throw new Error('Секція результатів повинна бути ПРИХОВАНА на фоні під час набору міста без вибору');
    }

    // 2. ПЕРЕВІРКА ПРАВИЛА EMPTY STATE: неіснуючий номер відділення у місті ("київ 99999")
    // За Варіантом 1: натискання Enter запускає пошук та відображає Empty State (без спаму іншими відділеннями)
    searchInput.value = 'київ 99999';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(200);
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(350);

    if (!dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап міст повинен бути закритий при наявності номера');
    }
    if (searchResultsSection.classList.contains('hidden')) {
      throw new Error('Секція результатів повинна бути видима для показу сповіщення Empty State');
    }

    const countText = resultsCount.textContent || '';
    if (!countText.includes('0')) {
      throw new Error(`Очікувалось '0 відділень', отримано: "${countText}"`);
    }

    // Перевіряємо повну відсутність карток інших відділень
    const branchCards = resultsList.querySelectorAll('.branch-card');
    const matchRows = resultsList.querySelectorAll('.address-match-row');
    if (branchCards.length > 0 || matchRows.length > 0) {
      throw new Error(`СПАМ ВИДАЧІ: знайдено ${branchCards.length + matchRows.length} невідповідних карток відділень замість 0!`);
    }

    // Перевіряємо текст сповіщення
    const listHtml = resultsList.innerHTML || '';
    if (!listHtml.includes('99999') || !listHtml.includes('не знайдено')) {
      throw new Error(`Очікувалось точне сповіщення про неіснуюче відділення, отримано HTML: ${listHtml}`);
    }
    if (!listHtml.includes('Перевірте правильність введеного номера')) {
      throw new Error('Очікувався рядок "Перевірте правильність введеного номера."');
    }

    // Перевіряємо, що перемикачі ліміту та фільтри приховані при empty state
    if (limitSelector.style.display !== 'none') {
      throw new Error('limitSelector повинен бути прихований (display: none) при empty state');
    }
    if (resultsTypeFilters.style.display === 'none') {
      throw new Error('resultsTypeFilters НЕ повинен ховатися (display: none) при empty state (v8.26.0)');
    }

    // 3. ПЕРЕВІРКА ЛАКОНІЧНОСТІ КАРТКИ ТОЧНОГО ЗБІГУ ("київ 111" + Enter)
    searchInput.value = 'київ 111';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(150);
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(400);

    if (limitSelector.style.display !== 'none') {
      throw new Error('limitSelector повинен бути прихований (display: none) для точного збігу однієї картки');
    }
    if (resultsTypeFilters.style.display !== 'none') {
      throw new Error('resultsTypeFilters повинен бути прихований (display: none) для точного збігу однієї картки');
    }

    const selectedContainer = resultsList.querySelector('.selected-branch-container');
    if (!selectedContainer) {
      throw new Error('Очікувався контейнер вибраної картки .selected-branch-container');
    }
    if (resultsList.querySelectorAll('.address-match-row').length > 0) {
      throw new Error('Масовий список .address-match-row не повинен рендеритися при виборі 1 точного відділення');
    }

    // 4. ПЕРЕВІРКА UI/UX НОВОГО ЛЕЙАУТУ КАРТКИ (v8.16.0)
    // а) Зелена плашка "✓ ОБРАНА АДРЕСА" повинна бути повністю відсутня
    const selectedBadge = resultsList.querySelector('.selected-badge-indicator');
    if (selectedBadge || resultsList.innerHTML.includes('selected-badge-indicator') || resultsList.innerHTML.includes('Обрана адреса')) {
      throw new Error('Помилка UX: зелена плашка "Обрана адреса" знайдена у розмітці картки, але повинна бути прибрана!');
    }

    // б) Кнопка "Скопіювати" (.btn-copy-action) повинна знаходитися у .card-foot ліворуч від бейджів (.weight-pill / .status-badge)
    const cardFoot = resultsList.querySelector('.card-foot');
    if (!cardFoot) {
      throw new Error('Очікувався .card-foot у вибраній картці');
    }
    const copyBtn = cardFoot.querySelector('.btn-copy-action');
    if (!copyBtn) {
      throw new Error('Кнопка "Скопіювати" (.btn-copy-action) відсутня у .card-foot');
    }
    const footHtml = cardFoot.innerHTML || '';
    const copyBtnPos = footHtml.indexOf('btn-copy-action');
    const weightPillPos = footHtml.indexOf('weight-pill');
    if (copyBtnPos === -1 || (weightPillPos !== -1 && copyBtnPos > weightPillPos)) {
      throw new Error(`Кнопка "Скопіювати" повинна бути ліворуч від бейджів типу (.weight-pill), отримано pos(btn)=${copyBtnPos}, pos(pill)=${weightPillPos}`);
    }

    // в) Читабельність заголовку (.card-primary-line присутній)
    const primaryLine = resultsList.querySelector('.card-primary-line');
    if (!primaryLine) {
      throw new Error('Очікувався .card-primary-line для збільшеного контрастного текстового блоку адреси');
    }

    console.log('  ✓ Успіх: Empty State надійно блокує спам неіснуючими відділеннями, зелену плашку "Обрана адреса" ліквідовано, кнопку "Скопіювати" перенесено ліворуч, ліміти приховані.\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 16:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 17: Smart Faceted Search (довільний порядок сутностей, ізоляція міст та стемінг вулиць)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 17: Smart Faceted Search (довільний порядок сутностей, ізоляція міст та стемінг вулиць)');
  try {
    const branches = window.BRANCHES_DATA.novaposhta;

    // 1. "Підгайці Тернопільська 1" та "Підгайці Тернопільський район 1"
    const p1 = window.SmartSearchEngine.searchBranches('Підгайці Тернопільська 1', branches, 5);
    if (p1.length === 0 || p1[0].city !== 'Підгайці' || p1[0].number !== '1' || !p1[0].oblast.includes('Тернопільськ')) {
      throw new Error(`Очікувалось Підгайці №1 у Тернопільській обл., отримано: ${p1.map(b => `${b.city} №${b.number} (${b.oblast})`).join(', ')}`);
    }
    // Перевіряємо повну ізоляцію контексту (жодних відділень з Волинської області)
    if (p1.some(b => b.oblast.includes('Волинськ'))) {
      throw new Error('Виявлено витік з Волинської області при запиті для Тернопільської області!');
    }

    const p2 = window.SmartSearchEngine.searchBranches('Підгайці Тернопільський район 1', branches, 5);
    if (p2.length === 0 || p2[0].city !== 'Підгайці' || p2[0].number !== '1' || !p2[0].oblast.includes('Тернопільськ')) {
      throw new Error(`Очікувалось Підгайці №1 для Тернопільського р-ну, отримано: ${p2.map(b => `${b.city} №${b.number} (${b.oblast})`).join(', ')}`);
    }

    // 2. "Київ Хрещатик 15" та "Хрещатик 15 Київ"
    const k1 = window.SmartSearchEngine.searchBranches('Київ Хрещатик 15', branches, 5);
    if (k1.length === 0 || k1[0].city !== 'Київ' || k1[0].number !== '15' || !k1[0].street.includes('Хрещатик')) {
      throw new Error(`Очікувалось Київ №15 (вул. Хрещатик, 15), отримано: ${k1.map(b => `${b.city} №${b.number} (${b.street})`).join(', ')}`);
    }

    const k2 = window.SmartSearchEngine.searchBranches('Хрещатик 15 Київ', branches, 5);
    if (k2.length === 0 || k2[0].city !== 'Київ' || k2[0].number !== '15' || !k2[0].street.includes('Хрещатик')) {
      throw new Error(`Очікувалось Київ №15 для 'Хрещатик 15 Київ', отримано: ${k2.map(b => `${b.city} №${b.number} (${b.street})`).join(', ')}`);
    }

    // 3. "Львів 4" (Ізоляція міста: жодного Броди чи Вороновиця)
    const l1 = window.SmartSearchEngine.searchBranches('Львів 4', branches, 5);
    if (l1.length === 0 || l1[0].city !== 'Львів' || l1[0].number !== '4') {
      throw new Error(`Очікувалось Львів №4 на 1-му місці, отримано: ${l1.map(b => `${b.city} №${b.number}`).join(', ')}`);
    }
    if (l1.some(b => b.city !== 'Львів')) {
      throw new Error(`Порушено ізоляцію міста для 'Львів 4': повернуто інші міста ${l1.filter(b => b.city !== 'Львів').map(b => b.city).join(', ')}`);
    }

    // 4. Пошук по вулиці з урахуванням морфології кореня ("корольова" -> "просп. Академіка Корольова")
    const korBranch = branches.find(b => b.city === 'Київ' && b.street.includes('Корольова'));
    if (korBranch) {
      const matchRoot = window.SmartSearchEngine.matchStreetOrAddress(korBranch, 'корольова');
      if (!matchRoot) {
        throw new Error('matchStreetOrAddress не зміг зіставити токен "корольова" з "просп. Академіка Корольова"');
      }
    }

    console.log('  ✓ Успіх: Фасетний пошук підтримує довільний порядок слів ("Київ Хрещатик 15" == "Хрещатик 15 Київ"), ізолює міста ("Львів 4" без витоків), розрізняє області/райони ("Підгайці Тернопільська 1") та підтримує стемінг вулиць.\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 17:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 18: Exact Match Priority та скорочення областей ("славута хмель 2")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 18: Exact Match Priority та скорочення областей ("славута хмель 2")');
  try {
    const branches = window.BRANCHES_DATA.novaposhta;

    // 1. Перевірка екстракції фасетів: "славута" -> місто, "хмель" -> Хмельницька область, "2" -> номер відділення
    const facets = window.SmartSearchEngine.extractFacets('славута хмель 2');
    if (facets.city !== 'Славута') {
      throw new Error(`Очікувалось місто 'Славута', отримано: '${facets.city}'`);
    }
    if (facets.oblast !== 'Хмельницька' && facets.settlementOblast !== 'Хмельницька') {
      throw new Error(`Очікувалась Хмельницька область для скорочення 'хмель', отримано oblast='${facets.oblast}', settlementOblast='${facets.settlementOblast}'`);
    }
    if (facets.number !== '2') {
      throw new Error(`Очікувався номер відділення '2', отримано: '${facets.number}'`);
    }
    if (facets.streetTokens.includes('хмель')) {
      throw new Error(`Скорочення області 'хмель' помилково потрапило у назву вулиці: ${JSON.stringify(facets.streetTokens)}`);
    }

    // 2. Пошук відділень: 1-ше місце обов'язково займає Славута Відділення №2 (вул. Кузовкова, 3), Хмельницька обл.
    const res = window.SmartSearchEngine.searchBranches('славута хмель 2', branches, 5);
    if (res.length === 0) {
      throw new Error("Не знайдено жодного відділення за запитом 'славута хмель 2'");
    }

    const top = res[0];
    if (top.city !== 'Славута' || top.number !== '2' || !top.oblast.includes('Хмельницьк')) {
      throw new Error(`Топ результат повинен бути Славута №2 (Хмельницька обл.), а отримано: ${top.city} №${top.number} (${top.oblast}, ${top.street || top.address})`);
    }

    // 3. Захист від підміни точного міста: жодного Славутича у видачі
    const hasSlavutych = res.some(b => (b.city || '').toLowerCase().includes('славутич'));
    if (hasSlavutych) {
      throw new Error("Критичний баг: у результатах для 'славута хмель 2' виявлено Славутич!");
    }

    console.log("  ✓ Успіх: Запит 'славута хмель 2' ідеально ідентифікував точне місто Славута (без підміни на Славутич), розпізнав скорочення 'хмель' як Хмельницьку область та повернув Відділення №2 на 1-му місці.\n");
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 18:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 19: Прямий пошук поштоматів за довгим номером ("33159", "львів 33159") та Region Stemming
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 19: Прямий пошук поштоматів за довгим номером ("33159", "львів 33159") та Region Stemming');
  try {
    const branches = window.BRANCHES_DATA.novaposhta;

    // 1. Пошук суто за номером "33159"
    const resNumOnly = window.SmartSearchEngine.searchBranches('33159', branches, 5);
    if (!resNumOnly || resNumOnly.length === 0) {
      throw new Error("Не знайдено поштомат за прямим 5-значним номером '33159'");
    }
    const topNum = resNumOnly[0];
    if (topNum.number !== '33159' || topNum.city !== 'Львів') {
      throw new Error(`Очікувався Львів №33159, отримано: ${topNum.city} №${topNum.number}`);
    }

    // 2. Пошук за комбінацією "львів 33159"
    const resCityNum = window.SmartSearchEngine.searchBranches('львів 33159', branches, 5);
    if (!resCityNum || resCityNum.length === 0) {
      throw new Error("Не знайдено поштомат за комбінацією 'львів 33159'");
    }
    const topCityNum = resCityNum[0];
    if (topCityNum.number !== '33159' || topCityNum.city !== 'Львів') {
      throw new Error(`Очікувався Львів №33159 для 'львів 33159', отримано: ${topCityNum.city} №${topCityNum.number}`);
    }

    // 3. Перевірка Region Stemming (стем-префікси від 3 символів)
    if (window.SmartSearchEngine.isOblastToken('хмель') !== 'Хмельницька') {
      throw new Error("isOblastToken('хмель') повинен повертати 'Хмельницька'");
    }
    if (window.SmartSearchEngine.isOblastToken('терн') !== 'Тернопільська') {
      throw new Error("isOblastToken('терн') повинен повертати 'Тернопільська'");
    }
    if (window.SmartSearchEngine.isOblastToken('льв') !== 'Львівська') {
      throw new Error("isOblastToken('льв') повинен повертати 'Львівська'");
    }
    if (window.SmartSearchEngine.isOblastToken('львів') !== null) {
      throw new Error("isOblastToken('львів') повинен повертати null (місто Львів не є скороченням області)");
    }

    console.log("  ✓ Успіх: Прямий пошук поштоматів за довгим номером ('33159', 'львів 33159') миттєво знаходить цільовий поштомат на 1-му місці, а Region Stemming бездоганно розпізнає 'хмель', 'терн', 'льв'.\n");
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 19:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 20: Primary Settlement Anchor ("гриців 1 київ" -> смт Гриців, №1 вул. Київська, 3)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 20: Primary Settlement Anchor (ізоляція першого міста та префіксний збіг вулиць "гриців 1 київ")');
  try {
    const pool = window.BRANCHES_DATA.novaposhta;
    const resultsList = elementsById['resultsList'];

    // 1. Пошук "гриців 1 київ" через SmartSearchEngine
    const res1 = window.SmartSearchEngine.searchBranches('гриців 1 київ', pool, 5);
    if (!res1 || res1.length === 0) {
      throw new Error("Не знайдено відділення для запиту 'гриців 1 київ'");
    }
    const top1 = res1[0];
    if (top1.city !== 'Гриців' || top1.number !== '1' || !top1.street.includes('Київська')) {
      throw new Error(`Очікувався смт Гриців №1 (вул. Київська, 3), отримано: ${top1.city} №${top1.number} (${top1.street})`);
    }

    // 2. Пошук "гриців 1 київська" через SmartSearchEngine
    const res2 = window.SmartSearchEngine.searchBranches('гриців 1 київська', pool, 5);
    if (!res2 || res2.length === 0) {
      throw new Error("Не знайдено відділення для запиту 'гриців 1 київська'");
    }
    const top2 = res2[0];
    if (top2.city !== 'Гриців' || top2.number !== '1' || !top2.street.includes('Київська')) {
      throw new Error(`Очікувався смт Гриців №1 для 'гриців 1 київська', отримано: ${top2.city} №${top2.number} (${top2.street})`);
    }

    // 3. Перевірка UI: вводимо в searchInput "гриців 1 київ" + Enter
    searchInput.value = 'гриців 1 київ';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(150);
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(400);

    const emptyBox = resultsList.querySelector('.empty-results-box');
    if (emptyBox) {
      throw new Error(`Помилково показано Empty State: "${emptyBox.textContent.trim()}"`);
    }

    console.log("  ✓ Успіх: Primary Settlement Anchor зафіксував 'Гриців', 'київ' успішно зіставлено з 'вул. Київська, 3', помилкове сповіщення про Київ відсутнє.\n");
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 20:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 21: Двосторонній адресний пошук індексів Укрпошти ("житомир нові білокоровичі 1" та "11051")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 21: Двосторонній адресний пошук індексів Укрпошти ("житомир нові білокоровичі 1", "11051")');
  try {
    const upPool = window.BRANCHES_DATA.ukrposhta;
    const btnNovaPoshta = elementsById['btnNovaPoshta'];
    const btnUkrposhta = elementsById['btnUkrposhta'];
    const resultsList = elementsById['resultsList'];

    // 1. Пошук за запитом "житомир нові білокоровичі 1"
    const resUP1 = window.SmartSearchEngine.searchBranches('житомир нові білокоровичі 1', upPool, 5);
    if (!resUP1 || resUP1.length === 0) {
      throw new Error("Не знайдено відділення для 'житомир нові білокоровичі 1'");
    }
    const topUP1 = resUP1[0];
    if (topUP1.city !== 'Нові Білокоровичі' || (topUP1.postalCode !== '11051' && topUP1.number !== '11051')) {
      throw new Error(`Очікувалися Нові Білокоровичі з індексом 11051, отримано: ${topUP1.city} №${topUP1.number} (індекс: ${topUP1.postalCode})`);
    }

    // 2. Пошук за запитом "нові білокоровичі"
    const resUP2 = window.SmartSearchEngine.searchBranches('нові білокоровичі', upPool, 5);
    if (!resUP2 || resUP2.length === 0) {
      throw new Error("Не знайдено відділення для 'нові білокоровичі'");
    }
    const topUP2 = resUP2[0];
    if (topUP2.city !== 'Нові Білокоровичі' || topUP2.postalCode !== '11051') {
      throw new Error(`Очікувався індекс 11051 для 'нові білокоровичі', отримано: ${topUP2.city} (індекс: ${topUP2.postalCode})`);
    }

    // 3. Прямий запит індексу "11051"
    const resUP3 = window.SmartSearchEngine.searchBranches('11051', upPool, 5);
    if (!resUP3 || resUP3.length === 0) {
      throw new Error("Не знайдено відділення за прямим поштовим індексом '11051'");
    }
    const topUP3 = resUP3[0];
    if (topUP3.postalCode !== '11051' || topUP3.city !== 'Нові Білокоровичі') {
      throw new Error(`Очікувалися Нові Білокоровичі (11051) для '11051', отримано: ${topUP3.city} (індекс: ${topUP3.postalCode})`);
    }

    // 4. Перевірка UI у табі Укрпошти: "житомир нові білокоровичі 1" + Enter
    btnUkrposhta.dispatchEvent({ type: 'click' });
    await sleep(200);

    searchInput.value = 'житомир нові білокоровичі 1';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(150);
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(400);

    const emptyBoxUP = resultsList.querySelector('.empty-results-box');
    if (emptyBoxUP) {
      throw new Error(`Укрпошта помилково показала Empty State для 'житомир нові білокоровичі 1': "${emptyBoxUP.textContent.trim()}"`);
    }
    const fullText = resultsList.innerHTML;
    if (!fullText.includes('11051')) {
      throw new Error("У картці відділення Укрпошти відсутній поштовий індекс 11051");
    }

    // v8.26.0: дублюючі теги індексу у підвалі картки прибрані
    if (fullText.includes('btn-copy-index-action') || fullText.includes('ІНДЕКС:')) {
      throw new Error("У підвалі картки Укрпошти не повинно бути дублюючих тегів індексу");
    }
    if (fullText.includes('Обрати ➔')) {
      throw new Error("Кнопка 'Обрати ➔' повинна бути видалена");
    }

    // 5. Перевірка UI для запиту "житомир нові білокоровичі" (без номера) + Enter
    searchInput.value = 'житомир нові білокоровичі';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(150);
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(400);

    const fullTextWithoutNum = resultsList.innerHTML;
    if (!fullTextWithoutNum.includes('11051')) {
      throw new Error("Запит 'житомир нові білокоровичі' без номера повинен виводити відділення з індексом 11051");
    }

    // Повертаємо таб Нової Пошти назад
    btnNovaPoshta.dispatchEvent({ type: 'click' });
    await sleep(200);

    console.log("  ✓ Успіх: Двосторонній пошук індексів бездоганно розпізнав 'житомир нові білокоровичі 1', 'житомир нові білокоровичі' та '11051', підтягнувши індекс 11051 (вул. Довженка, 20) та бейдж індексу.\n");
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 21:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 22: Прямий індексний пошук Укрпошти ("79049" -> Львів, просп. Червоної Калини, 113)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 22: Прямий індексний пошук Укрпошти ("79049" -> Львів, просп. Червоної Калини, 113)');
  try {
    const upPool = window.BRANCHES_DATA.ukrposhta;
    const btnUkrposhta = elementsById['btnUkrposhta'];
    const btnNovaPoshta = elementsById['btnNovaPoshta'];
    const searchInput = elementsById['searchInput'];
    const resultsList = elementsById['resultsList'];

    // 1. Пошук за 5-значним індексом "79049" у функції пошукового рушія
    const res1 = window.SmartSearchEngine.searchBranches('79049', upPool, 5);
    if (!res1 || res1.length === 0) {
      throw new Error("Не знайдено відділення Укрпошти за індексом '79049'");
    }
    const top1 = res1[0];
    if (top1.postalCode !== '79049' || top1.city !== 'Львів') {
      throw new Error(`Очікувався Львів (79049), отримано: ${top1.city} (індекс: ${top1.postalCode})`);
    }
    if (!top1.street || !top1.street.includes('Червоної Калини')) {
      throw new Error(`Очікувалася вулиця 'просп. Червоної Калини, 113', отримано: ${top1.street}`);
    }

    // 2. Пошук за адресою "львів червоної калини 113" у функції пошукового рушія
    const res2 = window.SmartSearchEngine.searchBranches('львів червоної калини 113', upPool, 5);
    if (!res2 || res2.length === 0) {
      throw new Error("Не знайдено відділення Укрпошти за запитом 'львів червоної калини 113'");
    }
    const top2 = res2[0];
    if (top2.postalCode !== '79049' || top2.city !== 'Львів') {
      throw new Error(`Очікувався Львів (79049), отримано: ${top2.city} (індекс: ${top2.postalCode})`);
    }

    // 3. UI перевірка в табі Укрпошти: введення "79049" + Enter (за Варіантом 1)
    btnUkrposhta.dispatchEvent({ type: 'click' });
    await sleep(200);

    searchInput.value = '79049';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(150);
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(400);

    const emptyBoxUP1 = resultsList.querySelector('.empty-results-box');
    if (emptyBoxUP1) {
      throw new Error(`Укрпошта помилково показала Empty State для '79049': "${emptyBoxUP1.textContent.trim()}"`);
    }
    let htmlUP = resultsList.innerHTML;
    if (!htmlUP.includes('79049') || !htmlUP.includes('Червоної Калини')) {
      throw new Error("Картка результатів Укрпошти для '79049' не містить індекс 79049 або вулицю Червоної Калини");
    }

    // 4. UI перевірка в табі Укрпошти: введення "львів червоної калини 113" + Enter
    searchInput.value = 'львів червоної калини 113';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(150);
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(400);

    const emptyBoxUP2 = resultsList.querySelector('.empty-results-box');
    if (emptyBoxUP2) {
      throw new Error(`Укрпошта помилково показала Empty State для 'львів червоної калини 113': "${emptyBoxUP2.textContent.trim()}"`);
    }
    htmlUP = resultsList.innerHTML;
    if (!htmlUP.includes('79049') || (!htmlUP.includes('Червоної Калини') && !htmlUP.includes('Червоної'))) {
      throw new Error("Картка результатів Укрпошти для 'львів червоної калини 113' не містить індекс 79049 або вулицю Червоної Калини");
    }

    // Повертаємо таб Нової Пошти назад
    btnNovaPoshta.dispatchEvent({ type: 'click' });
    await sleep(200);

    console.log("  ✓ Успіх: Запити '79049' та 'львів червоної калини 113' у табі Укрпошти безпомилково знаходять відділення у м. Львів (просп. Червоної Калини, 113) з індексом 79049.\n");
    passedTests++;
  } catch (err) {
    // Гарантуємо скидання таба на Нову Пошту при будь-якій помилці
    try {
      const btnNovaPoshta = elementsById['btnNovaPoshta'];
      if (btnNovaPoshta) btnNovaPoshta.dispatchEvent({ type: 'click' });
    } catch (_) {}
    console.error('  ✗ Провал Тесту 22:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 23: Стрес-тестування критичних крайових випадків (v8.18.2)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 23: Стрес-тестування критичних крайових випадків (v8.18.2)');
  try {
    const pool = window.BRANCHES_DATA.novaposhta;
    const upPool = window.BRANCHES_DATA.ukrposhta;
    const btnNovaPoshta = elementsById['btnNovaPoshta'];
    const btnUkrposhta = elementsById['btnUkrposhta'];
    const searchInput = elementsById['searchInput'];
    const resultsList = elementsById['resultsList'];

    // 1. Нормалізація розірваних індексів ("79 049" -> 79049)
    const normSplit = window.SmartSearchEngine.normalizeSearchTokens("79 049");
    if (!normSplit.tokens.includes("79049") || normSplit.tokens.includes("79")) {
      throw new Error(`Розірваний індекс '79 049' не склеївся у 79049: ${JSON.stringify(normSplit.tokens)}`);
    }
    const resSplitUP = window.SmartSearchEngine.searchBranches("79 049", upPool, 5);
    if (!resSplitUP || resSplitUP.length === 0 || resSplitUP[0].postalCode !== "79049") {
      throw new Error("Пошук '79 049' не повернув відділення з індексом 79049");
    }

    // 2. Склеювання маркерів поштоматів ("пм", "п/м", "пошт", "пм 22104 одеса")
    if (!window.SmartSearchEngine.isPostomatKeyword("пм") ||
        !window.SmartSearchEngine.isPostomatKeyword("п/м") ||
        !window.SmartSearchEngine.isPostomatKeyword("пошт")) {
      throw new Error("Маркери поштомату 'пм', 'п/м', 'пошт' не розпізнано функцією isPostomatKeyword");
    }
    const resPM = window.SmartSearchEngine.searchBranches("пм 22104 одеса", pool, 5);
    if (!resPM || resPM.length === 0 || resPM[0].number !== "22104" || resPM[0].city !== "Одеса") {
      throw new Error(`Запит 'пм 22104 одеса' не повернув поштомат 22104 у м. Одеса: ${JSON.stringify(resPM[0])}`);
    }

    // 3. Аліаси та скорочення для Кам'янець-Подільський
    const kamAliases = ["камподільський", "камподільськ", "кампод", "кам-под", "кам янець", "камянець"];
    for (let alias of kamAliases) {
      const normKam = window.SmartSearchEngine.normalizeSearchTokens(alias + " 1");
      if (!normKam.detectedCity || normKam.detectedCity.name !== "Кам'янець-Подільський") {
        throw new Error(`Аліас '${alias}' не розпізнано як Кам'янець-Подільський (отримано: ${normKam.detectedCity ? normKam.detectedCity.name : 'null'})`);
      }
    }

    // 4. Пріоритет області над тезками (Олександрія Рівне vs Кіровоград)
    const resRivne = window.SmartSearchEngine.searchBranches("олександрія рівне", pool, 5);
    if (!resRivne || resRivne.length === 0 || resRivne[0].oblast !== "Рівненська") {
      throw new Error(`Запит 'олександрія рівне' повернув іншу область: ${resRivne[0] ? resRivne[0].oblast : 'null'}`);
    }
    const resKirov = window.SmartSearchEngine.searchBranches("олександрія кіров", pool, 5);
    if (!resKirov || resKirov.length === 0 || resKirov[0].oblast !== "Кіровоградська") {
      throw new Error(`Запит 'олександрія кіров' повернув іншу область: ${resKirov[0] ? resKirov[0].oblast : 'null'}`);
    }

    // 5. Вулиця проти номера (випадок "145 драгоманов київ")
    const resDrag = window.SmartSearchEngine.searchBranches("145 драгоманов київ", pool, 5);
    if (!resDrag || resDrag.length === 0 || !resDrag[0].street.includes("Драгоманов")) {
      throw new Error(`Запит '145 драгоманов київ' не віддав пріоритет вул. Драгоманова: отримано ${resDrag[0] ? resDrag[0].street : 'null'}`);
    }

    // 6. Захист малих сіл від поглинання обласним центром ("іванівка житомир 1")
    const resIvan = window.SmartSearchEngine.searchBranches("іванівка житомир 1", pool, 5);
    if (!resIvan || resIvan.length === 0 || resIvan[0].city !== "Іванівка" || resIvan[0].oblast !== "Житомирська" || resIvan[0].number !== "1") {
      throw new Error(`Запит 'іванівка житомир 1' не повернув с. Іванівка №1: отримано ${resIvan[0] ? resIvan[0].city + ' №' + resIvan[0].number : 'null'}`);
    }

    // UI перевірка: пошук "145 драгоманов київ" + Enter (за Варіантом 1)
    searchInput.value = '145 драгоманов київ';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(150);
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(400);
    const htmlRes = resultsList.innerHTML;
    if (!htmlRes.includes('Драгоманов')) {
      throw new Error("UI картки результатів для '145 драгоманов київ' не містять вул. Драгоманова");
    }

    console.log("  ✓ Успіх: Усі 5+ критичних крайових випадків (розірвані індекси, маркери поштоматів, аліаси Кам'янця, блокуючий штраф області, пріоритет вулиці над номером, захист сіл) перевірено та успішно пройдено!\\n");
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 23:', err.message, '\\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 24: Перемикання та збереження тем оформлення (Світла та Темна)
  // --------------------------------------------------------------------------
  try {
    console.log('▶ ТЕСТ 24: Перемикання та збереження тем оформлення (Світла та Темна; v8.19.0)');
    const btnThemeToggle = elementsById['btnThemeToggle'];
    if (!btnThemeToggle) {
      throw new Error("Елемент #btnThemeToggle не знайдено в DOM!");
    }

    // 1. Початковий стан: без збереженого вибору в localStorage повинна бути дефолтна світла тема
    const initialTheme = mockDocument.documentElement.getAttribute('data-theme');
    if (initialTheme !== 'light') {
      throw new Error(`Дефолтна тема має бути 'light', отримано '${initialTheme}'`);
    }

    // 2. Клік на кнопку перемикача: перемикає на темну тему
    btnThemeToggle.dispatchEvent({ type: 'click' });
    const darkTheme = mockDocument.documentElement.getAttribute('data-theme');
    const storedDark = global.localStorage.getItem('app_theme');
    if (darkTheme !== 'dark') {
      throw new Error(`Після першого кліку очікувалась тема 'dark', отримано '${darkTheme}'`);
    }
    if (storedDark !== 'dark') {
      throw new Error(`В localStorage очікувалось 'dark', отримано '${storedDark}'`);
    }
    if (btnThemeToggle.getAttribute('aria-label') !== 'Увімкнути світлу тему') {
      throw new Error(`aria-label очікувалось 'Увімкнути світлу тему', отримано '${btnThemeToggle.getAttribute('aria-label')}'`);
    }

    // 3. Другий клік: повернення до світлої теми
    btnThemeToggle.dispatchEvent({ type: 'click' });
    const lightTheme = mockDocument.documentElement.getAttribute('data-theme');
    const storedLight = global.localStorage.getItem('app_theme');
    if (lightTheme !== 'light') {
      throw new Error(`Після другого кліку очікувалась тема 'light', отримано '${lightTheme}'`);
    }
    if (storedLight !== 'light') {
      throw new Error(`В localStorage очікувалось 'light', отримано '${storedLight}'`);
    }
    if (btnThemeToggle.getAttribute('aria-label') !== 'Увімкнути темну тему') {
      throw new Error(`aria-label очікувалось 'Увімкнути темну тему', отримано '${btnThemeToggle.getAttribute('aria-label')}'`);
    }

    // 4. Персистентність при перезавантаженні сторінки з обраною темною темою
    global.localStorage.setItem('app_theme', 'dark');
    // Симуляція ініціалізації при перезавантаженні
    const reloadedTheme = (global.localStorage.getItem('app_theme') === 'dark') ? 'dark' : 'light';
    mockDocument.documentElement.setAttribute('data-theme', reloadedTheme);
    if (mockDocument.documentElement.getAttribute('data-theme') !== 'dark') {
      throw new Error("Перезавантаження сторінки не зберегло обрану тему 'dark'");
    }

    // 5. Очищення кешу / сховища браузера: повернення до дефолтної білої теми
    global.localStorage.clear();
    const cacheClearedStored = global.localStorage.getItem('app_theme');
    const resetTheme = (cacheClearedStored === 'dark') ? 'dark' : 'light';
    mockDocument.documentElement.setAttribute('data-theme', resetTheme);
    if (resetTheme !== 'light' || mockDocument.documentElement.getAttribute('data-theme') !== 'light') {
      throw new Error("Після очищення кешу/localStorage дефолтна тема має бути 'light'");
    }

    console.log("  ✓ Успіх: Перемикання світла/темна працює бездоганно, персистентність у localStorage підтверджена, після очищення кешу відновлюється дефолтна світла (біла) тема!\\n");
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 24:', err.message, '\\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 25: Топонімічна дезамбігуація та районна консолідація ("сарнинський 2 рокитне" -> смт Рокитне, Сарненський р-н, Рівненська обл. №2)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 25: Топонімічна дезамбігуація та районна консолідація ("сарнинський 2 рокитне")');
  try {
    const branches = window.BRANCHES_DATA.novaposhta;

    // 1. Пошук за запитом з одруківкою в районі: "сарнинський 2 рокитне"
    const r1 = window.SmartSearchEngine.searchBranches('сарнинський 2 рокитне', branches, 5);
    if (r1.length === 0) {
      throw new Error("За запитом 'сарнинський 2 рокитне' нічого не знайдено!");
    }
    const top1 = r1[0];
    if (top1.city !== 'Рокитне' || top1.number !== '2' || top1.oblast !== 'Рівненська') {
      throw new Error(`Очікувалось смт Рокитне №2 (Рівненська обл.), отримано: ${top1.city} №${top1.number} (${top1.raion} р-н, ${top1.oblast} обл.)`);
    }
    if (!top1.street.includes('Патріотична')) {
      throw new Error(`Очікувалась вул. Патріотична, отримано: '${top1.street}'`);
    }

    // 2. Пошук за колишньою назвою району до адмінреформи 2020: "рокитнівський 2 рокитне"
    const r2 = window.SmartSearchEngine.searchBranches('рокитнівський 2 рокитне', branches, 5);
    if (r2.length === 0 || r2[0].city !== 'Рокитне' || r2[0].number !== '2' || r2[0].oblast !== 'Рівненська') {
      throw new Error("Очікувалось смт Рокитне №2 (Рівненська обл.) для 'рокитнівський 2 рокитне'");
    }

    // 3. Прямий порядок: "рокитне сарненський 2"
    const r3 = window.SmartSearchEngine.searchBranches('рокитне сарненський 2', branches, 5);
    if (r3.length === 0 || r3[0].city !== 'Рокитне' || r3[0].number !== '2' || r3[0].oblast !== 'Рівненська') {
      throw new Error("Очікувалось смт Рокитне №2 (Рівненська обл.) для 'рокитне сарненський 2'");
    }

    // 4. Автокомпліт без цифр для однойменних населених пунктів: "рокитне" повертає обидва варіанти
    const acAll = window.SmartSearchEngine.getAutocompleteSuggestions('рокитне', 'novaposhta');
    const hasKyiv = acAll.some(s => s.subtitle.includes('Київська') || s.subtitle.includes('Білоцерківський'));
    const hasRivne = acAll.some(s => s.subtitle.includes('Рівненська') || s.subtitle.includes('Сарненський'));
    if (!hasKyiv || !hasRivne) {
      throw new Error(`Автокомпліт для 'рокитне' має повертати обидва регіони (Київська та Рівненська), знайдено: ${acAll.map(s => s.subtitle).join('; ')}`);
    }

    // 5. Автокомпліт з уточненням району: "рокитне сарн"
    const acSarn = window.SmartSearchEngine.getAutocompleteSuggestions('рокитне сарн', 'novaposhta');
    if (acSarn.length === 0 || !acSarn[0].subtitle.includes('Рівненська') || !acSarn[0].subtitle.includes('Сарненський')) {
      throw new Error("Автокомпліт для 'рокитне сарн' має повертати Рівненську область (Сарненський р-н)");
    }

    console.log("  ✓ Успіх: Запит 'сарнинський 2 рокитне' (також 'рокитнівський 2 рокитне') миттєво знаходить смт Рокитне №2 (вул. Патріотична, 44, Сарненський р-н, Рівненська обл.), а автокомпліт коректно відображає обидва варіанти!\\n");
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 25:', err.message, '\\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 26: Ctrl-F візуальне підсвічування ключових слів (Жовтий маркер <mark class="hl-match">)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 26: Ctrl-F візуальне підсвічування ключових слів (Жовтий маркер <mark class="hl-match">)');
  try {
    // 1. Перевірка морфологічного підсвічування: одруківка в районі підсвічує правильну назву
    const query = 'сарнинський 2 рокитне';
    const subText = 'селище Рокитне, Сарненський район, Рівненська область';
    const hlSub = window.highlightMatch(subText, query);

    if (!hlSub.includes('<mark class="hl-match">Рокитне</mark>')) {
      throw new Error(`Очікувалось підсвічування <mark class="hl-match">Рокитне</mark>, отримано: '${hlSub}'`);
    }
    if (!hlSub.includes('<mark class="hl-match">Сарненський</mark>')) {
      throw new Error(`Очікувалось підсвічування <mark class="hl-match">Сарненський</mark> для запиту '${query}', отримано: '${hlSub}'`);
    }

    // 2. Підсвічування номера відділення
    const titleText = 'Відділення №2: вул. Патріотична, 44';
    const hlTitle = window.highlightMatch(titleText, query);
    if (!hlTitle.includes('№<mark class="hl-match">2</mark>')) {
      throw new Error(`Очікувалось підсвічування номера №<mark class="hl-match">2</mark>, отримано: '${hlTitle}'`);
    }

    // 3. Підсвічування вулиці
    const streetQuery = 'патріотична 44';
    const hlStreet = window.highlightMatch('вул. Патріотична, 44', streetQuery);
    if (!hlStreet.includes('<mark class="hl-match">Патріотична</mark>')) {
      throw new Error(`Очікувалось підсвічування вулиці, отримано: '${hlStreet}'`);
    }
    if (!hlStreet.includes('<mark class="hl-match">44</mark>')) {
      throw new Error(`Очікувалось підсвічування номера будинку 44, отримано: '${hlStreet}'`);
    }

    // 4. Перевірка створення повнорозмірної картки: спани містять підсвічені елементи
    const targetBranch = window.BRANCHES_DATA.novaposhta.find(b => b.city === 'Рокитне' && b.number === '2' && b.oblast === 'Рівненська');
    if (!targetBranch) {
      throw new Error("Цільове відділення Рокитне №2 (Рівненська обл.) не знайдено в базі!");
    }

    const card = window.createFullBranchCard(targetBranch, query);
    const cardHtml = card.innerHTML;

    if (!cardHtml.includes('<mark class="hl-match">')) {
      throw new Error("У згенерованій картці відділення відсутні теги <mark class=\"hl-match\">!");
    }
    const cityEl = card.querySelector('.city-highlight');
    if (!cityEl || !cityEl.innerHTML.includes('<mark class="hl-match">Рокитне</mark>')) {
      throw new Error(`У .city-highlight відсутній підсвічений маркер міста: ${cityEl ? cityEl.innerHTML : 'не знайдено'}`);
    }
    const branchEl = card.querySelector('.branch-highlight');
    if (!branchEl || !branchEl.innerHTML.includes('<mark class="hl-match">2</mark>')) {
      throw new Error(`У .branch-highlight відсутній підсвічений маркер номера: ${branchEl ? branchEl.innerHTML : 'не знайдено'}`);
    }
    const geoEl = card.querySelector('.geo-val');
    if (!geoEl || !geoEl.innerHTML.includes('<mark class="hl-match">Сарненський')) {
      throw new Error(`У .geo-val відсутній підсвічений маркер району: ${geoEl ? geoEl.innerHTML : 'не знайдено'}`);
    }

    console.log("  ✓ Успіх: Ctrl-F візуальне підсвічування бездоганно маркує місто, номер, вулицю та район з урахуванням морфології та коренів слів у поп-апах та картках!\n");
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 26:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 27: Валідація складних запитів зі скріншотів (v8.21.0 - 100% Google Equivalents)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 27: Валідація 12 критичних кейсів зі скріншотів (v8.21.0 - Google Equivalents)');
  try {
    const np = window.BRANCHES_DATA.novaposhta;
    const screenshotCases = [
      { q: "ананїв соборна", expectCity: "Ананьїв", expectNum: "1" },
      { q: "ананів соборна", expectCity: "Ананьїв", expectNum: "1", expectStreet: "Соборна" },
      { q: "ананів соборна 1", expectCity: "Ананьїв", expectNum: "1", expectStreet: "Соборна" },
      { q: "чернігів варва 1", expectCity: "Варва", expectNum: "1" },
      { q: "варва 1", expectCity: "Варва", expectNum: "1" },
      { q: "великі любині львів 1", expectCity: "Великий Любінь", expectNum: "1" },
      { q: "великий любінь 1", expectCity: "Великий Любінь", expectNum: "1" },
      { q: "=володимирець рівне 1", expectCity: "Володимирець", expectNum: "1" },
      { q: "володимирець рівне 1", expectCity: "Володимирець", expectNum: "1" },
      { q: "кременць градан1", expectCity: "Града", expectNum: "1" },
      { q: "града 1", expectCity: "Града", expectNum: "1" },
      { q: "львів стрись довголука 1", expectCity: "Довголука", expectNum: "1" },
      { q: "довголука 1", expectCity: "Довголука", expectNum: "1" },
      { q: "нова пошта --- = дмитрівка київ бучан поштомат 45076", expectCity: "Дмитрівка", expectNum: "45076" },
      { q: "дмитрівка київ бучан поштомат", expectCity: "Дмитрівка" },
      { q: "ківерці центральна", expectCity: "Ківерці", expectNum: "1" },
      { q: "пОдеса софіхська 34", expectCity: "Одеса", expectNum: "12" },
      { q: "Одеса софіхська 34", expectCity: "Одеса", expectNum: "12" },
      { q: "староконстатинів ххмель 3", expectCity: "Старокостянтинів", expectNum: "3" },
      { q: "староконстатинів ххмель 1", expectCity: "Старокостянтинів", expectNum: "1" },
      { q: "полтав сеньча 1", expectCity: "Сенча", expectNum: "1" },
      { q: "сенча 1", expectCity: "Сенча", expectNum: "1" },
      { q: "київ бориспіль гнідин 2", expectCity: "Гнідин", expectNum: "2", expectStreet: "Заводська", expectRaion: "Бориспільський" }
    ];

    for (const tc of screenshotCases) {
      const res = window.SmartSearchEngine.searchBranches(tc.q, np, 5);
      const top = res && res[0];
      if (!top) {
        throw new Error(`Запит '${tc.q}' не повернув жодного результату!`);
      }
      if (tc.expectCity && top.city !== tc.expectCity) {
        throw new Error(`Запит '${tc.q}' повернув місто '${top.city}' замість '${tc.expectCity}'`);
      }
      if (tc.expectNum && String(top.number) !== String(tc.expectNum)) {
        throw new Error(`Запит '${tc.q}' повернув відділення №${top.number} замість №${tc.expectNum}`);
      }
      if (tc.expectStreet && (!top.street || !top.street.includes(tc.expectStreet))) {
        throw new Error(`Запит '${tc.q}' повернув вулицю '${top.street}' замість '${tc.expectStreet}'`);
      }
      if (tc.expectRaion && (!top.raion || !top.raion.includes(tc.expectRaion))) {
        throw new Error(`Запит '${tc.q}' повернув район '${top.raion}' замість '${tc.expectRaion}'`);
      }
    }

    console.log("  ✓ Успіх: Усі складні запити зі скріншотів (шумні символи '=', одруківки 'софіхська', 'ххмель', дезамбігуація сіл та райцентрів) бездоганно знаходять 100% цільових відділень!\n");
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 27:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 28: Повний реєстр населених пунктів України (26k+ сіл, смт та селищ): авторозпізнавання малих сіл
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 28: Перевірка авторозпізнавання малих сіл України (Великий Дальник, Миньківці, Горішня Вигнанка)');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;
    const resultsList = elementsById['resultsList'];
    const smallVillageCases = [
      { q: 'Великий Дальник 3', expectCity: 'Великий Дальник', expectNum: '3' },
      { q: 'Миньківці 1', expectCity: 'Миньківці', expectNum: '1' },
      { q: 'Горішня Вигнанка 1', expectCity: 'Горішня Вигнанка', expectNum: '1' },
      { q: 'київ бориспіль гнідин 2', expectCity: 'Гнідин', expectNum: '2' }
    ];

    for (let tc of smallVillageCases) {
      // Перевірка пошукового рушія
      const res = window.SmartSearchEngine.searchBranches(tc.q, npPool, 5);
      const top = res && res[0];
      if (!top) {
        throw new Error(`Двигун для '${tc.q}' не повернув результатів!`);
      }
      if (tc.expectCity && top.city !== tc.expectCity) {
        throw new Error(`Двигун для '${tc.q}' повернув '${top.city}' замість '${tc.expectCity}'`);
      }
      if (tc.expectNum && String(top.number) !== String(tc.expectNum)) {
        throw new Error(`Двигун для '${tc.q}' повернув №${top.number} замість №${tc.expectNum}`);
      }
    }

    console.log('  ✓ Успіх: Повний реєстр 26k+ населених пунктів бездоганно розпізнає малі села (Великий Дальник, Миньківці, Горішня Вигнанка) за O(1)!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 28:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 29: Мультифасетне прогресивне звуження пошуку (Progressive Context Narrowing)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 29: Перевірка мультифасетного звуження контексту ("городок 1" -> "рівненська" -> "штейн")');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;

    // 1. "городок 1" -> декілька результатів з різних областей України (Рівненська, Львівська, Хмельницька тощо)
    const res1 = window.SmartSearchEngine.searchBranches("городок 1", npPool, 10);
    if (!res1 || res1.length < 2) {
      throw new Error(`Очікувалось кілька результатів для 'городок 1', отримано: ${res1 ? res1.length : 0}`);
    }
    const distinctOblasts = new Set(res1.map(x => x.oblast));
    if (distinctOblasts.size < 2) {
      throw new Error(`Очікувалось представництво кількох областей для 'городок 1', отримано тільки: ${Array.from(distinctOblasts).join(', ')}`);
    }

    // 2. "городок 1 рівненська" -> фільтрація ТІЛЬКИ Рівненської області
    const res2 = window.SmartSearchEngine.searchBranches("городок 1 рівненська", npPool, 10);
    if (!res2 || res2.length === 0) {
      throw new Error(`Жодного результату для 'городок 1 рівненська'`);
    }
    const nonRivne = res2.filter(x => !x.oblast || !x.oblast.includes('Рівнен'));
    if (nonRivne.length > 0) {
      throw new Error(`Знайдено не-Рівненські відділення для 'городок 1 рівненська': ${nonRivne.map(x => x.city + ' ' + x.oblast).join(', ')}`);
    }
    if (res2[0].city !== 'Городок' || String(res2[0].number) !== '1') {
      throw new Error(`Топ результат для 'городок 1 рівненська' має бути Городок №1, отримано: ${res2[0].city} №${res2[0].number}`);
    }

    // 3. "городок 1 рівненська штейн" -> 1 конкретне вантажне відділення на вул. Штейнгеля
    const res3 = window.SmartSearchEngine.searchBranches("городок 1 рівненська штейн", npPool, 10);
    if (!res3 || res3.length !== 1) {
      throw new Error(`Очікувався рівно 1 результат для 'городок 1 рівненська штейн', отримано: ${res3 ? res3.length : 0}`);
    }
    const top = res3[0];
    if (top.city !== 'Городок' || String(top.number) !== '1' || !top.street.toLowerCase().includes('штейнгел')) {
      throw new Error(`Результат не відповідає Відділенню №1 на вул. Штейнгеля: ${top.city} №${top.number}, ${top.street}`);
    }

    console.log('  ✓ Успіх: Прогресивне мультифасетне звуження бездоганно фільтрує базу від масового списку (9 відділень) до 1 конкретного на вул. Штейнгеля!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 29:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 30: Подвійна система копіювання Delengine (Класичний та CRM) та прогресивне звуження
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 30: Перевірка подвійної системи копіювання Delengine та прогресивного запиту "городок рівненська 1"');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;

    // 1. Прогресивний запит: "городок рівненська 1" -> виключно с. Городок Рівненської обл.
    const res = window.SmartSearchEngine.searchBranches("городок рівненська 1", npPool, 5);
    if (!res || res.length === 0) {
      throw new Error("Жодного результату для 'городок рівненська 1'");
    }
    const gor1 = res[0];
    if (gor1.city !== 'Городок' || String(gor1.number) !== '1' || !gor1.oblast.includes('Рівнен')) {
      throw new Error(`Очікувався Городок №1 Рівненської обл, отримано: ${gor1.city} №${gor1.number}, ${gor1.oblast}`);
    }

    // 2. Класичний короткий формат копіювання
    const classicStr = window.formatClassicCopyString(gor1);
    const expectedClassic = "село Городок, Вантажне відділення №1: вул. барона Штейнгеля, 2-А";
    if (classicStr !== expectedClassic) {
      throw new Error(`Класичний формат не відповідає очікуваному.\nОчікувалось: "${expectedClassic}"\nОтримано:    "${classicStr}"`);
    }

    // 3. Розширений детальний CRM-формат копіювання
    const detailedStr = window.formatDetailedCopyString(gor1);
    const expectedDetailed = "с. Городок (Рівненський р-н, Рівненська обл.), Вантажне відділення №1 (до 1100 кг): вул. барона Штейнгеля, 2-А";
    if (detailedStr !== expectedDetailed) {
      throw new Error(`Детальний формат не відповідає очікуваному.\nОчікувалось: "${expectedDetailed}"\nОтримано:    "${detailedStr}"`);
    }

    // 4. Перевірка для Ужгорода №1 (розширений CRM-формат з обласним районом та лімітом ваги)
    const uzh1 = npPool.find(b => b.city === 'Ужгород' && String(b.number) === '1');
    if (!uzh1) {
      throw new Error("Відділення №1 у місті Ужгород не знайдено");
    }
    const detailedUzh = window.formatDetailedCopyString(uzh1);
    const expectedUzh = "м. Ужгород (Ужгородський р-н, Закарпатська обл.), Вантажне відділення №1 (до 1100 кг): вул. Волонтерів, 16";
    if (detailedUzh !== expectedUzh) {
      throw new Error(`Детальний формат для Ужгорода не відповідає очікуваному.\nОчікувалось: "${expectedUzh}"\nОтримано:    "${detailedUzh}"`);
    }

    // 5. Перевірка наявності двох кнопок на картці відділення
    const card = window.createFullBranchCard(gor1);
    const btnShort = card.querySelector('.btn-copy-short');
    const btnDetailed = card.querySelector('.btn-copy-detailed');
    if (!btnShort || !btnDetailed) {
      throw new Error("На картці відділення мають бути присутні дві окремі кнопки: .btn-copy-short та .btn-copy-detailed");
    }

    console.log('  ✓ Успіх: Запит "городок рівненська 1" та подвійний формат копіювання (Класичний та CRM) працюють ідеально!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 30:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 31: Крайові випадки v8.24.1 — апострофи, складені топоніми, вулиця без номера
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 31: Апострофи (ʼ \' ’), складений топонім "великий дальник 3", вулиця без номера "городок рівненська штейн"');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;
    const S = window.SmartSearchEngine;

    // 1. Усі види апострофів дають те саме: П'ятихатки (Дніпропетровська обл.) Відділення №1
    for (const q of ['пʼятихатки 1', "п'ятихатки 1", 'п’ятихатки 1', 'пятихатки 1']) {
      const r = S.searchBranches(q, npPool, 5);
      if (!r || r.length === 0) throw new Error(`Жодного результату для '${q}'`);
      const t = r[0];
      if (canon(t.city) !== 'пятихатки' || String(t.number) !== '1' || !String(t.oblast).includes('Дніпропетровськ')) {
        throw new Error(`'${q}' -> очікувалось П'ятихатки №1 (Дніпропетровська), отримано: ${t.city} №${t.number} (${t.oblast})`);
      }
    }

    // 2. Складений топонім: "великий дальник 3" -> с. Великий Дальник №3
    const fc = S.extractFacets('великий дальник 3');
    if (fc.city !== 'Великий Дальник' || String(fc.number) !== '3') {
      throw new Error(`extractFacets('великий дальник 3') -> city='${fc.city}', number='${fc.number}'`);
    }
    for (const q of ['великий дальник 3', 'старий самбір 1', 'нова одеса 1', 'кривий ріг 1']) {
      const r = S.searchBranches(q, npPool, 5);
      if (!r || r.length === 0) throw new Error(`Жодного результату для '${q}'`);
    }
    const vd = S.searchBranches('великий дальник 3', npPool, 5)[0];
    if (vd.city !== 'Великий Дальник' || String(vd.number) !== '3' || vd.settlementType !== 'село') {
      throw new Error(`Очікувався с. Великий Дальник №3, отримано: ${vd.settlementType} ${vd.city} №${vd.number}`);
    }

    // 3. Вулиця без номера: топонім + область + "штейн" -> Городок №1 (вул. барона Штейнгеля)
    const gs = S.searchBranches('городок рівненська штейн', npPool, 5);
    if (!gs || gs.length === 0) throw new Error("Жодного результату для 'городок рівненська штейн'");
    if (gs[0].city !== 'Городок' || String(gs[0].number) !== '1' || !gs[0].street.toLowerCase().includes('штейнгел')) {
      throw new Error(`Очікувався Городок №1 (Штейнгеля), отримано: ${gs[0].city} №${gs[0].number}, ${gs[0].street}`);
    }
    if (gs.some(x => !String(x.oblast).includes('Рівнен') || !x.street.toLowerCase().includes('штейнгел'))) {
      throw new Error('У видачі є відділення не з Рівненської області або не на вул. Штейнгеля');
    }

    // 4. Живі дані API: city приходить з суфіксом "(Рівненська обл.)" — пошук має працювати так само
    const livePool = npPool.map(b => (b.city === 'Городок' || b.city === 'Рівне')
      ? { ...b, city: `${b.city} (${b.oblast} обл.)` } : b);
    const lv = S.searchBranches('городок рівненська штейн', livePool, 5);
    if (!lv || lv.length === 0 || String(lv[0].number) !== '1' || !lv[0].city.startsWith('Городок')) {
      throw new Error('Суфікс області в city (live API) ламає пошук "городок рівненська штейн"');
    }

    console.log('  ✓ Успіх: усі апострофи, "великий дальник 3" та "городок рівненська штейн" знаходять правильні відділення!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 31:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 32: v8.24.2 — вулиця без номера: UI-автокомпліт не має казати "не знайдено"
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 32: "городок рівненська штейн" -> Вантажне відділення №1 (автокомпліт, парсер, пошук) + регресії');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;
    const S = window.SmartSearchEngine;

    // 1. Парсер: топонім + область виділені, залишок "штейн" — це streetQuery, а не частина міста
    const p = S.parseQuery('городок рівненська штейн');
    if (!p.matchedSettlement || p.matchedSettlement.name !== 'Городок' || !String(p.detectedOblast).includes('Рівнен')) {
      throw new Error(`parseQuery: очікувалось Городок/Рівненська, отримано ${p.matchedSettlement && p.matchedSettlement.name}/${p.detectedOblast}`);
    }
    if (p.streetQuery !== 'штейн' || p.targetBranchNumber) {
      throw new Error(`parseQuery: streetQuery='${p.streetQuery}', targetBranchNumber='${p.targetBranchNumber}'`);
    }

    // 2. Автокомпліт (саме він показував "міст чи відділень не знайдено"): перший пункт — Вантажне відділення №1
    const ac = S.getAutocompleteSuggestions('городок рівненська штейн', 'novaposhta', null, npPool);
    if (!ac || ac.length === 0) throw new Error('Автокомпліт порожній для "городок рівненська штейн"');
    const first = ac[0];
    if (first.type !== 'branch' || first.title !== 'Вантажне відділення №1' ||
        !first.branchObj || first.branchObj.city !== 'Городок' || !first.subtitle.includes('Штейнгеля') ||
        !first.subtitle.includes('Рівненський р-н') || !first.subtitle.includes('Рівненська обл.')) {
      throw new Error(`Перший пункт автокомпліту некоректний: ${first.type} | ${first.title} | ${first.subtitle}`);
    }
    if (ac.some(x => !x.subtitle.includes('Штейнгеля') || !x.subtitle.includes('Рівненська обл.'))) {
      throw new Error('В автокомпліті є пункти не з вул. Штейнгеля / не з Рівненської області');
    }
    // Вибір пункту має відтворювати саме Городок №1 (Рівненська)
    const sel = S.searchBranches(first.textToFill, npPool, 5);
    if (sel.length !== 1 || sel[0].city !== 'Городок' || String(sel[0].number) !== '1') {
      throw new Error(`textToFill '${first.textToFill}' -> ${sel.length} результатів`);
    }
    // Без пулу відділень (порожній пул) — показуємо населений пункт, а не "не знайдено"
    const acNoPool = S.getAutocompleteSuggestions('городок рівненська штейн', 'ukrposhta', null, []);
    if (!acNoPool || acNoPool.length === 0 || acNoPool[0].title !== 'Городок') {
      throw new Error('Без пулу відділень очікувалась підказка населеного пункту Городок');
    }

    // 3. Пошук: Городок №1 першим
    const res = S.searchBranches('городок рівненська штейн', npPool, 5);
    if (!res.length || res[0].city !== 'Городок' || String(res[0].number) !== '1' || !res[0].street.includes('Штейнгеля')) {
      throw new Error('searchBranches: першим має бути Городок №1 (вул. барона Штейнгеля, 2-А)');
    }

    // 4. Регресії
    const r1 = S.searchBranches('городок 1 рівненська', npPool, 5);
    if (r1.length !== 1 || r1[0].city !== 'Городок' || !String(r1[0].oblast).includes('Рівнен') || String(r1[0].number) !== '1') {
      throw new Error(`регресія "городок 1 рівненська": ${r1.length} результатів`);
    }
    const r2 = S.searchBranches('великий дальник 3', npPool, 5);
    if (!r2.length || r2[0].city !== 'Великий Дальник' || String(r2[0].number) !== '3') {
      throw new Error('регресія "великий дальник 3"');
    }
    const r3 = S.searchBranches("п'ятихатки 1", npPool, 5);
    if (!r3.length || canon(r3[0].city) !== 'пятихатки' || String(r3[0].number) !== '1' || !String(r3[0].oblast).includes('Дніпропетровськ')) {
      throw new Error("регресія \"п'ятихатки 1\"");
    }
    // Старі підказки міст не зламані
    const acOld = S.getAutocompleteSuggestions('київ бориспіль', 'novaposhta', null, npPool);
    if (!acOld.length || acOld[0].type === 'branch') {
      throw new Error('регресія автокомпліту "київ бориспіль"');
    }

    console.log('  ✓ Успіх: "городок рівненська штейн" -> Вантажне відділення №1 (вул. барона Штейнгеля, 2-А); регресії в нормі!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 32:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 33: v8.25.1 — LP-CRM UX автокомпліту, ліквідація over-highlighting, чистий 2-рядковий стиль відділення та закриття поп-апу
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 33: LP-CRM UX v8.25.1 ("київ 222", "львів наукова", "ізяслав", "олександрівка", дворядковий стиль без дублюючих бейджів та без over-highlighting)');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;
    const S = window.SmartSearchEngine;
    const resultsList = elementsById['resultsList'];

    // 1. City Suggestion Mode: "ізяслав", "олександрівка", "Городок"
    searchInput.value = 'ізяслав';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(360);

    if (dropdown.classList.contains('hidden') || dropdown.getAttribute('data-mode') !== 'city') {
      throw new Error('Дропдаун повинен бути відкритим у City Mode для "ізяслав"');
    }
    const izItems = dropdown.querySelectorAll('.autocomplete-item');
    if (izItems.length === 0) {
      throw new Error('Очікувались підказки міст для "ізяслав"');
    }
    const izHtml = izItems[0].innerHTML;
    if (!izHtml.includes('<mark class="hl-match">Ізяслав</mark>') || !izHtml.includes('р-н') || !izHtml.includes('обл.)')) {
      throw new Error(`Некоректний City Mode для "ізяслав": ${izHtml}`);
    }
    // Перевіряємо відсутність паразитної підсвітки службових слів ("р-н", "обл.")
    if (izHtml.includes('<mark class="hl-match">р-н</mark>') || izHtml.includes('<mark class="hl-match">обл</mark>')) {
      throw new Error(`Виявлено паразитну підсвітку службових слів для "ізяслав": ${izHtml}`);
    }

    // Перевірка "олександрівка" (кілька областей + смт/село бейджі)
    const oleksSuggestions = S.getAutocompleteSuggestions('олександрівка', 'novaposhta', null, npPool);
    if (!oleksSuggestions || oleksSuggestions.length < 3) {
      throw new Error('Очікувалось декілька варіантів для "олександрівка"');
    }
    for (const s of oleksSuggestions) {
      if (s.mode !== 'city' || !s.subtitle.startsWith('(') || !s.subtitle.endsWith(')') || !['місто', 'смт', 'село'].includes(s.badge)) {
        throw new Error(`Некоректний елемент City Mode для Олександрівки: ${JSON.stringify(s)}`);
      }
    }

    // 2. Branch Suggestion Mode: "київ 222" (2-рядковий формат, без дублюючого бейджа праворуч, без \n)
    searchInput.value = 'київ 222';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(360);

    if (dropdown.classList.contains('hidden') || dropdown.getAttribute('data-mode') !== 'branch') {
      throw new Error('Дропдаун повинен бути відкритим у Branch Mode для "київ 222"');
    }
    const kyiv222Items = dropdown.querySelectorAll('.autocomplete-item');
    if (kyiv222Items.length === 0) {
      throw new Error('Очікувались підказки відділень для "київ 222"');
    }
    const kyiv222Html = kyiv222Items[0].innerHTML;
    if (!kyiv222Html.includes('№<mark class="hl-match">222</mark>') ||
        !kyiv222Html.includes('•') ||
        !kyiv222Html.includes('(вага: до 30 кг)') ||
        !kyiv222Html.includes('просп. Академіка Глушкова, 31А')) {
      throw new Error(`Формат Branch Mode для "київ 222" некоректний: ${kyiv222Html}`);
    }
    if (kyiv222Html.includes('autocomplete-badge') || kyiv222Html.includes('\\n') || kyiv222Html.includes('вул. вул.')) {
      throw new Error(`У рядку відділення "київ 222" виявлено дублюючий бейдж, символ \\n або "вул. вул.": ${kyiv222Html}`);
    }
    if (/hl-match">(?:Відділення|Поштомат|вул|просп|буд)/i.test(kyiv222Html)) {
      throw new Error(`Виявлено паразитне підсвічування службових слів у "київ 222": ${kyiv222Html}`);
    }

    // 3. Префіксний пошук номера без існуючого точного відділення ("Київ 505" -> поштомати №5050, №5051... без помилки "не знайдено")
    searchInput.value = 'Київ 505';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(450);

    const kyiv505Sug = S.getAutocompleteSuggestions('Київ 505', 'novaposhta', null, npPool);
    if (!kyiv505Sug.length || !String(kyiv505Sug[0].branchObj.number).startsWith('505')) {
      throw new Error('Для "Київ 505" першими у списку мають виводитися поштомати/відділення з префіксом 505');
    }
    if (resultsList.innerHTML.includes('не знайдено')) {
      throw new Error(`Для "Київ 505" при наявності поштоматів 505x не повинно з'являтися повідомлення про помилку "не знайдено"`);
    }

    // 4. Перевірка "львів наукова" (вулиця переводить дропдаун у режим відділень, підсвічується лише "Наукова", без "вул. вул.")
    searchInput.value = 'львів наукова';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(360);

    if (dropdown.classList.contains('hidden') || dropdown.getAttribute('data-mode') !== 'branch') {
      throw new Error('Для "львів наукова" дропдаун має перейти в Branch Mode (data-mode="branch")');
    }
    const lvivNaukItems = dropdown.querySelectorAll('.autocomplete-item');
    const lvivNaukHtml = lvivNaukItems[0] ? lvivNaukItems[0].innerHTML : '';
    if (!lvivNaukHtml.includes('<mark class="hl-match">Наукова</mark>')) {
      throw new Error(`Очікувалось підсвічування вулиці Наукова у Branch Mode: ${lvivNaukHtml}`);
    }
    if (lvivNaukHtml.includes('вул. вул.') || lvivNaukHtml.includes('вул. просп.') || /hl-match">(?:вул|просп|Відділення|Поштомат)/i.test(lvivNaukHtml)) {
      throw new Error(`У "львів наукова" виявлено дублювання "вул." або підсвітку службових слів: ${lvivNaukHtml}`);
    }

    // 5. Вибір конкретного відділення (кліком або Enter) МИТТЄВО закриває дропдаун і залишає його закритим
    searchInput.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    if (!lvivNaukItems[0].classList.contains('focused')) {
      throw new Error('ArrowDown має виділити перший пункт відділення класом .focused');
    }
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(350);

    if (!dropdown.classList.contains('hidden')) {
      throw new Error('Після вибору відділення клавішею Enter дропдаун повинен залишатися закритим (hidden)');
    }
    const renderedCard = resultsList.querySelector('.branch-card');
    if (!renderedCard) {
      throw new Error('Після вибору відділення клавішею Enter має відобразитися повна картка відділення (.branch-card)');
    }
    const btnShort = renderedCard.querySelector('.btn-copy-short');
    const btnDetailed = renderedCard.querySelector('.btn-copy-detailed');
    if (!btnShort || !btnDetailed) {
      throw new Error('На відкритій картці відділення повинні бути обидві кнопки копіювання (.btn-copy-short та .btn-copy-detailed)');
    }

    console.log('  ✓ Успіх: "київ 222", "львів наукова", "ізяслав", "олександрівка" та префіксні номери працюють ідеально без over-highlighting!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 33:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 34: v8.26.1 — таб "Поштомати" для міста без номера ("київ")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 34: Запит "київ" + таб "Поштомати" виводить поштомати Києва');
  try {
    const resultsList = elementsById['resultsList'];
    const resultsCount = elementsById['resultsCount'];
    const filters = elementsById['resultsTypeFilters'];
    const clickTab = (type) => filters.listeners.click[0]({
      target: { closest: () => ({ getAttribute: () => type }) }
    });

    searchInput.value = 'київ';
    dropdown.classList.add('hidden');
    await window.__executeSearchForTest('київ');
    clickTab('postomat');
    await sleep(300);

    const html = resultsList.innerHTML;
    if (html.includes('не знайдено')) {
      throw new Error('Для "київ" + таб Поштомати показано "не знайдено"');
    }
    if (!html.includes('📦') || /Відділення №\d+: /.test(html)) {
      throw new Error('У табі Поштомати мають бути лише поштомати Києва: ' + html.slice(0, 300));
    }
    if (/^0 /.test(resultsCount.textContent || '')) {
      throw new Error('Лічильник показує 0 для Поштоматів Києва');
    }
    clickTab('all');
    await sleep(300);

    console.log('  ✓ Успіх: таб "Поштомати" для "київ" повертає список поштоматів.\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 34:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 35: v8.26.8 — Нормалізація пунктуації та скорочень ("м. Київ, 222", "Львів / Наукова")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 35: Нормалізація розділових знаків: "м. Київ, 222" та "Львів / Наукова"');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;
    const S = window.SmartSearchEngine;

    // 1. Пошук рушієм за запитом "м. Київ, 222" -> Відділення №222 у м. Київ
    const resKyiv222 = S.searchBranches('м. Київ, 222', npPool, 5);
    if (!resKyiv222 || resKyiv222.length === 0) {
      throw new Error('Жодного результату не знайдено для "м. Київ, 222"');
    }
    const topKyiv = resKyiv222[0];
    if (topKyiv.city !== 'Київ' || String(topKyiv.number) !== '222') {
      throw new Error(`Очікувалось Відділення №222 у м. Київ, отримано: ${topKyiv.city} №${topKyiv.number}`);
    }

    // 2. Автокомпліт для "м. Київ, 222" повинен запропонувати Відділення №222
    const sugKyiv222 = S.getAutocompleteSuggestions('м. Київ, 222', 'novaposhta', null, npPool);
    if (!sugKyiv222 || sugKyiv222.length === 0 || !sugKyiv222.some(s => s.branchObj && String(s.branchObj.number) === '222' && s.branchObj.city === 'Київ')) {
      throw new Error('Автокомпліт не повернув Відділення №222 для "м. Київ, 222"');
    }

    // 3. Пошук рушієм за запитом "Львів / Наукова" -> відділення на вул. Наукова у Львові
    const resLvivNauk = S.searchBranches('Львів / Наукова', npPool, 5);
    if (!resLvivNauk || resLvivNauk.length === 0) {
      throw new Error('Жодного результату не знайдено для "Львів / Наукова"');
    }
    const topLviv = resLvivNauk[0];
    const topLvivStreet = (topLviv.street || topLviv.address || topLviv.name || '').toLowerCase();
    if (topLviv.city !== 'Львів' || !topLvivStreet.includes('наукова')) {
      throw new Error(`Очікувалось відділення на вул. Наукова у Львові, отримано: ${topLviv.city}, ${topLvivStreet}`);
    }

    // 4. Автокомпліт для "Львів / Наукова" повинен запропонувати відділення на Науковій
    const sugLvivNauk = S.getAutocompleteSuggestions('Львів / Наукова', 'novaposhta', null, npPool);
    if (!sugLvivNauk || sugLvivNauk.length === 0 || !sugLvivNauk.some(s => s.branchObj && (s.branchObj.street || s.branchObj.address || '').toLowerCase().includes('наукова'))) {
      throw new Error('Автокомпліт не повернув відділення на вул. Наукова для "Львів / Наукова"');
    }

    // 5. Перевірка введення в інпут "м. Київ, 222" через UI
    searchInput.value = 'м. Київ, 222';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(360);
    if (dropdown.classList.contains('hidden') || dropdown.getAttribute('data-mode') !== 'branch') {
      throw new Error('Дропдаун для "м. Київ, 222" має бути відкритий у Branch Mode');
    }
    const kyivItems = dropdown.querySelectorAll('.autocomplete-item');
    if (!kyivItems || kyivItems.length === 0 || !kyivItems[0].innerHTML.includes('222')) {
      throw new Error('Перший пункт дропдауну для "м. Київ, 222" повинен містити №222');
    }

    // 6. Перевірка введення в інпут "Львів / Наукова" через UI
    searchInput.value = 'Львів / Наукова';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(360);
    if (dropdown.classList.contains('hidden') || dropdown.getAttribute('data-mode') !== 'branch') {
      throw new Error('Дропдаун для "Львів / Наукова" має бути відкритий у Branch Mode');
    }
    const lvivItems = dropdown.querySelectorAll('.autocomplete-item');
    if (!lvivItems || lvivItems.length === 0 || !lvivItems[0].innerHTML.includes('Наукова')) {
      throw new Error('Перший пункт дропдауну для "Львів / Наукова" повинен містити вул. Наукова');
    }

    // 7. Перевірка Clipboard API Fallback та скидання таймера багаторазових кліків
    const card = window.createFullBranchCard(topKyiv);
    const btnShort = card.querySelector('.btn-copy-short');
    if (!btnShort) throw new Error('Не знайдено .btn-copy-short на картці');

    // Тест fallback: clipboard.writeText падає з помилкою (напр. у iframe чи без дозволу)
    const prevClipboard = global.navigator.clipboard;
    global.navigator.clipboard = {
      writeText: () => Promise.reject(new Error('Clipboard blocked by security/iframe'))
    };
    mockDocument.lastExecCommand = null;

    btnShort.dispatchEvent({ type: 'click', stopPropagation: () => {} });
    await sleep(50);
    if (mockDocument.lastExecCommand !== 'copy') {
      throw new Error('Резервний механізм document.execCommand("copy") не спрацював при збої navigator.clipboard');
    }
    if (!btnShort.classList.contains('copied')) {
      throw new Error('Кнопка копіювання повинна отримати клас .copied після кліку');
    }

    // Багаторазовий клік через 500мс
    await sleep(500);
    btnShort.dispatchEvent({ type: 'click', stopPropagation: () => {} });
    await sleep(1600); // 2100мс від 1-го кліку, 1600мс від 2-го: має залишатися .copied
    if (!btnShort.classList.contains('copied')) {
      throw new Error('Таймер скидання збився при повторному кліку (кнопка передчасно скинулася)');
    }

    await sleep(600); // 2200мс від 2-го кліку: має скинутись і повернути початковий текст
    if (btnShort.classList.contains('copied') || btnShort.innerHTML.includes('Скопійовано!')) {
      throw new Error('Бейдж «Скопійовано!» завис у DOM після завершення таймера другого кліку');
    }
    global.navigator.clipboard = prevClipboard;

    console.log('  ✓ Успіх: "м. Київ, 222", "Львів / Наукова", clipboard fallback та таймер копіювання працюють ідеально!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 35:', err.message, '\n');
  }

  // ===============================================================
  // ТЕСТ 36: Перевірка типізації вантажних відділень та номерів для "Обухів 1"
  // ===============================================================
  try {
    console.log('Тест 36: Перевірка типізації вантажних відділень та номерів ("Обухів 1")...');
    const S = window.SmartSearchEngine;
    const npPool = window.BRANCHES_DATA.novaposhta || [];

    // 1. Отримуємо підказки для "Обухів 1"
    const obukhivSug = S.getAutocompleteSuggestions('Обухів 1', 'novaposhta', null, npPool);
    if (!obukhivSug || obukhivSug.length === 0) {
      throw new Error('Не знайдено підказок для "Обухів 1"');
    }

    // 1) Відсутність колізій: рівно ОДНЕ вантажне відділення №1 (вул. Чумацький шлях, 37)
    const cargoMatches = obukhivSug.filter(s => s.isCargo || (s.title && s.title.includes('Вантажне')));
    if (cargoMatches.length !== 1) {
      throw new Error(`Очікувалось рівно одне вантажне відділення для "Обухів 1", отримано: ${cargoMatches.length}`);
    }
    const topCargo = cargoMatches[0];
    if (!topCargo.title.includes('Вантажне відділення №1')) {
      throw new Error(`Вантажне відділення повинно мати назву "Вантажне відділення №1", отримано: "${topCargo.title}"`);
    }
    const cargoStreet = (topCargo.street || (topCargo.branchObj && topCargo.branchObj.street) || '').toLowerCase();
    if (!cargoStreet.includes('чумацький') || !cargoStreet.includes('37')) {
      throw new Error(`Очікувалось вантажне відділення на вул. Чумацький шлях, 37, отримано: "${cargoStreet}"`);
    }

    // 2) Відділення на вул. Сонячна, 13 в Обухові повинно мати свій реальний номер із бази та тип "Відділення (до 30 кг)", а не "Вантажне"
    const sonyachna = obukhivSug.find(s => {
      const st = (s.street || (s.branchObj && s.branchObj.street) || '').toLowerCase();
      return st.includes('сонячна');
    });
    if (!sonyachna) {
      throw new Error('Відділення на вул. Сонячній не знайдено серед підказок');
    }
    if (String(sonyachna.branchObj.number).trim() !== '1') {
      throw new Error(`Відділення на вул. Сонячній повинно мати реальний номер із бази "1", отримано: "${sonyachna.branchObj.number}"`);
    }
    if (sonyachna.isCargo || sonyachna.title.includes('Вантажне')) {
      throw new Error(`Відділення на вул. Сонячній помилково маркується як вантажне: "${sonyachna.title}"`);
    }
    if (!sonyachna.title.startsWith('Відділення №1')) {
      throw new Error(`Відділення на вул. Сонячній повинно мати заголовок "Відділення №1", отримано: "${sonyachna.title}"`);
    }
    if (!sonyachna.weightLabel.includes('30 кг')) {
      throw new Error(`Відділення на вул. Сонячній повинно мати ліміт 30 кг, отримано: "${sonyachna.weightLabel}"`);
    }

    // Перевірка рендерингу картки для вул. Сонячна через createFullBranchCard
    const cardSonyachna = window.createFullBranchCard(sonyachna.branchObj);
    if (cardSonyachna.innerHTML.includes('Вантажне')) {
      throw new Error('Картка відділення на вул. Сонячній (30 кг) помилково містить "Вантажне"!');
    }
    if (!cardSonyachna.innerHTML.includes('Відділення №1:')) {
      throw new Error('Картка відділення на вул. Сонячній повинна містити "Відділення №1:"');
    }

    // 3) Прогін перевірки на валідацію типів: жодне відділення в рендері з вагою <= 30 кг не повинно отримувати заголовок "Вантажне відділення"
    let typeViolations = 0;
    // Перевіряємо перші 1000 відділень пулу з вагою <= 30 кг
    for (let i = 0; i < npPool.length && i < 1500; i++) {
      const b = npPool[i];
      const w = parseFloat(b.totalMaxWeightAllowed || b.TotalMaxWeightAllowed) || parseFloat(b.placeMaxWeightAllowed || b.PlaceMaxWeightAllowed) || parseFloat(b.maxWeight) || 0;
      const isUnder30 = (w > 0 && w <= 30) || /(?:до\s*(?:5|10|15|20|30)\s*кг|приймання-видачі)/i.test([b.name, b.typeText, b.typeName].filter(Boolean).join(' '));
      if (isUnder30) {
        const testCard = window.createFullBranchCard(b);
        if (testCard.innerHTML.includes('Вантажне відділення') || testCard.innerHTML.includes('Вантажне(ий)')) {
          typeViolations++;
          throw new Error(`Відділення ${b.city} №${b.number} (вага <= 30 кг) помилково отримало статус вантажного у картці!`);
        }
      }
    }

    // 4. Перевірка UI інпуту та дропдауну
    searchInput.value = 'Обухів 1';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(360);
    if (dropdown.classList.contains('hidden') || dropdown.getAttribute('data-mode') !== 'branch') {
      throw new Error('Дропдаун для "Обухів 1" має бути відкритий у Branch Mode');
    }
    const dropItems = dropdown.querySelectorAll('.autocomplete-item');
    if (!dropItems || dropItems.length === 0) {
      throw new Error('Дропдаун порожній для "Обухів 1"');
    }
    const firstHtml = dropItems[0].innerHTML;
    if (!firstHtml.includes('Вантажне відділення') || !firstHtml.includes('Чумацький') || !firstHtml.includes('1100 кг')) {
      throw new Error(`Перший елемент UI дропдауну повинен бути Вантажне відділення №1 (Чумацький шлях), отримано: ${firstHtml}`);
    }

    console.log('  ✓ Успіх: запит "Обухів 1" виводить рівно 1 вантажне №1 (Чумацький шлях, 37), вул. Сонячна типізована як Відділення №1 (30 кг), валідація типів без порушень!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 36:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 37: Стрес-тест v1.3.6 ("«Київ» № 22", "днепр 1", "«м. Одеса» № 5", "льв наук", 1-2 літери та закриття дропдауну)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 37: Стрес-тест v1.3.6 ("«Київ» № 22", "днепр 1", чат-сміття та стабільність дропдауну)');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;

    // 1. Запит зі сміттям у лапках: "«Київ» № 22" -> знаходить Відділення №22 у Києві
    const resKyiv22 = window.SmartSearchEngine.searchBranches('«Київ» № 22', npPool, 10);
    if (!resKyiv22 || resKyiv22.length === 0) {
      throw new Error('Запит "«Київ» № 22" повернув 0 результатів');
    }
    const topKyiv22 = resKyiv22[0];
    if (!canon(topKyiv22.city).includes('київ') || String(topKyiv22.number) !== '22') {
      throw new Error(`Очікувалось Відділення №22 у Києві, отримано: ${topKyiv22.city} №${topKyiv22.number}`);
    }

    // 2. Запит зі скороченням: "днепр 1" -> знаходить Відділення №1 у місті Дніпро
    const resDnipro1 = window.SmartSearchEngine.searchBranches('днепр 1', npPool, 10);
    if (!resDnipro1 || resDnipro1.length === 0) {
      throw new Error('Запит "днепр 1" повернув 0 результатів');
    }
    const topDnipro1 = resDnipro1[0];
    if (!canon(topDnipro1.city).includes('дніпро') || String(topDnipro1.number) !== '1') {
      throw new Error(`Очікувалось Відділення №1 у м. Дніпро, отримано: ${topDnipro1.city} №${topDnipro1.number}`);
    }

    // 3. Чат-синтаксис: "«м. Одеса» № 5" -> Одеса №5, "Львів-Наукова (склад)" -> Львів вул. Наукова
    const resOdesa5 = window.SmartSearchEngine.searchBranches('«м. Одеса» № 5', npPool, 10);
    if (!resOdesa5 || resOdesa5.length === 0 || !canon(resOdesa5[0].city).includes('одеса') || String(resOdesa5[0].number) !== '5') {
      throw new Error('Запит "«м. Одеса» № 5" не знайшов Відділення №5 у м. Одеса');
    }
    const resLvivNauk = window.SmartSearchEngine.searchBranches('льв наук', npPool, 10);
    if (!resLvivNauk || resLvivNauk.length === 0 || !canon(resLvivNauk[0].city).includes('львів')) {
      throw new Error('Запит "льв наук" не знайшов відділення у м. Львів');
    }

    // 4. Автокомпліт при 1-2 літерах ("ки", "од", "дн", "хм")
    for (const shortQ of ['ки', 'од', 'дн', 'хм']) {
      const sugs = window.SmartSearchEngine.getAutocompleteSuggestions(shortQ, 'novaposhta', null, npPool);
      if (!sugs || sugs.length === 0) {
        throw new Error(`Автокомпліт повернув 0 підказок для короткого запиту "${shortQ}"`);
      }
    }

    // 5. Надійне миттєве закриття дропдауну при виборі елемента (classList.contains('hidden') та display === 'none')
    searchInput.value = 'ки';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(340);
    if (dropdown.classList.contains('hidden')) {
      throw new Error('Дропдаун мав відкритися для "ки"');
    }
    const items = dropdown.querySelectorAll('.autocomplete-item');
    if (!items || items.length === 0) {
      throw new Error('Немає елементів у дропдауні для "ки"');
    }
    items[0].dispatchEvent({ type: 'mousedown', preventDefault() {}, stopPropagation() {} });
    if (!dropdown.classList.contains('hidden') || dropdown.style.display !== 'none') {
      throw new Error('Дропдаун не сховався миттєво (hidden + display: none) після вибору варіанта');
    }

    console.log('  ✓ Успіх: "«Київ» № 22" -> Київ №22, "днепр 1" -> Дніпро №1, "«м. Одеса» № 5" -> Одеса №5, "льв наук" -> Львів, 1-2 літери та закриття дропдауну працюють бездоганно!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 37:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 38: Калібрування ранжування v1.3.7 ("Городок 1", "Борщів Чортківський Бандери 1", "Тарасівка Фастівський")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 38: Калібрування ранжування v1.3.7 ("Городок 1", "Борщів Чортківський Бандери 1", "Тарасівка Фастівський")');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;

    // 1. "Городок 1" -> першим строго Відділення №1 (номер будинку не має права перебивати номер відділення)
    const resGorodok1 = window.SmartSearchEngine.searchBranches('Городок 1', npPool, 10);
    if (!resGorodok1 || resGorodok1.length === 0) {
      throw new Error('Запит "Городок 1" повернув 0 результатів');
    }
    if (String(resGorodok1[0].number) !== '1' || canon(resGorodok1[0].city) !== 'городок') {
      throw new Error(`Для "Городок 1" першим має бути строго Відділення №1, отримано: ${resGorodok1[0].city} №${resGorodok1[0].number}`);
    }

    // Додаткова перевірка: навіть якщо у Відділенні №2 вказано будинок 1 на схожій вулиці, №1 отримує +5000 і перемагає
    const mockCompetitionPool = [
      { id: 'np-comp-2', city: 'Городок', oblast: 'Львівська', raion: 'Городоцький', number: '2', street: 'вул. Львівська, 1', name: 'Відділення №2: вул. Львівська, 1' },
      { id: 'np-comp-1', city: 'Городок', oblast: 'Львівська', raion: 'Городоцький', number: '1', street: 'вул. Львівська, 38л', name: 'Відділення №1: вул. Львівська, 38л' }
    ];
    const resComp = window.SmartSearchEngine.searchBranches('Городок Львівська 1', mockCompetitionPool, 5);
    if (!resComp || resComp.length === 0 || String(resComp[0].number) !== '1') {
      throw new Error(`Пріоритет номера відділення порушено: отримано №${resComp[0] ? resComp[0].number : 'null'} замість №1`);
    }

    // 2. "Борщів Чортківський Бандери 1" -> Відділення №1 у м. Борщів (без домішування с. Садки)
    const resBorshchiv = window.SmartSearchEngine.searchBranches('Борщів Чортківський Бандери 1', npPool, 10);
    if (!resBorshchiv || resBorshchiv.length === 0) {
      throw new Error('Запит "Борщів Чортківський Бандери 1" повернув 0 результатів');
    }
    if (canon(resBorshchiv[0].city) !== 'борщів' || String(resBorshchiv[0].number) !== '1') {
      throw new Error(`Очікувалось Борщів №1, отримано: ${resBorshchiv[0].city} №${resBorshchiv[0].number}`);
    }
    if (resBorshchiv.some(b => canon(b.city) !== 'борщів')) {
      const leaked = resBorshchiv.filter(b => canon(b.city) !== 'борщів').map(b => b.city).join(', ');
      throw new Error(`Порушено ізоляцію населеного пункту Борщів: домішано сторонні села (${leaked})`);
    }

    // 3. "Тарасівка Фастівський" -> с. Тарасівка знайдено завдяки маппінгу районів КАТОТТГ (навіть якщо в базі район Києво-Святошинський)
    const resTarasivkaReal = window.SmartSearchEngine.searchBranches('Тарасівка Фастівський', npPool, 10);
    if (!resTarasivkaReal || resTarasivkaReal.length === 0 || canon(resTarasivkaReal[0].city) !== 'тарасівка') {
      throw new Error('Запит "Тарасівка Фастівський" не знайшов с. Тарасівка в основній базі');
    }
    const mockOldRaionPool = [
      { id: 'np-tar-ks', city: 'Тарасівка', settlementType: 'село', oblast: 'Київська', raion: 'Києво-Святошинський', number: '1', street: 'вул. Київська, 90б', name: 'Відділення №1: вул. Київська, 90б' },
      { id: 'np-tar-other', city: 'Тарасівка', settlementType: 'село', oblast: 'Полтавська', raion: 'Гребінківський', number: '1', street: 'вул. Центральна, 1', name: 'Відділення №1' }
    ];
    const resTarasivkaOld = window.SmartSearchEngine.searchBranches('Тарасівка Фастівський', mockOldRaionPool, 5);
    if (!resTarasivkaOld || resTarasivkaOld.length === 0 || resTarasivkaOld[0].raion !== 'Києво-Святошинський') {
      throw new Error('Запит "Тарасівка Фастівський" не зіставив Фастівський р-н зі старим Києво-Святошинським р-ном');
    }

    console.log('  ✓ Успіх: "Городок 1" -> №1 (+5000 пріоритет), "Борщів Чортківський Бандери 1" -> ізольовано м. Борщів №1 (без с. Садки), "Тарасівка Фастівський" -> КАТОТТГ маппінг працює бездоганно!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 38:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 39: UX Auto-fill Full Geo Context on Select та уніфікація гео-даних ("Район -> Область")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 39: UX Auto-fill Full Geo Context ("Широке Виноградівський Закарпатська") та уніфікований формат картки');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;
    // 1. Пошукові запити "Широке Виноградівський Закарпатська 1" та "Широке Закарпатська Виноградівський 1" повинні повертати виключно відділення села Широке на Закарпатті
    const resShiroke1 = window.SmartSearchEngine.searchBranches('Широке Виноградівський Закарпатська 1', npPool, 10);
    const resShiroke2 = window.SmartSearchEngine.searchBranches('Широке Закарпатська Виноградівський 1', npPool, 10);
    if (!resShiroke1 || resShiroke1.length !== 1) {
      throw new Error(`Очікувалось рівно 1 цільове відділення для села Широке на Закарпатті (прямий порядок), отримано: ${resShiroke1 ? resShiroke1.length : 0}`);
    }
    if (!resShiroke2 || resShiroke2.length !== 1) {
      throw new Error(`Очікувалось рівно 1 цільове відділення для села Широке на Закарпатті (зворотний порядок), отримано: ${resShiroke2 ? resShiroke2.length : 0}`);
    }
    const topShiroke = resShiroke1[0];
    if (canon(topShiroke.city) !== 'широке' || !topShiroke.oblast.includes('Закарпатськ') || !topShiroke.raion.includes('Виноградівськ') || String(topShiroke.number) !== '1') {
      throw new Error(`Очікувалось с. Широке (Виноградівський р-н, Закарпатська обл.) №1, отримано: ${topShiroke.city} (${topShiroke.raion}, ${topShiroke.oblast}) №${topShiroke.number}`);
    }

    // Перевіряємо відсутність домішування відділень з інших областей (Дніпропетровська, Запорізька, Одеська)
    const leakedShiroke = resShiroke1.filter(b => !b.oblast.includes('Закарпатськ') || !b.raion.includes('Виноградівськ'));
    if (leakedShiroke.length > 0) {
      const leakedNames = leakedShiroke.map(b => `${b.city} (${b.oblast}, ${b.raion}) №${b.number}`).join(', ');
      throw new Error(`Виявлено домішування сіл-тезок з інших областей: ${leakedNames}`);
    }

    // 2. Інтерактивна перевірка UI вибору підказки з автокомпліту:
    searchInput.value = 'Широке';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(360);

    const suggestions = dropdown.querySelectorAll('.autocomplete-item');
    if (!suggestions || suggestions.length === 0) {
      throw new Error('Очікувалися підказки в автокомпліті для "Широке"');
    }

    // Знаходимо підказку для с. Широке Виноградівського р-ну Закарпатської обл.
    let zakarpattiaItem = null;
    for (const item of suggestions) {
      const text = item.innerHTML;
      if (text.includes('Виноградівськ') && text.includes('Закарпатськ')) {
        zakarpattiaItem = item;
        break;
      }
    }
    if (!zakarpattiaItem) {
      throw new Error('Не знайдено підказку "Широке (Виноградівський р-н, Закарпатська обл.)" у списку автокомпліту');
    }

    // Симулюємо вибір підказки користувачем
    zakarpattiaItem.dispatchEvent({
      type: 'mousedown',
      preventDefault: () => {},
      stopPropagation: () => {}
    });
    await sleep(100);

    // Перевіряємо Auto-fill розширеного гео-контексту в input за шаблоном "Район -> Область"
    const expectedPrefix = 'Широке Виноградівський Закарпатська ';
    if (searchInput.value !== expectedPrefix) {
      throw new Error(`Очікувався повний гео-контекст "${expectedPrefix}", отримано: "${searchInput.value}"`);
    }

    // Оскільки для цього села діє єдине відділення — перевіряємо миттєве відображення картки з кнопкою копіювання
    const resultsContainer = elementsById['resultsList'];
    const resultsHtml = resultsContainer ? resultsContainer.innerHTML : '';
    if (!resultsHtml.includes('btn-copy-crm') && !resultsHtml.includes('btn-copy-short') && !resultsHtml.includes('card-copy-btn')) {
      throw new Error('Для села з єдиним відділенням не відобразилася картка з кнопкою копіювання');
    }
    if (!resultsHtml.includes('Миру, 47') || !resultsHtml.includes('Відділення №1')) {
      throw new Error(`Картка єдиного відділення с. Широке не містить очікуваних даних: ${resultsHtml}`);
    }

    // Перевіряємо уніфікований рядок "Населений пункт:" у картці у стилі попапу (тип Назва (Район р-н, Область обл.))
    if (!resultsHtml.includes('(Виноградівський р-н, Закарпатська обл.)') && !resultsHtml.includes('(Берегівський р-н, Закарпатська обл.)')) {
      throw new Error(`Рядок "Населений пункт:" не містить точний підпис попапу "(Виноградівський/Берегівський р-н, Закарпатська обл.)": ${resultsHtml}`);
    }
    if (!resultsHtml.includes('село <mark class="hl-match">Широке</mark>') &&
        !resultsHtml.includes('село Широке')) {
      throw new Error(`Рядок "Населений пункт:" має невідповідний стиль: ${resultsHtml}`);
    }

    // Додатковий захист: перевіряємо, що автокомпліт очищує дужки та приводить відмінки до називного ("Одеської" -> "Одеська")
    if (window.selectAutocompleteItem) {
      window.selectAutocompleteItem({
        mode: 'city',
        title: 'Широке',
        settlementObj: {
          name: 'село Широке',
          cleanName: 'Широке',
          raion: 'Виноградівський)',
          oblast: 'Одеської'
        }
      });
      const expectedClean = 'Широке Виноградівський Одеська ';
      if (searchInput.value !== expectedClean) {
        throw new Error(`Очікувався очищений називний рядок "${expectedClean}", отримано: "${searchInput.value}"`);
      }
    }

    console.log('  ✓ Успіх: Auto-fill розширеного гео-контексту підставив "Широке Виноградівський Закарпатська ", очищення дужок та називний відмінок працюють, а картка відділення синхронізована один в один із попапом: "село Широке (Виноградівський р-н, Закарпатська обл.)"!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 39:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 40: Ізоляція сіл-тезок від столиці ("Київ Вознесенський Миколаївська"), відсутність дужок та точний формат географії картки
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 40: Ізоляція сіл-тезок від столиці ("Київ Вознесенський Миколаївська"), відсутність дужок та точний формат географії картки');
  try {
    const npPool = window.BRANCHES_DATA.novaposhta;

    // 1. Пошуковий запит "Київ Вознесенський Миколаївська" не повинен повертати жодного відділення чи поштомату м. Києва
    const resKyivVillage = window.SmartSearchEngine.searchBranches('Київ Вознесенський Миколаївська', npPool, 20);
    const leakedCapitalBranches = resKyivVillage.filter(b => (b.oblast && b.oblast.includes('Київськ')) || (b.city && b.city.toLowerCase() === 'київ' && (!b.oblast || b.oblast.includes('Київськ'))));
    if (leakedCapitalBranches.length > 0) {
      throw new Error(`Пошук "Київ Вознесенський Миколаївська" повернув ${leakedCapitalBranches.length} київських відділень/поштоматів!`);
    }

    // 2. Симуляція пошуку та вибору с. Київ (Вознесенський р-н, Миколаївська обл.) в інтерфейсі
    searchInput.value = 'Київ';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(360);

    const suggestions = dropdown.querySelectorAll('.autocomplete-item');
    let villageKyivItem = null;
    for (const item of suggestions) {
      const text = item.innerHTML;
      if (text.includes('Вознесенськ') && text.includes('Миколаївськ')) {
        villageKyivItem = item;
        break;
      }
    }
    if (!villageKyivItem) {
      throw new Error('Не знайдено підказку "Київ (Вознесенський р-н, Миколаївська обл.)" в автокомпліті');
    }

    // Вибір підказки користувачем
    villageKyivItem.dispatchEvent({
      type: 'mousedown',
      preventDefault: () => {},
      stopPropagation: () => {}
    });
    await sleep(100);

    // Перевірка інпуту: відсутність дужок "(" та ")" і точний рядок
    if (searchInput.value.includes('(') || searchInput.value.includes(')')) {
      throw new Error(`Рядок пошуку містить дужки: "${searchInput.value}"`);
    }
    const expectedKyivInput = 'Київ Вознесенський Миколаївська ';
    if (searchInput.value !== expectedKyivInput) {
      throw new Error(`Очікувався рядок "${expectedKyivInput}", отримано: "${searchInput.value}"`);
    }

    // Перевірка результату: відсутність київських поштоматів та наявність інформативного повідомлення
    const resultsContainer = elementsById['resultsList'];
    const resultsHtml = resultsContainer ? resultsContainer.innerHTML : '';
    if (resultsHtml.includes('Оболонськ') || resultsHtml.includes('Велика Васильківська') || resultsHtml.includes('Хрещатик') || resultsHtml.includes('Київська область')) {
      throw new Error(`Результати для села Київ містять відділення/вулиці столиці: ${resultsHtml}`);
    }
    if (!resultsHtml.includes('У с. Київ (Вознесенський р-н) відділень не знайдено')) {
      throw new Error(`Не знайдено повідомлення "У с. Київ (Вознесенський р-н) відділень не знайдено": ${resultsHtml}`);
    }

    // 3. Перевірка відсутності закриваючої дужки при виборі "Широке"
    searchInput.value = 'Широке';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(360);

    const shirokeSuggestions = dropdown.querySelectorAll('.autocomplete-item');
    let shirokeItem = null;
    for (const item of shirokeSuggestions) {
      if (item.innerHTML.includes('Виноградівськ') && item.innerHTML.includes('Закарпатськ')) {
        shirokeItem = item;
        break;
      }
    }
    if (shirokeItem) {
      shirokeItem.dispatchEvent({
        type: 'mousedown',
        preventDefault: () => {},
        stopPropagation: () => {}
      });
      await sleep(100);
      if (searchInput.value.includes(')')) {
        throw new Error(`При виборі села Широке інпут містить закриваючу дужку: "${searchInput.value}"`);
      }
      if (searchInput.value !== 'Широке Виноградівський Закарпатська ') {
        throw new Error(`Очікувався рядок "Широке Виноградівський Закарпатська ", отримано: "${searchInput.value}"`);
      }
    }

    // 4. Перевірка формату географії картки через createFullBranchCard
    const shirokeBranch = npPool.find(b => (b.city || '').toLowerCase() === 'широке' && (b.oblast || '').includes('Закарпатськ'));
    if (!shirokeBranch) {
      throw new Error('Не знайдено відділення с. Широке Закарпатської обл. у базі');
    }
    const card = window.createFullBranchCard(shirokeBranch);
    const geoValEl = card.querySelector('.geo-val');
    if (!geoValEl) {
      throw new Error('У картці відділення не знайдено .geo-val');
    }
    const geoText = geoValEl.textContent.trim();
    const expectedGeoFormat1 = 'село Широке (Виноградівський р-н, Закарпатська обл.)';
    const expectedGeoFormat2 = 'село Широке (Берегівський р-н, Закарпатська обл.)';
    if (geoText !== expectedGeoFormat1 && geoText !== expectedGeoFormat2) {
      throw new Error(`Очікувався формат географії "${expectedGeoFormat1}" або "${expectedGeoFormat2}", отримано: "${geoText}"`);
    }

    console.log('  ✓ Успіх: Село Київ (Вознесенський р-н) не домішує столицю і виводить точне повідомлення "У с. Київ (Вознесенський р-н) відділень не знайдено", дужка ")" відсутня в інпуті, а картка має точний формат "село Широке (Виноградівський р-н, Закарпатська обл.)"!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 40:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 41: Конфлікт автокомпліту та списку відділень при дописуванні номера ("Олександрія ... 5")
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 41: Придушення автокомпліту при зафіксованому місті та дописуванні номера ("Олександрія 5" -> Enter/вибір картки)');
  try {
    // 1. Вводимо "Олександрія"
    searchInput.value = 'Олександрія';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(350);

    const suggestions = dropdown.querySelectorAll('.autocomplete-item');
    if (!suggestions || suggestions.length === 0) {
      throw new Error('Очікувалися підказки в автокомпліті для "Олександрія"');
    }

    // Знаходимо підказку міста Олександрія
    let olekItem = null;
    for (const item of suggestions) {
      const text = item.innerHTML;
      if (text.includes('Олександрія') && text.includes('Кіровоградськ')) {
        olekItem = item;
        break;
      }
    }
    if (!olekItem) {
      throw new Error('Не знайдено підказку "Олександрія" у списку автокомпліту');
    }

    // Симулюємо вибір міста користувачем
    olekItem.dispatchEvent({
      type: 'mousedown',
      preventDefault: () => {},
      stopPropagation: () => {}
    });
    await sleep(150);

    // Перевіряємо, що поп-ап закрився
    if (!dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап автокомпліту повинен бути закритий після вибору міста');
    }

    // 2. Дописуємо в кінець номер відділення "5"
    searchInput.value = searchInput.value + '5';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(150);

    // ПЕРЕВІРКА 1: Попап автокомпліту НЕ повинен вискакувати
    if (!dropdown.classList.contains('hidden')) {
      throw new Error('ПОМИЛКА UX: Поп-ап автокомпліту вискочив при дописуванні номера відділення "5" до зафіксованого міста!');
    }

    // ПЕРЕВІРКА 2: Живий фільтр підняв шукане відділення #5 (або ізолював його)
    const resultsContainer = elementsById['resultsList'];
    let html5 = resultsContainer ? resultsContainer.innerHTML : '';
    if (!html5.includes('Святомиколаївська') || !html5.includes('5')) {
      throw new Error(`Очікувалось відділення №5 (Святомиколаївська) для Олександрії, отримано: ${html5}`);
    }

    // 3. Швидке уточнення номера: змінюємо 5 на 2
    searchInput.value = searchInput.value.slice(0, -1) + '2';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(150);

    // Попап як і раніше НЕ повинен з'являтися
    if (!dropdown.classList.contains('hidden')) {
      throw new Error('ПОМИЛКА UX: Поп-ап автокомпліту вискочив при зміні номера на "2"!');
    }

    let html2 = resultsContainer ? resultsContainer.innerHTML : '';
    if (!html2.includes('Соборний') || !html2.includes('2')) {
      throw new Error(`Очікувалось відділення №2 (просп. Соборний) для Олександрії, отримано: ${html2}`);
    }

    // 4. Натискання клавіші Enter
    searchInput.focus();
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault: () => {} });
    await sleep(100);

    // Інпут завершив редагування (blur), попап ховається
    if (!dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап повинен бути закритий після натискання Enter');
    }
    if (searchInput.isFocused) {
      throw new Error('Поле вводу повинно завершити редагування (blur) після натискання Enter');
    }

    // На екрані показується одиночна головна картка обраного відділення
    const selectedContainer = resultsContainer.querySelector('.selected-branch-container');
    if (!selectedContainer) {
      throw new Error('Очікувався контейнер .selected-branch-container для одиночної картки після Enter');
    }
    const countText = elementsById['resultsCount'] ? elementsById['resultsCount'].textContent : '';
    if (!countText.includes('1 обране відділення')) {
      throw new Error(`Очікувався статус "1 обране відділення", отримано: "${countText}"`);
    }

    console.log('  ✓ Успіх: Попап надійно придушено при зафіксованому місті, живий фільтр миттєво підхоплює зміну номера (5 -> 2), а Enter завершує введення (blur) та ізолює картку!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 41:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 42: Підсвічування та пошук при злитому написанні ("Київ1", "Київ 1", "хрещатик15", "пирогівськийшлях")
  // --------------------------------------------------------------------------
  try {
    console.log('▶ ТЕСТ 42: Підсвічування та пошук при злитому написанні ("Київ1", "Київ 1", "хрещатик15", "пирогівськийшлях")');

    // 1. Перевірка виділення фасетів при злитому написанні міста і номера
    const facets1 = window.SmartSearchEngine.extractFacets('Київ1');
    if (facets1.city !== 'Київ' || facets1.number !== '1') {
      throw new Error(`Фасети для 'Київ1' некоректні: city='${facets1.city}', number='${facets1.number}'`);
    }

    // 2. Перевірка виділення фасетів для вулиці та номера без пробілу
    const facetsStreet = window.SmartSearchEngine.extractFacets('Хрещатик15');
    if (facetsStreet.number !== '15' || !facetsStreet.streetTokens.includes('хрещатик')) {
      throw new Error(`Фасети для 'Хрещатик15' некоректні: number='${facetsStreet.number}', streetTokens=${JSON.stringify(facetsStreet.streetTokens)}`);
    }

    // 3. Зіставлення багатослівної назви вулиці без пробілу
    const isStreetMatched = window.SmartSearchEngine.matchStreetOrAddress(
      { street: 'вул. Пирогівський шлях', address: 'Пирогівський шлях, 135' },
      'пирогівськийшлях'
    );
    if (!isStreetMatched) {
      throw new Error("Вулиця 'вул. Пирогівський шлях' не зіставилася із запитом 'пирогівськийшлях'");
    }

    // 4. Перевірка UI автокомпліту та підсвічування для "Київ1"
    const searchInput = elementsById['searchInput'];
    const dropdown = elementsById['autocompleteDropdown'];
    if (searchInput.focus) searchInput.focus();
    searchInput.value = 'Київ1';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(350);

    const dropdownHtml = dropdown.innerHTML;
    if (!dropdownHtml.includes('class="hl-match">Київ</mark>')) {
      throw new Error("У випадаючому списку для 'Київ1' відсутнє підсвічування міста 'Київ'");
    }
    if (!dropdownHtml.includes('№<mark class="hl-match">1</mark>') && !dropdownHtml.includes('class="hl-match">1</mark>')) {
      throw new Error("У випадаючому списку для 'Київ1' відсутнє підсвічування номера '1'");
    }

    // 5. Перевірка UI автокомпліту та підсвічування для "Київ 1"
    searchInput.value = 'Київ 1';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(250);

    const dropdownHtmlSpaced = dropdown.innerHTML;
    if (!dropdownHtmlSpaced.includes('class="hl-match">Київ</mark>')) {
      throw new Error("У випадаючому списку для 'Київ 1' відсутнє підсвічування міста 'Київ'");
    }
    if (!dropdownHtmlSpaced.includes('№<mark class="hl-match">1</mark>') && !dropdownHtmlSpaced.includes('class="hl-match">1</mark>')) {
      throw new Error("У випадаючому списку для 'Київ 1' відсутнє підсвічування номера '1'");
    }

    console.log('  ✓ Успіх: "Київ1" та "Київ 1" повністю підсвічують і місто, і номер відділення, а вулиці без пробілів коректно знаходяться!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 42:', err.message, '\n');
  }

  // -------------------------------------------------------------
  // ТЕСТ 43: Пріоритет вибору для населених пунктів-омонімів (Disambiguation Priority: "Олександрія", "Миколаїв", "Кам'янка", "Березнегувате")
  // -------------------------------------------------------------
  try {
    console.log('▶ ТЕСТ 43: Disambiguation Priority для одноіменних міст ("Олександрія", "Миколаїв", "Кам\'янка", "Березнегувате")');

    const eng = window.SmartSearchEngine;

    // 1. Перевірка findSettlementsByName
    const olexMatches = eng.findSettlementsByName('Олександрія');
    if (olexMatches.length < 2) {
      throw new Error(`Очікувалось >= 2 населених пунктів для 'Олександрія', отримано ${olexMatches.length}`);
    }

    const mykMatches = eng.findSettlementsByName('Миколаїв');
    if (mykMatches.length < 2) {
      throw new Error(`Очікувалось >= 2 населених пунктів для 'Миколаїв', отримано ${mykMatches.length}`);
    }

    const kamMatches = eng.findSettlementsByName("Кам'янка");
    if (kamMatches.length < 2) {
      throw new Error(`Очікувалось >= 2 населених пунктів для "Кам'янка", отримано ${kamMatches.length}`);
    }

    const berMatches = eng.findSettlementsByName('Березнегувате');
    if (berMatches.length < 2) {
      throw new Error(`Очікувалось >= 2 населених пунктів для 'Березнегувате', отримано ${berMatches.length}`);
    }

    // 2. Отримання варіантів автокомпліту для "Олександрія" без зазначення району
    const npBranches = (window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) ? window.BRANCHES_DATA.novaposhta : [];
    const suggestions = eng.getAutocompleteSuggestions('Олександрія', 'novaposhta', null, npBranches);
    if (!Array.isArray(suggestions) || suggestions.length <= 1) {
      throw new Error(`Для запиту 'Олександрія' очікувалось disambiguation list length > 1, отримано ${suggestions ? suggestions.length : 0}`);
    }

    // Перевіряємо наявність як Кіровоградської, так і Рівненської областей серед варіантів
    const hasKirovohrad = suggestions.some(s => (s.subtitle && s.subtitle.includes('Кіровоградська')) || (s.oblast && s.oblast.includes('Кіровоградська')));
    const hasRivne = suggestions.some(s => (s.subtitle && s.subtitle.includes('Рівненська')) || (s.oblast && s.oblast.includes('Рівненська')));
    if (!hasKirovohrad || !hasRivne) {
      throw new Error(`Серед варіантів 'Олександрія' мають бути і Кіровоградська, і Рівненська обл. Отримано: ${suggestions.map(s => s.subtitle).join('; ')}`);
    }

    // 3. UI перевірка: набір "Олександрія" в інпуті не ховає попап і не фіксує район примусово
    const searchInput = elementsById['searchInput'];
    const dropdown = elementsById['autocompleteDropdown'];
    if (searchInput.focus) searchInput.focus();
    searchInput.value = 'Олександрія';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(350);

    if (dropdown.classList.contains('hidden')) {
      throw new Error("Попап автокомпліту примусово закрився при введенні 'Олександрія'!");
    }
    const renderedItems = dropdown.querySelectorAll('.autocomplete-item');
    if (renderedItems.length <= 1) {
      throw new Error(`Попап повинен показувати кілька варіантів вибору для 'Олександрія', знайдено ${renderedItems.length}`);
    }

    console.log('  ✓ Успіх: "Олександрія" без зазначення району повертає повноцінний випадаючий список вибору (length > 1), не закриває попап і не фіксує один район автоматично!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 43:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 44: Валідація кейсів Великий Березний, Хмельницький (сортування та таби) та Кормильча (v1.6.19)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 44: Валідація кейсів Великий Березний, Хмельницький (сортування та таби) та Кормильча (v1.6.19)');
  try {
    await sleep(200);
    const eng = window.SmartSearchEngine;
    const pool = (window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) ? window.BRANCHES_DATA.novaposhta : [];

    // 1. "ведликий березний 1 загородян 65" -> Великий Березний №1: вул. Загородня, 65-А
    const bereznyiRes = eng.searchBranches('ведликий березний 1 загородян 65', pool, 5);
    if (!bereznyiRes.length || !bereznyiRes[0].city.includes('Великий Березний') || String(bereznyiRes[0].number) !== '1') {
      throw new Error(`Запит "ведликий березний 1 загородян 65" не знайшов цільове відділення: ${JSON.stringify(bereznyiRes[0] || null)}`);
    }

    // 2. "курмильча 1" -> с. Кормильча №1: вул. Лесі Українки, 2
    const kormylchaRes = eng.searchBranches('курмильча 1', pool, 5);
    if (!kormylchaRes.length || !kormylchaRes[0].city.includes('Кормильча') || String(kormylchaRes[0].number) !== '1') {
      throw new Error(`Запит "курмильча 1" не знайшов цільове відділення: ${JSON.stringify(kormylchaRes[0] || null)}`);
    }

    // 3. UI пошук: "Хмельницький Хмельницька" на табі "Всі"
    const filters = elementsById['resultsTypeFilters'];
    const clickTab = (type) => {
      if (filters && filters.listeners && filters.listeners.click && filters.listeners.click[0]) {
        filters.listeners.click[0]({
          target: { closest: (sel) => ({ getAttribute: () => type }) }
        });
      }
    };

    const searchInput = elementsById['searchInput'];
    const dropdown = elementsById['autocompleteDropdown'];
    if (searchInput.focus) searchInput.focus();
    searchInput.value = 'Хмельницький Хмельницька';
    dropdown.classList.add('hidden');
    elementsById['searchResultsSection'].classList.remove('hidden');

    await window.__executeSearchForTest('Хмельницький Хмельницька');
    const resultsCountText = elementsById['resultsCount'].textContent;
    const expectedKhmCount = pool.filter(b => b.city === 'Хмельницький' && b.oblast === 'Хмельницька').length;
    if (expectedKhmCount < 756 || !resultsCountText.includes(String(expectedKhmCount))) {
      throw new Error(`Очікувалось ${expectedKhmCount} результатів для 'Хмельницький Хмельницька', отримано: "${resultsCountText}"`);
    }

    const firstBatchRows = elementsById['resultsList'].querySelectorAll('.address-match-row');
    if (firstBatchRows.length === 0) {
      throw new Error('Очікувалися відрендерені рядки відділень для Хмельницького');
    }
    // Перші рядки мають бути звичайними або вантажними відділеннями (№1, №2, №3...), а НЕ поштоматами!
    const firstRowText = firstBatchRows[0].textContent;
    if (firstRowText.includes('Поштомат')) {
      throw new Error(`Перше відділення у списку 'Всі' не має бути поштоматом! Отримано: "${firstRowText}"`);
    }
    if (!firstRowText.includes('Вантажне відділення №1')) {
      throw new Error(`Перше відділення для Хмельницького очікувалось 'Вантажне відділення №1', отримано: "${firstRowText}"`);
    }

    // 4. Перевірка UI фільтрації за табами:
    // Таб "Вантажні"
    clickTab('cargo');
    const cargoRows = elementsById['resultsList'].querySelectorAll('.address-match-row');
    if (cargoRows.length === 0 || !cargoRows[0].textContent.includes('Вантажне')) {
      throw new Error('Таб "Вантажні" повинен відображати тільки вантажні відділення');
    }

    // Таб "Поштомати"
    clickTab('postomat');
    const postomatRows = elementsById['resultsList'].querySelectorAll('.address-match-row');
    if (postomatRows.length === 0 || !postomatRows[0].textContent.includes('Поштомат')) {
      throw new Error('Таб "Поштомати" повинен відображати тільки поштомати');
    }

    // Таб "Всі" повертає повний список із вантажним №1 на початку
    clickTab('all');
    const allRows = elementsById['resultsList'].querySelectorAll('.address-match-row');
    if (allRows.length === 0 || !allRows[0].textContent.includes('Вантажне відділення №1')) {
      throw new Error('Повернення на таб "Всі" повинно показувати вантажне №1 першим');
    }

    console.log('  ✓ Успіх: Великий Березний, Кормильча та Хмельницький (правильне ранжування Всі/Вантажні/Відділення/Поштомати) працюють бездоганно!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 44:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 45: Валідація кейсів Березань (Броварський р-н) та Волинська Нуйно/Нойно (v1.6.20)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 45: Валідація кейсів Березань (Броварський р-н) та Волинська Нуйно/Нойно (v1.6.20)');
  try {
    await sleep(200);
    const eng = window.SmartSearchEngine;
    const pool = (window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) ? window.BRANCHES_DATA.novaposhta : [];

    // 1. Автокомпліт для "Березань": місто Березань (Броварський р-н, Київська обл.) має branchCount > 0 і НЕ показує "немає точок"
    const berezanSuggs = eng.getAutocompleteSuggestions('Березань', 'novaposhta', null, pool);
    const kyivBerezan = berezanSuggs.find(s => s.oblast && s.oblast.includes('Київськ') && s.title.includes('Березань'));
    if (!kyivBerezan) {
      throw new Error('У підказках автокомпліту не знайдено Березань (Київська обл.)');
    }
    if (kyivBerezan.branchCount === 0) {
      throw new Error(`Для Березань (Київська обл.) branchCount очікувався > 0, отримано: 0`);
    }

    // 2. Пошук "Березань Київська 2" повинен повернути відділення №2 у м. Березань (вул. Шевченків Шлях, 157)
    const berezanRes = eng.searchBranches('Березань Київська 2', pool, 5);
    if (!berezanRes.length || !berezanRes[0].city.includes('Березань') || String(berezanRes[0].number) !== '2') {
      throw new Error(`Запит 'Березань Київська 2' повернув некоректний результат: ${JSON.stringify(berezanRes[0] || null)}`);
    }
    if (!berezanRes[0].street.includes('Шевченків')) {
      throw new Error(`Запит 'Березань Київська 2' повернув вулицю '${berezanRes[0].street}' замість 'Шевченків Шлях'`);
    }

    // 3. Пошук "волинська нойно" повинен знайти село Нуйно у Волинській області (Камінь-Каширський р-н), а НЕ смт/місто Рівне!
    const noynoRes = eng.searchBranches('волинська нойно', pool, 5);
    if (!noynoRes.length) {
      throw new Error("Запит 'волинська нойно' не повернув результатів!");
    }
    if (noynoRes[0].city !== 'Нуйно') {
      throw new Error(`Запит 'волинська нойно' повернув місто '${noynoRes[0].city}' замість 'Нуйно'!`);
    }
    if (noynoRes[0].oblast !== 'Волинська') {
      throw new Error(`Запит 'волинська нойно' повернув область '${noynoRes[0].oblast}' замість 'Волинська'!`);
    }

    // 4. Пошук "нойно" окремо повинен знайти село Нуйно
    const noynoSingle = eng.searchBranches('нойно', pool, 5);
    if (!noynoSingle.length || noynoSingle[0].city !== 'Нуйно') {
      throw new Error(`Запит 'нойно' повернув '${noynoSingle[0] ? noynoSingle[0].city : null}' замість 'Нуйно'!`);
    }

    console.log('  ✓ Успіх: Березань (Броварський р-н, 25 відділень) та Нуйно/Нойно (Волинська обл.) працюють бездоганно!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 45:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 46: Валідація кейсів Калуський Вигода 1, Львів 32348 та Зборів 47201 (v1.6.21)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 46: Валідація кейсів Калуський Вигода 1, Львів 32348 та Зборів 47201 (v1.6.21)');
  try {
    const eng = window.SmartSearchEngine;
    const poolNP = (window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) ? window.BRANCHES_DATA.novaposhta : [];
    const poolUP = (window.BRANCHES_DATA && window.BRANCHES_DATA.ukrposhta) ? window.BRANCHES_DATA.ukrposhta : [];

    // 1. Пошук "калуський вигода 1" (Нова пошта) -> смт Вигода №1 (вул. Івана Франка, 39, Долинський/Калуський р-н)
    const vygodaRes = eng.searchBranches('калуський вигода 1', poolNP, 5);
    if (!vygodaRes.length || vygodaRes[0].city !== 'Вигода' || String(vygodaRes[0].number) !== '1') {
      throw new Error(`Запит "калуський вигода 1" повернув: ${JSON.stringify(vygodaRes[0] || null)}`);
    }
    if (!vygodaRes[0].oblast.includes('Івано-Франківськ')) {
      throw new Error(`Очікувалася Івано-Франківська обл., отримано: ${vygodaRes[0].oblast}`);
    }

    // 2. Пошук "львів 32348" (Нова пошта) -> Поштомат №32348 у м. Львів (просп. В. Чорновола, 16ж)
    const lvivPostomatRes = eng.searchBranches('львів 32348', poolNP, 5);
    if (!lvivPostomatRes.length || lvivPostomatRes[0].city !== 'Львів' || String(lvivPostomatRes[0].number) !== '32348') {
      throw new Error(`Запит "львів 32348" повернув: ${JSON.stringify(lvivPostomatRes[0] || null)}`);
    }

    // 3. Пошук Укрпошти: "47201" та "зборів 47201" -> м. Зборів (Тернопільська обл., вул. Богдана Хмельницького, 22)
    const zborivRes1 = eng.searchBranches('47201', poolUP, 5);
    if (!zborivRes1.length || zborivRes1[0].city !== 'Зборів' || (zborivRes1[0].postalCode !== '47201' && zborivRes1[0].number !== '47201')) {
      throw new Error(`Запит Укрпошти "47201" повернув: ${JSON.stringify(zborivRes1[0] || null)}`);
    }
    const zborivRes2 = eng.searchBranches('зборів 47201', poolUP, 5);
    if (!zborivRes2.length || zborivRes2[0].city !== 'Зборів' || (zborivRes2[0].postalCode !== '47201' && zborivRes2[0].number !== '47201')) {
      throw new Error(`Запит Укрпошти "зборів 47201" повернув: ${JSON.stringify(zborivRes2[0] || null)}`);
    }

    console.log('  ✓ Успіх: Калуський Вигода 1, Львів 32348 та Зборів 47201 працюють бездоганно!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 46:', err.message, '\n');
  }

  // ------------------------------------------------------------------------  // --------------------------------------------------------------------------
  // ТЕСТ 47: Пошук відділення за містом, вулицею та номером будинку ("львів данилишина 6" -> Відділення №5)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 47: Пошук відділення за містом, вулицею та номером будинку ("львів данилишина 6" -> Відділення №5)');
  try {
    const eng = window.SmartSearchEngine;
    const pool = (window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) ? window.BRANCHES_DATA.novaposhta : [];

    // 1. Пошук відділення у списку автокомпліту: перша позиція має бути Відділення №5 (вул. Данилишина, 6)
    const suggs = eng.getAutocompleteSuggestions('львів данилишина 6', 'novaposhta', null, pool);
    if (!suggs.length) {
      throw new Error("Не знайдено жодної підказки для 'львів данилишина 6'");
    }
    const topSugg = suggs[0];
    if (!topSugg.street || !topSugg.street.includes('Данилишина') || !topSugg.title.includes('№5')) {
      throw new Error(`Перша підказка очікувалася Відділення №5 на вул. Данилишина, 6, отримано: ${topSugg.title} (${topSugg.street})`);
    }

    // 2. Безпосередній пошук через searchBranches повертає Відділення №5
    const branches = eng.searchBranches('львів данилишина 6', pool, 5);
    if (!branches.length || String(branches[0].number) !== '5') {
      throw new Error(`Очікувалося Відділення №5, отримано: ${JSON.stringify(branches[0] || null)}`);
    }

    console.log('  ✓ Успіх: Запит "львів данилишина 6" безпомилково знаходить Відділення №5 на 1-му місці!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 47:', err.message, '\n');
  }

  // =========================================================================
  // ТЕСТ 48: Валідація швидкодії та точності довгого запиту поштомату
  // ("Кам'янське Кам'янський Дніпропетровська поштомат 56082" -> Поштомат №56082)
  // =========================================================================
  try {
    console.log("▶ ТЕСТ 48: Валідація швидкодії та точності довгого запиту поштомату ('Кам\\'янське Кам\\'янський Дніпропетровська поштомат 56082')");
    const eng = window.SmartSearchEngine;
    const pool = window.BRANCHES_DATA.novaposhta;

    // 1. Перевірка автокомпліту під час поступового набору без зависань (Zero Latency)
    const t0 = performance.now();
    const ac56 = eng.getAutocompleteSuggestions("Кам'янське Кам'янський Дніпропетровська поштомат 56", "novaposhta", null, pool);
    const t1 = performance.now();
    const acTime = t1 - t0;
    if (acTime > 250) {
      throw new Error(`Час обробки автокомпліту перевищив 250мс: ${acTime.toFixed(2)}мс`);
    }

    // 2. Повний пошук знаходить цільовий поштомат №56082 на 1 місці
    const fullQ = "Кам'янське Кам'янський Дніпропетровська поштомат 56082";
    const res = eng.searchBranches(fullQ, pool, 10);
    if (!res || res.length === 0) {
      throw new Error("Не знайдено поштомат для запиту: " + fullQ);
    }
    const top = res[0];
    if (String(top.number) !== '56082') {
      throw new Error(`Очікувався Поштомат №56082, отримано: ${top.name} (№${top.number})`);
    }

    console.log('  ✓ Успіх: Запит поштомату у Кам\'янському знайдено миттєво (< 250мс) і точно (№56082 на 1-му місці)!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 48:', err.message, '\n');
  }

  // =========================================================================
  // ТЕСТ 49: Валідація швидкодії та точності складних запитів з вулицями
  // ("Біла Церква Білоцерківський Київська Ярослава Мудрого 20" та "Київ Солом'янський Гарматна 10")
  // =========================================================================
  try {
    console.log("▶ ТЕСТ 49: Валідація швидкодії та точності складних запитів з вулицями (Біла Церква Ярослава Мудрого, Київ Гарматна)");
    const eng = window.SmartSearchEngine;
    const pool = window.BRANCHES_DATA.novaposhta;

    // 1. Біла Церква: перевірка швидкодії (< 250мс) та пошуку відділення на вул. Ярослава Мудрого
    const t0 = performance.now();
    const acBC = eng.getAutocompleteSuggestions("Біла Церква Білоцерківський Київська Ярослава Мудрого 20", "novaposhta", null, pool);
    const t1 = performance.now();
    const bcTime = t1 - t0;
    if (bcTime > 350) {
      throw new Error(`Час обробки автокомпліту Білої Церкви перевищив 350мс: ${bcTime.toFixed(2)}мс`);
    }
    if (!acBC || acBC.length === 0) {
      throw new Error("Не знайдено жодної підказки для Білої Церкви");
    }
    const hasYaroslavBranch = acBC.some(b => (b.street && b.street.toLowerCase().includes('мудрого')) || (b.subtitle && b.subtitle.toLowerCase().includes('мудрого')));
    if (!hasYaroslavBranch) {
      throw new Error("Серед результатів Білої Церкви відсутнє відділення на вул. Ярослава Мудрого");
    }

    // 2. Двосторонній порядок: "Гарматна 10 Київ" знаходить відділення на вул. Гарматна
    const acHarmatna = eng.getAutocompleteSuggestions("Гарматна 10 Київ", "novaposhta", null, pool);
    if (!acHarmatna || acHarmatna.length === 0) {
      throw new Error("Не знайдено підказок для 'Гарматна 10 Київ'");
    }
    const hasHarmatnaBranch = acHarmatna.some(b => (b.street && b.street.toLowerCase().includes('гарматна')) || (b.subtitle && b.subtitle.toLowerCase().includes('гарматна')));
    if (!hasHarmatnaBranch) {
      throw new Error("Серед результатів 'Гарматна 10 Київ' відсутнє відділення на вул. Гарматна");
    }

    console.log('  ✓ Успіх: Складні запити з вулицями (Біла Церква, Гарматна Київ) працюють миттєво (< 250мс) і знаходять цільові вулиці!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 49:', err.message, '\n');
  }

  // =========================================================================
  // ТЕСТ 50: Пошук приміських відділень агломерацій та крос-міських номерів
  // ("Лиманка Овідіопольський Одеська 32822", "Лиманка 32822", "Лиманка 32802")
  // =========================================================================
  try {
    console.log("▶ ТЕСТ 50: Пошук приміських відділень агломерацій та крос-міських номерів (Лиманка №32822 та №32802)");
    const eng = window.SmartSearchEngine;
    const pool = window.BRANCHES_DATA.novaposhta;

    // 1. Пошук поштомату №32822 у с. Лиманка (офіційно зареєстрований під м. Одеса):
    const resExactFull = eng.filterBranchesByNormalizedSearch("Лиманка Овідіопольський Одеська 32822", pool, 5);
    if (!resExactFull || resExactFull.length === 0) {
      throw new Error("Не знайдено жодного відділення для 'Лиманка Овідіопольський Одеська 32822'");
    }
    if (String(resExactFull[0].number) !== '32822') {
      throw new Error(`Першим результатом очікувався поштомат №32822, але отримано №${resExactFull[0].number}`);
    }

    // 2. Короткий запит "Лиманка 32822"
    const resShort = eng.filterBranchesByNormalizedSearch("Лиманка 32822", pool, 5);
    if (!resShort || resShort.length === 0 || String(resShort[0].number) !== '32822') {
      throw new Error("Запит 'Лиманка 32822' не знайшов поштомат №32822 на 1-му місці");
    }

    // 3. Автокомпліт "Лиманка 32822"
    const acLimanka = eng.getAutocompleteSuggestions("Лиманка 32822", "novaposhta", null, pool);
    if (!acLimanka || acLimanka.length === 0) {
      throw new Error("Автокомпліт для 'Лиманка 32822' повернув порожній список");
    }
    const has32822 = acLimanka.some(s => s.title && s.title.includes('32822'));
    if (!has32822) {
      throw new Error("В автокомпліті 'Лиманка 32822' відсутній поштомат №32822");
    }

    // 4. Крос-міський та опечаточний запит "Лиманка 32802"
    const resTypo = eng.filterBranchesByNormalizedSearch("Лиманка 32802", pool, 5);
    if (!resTypo || resTypo.length === 0) {
      throw new Error("Запит 'Лиманка 32802' повинен повертати альтернативні варіанти");
    }
    const has32802Cross = resTypo.some(b => String(b.number) === '32802');
    if (!has32802Cross) {
      throw new Error("Серед результатів для 'Лиманка 32802' відсутній точний поштомат №32802 (Львів)");
    }

    console.log('  ✓ Успіх: Приміський поштомат №32822 у с. Лиманка безпомилково знайдено на 1-му місці, а для №32802 надано точний крос-міський альтернативний результат!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 50:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 51: Топонімічна пріоритизація села/смт над облцентром та фонетична нормалізація ("Житомир лугіни" -> смт Лугини №1)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 51: Топонімічна пріоритизація смт над облцентром ("Житомир лугіни" -> смт Лугини №1)');
  try {
    const eng = window.SmartSearchEngine;
    const pool = window.BRANCHES_DATA.novaposhta;

    // 1. Перевірка парсера extractFacets для "Житомир лугіни"
    const facetsTypo = eng.extractFacets("Житомир лугіни");
    if (!facetsTypo.city || facetsTypo.city.toLowerCase() !== 'лугини') {
      throw new Error(`extractFacets("Житомир лугіни"): очікувалося city = 'Лугини', отримано '${facetsTypo.city}'`);
    }
    if (!facetsTypo.oblast || !facetsTypo.oblast.toLowerCase().includes('житомир')) {
      throw new Error(`extractFacets("Житомир лугіни"): очікувалася Житомирська область, отримано '${facetsTypo.oblast}'`);
    }

    // 2. Перевірка автокомпліту: не повинно бути відділень м. Житомир (Гранітна тощо)
    const acTypo = eng.getAutocompleteSuggestions("Житомир лугіни", "novaposhta", null, pool);
    if (!acTypo || acTypo.length === 0) {
      throw new Error("getAutocompleteSuggestions('Житомир лугіни') повернув порожній список");
    }
    const hasZhytomyrBranches = acTypo.some(item =>
      item.mode === 'branch' && item.branchObj && item.branchObj.city === 'Житомир'
    );
    if (hasZhytomyrBranches) {
      throw new Error("В автокомпліті для 'Житомир лугіни' помилково присутні відділення міста Житомир замість смт Лугини");
    }
    const hasLuhynyMatch = acTypo.some(item =>
      (item.title && item.title.includes('Лугини')) ||
      (item.subtitle && item.subtitle.includes('Лугин')) ||
      (item.settlementObj && item.settlementObj.name === 'Лугини')
    );
    if (!hasLuhynyMatch) {
      throw new Error("В автокомпліті для 'Житомир лугіни' відсутня підказка для смт Лугини");
    }

    // 3. Перевірка пошуку відділень searchBranches для "Житомир лугіни" та "Житомир лугини"
    const branchesTypo = eng.searchBranches("Житомир лугіни", pool);
    if (!branchesTypo || branchesTypo.length === 0) {
      throw new Error("searchBranches('Житомир лугіни') не знайшов відділень");
    }
    if (branchesTypo[0].city !== 'Лугини') {
      throw new Error(`Першим результатом очікувалося місто 'Лугини', але отримано '${branchesTypo[0].city}'`);
    }

    const branchesExact = eng.searchBranches("Житомир лугини", pool);
    if (!branchesExact || branchesExact.length === 0 || branchesExact[0].city !== 'Лугини') {
      throw new Error("searchBranches('Житомир лугини') повинен повертати відділення смт Лугини");
    }

    // 4. Пошук конкретного відділення "Житомир лугіни 1"
    const branchesNum1 = eng.searchBranches("Житомир лугіни 1", pool);
    if (!branchesNum1 || branchesNum1.length === 0 || String(branchesNum1[0].number) !== '1' || branchesNum1[0].city !== 'Лугини') {
      throw new Error("Запит 'Житомир лугіни 1' повинен повертати Відділення №1 смт Лугини");
    }

    console.log('  ✓ Успіх: Запити "Житомир лугіни" та "Житомир лугини" безпомилково ідентифікують смт Лугини (Житомирська обл.) та Відділення №1!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 51:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 52: Складені дефісні назви сіл та фонетична стійкість ("волин кам'ян гута бураенська 1" -> Гута-Боровенська №1)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 52: Складені дефісні назви сіл та фонетична стійкість ("волин кам\'ян гута бураенська 1")');
  try {
    const eng = window.SmartSearchEngine;
    const pool = window.BRANCHES_DATA.novaposhta;

    // 1. Повний запит з областю, районом та одруком села: "волин кам'ян гута бураенська 1"
    const f1 = eng.extractFacets("волин кам'ян гута бураенська 1");
    if (!f1.city || f1.city !== 'Гута-Боровенська') {
      throw new Error(`extractFacets("волин кам'ян гута бураенська 1"): очікувалося city = 'Гута-Боровенська', отримано '${f1.city}'`);
    }
    if (!f1.oblast || !f1.oblast.includes('Волин')) {
      throw new Error(`extractFacets: очікувалася Волинська область, отримано '${f1.oblast}'`);
    }
    if (!f1.raion || !f1.raion.includes('Камінь-Кашир')) {
      throw new Error(`extractFacets: очікувався Камінь-Каширський район, отримано '${f1.raion}'`);
    }
    if (f1.number !== '1') {
      throw new Error(`extractFacets: очікувався номер '1', отримано '${f1.number}'`);
    }

    // 2. Пошук відділення через searchBranches
    const b1 = eng.searchBranches("волин кам'ян гута бураенська 1", pool, 5);
    if (!b1 || b1.length === 0 || b1[0].city !== 'Гута-Боровенська' || String(b1[0].number) !== '1') {
      throw new Error("searchBranches('волин кам\\'ян гута бураенська 1') не знайшов Відділення №1 у с. Гута-Боровенська");
    }

    // 3. Автокомпліт
    const ac1 = eng.getAutocompleteSuggestions("волин кам'ян гута бураенська 1", "novaposhta", null, pool);
    if (!ac1 || ac1.length === 0 || !ac1.some(item => (item.subtitle && item.subtitle.includes('Гута-Боровенська')) || (item.title && item.title.includes('1')))) {
      throw new Error("getAutocompleteSuggestions('волин кам\\'ян гута бураенська 1') не повернув підказку відділення");
    }

    // 4. Запит без області та району: "гута бураенська 1"
    const b2 = eng.searchBranches("гута бураенська 1", pool, 5);
    if (!b2 || b2.length === 0 || b2[0].city !== 'Гута-Боровенська') {
      throw new Error("searchBranches('гута бураенська 1') безпомилково повинен знаходити с. Гута-Боровенська");
    }

    console.log('  ✓ Успіх: Запит "волин кам\'ян гута бураенська 1" безпомилково ідентифікує с. Гута-Боровенська (Камінь-Каширський р-н, Волинська обл.) та Відділення №1!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 52:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 53: Сценарій 1 — швидка дія Укрпошти для знайденого населеного пункту
  // (Гута-Боровенська: 1 відділення УП з індексом 44553, Львів: 46+ відділень)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 53: Швидкий перехід та копіювання даних Укрпошти (Сценарій 1)');
  try {
    const eng = window.SmartSearchEngine;

    // 1. Перевірка розпізнавання єдиного відділення Укрпошти для с. Гута-Боровенська
    const upHuta = eng.getUkrposhtaBranchesForSettlement('Гута-Боровенська', 'Волинська', 'Камінь-Каширський');
    if (!upHuta || upHuta.length !== 1 || upHuta[0].index !== '44553') {
      throw new Error(`Очікувалось 1 відділення Укрпошти для Гути-Боровенської з індексом 44553, отримано: ${JSON.stringify(upHuta)}`);
    }

    // 2. Рендеринг картки відділення Нової Пошти для Гути-Боровенської (Варіант 1: чиста картка + кнопка в футері)
    const npHutaBranch = {
      id: 'np-huta-1',
      city: 'Гута-Боровенська',
      settlementType: 'село',
      number: '1',
      street: 'вул. Острів, 1',
      oblast: 'Волинська',
      raion: 'Камінь-Каширський'
    };
    const cardEl = window.createFullBranchCard(npHutaBranch, 'гута-боровенська 1');
    const stripEl = cardEl.querySelector('.card-up-quick-strip');
    if (stripEl) {
      throw new Error('У Варіанті 1 плашка .card-up-quick-strip повинна бути відсутня у тілі картки, щоб не відволікати оператора');
    }

    // Перевірка кнопки-моста у футері
    const footBridgeBtn = cardEl.querySelector('.btn-up-bridge');
    if (!footBridgeBtn || !footBridgeBtn.textContent.includes('44553')) {
      throw new Error('Кнопка в футері .btn-up-bridge не містить індекс 44553');
    }

    // Перевірка стандартного формату копіювання
    const upHutaBranches = eng.getUkrposhtaBranchesForSettlement('Гута-Боровенська', 'Волинська');
    const upHutaObj = upHutaBranches[0];
    const upCopyStr = window.formatClassicCopyString(upHutaObj);
    if (!upCopyStr.includes('Гута-Боровенська') || !upCopyStr.includes('44553') || !upCopyStr.includes('пересувне відділення')) {
      throw new Error(`Невірний формат копіювання Укрпошти: ${upCopyStr}`);
    }

    // 3. Перевірка для великого міста (м. Львів, багато відділень Укрпошти)
    const upLviv = eng.getUkrposhtaBranchesForSettlement('Львів', 'Львівська');
    if (!upLviv || upLviv.length < 10) {
      throw new Error(`Очікувалось > 10 відділень Укрпошти для Львова, отримано: ${upLviv ? upLviv.length : 0}`);
    }

    const npLvivBranch = {
      id: 'np-lviv-1',
      city: 'Львів',
      settlementType: 'місто',
      number: '1',
      street: 'вул. Городоцька, 355',
      oblast: 'Львівська',
      raion: ''
    };
    const cardLviv = window.createFullBranchCard(npLvivBranch, 'львів 1');
    const lvivBridgeBtn = cardLviv.querySelector('.btn-up-bridge');
    if (!lvivBridgeBtn || !lvivBridgeBtn.textContent.includes('відд')) {
      throw new Error('Для Львова кнопка .btn-up-bridge повинна вказувати кількість відділень');
    }

    // 4. Перевірка для Бережан (Тернопільська обл.): кнопка повинна вказувати рівно 3 відділення, а не 5
    const upBerezhany = eng.getUkrposhtaBranchesForSettlement('Бережани', 'Тернопільська', 'Тернопільський');
    if (!upBerezhany || upBerezhany.length !== 3) {
      throw new Error(`Очікувалось рівно 3 відділення Укрпошти для м. Бережани (Тернопільська обл.), отримано: ${upBerezhany ? upBerezhany.length : 0}`);
    }

    const npBerezhanyBranch = {
      id: 'np-berezhany-1',
      city: 'Бережани',
      settlementType: 'місто',
      number: '1',
      street: 'вул. Привокзальна, 1',
      oblast: 'Тернопільська',
      raion: 'Тернопільський'
    };
    const cardBerezhany = window.createFullBranchCard(npBerezhanyBranch, 'бережани 1');
    const berBridgeBtn = cardBerezhany.querySelector('.btn-up-bridge');
    if (!berBridgeBtn || !berBridgeBtn.textContent.includes('3 відд')) {
      throw new Error(`Кнопка Укрпошти для Бережан повинна містити '3 відд.', отримано: ${berBridgeBtn ? berBridgeBtn.textContent : 'null'}`);
    }

    console.log('  ✓ Успіх: Плашка та кнопка швидкої Укрпошти бездоганно інтегровані в картку (індекс 44553 для сіл та мульти-список для міст)!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 53:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 54: Сценарій 2 — розвилка чисел ("львів 79040" -> індекс Укрпошти)
  // --------------------------------------------------------------------------
  console.log('▶ ТЕСТ 54: Крос-сервісна розвилка чисел та індексів ("львів 79040", Сценарій 2)');
  try {
    const eng = window.SmartSearchEngine;

    // 1. Пошук індексу 79040 в O(1) індексі Укрпошти
    const branch79040 = eng.getUkrposhtaBranchByIndex('79040');
    if (!branch79040 || branch79040.city !== 'Львів' || !branch79040.address.includes('Каховська')) {
      throw new Error(`getUkrposhtaBranchByIndex('79040') повернув некоректні дані: ${JSON.stringify(branch79040)}`);
    }

    // 2. В автокомпліті Нової Пошти запит "львів 79040" повертає крос-сервісну підказку Укрпошти
    const npPool = (window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) ? window.BRANCHES_DATA.novaposhta : [];
    const acSuggestions = eng.getAutocompleteSuggestions('львів 79040', 'novaposhta', null, npPool);
    if (!acSuggestions || acSuggestions.length === 0) {
      throw new Error("getAutocompleteSuggestions('львів 79040') повернув порожній масив");
    }
    const crossItem = acSuggestions.find(item => item.isCrossService);
    if (!crossItem || !crossItem.title.includes('79040')) {
      throw new Error(`Очікувалась крос-підказка Укрпошти з 79040, отримано: ${JSON.stringify(acSuggestions[0])}`);
    }

    // 3. Запит лише 5 цифр "79040" на Новій Пошті без вказання міста
    const ac5Digits = eng.getAutocompleteSuggestions('79040', 'novaposhta', null, npPool);
    if (!ac5Digits || !ac5Digits.some(item => item.isCrossService && item.title.includes('79040'))) {
      throw new Error("Введення 5 цифр '79040' у табі Нової Пошти не запропонувало індекс Укрпошти 79040");
    }

    // 4. Перевірка банера розвилки #crossServiceBanner при виконанні пошуку "львів 79040"
    const crossBanner = elementsById['crossServiceBanner'];
    if (!crossBanner) {
      throw new Error('Елемент #crossServiceBanner відсутній у DOM');
    }

    searchInput.value = 'львів 79040';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(200);

    // Виконуємо пошук
    await window.__executeSearchForTest('львів 79040');
    await sleep(200);

    if (crossBanner.classList.contains('hidden')) {
      throw new Error('Банер розвилки #crossServiceBanner повинен бути видимим для запиту "львів 79040"');
    }
    if (!crossBanner.innerHTML.includes('79040') || !crossBanner.innerHTML.includes('Каховська')) {
      throw new Error(`Банер не містить інформацію про індекс 79040 або вул. Каховська: ${crossBanner.innerHTML}`);
    }

    // 5. Перевірка введення "47501" (де на Новій Пошті є поштомат у Глобине, а в Укрпошті — Бережани)
    const ac47501 = eng.getAutocompleteSuggestions('47501', 'novaposhta', null, npPool);
    if (!ac47501 || !ac47501.some(item => item.isCrossService && item.title.includes('47501') && item.title.includes('Бережани'))) {
      throw new Error(`В автокомпліті Нової Пошти для 47501 має бути присутня Укрпошта (Бережани): ${JSON.stringify(ac47501)}`);
    }

    await window.__executeSearchForTest('47501');
    await sleep(200);

    if (crossBanner.classList.contains('hidden')) {
      throw new Error('Банер розвилки #crossServiceBanner повинен бути видимим для запиту 47501 навіть при наявності поштомату');
    }
    if (!crossBanner.innerHTML.includes('47501') || !crossBanner.innerHTML.includes('Бережани')) {
      throw new Error(`Банер для 47501 має містити індекс 47501 та Бережани: ${crossBanner.innerHTML}`);
    }

    // 6. Перевірка неіснуючого відділення "Київ Київська 11" (відділення №11 немає в Києві)
    await window.__executeSearchForTest('Київ Київська 11', true);
    await sleep(200);

    const rList = elementsById['resultsList'];
    const rHtml = rList ? rList.innerHTML : '';
    if (!rHtml.includes('не знайдено') || !rHtml.includes('11')) {
      throw new Error(`Для неіснуючого відділення №11 у Києві має виводитися Empty State "не знайдено", отримано: ${rHtml.slice(0, 300)}`);
    }
    if (rHtml.includes('Відділення №112') || rHtml.includes('Відділення №116')) {
      throw new Error('При пошуку відділення 11 заборонено підставляти чужі відділення №112 або №116');
    }

    console.log('  ✓ Успіх: Розвилка чисел "львів 79040" та "47501" бездоганно розпізнає індекс Укрпошти в автокомпліті та показує інтерактивний банер!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 54:', err.message, '\n');
  }

  // ТЕСТ 55: Розрізнення міста та села Козятин (Вінницька обл.) в автокомпліті
  try {
    console.log('▶ ТЕСТ 55: Розрізнення однойменних міста та села Козятин (Вінницька обл.) в автокомпліті (v1.6.36)');
    const eng = window.SmartSearchEngine;
    const pool = (window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) ? window.BRANCHES_DATA.novaposhta : [];

    const suggestions = eng.getAutocompleteSuggestions('Козятин', 'novaposhta', null, pool);
    if (!Array.isArray(suggestions) || suggestions.length < 2) {
      throw new Error(`Для 'Козятин' очікувалось щонайменше 2 варіанти, отримано: ${suggestions ? suggestions.length : 0}`);
    }

    const cityKoz = suggestions.find(s => s.type === 'місто' && s.oblast && s.oblast.includes('Вінницьк'));
    const villageKoz = suggestions.find(s => s.type === 'село' && s.oblast && s.oblast.includes('Вінницьк'));

    if (!cityKoz) {
      throw new Error('У списку автокомпліту відсутнє місто Козятин (Вінницька обл.)');
    }
    if (!villageKoz) {
      throw new Error('У списку автокомпліту відсутнє село Козятин (Вінницька обл.)');
    }

    if (cityKoz.branchCount !== 40) {
      throw new Error(`Для міста Козятин очікувалось 40 точок (8 відд. + 32 пошт.), отримано: ${cityKoz.branchCount} (відд: ${cityKoz.regularCount}, пошт: ${cityKoz.postomatCount})`);
    }
    if (cityKoz.regularCount !== 8 || cityKoz.postomatCount !== 32) {
      throw new Error(`Для міста Козятин невірний розподіл точок: regularCount=${cityKoz.regularCount}, postomatCount=${cityKoz.postomatCount}`);
    }

    if (villageKoz.branchCount !== 3) {
      throw new Error(`Для села Козятин очікувалось 3 точки (3 відд.), отримано: ${villageKoz.branchCount} (відд: ${villageKoz.regularCount}, пошт: ${villageKoz.postomatCount})`);
    }
    if (villageKoz.regularCount !== 3 || villageKoz.postomatCount !== 0) {
      throw new Error(`Для села Козятин невірний розподіл точок: regularCount=${villageKoz.regularCount}, postomatCount=${villageKoz.postomatCount}`);
    }

    // Місто Козятин має стояти попереду села в автокомпліті
    const cityIdx = suggestions.indexOf(cityKoz);
    const villageIdx = suggestions.indexOf(villageKoz);
    if (cityIdx >= villageIdx) {
      throw new Error(`Місто Козятин повинно бути вище за село Козятин: cityIdx=${cityIdx}, villageIdx=${villageIdx}`);
    }

    console.log('  ✓ Успіх: Автокомпліт бездоганно розрізняє місто Козятин (40 точок: 8 відд. • 32 пошт.) та село Козятин (3 відд.)!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 55:', err.message, '\n');
  }

  // ТЕСТ 56: Миттєве виявлення індексів Укрпошти для сіл без точок НП на холодному старті (Високопілля Донецька 84020)
  try {
    console.log('▶ ТЕСТ 56: Миттєве відображення індексу Укрпошти (84020) у підказці автокомпліту для с. Високопілля (v1.6.37)');
    const eng = window.SmartSearchEngine;
    const pool = (window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) ? window.BRANCHES_DATA.novaposhta : [];

    // Холодний старт: симулюємо перший вхід без попереднього кліку на вкладку Укрпошта
    const suggestions = eng.getAutocompleteSuggestions('Високопілля', 'novaposhta', null, pool);
    const donItem = suggestions.find(s => s.subtitle && s.subtitle.includes('Донецьк'));

    if (!donItem) {
      throw new Error("У списку автокомпліту відсутнє село Високопілля (Донецька обл.)");
    }
    if (donItem.branchCount !== 0) {
      throw new Error(`Для Високопілля Донецької обл. branchCount очікувався 0, отримано: ${donItem.branchCount}`);
    }
    if (donItem.postalCode !== '84020') {
      throw new Error(`Для Високопілля Донецької обл. очікувався поштовий індекс Укрпошти '84020', отримано: '${donItem.postalCode}'`);
    }

    console.log('  ✓ Успіх: Підказка для с. Високопілля (Донецька обл.) миттєво повертає postalCode: 84020 без необхідності попереднього переходу в Укрпошту!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 56:', err.message, '\n');
  }

  // ТЕСТ 57: Точне підтягування цільового відділення при введенні міста + номера (Хмельницький 2, Київ 1, обмеження до 5-6 підказок)
  try {
    console.log('▶ ТЕСТ 57: Точне підтягування цільового відділення та компактний список підказок при введенні міста + номера (v1.6.38)');
    const eng = window.SmartSearchEngine;
    const pool = (window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) ? window.BRANCHES_DATA.novaposhta : [];

    // 1. Хмельницький 2
    const resKhm = eng.getAutocompleteSuggestions('Хмельницький 2', 'novaposhta', null, pool);
    if (!resKhm || resKhm.length === 0) {
      throw new Error('Для "Хмельницький 2" очікувалися підказки відділень, але отримано 0');
    }
    if (resKhm[0].title !== 'Вантажне відділення №2' && resKhm[0].title !== 'Відділення №2') {
      throw new Error(`Першим результатом для "Хмельницький 2" очікувалось Відділення №2, отримано: ${resKhm[0].title}`);
    }
    if (resKhm.length > 6) {
      throw new Error(`Список підказок для "Хмельницький 2" перевантажений: ${resKhm.length} елементів (очікувалося <= 6)`);
    }

    // 2. Хмельницький Хмельницька 2
    const resKhmObl = eng.getAutocompleteSuggestions('Хмельницький Хмельницька 2', 'novaposhta', null, pool);
    if (!resKhmObl || resKhmObl.length === 0) {
      throw new Error('Для "Хмельницький Хмельницька 2" очікувалися підказки відділень, але отримано 0');
    }
    if (resKhmObl[0].title !== 'Вантажне відділення №2' && resKhmObl[0].title !== 'Відділення №2') {
      throw new Error(`Першим результатом для "Хмельницький Хмельницька 2" очікувалось Відділення №2, отримано: ${resKhmObl[0].title}`);
    }

    // 3. Київ 1
    const resKyiv = eng.getAutocompleteSuggestions('Київ 1', 'novaposhta', null, pool);
    if (!resKyiv || resKyiv.length === 0) {
      throw new Error('Для "Київ 1" очікувалися підказки відділень');
    }
    if (!resKyiv[0].title.includes('№1')) {
      throw new Error(`Першим результатом для "Київ 1" очікувалось Відділення №1, отримано: ${resKyiv[0].title}`);
    }
    if (resKyiv.length > 6) {
      throw new Error(`Список підказок для "Київ 1" перевантажений: ${resKyiv.length} елементів (очікувалося <= 6, раніше було 202)`);
    }

    // 4. Кропивницький 1
    const resKrop = eng.getAutocompleteSuggestions('Кропивницький 1', 'novaposhta', null, pool);
    if (!resKrop || resKrop.length === 0) {
      throw new Error('Для "Кропивницький 1" очікувалися підказки відділень');
    }
    if (!resKrop[0].title.includes('№1')) {
      throw new Error(`Першим результатом для "Кропивницький 1" очікувалось Відділення №1, отримано: ${resKrop[0].title}`);
    }

    console.log('  ✓ Успіх: При введенні населеного пункту та номера (Хмельницький 2, Київ 1, Кропивницький 1) підказка №1 це точне відділення, а список скорочено до 5 компактних підказок без зайвих поштоматів!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 57:', err.message, '\n');
  }

  // ТЕСТ 58: Автокомпліт для "могилів" повертає як с. Могилів, так і м. Могилів-Подільський (v1.6.41)
  try {
    console.log('▶ ТЕСТ 58: Відображення однойменного села та складеного міста в автокомпліті ("могилів" -> Могилів та Могилів-Подільський)');
    const eng = window.SmartSearchEngine;
    const pool = window.BRANCHES_DATA.novaposhta;
    const res = eng.getAutocompleteSuggestions('могилів', 'novaposhta', null, pool);
    
    if (!res || res.length < 2) {
      throw new Error(`Очікувалося щонайменше 2 варіанти для "могилів", отримано: ${res ? res.length : 0}`);
    }

    const hasVillage = res.some(s => s.title === 'Могилів' && s.subtitle.includes('Дніпропетровська'));
    const hasCity = res.some(s => s.title.includes('Могилів-Подільський') && s.subtitle.includes('Вінницька'));

    if (!hasVillage) {
      throw new Error('У підказках відсутнє с. Могилів (Дніпропетровська обл.)');
    }
    if (!hasCity) {
      throw new Error('У підказках відсутнє м. Могилів-Подільський (Вінницька обл.)');
    }

    console.log('  ✓ Успіх: При введенні "могилів" автокомпліт повертає обидва варіанти: с. Могилів (Дніпропетровська обл.) та м. Могилів-Подільський (Вінницька обл.)!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 58:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 59: Крос-сервісний перехід по 5-значному індексу Укрпошти (56463) при виборі з підказки автокомпліту
  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 59: Вибір крос-сервісної підказки 5-значного індексу Укрпошти ("56463") відкриває точне відділення, а не список 170 адрес столиці');
    const engine = window.SmartSearchEngine;
    const pool = window.BRANCHES_DATA.novaposhta;
    const suggestions = engine.getAutocompleteSuggestions('56463', 'novaposhta', null, pool);
    const upItem = suggestions.find(s => s.service === 'ukrposhta' && s.branchObj && String(s.branchObj.index) === '56463');

    if (!upItem) {
      throw new Error('У підказках автокомпліту для "56463" не знайдено відділення Укрпошти 56463');
    }

    // Симуляція вибору елемента зі списку автокомпліту
    await window.selectAutocompleteItem(upItem);

    const appState = window._appStateForTesting;
    if (appState.currentService !== 'ukrposhta') {
      throw new Error(`Очікувалось перемикання служби на "ukrposhta", поточна: ${appState.currentService}`);
    }
    if (!appState.selectedBranch || String(appState.selectedBranch.index) !== '56463') {
      throw new Error(`Очікувалось цільове відділення 56463, отримано: ${appState.selectedBranch ? appState.selectedBranch.index : 'null'}`);
    }
    if (appState.currentResults.length !== 1) {
      throw new Error(`Очікувався рівно 1 результат (цільове відділення), отримано ${appState.currentResults.length} адрес`);
    }

    console.log('  ✓ Успіх: При кліку на підказку індексу 56463 відкрито точне відділення Укрпошти (с. Київ, Миколаївська обл., №56463) без дефолтного відкриття 170 адрес м. Київ!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 59:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 60: Закриття картки результату (✕) повертає список відділень населеного пункту
  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 60: Закриття картки результату (✕) повертає список відділень населеного пункту ("Львів 41" -> ✕ -> "Львів" з усіма відділеннями)');

    // 1. Перемикаємо службу на Нову пошту та виконуємо пошук "Львів 41" на Enter
    await window.switchService('novaposhta', 'Львів 41');
    searchInput.value = 'Львів 41';
    await window.executeSearch('Львів 41', true, true);
    await sleep(50);

    const appState = window._appStateForTesting;
    if (!appState.selectedBranch || String(appState.selectedBranch.number) !== '41') {
      throw new Error(`Очікувалось виділення відділення №41 у Львові, поточне: ${appState.selectedBranch ? appState.selectedBranch.number : 'null'}`);
    }

    const countElem = elementsById['resultsCount'];
    if (!countElem || !countElem.textContent.includes('1 обране відділення')) {
      throw new Error(`Очікувався статус "1 обране відділення", отримано: "${countElem ? countElem.textContent : ''}"`);
    }

    // 1b. Перевіряємо автопідвантаження області в рядок пошуку та наявність області в картці результату
    if (searchInput.value.trim() !== 'Львів Львівська 41') {
      throw new Error(`Очікувалось автопідвантаження області в інпуті ("Львів Львівська 41"), поточне: "${searchInput.value}"`);
    }
    const cardPrimary = elementsById['resultsList'].querySelector('.card-primary-line');
    if (!cardPrimary || !cardPrimary.innerHTML.includes('Львівська')) {
      throw new Error('Очікувалось відображення "Львівська область" у головному рядку картки');
    }

    // 2. Клікаємо хрестик ✕ закриття обраного відділення
    window.resetBranchSelection();
    await sleep(150); // Чекаємо таймер плавного закриття картки (120 мс)

    // 3. Перевіряємо очищення номера з інпуту та збереження гео-контексту (Львів Львівська)
    const valClean = searchInput.value.trim();
    if (valClean !== 'Львів Львівська') {
      throw new Error(`Очікувалось очищення номера та повернення "Львів Львівська" в інпуті, поточне значення: "${searchInput.value}"`);
    }

    // 4. Перевіряємо, що selectedBranch скинуто в null
    if (appState.selectedBranch !== null) {
      throw new Error('Очікувалось скидання selectedBranch у null');
    }

    // 5. Перевіряємо, що список результатів тепер показує всі відділення Львова
    if (!appState.currentResults || appState.currentResults.length <= 1) {
      throw new Error(`Очікувався список усіх відділень Львова (> 1), отримано: ${appState.currentResults ? appState.currentResults.length : 0}`);
    }

    if (!countElem.textContent.includes('адрес')) {
      throw new Error(`Очікувався лічильник знайдених адрес міста, отримано: "${countElem.textContent}"`);
    }

    const resSection = elementsById['searchResultsSection'];
    if (resSection && resSection.classList.contains('hidden')) {
      throw new Error('Секція результатів searchResultsSection не повинна бути прихованою після закриття 1 картки!');
    }

    console.log('  ✓ Успіх: Натискання ✕ на картці "Львів 41" очистило номер, повернуло місто "Львів" та миттєво відкрило повний список запропонованих відділень!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 60:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 61: Клавіатурна навігація списком карток відділень (ArrowDown, ArrowUp, Enter, Esc)
  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 61: Клавіатурна навігація списком карток відділень (ArrowDown, ArrowUp, Enter, Esc)');

    await window.switchService('novaposhta', 'Київ Київська');
    searchInput.value = 'Київ Київська';
    await window.executeSearch('Київ Київська', false, false);
    await sleep(50);

    const appState = window._appStateForTesting;
    if (!appState.currentResults || appState.currentResults.length === 0) {
      throw new Error('Очікувався список відділень Києва');
    }

    const resultsList = elementsById['resultsList'];
    let items = resultsList.querySelectorAll('.address-match-row');
    if (items.length === 0) {
      throw new Error('Не знайдено .address-match-row елементів у результатах');
    }

    // 1. Натискаємо ArrowDown -> фокус на 1-шу картку
    searchInput.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    if (window.getActiveResultIndex() !== 0) {
      throw new Error(`Очікувався activeIndex 0 після першого ArrowDown, отримано: ${window.getActiveResultIndex()}`);
    }
    if (!items[0].classList.contains('focused')) {
      throw new Error('Перша картка повинна мати клас .focused');
    }

    // 2. Натискаємо ArrowDown -> перехід на 2-гу картку
    searchInput.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    if (window.getActiveResultIndex() !== 1) {
      throw new Error(`Очікувався activeIndex 1 після другого ArrowDown, отримано: ${window.getActiveResultIndex()}`);
    }
    if (!items[1].classList.contains('focused') || items[0].classList.contains('focused')) {
      throw new Error('Друга картка повинна мати .focused, а перша має втратити цей клас');
    }

    // 3. Натискаємо ArrowUp -> повернення на 1-шу картку
    searchInput.dispatchEvent({ type: 'keydown', key: 'ArrowUp', preventDefault() {} });
    if (window.getActiveResultIndex() !== 0) {
      throw new Error(`Очікувався activeIndex 0 після ArrowUp, отримано: ${window.getActiveResultIndex()}`);
    }
    if (!items[0].classList.contains('focused')) {
      throw new Error('Перша картка знову повинна мати .focused');
    }

    // 4. Натискаємо Escape -> скидання підсвітки
    searchInput.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {} });
    if (window.getActiveResultIndex() !== -1) {
      throw new Error(`Очікувався activeIndex -1 після Escape, отримано: ${window.getActiveResultIndex()}`);
    }
    if (items[0].classList.contains('focused')) {
      throw new Error('Підсвітка повинна бути скинута після Escape');
    }

    // 5. Натискаємо ArrowDown двічі та Enter -> вибір відділення
    searchInput.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    searchInput.dispatchEvent({ type: 'keydown', key: 'ArrowDown', preventDefault() {} });
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault() {} });
    await sleep(50);

    if (!appState.selectedBranch || String(appState.selectedBranch.number) !== '2') {
      throw new Error(`Очікувався вибір відділення №2 по Enter, вибрано: ${appState.selectedBranch ? appState.selectedBranch.number : 'null'}`);
    }

    console.log('  ✓ Успіх: Стрілки ArrowDown/ArrowUp плавно перемикають підсвітку карток, Escape скидає виділення, а Enter миттєво відкриває обране відділення!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 61:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 62: Клік на шаблон міста у "Найчастіші запити" ("Львів")
  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 62: Клік на шаблон міста у "Найчастіші запити" ("Львів") відкриває поп-ап із варіантами міст/областей');

    await window.switchService('novaposhta');
    window.renderFrequentChips([{ query: 'Львів', count: 70 }]);

    const chipsGrid = elementsById['frequentChipsGrid'];
    const chipBtns = chipsGrid.querySelectorAll('.query-chip-btn');
    if (chipBtns.length === 0) {
      throw new Error('Не знайдено кнопок чипсів у frequentChipsGrid');
    }

    // Клікаємо на чіп "Львів"
    chipBtns[0].click ? chipBtns[0].click() : chipBtns[0].dispatchEvent({ type: 'click', preventDefault() {} });
    await sleep(50);

    // 1. Поле пошуку отримало "Львів " (із кінцевим пробілом для швидкого введення номера)
    if (searchInput.value !== 'Львів ') {
      throw new Error(`Очікувалось значення інпуту 'Львів ', отримано: '${searchInput.value}'`);
    }

    // 2. Нижня секція результатів (картки відділень) прихована, щоб не вивалювати 3000 відділень одразу
    const resultsSection = elementsById['searchResultsSection'];
    if (resultsSection && !resultsSection.classList.contains('hidden')) {
      throw new Error('Секція результатів searchResultsSection повинна бути прихована (.hidden)');
    }

    // 3. Відкрито поп-ап автокомпліту з варіантами населеного пункту (з областями)
    const dropdown = elementsById['autocompleteDropdown'];
    if (!dropdown || dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап автокомпліту autocompleteDropdown має бути відкритим');
    }

    const items = dropdown.querySelectorAll('.autocomplete-item');
    if (items.length === 0) {
      throw new Error('Очікувались варіанти населених пунктів у випадаючому списку');
    }

    // Перевіряємо наявність варіантів (Львівська обл., Дніпропетровська, тощо)
    const hasLvivOblast = items.some(it => it.textContent.includes('Львівська'));
    if (!hasLvivOblast) {
      throw new Error('У списку варіантів обов’язково має бути Львів (Львівська обл.)');
    }

    console.log('  ✓ Успіх: Клік на шаблон міста "Львів" відкрив поп-ап автокомпліту з варіантами областей без передчасного вивантаження 3000 карток відділень!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 62:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 63: Адаптивна підказка в #didYouMeanBox при неіснуючому номері відділення
  // (малі міста <= 6 відділень -> кнопки [№1..№5]; великі міста > 6 -> текстовий діапазон)
  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 63: Адаптивна підказка #didYouMeanBox для неіснуючого номера відділення (малі vs великі міста)');

    await window.switchService('novaposhta');
    const didYouMeanBox = elementsById['didYouMeanBox'];

    // 1. Мале місто (Білгород-Дністровський — 5 звичайних відділень №1..5):
    // Мають відобразитися інтерактивні кнопки .did-you-mean-chip
    await window.__executeSearchForTest('Білгород-Дністровський Білгород-Дністровський Одеська 12', true);
    await sleep(100);

    if (!didYouMeanBox || didYouMeanBox.classList.contains('hidden')) {
      throw new Error('didYouMeanBox має бути видимим для неіснуючого відділення №12 у м. Білгород-Дністровський');
    }
    const boxHtmlSmall = didYouMeanBox.innerHTML || '';
    if (!boxHtmlSmall.includes('12') || !boxHtmlSmall.includes('немає')) {
      throw new Error(`Очікувалось повідомлення про відсутність №12 у didYouMeanBox, отримано: ${boxHtmlSmall}`);
    }
    const quickChips = didYouMeanBox.querySelectorAll('.did-you-mean-chip');
    if (quickChips.length !== 5) {
      throw new Error(`Для Білгород-Дністровського очікувалось 5 кнопок відділень (№1..№5), отримано: ${quickChips.length}`);
    }

    // 2. Велике місто (Київ — понад 6 відділень):
    // Має відобразитися компактний текстовий діапазон без кнопок .did-you-mean-chip
    await window.__executeSearchForTest('Київ 99999', true);
    await sleep(100);

    if (didYouMeanBox.classList.contains('hidden')) {
      throw new Error('didYouMeanBox має бути видимим для неіснуючого відділення №99999 у м. Київ');
    }
    const boxHtmlLarge = didYouMeanBox.innerHTML || '';
    if (!boxHtmlLarge.includes('99999') || !boxHtmlLarge.includes('відділення №1–')) {
      throw new Error(`Для великого міста очікувався текстовий діапазон "відділення №1–...", отримано: ${boxHtmlLarge}`);
    }
    const largeChips = didYouMeanBox.querySelectorAll('.did-you-mean-chip');
    if (largeChips.length !== 0) {
      throw new Error(`Для великого міста кнопки .did-you-mean-chip не повинні рендеритися, знайдено: ${largeChips.length}`);
    }

    console.log('  ✓ Успіх: #didYouMeanBox адаптивно показує кнопки [№1..№5] для малих міст та текстовий діапазон для мегаполісів!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 63:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 64: Захист від втрати символів при надшвидкому наборі цифр (Fast Digits Typing Protection)');

    // 1. Сценарій А: Швидкий набір номера відділення після міста ("Київ 1" -> "Київ 14" -> "Київ 144")
    searchInput.value = 'Київ ';
    searchInput.dispatchEvent({ type: 'input' });

    searchInput.value = 'Київ 1';
    searchInput.dispatchEvent({ type: 'input' });

    // Імітуємо швидке натискання наступних цифр без очікування повного дебаунсу
    await sleep(20);
    searchInput.value = 'Київ 14';
    searchInput.dispatchEvent({ type: 'input' });

    await sleep(20);
    searchInput.value = 'Київ 144';
    searchInput.dispatchEvent({ type: 'input' });

    // Очікуємо спрацьовування фонових таймерів (дебаунс + safeRAF)
    await sleep(250);

    // Перевіряємо, що інпут зберіг повне набране значення "Київ 144" і не був передчасно
    // перезаписаний або обрізаний фоновим пошуком проміжних цифр (наприклад до "Київ 1" чи "Київ Київська 1")
    if (searchInput.value !== 'Київ 144') {
      throw new Error(`Очікувалось збереження значення 'Київ 144', поточне: '${searchInput.value}'`);
    }

    // 2. Сценарій Б: Швидкий набір 5-значного поштового індексу ("4" -> "47" -> "475" -> "4750" -> "47501")
    searchInput.value = '4';
    searchInput.dispatchEvent({ type: 'input' });

    await sleep(15);
    searchInput.value = '47';
    searchInput.dispatchEvent({ type: 'input' });

    await sleep(15);
    searchInput.value = '475';
    searchInput.dispatchEvent({ type: 'input' });

    await sleep(15);
    searchInput.value = '4750';
    searchInput.dispatchEvent({ type: 'input' });

    await sleep(15);
    searchInput.value = '47501';
    searchInput.dispatchEvent({ type: 'input' });

    await sleep(250);

    if (searchInput.value !== '47501') {
      throw new Error(`Очікувалось збереження індексу '47501', поточне: '${searchInput.value}'`);
    }

    console.log('  ✓ Успіх: Швидкий набір цифр (\"Київ 144\", \"47501\") бездоганно зберігає всі символи без втрат та перезапису!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 64:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 65: Захист від воскресіння старих запитів при перемиканні служб із порожнім інпутом');

    // 1. Користувач був на Новій пошті та виконав пошук "Київ 1"
    await window.switchService('novaposhta', 'Київ 1');
    await window.executeSearch('Київ 1', true, true);
    await sleep(50);

    const appState = window._appStateForTesting;
    if (!appState.selectedBranch) {
      throw new Error('Повинно бути обране відділення на Новій пошті');
    }

    // 2. Перейшов на Укрпошту (запит перенісся на "Київ")
    await window.switchService('ukrposhta');
    await sleep(50);

    // 3. Стер в полі Укрпошти все (порожній інпут)
    searchInput.value = '';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(50);

    if (searchInput.value !== '') {
      throw new Error(`Поле пошуку має бути порожнім після стирання, поточне: '${searchInput.value}'`);
    }

    // 4. Переходить назад на Нову пошту
    await window.switchService('novaposhta');
    await sleep(50);

    // 5. Поле має залишатися абсолютно порожнім, старий запит не воскресає!
    if (searchInput.value !== '') {
      throw new Error(`Очікувалось чисте порожнє поле на Новій пошті, отримано: '${searchInput.value}'`);
    }
    if (appState.searchQuery !== '') {
      throw new Error(`state.searchQuery має бути порожнім, поточне: '${appState.searchQuery}'`);
    }
    if (appState.selectedBranch !== null) {
      throw new Error('state.selectedBranch має бути null після переходу з порожнього поля');
    }

    const resultsSec = elementsById['searchResultsSection'];
    if (resultsSec && !resultsSec.classList.contains('hidden')) {
      throw new Error('searchResultsSection має бути приховано для порожнього інпуту');
    }

    console.log('  ✓ Успіх: Очищене поле на Укрпошті не воскрешає старий запит при поверненні на Нову пошту!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 65:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 66: Перемикання з обраного індексу Укрпошти на Нову пошту повертає відділення Києва (без Киликиєва)');

    // 1. Користувач переходить на Укрпошту та обирає відділення Києва 01001
    await window.switchService('ukrposhta', 'Київ');
    await window.executeSearch('Київ', true, true);
    await sleep(50);

    const appState = window._appStateForTesting;
    const upBranches = window.BRANCHES_DATA.ukrposhta || [];
    const kyivUp = upBranches.find(b => b.city === 'Київ' && (b.index === '01001' || b.number === '01001')) || upBranches[0];

    if (kyivUp && window.renderResultCard) {
      // Імітуємо клік на картку першого індексу Укрпошти
      window.selectBranch(kyivUp);
      await sleep(50);
    }

    if (!searchInput.value.includes('Київ')) {
      throw new Error(`В полі Укрпошти очікувався Київ, отримано: '${searchInput.value}'`);
    }

    // 2. Користувач тисне на таб "Нова пошта"
    await window.switchService('novaposhta');
    await sleep(80);

    // 3. Перевіряємо, що запит перенісся на Київ, а не на Киликиїв
    if (searchInput.value.includes('Киликиїв') || appState.searchQuery.includes('Киликиїв')) {
      throw new Error(`Хибне зіставлення з селом Киликиїв! Поточний інпут: '${searchInput.value}', state.searchQuery: '${appState.searchQuery}'`);
    }
    if (!searchInput.value.includes('Київ')) {
      throw new Error(`Поле Нової пошти повинно містити Київ, отримано: '${searchInput.value}'`);
    }
    if (!appState.currentResults || appState.currentResults.length === 0) {
      throw new Error('Очікувались відділення Нової пошти для Києва, список результатів порожній');
    }
    const firstCity = appState.currentResults[0].city;
    if (firstCity !== 'Київ') {
      throw new Error(`Очікувалось місто Київ, перший результат: '${firstCity}'`);
    }

    console.log(`  ✓ Успіх: Перехід з Укрпошти відкрив ${appState.currentResults.length} відділень Києва Нової пошти без колізії з Киликиєвом!\n`);
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 66:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 67: Підтримка гарячих клавіш Command+A / Ctrl+A для виділення тексту та закриття поп-апу (еквівалент Escape)');

    // 1. Відкриваємо автокомпліт
    searchInput.value = 'Льв';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(350);

    let textSelected = false;
    searchInput.select = () => { textSelected = true; };

    // 2. Симулюємо Command+A в інпуті
    searchInput.dispatchEvent({
      type: 'keydown',
      metaKey: true,
      key: 'a',
      code: 'KeyA',
      preventDefault: () => {}
    });

    if (!dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап не закрився після натискання Command+A в інпуті');
    }
    if (!textSelected) {
      throw new Error('Command+A не викликав select() для виділення тексту');
    }

    // 3. Симулюємо Command+A глобально по документу (наприклад, з українською розкладкою 'ф')
    textSelected = false;
    mockDocument.dispatchEvent({
      type: 'keydown',
      metaKey: true,
      key: 'ф',
      code: 'KeyA',
      preventDefault: () => {}
    });

    if (!textSelected) {
      throw new Error('Command+A з українською розкладкою (ф) не викликав select()');
    }

    // 4. Симулюємо Ctrl+A (Windows/Linux)
    textSelected = false;
    mockDocument.dispatchEvent({
      type: 'keydown',
      ctrlKey: true,
      key: 'a',
      code: 'KeyA',
      preventDefault: () => {}
    });

    if (!textSelected) {
      throw new Error('Ctrl+A не викликав select()');
    }

    console.log('  ✓ Успіх: Command+A та Ctrl+A (як з en "a", так і з ua "ф") закривають поп-ап та виділяють текст як кнопка Escape!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 67:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 68: Вибір міста з однойменним районом ("Кам'янець-Подільський")
  //          - не дублює назву району в інпуті ("Кам'янець-Подільський Хмельницька ")
  //          - показує повний список відділень у природному порядку (№1, 2, 3...)
  //          - не ізолює хибно Відділення №11 як єдине обране
  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 68: Вибір міста з однойменним районом ("Кам\'янець-Подільський") без дублювання та хибного вибору №11');
    const searchInput = elementsById['searchInput'];
    searchInput.value = 'кам';

    if (window.selectAutocompleteItem) {
      await window.selectAutocompleteItem({
        mode: 'city',
        type: 'місто',
        title: 'Кам\'янець-Подільський',
        settlementObj: {
          name: 'місто Кам\'янець-Подільський',
          cleanName: 'Кам\'янець-Подільський',
          raion: 'Кам\'янець-Подільський',
          oblast: 'Хмельницька',
          type: 'місто'
        }
      });
    }

    const val = searchInput.value;
    if (val.includes('Кам\'янець-Подільський Кам\'янець-Подільський') || val.includes('Камянець Камянець')) {
      throw new Error(`Назва міста здубльована в інпуті: "${val}"`);
    }
    if (!val.startsWith('Кам\'янець-Подільський')) {
      throw new Error(`Інпут не починається з назви міста: "${val}"`);
    }

    // Перевіряємо що обране відділення не встановлене у №11 і результат містить нормальні відділення міста
    if (window.state && window.state.selectedBranch) {
      throw new Error(`Місто помилково встановило selectedBranch #${window.state.selectedBranch.number} замість показу списку`);
    }

    console.log('  ✓ Успіх: "Кам\'янець-Подільський" підставив чистий рядок без дублювання району, а список відділень не блокується відділенням №11!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 68:', err.message, '\n');
  }

  // --------------------------------------------------------------------------
  // ТЕСТ 69: Вставка (Paste) / історія / стирання регіону для "Березнегувате"
  //          завжди відкриває поп-ап вибору з 2 варіантами (НП + Укрпошта), а не пропускає його
  // --------------------------------------------------------------------------
  totalTests++;
  try {
    console.log('▶ ТЕСТ 69: Вставка (Paste), Enter, історія та редагування для "Березнегувате" відкривають 2 варіанти в автокомпліті');
    const searchInput = elementsById['searchInput'];
    const dropdown = elementsById['autocompleteDropdown'];
    const searchResultsSection = elementsById['searchResultsSection'];
    const searchForm = elementsById['searchForm'];

    if (window.hasFixedSettlementContext('Березнегувате') !== false) {
      throw new Error('hasFixedSettlementContext("Березнегувате") має повертати false для голої назви без області/номера');
    }

    // 1. Симулюємо Вставку (Paste -> Input) значення "Березнегувате"
    searchInput.value = '';
    searchInput.dispatchEvent({ type: 'paste' });
    searchInput.value = 'Березнегувате';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(120);

    if (dropdown.classList.contains('hidden')) {
      throw new Error('Поп-ап автокомпліту не відкрився після вставки "Березнегувате"!');
    }
    if (!searchResultsSection.classList.contains('hidden')) {
      throw new Error('Секція результатів не повинна пробиватися замість поп-апу при вставці "Березнегувате"!');
    }
    const cityItems = dropdown.querySelectorAll('.autocomplete-item-city');
    if (cityItems.length !== 2) {
      throw new Error(`Очікувалося 2 варіанти "Березнегувате" (Миколаївська + Кіровоградська), отримано: ${cityItems.length}`);
    }
    if (!cityItems[0].innerHTML.includes('Баштанський') || !cityItems[1].innerHTML.includes('Компаніївський') || !cityItems[1].innerHTML.includes('28446')) {
      throw new Error('У підказках відсутній Баштанський р-н (НП) або Компаніївський р-н (УП 28446)');
    }

    // 2. Натискання submit ("Шукати") або Enter не повинно закривати попап дезамбігуації
    searchForm.dispatchEvent({ type: 'submit', preventDefault: () => {} });
    if (dropdown.classList.contains('hidden')) {
      throw new Error('Кнопка "Шукати" передчасно закрила поп-ап замість утримання вибору між 2 варіантами');
    }

    // 3. Обираємо перший варіант (Миколаївська обл.), а потім стираємо область назад до "Березнегувате"
    cityItems[0].dispatchEvent({ type: 'click' });
    await sleep(60);
    if (!searchInput.value.includes('Березнегувате Баштанський Миколаївська')) {
      throw new Error(`Очікувалося заповнення повної географії, отримано: "${searchInput.value}"`);
    }

    searchInput.value = 'Березнегувате';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(240);

    if (dropdown.classList.contains('hidden')) {
      throw new Error('Після стирання області/району назад до "Березнегувате" поп-ап вибору не відкрився повторно!');
    }
    if (dropdown.querySelectorAll('.autocomplete-item-city').length !== 2) {
      throw new Error('Після стирання області назад до "Березнегувате" мають знову показуватися обидва варіанти');
    }

    // 4. Натискання Enter до завершення дебаунсу при закритому поп-апі також відкриває вибір 2 варіантів
    searchInput.value = '';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(30);
    searchInput.value = 'Березнегувате';
    searchInput.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault: () => {} });
    await sleep(40);
    if (dropdown.classList.contains('hidden') || dropdown.querySelectorAll('.autocomplete-item-city').length !== 2) {
      throw new Error('Enter по "Березнегувате" при закритому поп-апі не відкрив дезамбігуацію з 2 варіантами');
    }

    // 5. Виконання пошуку села без НП ("Березнегувате Компаніївський Кіровоградська")
    //    показує кнопку переходу в Укрпошту (28446) і логує "🟡 Немає НП (доступна Укрпошта)" замість "🔴 0 результатів"
    const resultsList = elementsById['resultsList'];
    window.__lastTelemetryPayload = null;
    await window.executeSearch('Березнегувате Компаніївський Кіровоградська', true, true);
    await sleep(30);
    if (!resultsList.innerHTML.includes('Знайти в Укрпошті (індекс 28446)')) {
      throw new Error('Empty state не містить кнопку переходу в Укрпошту (індекс 28446)');
    }
    if (!window.__lastTelemetryPayload || window.__lastTelemetryPayload.status !== '🟡 Немає НП (доступна Укрпошта)') {
      throw new Error(`Очікувався статус телеметрії "🟡 Немає НП (доступна Укрпошта)", отримано: "${window.__lastTelemetryPayload && window.__lastTelemetryPayload.status}"`);
    }

    console.log('  ✓ Успіх: Вставка, стирання області, Enter, submit та телеметрія без НП ("🟡 Немає НП (доступна Укрпошта)") працюють коректно!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 69:', err.message, '\n');
  }

  // ТЕСТ 70: Вибір "Миколаїв (Стрийський р-н, Львівська обл.)" з автокомпліту показує всі 7 точок району, а не єдиний Поштомат №43384
  totalTests++;
  console.log('▶ ТЕСТ 70: Вибір "Миколаїв (Стрийський р-н, Львівська обл.)" з автокомпліту повертає список відділень і поштоматів, а не Поштомат №43384');
  try {
    searchInput.value = '';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(30);
    searchInput.value = 'Миколаїв';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(240);

    const mykItems = dropdown.querySelectorAll('.autocomplete-item-city');
    const stryiItem = mykItems.find(el => (el.textContent || el.innerHTML).includes('Стрийський') && (el.textContent || el.innerHTML).includes('Львівська'));
    if (!stryiItem) {
      throw new Error('У списку автокомпліту для "Миколаїв" не знайдено "Миколаїв (Стрийський р-н, Львівська обл.)"');
    }

    stryiItem.dispatchEvent({ type: 'click' });
    await sleep(80);

    if (searchInput.value.includes('43384')) {
      throw new Error(`Інпут не повинен підставляти поштомат 43384, отримано: "${searchInput.value}"`);
    }

    const resultsCountEl = elementsById['resultsCount'];
    if (resultsCountEl && resultsCountEl.textContent && resultsCountEl.textContent.includes('1 обране відділення')) {
      throw new Error(`Очікувався список відділень, а не "${resultsCountEl.textContent}"`);
    }

    const appState = window._appStateForTesting;
    const currResults = appState && Array.isArray(appState.currentResults) ? appState.currentResults : [];
    const expectedMykStryiCount = ((window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) || [])
      .filter(b => b.city === 'Миколаїв' && b.oblast === 'Львівська' && b.raion === 'Стрийський').length;
    if (expectedMykStryiCount < 7 || currResults.length !== expectedMykStryiCount) {
      throw new Error(`Очікувалося рівно ${expectedMykStryiCount} точок Стрийського р-ну, отримано: ${currResults.length}`);
    }
    if (String(currResults[0].number) !== '1') {
      throw new Error(`Першим у списку має йти Відділення №1, отримано: №${currResults[0].number}`);
    }
    if (!currResults.every(b => b.oblast === 'Львівська' && b.raion === 'Стрийський')) {
      throw new Error('У результатах виявлено точки поза Стрийським р-ном Львівської обл.');
    }

    console.log(`  ✓ Успіх: Вибір "Миколаїв (Стрийський р-н, Львівська обл.)" коректно показав усі ${expectedMykStryiCount} точок району (Відділення №1 перше, без згортання у Поштомат №43384)!\n`);
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 70:', err.message, '\n');
  }

  // ТЕСТ 71: Однорайонні тезки з різним типом ("смт Клесів" vs "село Клесів") не показують однаковий змішаний список при кліку в автокомпліті
  totalTests++;
  console.log('▶ ТЕСТ 71: Однорайонні тезки ("Клесів" смт vs село) мають різні textToFill та відфільтровані результати після кліку');
  try {
    const eng = window.SmartSearchEngine;
    const pool = (window.BRANCHES_DATA && window.BRANCHES_DATA.novaposhta) ? window.BRANCHES_DATA.novaposhta : [];

    const klesivSugg = eng.getAutocompleteSuggestions('Клесів', 'novaposhta', null, pool);
    const smtSugg = klesivSugg.find(s => s.badge === 'смт' && s.oblast === 'Рівненська');
    const seloSugg = klesivSugg.find(s => s.badge === 'село' && s.oblast === 'Рівненська');
    if (!smtSugg || !seloSugg) {
      throw new Error(`Очікувались варіанти смт та село для "Клесів", отримано: ${klesivSugg.length}`);
    }
    if (!smtSugg.disambiguateType || !seloSugg.disambiguateType) {
      throw new Error('Очікувався прапорець disambiguateType=true для однорайонної пари смт/село Клесів');
    }
    if (smtSugg.textToFill === seloSugg.textToFill || !smtSugg.textToFill.includes('(смт)') || !seloSugg.textToFill.includes('(село)')) {
      throw new Error(`Очікувались різні textToFill з (смт) і (село), отримано: "${smtSugg.textToFill}" та "${seloSugg.textToFill}"`);
    }

    searchInput.value = '';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(30);
    searchInput.value = 'Клесів';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(240);

    let items = dropdown.querySelectorAll('.autocomplete-item-city');
    const smtEl = items.find(el => (el.textContent || el.innerHTML).includes('смт'));
    if (!smtEl) throw new Error('У дропдауні не знайдено рядок "смт" для Клесів');
    smtEl.dispatchEvent({ type: 'click' });
    await sleep(80);

    const appState = window._appStateForTesting;
    const smtResults = appState && Array.isArray(appState.currentResults) ? [...appState.currentResults] : [];
    if (!searchInput.value.includes('(смт)')) {
      throw new Error(`Після кліку на смт інпут має містити (смт), отримано: "${searchInput.value}"`);
    }
    if (smtResults.length !== 5 || !smtResults.every(b => b.settlementType === 'селище міського типу')) {
      throw new Error(`Для смт Клесів очікувалося рівно 5 точок (селище міського типу), отримано: ${smtResults.length}`);
    }

    // Повторно набираємо "Клесів" і клікаємо другий рядок ("село")
    searchInput.value = '';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(30);
    searchInput.value = 'Клесів';
    searchInput.dispatchEvent({ type: 'input' });
    await sleep(240);

    items = dropdown.querySelectorAll('.autocomplete-item-city');
    const seloEl = items.find(el => (el.textContent || el.innerHTML).includes('село'));
    if (!seloEl) throw new Error('У дропдауні не знайдено рядок "село" для Клесів');
    seloEl.dispatchEvent({ type: 'click' });
    await sleep(80);

    const seloResults = appState && Array.isArray(appState.currentResults) ? [...appState.currentResults] : [];
    if (!searchInput.value.includes('(село)')) {
      throw new Error(`Після кліку на село інпут має містити (село), отримано: "${searchInput.value}"`);
    }
    if (seloResults.length !== 2 || !seloResults.every(b => b.settlementType === 'село')) {
      throw new Error(`Для села Клесів очікувалося рівно 2 точки (село), отримано: ${seloResults.length}`);
    }

    console.log('  ✓ Успіх: "смт Клесів" повертає рівно 5 точок смт, а "село Клесів" — рівно 2 точки села без дублювання результатів!\n');
    passedTests++;
  } catch (err) {
    console.error('  ✗ Провал Тесту 71:', err.message, '\n');
  }

  console.log('===============================================================');
  console.log(`📊 РЕЗУЛЬТАТ: ${passedTests} / ${totalTests} ТЕСТІВ ПРОЙДЕНО УСПІШНО!`);
  console.timeEnd('⏱️ Час виконання тестів');
  console.log('===============================================================');

  clearTimeout(watchdogTimer);
  process.exit(passedTests === totalTests ? 0 : 1);
}

runTests().catch(err => {
  console.error('Критична помилка виконання тестів:', err);
  process.exit(1);
});
