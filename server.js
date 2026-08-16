try { require("dotenv").config(); } catch (_) {
  // dotenv is optional at runtime; environment variables can be supplied by the host.
}

const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const DEMO_MODE = String(process.env.DEMO_MODE || "true").toLowerCase() === "true";

let twilioClient = null;
try {
  const twilio = require("twilio");
  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN) {
    twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  }
} catch (_) {}

app.disable("x-powered-by");
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      frameAncestors: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"]
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));

app.use(session({
  secret: process.env.SESSION_SECRET || "CHANGE-ME",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 20 * 60 * 1000
  }
}));

const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many OTP requests. Try again later." }
});
const verifyLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many verification attempts. Try again later." }
});

const otpStore = new Map();

function normalizePhone(value) {
  return String(value || "").replace(/[^\d+]/g, "");
}
function makeOtp() {
  return String(crypto.randomInt(100000, 1000000));
}
function sha256(s) {
  return crypto.createHash("sha256").update(s).digest("hex");
}

// ---------- OTP ----------
app.post("/api/request-otp", otpLimiter, async (req, res) => {
  const phone = normalizePhone(req.body.phone);
  if (!/^\+?[1-9]\d{7,14}$/.test(phone)) {
    return res.status(400).json({ error: "Enter a valid phone number with country code." });
  }

  const now = Date.now();
  const previous = otpStore.get(phone);
  if (previous && previous.lastSent && now - previous.lastSent < 60_000) {
    return res.status(429).json({ error: "Please wait 60 seconds before requesting another OTP." });
  }

  const otp = makeOtp();
  otpStore.set(phone, {
    hash: sha256(otp),
    expires: now + 5 * 60 * 1000,
    attempts: 0,
    lastSent: now
  });

  if (!DEMO_MODE) {
    if (!twilioClient || !process.env.TWILIO_PHONE_NUMBER) {
      return res.status(500).json({ error: "SMS service is not configured." });
    }
    await twilioClient.messages.create({
      body: `Your OTP to open "Ek Khamoshi Daastaan" is ${otp}. It expires in 5 minutes.`,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: phone
    });
  }

  req.session.verified = false;
  req.session.phone = phone;

  res.json({
    ok: true,
    message: DEMO_MODE ? "Demo OTP generated." : "OTP sent to your phone.",
    demoOtp: DEMO_MODE ? otp : undefined
  });
});

app.post("/api/verify-otp", verifyLimiter, (req, res) => {
  const phone = normalizePhone(req.body.phone);
  const otp = String(req.body.otp || "").trim();
  const record = otpStore.get(phone);

  if (!record) return res.status(400).json({ error: "Request an OTP first." });
  if (Date.now() > record.expires) {
    otpStore.delete(phone);
    return res.status(400).json({ error: "OTP expired. Request a new one." });
  }
  if (record.attempts >= 5) {
    otpStore.delete(phone);
    return res.status(429).json({ error: "Too many incorrect attempts." });
  }

  record.attempts++;
  if (sha256(otp) !== record.hash) {
    return res.status(401).json({ error: "Incorrect OTP." });
  }

  otpStore.delete(phone);

  // A short-lived server-side authorization session.
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Could not create secure session." });
    req.session.verified = true;
    req.session.phone = phone;
    req.session.createdAt = Date.now();
    req.session.save(() => res.json({ ok: true }));
  });
});

// ---------- Secure PDF streaming ----------
// IMPORTANT: book.pdf is NOT inside /public and there is NO static route to it.
// The browser can only receive it through this authenticated endpoint.
app.get("/api/book", (req, res) => {
  if (!req.session.verified) {
    return res.status(403).json({ error: "OTP verification required." });
  }

  const file = path.join(__dirname, "book.pdf");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", 'inline; filename="Ek-Khamoshi-Daastaan.pdf"');
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.sendFile(file);
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ ok: true });
  });
});

// Serve the application UI explicitly from the repository root.
// book.pdf is deliberately NOT in the public/static directory.
app.get("/", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.sendFile(path.join(__dirname, "index.html"));
});

// Keep public assets available without exposing book.pdf.
app.use("/public", express.static(path.join(__dirname, "public"), {
  index: false,
  dotfiles: "deny",
  maxAge: 0
}));

app.use((req, res) => res.status(404).json({ error: "Not found." }));

app.listen(PORT, () => {
  console.log(`Secure reader running at http://localhost:${PORT}`);
});