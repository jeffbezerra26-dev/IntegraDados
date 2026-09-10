const express = require('express');
const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');

const app = express();
const port = process.env.PORT || 3000;
const database = new Database(path.join(__dirname, 'data', 'fluxo.sqlite'));
const sessions = new Map();

app.use(express.json({ limit: '2mb' }));
app.use(express.static(__dirname));

database.pragma('journal_mode = WAL');
database.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        data_json TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS workspaces_user_id ON workspaces(user_id);
`);

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
    const [salt, originalHash] = storedHash.split(':');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(originalHash, 'hex'));
}

function createToken() {
    return crypto.randomBytes(32).toString('hex');
}

function auth(request, response, next) {
    const token = request.headers.authorization?.replace('Bearer ', '');
    const userId = token && sessions.get(token);
    if (!userId) return response.status(401).json({ error: 'Não autenticado.' });
    request.userId = userId;
    next();
}

function publicWorkspace(row) {
    return { id: row.id, name: row.name, ...JSON.parse(row.data_json) };
}

app.post('/api/auth/register', (request, response) => {
    const { name, email, password } = request.body;
    if (!name?.trim() || !email?.trim() || !password || password.length < 6) return response.status(400).json({ error: 'Informe nome, e-mail e senha com pelo menos 6 caracteres.' });
    try {
        const result = database.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)').run(name.trim(), email.trim().toLowerCase(), hashPassword(password));
        const token = createToken();
        sessions.set(token, result.lastInsertRowid);
        response.status(201).json({ token, user: { id: result.lastInsertRowid, name: name.trim(), email: email.trim().toLowerCase() } });
    } catch (error) {
        response.status(409).json({ error: 'Este e-mail já está cadastrado.' });
    }
});

app.post('/api/auth/login', (request, response) => {
    const { email, password } = request.body;
    const user = database.prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?').get(email?.trim().toLowerCase());
    if (!user || !verifyPassword(password || '', user.password_hash)) return response.status(401).json({ error: 'E-mail ou senha inválidos.' });
    const token = createToken();
    sessions.set(token, user.id);
    response.json({ token, user: { id: user.id, name: user.name, email: user.email } });
});

app.get('/api/auth/me', auth, (request, response) => {
    const user = database.prepare('SELECT id, name, email FROM users WHERE id = ?').get(request.userId);
    response.json({ user });
});

app.post('/api/auth/logout', auth, (request, response) => {
    const token = request.headers.authorization.replace('Bearer ', '');
    sessions.delete(token);
    response.status(204).end();
});

app.get('/api/workspaces', auth, (request, response) => {
    const rows = database.prepare('SELECT id, name, data_json FROM workspaces WHERE user_id = ? ORDER BY created_at').all(request.userId);
    response.json({ workspaces: rows.map(publicWorkspace) });
});

app.post('/api/workspaces', auth, (request, response) => {
    const { name, title, fields = [], records = [] } = request.body;
    if (!name?.trim()) return response.status(400).json({ error: 'O nome do workspace é obrigatório.' });
    const id = crypto.randomUUID();
    const data = { title: title || name.trim(), fields, records };
    database.prepare('INSERT INTO workspaces (id, user_id, name, data_json) VALUES (?, ?, ?, ?)').run(id, request.userId, name.trim(), JSON.stringify(data));
    response.status(201).json({ workspace: { id, name: name.trim(), ...data } });
});

app.put('/api/workspaces/:id', auth, (request, response) => {
    const { name, title, fields, records } = request.body;
    const result = database.prepare('UPDATE workspaces SET name = COALESCE(?, name), data_json = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?').run(name?.trim() || null, JSON.stringify({ title, fields, records }), request.params.id, request.userId);
    if (!result.changes) return response.status(404).json({ error: 'Workspace não encontrado.' });
    response.json({ ok: true });
});

app.delete('/api/workspaces/:id', auth, (request, response) => {
    const result = database.prepare('DELETE FROM workspaces WHERE id = ? AND user_id = ?').run(request.params.id, request.userId);
    if (!result.changes) return response.status(404).json({ error: 'Workspace não encontrado.' });
    response.status(204).end();
});

app.get('*', (request, response) => response.sendFile(path.join(__dirname, 'index.html')));
app.listen(port, () => console.log(`Integra Dados disponível em http://localhost:${port}`));
