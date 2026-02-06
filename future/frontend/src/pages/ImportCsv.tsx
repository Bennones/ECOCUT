import { useState } from 'react';

export default function ImportCsv() {
  const [file, setFile] = useState<File | null>(null);
  const [type, setType] = useState<'consumables' | 'balances'>('consumables');
  const [preview, setPreview] = useState<Record<string, string>[]>([]);
  const [message, setMessage] = useState('');

  async function handleUpload() {
    if (!file) return;
    setMessage('');
    const form = new FormData();
    form.append('file', file);
    const token = localStorage.getItem('token');
    const res = await fetch(`http://localhost:3001/api/import/${type}`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      body: form
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.message || 'Erro ao importar');
      return;
    }
    setPreview(data.preview || []);
    setMessage(`Importados ${data.imported} registros.`);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Importação CSV</h2>
        <p className="text-sm text-slate-500">Use CSV para carregar a lista completa de consumíveis e níveis de estoque.</p>
      </div>
      <div className="card p-6 space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <select
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            value={type}
            onChange={(event) => setType(event.target.value as 'consumables' | 'balances')}
          >
            <option value="consumables">Consumíveis</option>
            <option value="balances">Min/Max por localização</option>
          </select>
          <input
            type="file"
            accept=".csv"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            onChange={(event) => setFile(event.target.files?.[0] || null)}
          />
          <button
            onClick={handleUpload}
            className="rounded-lg bg-brand-600 text-white text-sm font-medium"
          >
            Importar
          </button>
        </div>
        {message && <p className="text-sm text-slate-600">{message}</p>}
      </div>

      <div className="card p-6">
        <h3 className="text-lg font-semibold">Preview</h3>
        <p className="text-xs text-slate-500">Mostrando até 5 linhas do arquivo carregado.</p>
        <div className="mt-4 overflow-x-auto">
          {preview.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum preview disponível.</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-slate-500">
                  {Object.keys(preview[0]).map((key) => (
                    <th key={key} className="py-2 pr-4">{key}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.map((row, index) => (
                  <tr key={index} className="border-t border-slate-100">
                    {Object.values(row).map((value, colIndex) => (
                      <td key={colIndex} className="py-2 pr-4">{value}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="card p-6 space-y-2">
        <h3 className="text-lg font-semibold">Modelos CSV</h3>
        <p className="text-sm text-slate-500">Consumíveis: partNumber, category, name, amperageRange, materialApplication, imageUrl, notes.</p>
        <p className="text-sm text-slate-500">Min/Max: consumableId, locationId, minQty, maxQty, reorderPoint.</p>
      </div>
    </div>
  );
}
