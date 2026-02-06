import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { all, get, run, transaction, getInventoryBalance, initDb } from './db.js';
import { buildStockReport, buildMovementsReport, buildConsumptionReport } from './reports.js';
import { parse } from 'csv-parse/sync';

const app = express();
const port = process.env.PORT ? Number(process.env.PORT) : 3001;
const jwtSecret = process.env.JWT_SECRET || 'ecocut-dev-secret';

app.use(cors());
app.use(express.json({ limit: '2mb' }));

const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
const upload = multer({ dest: uploadsDir });

const authSchema = z.object({ username: z.string().min(1), password: z.string().min(1) });

function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) {
    return res.status(401).json({ message: 'Unauthorized' });
  }
  try {
    const payload = jwt.verify(token, jwtSecret) as { username: string; role: string };
    (req as any).user = payload;
    return next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid token' });
  }
}

app.post('/api/auth/login', async (req, res) => {
  const parsed = authSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }
  const { username, password } = parsed.data;
  const user = await get<{ id: number; username: string; passwordHash: string; role: string }>(
    'SELECT id, username, passwordHash, role FROM users WHERE username = ?',
    [username]
  );
  if (!user || user.passwordHash !== password) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }
  const token = jwt.sign({ username: user.username, role: user.role }, jwtSecret, { expiresIn: '8h' });
  return res.json({ token, role: user.role });
});

app.get('/api/settings', requireAuth, async (_req, res) => {
  const settings = await get('SELECT blockNegativeStock FROM app_settings WHERE id = 1');
  res.json(settings);
});

app.put('/api/settings', requireAuth, async (req, res) => {
  const parsed = z.object({ blockNegativeStock: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }
  await run('UPDATE app_settings SET blockNegativeStock = ? WHERE id = 1', [parsed.data.blockNegativeStock ? 1 : 0]);
  res.json({ ok: true });
});

app.get('/api/consumables', requireAuth, async (req, res) => {
  const search = String(req.query.search || '').toLowerCase();
  const category = String(req.query.category || '');
  const rows = await all(
    `SELECT * FROM consumables
     WHERE active = 1
     AND (? = '' OR lower(partNumber) LIKE ? OR lower(name) LIKE ? OR lower(materialApplication) LIKE ? OR lower(amperageRange) LIKE ?)
     AND (? = '' OR category = ?)
     ORDER BY partNumber`,
    [
      search,
      `%${search}%`,
      `%${search}%`,
      `%${search}%`,
      `%${search}%`,
      category,
      category
    ]
  );
  res.json(rows);
});

app.get('/api/consumables/:id', requireAuth, async (req, res) => {
  const consumable = await get('SELECT * FROM consumables WHERE id = ?', [req.params.id]);
  if (!consumable) {
    return res.status(404).json({ message: 'Not found' });
  }
  const locations = await all('SELECT * FROM stock_locations ORDER BY name');
  const balances = await Promise.all(
    locations.map(async (location: any) => ({
      location,
      balance: await getInventoryBalance(Number(req.params.id), location.id),
      thresholds: await get(
        'SELECT minQty, maxQty, reorderPoint FROM inventory_balances WHERE consumableId = ? AND locationId = ?',
        [req.params.id, location.id]
      )
    }))
  );
  const movements = await all(
    `SELECT m.*, l.name as locationName, ma.name as machineName
     FROM inventory_movements m
     LEFT JOIN stock_locations l ON l.id = m.locationId
     LEFT JOIN machines ma ON ma.id = m.machineId
     WHERE consumableId = ?
     ORDER BY createdAt DESC
     LIMIT 20`,
    [req.params.id]
  );
  res.json({ consumable, balances, movements });
});

app.post('/api/consumables', requireAuth, async (req, res) => {
  const parsed = z
    .object({
      partNumber: z.string().min(1),
      name: z.string().min(1),
      category: z.string().min(1),
      materialApplication: z.string().optional().nullable(),
      amperageRange: z.string().optional().nullable(),
      compatibleTorch: z.string().optional().nullable(),
      imageUrl: z.string().optional().nullable(),
      unit: z.string().optional().nullable(),
      notes: z.string().optional().nullable()
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }
  const payload = parsed.data;
  const result = await run(
    `INSERT INTO consumables (partNumber, name, category, materialApplication, amperageRange, compatibleTorch, imageUrl, unit, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      payload.partNumber,
      payload.name,
      payload.category,
      payload.materialApplication ?? null,
      payload.amperageRange ?? null,
      payload.compatibleTorch ?? 'HPR260XD / HPRXD',
      payload.imageUrl ?? null,
      payload.unit ?? 'UN',
      payload.notes ?? null
    ]
  );
  res.status(201).json({ id: result.lastID });
});

app.put('/api/consumables/:id', requireAuth, async (req, res) => {
  const parsed = z
    .object({
      name: z.string().min(1),
      category: z.string().min(1),
      materialApplication: z.string().optional().nullable(),
      amperageRange: z.string().optional().nullable(),
      compatibleTorch: z.string().optional().nullable(),
      imageUrl: z.string().optional().nullable(),
      unit: z.string().optional().nullable(),
      notes: z.string().optional().nullable(),
      active: z.boolean().optional()
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }
  const payload = parsed.data;
  await run(
    `UPDATE consumables
     SET name = ?, category = ?, materialApplication = ?, amperageRange = ?, compatibleTorch = ?, imageUrl = ?, unit = ?, notes = ?, active = ?
     WHERE id = ?`,
    [
      payload.name,
      payload.category,
      payload.materialApplication ?? null,
      payload.amperageRange ?? null,
      payload.compatibleTorch ?? 'HPR260XD / HPRXD',
      payload.imageUrl ?? null,
      payload.unit ?? 'UN',
      payload.notes ?? null,
      payload.active === false ? 0 : 1,
      req.params.id
    ]
  );
  res.json({ ok: true });
});

app.post('/api/consumables/:id/image', requireAuth, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Arquivo ausente' });
  }
  const localPath = path.relative(process.cwd(), req.file.path);
  await run('UPDATE consumables SET imageLocalPath = ? WHERE id = ?', [localPath, req.params.id]);
  res.json({ path: localPath });
});

app.post('/api/import/consumables', requireAuth, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Arquivo ausente' });
  }
  const content = fs.readFileSync(req.file.path, 'utf-8');
  const records = parse(content, { columns: true, skip_empty_lines: true });
  await transaction(async (db) => {
    for (const record of records) {
      if (!record.partNumber || !record.name || !record.category) {
        throw new Error('Registro inválido: partNumber, name e category são obrigatórios.');
      }
      await db.run(
        `INSERT OR REPLACE INTO consumables
         (partNumber, name, category, materialApplication, amperageRange, compatibleTorch, imageUrl, notes, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          record.partNumber,
          record.name,
          record.category,
          record.materialApplication || null,
          record.amperageRange || null,
          record.compatibleTorch || 'HPR260XD / HPRXD',
          record.imageUrl || null,
          record.notes || null,
          record.active ? Number(record.active) : 1
        ]
      );
    }
  });
  res.json({ imported: records.length, preview: records.slice(0, 5) });
});

app.post('/api/import/balances', requireAuth, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Arquivo ausente' });
  }
  const content = fs.readFileSync(req.file.path, 'utf-8');
  const records = parse(content, { columns: true, skip_empty_lines: true });
  await transaction(async (db) => {
    for (const record of records) {
      if (!record.consumableId || !record.locationId) {
        throw new Error('Registro inválido: consumableId e locationId são obrigatórios.');
      }
      await db.run(
        `INSERT OR REPLACE INTO inventory_balances (consumableId, locationId, minQty, maxQty, reorderPoint)
         VALUES (?, ?, ?, ?, ?)`,
        [
          Number(record.consumableId),
          Number(record.locationId),
          Number(record.minQty || 0),
          Number(record.maxQty || 0),
          Number(record.reorderPoint || 0)
        ]
      );
    }
  });
  res.json({ imported: records.length, preview: records.slice(0, 5) });
});

app.get('/api/locations', requireAuth, async (_req, res) => {
  const rows = await all('SELECT * FROM stock_locations ORDER BY name');
  res.json(rows);
});

app.post('/api/locations', requireAuth, async (req, res) => {
  const parsed = z.object({ name: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }
  const result = await run('INSERT INTO stock_locations (name) VALUES (?)', [parsed.data.name]);
  res.status(201).json({ id: result.lastID });
});

app.get('/api/machines', requireAuth, async (_req, res) => {
  res.json(await all('SELECT * FROM machines ORDER BY name'));
});

app.post('/api/machines', requireAuth, async (req, res) => {
  const parsed = z.object({ name: z.string().min(1), model: z.string().optional(), notes: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }
  const result = await run('INSERT INTO machines (name, model, notes) VALUES (?, ?, ?)', [
    parsed.data.name,
    parsed.data.model ?? 'HPR260XD',
    parsed.data.notes ?? null
  ]);
  res.status(201).json({ id: result.lastID });
});

app.get('/api/balances', requireAuth, async (_req, res) => {
  const consumables = await all('SELECT * FROM consumables WHERE active = 1 ORDER BY partNumber');
  const locations = await all('SELECT * FROM stock_locations ORDER BY name');
  const settings = await get('SELECT blockNegativeStock FROM app_settings WHERE id = 1');
  const data = await Promise.all(
    consumables.map(async (consumable: any) => ({
      consumable,
      locations: await Promise.all(
        locations.map(async (location: any) => ({
          location,
          balance: await getInventoryBalance(consumable.id, location.id),
          thresholds: await get(
            'SELECT minQty, maxQty, reorderPoint FROM inventory_balances WHERE consumableId = ? AND locationId = ?',
            [consumable.id, location.id]
          )
        }))
      )
    }))
  );
  res.json({ settings, data });
});

app.post('/api/balances', requireAuth, async (req, res) => {
  const parsed = z
    .object({
      consumableId: z.number(),
      locationId: z.number(),
      minQty: z.number(),
      maxQty: z.number(),
      reorderPoint: z.number()
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }
  const { consumableId, locationId, minQty, maxQty, reorderPoint } = parsed.data;
  await run(
    `INSERT INTO inventory_balances (consumableId, locationId, minQty, maxQty, reorderPoint)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(consumableId, locationId) DO UPDATE SET minQty = excluded.minQty, maxQty = excluded.maxQty, reorderPoint = excluded.reorderPoint`,
    [consumableId, locationId, minQty, maxQty, reorderPoint]
  );
  res.json({ ok: true });
});

app.post('/api/movements', requireAuth, async (req, res) => {
  const parsed = z
    .object({
      consumableId: z.number(),
      locationId: z.number(),
      type: z.enum(['IN', 'OUT', 'ADJUST']),
      qty: z.number().positive(),
      unitCost: z.number().optional().nullable(),
      reference: z.string().optional().nullable(),
      machineId: z.number().optional().nullable()
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ message: 'Invalid payload' });
  }
  const settings = (await get<{ blockNegativeStock: number }>(
    'SELECT blockNegativeStock FROM app_settings WHERE id = 1'
  )) ?? { blockNegativeStock: 1 };
  const balance = await getInventoryBalance(parsed.data.consumableId, parsed.data.locationId);
  if (settings.blockNegativeStock && parsed.data.type === 'OUT' && balance - parsed.data.qty < 0) {
    return res.status(400).json({ message: 'Saldo insuficiente' });
  }
  const createdAt = new Date().toISOString();
  await run(
    `INSERT INTO inventory_movements
     (consumableId, locationId, type, qty, unitCost, reference, machineId, createdAt, createdBy)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      parsed.data.consumableId,
      parsed.data.locationId,
      parsed.data.type,
      parsed.data.qty,
      parsed.data.unitCost ?? null,
      parsed.data.reference ?? null,
      parsed.data.machineId ?? null,
      createdAt,
      (req as any).user.username
    ]
  );
  res.status(201).json({ ok: true });
});

app.get('/api/movements', requireAuth, async (req, res) => {
  const { from, to, type, consumableId, locationId, reference } = req.query;
  const rows = await all(
    `SELECT m.*, c.partNumber, c.name as consumableName, l.name as locationName, ma.name as machineName
     FROM inventory_movements m
     LEFT JOIN consumables c ON c.id = m.consumableId
     LEFT JOIN stock_locations l ON l.id = m.locationId
     LEFT JOIN machines ma ON ma.id = m.machineId
     WHERE (? IS NULL OR date(m.createdAt) >= date(?))
       AND (? IS NULL OR date(m.createdAt) <= date(?))
       AND (? IS NULL OR m.type = ?)
       AND (? IS NULL OR m.consumableId = ?)
       AND (? IS NULL OR m.locationId = ?)
       AND (? IS NULL OR m.reference LIKE ?)
     ORDER BY m.createdAt DESC
     LIMIT 500`,
    [
      from ?? null,
      from ?? null,
      to ?? null,
      to ?? null,
      type ?? null,
      type ?? null,
      consumableId ?? null,
      consumableId ?? null,
      locationId ?? null,
      locationId ?? null,
      reference ?? null,
      reference ? `%${reference}%` : null
    ]
  );
  res.json(rows);
});

app.get('/api/reports/stock', requireAuth, async (req, res) => {
  const format = String(req.query.format || 'pdf');
  const filters = {
    category: String(req.query.category || ''),
    materialApplication: String(req.query.materialApplication || ''),
    amperageRange: String(req.query.amperageRange || '')
  };
  const report = await buildStockReport(filters, format);
  res.setHeader('Content-Type', report.contentType);
  res.setHeader('Content-Disposition', `attachment; filename=${report.filename}`);
  res.send(report.buffer);
});

app.get('/api/reports/movements', requireAuth, async (req, res) => {
  const format = String(req.query.format || 'pdf');
  const filters = {
    from: String(req.query.from || ''),
    to: String(req.query.to || ''),
    type: String(req.query.type || ''),
    locationId: String(req.query.locationId || ''),
    consumableId: String(req.query.consumableId || ''),
    reference: String(req.query.reference || '')
  };
  const report = await buildMovementsReport(filters, format);
  res.setHeader('Content-Type', report.contentType);
  res.setHeader('Content-Disposition', `attachment; filename=${report.filename}`);
  res.send(report.buffer);
});

app.get('/api/reports/consumption', requireAuth, async (req, res) => {
  const format = String(req.query.format || 'pdf');
  const filters = {
    from: String(req.query.from || ''),
    to: String(req.query.to || '')
  };
  const report = await buildConsumptionReport(filters, format);
  res.setHeader('Content-Type', report.contentType);
  res.setHeader('Content-Disposition', `attachment; filename=${report.filename}`);
  res.send(report.buffer);
});

app.use('/uploads', express.static(uploadsDir));

initDb()
  .then(() => {
    app.listen(port, () => {
      console.log(`API ready on http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error('Failed to initialize database:', error);
    process.exit(1);
  });
