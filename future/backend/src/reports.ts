import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { all, getInventoryBalance } from './db.js';

function toBuffer(doc: PDFDocument): Promise<Buffer> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.end();
  });
}

function rowsToCsv(rows: Record<string, any>[]) {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(','));
  }
  return lines.join('\n');
}

export async function buildStockReport(filters: { category: string; materialApplication: string; amperageRange: string }, format: string) {
  const consumables = await all<any>(
    `SELECT * FROM consumables WHERE active = 1
     AND (? = '' OR category = ?)
     AND (? = '' OR materialApplication LIKE ?)
     AND (? = '' OR amperageRange LIKE ?)
     ORDER BY partNumber`,
    [
      filters.category,
      filters.category,
      filters.materialApplication,
      filters.materialApplication ? `%${filters.materialApplication}%` : '',
      filters.amperageRange,
      filters.amperageRange ? `%${filters.amperageRange}%` : ''
    ]
  );
  const locations = await all<any>('SELECT * FROM stock_locations ORDER BY name');
  const rows = [];
  for (const consumable of consumables) {
    const balancesByLocation = await Promise.all(
      locations.map(async (location: any) => `${location.name}: ${await getInventoryBalance(consumable.id, location.id)}`)
    );
    rows.push({
      partNumber: consumable.partNumber,
      name: consumable.name,
      category: consumable.category,
      balances: balancesByLocation.join(' | ')
    });
  }

  if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Estoque');
    sheet.columns = [
      { header: 'Código', key: 'partNumber', width: 18 },
      { header: 'Item', key: 'name', width: 26 },
      { header: 'Categoria', key: 'category', width: 18 },
      { header: 'Saldos', key: 'balances', width: 40 }
    ];
    sheet.addRows(rows);
    return {
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: 'estoque-atual.xlsx',
      buffer: Buffer.from(await workbook.xlsx.writeBuffer())
    };
  }

  if (format === 'csv') {
    return {
      contentType: 'text/csv',
      filename: 'estoque-atual.csv',
      buffer: Buffer.from(rowsToCsv(rows))
    };
  }

  const doc = new PDFDocument({ margin: 40 });
  doc.fontSize(18).text('Relatório de Estoque Atual', { align: 'center' });
  doc.moveDown();
  rows.forEach((row) => {
    doc.fontSize(10).text(`${row.partNumber} - ${row.name} (${row.category})`);
    doc.fontSize(9).text(row.balances);
    doc.moveDown(0.5);
  });
  return {
    contentType: 'application/pdf',
    filename: 'estoque-atual.pdf',
    buffer: await toBuffer(doc)
  };
}

export async function buildMovementsReport(
  filters: { from: string; to: string; type: string; locationId: string; consumableId: string; reference: string },
  format: string
) {
  const rows = await all<any>(
    `SELECT m.createdAt, m.type, c.partNumber, c.name as consumableName, l.name as locationName, m.qty, m.reference, m.createdBy
     FROM inventory_movements m
     LEFT JOIN consumables c ON c.id = m.consumableId
     LEFT JOIN stock_locations l ON l.id = m.locationId
     WHERE (? = '' OR date(m.createdAt) >= date(?))
       AND (? = '' OR date(m.createdAt) <= date(?))
       AND (? = '' OR m.type = ?)
       AND (? = '' OR m.locationId = ?)
       AND (? = '' OR m.consumableId = ?)
       AND (? = '' OR m.reference LIKE ?)
     ORDER BY m.createdAt DESC`,
    [
      filters.from,
      filters.from,
      filters.to,
      filters.to,
      filters.type,
      filters.type,
      filters.locationId,
      filters.locationId,
      filters.consumableId,
      filters.consumableId,
      filters.reference,
      filters.reference ? `%${filters.reference}%` : ''
    ]
  );

  if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Movimentacoes');
    sheet.columns = [
      { header: 'Data', key: 'createdAt', width: 20 },
      { header: 'Tipo', key: 'type', width: 10 },
      { header: 'Código', key: 'partNumber', width: 18 },
      { header: 'Item', key: 'consumableName', width: 24 },
      { header: 'Local', key: 'locationName', width: 18 },
      { header: 'Qtd', key: 'qty', width: 10 },
      { header: 'Ref', key: 'reference', width: 16 },
      { header: 'Usuário', key: 'createdBy', width: 16 }
    ];
    sheet.addRows(rows);
    return {
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: 'movimentacoes.xlsx',
      buffer: Buffer.from(await workbook.xlsx.writeBuffer())
    };
  }

  if (format === 'csv') {
    return {
      contentType: 'text/csv',
      filename: 'movimentacoes.csv',
      buffer: Buffer.from(rowsToCsv(rows))
    };
  }

  const doc = new PDFDocument({ margin: 40 });
  doc.fontSize(18).text('Relatório de Movimentações', { align: 'center' });
  doc.moveDown();
  rows.forEach((row) => {
    doc.fontSize(9).text(`${row.createdAt} | ${row.type} | ${row.partNumber} | ${row.consumableName}`);
    doc.fontSize(8).text(`Local: ${row.locationName} | Qtd: ${row.qty} | Ref: ${row.reference || '-'} | ${row.createdBy}`);
    doc.moveDown(0.5);
  });
  return {
    contentType: 'application/pdf',
    filename: 'movimentacoes.pdf',
    buffer: await toBuffer(doc)
  };
}

export async function buildConsumptionReport(filters: { from: string; to: string }, format: string) {
  const rows = await all<any>(
    `SELECT c.partNumber, c.name as consumableName, SUM(m.qty) as totalConsumed
     FROM inventory_movements m
     LEFT JOIN consumables c ON c.id = m.consumableId
     WHERE m.type = 'OUT'
       AND (? = '' OR date(m.createdAt) >= date(?))
       AND (? = '' OR date(m.createdAt) <= date(?))
     GROUP BY m.consumableId
     ORDER BY totalConsumed DESC
     LIMIT 50`,
    [filters.from, filters.from, filters.to, filters.to]
  );

  if (format === 'xlsx') {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Consumo');
    sheet.columns = [
      { header: 'Código', key: 'partNumber', width: 18 },
      { header: 'Item', key: 'consumableName', width: 26 },
      { header: 'Total consumido', key: 'totalConsumed', width: 18 }
    ];
    sheet.addRows(rows);
    return {
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: 'consumo.xlsx',
      buffer: Buffer.from(await workbook.xlsx.writeBuffer())
    };
  }

  if (format === 'csv') {
    return {
      contentType: 'text/csv',
      filename: 'consumo.csv',
      buffer: Buffer.from(rowsToCsv(rows))
    };
  }

  const doc = new PDFDocument({ margin: 40 });
  doc.fontSize(18).text('Relatório de Consumo', { align: 'center' });
  doc.moveDown();
  rows.forEach((row) => {
    doc.fontSize(10).text(`${row.partNumber} - ${row.consumableName}`);
    doc.fontSize(9).text(`Total: ${row.totalConsumed}`);
    doc.moveDown(0.5);
  });
  return {
    contentType: 'application/pdf',
    filename: 'consumo.pdf',
    buffer: await toBuffer(doc)
  };
}
