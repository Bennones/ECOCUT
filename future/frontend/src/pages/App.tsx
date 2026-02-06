import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from '../components/Layout';
import Login from './Login';
import Dashboard from './Dashboard';
import Catalog from './Catalog';
import ConsumableDetail from './ConsumableDetail';
import Inventory from './Inventory';
import Movements from './Movements';
import ImportCsv from './ImportCsv';
import Settings from './Settings';

function RequireAuth({ children }: { children: JSX.Element }) {
  const token = localStorage.getItem('token');
  const location = useLocation();
  if (!token) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Layout>
              <Dashboard />
            </Layout>
          </RequireAuth>
        }
      />
      <Route
        path="/catalogo"
        element={
          <RequireAuth>
            <Layout>
              <Catalog />
            </Layout>
          </RequireAuth>
        }
      />
      <Route
        path="/catalogo/:id"
        element={
          <RequireAuth>
            <Layout>
              <ConsumableDetail />
            </Layout>
          </RequireAuth>
        }
      />
      <Route
        path="/estoque"
        element={
          <RequireAuth>
            <Layout>
              <Inventory />
            </Layout>
          </RequireAuth>
        }
      />
      <Route
        path="/movimentacoes"
        element={
          <RequireAuth>
            <Layout>
              <Movements />
            </Layout>
          </RequireAuth>
        }
      />
      <Route
        path="/importacao"
        element={
          <RequireAuth>
            <Layout>
              <ImportCsv />
            </Layout>
          </RequireAuth>
        }
      />
      <Route
        path="/configuracoes"
        element={
          <RequireAuth>
            <Layout>
              <Settings />
            </Layout>
          </RequireAuth>
        }
      />
    </Routes>
  );
}
