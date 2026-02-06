import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch } from '../lib/api';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';

type Detail = {
  consumable: {
    id: number;
    partNumber: string;
    name: string;
    category: string;
    materialApplication?: string;
    amperageRange?: string;
    compatibleTorch?: string;
    imageUrl?: string;
    imageLocalPath?: string;
    notes?: string;
  };
  balances: Array<{
    location: { id: number; name: string };
    balance: number;
    thresholds?: { minQty: number; reorderPoint: number };
  }>;
  movements: Array<{
    id: number;
    type: string;
    qty: number;
    locationName: string;
    createdAt: string;
    createdBy: string;
  }>;
};

export default function ConsumableDetail() {
  const { id } = useParams();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [movement, setMovement] = useState({ locationId: '', type: 'IN', qty: 1, reference: '' });
  const [error, setError] = useState('');

  const loadDetail = () => {
    apiFetch<Detail>(`/api/consumables/${id}`)
      .then((data) => {
        setDetail(data);
        if (data.balances[0]) {
          setMovement((prev) => ({ ...prev, locationId: String(data.balances[0].location.id) }));
        }
      })
      .catch(() => setDetail(null));
  };

  useEffect(() => {
    loadDetail();
  }, [id]);

  if (!detail) {
    return <p>Carregando...</p>;
  }

  async function handleMovement() {
    setError('');
    try {
      await apiFetch('/api/movements', {
        method: 'POST',
        body: JSON.stringify({
          consumableId: detail.consumable.id,
          locationId: Number(movement.locationId),
          type: movement.type,
          qty: Number(movement.qty),
          reference: movement.reference
        })
      });
      loadDetail();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const imageSrc = detail.consumable.imageLocalPath
    ? `http://localhost:3001/${detail.consumable.imageLocalPath}`
    : detail.consumable.imageUrl || 'https://via.placeholder.com/300';

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="card p-6">
          <div className="flex flex-col gap-6 md:flex-row">
            <img src={imageSrc} alt={detail.consumable.name} className="h-56 w-56 rounded-xl border border-slate-200 object-cover" />
            <div>
              <p className="text-xs text-slate-500">{detail.consumable.category}</p>
              <h2 className="text-2xl font-semibold">{detail.consumable.partNumber}</h2>
              <p className="text-lg text-slate-600">{detail.consumable.name}</p>
              <div className="mt-4 grid gap-2 text-sm text-slate-600">
                <p><strong>Aplicação:</strong> {detail.consumable.materialApplication || 'N/A'}</p>
                <p><strong>Amperagem:</strong> {detail.consumable.amperageRange || 'N/A'}</p>
                <p><strong>Tocha compatível:</strong> {detail.consumable.compatibleTorch || 'HPR260XD / HPRXD'}</p>
                <p><strong>Observações:</strong> {detail.consumable.notes || 'Sem observações.'}</p>
              </div>
            </div>
          </div>
        </div>
        <div className="card p-6">
          <h3 className="text-lg font-semibold">Movimentar estoque</h3>
          <div className="mt-4 space-y-3 text-sm">
            <div>
              <label className="text-xs text-slate-500">Localização</label>
              <select
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                value={movement.locationId}
                onChange={(event) => setMovement({ ...movement, locationId: event.target.value })}
              >
                {detail.balances.map((balance) => (
                  <option key={balance.location.id} value={balance.location.id}>
                    {balance.location.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500">Tipo</label>
              <select
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                value={movement.type}
                onChange={(event) => setMovement({ ...movement, type: event.target.value })}
              >
                <option value="IN">Entrada</option>
                <option value="OUT">Saída</option>
                <option value="ADJUST">Ajuste</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500">Quantidade</label>
              <input
                type="number"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                value={movement.qty}
                onChange={(event) => setMovement({ ...movement, qty: Number(event.target.value) })}
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Referência (NF/OS/OP)</label>
              <input
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2"
                value={movement.reference}
                onChange={(event) => setMovement({ ...movement, reference: event.target.value })}
              />
            </div>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <button onClick={handleMovement} className="w-full rounded-lg bg-brand-600 text-white py-2 font-medium">
              Registrar movimentação
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-6">
          <h3 className="text-lg font-semibold">Saldo por localização</h3>
          <div className="mt-4 space-y-3">
            {detail.balances.map((balance) => (
              <div key={balance.location.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-4 py-3">
                <div>
                  <p className="text-sm font-medium">{balance.location.name}</p>
                  <p className="text-xs text-slate-500">Mínimo: {balance.thresholds?.minQty ?? 0} | Reposição: {balance.thresholds?.reorderPoint ?? 0}</p>
                </div>
                <p className="text-lg font-semibold">{balance.balance}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="card p-6">
          <h3 className="text-lg font-semibold">Histórico recente</h3>
          <div className="mt-4 space-y-3">
            {detail.movements.map((movement) => (
              <div key={movement.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-white px-4 py-3">
                <div>
                  <p className="text-sm font-medium">{movement.locationName}</p>
                  <p className="text-xs text-slate-500">{new Date(movement.createdAt).toLocaleString()} · {movement.createdBy}</p>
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
