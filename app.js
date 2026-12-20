const BASE = "https://api.weatherapi.com/v1";
const KEY = (window.WEATHER_CONFIG || {}).apiKey;
const $ = id => document.getElementById(id);
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
let saved = store.get("saved", []), current = store.get("last", null), unit = store.get("unit", "c");
let data = null, timer = null;

const esc = s => String(s).replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
const T = c => Math.round(unit === "f" ? c * 9 / 5 + 32 : c);
const setStatus = t => { $("status").textContent = t; };
const dayName = s => new Date(s + "T12:00:00").toLocaleDateString(undefined, { weekday: "short" });
const hr = s => new Date(s.replace(" ", "T")).toLocaleTimeString(undefined, { hour: "numeric" });
const img = u => u.startsWith("//") ? "https:" + u : u;

const CODES = {
  storm: [1087, 1273, 1276, 1279, 1282],
  snow: [1066, 1114, 1117, 1204, 1207, 1210, 1213, 1216, 1219, 1222, 1225, 1237, 1249, 1252, 1255, 1258, 1261, 1264],
  fog: [1030, 1135, 1147],
  rain: [1063, 1150, 1153, 1168, 1171, 1180, 1183, 1186, 1189, 1192, 1195, 1198, 1201, 1240, 1243, 1246],
  cloudy: [1006, 1009]
};
function sky(c) {
  const code = c.condition.code;
  for (const k of ["storm", "snow", "fog", "rain", "cloudy"]) if (CODES[k].includes(code)) return k;
  return c.is_day ? "clear-day" : "clear-night";
}

async function api(path, params) {
  if (!KEY) throw new Error("Missing API key. Set WEATHER_API_KEY and rebuild.");
  const r = await fetch(`${BASE}/${path}?key=${KEY}&${new URLSearchParams(params)}`);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error?.message || "Weather service unavailable.");
  return r.json();
}

async function load(q) {
  setStatus("Loading weather…");
  try {
    data = await api("forecast.json", { q, days: 7, aqi: "yes", alerts: "yes" });
    current = { name: data.location.name, q };
    store.set("last", current);
    render();
    setStatus("");
    clearInterval(timer);
    timer = setInterval(() => load(q), 30 * 60 * 1000);
  } catch (e) {
    setStatus(data ? `${e.message} Showing the last update from ${data.current.last_updated}.` : e.message);
  }
}

function summarize(c, d0) {
  const now = Date.now() / 1000;
  const wet = d0.hour.filter(h => h.time_epoch >= now - 3600 && h.chance_of_rain >= 50);
  if (c.condition.code && CODES.storm.includes(c.condition.code)) return "Thunderstorms around. Stay indoors if you can.";
  if (wet.length) return `Rain likely from ${hr(wet[0].time)}. Take an umbrella.`;
  if (c.feelslike_c >= 36) return "Dangerously hot out. Drink water and avoid midday sun.";
  if (c.feelslike_c >= 31) return "Hot and heavy. Dress light.";
  if (c.feelslike_c <= 5) return "Cold. Wear a warm layer.";
  if (c.uv >= 8) return "Dry today, but the sun is strong. Wear sunscreen.";
  return "No rain on the way. A good day to be outside.";
}

function render() {
  const c = data.current, f = data.forecast.forecastday, d0 = f[0];
  const s = sky(c);
  document.body.dataset.sky = s;
  startFx(s);
  $("app").hidden = false;
  $("place").textContent = `${data.location.name}, ${data.location.region || data.location.country}`;
  $("temp").textContent = `${T(c.temp_c)}°`;
  $("icon").src = img(c.condition.icon);
  $("cond").textContent = c.condition.text;
  $("summary").textContent = summarize(c, d0);
  $("meta").textContent = `Feels like ${T(c.feelslike_c)}° · High ${T(d0.day.maxtemp_c)}° · Low ${T(d0.day.mintemp_c)}°`;
  $("updated").textContent = `Updated ${c.last_updated}`;
  $("unit").textContent = unit === "c" ? "°C" : "°F";

  $("alerts").innerHTML = (data.alerts?.alert || []).map(a =>
    `<div class="alert"><b>${esc(a.event || a.headline)}</b>${esc((a.desc || "").slice(0, 180))}</div>`).join("");

  // hourly chart: temperature line + rain bars
  const all = f.flatMap(x => x.hour);
  let i = all.findIndex(h => h.time_epoch * 1000 >= Date.now() - 3600e3);
  const hrs = all.slice(Math.max(i, 0), Math.max(i, 0) + 24);
  const W = 56, H = 190, top = 34, span = 70;
  const ts = hrs.map(h => T(h.temp_c)), lo = Math.min(...ts), hi = Math.max(...ts);
  const y = v => top + span - ((v - lo) / Math.max(hi - lo, 1)) * span;
  const pts = hrs.map((h, n) => `${n * W + W / 2},${y(T(h.temp_c))}`).join(" ");
  $("chart").innerHTML = `<svg width="${hrs.length * W}" height="${H}" viewBox="0 0 ${hrs.length * W} ${H}" role="img" aria-label="Hourly temperature and rain chance">
    <polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
    ${hrs.map((h, n) => {
      const x = n * W + W / 2, bh = h.chance_of_rain * 0.4;
      return `<circle cx="${x}" cy="${y(T(h.temp_c))}" r="4" fill="var(--accent)"/>
      <text x="${x}" y="${y(T(h.temp_c)) - 12}" text-anchor="middle">${T(h.temp_c)}°</text>
      <rect x="${x - 10}" y="${H - 34 - bh}" width="20" height="${bh}" rx="3" fill="var(--accent)" opacity=".55"/>
      <text class="dim" x="${x}" y="${H - 20 - bh - 0}" text-anchor="middle" ${h.chance_of_rain < 20 ? 'opacity="0"' : ""}>${h.chance_of_rain}%</text>
      <text class="dim" x="${x}" y="${H - 6}" text-anchor="middle">${hr(h.time)}</text>`;
    }).join("")}</svg>`;

  // rain
  const wet = d0.hour.filter(h => h.chance_of_rain >= 50);
  $("rainSummary").textContent = wet.length
    ? `Rain likely from ${hr(wet[0].time)} to ${hr(wet[wet.length - 1].time)}. Chance today ${d0.day.daily_chance_of_rain}%, about ${d0.day.totalprecip_mm} mm.`
    : `No rain expected. Chance today ${d0.day.daily_chance_of_rain}%.`;

  // week with range bars
  const gmin = Math.min(...f.map(x => x.day.mintemp_c)), gmax = Math.max(...f.map(x => x.day.maxtemp_c));
  $("daily").innerHTML = f.map((x, n) => {
    const d = x.day, l = (d.mintemp_c - gmin) / (gmax - gmin || 1) * 100, w = (d.maxtemp_c - d.mintemp_c) / (gmax - gmin || 1) * 100;
    return `<div class="row"><span>${n ? dayName(x.date) : "Today"}</span><img src="${img(d.condition.icon)}" alt="${esc(d.condition.text)}"><span class="lo">${T(d.mintemp_c)}°</span>
      <div class="track"><i style="left:${l}%;width:${Math.max(w, 4)}%"></i></div><span>${T(d.maxtemp_c)}°</span><span class="rn">${d.daily_chance_of_rain}%</span></div>`;
  }).join("");

  const aqi = c.air_quality?.["us-epa-index"];
  const items = [["Humidity", `${c.humidity}%`], ["Wind", `${Math.round(c.wind_kph)} km/h ${c.wind_dir}`], ["UV index", c.uv],
    ["Visibility", `${c.vis_km} km`], ["Sunrise", d0.astro.sunrise], ["Sunset", d0.astro.sunset],
    ...(aqi ? [["Air quality", ["", "Good", "Moderate", "Unhealthy for some", "Unhealthy", "Very unhealthy", "Hazardous"][aqi]]] : [])];
  $("details").innerHTML = items.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
  renderSaved();
}

function renderSaved() {
  $("save").textContent = saved.some(s => s.q === current.q) ? "Remove from saved" : "Save this location";
  $("saved").innerHTML = saved.map((s, i) => `<button data-i="${i}" ${s.q === current.q ? 'aria-current="true"' : ""}>${esc(s.name)}</button>`).join("");
}
$("save").onclick = () => {
  saved = saved.some(s => s.q === current.q) ? saved.filter(s => s.q !== current.q) : [...saved, current];
  store.set("saved", saved); renderSaved();
};
$("saved").onclick = e => { const b = e.target.closest("button"); if (b) load(saved[b.dataset.i].q); };
const CITIES = ["Chennai", "Mumbai", "Delhi", "Bengaluru", "London", "New York", "Tokyo", "Dubai", "Singapore", "Paris", "Sydney"];
$("popular").innerHTML = CITIES.map(c => `<button data-c="${c}">${c}</button>`).join("");
$("popular").onclick = e => { const b = e.target.closest("button"); if (b) load(b.dataset.c); };
$("unit").onclick = () => { unit = unit === "c" ? "f" : "c"; store.set("unit", unit); if (data) render(); else $("unit").textContent = unit === "c" ? "°C" : "°F"; };

let t;
$("q").addEventListener("input", () => {
  clearTimeout(t);
  const v = $("q").value.trim();
  if (v.length < 2) { $("results").hidden = true; return; }
  t = setTimeout(async () => {
    try {
      const r = await api("search.json", { q: v });
      $("results").innerHTML = r.length ? r.map(x => `<li data-q="${x.lat},${x.lon}">${esc(x.name)}, ${esc(x.region || x.country)}</li>`).join("") : "<li>No matches. Try another spelling.</li>";
      $("results").hidden = false;
    } catch (e) { setStatus(e.message); }
  }, 300);
});
$("results").onclick = e => { const li = e.target.closest("li[data-q]"); if (li) { $("results").hidden = true; $("q").value = ""; load(li.dataset.q); } };
$("searchForm").onsubmit = e => { e.preventDefault(); $("results").querySelector("li[data-q]")?.click(); };
$("locate").onclick = () => {
  if (!navigator.geolocation) return setStatus("Location isn't available. Search for a city instead.");
  setStatus("Finding your location…");
  navigator.geolocation.getCurrentPosition(p => load(`${p.coords.latitude},${p.coords.longitude}`),
    () => setStatus("Location permission was denied. Search for a city instead."));
};

// ambient effects: rain, snow, stars
const cv = $("fx"), ctx = cv.getContext("2d");
const still = matchMedia("(prefers-reduced-motion: reduce)");
let parts = [], mode = null, raf = 0;
function size() { cv.width = innerWidth; cv.height = innerHeight; }
addEventListener("resize", size); size();
function startFx(s) {
  cancelAnimationFrame(raf); ctx.clearRect(0, 0, cv.width, cv.height);
  mode = s === "storm" ? "rain" : ["rain", "snow", "clear-night"].includes(s) ? s : null;
  if (!mode || still.matches) return;
  const n = mode === "clear-night" ? 90 : mode === "snow" ? 90 : 140;
  parts = Array.from({ length: n }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, v: 0.5 + Math.random(), r: Math.random() * 1.6 + 0.4 }));
  (function frame() {
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (const p of parts) {
      if (mode === "rain") {
        ctx.strokeStyle = "rgba(190,225,255,.45)"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 3, p.y + 14 * p.v); ctx.stroke();
        p.y += 14 * p.v; p.x -= 3 * p.v;
      } else if (mode === "snow") {
        ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 1.8, 0, 7); ctx.fill();
        p.y += 1.2 * p.v; p.x += Math.sin(p.y / 40 + p.r) * .6;
      } else {
        ctx.fillStyle = `rgba(255,255,230,${0.4 + 0.5 * Math.abs(Math.sin(Date.now() / 1200 + p.x))})`; ctx.fillRect(p.x, p.y, p.r, p.r);
      }
      if (p.y > cv.height) { p.y = -10; p.x = Math.random() * cv.width; }
      if (p.x < 0) p.x = cv.width;
    }
    raf = requestAnimationFrame(frame);
  })();
}

$("unit").textContent = unit === "c" ? "°C" : "°F";
if (current) load(current.q); else setStatus("Search for a city or use your location to see the weather.");
