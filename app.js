"use strict";

const GEO_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const HISTORY_KEY = "prog:history";
const MAX_HISTORY = 8;

const $ = (sel) => document.querySelector(sel);

const el = {
  form: $("#search-form"),
  input: $("#city-input"),
  button: $("#search-btn"),
  suggestions: $("#suggestions"),
  errorBox: $("#error-box"),
  current: $("#current"),
  city: $("#current-city"),
  time: $("#current-time"),
  icon: $("#current-icon"),
  temp: $("#current-temp-value"),
  condition: $("#current-condition"),
  feels: $("#detail-feels"),
  humidity: $("#detail-humidity"),
  wind: $("#detail-wind"),
  pressure: $("#detail-pressure"),
  daily: $("#daily"),
  dailyList: $("#daily-list"),
  historyToggle: $("#history-toggle"),
  historyList: $("#history-list"),
};

const WEATHER = {
  0: { text: "Ясно", icon: "☀️" },
  1: { text: "Преимущественно ясно", icon: "🌤️" },
  2: { text: "Переменная облачность", icon: "⛅" },
  3: { text: "Пасмурно", icon: "☁️" },
  45: { text: "Туман", icon: "🌫️" },
  48: { text: "Туман с изморозью", icon: "🌫️" },
  51: { text: "Морось", icon: "🌦️" },
  53: { text: "Умеренная морось", icon: "🌦️" },
  55: { text: "Сильная морось", icon: "🌦️" },
  56: { text: "Ледяная морось", icon: "🌧️" },
  57: { text: "Сильная ледяная морось", icon: "🌧️" },
  61: { text: "Небольшой дождь", icon: "🌧️" },
  63: { text: "Умеренный дождь", icon: "🌧️" },
  65: { text: "Сильный дождь", icon: "🌧️" },
  66: { text: "Ледяной дождь", icon: "🌧️" },
  67: { text: "Сильный ледяной дождь", icon: "🌧️" },
  71: { text: "Небольшой снег", icon: "🌨️" },
  73: { text: "Умеренный снег", icon: "🌨️" },
  75: { text: "Сильный снег", icon: "❄️" },
  77: { text: "Снежная крупа", icon: "❄️" },
  80: { text: "Небольшие ливни", icon: "🌦️" },
  81: { text: "Умеренные ливни", icon: "🌧️" },
  82: { text: "Сильные ливни", icon: "🌧️" },
  95: { text: "Гроза", icon: "⛈️" },
  96: { text: "Гроза с градом", icon: "⛈️" },
  99: { text: "Сильная гроза с градом", icon: "⛈️" },
};

function lookup(code) {
  return WEATHER[code] || { text: "Без данных", icon: "❓" };
}

function fmtTemp(v) {
  if (v === null || v === undefined) return "—";
  return Math.round(v * 10) / 10;
}

function fmtWind(speed, dir) {
  if (speed === null || speed === undefined) return "—";
  const dirs = ["С", "СВ", "В", "ЮВ", "Ю", "ЮЗ", "З", "СЗ"];
  const d =
    dir === null || dir === undefined
      ? ""
      : " " + dirs[Math.round(dir / 45) % 8];
  return Math.round(speed) + " км/ч" + d;
}

function fmtPressure(v) {
  if (v === null || v === undefined) return "—";
  return Math.round(v) + " гПа";
}

function fmtHumidity(v) {
  if (v === null || v === undefined) return "—";
  return Math.round(v) + "%";
}

function dayLabel(dateStr, todayStr) {
  const d = new Date(dateStr + "T12:00:00Z");
  const days = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const label = days[d.getUTCDay()];
  if (dateStr === todayStr) return label + " · сегодня";
  return label;
}

function showError(msg) {
  el.errorBox.textContent = msg;
  el.errorBox.hidden = false;
}

function clearError() {
  el.errorBox.hidden = true;
  el.errorBox.textContent = "";
}

function clearSuggestions() {
  el.suggestions.replaceChildren();
  el.suggestions.hidden = true;
  el.input.removeAttribute("aria-activedescendant");
}

function readHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY)) || [];
  } catch {
    return [];
  }
}

function pushHistory(name, lat, lon) {
  let h = readHistory();
  h = h.filter((c) => !(c.lat === lat && c.lon === lon));
  h.unshift({ name, lat, lon });
  if (h.length > MAX_HISTORY) h.length = MAX_HISTORY;
  localStorage.setItem(HISTORY_KEY, JSON.stringify(h));
  renderHistory();
}

function renderHistory() {
  const h = readHistory();
  if (!h.length) {
    el.historyList.hidden = true;
    return;
  }
  el.historyList.replaceChildren(
    ...h.map((c) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = c.name;
      b.addEventListener("click", () => fetchForecast(c.lat, c.lon, c.name));
      li.appendChild(b);
      return li;
    })
  );
  el.historyList.hidden = false;
}

el.historyToggle.addEventListener("click", () => {
  el.historyList.hidden = !el.historyList.hidden;
});

async function geocode(query) {
  if (!query.trim()) throw new Error("Введите название города");
  const url =
    GEO_URL +
    "?name=" +
    encodeURIComponent(query.trim()) +
    "&count=8&language=ru&format=json";
  const res = await fetch(url, { mode: "cors" });
  if (!res.ok) throw new Error("Сервис поиска городов не ответил");
  const data = await res.json();
  const results = data.results || [];
  if (!results.length) throw new Error("Город не найден. Попробуйте иначе");
  return results;
}

function renderSuggestions(items) {
  el.suggestions.replaceChildren();
  items.forEach((item, i) => {
    const row = document.createElement("div");
    row.className = "suggestion-item";
    row.id = "sug-" + i;
    row.tabIndex = 0;
    const name = document.createElement("span");
    name.textContent = item.name + (item.country_code ? " · " + item.country_code : "");
    const hint = document.createElement("span");
    hint.className = "hint";
    const parts = [];
    if (item.admin1) parts.push(item.admin1);
    if (item.country) parts.push(item.country);
    hint.textContent = parts.join(", ") || (item.latitude + ", " + item.longitude);
    row.appendChild(name);
    row.appendChild(hint);
    const pick = () => {
      clearSuggestions();
      fetchForecast(item.latitude, item.longitude, item.name);
    };
    row.addEventListener("click", pick);
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        pick();
      }
    });
    el.suggestions.appendChild(row);
  });
  el.suggestions.hidden = false;
  el.input.setAttribute("aria-activedescendant", "sug-0");
  if (items.length) el.suggestions.children[0].classList.add("selected");
}

let selectedIndex = 0;

el.input.addEventListener("input", () => {
  clearSuggestions();
  selectedIndex = 0;
});

el.input.addEventListener("keydown", (e) => {
  const items = el.suggestions.querySelectorAll(".suggestion-item");
  if (!items.length) return;
  if (e.key === "ArrowDown") {
    e.preventDefault();
    selectedIndex = Math.min(selectedIndex + 1, items.length - 1);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    selectedIndex = Math.max(selectedIndex - 1, 0);
  } else if (e.key === "Enter") {
    e.preventDefault();
    items[selectedIndex].click();
    return;
  } else {
    return;
  }
  items.forEach((it, i) => it.classList.toggle("selected", i === selectedIndex));
  items[selectedIndex].scrollIntoView({ block: "nearest" });
  el.input.setAttribute("aria-activedescendant", items[selectedIndex].id);
});

async function fetchForecast(lat, lon, name) {
  el.button.disabled = true;
  el.button.textContent = "…";
  clearError();
  clearSuggestions();
  try {
    const url =
      FORECAST_URL +
      "?latitude=" +
      lat +
      "&longitude=" +
      lon +
      "&timezone=auto" +
      "&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure" +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min" +
      "&forecast_days=7";
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) throw new Error("Сервис погоды не ответил");
    const data = await res.json();
    renderCurrent(data, name);
    renderDaily(data);
    el.current.hidden = false;
    el.daily.hidden = false;
    pushHistory(name, lat, lon);
  } catch (err) {
    showError(err && err.message ? err.message : "Не удалось получить прогноз");
    el.current.hidden = true;
    el.daily.hidden = true;
  } finally {
    el.button.disabled = false;
    el.button.textContent = "Найти";
    el.input.focus();
  }
}

function renderCurrent(data, name) {
  const c = data.current;
  const w = lookup(c.weather_code);
  const cityName = data.city || name || "Город";
  el.city.textContent = cityName;
  const now = new Date(c.time || Date.now());
  el.time.textContent = now.toLocaleString("ru-RU", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
  el.icon.textContent = w.icon;
  el.temp.textContent = fmtTemp(c.temperature_2m);
  el.condition.textContent = w.text;
  el.feels.textContent = fmtTemp(c.apparent_temperature) + " °C";
  el.humidity.textContent = fmtHumidity(c.relative_humidity_2m);
  el.wind.textContent = fmtWind(c.wind_speed_10m, c.wind_direction_10m);
  el.pressure.textContent = fmtPressure(c.surface_pressure);
}

function renderDaily(data) {
  const daily = data.daily;
  const days = daily.time || [];
  el.dailyList.replaceChildren(
    ...days.map((d, i) => {
      const row = document.createElement("div");
      row.className = "daily-row";
      const todayStr = data.current ? data.current.time.slice(0, 10) : "";
      const maxv = fmtTemp(daily.temperature_2m_max[i]);
      const minv = fmtTemp(daily.temperature_2m_min[i]);
      const w = lookup(daily.weather_code[i]);
      row.innerHTML =
        '<span class="day' + (d === todayStr ? " dow-today" : "") + '">' +
        dayLabel(d, todayStr) +
        "</span>" +
        '<span class="icon">' +
        w.icon +
        "</span>" +
        '<span class="temps"><span class="temp-max">' +
        maxv +
        '°</span><span class="temp-min">' +
        minv +
        "°</span></span>" +
        '<span class="cond">' +
        w.text +
        "</span>";
      return row;
    })
  );
}

el.form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = el.input.value.trim();
  if (!q) return;
  clearError();
  try {
    const results = await geocode(q);
    if (results.length === 1) {
      const r = results[0];
      fetchForecast(r.latitude, r.longitude, r.name);
    } else {
      renderSuggestions(results);
    }
  } catch (err) {
    showError(err && err.message ? err.message : "Поиск не сработал");
  }
});

renderHistory();