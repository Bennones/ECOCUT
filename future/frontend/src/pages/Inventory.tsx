import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

type BalanceRow = {
  consumable: { id: number; partNumber: string; name: string; category: string };
  locations: Array<{ location: { id: number; name: string }; balance: number; thresholds?: { minQty: number; maxQty: number; reorderPoint: number } }>;
};

export default function Inventory() {
  const [rows, setRows] = useState<BalanceRow[]>([]);

  useEffect(() => {
    apiFetch<{ data: BalanceRow[] }>('/api/balances').then((data) => setRows(data.data)).catch(() => setRows([]));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Estoque por localização</h2>
        <p className="text-sm text-slate-500">Visão consolidada de saldo, mínimos e pontos de reposição.</p>
      </div>
      <div className="space-y-4">
        {rows.map((row) => (
          <div key={row.consumable.id} className="card p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">{row.consumable.category}</p>
                <h3 className="text-lg font-semibold">{row.consumable.partNumber} · {row.consumable.name}</h3>
              </div>
              <span className="badge bg-slate-100 text-slate-600">{row.locations.length} locais</span>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              {row.locations.map((location) => (
                <div key={location.location.id} className="rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                  <p className="text-sm font-medium">{location.location.name}</p>
                  <p className="text-xs text-slate-500">Mínimo: {location.thresholds?.minQty ?? 0} · Reposição: {location.thresholds?.reorderPoint ?? 0}</p>
                  <p className="text-lg font-semibold mt-2">Saldo: {location.balance}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
