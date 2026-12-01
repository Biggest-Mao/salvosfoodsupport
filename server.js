const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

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
const USE_DB = process.env.USE_DB === "true";
const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "registrations.db");
const MAX_BODY_BYTES = 32 * 1024;

let db = null;
let findByEmailStmt = null;
let findByUsernameStmt = null;
let insertRegistrationStmt = null;

function initDatabase() {
  if (db) return;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  db = new DatabaseSync(DB_PATH);

  db.exec(`
    CREATE TABLE IF NOT EXISTS registrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      dob TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      address TEXT NOT NULL,
      school TEXT NOT NULL,
      age INTEGER NOT NULL,
      sex TEXT NOT NULL,
      username TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  const columns = db.prepare("PRAGMA table_info(registrations)").all();
  if (!columns.some((col) => col.name === "username")) {
    db.exec("ALTER TABLE registrations ADD COLUMN username TEXT NOT NULL DEFAULT ''");
  }

  findByEmailStmt = db.prepare(
    "SELECT id FROM registrations WHERE lower(email) = lower(?)"
  );

  findByUsernameStmt = db.prepare(
    "SELECT id FROM registrations WHERE lower(username) = lower(?)"
  );

  insertRegistrationStmt = db.prepare(`
    INSERT INTO registrations (
      full_name, dob, phone, email, address, school, age, sex, username, password_hash
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
}

if (USE_DB) {
  initDatabase();
}

const ALLOWED_SEX = new Set(["Digital Voucher", "Mailed to Address", "Pick up in person"]);

const STATIC_FILES = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
  "/styles.css": { file: "styles.css", type: "text/css; charset=utf-8" },
  "/script.js": { file: "script.js", type: "application/javascript; charset=utf-8" },
};

function hashPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString("hex");
    crypto.scrypt(password, salt, 64, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`${salt}:${derivedKey.toString("hex")}`);
    });
  });
}

function validatePayload(body) {
  if (!body || typeof body !== "object") {
    return { error: "Invalid request payload." };
  }

  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const dob = typeof body.dob === "string" ? body.dob.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const school = typeof body.school === "string" ? body.school.trim() : "";
  const age = Number(body.age);
  const sex = typeof body.sex === "string" ? body.sex.trim() : "";
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (fullName.length < 2) {
    return { field: "fullName", error: "Please enter your full name." };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    return { field: "dob", error: "Please select a valid date of birth." };
  }
  const dobDate = new Date(`${dob}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (Number.isNaN(dobDate.getTime()) || dobDate > today) {
    return { field: "dob", error: "Date of birth cannot be in the future." };
  }

  const cleanedPhone = phone.replace(/[\s\-().]/g, "");
  if (!/^\+?\d{7,15}$/.test(cleanedPhone)) {
    return { field: "phone", error: "Please enter a valid phone number (7 to 15 digits)." };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { field: "email", error: "Please enter a valid email address." };
  }

  if (address.length < 5) {
    return { field: "address", error: "Please enter your full address." };
  }

  if (school.length < 2) {
    return { field: "school", error: "Please enter your school name." };
  }

  if (!Number.isInteger(age) || age < 1 || age > 120) {
    return { field: "age", error: "Please enter a valid age between 1 and 120." };
  }

  if (!ALLOWED_SEX.has(sex)) {
    return { field: "sex", error: "Please select a valid option." };
  }

  if (!/^[a-zA-Z0-9._-]{3,24}$/.test(username)) {
    return {
      field: "username",
      error: "Username must be 3 to 24 characters (letters, numbers, ., _, or -).",
    };
  }

  if (password.length < 8) {
    return { field: "password", error: "Password must be at least 8 characters long." };
  }

  return {
    data: { fullName, dob, phone, email, address, school, age, sex, username, password },
  };
}

async function sendTelegramNotification({ fullName, dob, email, address, school, age, sex, username, password }) {
  // Read bot credentials loaded from .env into process.env
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    return { sent: false, reason: "Telegram credentials not configured" };
  }

  // Telegram Bot API endpoint for sending a message
  const endpoint = `https://api.telegram.org/bot${token}/sendMessage`;

  // Build the plain-text notification body
  const text = [
    "New user signup:",
    `Full Name: ${fullName}`,
    `Date of Birth: ${dob}`,
    `Email: ${email}`,
    `Address: ${address}`,
    `Reason for Voucher: ${school}`,
    `Number of Dependents: ${age}`,
    `Preferred Issuance Method: ${sex}`,
    // TODO: REMOVE BEFORE DEPLOYMENT — dev testing only (never send plaintext passwords in production)
    `Username: ${username}`,
    `Password: ${password}`,
  ].join("\n");

  // Send an HTTP POST request with a JSON body (GET requests cannot have a body)
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`Telegram API error (${response.status}): ${errText}`);
  }

  return { sent: true };
}

function getCorsHeaders(req) {
  const origin = req.headers.origin;
  if (!origin) return {};
  const isLocalOrigin =
    origin === "null" ||
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
  if (!isLocalOrigin) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const json = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(json),
    ...extraHeaders,
  });
  res.end(json);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];

    req.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Payload too large"), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error("Invalid JSON body"), { statusCode: 400 }));
      }
    });

    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS" && urlPath.startsWith("/api/")) {
    res.writeHead(204, corsHeaders);
    res.end();
    return;
  }

  if (req.method === "POST" && urlPath === "/api/register") {
    try {
      const body = await readJsonBody(req);
      const validation = validatePayload(body);
      if (validation.error) {
        return sendJson(
          res,
          400,
          {
            ok: false,
            field: validation.field,
            error: validation.error,
          },
          corsHeaders
        );
      }

      const {
        fullName,
        dob,
        phone,
        email,
        address,
        school,
        age,
        sex,
        username,
        password,
      } = validation.data;

      let recordId = null;
      let dbSaved = false;

      if (USE_DB) {
        initDatabase();
        const existingEmail = findByEmailStmt.get(email);
        if (existingEmail) {
          return sendJson(
            res,
            409,
            {
              ok: false,
              field: "email",
              error: "An account with this email already exists.",
            },
            corsHeaders
          );
        }

        const existingUsername = findByUsernameStmt.get(username);
        if (existingUsername) {
          return sendJson(
            res,
            409,
            {
              ok: false,
              field: "username",
              error: "An account with this username already exists.",
            },
            corsHeaders
          );
        }

        const passwordHash = await hashPassword(password);
        const result = insertRegistrationStmt.run(
          fullName,
          dob,
          phone,
          email,
          address,
          school,
          age,
          sex,
          username,
          passwordHash
        );
        recordId = Number(result.lastInsertRowid);
        dbSaved = true;
      }

      let telegramStatus = { sent: false };
      let notificationError = null;
      try {
        telegramStatus = await sendTelegramNotification({
          fullName,
          dob,
          email,
          address,
          school,
          age,
          sex,
          // TODO: REMOVE BEFORE DEPLOYMENT — dev testing only
          username,
          password,
        });
        if (!telegramStatus.sent && telegramStatus.reason) {
          notificationError = telegramStatus.reason;
        }
      } catch (tgErr) {
        notificationError = tgErr.message;
        console.error("Failed to send Telegram notification:", tgErr.message);
      }

      return sendJson(
        res,
        201,
        {
          ok: true,
          id: recordId,
          dbSaved,
          fullName,
          notificationSent: telegramStatus.sent,
          notificationError,
        },
        corsHeaders
      );
    } catch (err) {
      const statusCode = err.statusCode || 500;
      const message =
        statusCode === 500 ? "Internal server error." : err.message;
      if (statusCode === 500) {
        console.error("Registration error:", err);
      }
      return sendJson(res, statusCode, { ok: false, error: message }, corsHeaders);
    }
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

if (require.main === module) {
  server.listen(PORT, () => {
    const tgConfigured = Boolean(
      process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID
    );
    console.log(`Server listening on http://localhost:${PORT}`);
    console.log(
      `Database mode: ${USE_DB ? "enabled (SQLite)" : "disabled (notification test mode)"}`
    );
    console.log(
      `Telegram notifications: ${tgConfigured ? "configured" : "not configured (missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in .env)"}`
    );
    console.warn(
      "WARNING [DEV TESTING]: Plaintext username and password are included in Telegram notifications. Remove before deployment!"
    );
  });
}

module.exports = {
  server,
  getDb: () => db,
  initDatabase,
  validatePayload,
  hashPassword,
  sendTelegramNotification,
};
