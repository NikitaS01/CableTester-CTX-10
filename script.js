/**
 * ============================================================================
 * CTX-10 Кабельный тестер - Логика интерактивного сайта
 * ============================================================================
 */

// Флаг состояния поворота экрана (180 градусов)
let isRotated = false;

/**
 * Объект конфигураций состояний интерактивного симулятора OLED-дисплея.
 * Содержит данные для эмуляции режимов: OK, Short Circuit, Swap, Open Circuit, Slave Off.
 */
const simStates = {
  // Режим: Все жилы исправны (10 жил OK)
  ok: {
    role: "MASTER",
    bat: "98%",
    batIcon: "[====|]",
    alert: "",
    items: [
      { label: "1>1 OK", err: false }, { label: "6>6 OK", err: false },
      { label: "2>2 OK", err: false }, { label: "7>7 OK", err: false },
      { label: "3>3 OK", err: false }, { label: "8>8 OK", err: false },
      { label: "4>4 OK", err: false }, { label: "9>9 OK", err: false },
      { label: "5>5 OK", err: false }, { label: "10>10 OK", err: false }
    ]
  },
  // Режим: Короткое замыкание между жилами 5 и 6
  short: {
    role: "MASTER",
    bat: "98%",
    batIcon: "[====|]",
    alert: "KZ DETECTED ",
    items: [
      { label: "1>1 OK", err: false }, { label: "2>2 OK", err: false },
      { label: "3>3 OK", err: false }, { label: "4>4 OK", err: false },
      { label: "5>[!]", err: true },  { label: "6>[!]", err: true },
      { label: "7>7 OK", err: false }, { label: "8>8 OK", err: false },
      { label: "9>9 OK", err: false }, { label: "10>10 OK", err: false }
    ]
  },
  // Режим: Пересортица (перепутаны жилы 1 и 2)
  swap: {
    role: "MASTER",
    bat: "95%",
    batIcon: "[====|]",
    alert: "",
    items: [
      { label: "1>1 OK", err: false },  { label: "6>6 OK", err: false },
      { label: "2>2 OK", err: false },  { label: "7>4 ! ", err: true },
      { label: "3>3 OK", err: false }, { label: "8>8 OK", err: false },
      { label: "4>7 ! ", err: true }, { label: "9>9 OK", err: false },
      { label: "5>5 OK", err: false }, { label: "10>10 OK", err: false }
    ]
  },
  // Режим: Обрыв жилы #3
  open: {
    role: "MASTER",
    bat: "92%",
    batIcon: "[===-|]",
    alert: "",
    items: [
      { label: "1>1 OK", err: false }, { label: "6>6 OK", err: false },
      { label: "2>2 OK", err: false }, { label: "7>7 OK", err: false },
      { label: "3>-- X", err: true }, { label: "8>8 OK", err: false },
      { label: "4>4 OK", err: false }, { label: "9>9 OK", err: false },
      { label: "5>5 OK", err: false }, { label: "10>10 OK", err: false }
    ]
  },
  // Режим: Модуль Slave отключен
  slave_off: {
    role: "SLAVE",
    bat: "100%",
    batIcon: "[=====]",
    alert: "SLAVE POWER OFF OR DISCONNECTED"
  }
};

/**
 * Состояние эмуляции CTX-10 PRO: профиль, блокировка, последний режим проверки.
 */
const pro = {
  profile: "LONG",
  locked: false,
  lastMode: "ok",
  timer: null
};

const proModeButtons = {
  ok: "proBtnOk",
  swap: "proBtnSwap",
  short: "proBtnShort",
  open: "proBtnOpen",
  slave_off: "proBtnSlave"
};

// Последний режим проверки CTX-10 и таймер возврата со служебных экранов
let baseLastMode = "short";
let baseTimer = null;

function getEl(id) {
  return document.getElementById(id);
}

function showHeader(visible) {
  getEl("oledHeader").style.display = visible ? "" : "none";
}

function hideMessage() {
  const msg = getEl("oledMessage");
  msg.classList.remove("show", "info", "profile");
  msg.innerHTML = "";
  getEl("oledGrid").style.display = "";
}

function showMessage(html, variant) {
  showHeader(false);
  getEl("oledAlert").style.display = "none";
  getEl("oledGrid").innerHTML = "";
  getEl("oledGrid").style.display = "none";
  const msg = getEl("oledMessage");
  msg.innerHTML = html;
  msg.classList.add("show");
  msg.classList.toggle("info", variant === "info");
  msg.classList.toggle("profile", variant === "profile");
}

function setAlert(text) {
  const alertEl = getEl("oledAlert");
  if (text) {
    alertEl.style.display = "block";
    alertEl.innerText = text;
  } else {
    alertEl.style.display = "none";
  }
}

function renderGrid(items) {
  const gridEl = getEl("oledGrid");
  gridEl.innerHTML = "";
  items.forEach(item => {
    const div = document.createElement("div");
    div.className = "oled-item" + (item.err ? " err" : "");
    div.innerText = item.label;
    gridEl.appendChild(div);
  });
}

/**
 * Подсветка активной кнопки только внутри указанного блока управления.
 */
function markActive(blockSelector, buttonId) {
  document.querySelectorAll(blockSelector + " .sim-btn").forEach(btn => btn.classList.remove("active"));
  const btn = buttonId ? getEl(buttonId) : null;
  if (btn) btn.classList.add("active");
}

function updateProProfileBadge() {
  getEl("oledProfileName").innerText = pro.profile;
  getEl("oledLock").style.display = pro.locked ? "inline" : "none";
}

/**
 * Переключает режим работы симулятора CTX-10 и обновляет виртуальный OLED-экран.
 * @param {string} mode - Название режима ('ok', 'short', 'swap', 'open', 'slave_off')
 */
function setSimMode(mode) {
  const data = simStates[mode];
  if (!data) return;

  baseLastMode = mode;
  clearTimeout(baseTimer);
  baseTimer = null;

  hideMessage();
  showHeader(true);

  getEl("oledRole").innerText = data.role;
  getEl("oledBat").innerText = data.bat;
  getEl("oledBatIcon").innerText = data.batIcon;

  setAlert(data.alert);
  renderGrid(data.items || []);

  markActive('.sim-controls[data-device="base"]', {
    ok: "btnOk", swap: "btnSwap", short: "btnShort", open: "btnOpen", slave_off: "btnSlave"
  }[mode]);
}

/**
 * Второй экран CTX-10: TESTER INFO (тройное нажатие кнопки поворота).
 */
function showBaseInfo() {
  markActive('.sim-controls[data-device="base"]', null);
  showMessage(
    '<div class="msg-title">TESTER INFO</div>' +
    "<div>ID: #003</div>" +
    "<div>FW: v1.2</div>" +
    "<div>Model: CTX-10</div>" +
    "<div>Owner: (ваше имя)</div>" +
    "<div>Build: 24.11.2026</div>",
    "info"
  );
  clearTimeout(baseTimer);
  baseTimer = setTimeout(() => setSimMode(baseLastMode), 1800);
}

/**
 * Экран RETRY, который прибор показывает при удержании кнопки поворота.
 */
function showRetryMessage() {
  showMessage('<div class="msg-big">RETRY</div>');
}

/**
 * Удержание кнопки 2–3 с: перезапуск цикла на CTX-10.
 */
function restartBaseCycle() {
  markActive('.sim-controls[data-device="base"]', null);
  showRetryMessage();
  clearTimeout(baseTimer);
  baseTimer = setTimeout(() => setSimMode(baseLastMode), 1200);
}

/**
 * Удержание кнопки 2–3 с: перезапуск цикла на CTX-10 PRO.
 */
function restartProCycle() {
  markActive('.sim-controls[data-device="pro"]', null);
  showRetryMessage();
  scheduleProReturn(1200);
}

/**
 * Отрисовка результата проверки на экране CTX-10 PRO.
 */
function renderProResults() {
  const data = simStates[pro.lastMode];

  hideMessage();
  showHeader(true);

  getEl("oledRole").innerText = data.role;
  getEl("oledBat").innerText = data.bat;
  getEl("oledBatIcon").innerText = data.batIcon;
  updateProProfileBadge();

  setAlert(data.alert);
  renderGrid(data.items || []);

  markActive('.sim-controls[data-device="pro"]', proModeButtons[pro.lastMode]);
}

/**
 * Переключает режим проверки кабеля у CTX-10 PRO.
 */
function setProMode(mode) {
  if (!simStates[mode]) return;
  pro.lastMode = mode;
  clearTimeout(pro.timer);
  pro.timer = null;
  renderProResults();
}

function scheduleProReturn(delay = 1800) {
  clearTimeout(pro.timer);
  pro.timer = setTimeout(renderProResults, delay);
}

/**
 * Экран TEST PROFILE: слот и рассчитанная дальность профиля.
 */
function showProProfileScreen() {
  const isLong = pro.profile === "LONG";
  markActive('.sim-controls[data-device="pro"]', null);
  showMessage(
    '<div class="msg-title">TEST PROFILE</div>' +
    '<div class="msg-big">' + pro.profile +
      (pro.locked ? ' <i class="fa-solid fa-lock" style="font-size: 18px;"></i>' : "") + "</div>" +
    '<div class="msg-small">SLOT ' + (isLong ? 60 : 30) + " ms · " + (isLong ? "~300 m+" : "~100 m+") + "</div>",
    "profile"
  );
}

/**
 * Экран TESTER INFO: ID, прошивка, модель, владелец, дата сборки — на весь OLED.
 */
function showProInfoScreen() {
  markActive('.sim-controls[data-device="pro"]', null);
  showMessage(
    '<div class="msg-title">TESTER INFO' + (pro.locked ? ' <i class="fa-solid fa-lock"></i>' : "") + "</div>" +
    "<div>ID: #003</div>" +
    "<div>FW: v1.2+</div>" +
    "<div>Model: CTX-10 PRO</div>" +
    "<div>Owner: (ваше имя)</div>" +
    "<div>Build: 24.11.2026</div>",
    "info"
  );
}

/**
 * Двойное нажатие кнопки поворота: смена профиля (если он не заблокирован).
 */
function toggleProProfile() {
  if (!pro.locked) {
    pro.profile = pro.profile === "LONG" ? "SHORT" : "LONG";
  }
  showProProfileScreen();
  scheduleProReturn();
}

/**
 * Блокировка профиля из экрана TESTER INFO.
 */
function toggleProLock() {
  pro.locked = !pro.locked;
  showProInfoScreen();
  scheduleProReturn();
}

function showProInfo() {
  showProInfoScreen();
  scheduleProReturn();
}

/**
 * Поворачивает эмуляцию экрана OLED на 180 градусов (имитация физической кнопки устройства).
 */
function toggleRotateScreen() {
  isRotated = !isRotated;
  const oled = getEl("oledScreen");
  if (oled) {
    oled.style.transform = isRotated ? "rotate(180deg)" : "rotate(0deg)";
  }
}

/**
 * Переключение модели: весь контент ниже подставляется под выбранное устройство.
 */
function setDevice(device) {
  document.body.dataset.device = device;

  document.querySelectorAll("[data-device-btn]").forEach(btn => {
    const active = btn.dataset.deviceBtn === device;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });

  if (device === "pro") {
    setProMode(pro.lastMode);
  } else {
    setSimMode("short");
  }
}

/**
 * Инициализация обработчиков событий при загрузке страницы.
 */
document.addEventListener("DOMContentLoaded", () => {
  // Начальный режим симулятора CTX-10 (Короткое замыкание)
  setSimMode("short");

  // Переключатель моделей
  document.querySelectorAll("[data-device-btn]").forEach(btn => {
    btn.addEventListener("click", () => setDevice(btn.dataset.deviceBtn));
  });

  // Управление мобильным меню (Гамбургер)
  const mobileBtn = getEl("mobileMenuBtn");
  const navLinks = getEl("navLinks");

  if (mobileBtn && navLinks) {
    mobileBtn.addEventListener("click", () => {
      navLinks.classList.toggle("active");
    });

    // Автоматическое закрытие мобильного меню при клике на любую ссылку
    document.querySelectorAll(".nav-item").forEach(item => {
      item.addEventListener("click", () => {
        navLinks.classList.remove("active");
      });
    });
  }
});
