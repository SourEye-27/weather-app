# Weather App

MVP from the PRD: current conditions, feels-like, rain forecast, hourly, 7-day, details, alerts, location search/detection, saved locations.

Static site using WeatherAPI.com.

## Run (see below)
1. `cp config.example.js config.js` and add your key.
2. `python3 -m http.server 8000` and open http://localhost:8000

Note: the key is used client-side, so restrict it by domain in your WeatherAPI dashboard before deploying. A server-side proxy is the next step.

## Environment
Copy `.env.example` to `.env` and fill in `WEATHER_API_KEY`. Then:

```
npm start
```

This builds `dist/` (generating `config.js` from the env var) and serves it. On Vercel, set `WEATHER_API_KEY` as an environment variable; `vercel.json` handles the build.
