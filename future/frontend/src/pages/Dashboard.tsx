import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../lib/api';
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Boxes } from 'lucide-react';

type BalanceRow = {
  consumable: { id: number; partNumber: string; name: string; category: string };
  locations: Array<{ location: { id: number; name: string }; balance: number; thresholds?: { minQty: number; reorderPoint: number } }>;
};

type Movement = {
  id: number;
  createdAt: string;
  type: string;
  partNumber: string;
  consumableName: string;
  locationName: string;
  qty: number;
};

export default function Dashboard() {
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);

  useEffect(() => {
    apiFetch<{ data: BalanceRow[] }>('/api/balances').then((data) => setBalances(data.data)).catch(() => setBalances([]));
    apiFetch<Movement[]>('/api/movements').then(setMovements).catch(() => setMovements([]));
  }, []);

  const alerts = useMemo(() => {
    return balances.flatMap((item) =>
      item.locations
        .filter((location) => (location.thresholds?.minQty ?? 0) > 0 && location.balance < (location.thresholds?.minQty ?? 0))
        .map((location) => ({
          partNumber: item.consumable.partNumber,
          name: item.consumable.name,
          location: location.location.name,
          balance: location.balance,
          minQty: location.thresholds?.minQty ?? 0
        }))
    );
  }, [balances]);

  return (
    <div className="space-y-8">
      <div className="grid gap-6 md:grid-cols-3">
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Itens cadastrados</p>
            <Boxes className="text-brand-600" size={20} />
          </div>
          <p className="text-3xl font-semibold mt-3">{balances.length}</p>
        </div>
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Alertas de mínimo</p>
            <AlertTriangle className="text-amber-500" size={20} />
          </div>
          <p className="text-3xl font-semibold mt-3">{alerts.length}</p>
        </div>
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-500">Últimas movimentações</p>
            <ArrowDownRight className="text-emerald-500" size={20} />
          </div>
          <p className="text-3xl font-semibold mt-3">{movements.slice(0, 10).length}</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Alertas de reposição</h2>
            <span className="badge bg-amber-100 text-amber-700">Abaixo do mínimo</span>
          </div>
          <div className="mt-4 space-y-3">
            {alerts.length === 0 && <p className="text-sm text-slate-500">Nenhum alerta no momento.</p>}
            {alerts.map((alert) => (
              <div key={`${alert.partNumber}-${alert.location}`} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium">{alert.partNumber} · {alert.name}</p>
                  <p className="text-xs text-slate-500">{alert.location}</p>
                </div>
                <p className="text-sm font-semibold text-amber-600">{alert.balance} / {alert.minQty}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Movimentações recentes</h2>
            <span className="badge bg-slate-100 text-slate-600">Últimos registros</span>
          </div>
          <div className="mt-4 space-y-3">
            {movements.slice(0, 6).map((movement) => (
              <div key={movement.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-white px-4 py-3">
                <div>
                  <p className="text-sm font-medium">{movement.partNumber} · {movement.consumableName}</p>
                  <p className="text-xs text-slate-500">{movement.locationName}</p>
                </div>
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {movement.type === 'IN' ? (
                    <ArrowUpRight className="text-emerald-500" size={16} />
                  ) : (
                    <ArrowDownRight className="text-rose-500" size={16} />
                  )}
                  {movement.qty}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
