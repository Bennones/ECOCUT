import http from 'http';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

const BASE_URL = process.env.SMOKE_BASE_URL || 'http://localhost:3001';
const ARTIFACTS_DIR = path.join(process.cwd(), 'artifacts');
const RESULTS_FILE = path.join(ARTIFACTS_DIR, 'smoke-results.json');

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function requestJson(method, url, body, token) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const payload = body ? JSON.stringify(body) : '';
    const options = {
      hostname: parsed.hostname,
      port: parsed.port || 80,
      path: parsed.pathname + parsed.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk.toString()));
      res.on('end', () => {
        const parsedData = data ? JSON.parse(data) : null;
        resolve({ status: res.statusCode, data: parsedData });
      });
    });

    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function requestText(method, url, token) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const options = {
      hostname: parsed.hostname,
      port: parsed.port || 80,
      path: parsed.pathname + parsed.search,
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk.toString()));
      res.on('end', () => resolve({ status: res.statusCode, data }));
    });
    req.on('error', reject);
    req.end();
  });
}

async function ensureServer() {
  try {
    await requestText('GET', `${BASE_URL}/`, null);
    return { started: false, process: null };
  } catch (error) {
    const child = spawn('node', ['server.js'], { stdio: 'inherit' });
    await new Promise((resolve) => setTimeout(resolve, 800));
    return { started: true, process: child };
  }
}

async function main() {
  ensureDir(ARTIFACTS_DIR);

  const server = await ensureServer();
  const results = { steps: [] };

  const login = await requestJson('POST', `${BASE_URL}/api/auth/login`, { username: 'admin', password: 'admin' });
  results.steps.push({ name: 'login', status: login.status, sample: login.data });
  console.log('Login status:', login.status, login.data);

  const token = login.data?.token;

  const created = await requestJson(
    'POST',
    `${BASE_URL}/api/consumables`,
    { partNumber: `SMK-${Date.now()}`, name: 'Smoke Test', category: 'OTHER' },
    token
  );
  results.steps.push({ name: 'createConsumable', status: created.status, sample: created.data });
  console.log('Create consumable status:', created.status, created.data);

  const consumableId = created.data?.id;
  const imagePath = '/uploads/smoke-test.png';
  const imageUpdate = await requestJson(
    'PUT',
    `${BASE_URL}/api/consumables/${consumableId}`,
    { imagePath },
    token
  );
  results.steps.push({ name: 'setImagePath', status: imageUpdate.status, sample: imageUpdate.data });
  console.log('Set imagePath status:', imageUpdate.status, imageUpdate.data);

  const readBack = await requestJson('GET', `${BASE_URL}/api/consumables/${consumableId}`, null, token);
  results.steps.push({ name: 'getConsumable', status: readBack.status, sample: readBack.data?.consumable });
  console.log('Get consumable status:', readBack.status, readBack.data?.consumable);

  const entry = await requestJson(
    'POST',
    `${BASE_URL}/api/stock/movements`,
    { consumableId, locationId: 'loc-almox', type: 'IN', qty: 5, reference: 'SMOKE-IN' },
    token
  );
  results.steps.push({ name: 'movementIn', status: entry.status, sample: entry.data });
  console.log('Movement IN status:', entry.status, entry.data);

  const exit = await requestJson(
    'POST',
    `${BASE_URL}/api/stock/movements`,
    { consumableId, locationId: 'loc-almox', type: 'OUT', qty: 2, reference: 'SMOKE-OUT' },
    token
  );
  results.steps.push({ name: 'movementOut', status: exit.status, sample: exit.data });
  console.log('Movement OUT status:', exit.status, exit.data);

  const balances = await requestJson('GET', `${BASE_URL}/api/stock/balances`, null, token);
  results.steps.push({ name: 'balances', status: balances.status, sample: balances.data?.data?.[0] });
  console.log('Balances status:', balances.status, balances.data?.data?.[0]);

  const report = await requestText('GET', `${BASE_URL}/api/reports/stock.csv`, token);
  const lines = report.data.split('\n').slice(0, 5);
  results.steps.push({ name: 'stockReport', status: report.status, sample: lines });
  console.log('Report status:', report.status);
  console.log(lines.join('\n'));

  fs.writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2));
  console.log(`Resultados salvos em ${RESULTS_FILE}`);

  if (server.started && server.process) {
    server.process.kill('SIGINT');
  }
}

main().catch((error) => {
  console.error('Smoke test failed:', error);
  process.exit(1);
});
