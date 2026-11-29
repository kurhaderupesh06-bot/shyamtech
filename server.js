require('dotenv').config();
const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const helmet = require('helmet');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const db = new sqlite3.Database(path.join(__dirname, 'shyamtechs.db'));

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '20kb' }));
app.use(express.urlencoded({ extended: false }));
app.use(session({
  name: 'shyamtechs.sid',
  secret: process.env.SESSION_SECRET || 'development-only-change-this-session-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'strict', secure: isProduction, maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public')));

function dbRun(sql, params = []) { return new Promise((resolve, reject) => db.run(sql, params, function (err) { if (err) reject(err); else resolve(this); })); }
function dbAll(sql, params = []) { return new Promise((resolve, reject) => db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows))); }

async function initializeDatabase() {
  await dbRun(`CREATE TABLE IF NOT EXISTS enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    service TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    status TEXT NOT NULL DEFAULT 'New'
  )`);
  const columns = await dbAll('PRAGMA table_info(enquiries)');
  if (!columns.some(column => column.name === 'status')) {
    await dbRun("ALTER TABLE enquiries ADD COLUMN status TEXT NOT NULL DEFAULT 'New'");
  }
}

const contactLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many submissions. Please try again in 15 minutes.' } });
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 8, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many login attempts. Please wait 15 minutes.' } });
const clean = value => typeof value === 'string' ? value.trim() : '';
const safeEqual = (a, b) => {
  const left = Buffer.from(String(a)); const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};
function requireAdmin(req, res, next) {
  if (req.session && req.session.admin === true) return next();
  return res.status(401).json({ error: 'Please sign in to access the admin dashboard.' });
}

app.post('/api/contact', contactLimiter, async (req, res) => {
  const record = {
    name: clean(req.body?.name), phone: clean(req.body?.phone), email: clean(req.body?.email),
    service: clean(req.body?.service), message: clean(req.body?.message)
  };
  if (record.name.length < 2 || record.name.length > 80) return res.status(400).json({ error: 'Please enter a valid name.' });
  if (!/^[0-9+() -]{10,18}$/.test(record.phone)) return res.status(400).json({ error: 'Please enter a valid phone number.' });
  if (record.email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(record.email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  if (record.service.length < 2 || record.service.length > 80) return res.status(400).json({ error: 'Please select a service.' });
  if (record.message.length < 10 || record.message.length > 2000) return res.status(400).json({ error: 'Message must be between 10 and 2000 characters.' });
  try {
    const result = await dbRun('INSERT INTO enquiries (name, phone, email, service, message) VALUES (?, ?, ?, ?, ?)', [record.name, record.phone, record.email, record.service, record.message]);
    return res.status(201).json({ success: true, id: result.lastID, message: 'Enquiry received successfully.' });
  } catch (err) {
    console.error('Database insert failed:', err.message);
    return res.status(500).json({ error: 'We could not save your enquiry. Please try again.' });
  }
});

app.post('/api/admin/login', loginLimiter, (req, res, next) => {
  const username = clean(req.body?.username);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const expectedUser = process.env.ADMIN_USERNAME || '';
  const expectedPassword = process.env.ADMIN_PASSWORD || '';
  if (!expectedUser || !expectedPassword || !safeEqual(username, expectedUser) || !safeEqual(password, expectedPassword)) {
    return res.status(401).json({ error: 'Incorrect username or password. Check your admin settings.' });
  }
  req.session.regenerate(err => {
    if (err) return next(err);
    req.session.admin = true;
    req.session.username = username;
    return req.session.save(saveErr => saveErr ? next(saveErr) : res.json({ success: true, username }));
  });
});

app.get('/api/admin/me', requireAdmin, (req, res) => res.json({ authenticated: true, username: req.session.username }));
app.post('/api/admin/logout', requireAdmin, (req, res) => req.session.destroy(() => res.clearCookie('shyamtechs.sid').json({ success: true })));
app.get('/api/admin/enquiries', requireAdmin, async (req, res) => {
  try { const enquiries = await dbAll('SELECT id, name, phone, email, service, message, created_at, status FROM enquiries ORDER BY id DESC'); res.json({ enquiries }); }
  catch (err) { console.error(err); res.status(500).json({ error: 'Unable to load enquiries.' }); }
});
app.patch('/api/admin/enquiries/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id); const status = clean(req.body?.status);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid enquiry ID.' });
  if (!['New', 'In Progress', 'Completed'].includes(status)) return res.status(400).json({ error: 'Invalid status.' });
  try { const result = await dbRun('UPDATE enquiries SET status = ? WHERE id = ?', [status, id]); if (!result.changes) return res.status(404).json({ error: 'Enquiry not found.' }); res.json({ success: true }); }
  catch (err) { console.error(err); res.status(500).json({ error: 'Unable to update enquiry.' }); }
});
app.delete('/api/admin/enquiries/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'Invalid enquiry ID.' });
  try { const result = await dbRun('DELETE FROM enquiries WHERE id = ?', [id]); if (!result.changes) return res.status(404).json({ error: 'Enquiry not found.' }); res.json({ success: true }); }
  catch (err) { console.error(err); res.status(500).json({ error: 'Unable to delete enquiry.' }); }
});
app.get('/api/health', (req, res) => res.json({ ok: true, service: 'Shyamtechs website' }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

initializeDatabase().then(() => app.listen(PORT, () => console.log(`Shyamtechs website running at http://localhost:${PORT}`)))
  .catch(err => { console.error('Database initialization failed:', err); process.exit(1); });
