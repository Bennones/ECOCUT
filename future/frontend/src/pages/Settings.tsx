import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

type Consumable = { id: number; partNumber: string; name: string };

type Location = { id: number; name: string };

export default function Settings() {
  const [blockNegative, setBlockNegative] = useState(true);
  const [consumables, setConsumables] = useState<Consumable[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [form, setForm] = useState({ consumableId: '', locationId: '', minQty: 0, maxQty: 0, reorderPoint: 0 });
  const [message, setMessage] = useState('');

  useEffect(() => {
    apiFetch<{ blockNegativeStock: number }>('/api/settings').then((data) => setBlockNegative(Boolean(data.blockNegativeStock)));
    apiFetch<Consumable[]>('/api/consumables').then(setConsumables);
    apiFetch<Location[]>('/api/locations').then(setLocations);
  }, []);

  async function handleSaveSettings() {
    await apiFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify({ blockNegativeStock: blockNegative })
    });
    setMessage('Configurações salvas.');
  }

  async function handleThreshold() {
    await apiFetch('/api/balances', {
      method: 'POST',
      body: JSON.stringify({
        consumableId: Number(form.consumableId),
        locationId: Number(form.locationId),
        minQty: Number(form.minQty),
        maxQty: Number(form.maxQty),
        reorderPoint: Number(form.reorderPoint)
      })
    });
    setMessage('Min/Max atualizado.');
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold">Configurações</h2>
        <p className="text-sm text-slate-500">Defina regras de estoque e usuários.</p>
      </div>

      <div className="card p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">Bloquear saldo negativo</h3>
            <p className="text-sm text-slate-500">Impede saída quando saldo insuficiente.</p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={blockNegative}
              onChange={(event) => setBlockNegative(event.target.checked)}
            />
            Ativo
          </label>
        </div>
        <button onClick={handleSaveSettings} className="rounded-lg bg-brand-600 px-4 py-2 text-white text-sm font-medium">
          Salvar regras
        </button>
      </div>

      <div className="card p-6 space-y-4">
        <h3 className="text-lg font-semibold">Min/Max por localização</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <select
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            value={form.consumableId}
            onChange={(event) => setForm({ ...form, consumableId: event.target.value })}
          >
            <option value="">Selecione o consumível</option>
            {consumables.map((item) => (
              <option key={item.id} value={item.id}>
                {item.partNumber} · {item.name}
              </option>
            ))}
          </select>
          <select
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            value={form.locationId}
            onChange={(event) => setForm({ ...form, locationId: event.target.value })}
          >
            <option value="">Selecione a localização</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            placeholder="Mínimo"
            value={form.minQty}
            onChange={(event) => setForm({ ...form, minQty: Number(event.target.value) })}
          />
          <input
            type="number"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            placeholder="Máximo"
            value={form.maxQty}
            onChange={(event) => setForm({ ...form, maxQty: Number(event.target.value) })}
          />
          <input
            type="number"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
            placeholder="Ponto de reposição"
            value={form.reorderPoint}
            onChange={(event) => setForm({ ...form, reorderPoint: Number(event.target.value) })}
          />
        </div>
        <button onClick={handleThreshold} className="rounded-lg bg-brand-600 px-4 py-2 text-white text-sm font-medium">
          Salvar níveis
        </button>
        {message && <p className="text-sm text-emerald-600">{message}</p>}
      </div>
    </div>
  );
}
