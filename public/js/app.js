'use strict';
/* Dua App — static PWA frontend. Built-in duas: /data/duas.json. User data: IndexedDB (localStorage fallback). */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const enDigits = (v) => String(v ?? '').replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));
const pad2 = (n) => String(n).padStart(2, '0');
const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseDateKey = (key) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (key, days) => { const d = parseDateKey(key); d.setDate(d.getDate() + days); return dateKey(d); };
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
const normalizeText = (s) => String(s || '').toLowerCase().replace(/[\u064B-\u0652\u0670]/g, '').replace(/\s+/g, ' ').trim();

const CATEGORIES = [
  ['regular', 'নিয়মিত দোয়া', 'Regular / Daily', '🌿'],
  ['after-fajr', 'ফজরের পর', 'After Fajr', '🌅'],
  ['after-namaz', 'নামাজের পর', 'After Namaz', '🕌'],
  ['morning-evening', 'সকাল ও সন্ধ্যা', 'Morning & Evening', '☀️'],
  ['wudu-prayer', 'অজু ও নামাজ', 'Wudu & Prayer', '💧'],
  ['before-sleep', 'ঘুমের আগে', 'Before Sleep', '🌙'],
  ['protection', 'সুরক্ষা', 'Protection', '🛡️'],
  ['forgiveness', 'ক্ষমা ও তওবা', 'Forgiveness', '🤲'],
  ['rizq-success', 'রিজিক ও সফলতা', 'Rizq & Success', '🌾'],
  ['sickness-difficulty', 'অসুস্থতা ও কষ্ট', 'Sickness & Difficulty', '💚'],
  ['parents-family', 'বাবা-মা ও পরিবার', 'Parents & Family', '🏠'],
  ['baby-children', 'শিশু ও সন্তান', 'Baby & Children', '👶'],
  ['travel', 'সফর', 'Travel', '🧳'],
  ['ramadan', 'রমজান ও রোজা', 'Ramadan & Fasting', '🌙']
];
const catMeta = (id) => {
  const c = CATEGORIES.find((x) => x[0] === id) || CATEGORIES[0];
  return { id: c[0], bn: c[1], en: c[2], icon: c[3] };
};

const PRAYERS = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const PRAYER_BN = { Fajr: 'ফজর', Dhuhr: 'যোহর', Asr: 'আসর', Maghrib: 'মাগরিব', Isha: 'এশা', Sunrise: 'সূর্যোদয়', Sunset: 'সূর্যাস্ত', Imsak: 'সাহরি শেষ' };
const METHODS = [
  [1, 'Karachi (Bangladesh / South Asia)'], [3, 'Muslim World League'], [2, 'ISNA (North America)'],
  [4, 'Umm Al-Qura (Makkah)'], [5, 'Egyptian General Authority'], [8, 'Gulf Region'],
  [9, 'Kuwait'], [10, 'Qatar'], [11, 'Singapore'], [12, 'France (UOIF)'],
  [13, 'Turkey (Diyanet)'], [14, 'Russia'], [15, 'Moonsighting Committee'], [16, 'Dubai'], [17, 'Malaysia (JAKIM)'], [18, 'Tunisia'], [19, 'Algeria'], [20, 'Indonesia'], [21, 'Morocco'], [22, 'Portugal'], [23, 'Jordan']
];

const ROUTINE = [
  ['after-fajr', 'ফজরের পর', 'After Fajr', ['ayatul-kursi', 'raditu-billah', 'fajr-tahlil-10', 'bismillah-la-yadurru', 'ajirni-minan-nar', 'hasbiyallah', 'knowledge-rizq-deeds']],
  ['morning', 'সকালের দোয়া', 'Morning', ['waking-up', 'morning-dua', 'asbahna-wa-asbahal-mulk', 'allahumma-afini-fi-badani', 'afwa-wal-afiyah', 'ya-hayyu-ya-qayyum', 'three-quls', 'subhanallahi-wa-bihamdihi']],
  ['after-namaz', 'নামাজের পর', 'After Namaz', ['after-salam', 'dua-after-adhan', 'la-mania', 'tasbih-after-namaz', 'ainni-ala-dhikrika', 'ayatul-kursi']],
  ['evening', 'সন্ধ্যার দোয়া', 'Evening', ['evening-dua', 'raditu-billah', 'bismillah-la-yadurru', 'audhu-bikalimatillah', 'hasbiyallah', 'three-quls']],
  ['before-sleep', 'ঘুমের আগে', 'Before Sleep', ['ayatul-kursi', 'before-sleep', 'allahumma-qini-azabak', 'aslamtu-nafsi', 'tasbih-fatimah', 'last-two-verses-baqarah']]
];

const defaultState = () => ({
  version: 1,
  favourites: [],
  customDuas: [],
  collections: [],
  routine: {},        // { 'YYYY-MM-DD': { slug: true } }
  memorize: {},       // { slug: { status, level, due, updatedAt } }
  fasting: {},        // { 'YYYY-MM-DD': { status, note } }
  namaz: {},          // { 'YYYY-MM-DD': { Fajr: { status, qazaDone, place, note } } }
  notified: {},       // open-app notification dedupe
  cache: {},          // last prayer/weather payloads with savedAt
  settings: {
    language: 'bn', theme: 'system', fontScale: 1,
    location: { label: 'Bogura, Bangladesh', latitude: 24.851, longitude: 89.371 },
    method: 1, school: 1, timeFormat: '12h',
    ramadanMode: 'auto',
    aiProvider: 'gemini', aiRemember: false,
    notifications: {
      master: true,
      perPrayer: { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true },
      atTime: true, minutesBefore: 10, sahri: true, iftar: true,
      sound: true, vibration: true, unmarkedFollowUpMinutes: 30
    },
    pushEnabled: false
  }
});

let BUILTIN = [];
let state = defaultState();
let apiKeys = { gemini: '', openai: '' };
let routeTimers = [];
let lastRenderedHash = null;
let deferredInstallPrompt = null;
let namazSelectedDate = dateKey();
let namazCalendarMonth = dateKey().slice(0, 7);
let hijriMonthCursor = new Date();
let memorizeSession = { slug: null, reveal: 0 };
let tasbih = { index: 0, count: 0, history: [] };
const TASBIH_STEPS = [
  { ar: 'سُبْحَانَ اللَّهِ', bn: 'সুবহানাল্লাহ', en: 'SubhanAllah', target: 33 },
  { ar: 'الْحَمْدُ لِلَّهِ', bn: 'আলহামদুলিল্লাহ', en: 'Alhamdulillah', target: 33 },
  { ar: 'اللَّهُ أَكْبَرُ', bn: 'আল্লাহু আকবার', en: 'Allahu Akbar', target: 33 },
  { ar: 'لَا إِلَٰهَ إِلَّا اللَّهُ', bn: 'লা ইলাহা ইল্লাল্লাহ', en: 'La ilaha illallah', target: 1 }
];

const lang = () => (state.settings.language === 'en' ? 'en' : 'bn');
const t = (bn, en) => (lang() === 'en' ? en : bn);
const duaTitle = (d) => (lang() === 'en' ? (d.titleEn || d.titleBn) : d.titleBn);
const prayerName = (p) => (lang() === 'en' ? p : (PRAYER_BN[p] || p));

/* ---------- storage: IndexedDB with localStorage fallback ---------- */
const idb = {
  db: null,
  open() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) return reject(new Error('no idb'));
      const req = indexedDB.open('dua-app', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('kv');
      req.onsuccess = () => { idb.db = req.result; resolve(); };
      req.onerror = () => reject(req.error);
    });
  },
  get(key) {
    return new Promise((resolve, reject) => {
      const tx = idb.db.transaction('kv', 'readonly');
      const req = tx.objectStore('kv').get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  set(key, value) {
    return new Promise((resolve, reject) => {
      const tx = idb.db.transaction('kv', 'readwrite');
      tx.objectStore('kv').put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
};
let useIdb = false;
async function kvGet(key) {
  if (useIdb) return idb.get(key);
  try { const raw = localStorage.getItem('dua-app:' + key); return raw ? JSON.parse(raw) : undefined; } catch { return undefined; }
}
async function kvSet(key, value) {
  if (useIdb) return idb.set(key, value);
  try { localStorage.setItem('dua-app:' + key, JSON.stringify(value)); } catch { /* storage full/blocked */ }
}
let saveTimer = null;
function saveState() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => kvSet('state', state), 120);
}
function saveNow() { clearTimeout(saveTimer); return kvSet('state', state); }

function mergeState(saved) {
  const base = defaultState();
  if (!saved || typeof saved !== 'object') return base;
  const merged = { ...base, ...saved };
  merged.settings = { ...base.settings, ...(saved.settings || {}) };
  merged.settings.location = { ...base.settings.location, ...((saved.settings || {}).location || {}) };
  merged.settings.notifications = { ...base.settings.notifications, ...((saved.settings || {}).notifications || {}) };
  merged.settings.notifications.perPrayer = { ...base.settings.notifications.perPrayer, ...(((saved.settings || {}).notifications || {}).perPrayer || {}) };
  for (const k of ['favourites', 'customDuas', 'collections']) if (!Array.isArray(merged[k])) merged[k] = [];
  for (const k of ['routine', 'memorize', 'fasting', 'namaz', 'notified', 'cache']) if (!merged[k] || typeof merged[k] !== 'object') merged[k] = {};
  return merged;
}

/* ---------- dua data helpers ---------- */
const allDuas = () => [...BUILTIN, ...state.customDuas];
const duaBySlug = (slug) => allDuas().find((d) => d.slug === slug);
const duasInCategory = (id) => allDuas().filter((d) => d.category === id || (d.alsoCategories || []).includes(id));
const isFavourite = (slug) => state.favourites.includes(slug);

function sourceLinks(dua) {
  const src = enDigits(dua.source || '');
  const links = [];
  const quran = src.match(/কুরআন\s*(\d+)(?::(\d+)(?:\s*-\s*\d+)?)?/);
  if (quran) links.push({ label: 'Quran.com', url: `https://quran.com/${quran[1]}${quran[2] ? '/' + quran[2] : ''}` });
  const books = [
    [/বুখারী\s*(\d+)/, 'bukhari', 'Sahih al-Bukhari'],
    [/মুসলিম\s*(\d+)/, 'muslim', 'Sahih Muslim'],
    [/আবু দাউদ\s*(\d+)/, 'abudawud', 'Sunan Abi Dawud'],
    [/তিরমিযী\s*(\d+)/, 'tirmidhi', "Jami' at-Tirmidhi"],
    [/ইবনে মাজাহ\s*(\d+)/, 'ibnmajah', 'Sunan Ibn Majah'],
    [/নাসাঈ\s*(\d+)/, 'nasai', "Sunan an-Nasa'i"]
  ];
  for (const [re, slug, name] of books) {
    const m = src.match(re);
    if (m) links.push({ label: `Sunnah.com · ${name} ${m[1]}`, url: `https://sunnah.com/${slug}:${m[1]}` });
  }
  return links;
}

function duaOfTheDay() {
  const list = BUILTIN.length ? BUILTIN : allDuas();
  if (!list.length) return null;
  const key = dateKey();
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return list[hash % list.length];
}

function routineSlugs() {
  return [...new Set(ROUTINE.flatMap((s) => s[3]))].filter((slug) => duaBySlug(slug));
}
function routineProgress(key = dateKey()) {
  const slugs = routineSlugs();
  const done = slugs.filter((slug) => state.routine[key] && state.routine[key][slug]).length;
  return { done, total: slugs.length, pct: slugs.length ? Math.round((done / slugs.length) * 100) : 0 };
}

/* ---------- toast / modal ---------- */
let toastTimer = null;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}
function openModal(html) {
  $('#modalRoot').innerHTML = `<div class="modal-backdrop" data-action="close-modal-bg"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
}
function closeModal() { $('#modalRoot').innerHTML = ''; }

async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    toast(message || t('কপি হয়েছে ✓', 'Copied ✓'));
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(message || t('কপি হয়েছে ✓', 'Copied ✓')); }
    catch { toast(t('কপি করা যায়নি', 'Could not copy')); }
    ta.remove();
  }
}
const duaPlainText = (d) => `${duaTitle(d)}\n\n${d.arabic}\n\n${t('উচ্চারণ', 'Pronunciation')}: ${d.pronunciationBn}\n\n${t('অর্থ', 'Meaning')}: ${d.meaningBn}\n\n${t('সূত্র', 'Source')}: ${enDigits(d.source)}`;

function applyDisplaySettings() {
  document.documentElement.dataset.theme = state.settings.theme;
  document.documentElement.style.setProperty('--font-scale', state.settings.fontScale);
  document.documentElement.lang = lang();
  $('#brandSub').textContent = t('দোয়া • নামাজ • রমজান', 'Dua • Prayer • Ramadan');
  const labels = { home: t('হোম', 'Home'), prayer: t('নামাজের সময়', 'Prayer'), namaz: t('নামাজ', 'Namaz'), routine: t('রুটিন', 'Routine'), more: t('আরো', 'More') };
  $$('.bottom-nav [data-i18n]').forEach((el) => { el.textContent = labels[el.dataset.i18n] || el.textContent; });
}

/* ---------- prayer times / weather / hijri ---------- */
async function fetchWithTimeout(url, options = {}, ms = String(url).includes('/api/ai-add') ? 45000 : 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try { return await fetch(url, { ...options, signal: controller.signal }); }
  finally { clearTimeout(timer); }
}

function fmtTime(timeStr) {
  const m = String(timeStr || '').match(/(\d{1,2}):(\d{2})/);
  if (!m) return enDigits(timeStr || '—');
  const h = Number(m[1]); const min = m[2];
  if (state.settings.timeFormat === '24h') return `${pad2(h)}:${min}`;
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${min} ${suffix}`;
}
const minutesOf = (timeStr) => {
  const m = String(timeStr || '').match(/(\d{1,2}):(\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const nowMinutes = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes() + n.getSeconds() / 60; };

function prayerCacheKey(key) {
  const s = state.settings;
  return `prayer:${key}:${s.location.latitude},${s.location.longitude}:${s.method}:${s.school}`;
}
async function fetchPrayerDay(key = dateKey(), { force = false } = {}) {
  const cacheKey = prayerCacheKey(key);
  const cached = state.cache[cacheKey];
  if (!force && cached && Date.now() - cached.savedAt < 6 * 3600 * 1000) return { ...cached.data, cached: false };
  const [y, m, d] = key.split('-');
  const s = state.settings;
  const params = new URLSearchParams({
    latitude: s.location.latitude, longitude: s.location.longitude,
    method: s.method, school: s.school,
    timezonestring: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka'
  });
  try {
    const res = await fetchWithTimeout(`https://api.aladhan.com/v1/timings/${d}-${m}-${y}?${params}`);
    if (!res.ok) throw new Error('AlAdhan ' + res.status);
    const json = await res.json();
    const data = json.data;
    state.cache[cacheKey] = { savedAt: Date.now(), data };
    saveState();
    return { ...data, cached: false };
  } catch (err) {
    if (cached) return { ...cached.data, cached: true, savedAt: cached.savedAt };
    throw err;
  }
}
async function fetchPrayerMonth(year, month) {
  const s = state.settings;
  const params = new URLSearchParams({
    latitude: s.location.latitude, longitude: s.location.longitude,
    method: s.method, school: s.school,
    timezonestring: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka'
  });
  const res = await fetchWithTimeout(`https://api.aladhan.com/v1/calendar/${year}/${month}?${params}`);
  if (!res.ok) throw new Error('AlAdhan calendar ' + res.status);
  const json = await res.json();
  return json.data || [];
}

function currentNextPrayer(timings) {
  const now = nowMinutes();
  const seq = PRAYERS.map((p) => ({ name: p, at: minutesOf(timings[p]), time: timings[p] })).filter((x) => x.at !== null);
  let current = null; let next = null;
  for (const item of seq) {
    if (item.at <= now) current = item;
    else { next = item; break; }
  }
  if (!next && seq.length) next = { ...seq[0], tomorrow: true };
  if (!current && seq.length) current = { ...seq[seq.length - 1], yesterday: true };
  const diffMin = next ? (next.tomorrow ? next.at + 1440 - now : next.at - now) : null;
  return { current, next, diffMin };
}
function countdownText(diffMin) {
  if (diffMin === null || diffMin === undefined) return '—';
  const totalSec = Math.max(0, Math.floor(diffMin * 60));
  const h = Math.floor(totalSec / 3600); const m = Math.floor((totalSec % 3600) / 60); const s = totalSec % 60;
  return h > 0 ? `${h}h ${pad2(m)}m ${pad2(s)}s` : `${m}m ${pad2(s)}s`;
}

function hijriParts(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric', month: 'numeric', year: 'numeric'
    }).formatToParts(date).reduce((a, p) => ({ ...a, [p.type]: p.value }), {});
    return { day: Number(parts.day), month: Number(parts.month), year: Number(parts.year) };
  } catch { return null; }
}
const HIJRI_MONTHS = ['', 'Muharram', 'Safar', "Rabi' al-awwal", "Rabi' al-thani", 'Jumada al-awwal', 'Jumada al-thani', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu al-Qa'dah", 'Dhu al-Hijjah'];
const HIJRI_MONTHS_BN = ['', 'মুহাররম', 'সফর', 'রবিউল আউয়াল', 'রবিউস সানি', 'জমাদিউল আউয়াল', 'জমাদিউস সানি', 'রজব', 'শাবান', 'রমজান', 'শাওয়াল', 'জিলকদ', 'জিলহজ'];
function hijriText(date = new Date()) {
  const h = hijriParts(date);
  if (!h) return '';
  return lang() === 'en' ? `${h.day} ${HIJRI_MONTHS[h.month]} ${h.year} AH` : `${h.day} ${HIJRI_MONTHS_BN[h.month]} ${h.year} হিজরি`;
}
const ISLAMIC_DAYS = [
  [1, 1, 'ইসলামি নববর্ষ', 'Islamic New Year'], [1, 10, 'আশুরা', 'Ashura'],
  [3, 12, 'ঈদে মিলাদুন্নবী (আনুমানিক)', 'Mawlid (approx.)'],
  [9, 1, 'রমজান শুরু', 'Ramadan begins'], [9, 27, 'লাইলাতুল কদর (সম্ভাব্য)', 'Laylatul Qadr (likely)'],
  [10, 1, 'ঈদুল ফিতর', 'Eid al-Fitr'], [12, 9, 'আরাফার দিন', 'Day of Arafah'], [12, 10, 'ঈদুল আজহা', 'Eid al-Adha']
];
function islamicDayLabel(date) {
  const h = hijriParts(date);
  if (!h) return '';
  const found = ISLAMIC_DAYS.find(([m, d]) => m === h.month && d === h.day);
  return found ? (lang() === 'en' ? found[3] : found[2]) : '';
}
function nextIslamicDay(month, day) {
  const today = parseDateKey(dateKey());
  for (let i = 0; i < 400; i++) {
    const d = new Date(today); d.setDate(d.getDate() + i);
    const h = hijriParts(d);
    if (h && h.month === month && h.day === day) return { date: d, inDays: i };
  }
  return null;
}
const isRamadanNow = () => {
  if (state.settings.ramadanMode === 'on') return true;
  if (state.settings.ramadanMode === 'off') return false;
  const h = hijriParts();
  return Boolean(h && h.month === 9);
};

async function fetchWeather() {
  const s = state.settings;
  const cacheKey = `weather:${s.location.latitude},${s.location.longitude}`;
  const cached = state.cache[cacheKey];
  const params = new URLSearchParams({
    latitude: s.location.latitude, longitude: s.location.longitude,
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m',
    hourly: 'temperature_2m,weather_code,precipitation_probability',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset',
    timezone: 'auto', forecast_days: '5'
  });
  try {
    const res = await fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?${params}`);
    if (!res.ok) throw new Error('Open-Meteo ' + res.status);
    const data = await res.json();
    state.cache[cacheKey] = { savedAt: Date.now(), data };
    saveState();
    return { data, cached: false };
  } catch (err) {
    if (cached) return { data: cached.data, cached: true, savedAt: cached.savedAt };
    throw err;
  }
}
function weatherLabel(code) {
  const map = {
    0: ['পরিষ্কার আকাশ', 'Clear sky', '☀️'], 1: ['প্রায় পরিষ্কার', 'Mainly clear', '🌤️'],
    2: ['আংশিক মেঘলা', 'Partly cloudy', '⛅'], 3: ['মেঘলা', 'Overcast', '☁️'],
    45: ['কুয়াশা', 'Fog', '🌫️'], 48: ['কুয়াশা', 'Fog', '🌫️'],
    51: ['হালকা গুঁড়ি বৃষ্টি', 'Light drizzle', '🌦️'], 53: ['গুঁড়ি বৃষ্টি', 'Drizzle', '🌦️'], 55: ['গুঁড়ি বৃষ্টি', 'Drizzle', '🌦️'],
    61: ['হালকা বৃষ্টি', 'Light rain', '🌧️'], 63: ['বৃষ্টি', 'Rain', '🌧️'], 65: ['ভারী বৃষ্টি', 'Heavy rain', '🌧️'],
    80: ['বৃষ্টির ঝাপটা', 'Rain showers', '🌦️'], 81: ['বৃষ্টির ঝাপটা', 'Rain showers', '🌦️'], 82: ['ভারী ঝাপটা', 'Violent showers', '⛈️'],
    95: ['বজ্রঝড়', 'Thunderstorm', '⛈️'], 96: ['বজ্রঝড় ও শিলা', 'Thunderstorm, hail', '⛈️'], 99: ['বজ্রঝড় ও শিলা', 'Thunderstorm, hail', '⛈️'],
    71: ['তুষার', 'Snow', '🌨️'], 73: ['তুষার', 'Snow', '🌨️'], 75: ['ভারী তুষার', 'Heavy snow', '🌨️']
  };
  const item = map[code] || ['আবহাওয়া', 'Weather', '🌡️'];
  return { text: lang() === 'en' ? item[1] : item[0], icon: item[2] };
}

function qiblaBearing(lat, lon) {
  const kaabaLat = 21.4225 * Math.PI / 180;
  const kaabaLon = 39.8262 * Math.PI / 180;
  const phi = lat * Math.PI / 180;
  const dLon = kaabaLon - lon * Math.PI / 180;
  const y = Math.sin(dLon);
  const x = Math.cos(phi) * Math.tan(kaabaLat) - Math.sin(phi) * Math.cos(dLon);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
function cardinal(deg) {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

/* ---------- dua card / detail / audio / share ---------- */
function duaCardHtml(dua, { compact = false } = {}) {
  const fav = isFavourite(dua.slug);
  const links = sourceLinks(dua);
  return `<article class="dua-card">
    <div class="dua-head">
      <div><p class="dua-title">${esc(duaTitle(dua))}</p>
      <div class="dua-title-en">${esc(lang() === 'en' ? dua.titleBn : dua.titleEn)} · ${esc(catMeta(dua.category)[lang()])}</div></div>
      <button class="fav-btn ${fav ? 'on' : ''}" data-action="toggle-fav" data-slug="${esc(dua.slug)}" aria-label="${fav ? 'Remove favourite' : 'Add favourite'}" aria-pressed="${fav}">${fav ? '♥' : '♡'}</button>
    </div>
    <p class="arabic" lang="ar" dir="rtl">${esc(dua.arabic)}</p>
    ${compact ? '' : `<div class="label">${t('উচ্চারণ', 'Pronunciation')}</div><p class="pronunciation">${esc(dua.pronunciationBn)}</p>
    <div class="label">${t('অর্থ', 'Meaning')}</div><p class="meaning">${esc(dua.meaningBn)}</p>`}
    <p class="small muted">${t('সূত্র', 'Source')}: ${esc(enDigits(dua.source))}${dua.repeatNote ? ` · ${esc(enDigits(dua.repeatNote))}` : ''}</p>
    ${links.length ? `<div>${links.map((l) => `<a class="chip link" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('')}</div>` : ''}
    <div class="btn-row" style="margin-top:10px">
      <a class="btn small primary" href="#/dua/${encodeURIComponent(dua.slug)}">${t('খুলুন', 'Open')}</a>
      <button class="btn small" data-action="copy-dua" data-slug="${esc(dua.slug)}">${t('কপি', 'Copy')}</button>
      <button class="btn small" data-action="share-dua" data-slug="${esc(dua.slug)}">${t('শেয়ার', 'Share')}</button>
    </div>
  </article>`;
}

let ttsState = { slug: null, remaining: 0, total: 0, slow: false };
function stopTts() {
  ttsState = { slug: null, remaining: 0, total: 0, slow: ttsState.slow };
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  const el = $('#ttsStatus'); if (el) el.textContent = '';
}
function speakDua(dua, repeat = 1, slow = false) {
  const status = $('#ttsStatus');
  if (!('speechSynthesis' in window)) {
    if (status) status.textContent = t('এই ডিভাইসে অডিও সাপোর্ট নেই।', 'Audio is not supported on this device.');
    return;
  }
  stopTts();
  const voices = speechSynthesis.getVoices();
  const arabicVoice = voices.find((v) => /^ar/i.test(v.lang));
  ttsState = { slug: dua.slug, remaining: repeat, total: repeat, slow };
  const speakOnce = () => {
    if (ttsState.slug !== dua.slug || ttsState.remaining <= 0) {
      if (status) status.textContent = t('শেষ হয়েছে ✓', 'Finished ✓');
      return;
    }
    const utter = new SpeechSynthesisUtterance(dua.arabic);
    utter.lang = arabicVoice ? arabicVoice.lang : 'ar-SA';
    if (arabicVoice) utter.voice = arabicVoice;
    utter.rate = slow ? 0.62 : 0.85;
    const doneCount = ttsState.total - ttsState.remaining + 1;
    if (status) status.textContent = `${t('চলছে', 'Playing')} ${doneCount}/${ttsState.total}${arabicVoice ? '' : ' · ' + t('আরবি ভয়েস পাওয়া যায়নি, ডিভাইসের ভয়েস ব্যবহার হচ্ছে', 'No Arabic voice found; using device voice')}`;
    utter.onend = () => { ttsState.remaining -= 1; speakOnce(); };
    utter.onerror = () => {
      if (status) status.textContent = t('অডিও চালানো যায়নি। ডিভাইসে আরবি ভয়েস ইনস্টল আছে কিনা দেখুন।', 'Could not play audio. Check whether an Arabic voice is installed on this device.');
      ttsState.slug = null;
    };
    speechSynthesis.speak(utter);
  };
  speakOnce();
}

function wrapCanvasText(ctx, text, maxWidth) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = word; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}
async function shareCardBlob(dua) {
  const W = 1080; const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0b6b4f'); grad.addColorStop(1, '#083f3a');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,.08)';
  ctx.beginPath(); ctx.arc(940, 130, 210, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f7d774'; ctx.font = '700 44px "Noto Sans Bengali", sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('🌙 Dua App', W / 2, 105);
  ctx.fillStyle = '#ffffff'; ctx.font = '800 58px "Noto Sans Bengali", sans-serif';
  let y = 205;
  for (const line of wrapCanvasText(ctx, duaTitle(dua), 920).slice(0, 2)) { ctx.fillText(line, W / 2, y); y += 72; }
  y += 25;
  ctx.font = '600 62px "Noto Naskh Arabic", serif';
  const arabicLines = wrapCanvasText(ctx, dua.arabic, 900).slice(0, 6);
  for (const line of arabicLines) { ctx.fillText(line, W / 2, y); y += 104; }
  y += 15;
  ctx.font = '500 40px "Noto Sans Bengali", sans-serif'; ctx.fillStyle = '#e8f5ee';
  const meaningLines = wrapCanvasText(ctx, dua.meaningBn, 900);
  const shown = meaningLines.slice(0, 6);
  for (const line of shown) { ctx.fillText(line, W / 2, y); y += 58; }
  if (meaningLines.length > shown.length) { ctx.fillText('…', W / 2, y); y += 50; }
  ctx.font = '600 34px "Noto Sans Bengali", sans-serif'; ctx.fillStyle = '#f7d774';
  ctx.fillText(enDigits(dua.source), W / 2, H - 105);
  ctx.font = '500 30px "Noto Sans Bengali", sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.fillText(t('আরবি • বাংলা উচ্চারণ • অর্থ', 'Arabic • Bangla pronunciation • Meaning'), W / 2, H - 55);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
async function shareDuaCard(dua) {
  toast(t('কার্ড তৈরি হচ্ছে…', 'Making card…'));
  const blob = await shareCardBlob(dua);
  if (!blob) { toast(t('কার্ড তৈরি করা যায়নি', 'Could not make card')); return; }
  const file = new File([blob], `${dua.slug}-dua-card.png`, { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: duaTitle(dua), text: duaPlainText(dua) }); return; }
    catch (err) { if (err.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(t('কার্ড ডাউনলোড হয়েছে ✓', 'Card downloaded ✓'));
}
async function shareDuaText(dua) {
  const text = duaPlainText(dua);
  if (navigator.share) {
    try { await navigator.share({ title: duaTitle(dua), text }); return; }
    catch (err) { if (err.name === 'AbortError') return; }
  }
  copyText(text);
}

/* ---------- views ---------- */
function setMain(html) {
  routeTimers.forEach(clearInterval); routeTimers = [];
  stopTts();
  $('#main').innerHTML = html;
}
function everySecond(fn) { fn(); routeTimers.push(setInterval(fn, 1000)); }

function namazDay(key) { return state.namaz[key] || {}; }
function namazCount(key) {
  const day = namazDay(key);
  return PRAYERS.filter((p) => day[p] && (day[p].status === 'prayed' || day[p].status === 'qaza')).length;
}
function markNamaz(key, prayer, status, extra = {}) {
  if (!state.namaz[key]) state.namaz[key] = {};
  if (!status) delete state.namaz[key][prayer];
  else state.namaz[key][prayer] = { ...(state.namaz[key][prayer] || {}), status, ...extra, updatedAt: new Date().toISOString() };
  if (!Object.keys(state.namaz[key]).length) delete state.namaz[key];
  saveState();
}
function namazQuickHtml(key = dateKey()) {
  const day = namazDay(key);
  const count = namazCount(key);
  return `<div class="card">
    <div class="section-title" style="margin-top:0"><h2>✓ ${t('আজকের নামাজ', "Today's namaz")}</h2><a class="btn small" href="#/namaz">${t('ক্যালেন্ডার', 'Calendar')}</a></div>
    <p class="muted" style="margin-top:0">${count}/5 ${t('সম্পন্ন', 'completed')}</p>
    <div class="progress" aria-hidden="true"><i style="width:${count * 20}%"></i></div>
    <div class="btn-row" style="margin-top:12px">
      ${PRAYERS.map((p) => {
        const st = day[p] && day[p].status;
        return `<button class="btn small ${st === 'prayed' || st === 'qaza' ? 'active' : st === 'missed' ? 'missed-active' : ''}" data-action="quick-namaz" data-prayer="${p}" aria-label="${p} ${st || 'unmarked'}">${st === 'missed' ? '✗' : st ? '✓' : '○'} ${esc(prayerName(p))}</button>`;
      }).join('')}
    </div>
    <p class="small muted">${t('ট্যাপ করলে Prayed → Missed → Clear হবে। বিস্তারিতের জন্য Namaz পেজ।', 'Tap cycles Prayed → Missed → Clear. Open Namaz page for details.')}</p>
  </div>`;
}

async function viewHome() {
  const favs = state.favourites.map(duaBySlug).filter(Boolean);
  const daily = duaOfTheDay();
  const routine = routineProgress();
  setMain(`
    <section class="hero">
      <p class="small" style="margin:0;opacity:.9">${esc(hijriText())} · ${esc(state.settings.location.label)}</p>
      <h1>${t('আসসালামু আলাইকুম 🤲', 'Assalamu alaikum 🤲')}</h1>
      <div id="homeNextPrayer"><p>${t('নামাজের সময় লোড হচ্ছে…', 'Loading prayer times…')}</p></div>
      <div class="btn-row" style="margin-top:14px">
        <a class="btn gold" href="#/prayer">◷ ${t('নামাজের সময়', 'Prayer times')}</a>
        <a class="btn" href="#/namaz">✓ ${t('নামাজ মার্ক করুন', 'Mark namaz')}</a>
      </div>
    </section>

    <div class="section-title"><h2>♥ ${t('প্রিয় দোয়া', 'Favourite Dua')}</h2><a class="btn small" href="#/favourites">${t('সব দেখুন', 'View all')} (${favs.length})</a></div>
    ${favs.length ? favs.slice(0, 2).map((d) => duaCardHtml(d, { compact: true })).join('') :
      `<div class="card"><p style="margin:0">${t('এখনো কোনো প্রিয় দোয়া নেই। যেকোনো দোয়ার ♥ ট্যাপ করুন, সেটি এখানে সবার আগে দেখাবে।', 'No favourites yet. Tap ♥ on any dua and it will appear here first.')}</p></div>`}

    ${daily ? `<div class="section-title"><h2>✨ ${t('আজকের দোয়া', 'Dua of the Day')}</h2></div>${duaCardHtml(daily)}` : ''}

    ${namazQuickHtml()}

    <div class="card">
      <div class="section-title" style="margin-top:0"><h2>☰ ${t('দৈনিক রুটিন', 'Daily Routine')}</h2><a class="btn small primary" href="#/routine">${routine.done ? t('চালিয়ে যান', 'Resume') : t('শুরু করুন', 'Start')}</a></div>
      <p class="muted" style="margin-top:0">${routine.done}/${routine.total} · ${routine.pct}%</p>
      <div class="progress"><i style="width:${routine.pct}%"></i></div>
    </div>

    <form id="homeSearch" class="card" role="search">
      <label for="homeSearchInput" style="margin-top:0">⌕ ${t('দোয়া খুঁজুন', 'Search duas')}</label>
      <input id="homeSearchInput" type="search" placeholder="${t('বাংলা / English / ayatul kursi…', 'Bangla / English / ayatul kursi…')}" autocomplete="off">
    </form>

    <div class="section-title"><h2>${t('ক্যাটাগরি', 'Categories')}</h2><span class="muted">${allDuas().length} ${t('দোয়া', 'duas')}</span></div>
    <div class="grid grid-2">
      ${CATEGORIES.map((c) => `<a class="tile" href="#/category/${c[0]}"><span class="tile-icon">${c[3]}</span><strong>${esc(lang() === 'en' ? c[2] : c[1])}</strong><small>${duasInCategory(c[0]).length} ${t('দোয়া', 'duas')}</small></a>`).join('')}
    </div>

    <div class="section-title"><h2>${t('আরো ফিচার', 'More features')}</h2></div>
    <div class="grid grid-3">
      ${[
        ['#/tasbih', '📿', 'তাসবিহ', 'Tasbih'], ['#/qibla', '🧭', 'কিবলা', 'Qibla'],
        ['#/ramadan', '🌙', 'রমজান', 'Ramadan'], ['#/calendar', '🗓️', 'হিজরি ক্যালেন্ডার', 'Hijri calendar'],
        ['#/weather', '🌤️', 'আবহাওয়া', 'Weather'], ['#/memorize', '🧠', 'মুখস্থ করুন', 'Memorize'],
        ['#/collections', '📚', 'আমার কালেকশন', 'My Collections'], ['#/references', '📖', 'কুরআন ও হাদিস', "Qur'an & Hadith"],
        ['#/ai-add', '✨', 'AI দিয়ে দোয়া যোগ', 'AI-add dua']
      ].map(([href, icon, bn, en]) => `<a class="tile" href="${href}"><span class="tile-icon">${icon}</span><strong>${t(bn, en)}</strong></a>`).join('')}
    </div>
  `);
  $('#homeSearch').addEventListener('submit', (e) => {
    e.preventDefault();
    location.hash = '#/search?q=' + encodeURIComponent($('#homeSearchInput').value.trim());
  });
  try {
    const data = await fetchPrayerDay();
    const el = $('#homeNextPrayer');
    if (!el) return;
    const render = () => {
      const { current, next, diffMin } = currentNextPrayer(data.timings);
      el.innerHTML = `<p style="margin:0">${t('এখন', 'Now')}: <strong>${esc(prayerName(current.name))}</strong> · ${t('পরবর্তী', 'Next')}: <strong>${esc(prayerName(next.name))} ${esc(fmtTime(next.time))}</strong>${next.tomorrow ? ' (' + t('আগামীকাল', 'tomorrow') + ')' : ''}</p>
      <div class="big-time">${esc(countdownText(diffMin))}</div>
      <p class="small" style="margin:0;opacity:.9">🌅 ${t('সূর্যোদয়', 'Sunrise')} ${esc(fmtTime(data.timings.Sunrise))} · 🌇 ${t('সূর্যাস্ত / ইফতার', 'Sunset / Iftar')} ${esc(fmtTime(data.timings.Maghrib))} · ${t('সাহরি শেষ', 'Sahri end')} ${esc(fmtTime(data.timings.Imsak))}${data.cached ? ' · ' + t('সর্বশেষ সংরক্ষিত', 'last saved') : ''}</p>`;
    };
    everySecond(render);
  } catch {
    const el = $('#homeNextPrayer');
    if (el) el.innerHTML = `<p>${t('নামাজের সময় আনা যায়নি। ইন্টারনেট বা Settings-এ লোকেশন দেখুন।', 'Could not load prayer times. Check internet or location in Settings.')}</p>`;
  }
}

function viewCategory(id) {
  const meta = catMeta(id);
  const list = duasInCategory(id);
  setMain(`<h1 class="page-title">${meta.icon} ${esc(meta[lang()])}</h1>
    <p class="subtitle">${list.length} ${t('দোয়া', 'duas')} · ${esc(lang() === 'en' ? meta.bn : meta.en)}</p>
    ${list.map((d) => duaCardHtml(d)).join('') || `<div class="card">${t('এই ক্যাটাগরিতে দোয়া নেই।', 'No duas in this category.')}</div>`}`);
}

function searchDuas(query) {
  const q = normalizeText(query);
  if (!q) return [];
  return allDuas().filter((d) => normalizeText([
    d.titleBn, d.titleEn, d.slug.replace(/-/g, ' '), d.pronunciationBn, d.meaningBn, d.source, d.arabic
  ].join(' ')).includes(q));
}
function viewSearch(query = '') {
  const results = searchDuas(query);
  setMain(`<h1 class="page-title">⌕ ${t('দোয়া খুঁজুন', 'Search duas')}</h1>
    <form id="searchForm" class="card" role="search">
      <input id="searchInput" type="search" value="${esc(query)}" placeholder="${t('বাংলা / English / ayatul kursi…', 'Bangla / English / ayatul kursi…')}" autocomplete="off" aria-label="Search duas">
      <button class="btn primary" style="margin-top:10px;width:100%" type="submit">${t('খুঁজুন', 'Search')}</button>
    </form>
    ${query ? `<p class="muted">${results.length} ${t('ফলাফল', 'results')} · “${esc(query)}”</p>` : ''}
    ${results.map((d) => duaCardHtml(d)).join('')}
    ${query && !results.length ? `<div class="card">${t('কোনো দোয়া পাওয়া যায়নি। অন্য শব্দে চেষ্টা করুন, অথবা AI-add ব্যবহার করুন।', 'No dua found. Try another word, or use AI-add.')} <a href="#/ai-add">AI-add →</a></div>` : ''}`);
  const input = $('#searchInput');
  input.focus();
  $('#searchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    location.hash = '#/search?q=' + encodeURIComponent(input.value.trim());
  });
}

function viewFavourites() {
  const favs = state.favourites.map(duaBySlug).filter(Boolean);
  setMain(`<h1 class="page-title">♥ ${t('প্রিয় দোয়া', 'Favourite Dua')}</h1>
    <p class="subtitle">${favs.length} ${t('টি প্রিয় দোয়া', 'favourites')}</p>
    ${favs.map((d) => duaCardHtml(d)).join('') || `<div class="card">${t('এখনো প্রিয় দোয়া নেই। দোয়ার ♥ ট্যাপ করুন।', 'No favourites yet. Tap ♥ on a dua.')}</div>`}`);
}

function viewDua(slug) {
  const dua = duaBySlug(slug);
  if (!dua) { setMain(`<div class="card"><h1>${t('দোয়া পাওয়া যায়নি', 'Dua not found')}</h1><a class="btn primary" href="#/">${t('হোমে যান', 'Go home')}</a></div>`); return; }
  const fav = isFavourite(slug);
  const links = sourceLinks(dua);
  const mem = state.memorize[slug];
  setMain(`
    <p><a href="#/category/${esc(dua.category)}">← ${esc(catMeta(dua.category)[lang()])}</a></p>
    <article class="dua-card">
      <div class="dua-head">
        <div><h1 class="page-title" style="margin:0">${esc(duaTitle(dua))}</h1>
        <div class="dua-title-en">${esc(lang() === 'en' ? dua.titleBn : dua.titleEn)}</div></div>
        <button class="fav-btn ${fav ? 'on' : ''}" data-action="toggle-fav" data-slug="${esc(slug)}" aria-pressed="${fav}" aria-label="Favourite">${fav ? '♥' : '♡'}</button>
      </div>
      <p class="arabic large" lang="ar" dir="rtl">${esc(dua.arabic)}</p>
      <div class="label">${t('বাংলা উচ্চারণ', 'Bangla pronunciation')}</div>
      <p class="pronunciation">${esc(dua.pronunciationBn)}</p>
      <div class="label">${t('বাংলা অর্থ', 'Bangla meaning')}</div>
      <p class="meaning">${esc(dua.meaningBn)}</p>
      <p class="muted">${t('সূত্র / বইয়ের রেফারেন্স', 'Source / book reference')}: <strong>${esc(enDigits(dua.source))}</strong>${dua.repeatNote ? `<br>${t('পুনরাবৃত্তি', 'Repeat')}: ${esc(enDigits(dua.repeatNote))}` : ''}</p>
      ${links.length ? `<div>${links.map((l) => `<a class="chip link" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('')}</div>` : ''}
      <div class="btn-row" style="margin-top:14px">
        <button class="btn" data-action="copy-dua" data-slug="${esc(slug)}">⧉ ${t('কপি', 'Copy')}</button>
        <button class="btn" data-action="share-dua" data-slug="${esc(slug)}">↗ ${t('শেয়ার', 'Share')}</button>
        <button class="btn gold" data-action="share-card" data-slug="${esc(slug)}">🖼 ${t('শেয়ার কার্ড', 'Share card')}</button>
      </div>
      <div class="btn-row" style="margin-top:9px">
        <button class="btn" data-action="add-to-collection" data-slug="${esc(slug)}">📚 ${t('কালেকশনে যোগ', 'Add to collection')}</button>
        <a class="btn" href="#/memorize?slug=${encodeURIComponent(slug)}">🧠 ${t('মুখস্থ করুন', 'Memorize')}${mem ? ` · ${esc(mem.status)}` : ''}</a>
        ${dua.custom ? `<button class="btn danger" data-action="delete-custom-dua" data-slug="${esc(slug)}">${t('মুছে ফেলুন', 'Delete')}</button>` : ''}
      </div>
    </article>
    <section class="card" aria-label="Audio pronunciation">
      <h2>🔊 ${t('আরবি উচ্চারণ শুনুন', 'Listen to Arabic')}</h2>
      <p class="small muted">${t('ডিভাইসের আরবি ভয়েস (TTS) ব্যবহার হয় — এটি রেকর্ড করা তিলাওয়াত নয়। ভয়েস ডিভাইস অনুযায়ী বদলাতে পারে।', 'Uses your device Arabic voice (TTS) — not a recorded recitation. Voice varies by device.')}</p>
      <label class="check"><input type="checkbox" id="ttsSlow"> ${t('ধীরে শুনুন', 'Slow speed')}</label>
      <div class="btn-row" style="margin-top:10px">
        ${[1, 3, 7, 33].map((n) => `<button class="btn ${n === 1 ? 'primary' : ''}" data-action="speak" data-slug="${esc(slug)}" data-repeat="${n}">▶ ${n}×</button>`).join('')}
        <button class="btn danger" data-action="stop-speak">■ ${t('বন্ধ', 'Stop')}</button>
      </div>
      <p id="ttsStatus" class="small muted" aria-live="polite"></p>
    </section>`);
}

function viewRoutine() {
  const key = dateKey();
  const progress = routineProgress(key);
  const doneMap = state.routine[key] || {};
  const firstUndone = routineSlugs().find((slug) => !doneMap[slug]);
  setMain(`<h1 class="page-title">☰ ${t('দৈনিক রুটিন', 'Daily Routine')}</h1>
    <p class="subtitle">${esc(key)} · ${esc(hijriText())}</p>
    <div class="card">
      <p style="margin-top:0"><strong>${progress.done}/${progress.total}</strong> · ${progress.pct}% ${progress.done === progress.total ? '🎉 ' + t('আজকের রুটিন শেষ, আলহামদুলিল্লাহ!', 'Routine complete, Alhamdulillah!') : ''}</p>
      <div class="progress"><i style="width:${progress.pct}%"></i></div>
      ${firstUndone ? `<a class="btn primary" style="margin-top:12px;width:100%" href="#routine-${esc(firstUndone)}">${t('যেখানে ছিলাম সেখান থেকে চালিয়ে যান', 'Resume where I left off')} →</a>` : ''}
      <button class="btn" style="margin-top:9px;width:100%" data-action="reset-routine">${t('আজকের টিক মুছুন', "Reset today's ticks")}</button>
    </div>
    ${ROUTINE.map(([id, bn, en, slugs]) => {
      const unique = [...new Set(slugs)].filter((s) => duaBySlug(s));
      const done = unique.filter((s) => doneMap[s]).length;
      return `<div class="section-title"><h2>${t(bn, en)}</h2><span class="muted">${done}/${unique.length}</span></div>` +
        unique.map((slug) => {
          const dua = duaBySlug(slug);
          const checked = Boolean(doneMap[slug]);
          return `<article class="dua-card" id="routine-${esc(slug)}">
            <label class="check" style="font-size:1.05rem"><input type="checkbox" data-action-change="routine-toggle" data-slug="${esc(slug)}" ${checked ? 'checked' : ''}>
            <span><strong>${esc(duaTitle(dua))}</strong> <span class="muted small">· ${esc(enDigits(dua.source))}</span></span></label>
            <p class="arabic" lang="ar" dir="rtl">${esc(dua.arabic)}</p>
            <p class="pronunciation">${esc(dua.pronunciationBn)}</p>
            <p class="meaning muted">${esc(dua.meaningBn)}</p>
            <a class="btn small" href="#/dua/${encodeURIComponent(slug)}">${t('বিস্তারিত', 'Details')}</a>
          </article>`;
        }).join('');
    }).join('')}`);
}

function memorizeQueue() {
  const today = dateKey();
  return Object.entries(state.memorize)
    .filter(([, v]) => v.status === 'learning' || (v.due && v.due <= today))
    .sort((a, b) => String(a[1].due || '').localeCompare(String(b[1].due || '')));
}
function viewMemorize(params) {
  const requested = params.get('slug');
  if (requested && duaBySlug(requested)) memorizeSession = { slug: requested, reveal: 0 };
  const queue = memorizeQueue();
  if (!memorizeSession.slug && queue.length) memorizeSession.slug = queue[0][0];
  const dua = memorizeSession.slug ? duaBySlug(memorizeSession.slug) : null;
  const learning = Object.values(state.memorize).filter((v) => v.status === 'learning').length;
  const memorized = Object.values(state.memorize).filter((v) => v.status === 'memorized').length;
  const due = queue.length;
  setMain(`<h1 class="page-title">🧠 ${t('মুখস্থ করুন', 'Memorize mode')}</h1>
    <p class="subtitle">${t('শিখছি', 'Learning')}: ${learning} · ${t('মুখস্থ হয়েছে', 'Memorized')}: ${memorized} · ${t('আজ রিভিউ', 'Review due')}: ${due}</p>
    <div class="card">
      <label for="memorizeSelect" style="margin-top:0">${t('দোয়া বেছে নিন', 'Choose a dua')}</label>
      <select id="memorizeSelect">
        <option value="">— ${t('বেছে নিন', 'Select')} —</option>
        ${allDuas().map((d) => `<option value="${esc(d.slug)}" ${dua && d.slug === dua.slug ? 'selected' : ''}>${esc(duaTitle(d))}</option>`).join('')}
      </select>
      ${queue.length ? `<p class="small muted">${t('রিভিউ কিউ', 'Review queue')}: ${queue.slice(0, 8).map(([slug]) => `<a class="chip" href="#/memorize?slug=${encodeURIComponent(slug)}">${esc(duaTitle(duaBySlug(slug) || { titleBn: slug, titleEn: slug }))}</a>`).join('')}</p>` : ''}
    </div>
    ${dua ? `<article class="dua-card">
      <h2 style="margin-top:0">${esc(duaTitle(dua))}</h2>
      <p class="arabic large" lang="ar" dir="rtl">${esc(dua.arabic)}</p>
      <div class="label">${t('উচ্চারণ', 'Pronunciation')}</div>
      <p class="pronunciation ${memorizeSession.reveal < 1 ? 'hidden-text' : ''}">${esc(dua.pronunciationBn)}</p>
      <div class="label">${t('অর্থ', 'Meaning')}</div>
      <p class="meaning ${memorizeSession.reveal < 2 ? 'hidden-text' : ''}">${esc(dua.meaningBn)}</p>
      <p class="small muted">${esc(enDigits(dua.source))}${state.memorize[dua.slug] ? ` · ${esc(state.memorize[dua.slug].status)} · ${t('পরের রিভিউ', 'next review')} ${esc(state.memorize[dua.slug].due || '—')}` : ''}</p>
      <div class="btn-row">
        ${memorizeSession.reveal < 1 ? `<button class="btn primary" data-action="memorize-reveal">${t('উচ্চারণ দেখান', 'Reveal pronunciation')}</button>` : ''}
        ${memorizeSession.reveal === 1 ? `<button class="btn primary" data-action="memorize-reveal">${t('অর্থ দেখান', 'Reveal meaning')}</button>` : ''}
        ${memorizeSession.reveal >= 2 ? `<button class="btn" data-action="memorize-hide">${t('আবার লুকান', 'Hide again')}</button>` : ''}
      </div>
      <div class="btn-row" style="margin-top:9px">
        <button class="btn" data-action="memorize-status" data-slug="${esc(dua.slug)}" data-status="learning">📖 ${t('শিখছি', 'Learning')}</button>
        <button class="btn primary" data-action="memorize-status" data-slug="${esc(dua.slug)}" data-status="memorized">✓ ${t('মুখস্থ হয়েছে', 'Memorized')}</button>
        <button class="btn" data-action="speak" data-slug="${esc(dua.slug)}" data-repeat="3">🔊 3×</button>
      </div>
      <p id="ttsStatus" class="small muted" aria-live="polite"></p>
    </article>` : `<div class="card">${t('উপরে থেকে একটি দোয়া বেছে নিন। উচ্চারণ ও অর্থ লুকিয়ে ধাপে ধাপে দেখাতে পারবেন।', 'Choose a dua above. Pronunciation and meaning stay hidden until you reveal them step by step.')}</div>`}`);
  $('#memorizeSelect').addEventListener('change', (e) => {
    if (e.target.value) location.hash = '#/memorize?slug=' + encodeURIComponent(e.target.value);
  });
}

function viewCollections() {
  setMain(`<h1 class="page-title">📚 ${t('আমার কালেকশন', 'My Collections')}</h1>
    <p class="subtitle">${t('নিজের মতো করে দোয়ার তালিকা সাজান।', 'Make your own dua lists.')}</p>
    <form id="newCollectionForm" class="card">
      <label for="collectionName" style="margin-top:0">${t('নতুন কালেকশনের নাম', 'New collection name')}</label>
      <input id="collectionName" type="text" maxlength="80" placeholder="${t('যেমন: সকালের প্রিয় দোয়া', 'e.g. My morning duas')}" required>
      <button class="btn primary" style="margin-top:10px;width:100%" type="submit">+ ${t('কালেকশন তৈরি করুন', 'Create collection')}</button>
    </form>
    ${state.collections.map((c) => `<div class="card">
      <div class="section-title" style="margin-top:0"><h2>${esc(c.name)}</h2><span class="muted">${c.items.length} ${t('দোয়া', 'duas')}</span></div>
      ${c.note ? `<p class="muted">${esc(c.note)}</p>` : ''}
      <div class="btn-row">
        <a class="btn primary" href="#/collection/${esc(c.id)}">${t('খুলুন', 'Open')}</a>
        <button class="btn" data-action="rename-collection" data-id="${esc(c.id)}">${t('নাম বদলান', 'Rename')}</button>
        <button class="btn danger" data-action="delete-collection" data-id="${esc(c.id)}">${t('মুছুন', 'Delete')}</button>
      </div>
    </div>`).join('') || `<div class="card">${t('এখনো কোনো কালেকশন নেই।', 'No collections yet.')}</div>`}`);
  $('#newCollectionForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#collectionName').value.trim();
    if (!name) return;
    state.collections.push({ id: uid(), name, note: '', items: [], createdAt: new Date().toISOString() });
    saveState(); toast(t('কালেকশন তৈরি হয়েছে ✓', 'Collection created ✓')); render();
  });
}
function viewCollection(id) {
  const collection = state.collections.find((c) => c.id === id);
  if (!collection) { setMain(`<div class="card">${t('কালেকশন পাওয়া যায়নি।', 'Collection not found.')}</div>`); return; }
  setMain(`<p><a href="#/collections">← ${t('সব কালেকশন', 'All collections')}</a></p>
    <h1 class="page-title">📚 ${esc(collection.name)}</h1>
    <div class="card">
      <label for="collectionNote" style="margin-top:0">${t('কালেকশনের নোট', 'Collection note')}</label>
      <textarea id="collectionNote" maxlength="1000" placeholder="${t('নোট লিখুন…', 'Write a note…')}">${esc(collection.note || '')}</textarea>
      <button class="btn primary" style="margin-top:10px" data-action="save-collection-note" data-id="${esc(id)}">${t('নোট সেভ করুন', 'Save note')}</button>
      <label for="collectionAddSelect">${t('দোয়া যোগ করুন', 'Add a dua')}</label>
      <select id="collectionAddSelect"><option value="">— ${t('বেছে নিন', 'Select')} —</option>
      ${allDuas().filter((d) => !collection.items.some((i) => i.slug === d.slug)).map((d) => `<option value="${esc(d.slug)}">${esc(duaTitle(d))}</option>`).join('')}</select>
      <button class="btn" style="margin-top:10px" data-action="collection-add-selected" data-id="${esc(id)}">+ ${t('যোগ করুন', 'Add')}</button>
    </div>
    ${collection.items.map((item, index) => {
      const dua = duaBySlug(item.slug);
      if (!dua) return '';
      return `<article class="dua-card">
        <div class="dua-head"><div><p class="dua-title">${index + 1}. ${esc(duaTitle(dua))}</p><div class="dua-title-en">${esc(enDigits(dua.source))}</div></div>
        <div class="btn-row" style="flex-wrap:nowrap">
          <button class="btn small" data-action="collection-move" data-id="${esc(id)}" data-index="${index}" data-dir="-1" ${index === 0 ? 'disabled' : ''} aria-label="Move up">↑</button>
          <button class="btn small" data-action="collection-move" data-id="${esc(id)}" data-index="${index}" data-dir="1" ${index === collection.items.length - 1 ? 'disabled' : ''} aria-label="Move down">↓</button>
        </div></div>
        <p class="arabic" lang="ar" dir="rtl">${esc(dua.arabic)}</p>
        <p class="pronunciation">${esc(dua.pronunciationBn)}</p>
        <p class="meaning muted">${esc(dua.meaningBn)}</p>
        <label>${t('এই দোয়ার নোট', 'Note for this dua')}</label>
        <input type="text" maxlength="300" value="${esc(item.note || '')}" data-collection-item-note="${index}" placeholder="${t('নোট…', 'Note…')}">
        <div class="btn-row" style="margin-top:10px">
          <a class="btn small primary" href="#/dua/${encodeURIComponent(dua.slug)}">${t('খুলুন', 'Open')}</a>
          <button class="btn small" data-action="collection-save-item-note" data-id="${esc(id)}" data-index="${index}">${t('নোট সেভ', 'Save note')}</button>
          <button class="btn small danger" data-action="collection-remove" data-id="${esc(id)}" data-index="${index}">${t('সরান', 'Remove')}</button>
        </div>
      </article>`;
    }).join('') || `<div class="card">${t('এই কালেকশন খালি। উপরে থেকে দোয়া যোগ করুন।', 'This collection is empty. Add duas above.')}</div>`}`);
}

function viewTasbih() {
  const step = TASBIH_STEPS[tasbih.index];
  const totalDone = TASBIH_STEPS.slice(0, tasbih.index).reduce((a, s) => a + s.target, 0) + tasbih.count;
  setMain(`<h1 class="page-title">📿 ${t('তাসবিহ কাউন্টার', 'Tasbih Counter')}</h1>
    <p class="subtitle">33 · 33 · 33 · 1</p>
    <div class="card center">
      <div class="btn-row">${TASBIH_STEPS.map((s, i) => `<span class="chip" style="${i === tasbih.index ? 'background:var(--brand);color:#fff' : ''}">${esc(lang() === 'en' ? s.en : s.bn)} ${s.target}</span>`).join('')}</div>
      <p class="arabic large" lang="ar" dir="rtl" style="text-align:center">${esc(step.ar)}</p>
      <p style="font-size:1.25rem;font-weight:800;margin:0">${esc(lang() === 'en' ? step.en : step.bn)}</p>
      <div class="tasbih-count" aria-live="polite">${tasbih.count}<span class="muted" style="font-size:1.4rem">/${step.target}</span></div>
      <button class="tasbih-btn" data-action="tasbih-tap" aria-label="Count">${t('ট্যাপ করুন', 'Tap')}</button>
      <p class="muted">${t('মোট', 'Total')}: ${totalDone}/100</p>
      <div class="progress"><i style="width:${totalDone}%"></i></div>
      <div class="btn-row" style="margin-top:14px">
        <button class="btn" data-action="tasbih-undo" ${tasbih.history.length ? '' : 'disabled'}>↩ ${t('আগেরটি', 'Undo')}</button>
        <button class="btn danger" data-action="tasbih-restart">↻ ${t('আবার শুরু', 'Restart')}</button>
      </div>
    </div>`);
}

function viewReferences() {
  const refs = [
    ['📖', 'Quran.com', t('কুরআন পড়ুন, অনুবাদ ও তাফসিরসহ', 'Read the Qur’an with translation and tafsir'), 'https://quran.com'],
    ['📚', 'Sunnah.com', t('সহীহ বুখারী, মুসলিমসহ হাদিসের বই', 'Hadith books including Bukhari and Muslim'), 'https://sunnah.com'],
    ['🕌', 'Sahih al-Bukhari', t('সহীহ বুখারী — Sunnah.com', 'Sahih al-Bukhari on Sunnah.com'), 'https://sunnah.com/bukhari'],
    ['🕌', 'Sahih Muslim', t('সহীহ মুসলিম — Sunnah.com', 'Sahih Muslim on Sunnah.com'), 'https://sunnah.com/muslim'],
    ['🌙', 'Hisnul Muslim', t('দৈনন্দিন দোয়ার সংকলন', 'Fortress of the Muslim duas'), 'https://sunnah.com/hisn']
  ];
  setMain(`<h1 class="page-title">📖 ${t('কুরআন ও সহীহ হাদিস', "Qur'an & Sahih Hadith")}</h1>
    <p class="subtitle">${t('প্রতিটি দোয়ার কার্ডেও সূত্রের লিংক দেওয়া আছে।', 'Each dua card also has its source link.')}</p>
    <div class="grid grid-2">${refs.map(([icon, name, desc, url]) => `<a class="tile" href="${url}" target="_blank" rel="noopener noreferrer"><span class="tile-icon">${icon}</span><strong>${esc(name)} ↗</strong><small>${esc(desc)}</small></a>`).join('')}</div>
    <div class="card"><h2>${t('এই অ্যাপের দোয়ার সূত্র', 'Sources in this app')}</h2>
    <p class="muted">${t('দোয়াগুলো কুরআন ও পরিচিত হাদিস গ্রন্থ (বুখারী, মুসলিম, আবু দাউদ, তিরমিযী, ইবনে মাজাহ) থেকে নেওয়া, প্রতিটির বই ও নম্বরসহ। কোনো সূত্র যাচাই করা না গেলে AI-add দোয়া যোগ করে না, আরো তথ্য চায়।', 'Duas are from the Qur’an and well-known hadith books (Bukhari, Muslim, Abu Dawud, Tirmidhi, Ibn Majah), each with book and number. If a source cannot be verified, AI-add asks for more detail instead of adding it.')}</p></div>`);
}

function viewMore() {
  const items = [
    ['#/favourites', '♥', 'প্রিয় দোয়া', 'Favourite Dua'], ['#/memorize', '🧠', 'মুখস্থ করুন', 'Memorize'],
    ['#/collections', '📚', 'আমার কালেকশন', 'My Collections'], ['#/tasbih', '📿', 'তাসবিহ', 'Tasbih'],
    ['#/qibla', '🧭', 'কিবলা কম্পাস', 'Qibla compass'], ['#/ramadan', '🌙', 'রমজান মোড', 'Ramadan mode'],
    ['#/calendar', '🗓️', 'হিজরি ক্যালেন্ডার', 'Hijri calendar'], ['#/weather', '🌤️', 'আবহাওয়া', 'Weather'],
    ['#/references', '📖', 'কুরআন ও হাদিস', "Qur'an & Hadith"], ['#/ai-add', '✨', 'AI দিয়ে দোয়া যোগ', 'AI-add dua'],
    ['#/settings', '⚙', 'সেটিংস ও ব্যাকআপ', 'Settings & backup']
  ];
  setMain(`<h1 class="page-title">${t('আরো ফিচার', 'More features')}</h1>
    <div class="grid grid-2">${items.map(([href, icon, bn, en]) => `<a class="tile" href="${href}"><span class="tile-icon">${icon}</span><strong>${t(bn, en)}</strong></a>`).join('')}</div>`);
}

async function viewPrayer() {
  setMain(`<h1 class="page-title">◷ ${t('নামাজের সময়', 'Prayer times')}</h1>
    <p class="subtitle">${esc(state.settings.location.label)} · ${esc(hijriText())}</p>
    <div id="prayerBody"><div class="card center"><div class="spinner"></div><p>${t('লোড হচ্ছে…', 'Loading…')}</p></div></div>`);
  try {
    const data = await fetchPrayerDay();
    const body = $('#prayerBody'); if (!body) return;
    const rows = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
    body.innerHTML = `
      <section class="hero"><div id="prayerCountdown"></div></section>
      ${data.cached ? `<div class="alert warn">📴 ${t('অফলাইন/সার্ভার সমস্যা — সর্বশেষ সংরক্ষিত সময় দেখানো হচ্ছে।', 'Offline/server issue — showing last saved times.')}</div>` : ''}
      <div class="card">
        ${rows.map((p) => `<div class="prayer-row" data-prayer-row="${p}"><span><strong>${esc(prayerName(p))}</strong> <span class="muted small">${esc(p)}</span></span><span class="prayer-time">${esc(fmtTime(data.timings[p]))}</span></div>`).join('')}
        <div class="prayer-row"><span>🌙 <strong>${t('সাহরি শেষ (ইমসাক)', 'Sahri end (Imsak)')}</strong></span><span class="prayer-time">${esc(fmtTime(data.timings.Imsak))}</span></div>
        <div class="prayer-row"><span>🌇 <strong>${t('ইফতার (মাগরিব)', 'Iftar (Maghrib)')}</strong></span><span class="prayer-time">${esc(fmtTime(data.timings.Maghrib))}</span></div>
        <div class="prayer-row"><span>🌅 ${t('সূর্যোদয়', 'Sunrise')} · 🌇 ${t('সূর্যাস্ত', 'Sunset')}</span><span class="prayer-time">${esc(fmtTime(data.timings.Sunrise))} · ${esc(fmtTime(data.timings.Sunset || data.timings.Maghrib))}</span></div>
        <p class="small muted">${t('হিজরি তারিখ', 'Hijri date')}: ${esc(hijriText())} · ${t('পদ্ধতি', 'Method')}: ${esc((METHODS.find((m) => m[0] === state.settings.method) || [])[1] || state.settings.method)} · ${t('আসর', 'Asr')}: ${state.settings.school === 1 ? 'Hanafi' : 'Shafi'} · <a href="#/settings">${t('লোকেশন/সেটিংস বদলান', 'Change location/settings')}</a></p>
      </div>
      ${namazQuickHtml()}`;
    const renderCountdown = () => {
      const el = $('#prayerCountdown'); if (!el) return;
      const { current, next, diffMin } = currentNextPrayer(data.timings);
      el.innerHTML = `<p style="margin:0">${t('বর্তমান ওয়াক্ত', 'Current prayer')}: <strong>${esc(prayerName(current.name))}</strong></p>
        <div class="big-time">${esc(prayerName(next.name))} ${esc(fmtTime(next.time))}</div>
        <p style="margin:0">${t('বাকি', 'in')} <strong>${esc(countdownText(diffMin))}</strong>${next.tomorrow ? ' · ' + t('আগামীকাল', 'tomorrow') : ''}</p>`;
      $$('[data-prayer-row]').forEach((row) => row.classList.toggle('current', row.dataset.prayerRow === current.name));
    };
    everySecond(renderCountdown);
  } catch {
    const body = $('#prayerBody');
    if (body) body.innerHTML = `<div class="alert error">${t('নামাজের সময় আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন, অথবা Settings-এ লোকেশন ঠিক করুন।', 'Could not load prayer times. Check internet and retry, or fix location in Settings.')}</div>
      <div class="btn-row"><button class="btn primary" data-action="reload-route">${t('আবার চেষ্টা করুন', 'Retry')}</button><a class="btn" href="#/settings">Settings</a></div>`;
  }
}

async function viewWeather() {
  setMain(`<h1 class="page-title">🌤️ ${t('আবহাওয়া', 'Weather')}</h1>
    <p class="subtitle">${esc(state.settings.location.label)}</p>
    <div id="weatherBody"><div class="card center"><div class="spinner"></div><p>${t('লোড হচ্ছে…', 'Loading…')}</p></div></div>`);
  try {
    const { data, cached } = await fetchWeather();
    const body = $('#weatherBody'); if (!body) return;
    const cur = data.current; const label = weatherLabel(cur.weather_code);
    const today = data.daily;
    const hourNow = new Date().getHours();
    const hours = data.hourly.time.map((time, i) => ({ time, temp: data.hourly.temperature_2m[i], code: data.hourly.weather_code[i], rain: data.hourly.precipitation_probability?.[i] }))
      .filter((h) => new Date(h.time).getDate() === new Date().getDate() && new Date(h.time).getHours() >= hourNow).slice(0, 12);
    body.innerHTML = `
      ${cached ? `<div class="alert warn">📴 ${t('সর্বশেষ সংরক্ষিত আবহাওয়া দেখানো হচ্ছে।', 'Showing last saved weather.')}</div>` : ''}
      <section class="hero center">
        <div style="font-size:3rem">${label.icon}</div>
        <div class="big-time">${Math.round(cur.temperature_2m)}°C</div>
        <p>${esc(label.text)} · ${t('অনুভূত', 'Feels like')} ${Math.round(cur.apparent_temperature)}°C</p>
        <p class="small">💧 ${t('আর্দ্রতা', 'Humidity')} ${Math.round(cur.relative_humidity_2m)}% · 💨 ${t('বাতাস', 'Wind')} ${Math.round(cur.wind_speed_10m)} km/h</p>
        <p class="small">🌅 ${t('সূর্যোদয়', 'Sunrise')} ${esc(fmtTime(String(today.sunrise[0]).slice(11, 16)))} · 🌇 ${t('সূর্যাস্ত', 'Sunset')} ${esc(fmtTime(String(today.sunset[0]).slice(11, 16)))}</p>
      </section>
      <div class="card"><h2>${t('আজকের বাকি সময়', 'Rest of today')}</h2>
        <div class="hourly">${hours.map((h) => `<div class="hour"><div class="small muted">${esc(fmtTime(String(h.time).slice(11, 16)))}</div><div style="font-size:1.4rem">${weatherLabel(h.code).icon}</div><strong>${Math.round(h.temp)}°</strong>${h.rain !== undefined ? `<div class="small muted">🌧 ${Math.round(h.rain)}%</div>` : ''}</div>`).join('') || `<p class="muted">${t('তথ্য নেই', 'No data')}</p>`}</div>
      </div>
      <div class="card"><h2>${t('5 দিনের পূর্বাভাস', '5-day forecast')}</h2>
        ${today.time.map((day, i) => `<div class="prayer-row"><span>${weatherLabel(today.weather_code[i]).icon} <strong>${esc(new Date(day + 'T12:00:00').toLocaleDateString(lang() === 'en' ? 'en-GB' : 'bn-BD', { weekday: 'short', day: 'numeric', month: 'short' }))}</strong> <span class="muted small">${esc(weatherLabel(today.weather_code[i]).text)}</span></span><span class="prayer-time">${Math.round(today.temperature_2m_max[i])}° / ${Math.round(today.temperature_2m_min[i])}°</span></div>`).join('')}
        <p class="small muted">${t('তথ্য: Open-Meteo', 'Data: Open-Meteo')} · <a href="#/settings">${t('লোকেশন বদলান', 'Change location')}</a></p>
      </div>`;
  } catch {
    const body = $('#weatherBody');
    if (body) body.innerHTML = `<div class="alert error">${t('আবহাওয়া আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।', 'Could not load weather. Check internet and retry.')}</div><button class="btn primary" data-action="reload-route">${t('আবার চেষ্টা করুন', 'Retry')}</button>`;
  }
}

function viewQibla() {
  const { latitude, longitude, label } = state.settings.location;
  const bearing = qiblaBearing(latitude, longitude);
  setMain(`<h1 class="page-title">🧭 ${t('কিবলা কম্পাস', 'Qibla compass')}</h1>
    <p class="subtitle">${esc(label)} · ${latitude.toFixed(3)}, ${longitude.toFixed(3)}</p>
    <div class="card center">
      <p style="font-size:1.2rem;margin-top:0">${t('কিবলার দিক', 'Qibla direction')}: <strong>${Math.round(bearing)}° ${cardinal(bearing)}</strong> ${t('(উত্তর থেকে ঘড়ির কাঁটার দিকে)', '(clockwise from North)')}</p>
      <div class="compass-wrap"><div class="compass" id="compassDial">
        <span class="north">N</span>
        <div class="needle" id="qiblaNeedle" style="transform:rotate(${bearing}deg)"></div>
        <div class="center-dot"></div>
      </div></div>
      <p id="compassStatus" class="muted">${t('কম্পাস চালু করলে সুই আপনার ফোনের দিক অনুযায়ী ঘুরবে। না হলে উপরের ডিগ্রি দেখে উত্তর দিক থেকে মাপুন।', 'Start the compass and the needle will follow your phone direction. Otherwise measure the degrees above from North.')}</p>
      <div class="btn-row">
        <button class="btn primary" data-action="start-compass">🧭 ${t('কম্পাস চালু করুন', 'Start compass')}</button>
        <a class="btn" href="#/settings">${t('লোকেশন বদলান', 'Change location')}</a>
      </div>
      <p class="small muted">${t('ফোন সমতল ধরে রাখুন, ধাতব জিনিস থেকে দূরে থাকুন। কম্পাস সব ডিভাইসে থাকে না।', 'Hold the phone flat, away from metal. Not every device has a compass sensor.')}</p>
    </div>`);
  window.__qiblaBearing = bearing;
}

async function viewRamadan() {
  const active = isRamadanNow();
  const nextRamadan = nextIslamicDay(9, 1);
  const h = hijriParts();
  setMain(`<h1 class="page-title">🌙 ${t('রমজান মোড', 'Ramadan mode')}</h1>
    <p class="subtitle">${esc(hijriText())} · ${active ? t('রমজান চলছে', 'Ramadan is active') : t('রমজান এখন চলছে না', 'Ramadan is not active now')}${nextRamadan && !active ? ` · ${t('পরের রমজান প্রায়', 'Next Ramadan in about')} ${nextRamadan.inDays} ${t('দিন পর', 'days')}` : ''}</p>
    <div class="card">
      <label for="ramadanModeSelect" style="margin-top:0">${t('রমজান মোড', 'Ramadan mode')}</label>
      <select id="ramadanModeSelect">
        <option value="auto" ${state.settings.ramadanMode === 'auto' ? 'selected' : ''}>${t('অটো (হিজরি তারিখ অনুযায়ী)', 'Auto (by Hijri date)')}</option>
        <option value="on" ${state.settings.ramadanMode === 'on' ? 'selected' : ''}>${t('চালু রাখুন', 'Always on')}</option>
        <option value="off" ${state.settings.ramadanMode === 'off' ? 'selected' : ''}>${t('বন্ধ রাখুন', 'Always off')}</option>
      </select>
      <div id="ramadanCountdown" style="margin-top:14px"><p class="muted">${t('সাহরি/ইফতারের সময় লোড হচ্ছে…', 'Loading Sahri/Iftar times…')}</p></div>
    </div>
    <div class="card">
      <h2>✓ ${t('রোজার ট্র্যাকার', 'Fasting tracker')}</h2>
      <div id="fastingTracker"></div>
    </div>
    <div class="section-title"><h2>${t('রমজানের দোয়া', 'Ramadan duas')}</h2></div>
    ${['iftar-dua', 'laylatul-qadr-dua', 'seeing-crescent', 'guest-iftar-dua'].map(duaBySlug).filter(Boolean).map((d) => duaCardHtml(d)).join('')}
    <div class="card"><h2>🗓️ ${t('রমজানের সময়সূচি', 'Ramadan timetable')}</h2><div id="ramadanTable"><p class="muted">${t('লোড হচ্ছে…', 'Loading…')}</p></div></div>`);
  $('#ramadanModeSelect').addEventListener('change', (e) => {
    state.settings.ramadanMode = e.target.value; saveState(); render();
  });
  renderFastingTracker();
  try {
    const data = await fetchPrayerDay();
    const el = $('#ramadanCountdown');
    if (el) {
      const renderCd = () => {
        const now = nowMinutes();
        const sahri = minutesOf(data.timings.Imsak);
        const iftar = minutesOf(data.timings.Maghrib);
        const fajr = minutesOf(data.timings.Fajr);
        let line;
        if (now < sahri) line = `🌙 ${t('সাহরি শেষ হতে বাকি', 'Sahri ends in')} <strong>${esc(countdownText(sahri - now))}</strong> (${esc(fmtTime(data.timings.Imsak))})`;
        else if (now < iftar) line = `🌇 ${t('ইফতার হতে বাকি', 'Iftar in')} <strong>${esc(countdownText(iftar - now))}</strong> (${esc(fmtTime(data.timings.Maghrib))})`;
        else line = `🌙 ${t('আজকের ইফতার হয়ে গেছে। আগামীকাল ফজর', "Today's Iftar is done. Tomorrow Fajr")} ${esc(fmtTime(data.timings.Fajr))}`;
        el.innerHTML = `<p style="font-size:1.15rem;margin:0">${line}</p>
          <p class="muted">${t('সাহরি শেষ', 'Sahri end')} ${esc(fmtTime(data.timings.Imsak))} · ${t('ফজর', 'Fajr')} ${esc(fmtTime(data.timings.Fajr))} · ${t('ইফতার', 'Iftar')} ${esc(fmtTime(data.timings.Maghrib))}${h && h.month === 9 ? ` · ${t('রমজান', 'Ramadan')} ${h.day}` : ''}${data.cached ? ' · ' + t('সর্বশেষ সংরক্ষিত', 'last saved') : ''}</p>`;
      };
      everySecond(renderCd);
    }
  } catch {
    const el = $('#ramadanCountdown');
    if (el) el.innerHTML = `<div class="alert error">${t('সময় আনা যায়নি। ইন্টারনেট দেখুন।', 'Could not load times. Check internet.')}</div>`;
  }
  loadRamadanTable();
}
function renderFastingTracker() {
  const el = $('#fastingTracker'); if (!el) return;
  const today = dateKey();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  el.innerHTML = days.map((key) => {
    const rec = state.fasting[key] || {};
    return `<div class="prayer-row"><span><strong>${esc(key)}</strong> <span class="muted small">${esc(hijriText(parseDateKey(key)))}</span></span>
      <span class="btn-row">
        <button class="btn small ${rec.status === 'fasted' ? 'active' : ''}" data-action="fasting-mark" data-date="${key}" data-status="fasted">✓ ${t('রোজা', 'Fasted')}</button>
        <button class="btn small ${rec.status === 'missed' ? 'missed-active' : ''}" data-action="fasting-mark" data-date="${key}" data-status="missed">✗ ${t('মিস', 'Missed')}</button>
        <button class="btn small ${rec.status === 'qaza' ? 'gold' : ''}" data-action="fasting-mark" data-date="${key}" data-status="qaza">↺ ${t('কাজা', 'Qaza')}</button>
      </span></div>`;
  }).join('') + `<p class="small muted">${t('একই বোতাম আবার ট্যাপ করলে মুছে যাবে।', 'Tap the same button again to clear.')}</p>`;
}
async function loadRamadanTable() {
  const el = $('#ramadanTable'); if (!el) return;
  try {
    let rows = [];
    const now = new Date();
    for (let offset = 0; offset < 13 && !rows.length; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      const month = await fetchPrayerMonth(d.getFullYear(), d.getMonth() + 1);
      rows = month.filter((day) => day.date && day.date.hijri && Number(day.date.hijri.month.number) === 9);
      if (rows.length && offset > 0) {
        // Keep scanning one more month in case Ramadan spans two Gregorian months.
        const d2 = new Date(now.getFullYear(), now.getMonth() + offset + 1, 1);
        try {
          const month2 = await fetchPrayerMonth(d2.getFullYear(), d2.getMonth() + 1);
          rows = rows.concat(month2.filter((day) => day.date && day.date.hijri && Number(day.date.hijri.month.number) === 9));
        } catch { /* first month is enough */ }
      }
    }
    if (!rows.length) { el.innerHTML = `<p class="muted">${t('সময়সূচি পাওয়া যায়নি।', 'Timetable not available.')}</p>`; return; }
    el.innerHTML = `<div class="table-wrap"><table><thead><tr><th>${t('রমজান', 'Ramadan')}</th><th>${t('তারিখ', 'Date')}</th><th>${t('সাহরি শেষ', 'Sahri end')}</th><th>${t('ফজর', 'Fajr')}</th><th>${t('ইফতার', 'Iftar')}</th></tr></thead>
      <tbody>${rows.map((day) => `<tr><td>${esc(day.date.hijri.day)}</td><td>${esc(day.date.gregorian.date)}</td><td>${esc(fmtTime(day.timings.Imsak))}</td><td>${esc(fmtTime(day.timings.Fajr))}</td><td>${esc(fmtTime(day.timings.Maghrib))}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted">${t('চাঁদ দেখার ওপর নির্ভর করে তারিখ বদলাতে পারে। স্থানীয় ঘোষণা অনুসরণ করুন।', 'Dates may change with moon sighting. Follow your local announcement.')}</p>`;
  } catch {
    el.innerHTML = `<div class="alert warn">${t('সময়সূচি আনা যায়নি (ইন্টারনেট প্রয়োজন)।', 'Could not load timetable (internet required).')}</div>`;
  }
}

function viewCalendar() {
  const cursor = hijriMonthCursor;
  const year = cursor.getFullYear(); const month = cursor.getMonth();
  const first = new Date(year, month, 1);
  const startOffset = first.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = dateKey();
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push('<div></div>');
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    const key = dateKey(date);
    const h = hijriParts(date);
    const label = islamicDayLabel(date);
    cells.push(`<button class="cal-day ${key === todayKey ? 'today' : ''}" data-action="calendar-day" data-date="${key}" aria-label="${key} ${esc(hijriText(date))} ${esc(label)}">
      <span class="d">${d}</span><span class="h">${h ? h.day + ' ' + esc((lang() === 'en' ? HIJRI_MONTHS : HIJRI_MONTHS_BN)[h.month].slice(0, 4)) : ''}</span>
      ${label ? `<span class="h" style="color:var(--gold);font-weight:800">★</span>` : ''}
    </button>`);
  }
  const countdowns = [
    [9, 1, 'রমজান', 'Ramadan'], [10, 1, 'ঈদুল ফিতর', 'Eid al-Fitr'],
    [12, 9, 'আরাফার দিন', 'Day of Arafah'], [12, 10, 'ঈদুল আজহা', 'Eid al-Adha'], [1, 10, 'আশুরা', 'Ashura']
  ].map(([m, d, bn, en]) => {
    const next = nextIslamicDay(m, d);
    return next ? `<div class="prayer-row"><span><strong>${t(bn, en)}</strong> <span class="muted small">${esc(next.date.toLocaleDateString(lang() === 'en' ? 'en-GB' : 'bn-BD', { day: 'numeric', month: 'short', year: 'numeric' }))}</span></span><span class="prayer-time">${next.inDays === 0 ? t('আজ', 'Today') : next.inDays + ' ' + t('দিন', 'days')}</span></div>` : '';
  }).join('');
  setMain(`<h1 class="page-title">🗓️ ${t('হিজরি ক্যালেন্ডার', 'Hijri calendar')}</h1>
    <p class="subtitle">${t('আজ', 'Today')}: ${esc(hijriText())}</p>
    <div class="card">
      <div class="btn-row month-controls" style="align-items:center">
        <button class="btn small" data-action="hijri-month" data-dir="-1">← ${t('আগের মাস', 'Prev')}</button>
        <strong style="flex:1;text-align:center">${esc(first.toLocaleDateString(lang() === 'en' ? 'en-GB' : 'bn-BD', { month: 'long', year: 'numeric' }))}</strong>
        <button class="btn small" data-action="hijri-month" data-dir="1">${t('পরের মাস', 'Next')} →</button>
      </div>
      <div class="calendar" style="margin-top:12px">
        ${['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => `<div class="cal-head">${d}</div>`).join('')}
        ${cells.join('')}
      </div>
      <p class="small muted">★ = ${t('গুরুত্বপূর্ণ ইসলামি দিন। চাঁদ দেখার ওপর নির্ভর করে হিজরি তারিখ স্থানীয়ভাবে একদিন এদিক-ওদিক হতে পারে।', 'Important Islamic day. Hijri dates may differ by a day locally depending on moon sighting.')}</p>
      <div id="calendarDayDetail"></div>
    </div>
    <div class="card"><h2>${t('আসন্ন দিনের কাউন্টডাউন', 'Upcoming countdowns')}</h2>${countdowns}</div>`);
}

/* ---------- Mark Namaz ---------- */
function namazStats() {
  const today = dateKey();
  const sumRange = (fromKey, toKey) => {
    let prayed = 0; let missed = 0; let qazaDone = 0; let days = 0;
    for (let key = fromKey; key <= toKey; key = addDays(key, 1)) {
      days += 1;
      const day = namazDay(key);
      for (const p of PRAYERS) {
        const rec = day[p];
        if (!rec) continue;
        if (rec.status === 'prayed') prayed += 1;
        else if (rec.status === 'qaza') { prayed += 1; qazaDone += 1; }
        else if (rec.status === 'missed') missed += 1;
      }
      if (days > 4000) break;
    }
    return { prayed, missed, qazaDone, possible: days * 5 };
  };
  const week = sumRange(addDays(today, -6), today);
  const month = sumRange(today.slice(0, 8) + '01', today);
  const allKeys = Object.keys(state.namaz).sort();
  const all = allKeys.length ? sumRange(allKeys[0], today) : { prayed: 0, missed: 0, qazaDone: 0, possible: 0 };
  let streak = 0;
  for (let i = 0; i < 3650; i++) {
    const key = addDays(today, -i);
    if (namazCount(key) === 5) streak += 1;
    else if (i === 0) continue; // today may still be completed
    else break;
  }
  const perPrayer = PRAYERS.map((p) => {
    let done = 0; let missed = 0;
    for (const day of Object.values(state.namaz)) {
      const rec = day[p];
      if (!rec) continue;
      if (rec.status === 'prayed' || rec.status === 'qaza') done += 1;
      else if (rec.status === 'missed') missed += 1;
    }
    return { prayer: p, done, missed };
  });
  return { today: namazCount(today), week, month, all, streak, perPrayer, qazaRemaining: all.missed };
}

async function viewNamaz() {
  const key = namazSelectedDate;
  const today = dateKey();
  const isToday = key === today;
  const isFuture = key > today;
  const day = namazDay(key);
  const stats = namazStats();
  const [cy, cm] = namazCalendarMonth.split('-').map(Number);
  const first = new Date(cy, cm - 1, 1);
  const startOffset = first.getDay();
  const daysInMonth = new Date(cy, cm, 0).getDate();
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push('<div></div>');
  for (let d = 1; d <= daysInMonth; d++) {
    const cellKey = `${cy}-${pad2(cm)}-${pad2(d)}`;
    const cellDay = namazDay(cellKey);
    const h = hijriParts(parseDateKey(cellKey));
    const dots = PRAYERS.map((p) => {
      const st = cellDay[p] && cellDay[p].status;
      if (st === 'prayed') return '<span class="dot-ok">✓</span>';
      if (st === 'qaza') return '<span class="dot-qaza">↺</span>';
      if (st === 'missed') return '<span class="dot-miss">✗</span>';
      return '<span class="dot-none">○</span>';
    }).join('');
    cells.push(`<button class="cal-day ${cellKey === key ? 'selected' : ''} ${cellKey === today ? 'today' : ''} ${cellKey > today ? 'future' : ''}" data-action="namaz-select-date" data-date="${cellKey}" aria-label="${cellKey}, ${namazCount(cellKey)} of 5 completed">
      <span class="d">${d}</span><span class="h">${h ? h.day : ''}</span><span class="dots">${dots}</span><span class="h">${namazCount(cellKey)}/5</span>
    </button>`);
  }
  setMain(`<h1 class="page-title">✓ ${t('নামাজ মার্ক করুন', 'Mark Namaz')}</h1>
    <p class="subtitle">${t('তারিখ অনুযায়ী মার্ক করুন — আগের তারিখও মার্ক করা যায়। কিছুই অটো-মার্ক হয় না।', 'Date-based marking — previous dates can be marked too. Nothing is auto-marked.')}</p>

    <div class="card">
      <div class="btn-row namaz-date-controls" style="align-items:center">
        <button class="btn small" data-action="namaz-shift-date" data-days="-1">← ${t('আগের দিন', 'Prev day')}</button>
        <strong style="flex:1;text-align:center">${esc(parseDateKey(key).toLocaleDateString(lang() === 'en' ? 'en-GB' : 'bn-BD', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}<br><span class="muted small">${esc(hijriText(parseDateKey(key)))}</span></strong>
        <button class="btn small" data-action="namaz-shift-date" data-days="1" ${isToday ? 'disabled' : ''}>${t('পরের দিন', 'Next day')} →</button>
      </div>
      <div class="btn-row namaz-date-selectors" style="margin-top:10px">
        <button class="btn small ${isToday ? 'primary' : ''}" data-action="namaz-select-date" data-date="${today}">${t('আজ', 'Today')}</button>
        <button class="btn small" data-action="namaz-select-date" data-date="${addDays(today, -1)}">${t('গতকাল', 'Yesterday')}</button>
        <input type="date" id="namazDatePicker" value="${key}" max="${today}" aria-label="Choose date" style="flex:1;min-height:40px">
      </div>
      <div id="namazDayTimes"><p class="small muted">${t('এই তারিখের নামাজের সময় লোড হচ্ছে…', "Loading this date's prayer times…")}</p></div>
      ${PRAYERS.map((p) => {
        const rec = day[p] || {};
        const st = rec.status || '';
        return `<div class="prayer-row" style="align-items:flex-start">
          <div style="flex:1;min-width:130px">
            <strong>${esc(prayerName(p))}</strong> <span class="muted small" data-namaz-time="${p}"></span>
            <div class="small ${st === 'missed' ? '' : 'muted'}" style="${st === 'missed' ? 'color:var(--danger);font-weight:700' : ''}">
              ${st === 'prayed' ? '✓ ' + t('পড়েছি', 'Prayed') : st === 'qaza' ? '↺ ' + t('কাজা পড়েছি', 'Qaza done') : st === 'missed' ? '✗ ' + t('মিস হয়েছে', 'Missed') : '○ ' + t('মার্ক করা হয়নি', 'Not marked')}
              ${rec.place ? ' · ' + esc(rec.place === 'jamaat' ? t('জামাত', 'Jamaat') : t('বাসা', 'Home')) : ''}
            </div>
            ${st ? `<details style="margin-top:6px"><summary class="small">${t('বিস্তারিত (কাজা / জামাত / নোট)', 'Details (qaza / jamaat / note)')}</summary>
              <div class="btn-row" style="margin-top:8px">
                <button class="btn small ${st === 'qaza' ? 'gold' : ''}" data-action="namaz-mark" data-date="${key}" data-prayer="${p}" data-status="qaza">↺ ${t('কাজা পড়েছি', 'Qaza done')}</button>
                <button class="btn small ${rec.place === 'jamaat' ? 'active' : ''}" data-action="namaz-place" data-date="${key}" data-prayer="${p}" data-place="jamaat">🕌 ${t('জামাত', 'Jamaat')}</button>
                <button class="btn small ${rec.place === 'home' ? 'active' : ''}" data-action="namaz-place" data-date="${key}" data-prayer="${p}" data-place="home">🏠 ${t('বাসা', 'Home')}</button>
              </div>
              <input type="text" maxlength="300" value="${esc(rec.note || '')}" placeholder="${t('নোট…', 'Note…')}" data-namaz-note="${p}" style="margin-top:8px">
              <button class="btn small" style="margin-top:8px" data-action="namaz-save-note" data-date="${key}" data-prayer="${p}">${t('নোট সেভ', 'Save note')}</button>
            </details>` : ''}
          </div>
          <div class="btn-row">
            <button class="btn small ${st === 'prayed' ? 'active' : ''}" data-action="namaz-mark" data-date="${key}" data-prayer="${p}" data-status="prayed" data-future-check="${isToday ? p : ''}" ${isFuture ? 'disabled' : ''}>✓ ${t('পড়েছি', 'Prayed')}</button>
            <button class="btn small ${st === 'missed' ? 'missed-active' : ''}" data-action="namaz-mark" data-date="${key}" data-prayer="${p}" data-status="missed" data-future-check="${isToday ? p : ''}" ${isFuture ? 'disabled' : ''}>✗ ${t('মিস', 'Missed')}</button>
            ${st ? `<button class="btn small" data-action="namaz-mark" data-date="${key}" data-prayer="${p}" data-status="">${t('মুছুন', 'Clear')}</button>` : ''}
          </div>
        </div>`;
      }).join('')}
      ${isFuture ? `<div class="alert warn">${t('ভবিষ্যতের নামাজ আগে মার্ক করা যায় না।', 'Future prayers cannot be marked in advance.')}</div>` : ''}
    </div>

    <div class="card">
      <div class="btn-row" style="align-items:center">
        <button class="btn small" data-action="namaz-calendar-month" data-dir="-1">←</button>
        <strong style="flex:1;text-align:center">${esc(first.toLocaleDateString(lang() === 'en' ? 'en-GB' : 'bn-BD', { month: 'long', year: 'numeric' }))}</strong>
        <button class="btn small" data-action="namaz-calendar-month" data-dir="1">→</button>
      </div>
      <div class="calendar" style="margin-top:12px">
        ${['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => `<div class="cal-head">${d}</div>`).join('')}
        ${cells.join('')}
      </div>
      <div class="legend" style="margin-top:10px">
        <span><span class="dot-ok">✓</span> ${t('পড়েছি', 'Prayed')}</span>
        <span><span class="dot-miss">✗</span> ${t('মিস', 'Missed')}</span>
        <span><span class="dot-qaza">↺</span> ${t('কাজা', 'Qaza done')}</span>
        <span><span class="dot-none">○</span> ${t('মার্ক নেই', 'Unmarked')}</span>
        <span>${t('ছোট সংখ্যা = হিজরি তারিখ', 'Small number = Hijri date')}</span>
      </div>
    </div>

    <div class="card">
      <h2>📊 ${t('পরিসংখ্যান', 'Stats')}</h2>
      <div class="grid grid-3">
        <div class="center"><div style="font-size:1.7rem;font-weight:900">${stats.today}/5</div><div class="muted small">${t('আজ', 'Today')}</div></div>
        <div class="center"><div style="font-size:1.7rem;font-weight:900">${stats.week.possible ? Math.round(stats.week.prayed / stats.week.possible * 100) : 0}%</div><div class="muted small">${t('এই সপ্তাহ', 'This week')}</div></div>
        <div class="center"><div style="font-size:1.7rem;font-weight:900">${stats.month.possible ? Math.round(stats.month.prayed / stats.month.possible * 100) : 0}%</div><div class="muted small">${t('এই মাস', 'This month')}</div></div>
        <div class="center"><div style="font-size:1.7rem;font-weight:900">${stats.streak}</div><div class="muted small">${t('পূর্ণ দিনের ধারা', 'Full-day streak')}</div></div>
        <div class="center"><div style="font-size:1.7rem;font-weight:900">${stats.all.missed}</div><div class="muted small">${t('মোট মিস / কাজা বাকি', 'Missed / qaza left')}</div></div>
        <div class="center"><div style="font-size:1.7rem;font-weight:900">${stats.all.qazaDone}</div><div class="muted small">${t('কাজা পড়া হয়েছে', 'Qaza done')}</div></div>
      </div>
      ${stats.perPrayer.map((x) => `<div class="prayer-row"><span><strong>${esc(prayerName(x.prayer))}</strong></span><span class="muted">✓ ${x.done} · ✗ ${x.missed}</span></div>`).join('')}
      <p class="small muted">${t('আস্তে আস্তে এগিয়ে যান — প্রতিটি নামাজই মূল্যবান। 🤲', 'One prayer at a time — every prayer counts. 🤲')}</p>
    </div>`);
  $('#namazDatePicker').addEventListener('change', (e) => {
    if (e.target.value && e.target.value <= today) {
      namazSelectedDate = e.target.value;
      namazCalendarMonth = e.target.value.slice(0, 7);
      render();
    }
  });
  try {
    const data = await fetchPrayerDay(key);
    const el = $('#namazDayTimes');
    if (el) el.innerHTML = `<p class="small muted">${PRAYERS.map((p) => `${esc(prayerName(p))} ${esc(fmtTime(data.timings[p]))}`).join(' · ')}${data.cached ? ' · ' + t('সর্বশেষ সংরক্ষিত', 'last saved') : ''}</p>`;
    $$('[data-namaz-time]').forEach((span) => { span.textContent = fmtTime(data.timings[span.dataset.namazTime]); });
    if (isToday) {
      const now = nowMinutes();
      $$('[data-future-check]').forEach((btn) => {
        const at = minutesOf(data.timings[btn.dataset.futureCheck]);
        if (at !== null && now < at) {
          btn.disabled = true;
          btn.title = t('ওয়াক্ত এখনো শুরু হয়নি', 'Prayer time has not started yet');
        }
      });
    }
  } catch {
    const el = $('#namazDayTimes');
    if (el) el.innerHTML = `<p class="small muted">${t('এই তারিখের সময় আনা যায়নি, তবে মার্ক করা যাবে।', "Could not load this date's times, but marking still works.")}</p>`;
  }
}

/* ---------- backup export / import ---------- */
function buildBackup(includeLocation) {
  const settings = JSON.parse(JSON.stringify(state.settings));
  if (!includeLocation) delete settings.location;
  delete settings.pushEnabled;
  return {
    app: 'dua-app', backupVersion: 1, exportedAt: new Date().toISOString(),
    data: {
      favourites: state.favourites, customDuas: state.customDuas, collections: state.collections,
      routine: state.routine, memorize: state.memorize, fasting: state.fasting, namaz: state.namaz,
      settings
    }
  };
}
function exportBackup() {
  const includeLocation = $('#exportIncludeLocation')?.checked;
  const blob = new Blob([JSON.stringify(buildBackup(includeLocation), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `dua-app-backup-${dateKey()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast(t('ব্যাকআপ ডাউনলোড হয়েছে ✓ (API key কখনো ব্যাকআপে থাকে না)', 'Backup downloaded ✓ (API keys are never in backups)'));
}
function sanitizeBackup(parsed) {
  if (!parsed || typeof parsed !== 'object') throw new Error('Invalid backup file');
  const data = parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed; // older backups
  const clean = {
    favourites: Array.isArray(data.favourites) ? data.favourites.filter((x) => typeof x === 'string').slice(0, 5000) : [],
    customDuas: [], collections: [], routine: {}, memorize: {}, fasting: {}, namaz: {},
    settings: (data.settings && typeof data.settings === 'object') ? data.settings : null
  };
  if (Array.isArray(data.customDuas)) {
    for (const d of data.customDuas.slice(0, 2000)) {
      if (!d || typeof d !== 'object') continue;
      const dua = {
        slug: slugify(d.slug) || ('custom-' + uid()),
        titleBn: String(d.titleBn || '').slice(0, 160), titleEn: String(d.titleEn || '').slice(0, 160),
        category: CATEGORIES.some((c) => c[0] === d.category) ? d.category : 'regular',
        alsoCategories: Array.isArray(d.alsoCategories) ? d.alsoCategories.filter((c) => CATEGORIES.some((x) => x[0] === c)) : [],
        arabic: String(d.arabic || '').slice(0, 4000), pronunciationBn: String(d.pronunciationBn || '').slice(0, 4000),
        meaningBn: String(d.meaningBn || '').slice(0, 4000), source: String(d.source || '').slice(0, 300),
        repeatNote: String(d.repeatNote || '').slice(0, 200), custom: true
      };
      if (dua.titleBn && dua.arabic && dua.pronunciationBn && dua.meaningBn && dua.source) clean.customDuas.push(dua);
    }
  }
  if (Array.isArray(data.collections)) {
    for (const c of data.collections.slice(0, 500)) {
      if (!c || typeof c !== 'object' || !c.name) continue;
      clean.collections.push({
        id: String(c.id || uid()).slice(0, 60), name: String(c.name).slice(0, 80),
        note: String(c.note || '').slice(0, 1000),
        items: Array.isArray(c.items) ? c.items.filter((i) => i && typeof i.slug === 'string')
          .map((i) => ({ slug: i.slug.slice(0, 120), note: String(i.note || '').slice(0, 300) })).slice(0, 2000) : []
      });
    }
  }
  const dateOk = (k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && !Number.isNaN(parseDateKey(k).getTime());
  if (data.routine && typeof data.routine === 'object') {
    for (const [k, v] of Object.entries(data.routine)) if (dateOk(k) && v && typeof v === 'object') clean.routine[k] = v;
  }
  if (data.memorize && typeof data.memorize === 'object') {
    for (const [k, v] of Object.entries(data.memorize)) {
      if (v && ['learning', 'memorized'].includes(v.status)) clean.memorize[k.slice(0, 120)] = v;
    }
  }
  if (data.fasting && typeof data.fasting === 'object') {
    for (const [k, v] of Object.entries(data.fasting)) {
      if (dateOk(k) && v && ['fasted', 'missed', 'qaza'].includes(v.status)) clean.fasting[k] = { status: v.status, note: String(v.note || '').slice(0, 300) };
    }
  }
  if (data.namaz && typeof data.namaz === 'object') {
    for (const [k, day] of Object.entries(data.namaz)) {
      if (!dateOk(k) || !day || typeof day !== 'object') continue;
      clean.namaz[k] = {};
      for (const p of PRAYERS) {
        const rec = day[p];
        if (!rec || !['prayed', 'missed', 'qaza'].includes(rec.status)) continue;
        clean.namaz[k][p] = {
          status: rec.status,
          place: ['jamaat', 'home'].includes(rec.place) ? rec.place : undefined,
          note: String(rec.note || '').slice(0, 300)
        };
      }
      if (!Object.keys(clean.namaz[k]).length) delete clean.namaz[k];
    }
  }
  if (clean.settings) { delete clean.settings.apiKeys; delete clean.settings.geminiKey; delete clean.settings.openaiKey; }
  return clean;
}
let pendingImport = null;
function backupSummary(data) {
  const namazDates = Object.keys(data.namaz).sort();
  const namazCount = Object.values(data.namaz).reduce((a, day) => a + Object.keys(day).length, 0);
  let conflicts = 0;
  for (const [key, day] of Object.entries(data.namaz)) {
    for (const [p, rec] of Object.entries(day)) {
      const existing = state.namaz[key] && state.namaz[key][p];
      if (existing && existing.status !== rec.status) conflicts += 1;
    }
  }
  return { namazDates, namazCount, conflicts };
}
async function handleImportFile(file) {
  try {
    const text = await file.text();
    if (text.length > 5 * 1024 * 1024) throw new Error('File too large');
    const data = sanitizeBackup(JSON.parse(text));
    pendingImport = data;
    const s = backupSummary(data);
    openModal(`<h2>${t('ব্যাকআপ ইমপোর্ট', 'Import backup')}</h2>
      <ul>
        <li>${t('প্রিয় দোয়া', 'Favourites')}: ${data.favourites.length}</li>
        <li>${t('নিজের যোগ করা দোয়া', 'Custom duas')}: ${data.customDuas.length}</li>
        <li>${t('কালেকশন', 'Collections')}: ${data.collections.length}</li>
        <li>${t('নামাজের মার্ক', 'Namaz marks')}: ${s.namazCount}${s.namazDates.length ? ` (${esc(s.namazDates[0])} → ${esc(s.namazDates[s.namazDates.length - 1])})` : ''}</li>
        <li>${t('রোজার রেকর্ড', 'Fasting records')}: ${Object.keys(data.fasting).length}</li>
        <li>${t('সেটিংস', 'Settings')}: ${data.settings ? t('আছে', 'included') : t('নেই', 'not included')}</li>
      </ul>
      ${s.conflicts ? `<div class="alert warn">${s.conflicts} ${t('টি নামাজের মার্ক বর্তমান মার্কের সাথে মেলে না।', 'namaz marks conflict with current marks.')}</div>
      <label class="check"><input type="radio" name="importConflict" value="keep" checked> ${t('বর্তমান মার্ক রাখুন (নিরাপদ)', 'Keep current marks (safe)')}</label>
      <label class="check"><input type="radio" name="importConflict" value="replace"> ${t('ব্যাকআপের মার্ক দিয়ে বদলে দিন', 'Replace with backup marks')}</label>` : ''}
      <label class="check" style="margin-top:10px"><input type="checkbox" id="importSettings" ${data.settings ? 'checked' : 'disabled'}> ${t('সেটিংসও ইমপোর্ট করুন', 'Also import settings')}</label>
      <p class="small muted">${t('ডুপ্লিকেট যোগ হবে না। API key ব্যাকআপে থাকে না, ইমপোর্টও হয় না।', 'Duplicates will not be added. API keys are never in backups or imports.')}</p>
      <div class="btn-row">
        <button class="btn primary" data-action="confirm-import">${t('ইমপোর্ট করুন', 'Import')}</button>
        <button class="btn" data-action="close-modal">${t('বাতিল', 'Cancel')}</button>
      </div>`);
  } catch {
    toast(t('ব্যাকআপ ফাইলটি পড়া যায়নি। সঠিক JSON ব্যাকআপ বেছে নিন।', 'Could not read that backup. Choose a valid JSON backup.'));
  }
}
function confirmImport() {
  if (!pendingImport) return;
  const data = pendingImport;
  const conflictMode = document.querySelector('input[name=importConflict]:checked')?.value || 'keep';
  const importSettings = $('#importSettings')?.checked;
  state.favourites = [...new Set([...state.favourites, ...data.favourites])];
  const existingSlugs = new Set(allDuas().map((d) => d.slug));
  const existingArabic = new Set(allDuas().map((d) => normalizeText(d.arabic)));
  let addedDuas = 0;
  for (const dua of data.customDuas) {
    if (existingSlugs.has(dua.slug) || existingArabic.has(normalizeText(dua.arabic))) continue;
    state.customDuas.push(dua); existingSlugs.add(dua.slug); addedDuas += 1;
  }
  for (const collection of data.collections) {
    const existing = state.collections.find((c) => c.id === collection.id);
    if (!existing) state.collections.push(collection);
    else {
      for (const item of collection.items) {
        if (!existing.items.some((i) => i.slug === item.slug)) existing.items.push(item);
      }
      if (!existing.note && collection.note) existing.note = collection.note;
    }
  }
  for (const [k, v] of Object.entries(data.routine)) state.routine[k] = { ...(state.routine[k] || {}), ...v };
  state.memorize = { ...state.memorize, ...data.memorize };
  state.fasting = { ...state.fasting, ...data.fasting };
  let addedMarks = 0; let skippedConflicts = 0;
  for (const [key, day] of Object.entries(data.namaz)) {
    if (!state.namaz[key]) state.namaz[key] = {};
    for (const [p, rec] of Object.entries(day)) {
      const existing = state.namaz[key][p];
      if (!existing) { state.namaz[key][p] = rec; addedMarks += 1; }
      else if (existing.status !== rec.status) {
        if (conflictMode === 'replace') { state.namaz[key][p] = rec; addedMarks += 1; }
        else skippedConflicts += 1;
      }
    }
  }
  if (importSettings && data.settings) {
    const keepPush = state.settings.pushEnabled;
    state.settings = mergeState({ settings: data.settings }).settings;
    if (!data.settings.location) state.settings.location = defaultState().settings.location;
    state.settings.pushEnabled = keepPush;
  }
  pendingImport = null;
  saveState(); applyDisplaySettings(); closeModal();
  toast(`${t('ইমপোর্ট হয়েছে ✓', 'Imported ✓')} · ${addedDuas} ${t('নতুন দোয়া', 'new duas')} · ${addedMarks} ${t('নামাজ মার্ক', 'namaz marks')}${skippedConflicts ? ` · ${skippedConflicts} ${t('কনফ্লিক্ট রাখা হয়েছে', 'conflicts kept')}` : ''}`);
  render();
}

/* ---------- AI-add (BYOK) ---------- */
async function loadApiKeys() {
  const session = sessionStorage.getItem('dua-app:apiKeys');
  if (session) { try { apiKeys = { ...apiKeys, ...JSON.parse(session) }; } catch { /* ignore */ } }
  const remembered = await kvGet('apiKeys');
  if (remembered) apiKeys = { ...apiKeys, ...remembered };
}
async function persistApiKeys() {
  if (state.settings.aiRemember) {
    await kvSet('apiKeys', apiKeys);
    sessionStorage.removeItem('dua-app:apiKeys');
  } else {
    sessionStorage.setItem('dua-app:apiKeys', JSON.stringify(apiKeys));
    await kvSet('apiKeys', { gemini: '', openai: '' });
  }
}
const activeApiKey = () => apiKeys[state.settings.aiProvider] || '';

function viewAiAdd() {
  const provider = state.settings.aiProvider;
  const hasKey = Boolean(activeApiKey());
  setMain(`<h1 class="page-title">✨ ${t('AI দিয়ে দোয়া যোগ করুন', 'AI-add a dua')}</h1>
    <p class="subtitle">${t('দোয়ার নাম বা বিষয় লিখুন (বাংলা/English)। সূত্র যাচাই না হলে AI দোয়া বানাবে না, আরো তথ্য চাইবে।', 'Write a dua name or topic (Bangla/English). If the source cannot be verified, AI will ask for more detail instead of inventing.')}</p>
    ${hasKey ? '' : `<div class="alert warn">🔑 ${t('AI-add ব্যবহার করতে Settings-এ নিজের', 'To use AI-add, add your own')} ${provider === 'openai' ? 'OpenAI' : 'Gemini'} ${t('API key যোগ করুন। অ্যাপের বাকি সব key ছাড়াই চলবে।', 'API key in Settings. Everything else works without a key.')} <a href="#/settings">${t('Settings-এ যান', 'Go to Settings')}</a></div>`}
    <form id="aiAddForm" class="card">
      <label for="aiQuery" style="margin-top:0">${t('দোয়ার নাম / বিষয়', 'Dua name / topic')}</label>
      <input id="aiQuery" type="text" maxlength="300" placeholder="${t('যেমন: পরীক্ষায় সফলতার দোয়া', 'e.g. dua for exam success')}" required ${hasKey ? '' : 'disabled'}>
      <button class="btn primary" style="margin-top:12px;width:100%" type="submit" ${hasKey ? '' : 'disabled'}>✨ ${t('খুঁজে যোগ করুন', 'Find and add')}</button>
      <p class="small muted">${t('আপনার key শুধু এই রিকোয়েস্টের জন্য HTTPS-এ সার্ভার হয়ে provider-এর কাছে যায়; সার্ভারে সংরক্ষণ বা লগ করা হয় না। নতুন দোয়া শুধু এই ডিভাইসেই থাকে।', 'Your key travels over HTTPS through the server to the provider for this request only; it is not stored or logged on the server. The new dua stays only on this device.')}</p>
      <div id="aiResult" aria-live="polite"></div>
    </form>`);
  $('#aiAddForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const query = $('#aiQuery').value.trim();
    const result = $('#aiResult');
    if (!query) return;
    const duplicate = allDuas().find((d) => normalizeText(d.titleBn) === normalizeText(query) || normalizeText(d.titleEn) === normalizeText(query));
    if (duplicate) {
      result.innerHTML = `<div class="alert warn">${t('এই দোয়া ইতিমধ্যে আছে:', 'This dua already exists:')} <a href="#/dua/${encodeURIComponent(duplicate.slug)}">${esc(duaTitle(duplicate))}</a></div>`;
      return;
    }
    result.innerHTML = `<p class="muted"><span class="spinner" style="width:20px;height:20px;display:inline-block;vertical-align:middle;margin:0 8px 0 0"></span>${t('AI সূত্র যাচাই করছে…', 'AI is verifying the source…')}</p>`;
    try {
      const res = await fetchWithTimeout('/api/ai-add', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider, apiKey: activeApiKey(), query,
          existingTitles: allDuas().slice(0, 200).map((d) => `${d.titleBn} / ${d.titleEn}`)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) throw new Error(data.error || 'AI request failed');
      if (data.status !== 'ok') {
        result.innerHTML = `<div class="alert warn"><strong>${esc(data.message || '')}</strong>
          ${(data.questions || []).length ? `<ul>${data.questions.map((q) => `<li>${esc(q)}</li>`).join('')}</ul>` : ''}</div>`;
        return;
      }
      const dua = data.dua;
      if (!dua || !/[\u0600-\u06FF]/.test(dua.arabic || '') || !dua.source) throw new Error(t('AI উত্তর অসম্পূর্ণ ছিল, কিছু যোগ হয়নি।', 'AI answer was incomplete; nothing was added.'));
      const existingArabic = allDuas().find((d) => normalizeText(d.arabic) === normalizeText(dua.arabic));
      if (existingArabic) {
        result.innerHTML = `<div class="alert warn">${t('এই দোয়া ইতিমধ্যে আছে:', 'This dua already exists:')} <a href="#/dua/${encodeURIComponent(existingArabic.slug)}">${esc(duaTitle(existingArabic))}</a></div>`;
        return;
      }
      window.__pendingAiDua = dua;
      result.innerHTML = `<div class="alert ok">${t('সূত্রসহ দোয়া পাওয়া গেছে। সেভ করার আগে দেখে নিন:', 'Found with a source. Preview before saving:')}</div>
        <article class="dua-card">
          <p class="dua-title">${esc(dua.titleBn)}</p><div class="dua-title-en">${esc(dua.titleEn)}</div>
          <p class="arabic" lang="ar" dir="rtl">${esc(dua.arabic)}</p>
          <div class="label">${t('উচ্চারণ', 'Pronunciation')}</div><p class="pronunciation">${esc(dua.pronunciationBn)}</p>
          <div class="label">${t('অর্থ', 'Meaning')}</div><p class="meaning">${esc(dua.meaningBn)}</p>
          <p class="small muted">${t('সূত্র', 'Source')}: ${esc(enDigits(dua.source))}</p>
          <label for="aiCategory">${t('ক্যাটাগরি', 'Category')}</label>
          <select id="aiCategory">${CATEGORIES.map((c) => `<option value="${c[0]}" ${c[0] === dua.category ? 'selected' : ''}>${esc(lang() === 'en' ? c[2] : c[1])}</option>`).join('')}</select>
          <div class="btn-row" style="margin-top:12px">
            <button class="btn primary" data-action="save-ai-dua">${t('এই ডিভাইসে সেভ করুন', 'Save on this device')}</button>
            <button class="btn" data-action="discard-ai-dua">${t('বাদ দিন', 'Discard')}</button>
          </div>
        </article>`;
    } catch (err) {
      result.innerHTML = `<div class="alert error">${esc(err.message || t('AI রিকোয়েস্ট ব্যর্থ হয়েছে।', 'AI request failed.'))}</div>`;
    }
  });
}

/* ---------- notifications (open app) + Web Push ---------- */
function notificationEventsForDay(timings) {
  const n = state.settings.notifications;
  const events = [];
  if (!n.master) return events;
  for (const p of PRAYERS) {
    if (!n.perPrayer[p]) continue;
    const at = minutesOf(timings[p]);
    if (at === null) continue;
    if (n.atTime) events.push({ id: `${p}:at`, at, title: `${prayerName(p)} ${t('নামাজের সময় হয়েছে', 'prayer time')}`, body: `${prayerName(p)} ${fmtTime(timings[p])}` });
    if (n.minutesBefore > 0) events.push({ id: `${p}:before`, at: at - n.minutesBefore, title: `${n.minutesBefore} ${t('মিনিট পর', 'minutes to')} ${prayerName(p)}`, body: `${prayerName(p)} ${fmtTime(timings[p])}` });
    if (n.unmarkedFollowUpMinutes > 0) events.push({ id: `${p}:followup`, at: at + n.unmarkedFollowUpMinutes, prayer: p, title: t('নামাজ মার্ক করেছেন?', 'Did you mark your namaz?'), body: `${prayerName(p)} — ${t('পড়লে বা মিস হলে মার্ক করুন।', 'mark Prayed or Missed.')}` });
  }
  if (n.sahri && minutesOf(timings.Imsak) !== null) events.push({ id: 'Imsak:at', at: minutesOf(timings.Imsak), title: t('সাহরি শেষ', 'Sahri end'), body: fmtTime(timings.Imsak) });
  if (n.iftar && minutesOf(timings.Maghrib) !== null) events.push({ id: 'Iftar:at', at: minutesOf(timings.Maghrib), title: t('ইফতারের সময়', 'Iftar time'), body: fmtTime(timings.Maghrib) });
  return events;
}
async function checkOpenAppNotifications() {
  if (!state.settings.notifications.master) return;
  try {
    const data = await fetchPrayerDay();
    const today = dateKey();
    const now = nowMinutes();
    for (const event of notificationEventsForDay(data.timings)) {
      const key = `${today}:${event.id}`;
      if (state.notified[key]) continue;
      if (now >= event.at && now < event.at + 2) {
        if (event.prayer && state.namaz[today] && state.namaz[today][event.prayer]) { state.notified[key] = true; continue; }
        state.notified[key] = true;
        toast(`🔔 ${event.title}`);
        if (state.settings.notifications.vibration && navigator.vibrate) navigator.vibrate([180, 80, 180]);
        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            const reg = await navigator.serviceWorker?.getRegistration();
            if (reg) await reg.showNotification(event.title, { body: event.body, icon: '/icons/icon-192.png', tag: key, data: { url: '/#/namaz' } });
            else new Notification(event.title, { body: event.body, icon: '/icons/icon-192.png' });
          } catch { /* banner already shown */ }
        }
      }
    }
    // Prune old dedupe keys.
    for (const k of Object.keys(state.notified)) if (!k.startsWith(today)) delete state.notified[k];
    saveState();
  } catch { /* offline: try again next tick */ }
}

const urlBase64ToUint8Array = (base64) => {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};
async function pushServerConfig() {
  try {
    const res = await fetchWithTimeout('/api/push/config', {}, 8000);
    return await res.json();
  } catch { return { configured: false }; }
}
async function syncPushSubscription() {
  if (!state.settings.pushEnabled || !('serviceWorker' in navigator) || !('PushManager' in window)) return { ok: false };
  const config = await pushServerConfig();
  if (!config.configured) return { ok: false, configured: false };
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(config.vapidPublicKey)
    });
  }
  const s = state.settings;
  const res = await fetchWithTimeout('/api/push/subscribe', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subscription: sub.toJSON(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Dhaka',
      latitude: s.location.latitude, longitude: s.location.longitude,
      method: s.method, school: s.school,
      settings: { ...s.notifications, language: s.language }
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || 'Push subscribe failed');
  return { ok: true, configured: true };
}
async function disablePush() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) {
      await fetchWithTimeout('/api/push/unsubscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: sub.endpoint })
      }).catch(() => {});
      await sub.unsubscribe();
    }
  } catch { /* local state still turns off */ }
  state.settings.pushEnabled = false;
  saveState();
}

/* ---------- settings ---------- */
function switchRow(id, label, desc, checked) {
  return `<div class="switch-row"><div><strong>${esc(label)}</strong>${desc ? `<div class="small muted">${esc(desc)}</div>` : ''}</div>
    <label class="switch"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''} aria-label="${esc(label)}"><span></span></label></div>`;
}
function viewSettings() {
  const s = state.settings;
  const n = s.notifications;
  const permission = 'Notification' in window ? Notification.permission : 'unsupported';
  setMain(`<h1 class="page-title">⚙ ${t('সেটিংস', 'Settings')}</h1>

  <section class="card"><h2>📍 ${t('লোকেশন', 'Location')}</h2>
    <p class="muted" style="margin-top:0">${t('বর্তমান', 'Current')}: <strong>${esc(s.location.label)}</strong> (${s.location.latitude.toFixed(3)}, ${s.location.longitude.toFixed(3)})</p>
    <button class="btn primary" data-action="use-gps" style="width:100%">◎ ${t('GPS দিয়ে লোকেশন নিন', 'Use my GPS location')}</button>
    <label for="citySearch">${t('শহর খুঁজুন', 'Search city')}</label>
    <div class="btn-row"><input id="citySearch" type="search" placeholder="${t('যেমন: Bogura, Dhaka, Chattogram', 'e.g. Bogura, Dhaka, Chattogram')}" style="flex:2">
    <button class="btn" data-action="search-city">${t('খুঁজুন', 'Search')}</button></div>
    <div id="cityResults"></div>
    <div class="grid grid-2">
      <div><label for="latInput">Latitude</label><input id="latInput" type="number" step="0.0001" min="-90" max="90" value="${s.location.latitude}"></div>
      <div><label for="lonInput">Longitude</label><input id="lonInput" type="number" step="0.0001" min="-180" max="180" value="${s.location.longitude}"></div>
    </div>
    <button class="btn" data-action="save-coordinates" style="margin-top:10px">${t('কোঅর্ডিনেট সেভ করুন', 'Save coordinates')}</button>
    <label for="methodSelect">${t('নামাজের সময়ের পদ্ধতি', 'Prayer calculation method')}</label>
    <select id="methodSelect">${METHODS.map(([id, name]) => `<option value="${id}" ${s.method === id ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select>
    <label for="schoolSelect">${t('আসরের মাজহাব', 'Asr madhab')}</label>
    <select id="schoolSelect">
      <option value="1" ${s.school === 1 ? 'selected' : ''}>Hanafi ${t('(ডিফল্ট)', '(default)')}</option>
      <option value="0" ${s.school === 0 ? 'selected' : ''}>Shafi / Maliki / Hanbali</option>
    </select>
    <label for="timeFormatSelect">${t('সময়ের ফরম্যাট', 'Time format')}</label>
    <select id="timeFormatSelect">
      <option value="12h" ${s.timeFormat === '12h' ? 'selected' : ''}>12-hour (5:23 PM)</option>
      <option value="24h" ${s.timeFormat === '24h' ? 'selected' : ''}>24-hour (17:23)</option>
    </select>
  </section>

  <section class="card"><h2>🎨 ${t('দেখার সেটিংস', 'Display')}</h2>
    <label for="languageSelect" style="margin-top:0">${t('অ্যাপের ভাষা', 'App language')}</label>
    <select id="languageSelect">
      <option value="bn" ${s.language === 'bn' ? 'selected' : ''}>বাংলা</option>
      <option value="en" ${s.language === 'en' ? 'selected' : ''}>English</option>
    </select>
    <label for="themeSelect">${t('থিম', 'Theme')}</label>
    <select id="themeSelect">
      <option value="system" ${s.theme === 'system' ? 'selected' : ''}>${t('সিস্টেম অনুযায়ী', 'System')}</option>
      <option value="light" ${s.theme === 'light' ? 'selected' : ''}>${t('লাইট', 'Light')}</option>
      <option value="dark" ${s.theme === 'dark' ? 'selected' : ''}>${t('ডার্ক', 'Dark')}</option>
    </select>
    <label for="fontScaleSelect">${t('লেখার আকার', 'Font size')}</label>
    <select id="fontScaleSelect">
      ${[[0.9, t('ছোট', 'Small')], [1, t('স্বাভাবিক', 'Normal')], [1.12, t('বড়', 'Large')], [1.25, t('আরো বড়', 'Extra large')]]
        .map(([v, label]) => `<option value="${v}" ${s.fontScale === v ? 'selected' : ''}>${label}</option>`).join('')}
    </select>
    <p class="small muted">${t('দোয়ার আরবি ও বাংলা উচ্চারণ/অর্থ দুই ভাষাতেই থাকবে।', 'Dua Arabic and Bangla pronunciation/meaning stay in both languages.')}</p>
  </section>

  <section class="card" id="notificationSettings"><h2>🔔 ${t('নোটিফিকেশন সেটিংস', 'Notification settings')}</h2>
    <p class="muted" style="margin-top:0">${t('অনুমতির অবস্থা', 'Permission')}: <strong>${esc(permission)}</strong></p>
    <div class="btn-row">
      <button class="btn primary" data-action="enable-notifications">${t('নোটিফিকেশন চালু করুন', 'Enable notifications')}</button>
      <button class="btn" data-action="test-notification">${t('টেস্ট নোটিফিকেশন', 'Test notification')}</button>
    </div>
    ${switchRow('notifMaster', t('সব নোটিফিকেশন', 'All notifications'), '', n.master)}
    ${PRAYERS.map((p) => switchRow('notif-' + p, prayerName(p), '', n.perPrayer[p])).join('')}
    ${switchRow('notifAtTime', t('নামাজের সময়ে', 'At prayer time'), '', n.atTime)}
    <label for="notifMinutesBefore">${t('আগে মনে করিয়ে দিন', 'Remind before')}</label>
    <select id="notifMinutesBefore">
      ${[0, 5, 10, 15, 30].map((m) => `<option value="${m}" ${n.minutesBefore === m ? 'selected' : ''}>${m === 0 ? t('বন্ধ', 'Off') : m + ' ' + t('মিনিট আগে', 'minutes before')}</option>`).join('')}
    </select>
    ${switchRow('notifSahri', t('সাহরি শেষ', 'Sahri end'), '', n.sahri)}
    ${switchRow('notifIftar', t('ইফতার', 'Iftar'), '', n.iftar)}
    ${switchRow('notifSound', t('শব্দ', 'Sound'), t('ডিভাইস সেটিংসের ওপর নির্ভর করে', 'Depends on device settings'), n.sound)}
    ${switchRow('notifVibration', t('ভাইব্রেশন', 'Vibration'), '', n.vibration)}
    <label for="notifFollowUp">${t('মার্ক না করলে মনে করিয়ে দিন', 'Remind if unmarked after')}</label>
    <select id="notifFollowUp">
      ${[0, 15, 30, 60].map((m) => `<option value="${m}" ${n.unmarkedFollowUpMinutes === m ? 'selected' : ''}>${m === 0 ? t('বন্ধ', 'Off') : m + ' ' + t('মিনিট পর (অ্যাপ খোলা থাকলে)', 'minutes (while app open)')}</option>`).join('')}
    </select>
    <div class="alert" style="margin-top:14px">
      <strong>${t('অ্যাপ বন্ধ থাকলেও নোটিফিকেশন (Web Push)', 'Notifications when app is closed (Web Push)')}</strong>
      <p class="small" style="margin:6px 0">${t('ইনস্টল করা PWA-তে এটি কাজ করে, যদি সার্ভারে VAPID + Upstash + scheduler সেট করা থাকে (README দেখুন)। চালু করলে শুধু push endpoint, timezone, আনুমানিক লোকেশন ও এই সেটিংস সার্ভারে থাকে।', 'Works in the installed PWA when the server has VAPID + Upstash + a scheduler configured (see README). If enabled, only the push endpoint, timezone, approximate location and these settings are stored on the server.')}</p>
      <p class="small" id="pushStatus">${t('অবস্থা দেখা হচ্ছে…', 'Checking status…')}</p>
      <div class="btn-row">
        <button class="btn primary" data-action="enable-push">${s.pushEnabled ? t('Push আবার সিঙ্ক করুন', 'Re-sync push') : t('বন্ধ-অ্যাপ Push চালু করুন', 'Enable closed-app push')}</button>
        ${s.pushEnabled ? `<button class="btn danger" data-action="disable-push">${t('Push বন্ধ করুন', 'Disable push')}</button>` : ''}
      </div>
    </div>
  </section>

  <section class="card"><h2>✨ ${t('AI-add API key (নিজের key)', 'AI-add API key (your own key)')}</h2>
    <p class="muted" style="margin-top:0">${t('প্রতিটি ব্যবহারকারী নিজের key ব্যবহার করবেন — অ্যাপ মালিকের কোনো key অ্যাপে নেই, তাই কেউ অন্যের key খরচ করতে পারবে না। Key ছাড়া অ্যাপের বাকি সব চলবে।', "Every user uses their own key — the app owner's key is not in the app, so nobody can spend it. Everything else works without a key.")}</p>
    <label for="aiProviderSelect">${t('Provider', 'Provider')}</label>
    <select id="aiProviderSelect">
      <option value="gemini" ${s.aiProvider === 'gemini' ? 'selected' : ''}>Gemini ${t('(প্রস্তাবিত, free tier আছে)', '(recommended, free tier available)')}</option>
      <option value="openai" ${s.aiProvider === 'openai' ? 'selected' : ''}>OpenAI</option>
    </select>
    <label for="geminiKeyInput">Gemini API key ${apiKeys.gemini ? '· ✓ ' + t('সেভ করা আছে', 'saved') : ''}</label>
    <input id="geminiKeyInput" type="password" autocomplete="off" placeholder="${apiKeys.gemini ? '••••••••••••' : 'AIza…'}">
    <label for="openaiKeyInput">OpenAI API key ${apiKeys.openai ? '· ✓ ' + t('সেভ করা আছে', 'saved') : ''}</label>
    <input id="openaiKeyInput" type="password" autocomplete="off" placeholder="${apiKeys.openai ? '••••••••••••' : 'sk-…'}">
    <label class="check" style="margin-top:12px"><input type="checkbox" id="aiRemember" ${s.aiRemember ? 'checked' : ''}>
      <span>${t('এই ডিভাইসে মনে রাখুন', 'Remember on this device')}<br><span class="small muted">${t('বন্ধ থাকলে শুধু এই সেশনেই থাকবে (নিরাপদ, ডিফল্ট)। মনে রাখলে key এই ডিভাইসের ব্রাউজার স্টোরেজে থাকে — শেয়ার করা ডিভাইসে ব্যবহার করবেন না।', 'Off = session only (safer, default). On = key stays in this device browser storage — do not use on shared devices.')}</span></span></label>
    <div class="btn-row" style="margin-top:12px">
      <button class="btn primary" data-action="save-api-keys">${t('Key সেভ করুন', 'Save keys')}</button>
      <button class="btn" data-action="test-api-key">${t('Key টেস্ট করুন', 'Test key')}</button>
      <button class="btn danger" data-action="remove-api-keys">${t('Key মুছুন', 'Remove keys')}</button>
    </div>
    <p class="small muted">${t('Key শুধু AI রিকোয়েস্টের সময় HTTPS-এ সার্ভার হয়ে provider-এর কাছে যায়; সার্ভারে সংরক্ষণ/লগ হয় না। ব্যাকআপেও কখনো থাকে না। Gemini key পাবেন Google AI Studio থেকে।', 'The key goes over HTTPS through the server to the provider only during AI requests; it is not stored/logged on the server and never appears in backups. Get a Gemini key from Google AI Studio.')}</p>
    <p id="apiKeyStatus" class="small" aria-live="polite"></p>
  </section>

  <section class="card"><h2>💾 ${t('ব্যাকআপ Import / Export', 'Backup import / export')}</h2>
    <p class="muted" style="margin-top:0">${t('প্রিয় দোয়া, নিজের দোয়া, কালেকশন, রুটিন, মুখস্থ, রোজা, তারিখভিত্তিক নামাজের মার্ক ও সেটিংস। API key কখনো ব্যাকআপে থাকে না।', 'Favourites, custom duas, collections, routine, memorize, fasting, date-based namaz marks and settings. API keys are never included.')}</p>
    <label class="check"><input type="checkbox" id="exportIncludeLocation"> ${t('ব্যাকআপে লোকেশনও রাখুন', 'Include location in backup')}</label>
    <div class="btn-row" style="margin-top:12px">
      <button class="btn primary" data-action="export-backup">⬇ ${t('ব্যাকআপ Export', 'Export backup')}</button>
      <label class="btn" for="importFile" style="margin:0">⬆ ${t('ব্যাকআপ Import', 'Import backup')}</label>
      <input id="importFile" type="file" accept="application/json,.json" hidden>
    </div>
  </section>

  <section class="card"><h2>📱 ${t('অ্যাপ ইনস্টল করুন (PWA)', 'Install app (PWA)')}</h2>
    <p class="muted" style="margin-top:0">${t('হোম স্ক্রিনে ইনস্টল করলে অফলাইন ও বন্ধ-অ্যাপ নোটিফিকেশন সবচেয়ে ভালো কাজ করে।', 'Installing to the home screen gives the best offline and closed-app notification experience.')}</p>
    <button class="btn primary" data-action="install-app" ${deferredInstallPrompt ? '' : 'disabled'}>${deferredInstallPrompt ? t('ইনস্টল করুন', 'Install now') : t('ব্রাউজার মেনু থেকে “Add to Home Screen” ব্যবহার করুন', 'Use “Add to Home Screen” in the browser menu')}</button>
    <p class="small muted">iPhone/iPad: Safari ${t('শেয়ার বোতাম → “Add to Home Screen”। iOS 16.4+ এ হোম-স্ক্রিন অ্যাপে push নোটিফিকেশন কাজ করে।', 'Share button → “Add to Home Screen”. Push works in home-screen apps on iOS 16.4+.')}</p>
  </section>

  <section class="card"><h2>${t('ডেটা ও প্রাইভেসি', 'Data & privacy')}</h2>
    <p class="small muted">${t('বিল্ট-ইন 116 দোয়া অ্যাপের JSON ফাইলে থাকে। আপনার প্রিয় দোয়া, মার্ক, কালেকশন ও সেটিংস শুধু এই ডিভাইসে (IndexedDB) থাকে — কোনো অ্যাকাউন্ট বা ডাটাবেস নেই। নামাজের সময় AlAdhan, আবহাওয়া Open-Meteo থেকে আসে। Push চালু করলেই শুধু subscription তথ্য সার্ভারে যায়।', 'The 116 built-in duas live in a JSON file. Your favourites, marks, collections and settings stay only on this device (IndexedDB) — no account or database. Prayer times come from AlAdhan, weather from Open-Meteo. Subscription data goes to the server only if you enable push.')}</p>
  </section>`);

  const bind = (id, event, fn) => { const el = $(id); if (el) el.addEventListener(event, fn); };
  bind('#methodSelect', 'change', (e) => { state.settings.method = Number(e.target.value); saveState(); toast(t('পদ্ধতি সেভ হয়েছে ✓', 'Method saved ✓')); });
  bind('#schoolSelect', 'change', (e) => { state.settings.school = Number(e.target.value); saveState(); toast(t('সেভ হয়েছে ✓', 'Saved ✓')); });
  bind('#timeFormatSelect', 'change', (e) => { state.settings.timeFormat = e.target.value; saveState(); render(); });
  bind('#languageSelect', 'change', (e) => { state.settings.language = e.target.value; saveState(); applyDisplaySettings(); render(); });
  bind('#themeSelect', 'change', (e) => { state.settings.theme = e.target.value; saveState(); applyDisplaySettings(); });
  bind('#fontScaleSelect', 'change', (e) => { state.settings.fontScale = Number(e.target.value); saveState(); applyDisplaySettings(); });
  bind('#aiProviderSelect', 'change', (e) => { state.settings.aiProvider = e.target.value; saveState(); });
  bind('#importFile', 'change', (e) => { if (e.target.files[0]) handleImportFile(e.target.files[0]); e.target.value = ''; });

  const notifBind = (id, apply) => bind(id, 'change', (e) => {
    apply(e.target.checked);
    saveState();
    if (state.settings.pushEnabled) syncPushSubscription().catch(() => {});
    toast(t('নোটিফিকেশন সেটিংস সেভ হয়েছে ✓', 'Notification settings saved ✓'));
  });
  notifBind('#notifMaster', (v) => { n.master = v; });
  PRAYERS.forEach((p) => notifBind('#notif-' + p, (v) => { n.perPrayer[p] = v; }));
  notifBind('#notifAtTime', (v) => { n.atTime = v; });
  notifBind('#notifSahri', (v) => { n.sahri = v; });
  notifBind('#notifIftar', (v) => { n.iftar = v; });
  notifBind('#notifSound', (v) => { n.sound = v; });
  notifBind('#notifVibration', (v) => { n.vibration = v; });
  bind('#notifMinutesBefore', 'change', (e) => { n.minutesBefore = Number(e.target.value); saveState(); if (state.settings.pushEnabled) syncPushSubscription().catch(() => {}); });
  bind('#notifFollowUp', 'change', (e) => { n.unmarkedFollowUpMinutes = Number(e.target.value); saveState(); });

  pushServerConfig().then((config) => {
    const el = $('#pushStatus');
    if (!el) return;
    el.textContent = config.configured
      ? (state.settings.pushEnabled ? t('✓ Push সার্ভার তৈরি এবং এই ডিভাইসে চালু আছে।', '✓ Push server is configured and enabled on this device.') : t('Push সার্ভার তৈরি আছে। চালু করতে নিচের বোতাম ট্যাপ করুন।', 'Push server is configured. Tap below to enable.'))
      : t('Push সার্ভার এখনো সেট করা হয়নি (VAPID/Upstash env নেই)। অ্যাপ খোলা থাকলে রিমাইন্ডার কাজ করবে। সেটআপ: README দেখুন।', 'Push server is not configured yet (VAPID/Upstash env missing). Open-app reminders still work. See README for setup.');
  });
}

/* ---------- actions ---------- */
document.addEventListener('click', async (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;
  const slug = target.dataset.slug;
  const dua = slug ? duaBySlug(slug) : null;

  if (action === 'close-modal') closeModal();
  else if (action === 'close-modal-bg' && e.target === target) closeModal();
  else if (action === 'reload-route') render();
  else if (action === 'toggle-fav' && dua) {
    if (isFavourite(slug)) state.favourites = state.favourites.filter((x) => x !== slug);
    else state.favourites.push(slug);
    saveState();
    toast(isFavourite(slug) ? t('প্রিয় দোয়ায় যোগ হয়েছে ♥', 'Added to favourites ♥') : t('প্রিয় থেকে সরানো হয়েছে', 'Removed from favourites'));
    render();
  }
  else if (action === 'copy-dua' && dua) copyText(duaPlainText(dua));
  else if (action === 'share-dua' && dua) shareDuaText(dua);
  else if (action === 'share-card' && dua) shareDuaCard(dua);
  else if (action === 'speak' && dua) speakDua(dua, Number(target.dataset.repeat || 1), Boolean($('#ttsSlow')?.checked));
  else if (action === 'stop-speak') stopTts();
  else if (action === 'delete-custom-dua' && dua) {
    if (!confirm(t('এই দোয়াটি মুছে ফেলবেন?', 'Delete this dua?'))) return;
    state.customDuas = state.customDuas.filter((d) => d.slug !== slug);
    state.favourites = state.favourites.filter((x) => x !== slug);
    saveState(); toast(t('মুছে ফেলা হয়েছে', 'Deleted')); location.hash = '#/';
  }
  else if (action === 'reset-routine') {
    delete state.routine[dateKey()]; saveState(); render();
  }
  else if (action === 'memorize-reveal') { memorizeSession.reveal += 1; render(); }
  else if (action === 'memorize-hide') { memorizeSession.reveal = 0; render(); }
  else if (action === 'memorize-status' && dua) {
    const status = target.dataset.status;
    const prev = state.memorize[slug] || { level: 0 };
    const intervals = [1, 3, 7, 14, 30];
    const level = status === 'memorized' ? Math.min(prev.level + 1, intervals.length - 1) : 0;
    state.memorize[slug] = {
      status, level,
      due: addDays(dateKey(), status === 'memorized' ? intervals[level] : 1),
      updatedAt: new Date().toISOString()
    };
    saveState();
    toast(status === 'memorized' ? t('মুখস্থ হয়েছে ✓ পরের রিভিউ সেট করা হয়েছে', 'Memorized ✓ next review scheduled') : t('শেখার তালিকায় যোগ হয়েছে', 'Added to learning list'));
    render();
  }
  else if (action === 'add-to-collection' && dua) {
    if (!state.collections.length) {
      openModal(`<h2>📚 ${t('কালেকশন', 'Collections')}</h2><p>${t('এখনো কোনো কালেকশন নেই। প্রথমে একটি তৈরি করুন।', 'No collections yet. Create one first.')}</p>
        <div class="btn-row"><a class="btn primary" href="#/collections" data-action="close-modal">${t('কালেকশন তৈরি করুন', 'Create collection')}</a><button class="btn" data-action="close-modal">${t('বাতিল', 'Cancel')}</button></div>`);
      return;
    }
    openModal(`<h2>📚 ${t('কোন কালেকশনে যোগ করবেন?', 'Add to which collection?')}</h2>
      <div class="stack">${state.collections.map((c) => {
        const already = c.items.some((i) => i.slug === slug);
        return `<button class="btn" data-action="collection-add-dua" data-id="${esc(c.id)}" data-slug="${esc(slug)}" ${already ? 'disabled' : ''}>${esc(c.name)} (${c.items.length})${already ? ' ✓' : ''}</button>`;
      }).join('')}</div>
      <button class="btn" style="margin-top:12px;width:100%" data-action="close-modal">${t('বাতিল', 'Cancel')}</button>`);
  }
  else if (action === 'collection-add-dua') {
    const collection = state.collections.find((c) => c.id === target.dataset.id);
    if (collection && !collection.items.some((i) => i.slug === slug)) {
      collection.items.push({ slug, note: '' });
      saveState(); toast(t('কালেকশনে যোগ হয়েছে ✓', 'Added to collection ✓'));
    }
    closeModal();
  }
  else if (action === 'rename-collection') {
    const collection = state.collections.find((c) => c.id === target.dataset.id);
    const name = prompt(t('নতুন নাম', 'New name'), collection ? collection.name : '');
    if (collection && name && name.trim()) { collection.name = name.trim().slice(0, 80); saveState(); render(); }
  }
  else if (action === 'delete-collection') {
    if (!confirm(t('এই কালেকশন মুছে ফেলবেন?', 'Delete this collection?'))) return;
    state.collections = state.collections.filter((c) => c.id !== target.dataset.id);
    saveState(); render();
  }
  else if (action === 'save-collection-note') {
    const collection = state.collections.find((c) => c.id === target.dataset.id);
    if (collection) { collection.note = $('#collectionNote').value.slice(0, 1000); saveState(); toast(t('নোট সেভ হয়েছে ✓', 'Note saved ✓')); }
  }
  else if (action === 'collection-add-selected') {
    const collection = state.collections.find((c) => c.id === target.dataset.id);
    const selected = $('#collectionAddSelect').value;
    if (collection && selected && !collection.items.some((i) => i.slug === selected)) {
      collection.items.push({ slug: selected, note: '' });
      saveState(); toast(t('যোগ হয়েছে ✓', 'Added ✓')); render();
    } else toast(t('একটি দোয়া বেছে নিন', 'Choose a dua first'));
  }
  else if (action === 'collection-move') {
    const collection = state.collections.find((c) => c.id === target.dataset.id);
    const index = Number(target.dataset.index); const dir = Number(target.dataset.dir);
    const swap = index + dir;
    if (collection && swap >= 0 && swap < collection.items.length) {
      [collection.items[index], collection.items[swap]] = [collection.items[swap], collection.items[index]];
      saveState(); render();
    }
  }
  else if (action === 'collection-remove') {
    const collection = state.collections.find((c) => c.id === target.dataset.id);
    if (collection) { collection.items.splice(Number(target.dataset.index), 1); saveState(); render(); }
  }
  else if (action === 'collection-save-item-note') {
    const collection = state.collections.find((c) => c.id === target.dataset.id);
    const index = Number(target.dataset.index);
    const input = document.querySelector(`[data-collection-item-note="${index}"]`);
    if (collection && collection.items[index] && input) {
      collection.items[index].note = input.value.slice(0, 300);
      saveState(); toast(t('নোট সেভ হয়েছে ✓', 'Note saved ✓'));
    }
  }
  else if (action === 'tasbih-tap') {
    tasbih.history.push({ index: tasbih.index, count: tasbih.count });
    tasbih.count += 1;
    if (navigator.vibrate) navigator.vibrate(18);
    if (tasbih.count >= TASBIH_STEPS[tasbih.index].target) {
      if (navigator.vibrate) navigator.vibrate([80, 50, 80]);
      if (tasbih.index < TASBIH_STEPS.length - 1) { tasbih.index += 1; tasbih.count = 0; toast(t('পরের ধাপ', 'Next step')); }
      else toast(t('তাসবিহ শেষ, আলহামদুলিল্লাহ 🎉', 'Tasbih complete, Alhamdulillah 🎉'));
    }
    render();
  }
  else if (action === 'tasbih-undo') {
    const prev = tasbih.history.pop();
    if (prev) { tasbih.index = prev.index; tasbih.count = prev.count; render(); }
  }
  else if (action === 'tasbih-restart') { tasbih = { index: 0, count: 0, history: [] }; render(); }
  else if (action === 'start-compass') startCompass();
  else if (action === 'fasting-mark') {
    const key = target.dataset.date; const status = target.dataset.status;
    if (state.fasting[key] && state.fasting[key].status === status) delete state.fasting[key];
    else state.fasting[key] = { status, note: (state.fasting[key] || {}).note || '' };
    saveState(); renderFastingTracker();
  }
  else if (action === 'hijri-month') {
    hijriMonthCursor = new Date(hijriMonthCursor.getFullYear(), hijriMonthCursor.getMonth() + Number(target.dataset.dir), 1);
    render();
  }
  else if (action === 'calendar-day') {
    const key = target.dataset.date;
    const el = $('#calendarDayDetail');
    if (el) el.innerHTML = `<div class="alert"><strong>${esc(key)}</strong> · ${esc(hijriText(parseDateKey(key)))}${islamicDayLabel(parseDateKey(key)) ? ' · ★ ' + esc(islamicDayLabel(parseDateKey(key))) : ''}
      <div class="btn-row" style="margin-top:8px"><a class="btn small primary" href="#/namaz" data-action="namaz-goto-date" data-date="${key}">${t('এই তারিখের নামাজ মার্ক করুন', 'Mark namaz for this date')}</a></div></div>`;
  }
  else if (action === 'namaz-goto-date') {
    namazSelectedDate = target.dataset.date > dateKey() ? dateKey() : target.dataset.date;
    namazCalendarMonth = namazSelectedDate.slice(0, 7);
  }
  else if (action === 'quick-namaz') {
    const prayer = target.dataset.prayer;
    const key = dateKey();
    const current = state.namaz[key] && state.namaz[key][prayer] && state.namaz[key][prayer].status;
    const nextStatus = !current ? 'prayed' : current === 'prayed' || current === 'qaza' ? 'missed' : '';
    markNamaz(key, prayer, nextStatus);
    toast(`${prayerName(prayer)}: ${nextStatus === 'prayed' ? '✓ ' + t('পড়েছি', 'Prayed') : nextStatus === 'missed' ? '✗ ' + t('মিস', 'Missed') : t('মুছে ফেলা হয়েছে', 'Cleared')}`);
    render();
  }
  else if (action === 'namaz-select-date') {
    if (target.dataset.date <= dateKey()) {
      namazSelectedDate = target.dataset.date;
      namazCalendarMonth = target.dataset.date.slice(0, 7);
      render();
    } else toast(t('ভবিষ্যতের তারিখ মার্ক করা যায় না', 'Future dates cannot be marked'));
  }
  else if (action === 'namaz-shift-date') {
    const next = addDays(namazSelectedDate, Number(target.dataset.days));
    if (next <= dateKey()) { namazSelectedDate = next; namazCalendarMonth = next.slice(0, 7); render(); }
  }
  else if (action === 'namaz-calendar-month') {
    const [y, m] = namazCalendarMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + Number(target.dataset.dir), 1);
    namazCalendarMonth = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
    render();
  }
  else if (action === 'namaz-mark') {
    const { date, prayer, status } = target.dataset;
    markNamaz(date, prayer, status || '');
    toast(status ? `${prayerName(prayer)} ${t('মার্ক হয়েছে ✓', 'marked ✓')}` : t('মার্ক মুছে ফেলা হয়েছে', 'Mark cleared'));
    render();
  }
  else if (action === 'namaz-place') {
    const { date, prayer, place } = target.dataset;
    const rec = state.namaz[date] && state.namaz[date][prayer];
    if (rec) { rec.place = rec.place === place ? undefined : place; saveState(); render(); }
  }
  else if (action === 'namaz-save-note') {
    const { date, prayer } = target.dataset;
    const input = document.querySelector(`[data-namaz-note="${prayer}"]`);
    const rec = state.namaz[date] && state.namaz[date][prayer];
    if (rec && input) { rec.note = input.value.slice(0, 300); saveState(); toast(t('নোট সেভ হয়েছে ✓', 'Note saved ✓')); }
  }
  else if (action === 'save-ai-dua') {
    const pending = window.__pendingAiDua;
    if (!pending) return;
    const category = $('#aiCategory')?.value || pending.category;
    let slug = slugify(pending.titleEn) || 'custom-dua';
    if (duaBySlug(slug)) slug = slug + '-' + uid().slice(0, 4);
    state.customDuas.push({ ...pending, slug, category, alsoCategories: [], custom: true });
    window.__pendingAiDua = null;
    saveState();
    toast(t('দোয়া সেভ হয়েছে ✓ শুধু এই ডিভাইসে থাকবে', 'Dua saved ✓ stays only on this device'));
    location.hash = '#/dua/' + encodeURIComponent(slug);
  }
  else if (action === 'discard-ai-dua') { window.__pendingAiDua = null; render(); }
  else if (action === 'export-backup') exportBackup();
  else if (action === 'confirm-import') confirmImport();
  else if (action === 'use-gps') {
    if (!navigator.geolocation) { toast(t('GPS সাপোর্ট নেই', 'GPS not supported')); return; }
    toast(t('লোকেশন নেওয়া হচ্ছে…', 'Getting location…'));
    navigator.geolocation.getCurrentPosition((pos) => {
      state.settings.location = {
        label: t('আমার লোকেশন (GPS)', 'My location (GPS)'),
        latitude: Math.round(pos.coords.latitude * 10000) / 10000,
        longitude: Math.round(pos.coords.longitude * 10000) / 10000
      };
      saveState(); toast(t('লোকেশন সেভ হয়েছে ✓', 'Location saved ✓')); render();
      if (state.settings.pushEnabled) syncPushSubscription().catch(() => {});
    }, () => toast(t('লোকেশন পাওয়া যায়নি। অনুমতি দিন অথবা শহর খুঁজুন।', 'Could not get location. Allow permission or search a city.')),
    { timeout: 12000 });
  }
  else if (action === 'search-city') {
    const query = $('#citySearch').value.trim();
    const results = $('#cityResults');
    if (!query) return;
    results.innerHTML = `<p class="muted">${t('খোঁজা হচ্ছে…', 'Searching…')}</p>`;
    try {
      const res = await fetchWithTimeout(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=8&language=en&format=json`);
      const data = await res.json();
      const places = data.results || [];
      results.innerHTML = places.length
        ? `<div class="stack" style="margin-top:10px">${places.map((p, i) => `<button class="btn" data-action="pick-city" data-index="${i}">${esc(p.name)}${p.admin1 ? ', ' + esc(p.admin1) : ''}, ${esc(p.country || '')} (${Number(p.latitude).toFixed(2)}, ${Number(p.longitude).toFixed(2)})</button>`).join('')}</div>`
        : `<p class="muted">${t('শহর পাওয়া যায়নি।', 'City not found.')}</p>`;
      window.__cityResults = places;
    } catch {
      results.innerHTML = `<div class="alert error">${t('শহর খোঁজা যায়নি। ইন্টারনেট দেখুন।', 'City search failed. Check internet.')}</div>`;
    }
  }
  else if (action === 'pick-city') {
    const place = (window.__cityResults || [])[Number(target.dataset.index)];
    if (!place) return;
    state.settings.location = {
      label: `${place.name}, ${place.country || ''}`.replace(/, $/, ''),
      latitude: Math.round(place.latitude * 10000) / 10000,
      longitude: Math.round(place.longitude * 10000) / 10000
    };
    saveState(); toast(t('লোকেশন সেভ হয়েছে ✓', 'Location saved ✓')); render();
    if (state.settings.pushEnabled) syncPushSubscription().catch(() => {});
  }
  else if (action === 'save-coordinates') {
    const lat = Number($('#latInput').value); const lon = Number($('#lonInput').value);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      toast(t('সঠিক latitude/longitude দিন', 'Enter valid latitude/longitude')); return;
    }
    state.settings.location = { label: `${lat.toFixed(3)}, ${lon.toFixed(3)}`, latitude: lat, longitude: lon };
    saveState(); toast(t('লোকেশন সেভ হয়েছে ✓', 'Location saved ✓')); render();
  }
  else if (action === 'enable-notifications') {
    if (!('Notification' in window)) { toast(t('এই ব্রাউজারে নোটিফিকেশন সাপোর্ট নেই', 'Notifications not supported in this browser')); return; }
    const permission = await Notification.requestPermission();
    toast(permission === 'granted' ? t('নোটিফিকেশন চালু হয়েছে ✓', 'Notifications enabled ✓') : t('অনুমতি দেওয়া হয়নি। ব্রাউজার সেটিংস থেকে চালু করুন।', 'Permission not granted. Enable it in browser settings.'));
    render();
  }
  else if (action === 'test-notification') {
    if (!('Notification' in window)) { toast(t('নোটিফিকেশন সাপোর্ট নেই', 'Notifications not supported')); return; }
    if (Notification.permission !== 'granted') {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { toast(t('আগে অনুমতি দিন', 'Grant permission first')); return; }
    }
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const options = { body: t('টেস্ট সফল — নামাজের সময় এভাবেই মনে করিয়ে দেওয়া হবে।', 'Test successful — prayer reminders will look like this.'), icon: '/icons/icon-192.png', tag: 'dua-test' };
      if (reg) await reg.showNotification('🔔 Dua App', options);
      else new Notification('🔔 Dua App', options);
      toast(t('টেস্ট নোটিফিকেশন পাঠানো হয়েছে ✓', 'Test notification sent ✓'));
    } catch { toast(t('টেস্ট নোটিফিকেশন পাঠানো যায়নি', 'Could not send test notification')); }
  }
  else if (action === 'enable-push') {
    try {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
        toast(t('এই ব্রাউজারে Push সাপোর্ট নেই। PWA ইনস্টল করে চেষ্টা করুন।', 'Push not supported here. Install the PWA and try again.')); return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { toast(t('আগে নোটিফিকেশনের অনুমতি দিন', 'Grant notification permission first')); return; }
      state.settings.pushEnabled = true;
      const result = await syncPushSubscription();
      if (!result.configured) {
        state.settings.pushEnabled = false; saveState();
        toast(t('Push সার্ভার সেট করা হয়নি — README অনুযায়ী VAPID/Upstash সেট করুন।', 'Push server not configured — set VAPID/Upstash per README.'));
        render(); return;
      }
      saveState();
      toast(t('বন্ধ-অ্যাপ Push চালু হয়েছে ✓', 'Closed-app push enabled ✓'));
      render();
    } catch (err) {
      state.settings.pushEnabled = false; saveState();
      toast(err.message || t('Push চালু করা যায়নি', 'Could not enable push'));
    }
  }
  else if (action === 'disable-push') {
    await disablePush();
    toast(t('Push বন্ধ হয়েছে, সার্ভার কপি মুছে ফেলা হয়েছে', 'Push disabled and server copy removed'));
    render();
  }
  else if (action === 'save-api-keys') {
    const gemini = $('#geminiKeyInput').value.trim();
    const openai = $('#openaiKeyInput').value.trim();
    if (gemini) apiKeys.gemini = gemini;
    if (openai) apiKeys.openai = openai;
    state.settings.aiRemember = $('#aiRemember').checked;
    saveState();
    await persistApiKeys();
    $('#apiKeyStatus').textContent = t('✓ Key সেভ হয়েছে।', '✓ Keys saved.') + (state.settings.aiRemember ? t(' এই ডিভাইসে মনে রাখা হবে।', ' Remembered on this device.') : t(' শুধু এই সেশনে থাকবে।', ' Session only.'));
    toast(t('API key সেভ হয়েছে ✓', 'API keys saved ✓'));
  }
  else if (action === 'test-api-key') {
    const status = $('#apiKeyStatus');
    const gemini = $('#geminiKeyInput').value.trim();
    const openai = $('#openaiKeyInput').value.trim();
    if (gemini) apiKeys.gemini = gemini;
    if (openai) apiKeys.openai = openai;
    if (!activeApiKey()) { status.textContent = t('আগে key লিখুন।', 'Enter a key first.'); return; }
    status.textContent = t('টেস্ট হচ্ছে…', 'Testing…');
    try {
      const res = await fetchWithTimeout('/api/ai-add', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'test', provider: state.settings.aiProvider, apiKey: activeApiKey() })
      });
      const data = await res.json().catch(() => ({}));
      status.textContent = res.ok && data.ok ? t('✓ Key কাজ করছে।', '✓ Key works.') : '✗ ' + (data.error || t('Key কাজ করছে না।', 'Key does not work.'));
    } catch { status.textContent = t('✗ টেস্ট করা যায়নি (ইন্টারনেট/সার্ভার)।', '✗ Could not test (internet/server).'); }
  }
  else if (action === 'remove-api-keys') {
    apiKeys = { gemini: '', openai: '' };
    sessionStorage.removeItem('dua-app:apiKeys');
    await kvSet('apiKeys', apiKeys);
    toast(t('API key মুছে ফেলা হয়েছে', 'API keys removed'));
    render();
  }
  else if (action === 'install-app') {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice.outcome === 'accepted') toast(t('ইনস্টল হচ্ছে ✓', 'Installing ✓'));
    deferredInstallPrompt = null;
    render();
  }
});

document.addEventListener('change', (e) => {
  const target = e.target.closest('[data-action-change]');
  if (!target) return;
  if (target.dataset.actionChange === 'routine-toggle') {
    const key = dateKey();
    if (!state.routine[key]) state.routine[key] = {};
    if (target.checked) state.routine[key][target.dataset.slug] = true;
    else delete state.routine[key][target.dataset.slug];
    saveState();
    render();
  }
});

let compassHandler = null;
async function startCompass() {
  const status = $('#compassStatus');
  const needle = $('#qiblaNeedle');
  if (!needle) return;
  const bearing = window.__qiblaBearing || 0;
  const onOrientation = (event) => {
    let heading = null;
    if (typeof event.webkitCompassHeading === 'number') heading = event.webkitCompassHeading;
    else if (event.absolute && typeof event.alpha === 'number') heading = 360 - event.alpha;
    else if (typeof event.alpha === 'number') heading = 360 - event.alpha;
    if (heading === null) return;
    needle.style.transform = `rotate(${bearing - heading}deg)`;
    if (status) status.textContent = `${t('ফোনের দিক', 'Phone heading')}: ${Math.round(heading)}° · ${t('কিবলা', 'Qibla')}: ${Math.round(bearing)}° · ${t('সুই বরাবর ঘুরুন', 'turn toward the needle')} 🕋`;
  };
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const permission = await DeviceOrientationEvent.requestPermission();
      if (permission !== 'granted') throw new Error('denied');
    }
    if (compassHandler) window.removeEventListener('deviceorientationabsolute', compassHandler);
    compassHandler = onOrientation;
    window.addEventListener('deviceorientationabsolute', compassHandler);
    window.addEventListener('deviceorientation', compassHandler);
    if (status) status.textContent = t('কম্পাস চালু হয়েছে। ফোন সমতল ধরে আস্তে ঘুরুন।', 'Compass started. Hold the phone flat and turn slowly.');
    setTimeout(() => {
      if (status && status.textContent.includes(t('কম্পাস চালু', 'Compass started'))) {
        status.textContent = t('কম্পাস সিগন্যাল পাওয়া যাচ্ছে না। উপরের ডিগ্রি দেখে উত্তর থেকে মাপুন।', 'No compass signal. Measure the degrees above from North.');
      }
    }, 4000);
  } catch {
    if (status) status.textContent = t('কম্পাসের অনুমতি পাওয়া যায়নি। উপরের ডিগ্রি দেখে উত্তর দিক থেকে মাপুন।', 'Compass permission denied. Measure the degrees above from North.');
  }
}

/* ---------- router / init ---------- */
function render() {
  const hash = location.hash || '#/';
  if (hash !== lastRenderedHash) {
    lastRenderedHash = hash;
    window.scrollTo({ top: 0 });
  }
  const [path, queryString] = hash.replace(/^#/, '').split('?');
  const params = new URLSearchParams(queryString || '');
  const parts = path.split('/').filter(Boolean);
  const route = parts[0] || 'home';
  $$('.bottom-nav a').forEach((a) => a.classList.toggle('active',
    a.dataset.nav === route || (route === 'home' && a.dataset.nav === 'home') ||
    (['more', 'favourites', 'memorize', 'collections', 'collection', 'tasbih', 'qibla', 'ramadan', 'calendar', 'weather', 'references', 'ai-add', 'settings', 'category', 'dua', 'search'].includes(route) && a.dataset.nav === 'more')));
  if (route === 'home') viewHome();
  else if (route === 'category') viewCategory(parts[1] || 'regular');
  else if (route === 'dua') viewDua(decodeURIComponent(parts[1] || ''));
  else if (route === 'search') viewSearch(params.get('q') || '');
  else if (route === 'favourites') viewFavourites();
  else if (route === 'routine') viewRoutine();
  else if (route === 'memorize') viewMemorize(params);
  else if (route === 'collections') viewCollections();
  else if (route === 'collection') viewCollection(parts[1] || '');
  else if (route === 'tasbih') viewTasbih();
  else if (route === 'prayer') viewPrayer();
  else if (route === 'weather') viewWeather();
  else if (route === 'qibla') viewQibla();
  else if (route === 'ramadan') viewRamadan();
  else if (route === 'calendar') viewCalendar();
  else if (route === 'namaz') viewNamaz();
  else if (route === 'references') viewReferences();
  else if (route === 'ai-add') viewAiAdd();
  else if (route === 'settings') viewSettings();
  else if (route === 'more') viewMore();
  else viewHome();
}

function updateOnlineBanner() {
  $('#offlineBanner').hidden = navigator.onLine;
}

async function init() {
  try { await idb.open(); useIdb = true; } catch { useIdb = false; }
  state = mergeState(await kvGet('state'));
  await loadApiKeys();
  applyDisplaySettings();
  try {
    const res = await fetch('/data/duas.json');
    if (!res.ok) throw new Error('duas ' + res.status);
    BUILTIN = await res.json();
  } catch {
    $('#main').innerHTML = `<div class="card"><h1>${t('দোয়া লোড করা যায়নি', 'Could not load duas')}</h1>
      <p class="muted">${t('ইন্টারনেট দেখে আবার চেষ্টা করুন। একবার লোড হলে অফলাইনেও চলবে।', 'Check internet and retry. After first load it works offline.')}</p>
      <button class="btn primary" onclick="location.reload()">${t('আবার চেষ্টা করুন', 'Retry')}</button></div>`;
    return;
  }
  window.addEventListener('hashchange', render);
  render();
  updateOnlineBanner();
  window.addEventListener('online', () => { updateOnlineBanner(); toast(t('অনলাইন ✓', 'Back online ✓')); });
  window.addEventListener('offline', updateOnlineBanner);
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    if ((location.hash || '').includes('settings')) render();
  });
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      const showUpdate = () => { $('#updateBanner').hidden = false; };
      if (reg.waiting) showUpdate();
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate();
        });
      });
      $('#updateBtn').addEventListener('click', () => {
        if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        setTimeout(() => location.reload(), 400);
      });
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (e.data && e.data.type === 'PUSH_SUBSCRIPTION_CHANGED' && state.settings.pushEnabled) {
          syncPushSubscription().catch(() => {});
        }
      });
      if (state.settings.pushEnabled) syncPushSubscription().catch(() => {});
    } catch { /* app still works without SW */ }
  }
  checkOpenAppNotifications();
  setInterval(checkOpenAppNotifications, 30000);
}

document.addEventListener('DOMContentLoaded', init);
