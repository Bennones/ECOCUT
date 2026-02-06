import fs from 'fs/promises';
import path from 'path';
import pdfParse from 'pdf-parse';

const references = [
  {
    name: 'Hypertherm HPR260XD consumables overview',
    url: 'https://www.hypertherm.com/resource-library/hpr260xd-consumables/'
  },
  {
    name: 'Hypertherm HPRXD systems',
    url: 'https://www.hypertherm.com/resource-library/hprxd/'
  }
];

async function downloadPdf(url: string, outputPath: string) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao baixar ${url}`);
  const arrayBuffer = await res.arrayBuffer();
  await fs.writeFile(outputPath, Buffer.from(arrayBuffer));
}

async function main() {
  const outputDir = path.join(process.cwd(), 'catalog-references');
  await fs.mkdir(outputDir, { recursive: true });

  const results: Array<{ source: string; extracted: string[] }> = [];

  for (const ref of references) {
    if (!ref.url.endsWith('.pdf')) {
      console.log(`Referência registrada (não-PDF): ${ref.name} -> ${ref.url}`);
      continue;
    }
    const fileName = ref.url.split('/').pop() || 'catalog.pdf';
    const filePath = path.join(outputDir, fileName);
    try {
      await downloadPdf(ref.url, filePath);
      const data = await pdfParse(await fs.readFile(filePath));
      const matches = Array.from(new Set((data.text.match(/\b\d{6}\b/g) || [])));
      results.push({ source: ref.url, extracted: matches });
      console.log(`Extraídos ${matches.length} códigos de ${ref.url}`);
    } catch (error) {
      console.log(`Erro ao processar ${ref.url}: ${(error as Error).message}`);
    }
  }

  if (results.length === 0) {
    console.log('Nenhum PDF processado. Use o importador CSV como fonte oficial.');
    return;
  }

  const reportPath = path.join(outputDir, 'extracted-part-numbers.json');
  await fs.writeFile(reportPath, JSON.stringify(results, null, 2));
  console.log(`Relatório salvo em ${reportPath}`);
}

main();
