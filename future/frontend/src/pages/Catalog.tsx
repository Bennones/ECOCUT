import { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';

const categories = [
  'NOZZLE',
  'ELECTRODE',
  'SHIELD',
  'SHIELD_CAP',
  'SWIRL_RING',
  'RETAINING_CAP',
  'WATER_TUBE',
  'CARTRIDGE',
  'KIT',
  'OTHER'
];

type Consumable = {
  id: number;
  partNumber: string;
  name: string;
  category: string;
  imageUrl?: string;
  imageLocalPath?: string;
  materialApplication?: string;
  amperageRange?: string;
};

export default function Catalog() {
  const [items, setItems] = useState<Consumable[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (category) params.append('category', category);
    apiFetch<Consumable[]>(`/api/consumables?${params.toString()}`).then(setItems).catch(() => setItems([]));
  }, [search, category]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-semibold">Catálogo de Consumíveis</h2>
          <p className="text-sm text-slate-500">Busque por código, descrição, tipo ou amperagem.</p>
        </div>
        <div className="flex flex-1 flex-col gap-3 md:flex-row md:justify-end">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 text-slate-400" size={18} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar consumível"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-10 pr-3 text-sm"
            />
          </div>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">Todas categorias</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <Link to={`/catalogo/${item.id}`} key={item.id} className="card p-5 hover:shadow-md transition">
            <div className="flex items-center gap-4">
              <img
                src={item.imageLocalPath ? `http://localhost:3001/${item.imageLocalPath}` : item.imageUrl || 'https://via.placeholder.com/120'}
                alt={item.name}
                className="h-20 w-20 rounded-lg object-cover border border-slate-200"
              />
              <div>
                <p className="text-xs text-slate-500">{item.category}</p>
                <h3 className="text-lg font-semibold">{item.partNumber}</h3>
                <p className="text-sm text-slate-600">{item.name}</p>
                <p className="text-xs text-slate-500 mt-1">{item.materialApplication || 'Aplicação geral'} · {item.amperageRange || 'N/A'}</p>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
