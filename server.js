const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const {
  validatePayload,
  sendTelegramNotification,
  handleRegisterRequest,
} = require("./lib/register");

/**
 * Load key=value pairs from .env for local development.
 * On Vercel, environment variables are injected automatically into process.env.
 */
function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(__dirname, ".env"));

const PORT = Number(process.env.PORT) || 3000;

// Static assets served during local development (`npm start`).
// On Vercel, these files are served directly by Vercel's static CDN.
const STATIC_FILES = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
  "/styles.css": { file: "styles.css", type: "text/css; charset=utf-8" },
  "/script.js": { file: "script.js", type: "application/javascript; charset=utf-8" },
  "/assets/logo.jpeg": { file: "assets/logo.jpeg", type: "image/jpeg" },
};

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];

  // Delegate API requests to the same shared handler used by Vercel (api/register.js).
  if (urlPath === "/api/register") {
    return handleRegisterRequest(req, res);
  }

  if (req.method === "GET" && Object.hasOwn(STATIC_FILES, urlPath)) {
    const entry = STATIC_FILES[urlPath];
    const filePath = path.join(__dirname, entry.file);
    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Failed to load resource.");
        return;
      }
      res.writeHead(200, { "Content-Type": entry.type });
      res.end(content);
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Not found");
});

// Only start listening when run directly (`npm start` / `node server.js`).
// On Vercel the platform handles the server, so we must not call listen().
if (require.main === module) {
  server.listen(PORT, () => {
    const tgConfigured = Boolean(
      process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID
    );
    console.log(`Server listening on http://localhost:${PORT}`);
    console.log(
      `Telegram notifications: ${tgConfigured ? "configured" : "not configured (missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in .env)"}`
    );
  });
}

// FIX: Vercel requires the default export to be a function or an http.Server.
// Previously this exported a plain object, which caused:
//   "Invalid export found in module ... The default export must be a function or server."
module.exports = server;

// Backward-compatible named exports (e.g. for tests that import from server.js).
// Safe to delete once nothing requires them from here; import from ./lib/register instead.
module.exports.server = server;
module.exports.validatePayload = validatePayload;
module.exports.sendTelegramNotification = sendTelegramNotification;