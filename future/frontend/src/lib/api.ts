const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export type ApiError = { message: string };

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({ message: 'Erro inesperado' }))) as ApiError;
    throw new Error(data.message || 'Erro inesperado');
  }
  return res.json() as Promise<T>;
}

export async function apiDownload(path: string) {
  const token = localStorage.getItem('token');
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined
  });
  if (!res.ok) {
    throw new Error('Falha ao baixar relatório');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'relatorio';
  a.click();
  URL.revokeObjectURL(url);
}
