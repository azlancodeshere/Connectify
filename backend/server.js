require('dotenv').config();

const express = require('express');
const cors = require('cors');
const zlib = require('zlib');
const connectDb = require('./db/db');

const authRoutes = require('./routes/auth');
const postRoutes = require('./routes/posts');

const app = express();
const PORT = process.env.PORT || 5000;

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing — add it to backend/.env (see .env.example)');
  process.exit(1);
}


const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/$/, ''))
  .filter(Boolean);

// Supports exact origins and simple '*' wildcards (e.g. https://*.vercel.app).
/**
 * Checks a request origin against the CLIENT_ORIGIN allow-list.
 * @param {string|undefined} origin - Origin header of the incoming request.
 * @returns {boolean} true when CORS may proceed (non-browser requests always pass).
 */
function isOriginAllowed(origin) {
  if (!origin) return true;
  const clean = origin.replace(/\/$/, '');
  return allowedOrigins.some((pattern) => {
    if (pattern === '*' || pattern === clean) return true;
    if (pattern.includes('*')) {
      const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      return new RegExp(`^${escaped}$`).test(clean);
    }
    return false;
  });
}

const corsOptions = {
  origin(origin, callback) {
    if (isOriginAllowed(origin)) return callback(null, true);
    console.warn(`CORS blocked origin: ${origin} (allowed: ${allowedOrigins.join(', ')})`);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Lightweight zero-dependency gzip compression for JSON payloads >= 1 KB.
// Wraps res.json so only large responses are compressed (saves Render bandwidth).
app.use((req, res, next) => {
  const acceptEncoding = req.headers['accept-encoding'] || '';
  if (!acceptEncoding.includes('gzip')) return next();

  const origJson = res.json.bind(res);
  res.json = (body) => {
    const payload = JSON.stringify(body);
    if (payload.length < 1024) {
      return origJson(body);
    }
    zlib.gzip(payload, (err, compressed) => {
      if (err || res.headersSent) {
        return origJson(body);
      }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', compressed.length);
      return res.end(compressed);
    });
    return res;
  };
  return next();
});


app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));


app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    message: 'Connectify API is running',
    uptime: Math.round(process.uptime()),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/posts', postRoutes);


app.use('/api', (_req, res) => {
  res.status(404).json({ success: false, message: 'API endpoint not found' });
});


app.use((err, _req, res, _next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      message: 'Payload too large — please choose an image under 4 MB',
    });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON request body',
    });
  }
  console.error('Unhandled error:', err.message);
  return res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error',
  });
});


// Startup: connect to MongoDB first, then start listening for requests.
connectDb().then(() => {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
});
