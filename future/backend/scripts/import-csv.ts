import fs from 'fs';
import path from 'path';
import { parse } from 'csv-parse/sync';
import { transaction } from '../src/db.js';

const [,, typeArg, fileArg] = process.argv;

if (!typeArg || !fileArg) {
  console.log('Uso: npm run catalog:import -- <consumables|balances> <arquivo.csv>');
  process.exit(1);
}

const filePath = path.resolve(fileArg);
const content = fs.readFileSync(filePath, 'utf-8');
const records = parse(content, { columns: true, skip_empty_lines: true });

if (typeArg === 'consumables') {
  await transaction(async (db) => {
    for (const record of records) {
      if (!record.partNumber || !record.name || !record.category) {
        throw new Error('Registro inválido. Campos obrigatórios: partNumber, name, category');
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
  console.log(`Importados ${records.length} consumíveis.`);
  process.exit(0);
}

if (typeArg === 'balances') {
  await transaction(async (db) => {
    for (const record of records) {
      if (!record.consumableId || !record.locationId) {
        throw new Error('Registro inválido. Campos obrigatórios: consumableId, locationId');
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
  console.log(`Importados ${records.length} níveis de estoque.`);
  process.exit(0);
}

console.log('Tipo inválido. Use consumables ou balances.');
process.exit(1);
