const BASE = "https://api.weatherapi.com/v1";
const KEY = (window.WEATHER_CONFIG || {}).apiKey;
const $ = id => document.getElementById(id);
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
let saved = store.get("saved", []);
let current = store.get("last", null);
let data = null, timer = null;

const setStatus = t => { $("status").textContent = t; };
const day = s => new Date(s + "T12:00:00").toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
const hr = s => new Date(s.replace(" ", "T")).toLocaleTimeString(undefined, { hour: "numeric" });

async function api(path, params) {
  if (!KEY) throw new Error("Missing API key. Copy config.example.js to config.js and add your key.");
  const url = `${BASE}/${path}?key=${KEY}&${new URLSearchParams(params)}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error?.message || "Weather service unavailable.");
  return r.json();
}

async function load(q) {
  setStatus("Loading weather…");
  try {
    data = await api("forecast.json", { q, days: 7, aqi: "yes", alerts: "yes" });
    current = { name: data.location.name, region: data.location.region, q };
    store.set("last", current);
    render();
    setStatus("");
    clearInterval(timer);
    timer = setInterval(() => load(q), 30 * 60 * 1000);
  } catch (e) {
    setStatus(data ? `${e.message} Showing last update from ${data.current.last_updated}.` : e.message);
  }
}

function render() {
  const c = data.current, d0 = data.forecast.forecastday[0];
  $("app").hidden = false;
  $("place").textContent = `${data.location.name}, ${data.location.region || data.location.country}`;
  $("updated").textContent = `Updated ${c.last_updated}`;
  $("temp").textContent = `${Math.round(c.temp_c)}°`;
  $("cond").textContent = c.condition.text;
  $("meta").textContent = `Feels like ${Math.round(c.feelslike_c)}° · High ${Math.round(d0.day.maxtemp_c)}° · Low ${Math.round(d0.day.mintemp_c)}°`;

  // alerts
  const al = (data.alerts?.alert || []);
  $("alerts").innerHTML = al.map(a => `<div class="alert"><b>${esc(a.event || a.headline)}</b>${esc(a.desc ? a.desc.slice(0, 180) : "")}</div>`).join("");

  // rain
  const hours = d0.hour;
  const wet = hours.filter(h => h.chance_of_rain >= 50);
  $("rainSummary").textContent = wet.length
    ? `Rain likely ${hr(wet[0].time)} to ${hr(wet[wet.length - 1].time)}. Chance today: ${d0.day.daily_chance_of_rain}%. Expected ${d0.day.totalprecip_mm} mm.`
    : `No rain expected. Chance today: ${d0.day.daily_chance_of_rain}%.`;
  $("rainBars").innerHTML = hours.map(h => `<div title="${hr(h.time)}: ${h.chance_of_rain}%" style="height:${Math.max(h.chance_of_rain, 3)}%"></div>`).join("");

  // hourly: next 24h
  const all = data.forecast.forecastday.flatMap(f => f.hour);
  const i = all.findIndex(h => h.time_epoch * 1000 >= Date.now() - 3600e3);
  $("hourly").innerHTML = all.slice(Math.max(i, 0), Math.max(i, 0) + 24).map(h =>
    `<div class="hour">${hr(h.time)}<b>${Math.round(h.temp_c)}°</b>${esc(h.condition.text)}<div class="rn">${h.chance_of_rain}%</div></div>`).join("");

  // daily
  const maxs = data.forecast.forecastday.map(f => f.day.maxtemp_c);
  const avg = maxs.reduce((a, b) => a + b, 0) / maxs.length;
  $("daily").innerHTML = data.forecast.forecastday.map(f => {
    const d = f.day, big = Math.abs(d.maxtemp_c - avg) > 4 || d.daily_chance_of_rain > 70;
    return `<div class="row${big ? " big" : ""}"><span>${day(f.date)}</span><span>${esc(d.condition.text)}</span><span class="rn">${d.daily_chance_of_rain}%</span><span class="hl">${Math.round(d.maxtemp_c)}° / ${Math.round(d.mintemp_c)}°</span></div>`;
  }).join("");

  // details
  const aqi = c.air_quality?.["us-epa-index"];
  const items = [
    ["Humidity", `${c.humidity}%`], ["Wind", `${Math.round(c.wind_kph)} km/h ${c.wind_dir}`],
    ["UV index", c.uv], ["Visibility", `${c.vis_km} km`],
    ["Sunrise", d0.astro.sunrise], ["Sunset", d0.astro.sunset],
    ...(aqi ? [["Air quality", ["", "Good", "Moderate", "Unhealthy for some", "Unhealthy", "Very unhealthy", "Hazardous"][aqi]]] : [])
  ];
  $("details").innerHTML = items.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(String(v))}</dd></div>`).join("");
  renderSaved();
}

function esc(s) { return s.replace(/[&<>"']/g, m => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m])); }

function renderSaved() {
  const isSaved = saved.some(s => s.q === current.q);
  $("save").textContent = isSaved ? "Remove from saved" : "Save this location";
  $("saved").innerHTML = saved.map((s, i) => `<button data-i="${i}" ${s.q === current.q ? 'aria-current="true"' : ""}>${esc(s.name)}</button>`).join("");
}
$("save").onclick = () => {
  saved = saved.some(s => s.q === current.q) ? saved.filter(s => s.q !== current.q) : [...saved, current];
  store.set("saved", saved); renderSaved();
};
$("saved").onclick = e => { const b = e.target.closest("button"); if (b) load(saved[b.dataset.i].q); };

// search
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
$("searchForm").onsubmit = e => { e.preventDefault(); const f = $("results").querySelector("li[data-q]"); if (f) f.click(); };

$("locate").onclick = () => {
  if (!navigator.geolocation) return setStatus("Location isn't available. Search for a city instead.");
  setStatus("Finding your location…");
  navigator.geolocation.getCurrentPosition(
    p => load(`${p.coords.latitude},${p.coords.longitude}`),
    () => setStatus("Location permission was denied. Search for a city instead."));
};

if (current) load(current.q); else setStatus("Search for a city or use your location to see the weather.");
