import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const dataDir = path.join(__dirname, 'data');
const publicDir = path.join(__dirname, 'public');
const uploadsDir = path.join(publicDir, 'uploads');

const SECRET = process.env.APP_SECRET || 'ecocut-dev-secret';
const PORT = process.env.PORT ? Number(process.env.PORT) : 3001;

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

ensureDir(dataDir);
ensureDir(uploadsDir);

function loadJson(file, defaultValue) {
  try {
    const raw = fs.readFileSync(file, 'utf-8');
    return JSON.parse(raw);
  } catch (error) {
    return defaultValue;
  }
}

function saveJsonAtomic(file, data) {
  ensureDir(path.dirname(file));
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

const paths = {
  users: path.join(dataDir, 'users.json'),
  settings: path.join(dataDir, 'settings.json'),
  consumables: path.join(dataDir, 'consumables.json'),
  movements: path.join(dataDir, 'movements.json')
};

function getData() {
  return {
    users: loadJson(paths.users, []),
    settings: loadJson(paths.settings, { blockNegativeStock: true, locations: [], machines: [] }),
    consumables: loadJson(paths.consumables, []),
    movements: loadJson(paths.movements, [])
  };
}

function saveData({ users, settings, consumables, movements }) {
  saveJsonAtomic(paths.users, users);
  saveJsonAtomic(paths.settings, settings);
  saveJsonAtomic(paths.consumables, consumables);
  saveJsonAtomic(paths.movements, movements);
}

function jsonResponse(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload)
  });
  res.end(payload);
}

function csvResponse(res, filename, content) {
  res.writeHead(200, {
    'Content-Type': 'text/csv',
    'Content-Disposition': `attachment; filename=${filename}`
  });
  res.end(content);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk.toString();
      if (body.length > 2_000_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => resolve(body));
  });
}

function parseMultipart(req, maxSize) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) {
      reject(new Error('Invalid content-type'));
      return;
    }
    const match = contentType.match(/boundary=(.+)$/);
    if (!match) {
      reject(new Error('Missing boundary'));
      return;
    }
    const boundary = `--${match[1]}`;
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxSize) {
        reject(new Error('File too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const buffer = Buffer.concat(chunks);
      const parts = buffer.toString('binary').split(boundary).slice(1, -1);
      for (const part of parts) {
        const [rawHeaders, rawBody] = part.split('\r\n\r\n');
        if (!rawHeaders || !rawBody) continue;
        const headers = rawHeaders.split('\r\n').filter(Boolean);
        const disposition = headers.find((h) => h.toLowerCase().startsWith('content-disposition')) || '';
        const nameMatch = disposition.match(/name=\"([^\"]+)\"/);
        const fileMatch = disposition.match(/filename=\"([^\"]+)\"/);
        if (nameMatch && fileMatch) {
          const filename = fileMatch[1];
          const bodyBinary = rawBody.slice(0, -2);
          return resolve({ filename, data: Buffer.from(bodyBinary, 'binary') });
        }
      }
      reject(new Error('No file found'));
    });
  });
}

function parseCsv(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n').filter(Boolean);
  if (lines.length === 0) return [];
  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = splitCsvLine(line);
    const row = {};
    headers.forEach((header, index) => {
      row[header] = values[index] ?? '';
    });
    return row;
  });
}

function splitCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function signToken(payload) {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  return `${data}.${signature}`;
}

function verifyToken(token) {
  const [data, signature] = token.split('.');
  if (!data || !signature) return null;
  const expected = crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
  if (expected !== signature) return null;
  return JSON.parse(Buffer.from(data, 'base64url').toString('utf-8'));
}

function requireAuth(req) {
  const auth = req.headers.authorization || '';
  const token = auth.replace('Bearer ', '');
  return verifyToken(token);
}

function computeBalances(consumables, movements, locations) {
  const balances = consumables.map((consumable) => {
    const byLocation = locations.map((location) => {
      const total = movements
        .filter((m) => m.consumableId === consumable.id && m.locationId === location.id)
        .reduce((sum, m) => {
          if (m.type === 'IN') return sum + m.qty;
          if (m.type === 'OUT') return sum - m.qty;
          return sum + m.qty;
        }, 0);
      const thresholds = consumable.minMaxByLocation?.[location.id] || { minQty: 0, maxQty: 0, reorderPoint: 0 };
      return { location, balance: total, thresholds };
    });
    return { consumable, locations: byLocation };
  });
  return balances;
}

function buildCsv(rows) {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(',')];
  rows.forEach((row) => {
    lines.push(headers.map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(','));
  });
  return lines.join('\n');
}

function handleCors(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return true;
  }
  return false;
}

const server = http.createServer(async (req, res) => {
  try {
    if (handleCors(req, res)) return;

    const url = new URL(req.url, `http://${req.headers.host}`);
    const { users, settings, consumables, movements } = getData();

    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      const body = await parseBody(req);
      const payload = JSON.parse(body || '{}');
      const user = users.find((u) => u.username === payload.username && u.password === payload.password);
      if (!user) return jsonResponse(res, 401, { message: 'Credenciais inválidas' });
      const token = signToken({ username: user.username, role: user.role, ts: Date.now() });
      return jsonResponse(res, 200, { token, role: user.role });
    }

    const auth = requireAuth(req);
    if (!auth) {
      if (url.pathname.startsWith('/api/')) {
        return jsonResponse(res, 401, { message: 'Unauthorized' });
      }
    }

    if (req.method === 'GET' && url.pathname === '/api/consumables') {
      const search = (url.searchParams.get('search') || '').toLowerCase();
      const category = url.searchParams.get('category') || '';
      const filtered = consumables
        .filter((c) => c.active !== false)
        .filter((c) => !category || c.category === category)
        .filter((c) => {
          if (!search) return true;
          return [c.partNumber, c.name, c.materialApplication, c.amperageRange].some((val) =>
            String(val || '').toLowerCase().includes(search)
          );
        });
      return jsonResponse(res, 200, filtered);
    }

    if (req.method === 'POST' && url.pathname === '/api/consumables') {
      const body = JSON.parse((await parseBody(req)) || '{}');
      const newItem = {
        id: crypto.randomUUID(),
        partNumber: body.partNumber,
        name: body.name,
        category: body.category,
        materialApplication: body.materialApplication || '',
        amperageRange: body.amperageRange || '',
        compatibleTorch: body.compatibleTorch || 'HPR260XD / HPRXD',
        imageUrl: body.imageUrl || '',
        imagePath: body.imagePath || '',
        imageLocalPath: '',
        unit: body.unit || 'UN',
        notes: body.notes || '',
        active: true,
        minMaxByLocation: body.minMaxByLocation || {}
      };
      consumables.push(newItem);
      saveData({ users, settings, consumables, movements });
      return jsonResponse(res, 201, newItem);
    }

    if (req.method === 'GET' && url.pathname.startsWith('/api/consumables/')) {
      const id = url.pathname.split('/').pop();
      const item = consumables.find((c) => c.id === id);
      if (!item) return jsonResponse(res, 404, { message: 'Not found' });
      const balances = computeBalances([item], movements, settings.locations)[0]?.locations || [];
      const history = movements
        .filter((m) => m.consumableId === id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 20);
      return jsonResponse(res, 200, { consumable: item, balances, movements: history });
    }

    if (req.method === 'PUT' && url.pathname.startsWith('/api/consumables/')) {
      const id = url.pathname.split('/').pop();
      const body = JSON.parse((await parseBody(req)) || '{}');
      const index = consumables.findIndex((c) => c.id === id);
      if (index < 0) return jsonResponse(res, 404, { message: 'Not found' });
      consumables[index] = { ...consumables[index], ...body };
      saveData({ users, settings, consumables, movements });
      return jsonResponse(res, 200, consumables[index]);
    }

    if (req.method === 'POST' && url.pathname.startsWith('/api/consumables/') && url.pathname.endsWith('/image')) {
      const id = url.pathname.split('/')[3];
      const item = consumables.find((c) => c.id === id);
      if (!item) return jsonResponse(res, 404, { message: 'Not found' });
      try {
        const { filename, data } = await parseMultipart(req, 2_000_000);
        const ext = path.extname(filename).toLowerCase().replace('.', '');
        const allowed = ['png', 'jpg', 'jpeg', 'webp', 'svg'];
        if (!allowed.includes(ext)) {
          return jsonResponse(res, 400, { message: 'Extensão inválida' });
        }
        const safeName = `${id}-${Date.now()}.${ext}`;
        const targetPath = path.join(uploadsDir, safeName);
        fs.writeFileSync(targetPath, data);
        item.imagePath = `/uploads/${safeName}`;
        saveData({ users, settings, consumables, movements });
        return jsonResponse(res, 200, { imagePath: item.imagePath });
      } catch (error) {
        return jsonResponse(res, 400, { message: error.message });
      }
    }

    if (req.method === 'DELETE' && url.pathname.startsWith('/api/consumables/')) {
      const id = url.pathname.split('/').pop();
      const item = consumables.find((c) => c.id === id);
      if (!item) return jsonResponse(res, 404, { message: 'Not found' });
      item.active = false;
      saveData({ users, settings, consumables, movements });
      return jsonResponse(res, 200, { ok: true });
    }

    if (req.method === 'GET' && url.pathname === '/api/stock/balances') {
      const data = computeBalances(consumables.filter((c) => c.active !== false), movements, settings.locations);
      return jsonResponse(res, 200, { settings, data });
    }

    if (req.method === 'GET' && url.pathname === '/api/stock/movements') {
      const rows = movements.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return jsonResponse(res, 200, rows);
    }

    if (req.method === 'POST' && url.pathname === '/api/stock/movements') {
      const body = JSON.parse((await parseBody(req)) || '{}');
      const balanceData = computeBalances(consumables, movements, settings.locations);
      const current = balanceData
        .find((b) => b.consumable.id === body.consumableId)?.locations
        .find((loc) => loc.location.id === body.locationId)?.balance || 0;
      if (settings.blockNegativeStock && body.type === 'OUT' && current - Number(body.qty) < 0) {
        return jsonResponse(res, 400, { message: 'Saldo insuficiente' });
      }
      const movement = {
        id: crypto.randomUUID(),
        consumableId: body.consumableId,
        locationId: body.locationId,
        type: body.type,
        qty: Number(body.qty),
        unitCost: body.unitCost || null,
        reference: body.reference || '',
        machineId: body.machineId || null,
        createdAt: new Date().toISOString(),
        createdBy: auth?.username || 'system'
      };
      movements.push(movement);
      saveData({ users, settings, consumables, movements });
      return jsonResponse(res, 201, movement);
    }

    if (req.method === 'POST' && url.pathname === '/api/import/consumables') {
      const text = await parseBody(req);
      const records = parseCsv(text);
      records.forEach((record) => {
        if (!record.partNumber || !record.name || !record.category) return;
        const existing = consumables.find((c) => c.partNumber === record.partNumber);
        const payload = {
          partNumber: record.partNumber,
          name: record.name,
          category: record.category,
          amperageRange: record.amperageRange || '',
          materialApplication: record.materialApplication || '',
          imageUrl: record.imageUrl || '',
          imagePath: record.imagePath || '',
          notes: record.notes || '',
          active: record.active ? record.active !== '0' : true
        };
        if (existing) {
          Object.assign(existing, payload);
        } else {
          consumables.push({
            id: crypto.randomUUID(),
            compatibleTorch: 'HPR260XD / HPRXD',
            imageLocalPath: '',
            unit: 'UN',
            minMaxByLocation: {},
            ...payload
          });
        }
      });
      saveData({ users, settings, consumables, movements });
      return jsonResponse(res, 200, { imported: records.length, preview: records.slice(0, 5) });
    }

    if (req.method === 'GET' && url.pathname === '/api/reports/stock.csv') {
      const data = computeBalances(consumables.filter((c) => c.active !== false), movements, settings.locations);
      const rows = data.map((item) => ({
        partNumber: item.consumable.partNumber,
        name: item.consumable.name,
        category: item.consumable.category,
        balances: item.locations.map((loc) => `${loc.location.name}: ${loc.balance}`).join(' | ')
      }));
      return csvResponse(res, 'estoque-atual.csv', buildCsv(rows));
    }

    if (req.method === 'GET' && url.pathname === '/api/reports/movements.csv') {
      const rows = movements.map((m) => ({
        createdAt: m.createdAt,
        type: m.type,
        consumableId: m.consumableId,
        locationId: m.locationId,
        qty: m.qty,
        reference: m.reference,
        createdBy: m.createdBy
      }));
      return csvResponse(res, 'movimentacoes.csv', buildCsv(rows));
    }

    if (req.method === 'GET' && url.pathname === '/api/reports/consumption.csv') {
      const consumption = {};
      movements
        .filter((m) => m.type === 'OUT')
        .forEach((m) => {
          consumption[m.consumableId] = (consumption[m.consumableId] || 0) + m.qty;
        });
      const rows = Object.entries(consumption).map(([consumableId, total]) => {
        const item = consumables.find((c) => c.id === consumableId);
        return {
          partNumber: item?.partNumber || consumableId,
          name: item?.name || '',
          totalConsumed: total
        };
      });
      return csvResponse(res, 'consumo.csv', buildCsv(rows));
    }

    if (req.method === 'GET') {
      let filePath = path.join(publicDir, url.pathname === '/' ? 'index.html' : url.pathname);
      if (!filePath.startsWith(publicDir)) {
        res.writeHead(403);
        return res.end('Forbidden');
      }
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath);
        const mime = {
          '.html': 'text/html',
          '.css': 'text/css',
          '.js': 'application/javascript'
        }[ext] || 'text/plain';
        res.writeHead(200, { 'Content-Type': mime });
        return fs.createReadStream(filePath).pipe(res);
      }
      filePath = path.join(publicDir, 'index.html');
      res.writeHead(200, { 'Content-Type': 'text/html' });
      return fs.createReadStream(filePath).pipe(res);
    }

    res.writeHead(404);
    res.end('Not found');
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: error.message }));
  }
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
