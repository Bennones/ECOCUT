import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Boxes,
  ClipboardList,
  Warehouse,
  ArrowLeftRight,
  FileSpreadsheet,
  Settings,
  LogOut
} from 'lucide-react';
import React from 'react';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/catalogo', label: 'Catálogo', icon: Boxes },
  { to: '/estoque', label: 'Estoque', icon: Warehouse },
  { to: '/movimentacoes', label: 'Movimentações', icon: ArrowLeftRight },
  { to: '/importacao', label: 'Importação CSV', icon: FileSpreadsheet },
  { to: '/configuracoes', label: 'Configurações', icon: Settings }
];

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <div className="flex">
        <aside className="hidden lg:flex w-64 flex-col border-r border-slate-200 bg-white px-6 py-8">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-brand-600 text-white flex items-center justify-center font-bold">EC</div>
            <div>
              <p className="text-sm text-slate-500">Controle de Estoque</p>
              <p className="font-semibold">Hypertherm HPR260XD</p>
            </div>
          </div>
          <nav className="mt-10 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100'
                    }`
                  }
                >
                  <Icon size={18} />
                  {item.label}
                </NavLink>
              );
            })}
          </nav>
          <button
            className="mt-auto flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700"
            onClick={() => {
              localStorage.removeItem('token');
              window.location.href = '/login';
            }}
          >
            <LogOut size={16} />
            Sair
          </button>
        </aside>
        <div className="flex-1">
          <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur">
            <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
              <div>
                <p className="text-xs text-slate-500">Operação Industrial</p>
                <h1 className="text-lg font-semibold">Almoxarifado & Manutenção</h1>
              </div>
              <div className="flex items-center gap-3 text-sm text-slate-600">
                <ClipboardList size={18} />
                Controle profissional de consumíveis
              </div>
            </div>
          </header>
          <main className="mx-auto max-w-6xl px-6 py-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
