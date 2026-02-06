# ECOCUT HPR260XD - Controle de Estoque

## Rodar sem npm (MVP zero-deps)
```bash
node server.js
```
A aplicação estará disponível em `http://localhost:3001`.

### Estrutura padrão
- `/public` UI (HTML/CSS/JS)
- `/data` persistência JSON
- `/scripts` testes/utilitários
- `/samples` CSVs de exemplo
- `/artifacts` resultados de testes

### Persistência
Os dados são salvos em `./data`:
- `data/consumables.json`
- `data/movements.json`
- `data/users.json`
- `data/settings.json`

IDs são gerados com `crypto.randomUUID()`.

### CSV (importação de consumíveis)
Endpoint: `POST /api/import/consumables` (body = texto CSV).

Formato do CSV (coluna `imagePath` opcional para apontar para uploads locais):
```
partNumber,category,name,amperageRange,materialApplication,imageUrl,imagePath,notes
220764,SHIELD,Shield,260A,Mild Steel,https://.../shield.png,/uploads/arquivo.png,Exemplo inicial
```

Exemplo pronto: `samples/consumables.csv`.

### Relatórios (CSV)
- `GET /api/reports/stock.csv`
- `GET /api/reports/movements.csv`
- `GET /api/reports/consumption.csv`

### Imagens ilustrativas
- Imagem por item via upload: `POST /api/consumables/:id/image` (multipart/form-data).
- Se não houver imagem, o front usa ícones padrão por categoria em `public/assets/categories/`.

### Smoke test (zero-deps)
```bash
node scripts/smoke-test.js
```

## Versão futura (requer npm liberado)
A versão TypeScript/React/SQLite foi movida para `future/` e **não** é o caminho padrão enquanto o npm estiver bloqueado. Quando o npm estiver disponível, entre na pasta `future/` e siga os READMEs internos.

## Limitações atuais do MVP
- Sem PDF/XLSX (CSV apenas)
- Sem SQLite (persistência em JSON local)
- Backend HTTP nativo (sem Express)

## Observações
- O estoque é calculado via movimentações (ledger).
- Saídas com saldo insuficiente são bloqueadas por padrão (configurável em `data/settings.json`).
