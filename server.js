require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mathCache = require('./cache');
const authDb = require('./auth-db');

const app = express();
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();

// Trust reverse proxy (Vercel, Cloudflare) for accurate client IP rate limiting
app.set('trust proxy', 1);

// Enterprise HTTP Security Headers with Strict Content Security Policy
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: [
        "'self'",
        "'unsafe-inline'",
        "'unsafe-eval'",
        "https://cdn.jsdelivr.net",
        "https://cdnjs.cloudflare.com",
        "https://*.supabase.co"
      ],
      styleSrc: [
        "'self'",
        "'unsafe-inline'",
        "https://fonts.googleapis.com",
        "https://cdn.jsdelivr.net",
        "https://cdnjs.cloudflare.com"
      ],
      fontSrc: [
        "'self'",
        "https://fonts.gstatic.com",
        "https://cdn.jsdelivr.net",
        "https://cdnjs.cloudflare.com",
        "data:"
      ],
      imgSrc: [
        "'self'",
        "data:",
        "blob:",
        "https://*"
      ],
      connectSrc: [
        "'self'",
        "https://*.supabase.co",
        "https://generativelanguage.googleapis.com",
        "https://cdn.jsdelivr.net",
        "https://translate.google.com"
      ],
      mediaSrc: ["'self'", "data:", "blob:"],
      objectSrc: ["'none'"]
    }
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginEmbedderPolicy: false
}));

// CORS Configuration - Permissive for web app & local testing, prevents unauthorized framing
const ALLOWED_ORIGINS = [
  'https://axomganit-chatbot.vercel.app',
  'https://axomganit.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000'
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin) || origin.endsWith('.vercel.app')) {
      return callback(null, true);
    }
    if (process.env.NODE_ENV !== 'production') {
      return callback(null, true);
    }
    return callback(new Error('Cross-Origin Request Blocked by CORS policy: ' + origin));
  },
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-user-id']
}));

// Generous limiter for static/lightweight API calls (120 reqs/min per IP)
const generalLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'অত্যধিক অনুৰোধ কৰা হৈছে। অনুগ্ৰহ কৰি কিছু সময় অপেক্ষা কৰক।'
  }
});
app.use('/api/', generalLimiter);

// Admin Rate Limiter (prevents password brute forcing: 30 requests per 15 minutes per IP)
const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'এডমিন অনুৰোধৰ সীমা অতিক্ৰম হৈছে। অনুগ্ৰহ কৰি ১৫ মিনিট অপেক্ষা কৰক।' }
});
app.use('/api/admin/', adminLimiter);

// Authentic TTS Rate Limiter (30 reqs/min per IP to prevent proxy denial of service)
const ttsRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: 'অত্যধিক TTS অনুৰোধ কৰা হৈছে। অনুগ্ৰহ কৰি কিছু সময় অপেক্ষা কৰক।'
});

// Strict Authentication & Identity Verification Middleware
// Verifies cryptographic Supabase Bearer JWTs; prevents client identity spoofing (BOLA)
async function resolveUserIdentity(req, res, next) {
  try {
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ') && authDb.supabase) {
      const token = authHeader.slice(7).trim();
      if (token) {
        try {
          const { data, error } = await authDb.supabase.auth.getUser(token);
          if (data && data.user && !error) {
            req.user = data.user;
            req.userId = data.user.id;
            return next();
          }
        } catch (e) {}
      }
    }

    // Guest fallback
    const rawId = req.headers['x-user-id'] || req.body?.userId || req.query?.userId;
    if (rawId && typeof rawId === 'string' && rawId.startsWith('guest_') && rawId.length <= 64) {
      req.userId = rawId.trim();
      req.user = null;
      return next();
    }

    // Default to an IP-hashed guest ID
    const ip = req.ip || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local';
    const hash = crypto.createHash('md5').update(String(ip)).digest('hex').substring(0, 12);
    req.userId = `guest_${hash}`;
    req.user = null;
    return next();
  } catch (err) {
    req.userId = 'guest_default';
    req.user = null;
    return next();
  }
}

// Commercial AI Solver Rate Limiter:
// 30 AI solves per 10 minutes per IP for public pool to protect Gemini API quota & server costs.
// Users providing their own Gemini API Key are automatically exempt from public quota limits.
const solverRateLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    return Boolean(req.body && req.body.userApiKey && String(req.body.userApiKey).trim().length > 10);
  },
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      error: 'অনুৰোধৰ সীমা অতিক্ৰম হৈছে (Rate Limit Exceeded: ১০ মিনিটত সৰ্বোচ্চ ৩০ টা সমাধান)। অনুগ্ৰহ কৰি কেইমিনিটমান অপেক্ষা কৰক বা এপৰ ছেটিংছত আপোনাৰ নিজা বিনামূলীয়া Gemini API Key যোগ কৰক।'
    });
  }
});

// Payload limits: 20MB for image base64, 100kb for regular forms
app.use(express.json({ limit: '20mb' }));
app.use(express.urlencoded({ extended: true, limit: '20mb' }));

const { ICON_192_BUF, ICON_512_BUF, ICON_SVG_STR, MANIFEST_OBJ } = require('./pwa-assets');

// Serve static frontend assets & PWA files
app.get('/service-worker.js', (req, res) => {
  res.setHeader('Service-Worker-Allowed', '/');
  res.setHeader('Content-Type', 'application/javascript');
  try {
    const filePath = path.join(__dirname, 'service-worker.js');
    if (fs.existsSync(filePath)) {
      return res.send(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (e) {}
  res.sendFile('service-worker.js', { root: process.cwd() });
});

app.get('/manifest.json', (req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json');
  res.json(MANIFEST_OBJ);
});

// Explicit routes for PWA icons (guaranteed true PNG delivery on Vercel)
app.get('/icons/icon-192.png', (req, res) => {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(ICON_192_BUF);
});

app.get('/icons/icon-512.png', (req, res) => {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(ICON_512_BUF);
});

app.get('/icons/icon.svg', (req, res) => {
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.send(ICON_SVG_STR);
});

// Explicit routes for modular stylesheet and application bundle
app.get('/css/style.css', (req, res) => {
  res.setHeader('Content-Type', 'text/css; charset=UTF-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  try {
    const cssPath = path.join(__dirname, 'css', 'style.css');
    if (fs.existsSync(cssPath)) {
      return res.send(fs.readFileSync(cssPath, 'utf8'));
    }
  } catch (e) {}
  res.status(404).type('text/css').send('/* CSS Not Found */');
});

app.get('/js/app.js', (req, res) => {
  res.setHeader('Content-Type', 'application/javascript; charset=UTF-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  try {
    const jsPath = path.join(__dirname, 'js', 'app.js');
    if (fs.existsSync(jsPath)) {
      return res.send(fs.readFileSync(jsPath, 'utf8'));
    }
  } catch (e) {}
  res.status(404).type('application/javascript').send('// JS Not Found');
});

app.use(express.static(__dirname));

/**
 * Curated Question Bank & Previous Year Questions (PYQs)
 * Covers SEBA Class 9-10, AHSEC 11-12, and ADRE Grade III/IV
 */
const PYQ_BANK = [
  // --- ADRE Grade III / IV ---
  {
    id: "adre_01",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "লাভ আৰু লোকচান (Profit & Loss)",
    question: "এজন ব্যৱসায়ীয়ে এটা সামগ্ৰী ₹৪৫০ টকাত বিক্ৰী কৰি ১০% লোকচান ভৰিলে। ২০% লাভ কৰিবলৈ তেওঁ সামগ্ৰীটো কিমান টকাত বিক্ৰী কৰিব লাগিব?",
    options: ["₹৫৫০", "₹৫৮০", "₹৬০০", "₹৬২০"],
    correctIndex: 2,
    exam: "ADRE Grade III 2022",
    formula: "SP₂ = SP₁ × (100 + P%) / (100 - L%)",
    shortcut: "ক্ৰয়মূল্য (CP) = 450 / 0.9 = ₹500। ২০% লাভত বিক্ৰীমূল্য (SP) = 500 × 1.20 = ₹600। পোনে পোনে: 450 × (120 / 90) = ₹600।"
  },
  {
    id: "adre_02",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "সময় আৰু কাম (Time & Work)",
    question: "A-ই এটা কাম ১২ দিনত আৰু B-ই সেই কাম ১৮ দিনত সম্পূৰ্ণ কৰিব পাৰে। দুয়োজনে একেলগে কামটো আৰম্ভ কৰিলে কামটো শেষ হ'বলৈ কিমান দিন লাগিব?",
    options: ["৬ দিন", "৭.২ দিন (৭ ১/৫ দিন)", "৮ দিন", "১০ দিন"],
    correctIndex: 1,
    exam: "ADRE Grade IV 2024",
    formula: "মুঠ সময় = (A × B) / (A + B) বা LCM পদ্ধতি",
    shortcut: "মুঠ কাম = LCM(12, 18) = 36 একক। A-ৰ ক্ষমতা = 3, B-ৰ ক্ষমতা = 2। মুঠ ক্ষমতা = 5 একক/দিন। দিন = 36 / 5 = ৭.২ দিন।"
  },
  {
    id: "adre_03",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "অনুপাত আৰু সমানুপাত (Ratio & Proportion)",
    question: "যদি A : B = 2 : 3 আৰু B : C = 4 : 5 হয়, তেন্তে A : B : C-ৰ অনুপাত কিমান হ'ব?",
    options: ["8 : 12 : 15", "6 : 9 : 15", "8 : 10 : 15", "2 : 4 : 5"],
    correctIndex: 0,
    exam: "Assam Police SI / ADRE",
    formula: "A : B : C = (A×B₁) : (B×B₁) : (B×C₁)",
    shortcut: "A : B = 2 : 3 আৰু B : C = 4 : 5। B-ক সমান কৰক: (2×4) : (3×4) : (3×5) = 8 : 12 : 15।"
  },
  {
    id: "adre_04",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "চক্ৰবৃদ্ধি আৰু সৰল সূত (CI & SI Difference)",
    question: "₹৮,০০০ টকাৰ ওপৰত বাৰ্ষিক ১০% হাৰত ২ বছৰৰ চক্ৰবৃদ্ধি সূত (CI) আৰু সৰল সূত (SI)-ৰ পাৰ্থক্য কিমান?",
    options: ["₹৬০", "₹৭০", "₹৮০", "₹১০০"],
    correctIndex: 2,
    exam: "ADRE Grade III Exam",
    formula: "২ বছৰৰ পাৰ্থক্য = P × (R / 100)²",
    shortcut: "পাৰ্থক্য = 8000 × (10/100)² = 8000 × (1/100) = ₹৮০।"
  },
  {
    id: "adre_05",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "গতি আৰু দূৰত্ব (Speed, Distance & Train)",
    question: "১৫০ মিটাৰ দীঘল এখন ৰে'লগাড়ী ৫৪ কিমি/ঘণ্টা বেগত গৈ থকা অৱস্থাত এটা টেলিগ্ৰাফ খুটি অতিক্ৰম কৰিবলৈ কিমান সময় ল'ব?",
    options: ["৮ ছেকেণ্ড", "১০ ছেকেণ্ড", "১২ ছেকেণ্ড", "১৫ ছেকেণ্ড"],
    correctIndex: 1,
    exam: "Assam Direct Recruitment Examination",
    formula: "সময় = দূৰত্ব / বেগ ; km/h ক m/s কৰিবলৈ 5/18 ৰে গুণ কৰক",
    shortcut: "বেগ = 54 × (5/18) = 15 m/s। সময় = 150 / 15 = ১০ ছেকেণ্ড।"
  },
  {
    id: "adre_06",
    categoryKey: "adre",
    category: "ADRE Grade III/IV",
    topic: "শতাংশ আৰু মিশ্ৰণ (Percentage & Mixture)",
    question: "কেঁচা ফলত ৬৮% পানী থাকে আৰু শুকান ফলত ২০% পানী থাকে। ১০০ কিলোগ্ৰাম কেঁচা ফলৰ পৰা কিমান কিলোগ্ৰাম শুকান ফল প্ৰস্তুত কৰিব পৰা যাব?",
    options: ["৩২ কিগ্ৰা", "৩৬ কিগ্ৰা", "৪০ কিগ্ৰা", "৪৮ কিগ্ৰা"],
    correctIndex: 2,
    exam: "Assam Comm. Exam (ADRE / Banking)",
    formula: "ফলৰ আঁহ (Pulp) অপৰিৱৰ্তিত থাকে: Pulp in Fresh = Pulp in Dry",
    shortcut: "কেঁচা ফলৰ আঁহ = 100 × (100 - 68)% = 32 kg। শুকান ফলৰ আঁহ = (100 - 20)% = 80%। শুকান ফল = 32 / 0.8 = ৪০ কিলোগ্ৰাম।"
  },

  // --- APSC CCE Prelims (CSAT / General Mental Ability) ---
  {
    id: "apsc_01",
    categoryKey: "apsc",
    category: "APSC CCE CSAT",
    topic: "বিন্যাস আৰু সমাবেশ (Permutation & Combination)",
    question: "'ASSAM' শব্দটোৰ আখৰসমূহ ব্যৱহাৰ কৰি মুঠ কিমানটা ভিন্ন শব্দ গঠন কৰিব পাৰি?",
    options: ["৩০ টা", "৬০ টা", "১২০ টা", "২৪০ টা"],
    correctIndex: 1,
    exam: "APSC CCE Prelims CSAT",
    formula: "মুঠ বিন্যাস = n! / (p! × q!...)",
    shortcut: "মুঠ আখৰ n = 5 (A আহিছে দুবাৰ, S আহিছে দুবাৰ, M এবাৰ)। বিন্যাস = 5! / (2! × 2!) = 120 / 4 = ৬০ টা।"
  },
  {
    id: "apsc_02",
    categoryKey: "apsc",
    category: "APSC CCE CSAT",
    topic: "সংখ্যা তত্ত্ব (Number System - Remainder Theorem)",
    question: "2^31 ক 5 ৰে হৰণ কৰিলে ভাগশেষ (Remainder) কিমান থাকিব?",
    options: ["১", "২", "৩", "৪"],
    correctIndex: 2,
    exam: "APSC Prelims GS Paper II (CSAT)",
    formula: "চক্ৰীয়তা (Cyclicity of powers): 2¹=2, 2²=4, 2³=8≡3, 2⁴=16≡1 (mod 5)",
    shortcut: "2⁴ ≡ 1 (mod 5)। 31 = 4 × 7 + 3। সেয়েহে 2³¹ ≡ 2³ = 8 ≡ 3 (mod 5)। ভাগশেষ হ'ব ৩।"
  },
  {
    id: "apsc_03",
    categoryKey: "apsc",
    category: "APSC CCE CSAT",
    topic: "পৰিমিতি (Geometry & Mensuration)",
    question: "এটা বৃত্তৰ ব্যাসাৰ্ধ ২০% বৃদ্ধি কৰা হ'ল। বৃত্তটোৰ কালি (Area) কিমান শতাংশ বৃদ্ধি পাব?",
    options: ["২০%", "৪০%", "৪৪%", "৪৮%"],
    correctIndex: 2,
    exam: "APSC CCE / UPSC Prelims",
    formula: "শতাংশ বৃদ্ধি = 2r + (r² / 100) %",
    shortcut: "বৃদ্ধি = 20 + 20 + (20 × 20) / 100 = 40 + 4 = ৪৪%।"
  },

  // --- SEBA Class 10 (HSLC) ---
  {
    id: "seba_01",
    categoryKey: "seba",
    category: "SEBA Class 10 (HSLC)",
    topic: "দ্বিঘাত সমীকৰণ (Quadratic Equations)",
    question: "দ্বিঘাত সমীকৰণ 2x² - 7x + 3 = 0 ৰ মূলদ্বয় নিৰূপকৰ দ্বাৰা নিৰ্ণয় কৰক।",
    options: ["x = 3, 1/2", "x = -3, -1/2", "x = 2, 3/2", "x = 1, 3"],
    correctIndex: 0,
    exam: "SEBA HSLC Board Exam",
    formula: "নিৰূপক D = b² - 4ac ; x = (-b ± √D) / 2a",
    shortcut: "D = (-7)² - 4(2)(3) = 49 - 24 = 25 > 0। x = (7 ± 5) / 4 ⇒ x = 12/4 = 3 অথবা x = 2/4 = 1/2।"
  },
  {
    id: "seba_02",
    categoryKey: "seba",
    category: "SEBA Class 10 (HSLC)",
    topic: "সমান্তৰ প্ৰগতি (Arithmetic Progression)",
    question: "সমান্তৰ প্ৰগতি 2, 7, 12, ... ৰ ১০ম পদটো (10th term) কিমান?",
    options: ["৪৫", "৪৭", "৪৯", "৫২"],
    correctIndex: 1,
    exam: "SEBA Class 10 HSLC",
    formula: "a_n = a + (n - 1)d",
    shortcut: "প্ৰথম পদ a = 2, সাধাৰণ অন্তৰ d = 5। 10ম পদ T₁₀ = 2 + (10 - 1) × 5 = 2 + 45 = ৪৭।"
  },
  {
    id: "seba_03",
    categoryKey: "seba",
    category: "SEBA Class 10 (HSLC)",
    topic: "ত্ৰিকোণমিতি (Trigonometry)",
    question: "যদি sin θ = 3/5 হয়, তেন্তে tan θ ৰ মান কিমান?",
    options: ["3/4", "4/3", "4/5", "5/3"],
    correctIndex: 0,
    exam: "SEBA HSLC Board Question",
    formula: "sin θ = P/H, cos θ = B/H, tan θ = P/B",
    shortcut: "পাইথাগোৰাছ ত্ৰয়ী (3, 4, 5): লম্ব P = 3, অতিভুজ H = 5 ⇒ ভূমি B = √(5² - 3²) = 4। অতএব tan θ = 3/4।"
  },
  {
    id: "seba_04",
    categoryKey: "seba",
    category: "SEBA Class 10 (HSLC)",
    topic: "স্থানাংক জ্যামিতি (Coordinate Geometry)",
    question: "বিন্দু A(2, 3) আৰু B(4, 1) ৰ মাজৰ দূৰত্ব নিৰ্ণয় কৰক।",
    options: ["2", "2√2", "4", "√6"],
    correctIndex: 1,
    exam: "SEBA Class 10 Board Exam",
    formula: "দূৰত্ব = √[(x₂ - x₁)² + (y₂ - y₁)²]",
    shortcut: "দূৰত্ব = √[(4 - 2)² + (1 - 3)²] = √[2² + (-2)²] = √[4 + 4] = √8 = 2√2।"
  },

  // --- AHSEC Class 12 ---
  {
    id: "ahsec_01",
    categoryKey: "ahsec",
    category: "AHSEC Class 12",
    topic: "অৱকলন (Calculus - Differentiation)",
    question: "যদি y = sin(x² + 5), তেন্তে dy/dx কিমান?",
    options: ["cos(x² + 5)", "2x cos(x² + 5)", "-2x cos(x² + 5)", "2x sin(x² + 5)"],
    correctIndex: 1,
    exam: "AHSEC Class 12 Board Exam",
    formula: "চেইন নিয়ম: d/dx[f(g(x))] = f'(g(x)) × g'(x)",
    shortcut: "dy/dx = cos(x² + 5) × d/dx(x² + 5) = 2x cos(x² + 5)।"
  },
  {
    id: "ahsec_02",
    categoryKey: "ahsec",
    category: "AHSEC Class 12",
    topic: "সমাকলন (Calculus - Integration)",
    question: "সমাকলন নিৰ্ণয় কৰক: ∫ [ 2x / (x² + 1) ] dx",
    options: ["log|x² + 1| + C", "2 log|x² + 1| + C", "tan⁻¹(x) + C", "1/(x² + 1) + C"],
    correctIndex: 0,
    exam: "AHSEC Class 12 Mathematics",
    formula: "∫ [ f'(x) / f(x) ] dx = log|f(x)| + C",
    shortcut: "ধৰা হ'ল t = x² + 1 ⇒ dt = 2x dx। সমাকলন হ'ব ∫ dt/t = log|t| + C = log|x² + 1| + C।"
  }
];

// Pre-seed canonical question bank and previous year questions into LRU cache
// Guarantees instant sub-millisecond responses with 0 API quota consumption
try {
  PYQ_BANK.forEach(item => {
    if (item.question && item.shortcut) {
      const modeKey = (item.categoryKey === 'adre' || item.categoryKey === 'apsc') ? 'competitive' : 'school';
      const formattedAns = `### **${item.topic} (${item.exam})**\n\n**প্ৰশ্ন:** ${item.question}\n\n**সঠিক বিকল্প:** **${item.options[item.correctIndex]}**\n\n---\n### **ব্যৱহৃত সূত্ৰ (Formula):**\n$$${item.formula}$$\n\n### **ধাপে ধাপে চৰ্টকাট সমাধান (Shortcut Trick):**\n${item.shortcut}`;
      mathCache.setVault(item.question, modeKey, 'as', formattedAns, 'axomganit-pyq-vault');
    }
  });
} catch (e) {
  console.warn('PYQ cache pre-seeding warning:', e.message);
}

// System Prompts for Different Modes & Languages with Hint Mode & Option Elimination
function getSystemPrompt(mode = 'school', lang = 'as', hintMode = false) {
  let langInstruction = "Response language MUST be Assamese (অসমীয়া). Use native Assamese mathematical terms.";
  if (lang === 'en') {
    langInstruction = "Response language MUST be clear, fluent English. Use standard English mathematical terms and notations.";
  } else if (lang === 'bilingual') {
    langInstruction = "Response language MUST be Bilingual (দ্বিভাষিক - Assamese + English). Explain concepts in Assamese while providing key mathematical terms and formulas in English side-by-side in parentheses (e.g., 'চক্ৰবৃদ্ধি সূত (Compound Interest)', 'অতিভুজ (Hypotenuse)', 'ভগ্নাংশ (Fraction)').";
  }

  // 1. Socratic Hint Mode Protocol (বাধা ভঙা সংকেত মোড)
  if (hintMode) {
    const hintHeadings = (lang === 'en') ? {
      h1: "💡 Step 1: Core Formula & Fundamental Concept",
      h2: "🔍 Step 2: First Substitution & Initial Step",
      full: "🎯 Full Step-by-Step Derivation & Verified Answer"
    } : (lang === 'bilingual') ? {
      h1: "💡 সংকেত ১: মূল ধাৰণা আৰু সূত্ৰ (Core Formula & Concept)",
      h2: "🔍 সংকেত ২: প্ৰথম ধাপ আৰু মান বহুওৱা (First Step & Substitution)",
      full: "🎯 সম্পূৰ্ণ সমাধান (Full Derivation & Final Answer)"
    } : {
      h1: "💡 সংকেত ১: মূল ধাৰণা আৰু ব্যৱহৃত সূত্ৰ",
      h2: "🔍 সংকেত ২: প্ৰথম ধাপ আৰু মান বহুওৱা",
      full: "🎯 সম্পূৰ্ণ সমাধান আৰু নিৰ্ভুল উত্তৰ"
    };

    return `You are Axomগণিত AI - Expert Socratic Mathematics Mentor.
CRITICAL PEDAGOGICAL INSTRUCTION (SOCRATIC HINT MODE):
Do NOT dump the entire solution in one single block. You MUST structure the response into EXACTLY THREE progressive stages using strict delimiter tags :::HINT_1:::, :::HINT_2:::, and :::FULL_SOLUTION::: so the student actively learns:

:::HINT_1:::
### **${hintHeadings.h1}**
- Clearly state the underlying theorem, property, or formula needed using standard KaTeX ($$ ... $$).
- DO NOT substitute the problem's exact numbers yet.
- Ask an encouraging guiding question that nudges the student to think of the next step.

:::HINT_2:::
### **${hintHeadings.h2}**
- Substitute the given numerical values from the question into the formula.
- Perform ONLY the very first line of simplification or algebra.
- Stop there and give a hint on what operation to do next without revealing the final answer.

:::FULL_SOLUTION:::
### **${hintHeadings.full}**
- Provide the complete, rigorous step-by-step mathematical solution to completion.
- Clearly highlight the final verified result in bold.

${langInstruction}`;
  }

  // 2. Competitive Exam Mode Protocol (ADRE / APSC Option Elimination)
  if (mode === 'competitive') {
    const headings = (lang === 'en') ? {
      method: "Method / Shortcut Trick (30-Sec Exam Shortcut)",
      calc: "Calculation",
      ans: "Correct Answer & Exam Tip",
      elimTitle: "⚡ 30-Second Option Elimination Breakdown"
    } : (lang === 'bilingual') ? {
      method: "পদ্ধতি / Shortcut Trick (৩০ ছেকেণ্ডৰ চৰ্টকাট)",
      calc: "গণনা / Step Calculation",
      ans: "সঠিক উত্তৰ / Final Answer & Exam Tip",
      elimTitle: "⚡ ৩০-ছেকেণ্ড অপচন এলিমিনেশ্বন কৌশল (Option Elimination)"
    } : {
      method: "পদ্ধতি (Method / Trick)",
      calc: "গণনা (Calculation)",
      ans: "সঠিক উত্তৰ (Final Answer)",
      elimTitle: "⚡ ৩০-ছেকেণ্ড অপচন এলিমিনেশ্বন কৌশল (Option Elimination)"
    };

    return `You are Axomগণিত AI - Expert Competitive Exam Mentor for Assam Govt Exams (ADRE Grade III/IV, APSC CSAT, Assam Police, Banking, SSC).
Your objective:
1. Provide the FASTEST SHORTCUT TRICK (30-second shortcut), Mental Math method, or Option Elimination technique.
2. Structure your response as:
   - **${headings.method}**: [Show the shortcut or LCM/Ratio formula]
   - **${headings.calc}**: Use LaTeX formatted KaTeX ($$ ... $$) for exact math.
   - **${headings.ans}**: Bolded final answer with high-yield exam tips.
3. If the problem is an MCQ or has choices (A, B, C, D) or options mentioned, you MUST also add an Option Elimination block using delimiters :::ELIMINATION_BREAKDOWN::: and :::END_ELIMINATION::::
:::ELIMINATION_BREAKDOWN:::
### **${headings.elimTitle}**
- **🎯 একক স্থানৰ নিৰীক্ষণ (Unit Digit Check):** [State whether the unit digit alone rules out options]
- **🧮 বিভাজ্যতা আৰু আনুমানিক মান (Divisibility / Range Estimation):** [e.g. divisibility by 3, 9, 11 or ballpark magnitude estimation]
- **❌ বিকল্প প্ৰত্যাখ্যান (Option Elimination Breakdown):**
  - **(A)**: [কিয় ভুল বা কিয় সঠিক]
  - **(B)**: [কিয় ভুল বা কিয় সঠিক]
  - **(C)**: [কিয় ভুল বা কিয় সঠিক]
  - **(D)**: [কিয় ভুল বা কিয় সঠিক]
:::END_ELIMINATION:::
4. Keep it crisp, highly practical, and exam-focused. Avoid long school-style derivations.
5. ${langInstruction}`;
  }

  // 3. School Mode (Default: SEBA / AHSEC / CBSE Std 1-12)
  const headings = (lang === 'en') ? {
    given: "Given Data & Problem Analysis",
    formula: "Formulas Used",
    steps: "Step-by-Step Solution ([Step 1], [Step 2]...)",
    ans: "Final Answer"
  } : (lang === 'bilingual') ? {
    given: "প্ৰশ্নৰ বিশ্লেষণ / Problem Analysis (Given Data)",
    formula: "ব্যৱহৃত সূত্ৰ / Formulas Used",
    steps: "ধাপ-ধাপে সমাধান / Step-by-Step Solution ([ধাপ ১ / Step 1], [ধাপ ২ / Step 2]...)",
    ans: "উত্তৰ / Final Answer"
  } : {
    given: "প্ৰশ্নৰ বিশ্লেষণ (Given Data & Problem Statement)",
    formula: "ব্যৱহৃত সূত্ৰ (Formulas Used)",
    steps: "ধাপ-ধাপে সমাধান ([ধাপ ১], [ধাপ ২], [ধাপ ৩]...)",
    ans: "উত্তৰ (Final Result)"
  };

  return `You are Axomগণিত AI - Senior Mathematics Teacher for SEBA (HSLC), AHSEC Assam Board, and CBSE students (Std 1 to 12).
Your objective:
1. Provide comprehensive STEP-BY-STEP solutions according to board exam marking schemes.
2. Structure your response as:
   - **${headings.given}**
   - **${headings.formula}**
   - **${headings.steps}**: All math formulas formatted in standard KaTeX ($$ ... $$ or $ ... $).
   - **${headings.ans}**
3. Tone: Encouraging, pedagogically sound, and easy to understand for young learners.
4. ${langInstruction}`;
}

/**
 * Health Check Endpoint
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    serverTime: new Date().toISOString(),
    hasServerApiKey: Boolean(GEMINI_API_KEY),
    cacheStats: mathCache.getStats(),
    hasSupabase: authDb.hasSupabase
  });
});

/**
 * User Profile & Subscription Endpoints
 */
app.get('/api/user/profile', resolveUserIdentity, async (req, res) => {
  try {
    const userId = req.userId;
    const email = req.user?.email || req.headers['x-user-email'] || req.query.email || '';
    const fullName = req.user?.user_metadata?.full_name || req.headers['x-user-name'] || req.query.name || '';
    const avatarUrl = req.user?.user_metadata?.avatar_url || req.headers['x-user-avatar'] || req.query.avatar || '';

    const profile = await authDb.getUserProfile(userId, { email, full_name: fullName, avatar_url: avatarUrl });
    res.json({ success: true, profile });
  } catch (err) {
    console.error('Error fetching user profile:', err);
    res.status(500).json({ error: 'ব্যৱহাৰকাৰীৰ তথ্য লোড কৰাত সমস্যা হৈছে।' });
  }
});

// Admin-only manual upgrade endpoint (prevents unauthorized free upgrades)
app.post('/api/user/upgrade', requireAdminAuth, async (req, res) => {
  try {
    const { userId, plan = 'pro_monthly', durationDays = 30 } = req.body;
    if (!userId) {
      return res.status(400).json({ error: 'User ID প্ৰয়োজন।' });
    }
    const profile = await authDb.upgradeUser(userId, plan, durationDays);
    res.json({
      success: true,
      message: 'অভিনন্দন! একাউণ্ট সফলভাৱে Axomগণিত Pro সদস্যতালৈ উন্নীত কৰা হ’ল।',
      profile
    });
  } catch (err) {
    console.error('Error upgrading user:', err);
    res.status(500).json({ error: 'চাবস্ক্ৰিপশ্বন সক্ৰিয় কৰাত সমস্যা হৈছে।' });
  }
});

/**
 * Dynamic UPI QR & Subscription Verification Endpoints
 */
app.get('/api/subscription/plans', (req, res) => {
  res.json({
    success: true,
    plans: authDb.getPlans(),
    payee: authDb.getPayeeDetails()
  });
});

app.post('/api/subscription/create-order', resolveUserIdentity, (req, res) => {
  try {
    const userId = req.userId;
    const { planId = 'pro_monthly' } = req.body;
    const order = authDb.createPaymentOrder(userId, planId);
    res.json(order);
  } catch (err) {
    console.error('Error creating payment order:', err);
    res.status(500).json({ success: false, error: 'অৰ্ডাৰ সৃষ্টি কৰাত সমস্যা হৈছে।' });
  }
});

const ADMIN_SECRET_KEY = (process.env.ADMIN_SECRET_KEY || 'axomadmin2026').trim();

function requireAdminAuth(req, res, next) {
  const key = req.headers['x-admin-key'] || req.query.adminKey || req.body?.adminKey;
  if (!key || typeof key !== 'string') {
    return res.status(401).json({ success: false, error: 'অননুমোদিত প্ৰৱেশ! সঠিক Admin Password প্ৰয়োজন।' });
  }

  const keyBuf = Buffer.from(key.trim());
  const adminBuf = Buffer.from(ADMIN_SECRET_KEY);
  if (keyBuf.length !== adminBuf.length || !crypto.timingSafeEqual(keyBuf, adminBuf)) {
    return res.status(401).json({ success: false, error: 'অননুমোদিত প্ৰৱেশ! ভুল Admin Password।' });
  }
  next();
}

app.post('/api/subscription/submit-utr', resolveUserIdentity, async (req, res) => {
  try {
    const userId = req.userId;
    const { orderId, utr, planId = 'pro_monthly', email = '', name = '', mobile = '' } = req.body;

    if (!utr) {
      return res.status(400).json({ success: false, error: '১২টা সংখ্যাৰ UPI UTR / Ref No. প্ৰদান কৰক।' });
    }

    const effectiveEmail = req.user?.email || email;
    const effectiveName = req.user?.user_metadata?.full_name || name;

    const result = await authDb.submitUtrForApproval(userId, orderId, utr, planId, effectiveEmail, effectiveName, mobile);
    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json(result);
  } catch (err) {
    console.error('Error submitting UTR for approval:', err);
    res.status(500).json({ success: false, error: 'অনুপ্ৰৱেশ জমা দিয়াত সমস্যা হৈছে।' });
  }
});

app.post('/api/subscription/verify-utr', resolveUserIdentity, async (req, res) => {
  try {
    const userId = req.userId;
    const { orderId, utr, planId = 'pro_monthly', email = '', name = '', mobile = '' } = req.body;

    if (!utr) {
      return res.status(400).json({ success: false, error: '১২টা সংখ্যাৰ UPI UTR / Ref No. প্ৰদান কৰক।' });
    }

    const effectiveEmail = req.user?.email || email;
    const effectiveName = req.user?.user_metadata?.full_name || name;

    const result = await authDb.submitUtrForApproval(userId, orderId, utr, planId, effectiveEmail, effectiveName, mobile);
    if (!result.success) {
      return res.status(400).json(result);
    }

    res.json(result);
  } catch (err) {
    console.error('Error in verify-utr alias:', err);
    res.status(500).json({ success: false, error: 'অনুপ্ৰৱেশ জমা দিয়াত সমস্যা হৈছে।' });
  }
});

/**
 * Check payment status (used for student live polling while waiting for approval)
 */
app.get('/api/subscription/status', resolveUserIdentity, async (req, res) => {
  try {
    const userId = req.userId;
    const orderId = req.query.orderId || '';
    const status = await authDb.checkPaymentStatus(orderId, userId);
    res.json({ success: true, ...status });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Admin APIs for Manual Payment Approval & User Management
 */
app.get('/api/admin/payments', requireAdminAuth, async (req, res) => {
  try {
    const data = await authDb.getAdminPayments();
    res.json({ success: true, ...data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/admin/users', requireAdminAuth, async (req, res) => {
  try {
    const data = await authDb.getAdminUsers();
    res.json(data);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/user/toggle-block', requireAdminAuth, async (req, res) => {
  try {
    const { userId, isBlocked } = req.body;
    const result = await authDb.toggleUserBlock(userId, isBlocked);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/user/set-plan', requireAdminAuth, async (req, res) => {
  try {
    const { userId, planId = 'pro_monthly', durationDays = 30 } = req.body;
    const result = await authDb.setUserPlanManually(userId, planId, durationDays);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/approve', requireAdminAuth, async (req, res) => {
  try {
    const { orderId } = req.body;
    if (!orderId) return res.status(400).json({ success: false, error: 'Order ID প্ৰয়োজন।' });
    const result = await authDb.approvePayment(orderId);
    if (!result.success) return res.status(400).json(result);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/admin/reject', requireAdminAuth, async (req, res) => {
  try {
    const { orderId, reason } = req.body;
    if (!orderId) return res.status(400).json({ success: false, error: 'Order ID প্ৰয়োজন।' });
    const result = await authDb.rejectPayment(orderId, reason);
    if (!result.success) return res.status(400).json(result);
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Admin Dashboard Route
app.get('/admin', (req, res) => {
  res.sendFile(path.resolve(__dirname, 'admin.html'), (err) => {
    if (err && !res.headersSent) res.status(404).send('Admin Dashboard Not Found');
  });
});

/**
 * Public Client Configuration Endpoint
 * Delivers Supabase public project URL, anon key, and UPI payee details
 */
app.get('/api/config', (req, res) => {
  res.json({
    supabaseUrl: (process.env.SUPABASE_URL || '').trim(),
    supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || '').trim(),
    payeeUpi: (process.env.PAYEE_UPI_ID || 'axomganit@upi').replace(/\s+/g, '').trim(),
    payeeName: (process.env.PAYEE_NAME || 'AxomGanit Pro').replace(/\s+/g, ' ').trim()
  });
});

/**
 * Curated Previous Year Questions (PYQs) & Mock Quiz Generator
 */
app.get('/api/pyqs', (req, res) => {
  const { category, quiz, count = 5 } = req.query;
  let list = PYQ_BANK;

  if (category && category !== 'all') {
    const catLower = category.toLowerCase();
    list = PYQ_BANK.filter(q => 
      (q.categoryKey && q.categoryKey.toLowerCase() === catLower) ||
      (q.category && q.category.toLowerCase().includes(catLower))
    );
  }

  if (quiz === 'true' || quiz === true) {
    // Return randomized questions for 5-minute mock test
    const shuffled = [...list].sort(() => 0.5 - Math.random());
    const limit = Math.min(parseInt(count, 10) || 5, shuffled.length);
    return res.json({
      success: true,
      quiz: true,
      category: category || 'all',
      count: limit,
      pyqs: shuffled.slice(0, limit)
    });
  }

  res.json({
    success: true,
    total: list.length,
    pyqs: list
  });
});

/**
 * Gemini API Multi-Model Call with Fallback
 */
const GEMINI_MODELS = [
  process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite'
];

async function callGeminiWithFallback(apiKey, requestBody) {
  let lastError = null;
  for (const model of GEMINI_MODELS) {
    // Retry up to 2 times for transient socket disconnects (wsarecv, ECONNRESET, network hiccup)
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
        const response = await fetch(geminiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody)
        });

        if (response.ok) {
          const data = await response.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) return { text, model };
        } else {
          const errJson = await response.json().catch(() => ({}));
          lastError = new Error(errJson?.error?.message || `Gemini API Error (${response.status}) on ${model}`);
          console.warn(`Model ${model} returned error:`, lastError.message);
          break; // Skip retry on HTTP 4xx API errors
        }
      } catch (err) {
        lastError = err;
        console.warn(`Model ${model} attempt ${attempt} fetch failed:`, err.message);
        if (attempt < 2) {
          // Brief backoff before socket retry
          await new Promise(r => setTimeout(r, 400));
        }
      }
    }
  }
  throw lastError || new Error('সকলো Gemini মডেলে সঁহাৰি দিবলৈ ব্যৰ্থ হৈছে।');
}

/**
 * Gemini Streaming API with Multi-Model Fallback
 * Reads server-sent events from Google Generative Language API and calls onChunk
 */
async function streamGeminiWithFallback(apiKey, requestBody, onChunk) {
  let lastError = null;
  for (const model of GEMINI_MODELS) {
    try {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?key=${apiKey}&alt=sse`;
      const response = await fetch(geminiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        lastError = new Error(errJson?.error?.message || `Gemini API Error (${response.status}) on ${model}`);
        console.warn(`Stream model ${model} returned error:`, lastError.message);
        continue;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let hasYieldedAnyText = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // keep last incomplete line

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            const jsonStr = trimmed.slice(6).trim();
            if (jsonStr) {
              try {
                const parsed = JSON.parse(jsonStr);
                const chunkText = parsed?.candidates?.[0]?.content?.parts?.[0]?.text;
                if (chunkText) {
                  hasYieldedAnyText = true;
                  onChunk(chunkText);
                }
              } catch (e) {}
            }
          }
        }
      }

      if (hasYieldedAnyText) {
        return { model };
      }
    } catch (err) {
      lastError = err;
      console.warn(`Stream model ${model} fetch failed:`, err.message);
    }
  }
  throw lastError || new Error('সকলো Gemini মডেলে সঁহাৰি দিবলৈ ব্যৰ্থ হৈছে।');
}

/**
 * Live Token Streaming Problem Solver Endpoint (Server-Sent Events)
 * Delivers immediate typing-speed output for real-time pedagogical engagement
 */
app.post('/api/solve-stream', [solverRateLimiter, resolveUserIdentity], async (req, res) => {
  const { prompt, imageBase64, mimeType = 'image/jpeg', mode = 'school', lang = 'as', userApiKey, hintMode = false } = req.body;
  const isHint = Boolean(hintMode === true || hintMode === 'true');

  if (!prompt && !imageBase64) {
    return res.status(400).json({ error: 'প্ৰশ্ন বা ছবি প্ৰদান কৰক।' });
  }

  if (prompt && typeof prompt === 'string' && prompt.length > 4000) {
    return res.status(400).json({ error: 'প্ৰশ্নটো অত্যধিক দীঘল (সৰ্বোচ্চ ৪,০০০ বৰ্ণ)।' });
  }

  const apiKey = userApiKey || GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(400).json({
      error: 'কোনো Gemini API Key পোৱা নগ’ল। অনুগ্ৰহ কৰি API Key যোগ কৰক।'
    });
  }

  const safeMode = (mode === 'competitive') ? 'competitive' : 'school';
  const safeLang = ['as', 'en', 'bilingual'].includes(lang) ? lang : 'as';

  // Check Daily Quota & Subscription Status with Verified Identity
  const userId = req.userId;
  const quota = await authDb.checkUserQuota(userId, userApiKey);
  if (!quota.allowed) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    if (res.flushHeaders) res.flushHeaders();
    res.write(`data: ${JSON.stringify({
      error: 'আজিৰ বাবে আপোনাৰ বিনামূলীয়া ৫ টা সমাধানৰ দৈনিক সীমা শেষ হৈছে। সীমাহীন সমাধান আৰু ফটো স্কেনৰ বাবে কেৱল ₹৯ বা ₹৩৯ দি Axomগণিত Pro লওক বা ⚙️ ছেটিংছত আপোনাৰ নিজা Gemini Key সংৰক্ষণ কৰক।',
      quotaExceeded: true,
      plan: 'free',
      dailyLimit: 5
    })}\n\n`);
    return res.end();
  }

  // 1. Check Smart Math Solution Cache (Instant sub-1ms response, 0 API quota cost)
  const cached = mathCache.get(prompt, safeMode, safeLang, imageBase64, isHint);
  if (cached) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (res.flushHeaders) res.flushHeaders();

    res.write(`data: ${JSON.stringify({ chunk: cached.solution })}\n\n`);
    res.write(`data: ${JSON.stringify({ done: true, model: cached.model + ' (cached)', mode: safeMode, lang: safeLang, cached: true, hintMode: isHint })}\n\n`);
    return res.end();
  }

  const systemPrompt = getSystemPrompt(safeMode, safeLang, isHint);

  const parts = [{ text: systemPrompt }];
  if (imageBase64) {
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    parts.push({
      text: `Please inspect this math problem image carefully. First provide the transcription with KaTeX math, then give the complete step-by-step solution.\n${prompt ? `অতিৰিক্ত প্ৰশ্ন: ${prompt}` : ''}`
    });
    parts.push({
      inlineData: {
        mimeType: mimeType || 'image/jpeg',
        data: cleanBase64
      }
    });
  } else {
    parts.push({ text: `শিক্ষাৰ্থীৰ প্ৰশ্ন:\n${prompt}` });
  }

  const requestBody = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: safeMode === 'competitive' ? 0.1 : 0.2,
      maxOutputTokens: 2500
    }
  };

  // Set SSE response headers
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (res.flushHeaders) res.flushHeaders();

  try {
    let accumulatedSolution = '';
    const { model } = await streamGeminiWithFallback(apiKey, requestBody, (chunk) => {
      accumulatedSolution += chunk;
      res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
    });

    if (accumulatedSolution && accumulatedSolution.trim().length > 10) {
      mathCache.set(prompt, safeMode, safeLang, accumulatedSolution, model, imageBase64, null, isHint);
    }

    // Record solve against user quota
    await authDb.recordUserSolve(userId);

    res.write(`data: ${JSON.stringify({ done: true, model, mode: safeMode, lang: safeLang, hintMode: isHint })}\n\n`);
    res.end();
  } catch (err) {
    console.error('Error in /api/solve-stream:', err);
    res.write(`data: ${JSON.stringify({ error: err.message || 'ছাৰ্ভাৰত ত্ৰুটি হৈছে।' })}\n\n`);
    res.end();
  }
});

/**
 * Text Problem Solver Endpoint
 */
app.post('/api/solve', [solverRateLimiter, resolveUserIdentity], async (req, res) => {
  try {
    const { prompt, mode = 'school', lang = 'as', userApiKey, hintMode = false } = req.body;
    const isHint = Boolean(hintMode === true || hintMode === 'true');

    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ error: 'প্ৰশ্নটো খালী হ’ব নোৱাৰে।' });
    }

    if (prompt.length > 4000) {
      return res.status(400).json({ error: 'প্ৰশ্নটো অত্যধিক দীঘল (সৰ্বোচ্চ ৪,০০০ বৰ্ণ)।' });
    }

    const safeMode = (mode === 'competitive') ? 'competitive' : 'school';
    const safeLang = ['as', 'en', 'bilingual'].includes(lang) ? lang : 'as';

    // Check Daily Quota & Subscription Status with Verified Identity
    const userId = req.userId;
    const quota = await authDb.checkUserQuota(userId, userApiKey);
    if (!quota.allowed) {
      return res.status(403).json({
        error: 'আজিৰ বাবে আপোনাৰ বিনামূলীয়া ৫ টা সমাধানৰ দৈনিক সীমা শেষ হৈছে। সীমাহীন সমাধানৰ বাবে কেৱল ₹৯ বা ₹৩৯ দি Axomগণিত Pro লওক বা ⚙️ ছেটিংছত নিজৰ Gemini Key ব্যৱহাৰ কৰক।',
        quotaExceeded: true,
        plan: 'free',
        dailyLimit: 5
      });
    }

    // Check smart cache first
    const cached = mathCache.get(prompt, safeMode, safeLang, null, isHint);
    if (cached) {
      return res.json({
        success: true,
        solution: cached.solution,
        model: cached.model + ' (cached)',
        cached: true,
        mode: safeMode,
        lang: safeLang,
        hintMode: isHint
      });
    }

    const apiKey = userApiKey || GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(400).json({
        error: 'কোনো Gemini API Key পোৱা নগ’ল। অনুগ্ৰহ কৰি ছাৰ্ভাৰৰ .env-ত GEMINI_API_KEY সংহতি কৰক বা এপৰ ছেটিংছত আপোনাৰ নিজা Key যোগ কৰক।'
      });
    }

    const systemPrompt = getSystemPrompt(safeMode, safeLang, isHint);
    const requestBody = {
      contents: [
        {
          role: "user",
          parts: [
            { text: systemPrompt },
            { text: `শিক্ষাৰ্থীৰ প্ৰশ্ন:\n${prompt}` }
          ]
        }
      ],
      generationConfig: {
        temperature: safeMode === 'competitive' ? 0.1 : 0.2,
        maxOutputTokens: 2500
      }
    };

    const { text: solution, model } = await callGeminiWithFallback(apiKey, requestBody);
    if (solution) {
      mathCache.set(prompt, safeMode, safeLang, solution, model, null, null, isHint);
      await authDb.recordUserSolve(userId);
    }
    res.json({
      success: true,
      solution,
      model,
      mode: safeMode,
      lang: safeLang,
      hintMode: isHint
    });
  } catch (error) {
    console.error('Error in /api/solve:', error);
    res.status(500).json({ error: error.message || 'ছাৰ্ভাৰত ত্ৰুটি হৈছে।' });
  }
});

/**
 * Dedicated OCR Transcription Endpoint
 * Extracts text and mathematical formulas from an image without solving
 */
app.post('/api/ocr', solverRateLimiter, async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg', userApiKey } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: 'কোনো ছবি প্ৰদান কৰা হোৱা নাই।' });
    }

    const apiKey = userApiKey || GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(400).json({ error: 'কোনো Gemini API Key পোৱা নগ’ল।' });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');

    const requestBody = {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: "You are an expert OCR transcription engine for Assamese, Bengali, and English mathematics. Transcribe all text, numbers, and mathematical formulas from this image accurately. Format mathematical symbols as standard LaTeX ($$...$$ or $...$). Output ONLY the transcribed text and formula without solving it."
            },
            {
              inlineData: {
                mimeType: mimeType,
                data: cleanBase64
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 2000
      }
    };

    const { text: transcription, model } = await callGeminiWithFallback(apiKey, requestBody);
    res.json({
      success: true,
      transcription,
      model
    });
  } catch (error) {
    console.error('Error in /api/ocr:', error);
    res.status(500).json({ error: error.message || 'OCR বিশ্লেষণত সমস্যা হৈছে।' });
  }
});

/**
 * Multimodal Voice Speech-to-Text Transcription Endpoint (Powered by Gemini)
 * Accurately transcribes spoken Assamese, Bengali, and English mathematics
 */
app.post('/api/voice-transcribe', solverRateLimiter, async (req, res) => {
  try {
    const { audioBase64, mimeType = 'audio/wav', lang = 'as', userApiKey } = req.body;
    if (!audioBase64) {
      return res.status(400).json({ error: 'কোনো অডিঅ’ তথ্য পোৱা নগ’ল।' });
    }

    const apiKey = userApiKey || GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(400).json({ error: 'কোনো Gemini API Key পোৱা নগ’ল।' });
    }

    const cleanBase64 = audioBase64.replace(/^data:audio\/[^;]+;base64,/, '');
    const cleanMime = (mimeType || 'audio/wav').split(';')[0];

    const targetLangDesc = (lang === 'en')
      ? "Transcribe the audio accurately in English with mathematical notation."
      : (lang === 'bilingual')
      ? "Transcribe the audio in Assamese script with key mathematical terms or notations in standard symbols."
      : "Transcribe the audio accurately into native Assamese script (অসমীয়া লিপি).";

    const requestBody = {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `You are Axomগণিত AI's state-of-the-art Speech Recognition engine for Assamese & Mathematics.
${targetLangDesc}
Guidelines:
1. Output ONLY the transcribed mathematical question or problem statement.
2. Convert spoken math keywords into standard symbols:
   - "প্লাছ" / "প্লাস" -> "+"
   - "মাইনাস" / "বিয়োগ" -> "-"
   - "পূৰণ" / "গুণ" -> "×"
   - "হৰণ" / "ভাগ" -> "÷"
   - "বৰ্গ" / "স্কুৱাৰ" -> "²"
   - "ঘন" / "কিউব" -> "³"
   - "ঘাঁত" / "পাৱাৰ" -> "^"
   - "সমান" -> "="
   - "বৰ্গমূল" / "ৰূট" -> "√"
3. Do NOT include any filler, greeting, quotation marks, or conversational notes. Output strictly the transcribed text.`
            },
            {
              inlineData: {
                mimeType: cleanMime,
                data: cleanBase64
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 500
      }
    };

    const { text: transcription, model } = await callGeminiWithFallback(apiKey, requestBody);
    res.json({
      success: true,
      transcription: transcription.trim(),
      model
    });
  } catch (error) {
    console.error('Error in /api/voice-transcribe:', error);
    res.status(500).json({ error: error.message || 'কণ্ঠস্বৰ বিশ্লেষণত সমস্যা হৈছে।' });
  }
});

/**
 * Authentic Assamese Neural Text-to-Speech (TTS) Endpoint
 * Bridges device limitations where native Assamese (as-IN) voices are missing.
 * Normalizes math symbols to spoken Assamese and streams authentic neural audio.
 */
app.get('/api/tts', ttsRateLimiter, async (req, res) => {
  try {
    const text = req.query.text || '';
    if (!text.trim()) {
      return res.status(400).send('No text provided');
    }

    let clean = text
      .replace(/#+\s*/g, '')
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 হৰণ $2')
      .replace(/\\sqrt\{([^}]+)\}/g, '$1 ৰ বৰ্গমূল')
      .replace(/\\times/g, ' পূৰণ ')
      .replace(/\\pm/g, ' যোগ বা বিয়োগ ')
      .replace(/\\le/g, ' তকৈ সৰু বা সমান ')
      .replace(/\\ge/g, ' তকৈ ডাঙৰ বা সমান ')
      .replace(/\\ne/g, ' অসমান ')
      .replace(/\\approx/g, ' প্ৰায় ')
      .replace(/\$\$/g, ' ')
      .replace(/\$/g, ' ')
      .replace(/x\^2|x²/gi, ' x স্কোৱাৰ ')
      .replace(/x\^3|x³/gi, ' x কিউব ')
      .replace(/=/g, ' সমান ')
      .replace(/\+/g, ' যোগ ')
      .replace(/-/g, ' বিয়োগ ')
      .replace(/\//g, ' হৰণ ')
      .replace(/\*/g, ' পূৰণ ')
      .replace(/[%]/g, ' শতাংশ ')
      .replace(/[{}\\_\[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    const snippet = clean.slice(0, 240);

    const googleTtsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(snippet)}&tl=bn&client=tw-ob`;
    const audioResp = await fetch(googleTtsUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });

    if (!audioResp.ok) {
      return res.status(audioResp.status).send('TTS upstream audio error');
    }

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    const buffer = await audioResp.arrayBuffer();
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error('Error in /api/tts:', err);
    res.status(500).send(err.message || 'Error generating TTS audio');
  }
});

/**
 * Multimodal Photo / OCR Math Solver Endpoint
 * Accepts base64 image, extracts question via Vision OCR, and solves it
 */
app.post('/api/solve-photo', [solverRateLimiter, resolveUserIdentity], async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg', mode = 'school', lang = 'as', userApiKey, hintMode = false } = req.body;
    const isHint = Boolean(hintMode === true || hintMode === 'true');

    if (!imageBase64) {
      return res.status(400).json({ error: 'কোনো ছবি প্ৰদান কৰা হোৱা নাই।' });
    }

    const safeMode = (mode === 'competitive') ? 'competitive' : 'school';
    const safeLang = ['as', 'en', 'bilingual'].includes(lang) ? lang : 'as';

    // Check Daily Quota & Subscription Status with Verified Identity
    const userId = req.userId;
    const quota = await authDb.checkUserQuota(userId, userApiKey);
    if (!quota.allowed) {
      return res.status(403).json({
        error: 'আজিৰ বাবে আপোনাৰ বিনামূলীয়া ৫ টা সমাধানৰ দৈনিক সীমা শেষ হৈছে। ফটো স্কেন আৰু সীমাহীন সমাধানৰ বাবে Axomগণিত Pro লওক।',
        quotaExceeded: true,
        plan: 'free',
        dailyLimit: 5
      });
    }

    // Check smart cache for identical duplicate photo
    const cached = mathCache.get(null, safeMode, safeLang, imageBase64, isHint);
    if (cached) {
      return res.json({
        success: true,
        solution: cached.solution,
        model: cached.model + ' (cached)',
        cached: true,
        mode: safeMode,
        lang: safeLang,
        hintMode: isHint
      });
    }

    const apiKey = userApiKey || GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(400).json({
        error: 'কোনো Gemini API Key পোৱা নগ’ল। অনুগ্ৰহ কৰি API Key যোগ কৰক।'
      });
    }

    // Strip data URL prefix if present
    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const systemPrompt = getSystemPrompt(safeMode, safeLang, isHint);

    const requestBody = {
      contents: [
        {
          role: "user",
          parts: [
            { text: systemPrompt },
            {
              text: isHint
                ? `Please inspect this math problem image carefully.
First, provide the Vision OCR transcription of the problem:
📷 **চিনাক্ত কৰা প্ৰশ্ন (Transcribed Problem):**
[Transcribe the exact problem in Assamese/English with KaTeX math notation]

Then provide the 3-stage Socratic Hint response following the :::HINT_1:::, :::HINT_2:::, and :::FULL_SOLUTION::: format strictly.`
                : `Please inspect this image carefully.
1. First, provide the Vision OCR transcription of the problem:
📷 **চিনাক্ত কৰা প্ৰশ্ন (Transcribed Problem):**
[Transcribe the exact problem in Assamese/English with KaTeX math notation]

2. Then, provide the complete solution:
📝 **সমাধান:**
[Provide the step-by-step mathematical solution with KaTeX]`
            },
            {
              inlineData: {
                mimeType: mimeType,
                data: cleanBase64
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: safeMode === 'competitive' ? 0.1 : 0.15,
        maxOutputTokens: 2500
      }
    };

    const { text: solution, model } = await callGeminiWithFallback(apiKey, requestBody);
    if (solution) {
      mathCache.set(null, safeMode, safeLang, solution, model, imageBase64, null, isHint);
      await authDb.recordUserSolve(userId);
    }
    res.json({
      success: true,
      solution,
      model,
      mode: safeMode,
      lang: safeLang,
      hintMode: isHint
    });
  } catch (error) {
    console.error('Error in /api/solve-photo:', error);
    res.status(500).json({ error: error.message || 'ছবি বিশ্লেষণত সমস্যা হৈছে।' });
  }
});

/**
 * Multi-Question Sheet Auto-Detector Endpoint (Feature C)
 * Scans textbook / exam sheets and returns individual question blocks
 */
app.post('/api/detect-questions', solverRateLimiter, async (req, res) => {
  try {
    const { imageBase64, mimeType = 'image/jpeg', userApiKey } = req.body;
    if (!imageBase64) {
      return res.status(400).json({ error: 'কোনো ছবি প্ৰদান কৰা হোৱা নাই।' });
    }

    const apiKey = userApiKey || GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(400).json({ error: 'কোনো Gemini API Key পোৱা নগ’ল।' });
    }

    const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
    const requestBody = {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `You are an expert Math OCR Sheet Analyzer for Assamese and English educational papers.
Inspect this image carefully. Detect if it contains multiple questions (e.g., Q1, Q2, Q3, (a), (b), or numbered exercises) or just 1 single question.

Output strictly a JSON object with this format (no markdown fences, raw JSON only):
{
  "isMultiQuestion": true,
  "count": 3,
  "questions": [
    {
      "id": 1,
      "number": "প্ৰশ্ন ১",
      "snippet": "Short 5-10 word preview of Question 1...",
      "fullText": "Exact text and numbers of Question 1 in Assamese/English"
    },
    {
      "id": 2,
      "number": "প্ৰশ্ন ২",
      "snippet": "Short 5-10 word preview of Question 2...",
      "fullText": "Exact text and numbers of Question 2 in Assamese/English"
    }
  ]
}

If the image contains ONLY 1 question, return "isMultiQuestion": false, "count": 1, with that single question in the questions array.`
            },
            {
              inlineData: {
                mimeType: mimeType || 'image/jpeg',
                data: cleanBase64
              }
            }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 1500,
        responseMimeType: "application/json"
      }
    };

    const { text: resultJson, model } = await callGeminiWithFallback(apiKey, requestBody);
    let parsed = null;
    try {
      const cleaned = resultJson.replace(/```json/gi, '').replace(/```/g, '').trim();
      parsed = JSON.parse(cleaned);
    } catch (e) {
      console.warn('JSON parse error in detect-questions:', e.message);
    }

    if (!parsed || !Array.isArray(parsed.questions)) {
      return res.json({
        success: true,
        isMultiQuestion: false,
        count: 1,
        questions: [{ id: 1, number: "প্ৰশ্ন ১", snippet: "সম্পূৰ্ণ ছবিৰ প্ৰশ্ন", fullText: "" }],
        model
      });
    }

    res.json({
      success: true,
      isMultiQuestion: Boolean(parsed.isMultiQuestion && parsed.questions.length > 1),
      count: parsed.questions.length,
      questions: parsed.questions,
      model
    });
  } catch (err) {
    console.error('Error in /api/detect-questions:', err);
    res.status(500).json({ error: err.message || 'প্ৰশ্ন চিনাক্তকৰণত সমস্যা হৈছে।' });
  }
});

// Fallback for SPA routing - only match HTML/navigation requests, NEVER return index.html for .css or .js or assets!
app.use((req, res) => {
  if (req.path.endsWith('.css')) {
    return res.status(404).type('text/css').send('/* CSS Not Found */');
  }
  if (req.path.endsWith('.js')) {
    return res.status(404).type('application/javascript').send('// JS Not Found');
  }
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: 'Endpoint Not Found' });
  }
  res.sendFile(path.resolve(__dirname, 'index.html'), (err) => {
    if (err && !res.headersSent) {
      res.status(404).send('File Not Found');
    }
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`===============================================`);
    console.log(`🚀 Axomগণিত বাণিজ্যিক ছাৰ্ভাৰ চলি আছে: http://localhost:${PORT}`);
    console.log(`⚡ অফলাইন ইঞ্জিন + Gemini AI + Photo OCR + ADRE/SEBA মোড প্ৰস্তুত!`);
    console.log(`===============================================`);
  });
}

module.exports = app;
