import { all, run } from '../src/db.js';

await run('DELETE FROM users');

await run('INSERT INTO users (username, passwordHash, role, createdAt) VALUES (?, ?, ?, ?)', [
  'admin',
  'admin',
  'admin',
  new Date().toISOString()
]);

await run('INSERT INTO users (username, passwordHash, role, createdAt) VALUES (?, ?, ?, ?)', [
  'operador',
  'operador',
  'operator',
  new Date().toISOString()
]);

for (const name of ['Almoxarifado', 'Célula Plasma', 'Manutenção']) {
  await run('INSERT OR IGNORE INTO stock_locations (name) VALUES (?)', [name]);
}

await run('INSERT OR IGNORE INTO machines (name, model, notes) VALUES (?, ?, ?)', [
  'Plasma 01',
  'HPR260XD',
  'Linha principal'
]);

const consumablesSeed = [
  [
    '220764',
    'Shield',
    'SHIELD',
    'Mild Steel',
    '260A',
    'https://images.hypertherm.com/consumables/shield-illustration.png',
    'Exemplo inicial. Substitua conforme catálogo oficial.'
  ],
  [
    '220354',
    'Nozzle',
    'NOZZLE',
    'Mild Steel',
    '260A',
    'https://images.hypertherm.com/consumables/nozzle-illustration.png',
    'Exemplo inicial. Substitua conforme catálogo oficial.'
  ],
  [
    '220898',
    'Nozzle',
    'NOZZLE',
    'Stainless',
    '130A',
    'https://images.hypertherm.com/consumables/nozzle-illustration.png',
    'Exemplo inicial. Substitua conforme catálogo oficial.'
  ]
];

for (const item of consumablesSeed) {
  await run(
    `INSERT OR IGNORE INTO consumables
     (partNumber, name, category, materialApplication, amperageRange, imageUrl, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    item
  );
}

const consumables = await all<{ id: number }>('SELECT id FROM consumables');
const locations = await all<{ id: number }>('SELECT id FROM stock_locations');

for (const consumable of consumables) {
  for (const location of locations) {
    await run(
      `INSERT OR IGNORE INTO inventory_balances (consumableId, locationId, minQty, maxQty, reorderPoint)
       VALUES (?, ?, ?, ?, ?)`,
      [consumable.id, location.id, 5, 50, 10]
    );
  }
}

console.log('Seed concluído.');
