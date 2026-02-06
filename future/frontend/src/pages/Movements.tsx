import { useEffect, useState } from 'react';
import { apiFetch, apiDownload } from '../lib/api';

const types = [
  { value: '', label: 'Todos' },
  { value: 'IN', label: 'Entrada' },
  { value: 'OUT', label: 'Saída' },
  { value: 'ADJUST', label: 'Ajuste' }
];

type Movement = {
  id: number;
  createdAt: string;
  type: string;
  partNumber: string;
  consumableName: string;
  locationName: string;
  qty: number;
  reference?: string;
  createdBy: string;
};

export default function Movements() {
  const [filters, setFilters] = useState({ from: '', to: '', type: '' });
  const [rows, setRows] = useState<Movement[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(filters as Record<string, string>);
    apiFetch<Movement[]>(`/api/movements?${params.toString()}`).then(setRows).catch(() => setRows([]));
  }, [filters]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Movimentações</h2>
          <p className="text-sm text-slate-500">Kardex completo de entradas, saídas e ajustes.</p>
        </div>
        <div className="flex gap-2">
          <button
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            onClick={() => apiDownload('/api/reports/movements?format=pdf')}
          >
            Exportar PDF
          </button>
          <button
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            onClick={() => apiDownload('/api/reports/movements?format=xlsx')}
          >
            Excel
          </button>
          <button
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            onClick={() => apiDownload('/api/reports/movements?format=csv')}
          >
            CSV
          </button>
        </div>
      </div>

      <div className="card p-5">
        <div className="grid gap-3 md:grid-cols-3">
          <input
            type="date"
            value={filters.from}
            onChange={(event) => setFilters({ ...filters, from: event.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="date"
            value={filters.to}
            onChange={(event) => setFilters({ ...filters, to: event.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <select
            value={filters.type}
            onChange={(event) => setFilters({ ...filters, type: event.target.value })}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            {types.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card p-5">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-slate-500">
                <th className="py-2">Data</th>
                <th>Tipo</th>
                <th>Código</th>
                <th>Item</th>
                <th>Local</th>
                <th>Qtd</th>
                <th>Ref</th>
                <th>Usuário</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-slate-100">
                  <td className="py-2">{new Date(row.createdAt).toLocaleString()}</td>
                  <td>{row.type}</td>
                  <td>{row.partNumber}</td>
                  <td>{row.consumableName}</td>
                  <td>{row.locationName}</td>
                  <td>{row.qty}</td>
                  <td>{row.reference || '-'}</td>
                  <td>{row.createdBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
