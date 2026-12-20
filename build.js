// Builds dist/: copies static files and generates config.js from WEATHER_API_KEY (env var or .env)
const fs = require("fs");
let key = process.env.WEATHER_API_KEY;
if (!key && fs.existsSync(".env")) {
  const m = fs.readFileSync(".env", "utf8").match(/^WEATHER_API_KEY=(.*)$/m);
  if (m) key = m[1].trim();
}
if (!key) { console.error("WEATHER_API_KEY is not set"); process.exit(1); }
fs.rmSync("dist", { recursive: true, force: true });
fs.mkdirSync("dist");
for (const f of ["index.html", "styles.css", "app.js"]) fs.copyFileSync(f, `dist/${f}`);
fs.writeFileSync("dist/config.js", `window.WEATHER_CONFIG = { apiKey: ${JSON.stringify(key)} };\n`);
console.log("Built dist/");
