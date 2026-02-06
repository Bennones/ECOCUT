const state = {
  token: localStorage.getItem('token') || '',
  consumables: [],
  balances: [],
  movements: [],
  settings: { locations: [] },
  currentItem: null
};

const views = ['dashboard', 'catalog', 'detail', 'stock', 'movements', 'import'];

function setView(view) {
  views.forEach((v) => document.getElementById(v)?.classList.add('hidden'));
  document.getElementById(view)?.classList.remove('hidden');
  document.getElementById('view-title').textContent =
    view === 'dashboard' ? 'Dashboard' :
    view === 'catalog' ? 'Catálogo' :
    view === 'detail' ? 'Detalhe do Consumível' :
    view === 'stock' ? 'Estoque' :
    view === 'movements' ? 'Movimentações' :
    'Importação CSV';
  document.querySelectorAll('.menu button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
}

function api(path, options = {}) {
  return fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  }).then(async (res) => {
    if (!res.ok) {
      const data = await res.json().catch(() => ({ message: 'Erro' }));
      throw new Error(data.message || 'Erro');
    }
    return res.json();
  });
}

function getCategoryAsset(category) {
  const map = {
    NOZZLE: 'nozzle',
    ELECTRODE: 'electrode',
    SHIELD: 'shield',
    SWIRL_RING: 'swirl-ring',
    RETAINING_CAP: 'retaining-cap',
    KIT: 'kit'
  };
  const key = map[(category || '').toUpperCase()] || 'other';
  return `/assets/categories/${key}.svg`;
}

async function loadDashboard() {
  const data = await api('/api/stock/balances');
  state.settings = data.settings;
  state.balances = data.data;
  state.movements = await api('/api/stock/movements');

  document.getElementById('dash-total').textContent = state.balances.length;

  const alerts = [];
  state.balances.forEach((item) => {
    item.locations.forEach((loc) => {
      if (loc.thresholds?.minQty > 0 && loc.balance < loc.thresholds.minQty) {
        alerts.push({
          partNumber: item.consumable.partNumber,
          name: item.consumable.name,
          location: loc.location.name,
          balance: loc.balance,
          min: loc.thresholds.minQty
        });
      }
    });
  });

  document.getElementById('dash-alerts').textContent = alerts.length;
  document.getElementById('dash-moves').textContent = state.movements.slice(0, 10).length;

  const alertList = document.getElementById('alert-list');
  alertList.innerHTML = alerts.length ? '' : '<p class="muted">Nenhum alerta no momento.</p>';
  alerts.forEach((alert) => {
    const div = document.createElement('div');
    div.className = 'card';
    div.innerHTML = `
      <strong>${alert.partNumber} · ${alert.name}</strong><br />
      <span class="muted">${alert.location}</span>
      <div><strong>${alert.balance}</strong> / ${alert.min}</div>
    `;
    alertList.appendChild(div);
  });

  const recent = document.getElementById('recent-moves');
  recent.innerHTML = '';
  state.movements.slice(0, 6).forEach((move) => {
    const div = document.createElement('div');
    div.className = 'card';
    div.innerHTML = `
      <strong>${move.type} · ${move.qty}</strong>
      <div class="muted">${new Date(move.createdAt).toLocaleString()}</div>
    `;
    recent.appendChild(div);
  });
}

async function loadCatalog() {
  const search = document.getElementById('catalog-search').value || '';
  const category = document.getElementById('catalog-category').value || '';
  const params = new URLSearchParams();
  if (search) params.append('search', search);
  if (category) params.append('category', category);
  state.consumables = await api(`/api/consumables?${params.toString()}`);
  const grid = document.getElementById('catalog-grid');
  grid.innerHTML = '';
  state.consumables.forEach((item) => {
    const imageSrc = item.imagePath || getCategoryAsset(item.category);
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <img src="${imageSrc}" alt="${item.name}" style="width:100%;height:140px;object-fit:contain;border-radius:12px;background:#f8fafc;padding:12px;" />
      <p class="muted">${item.category}</p>
      <h4>${item.partNumber}</h4>
      <p>${item.name}</p>
      <p class="muted small">${item.materialApplication || 'Aplicação geral'} · ${item.amperageRange || 'N/A'}</p>
      <button class="ghost" data-id="${item.id}">Ver detalhe</button>
    `;
    card.querySelector('button').addEventListener('click', () => loadDetail(item.id));
    grid.appendChild(card);
  });
}

async function loadDetail(id) {
  const data = await api(`/api/consumables/${id}`);
  state.currentItem = data.consumable;
  document.getElementById('detail-image').src = data.consumable.imagePath || getCategoryAsset(data.consumable.category);
  document.getElementById('detail-category').textContent = data.consumable.category;
  document.getElementById('detail-part').textContent = data.consumable.partNumber;
  document.getElementById('detail-name').textContent = data.consumable.name;
  document.getElementById('detail-app').textContent = data.consumable.materialApplication || 'N/A';
  document.getElementById('detail-amp').textContent = data.consumable.amperageRange || 'N/A';
  document.getElementById('detail-torch').textContent = data.consumable.compatibleTorch || 'HPR260XD / HPRXD';
  document.getElementById('detail-notes').textContent = data.consumable.notes || '-';

  const locationSelect = document.getElementById('move-location');
  locationSelect.innerHTML = '';
  state.settings.locations.forEach((loc) => {
    const opt = document.createElement('option');
    opt.value = loc.id;
    opt.textContent = loc.name;
    locationSelect.appendChild(opt);
  });

  const balanceList = document.getElementById('detail-balances');
  balanceList.innerHTML = '';
  data.balances.forEach((loc) => {
    const div = document.createElement('div');
    div.className = 'card';
    div.innerHTML = `
      <strong>${loc.location.name}</strong>
      <div class="muted">Mín: ${loc.thresholds?.minQty || 0} | Reposição: ${loc.thresholds?.reorderPoint || 0}</div>
      <div><strong>${loc.balance}</strong></div>
    `;
    balanceList.appendChild(div);
  });

  const history = document.getElementById('detail-history');
  history.innerHTML = '';
  data.movements.forEach((move) => {
    const div = document.createElement('div');
    div.className = 'card';
    div.innerHTML = `
      <strong>${move.type} · ${move.qty}</strong>
      <div class="muted">${new Date(move.createdAt).toLocaleString()}</div>
    `;
    history.appendChild(div);
  });

  setView('detail');
}

async function loadStock() {
  const data = await api('/api/stock/balances');
  state.settings = data.settings;
  const list = document.getElementById('stock-list');
  list.innerHTML = '';
  data.data.forEach((item) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <strong>${item.consumable.partNumber} · ${item.consumable.name}</strong>
      <p class="muted">${item.consumable.category}</p>
      <div class="stack">
        ${item.locations
          .map(
            (loc) => `
          <div>
            <strong>${loc.location.name}</strong>
            <span class="muted"> | Mín: ${loc.thresholds?.minQty || 0} | Reposição: ${loc.thresholds?.reorderPoint || 0}</span>
            <div>Saldo: ${loc.balance}</div>
          </div>`
          )
          .join('')}
      </div>
    `;
    list.appendChild(card);
  });
}

async function loadMovements() {
  const rows = await api('/api/stock/movements');
  const container = document.getElementById('movements-table');
  const table = document.createElement('table');
  table.innerHTML = `
    <thead>
      <tr>
        <th>Data</th>
        <th>Tipo</th>
        <th>Consumível</th>
        <th>Local</th>
        <th>Qtd</th>
        <th>Referência</th>
      </tr>
    </thead>
    <tbody>
      ${rows
        .map(
          (row) => `
        <tr>
          <td>${new Date(row.createdAt).toLocaleString()}</td>
          <td>${row.type}</td>
          <td>${row.consumableId}</td>
          <td>${row.locationId}</td>
          <td>${row.qty}</td>
          <td>${row.reference || '-'}</td>
        </tr>`
        )
        .join('')}
    </tbody>
  `;
  container.innerHTML = '';
  container.appendChild(table);
}

function renderCsvPreview(text) {
  const lines = text.trim().split(/\r?\n/).slice(0, 6);
  if (!lines.length) return '';
  const rows = lines.map((line) => line.split(','));
  return `
    <table>
      <thead>
        <tr>${rows[0].map((cell) => `<th>${cell}</th>`).join('')}</tr>
      </thead>
      <tbody>
        ${rows
          .slice(1)
          .map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`)
          .join('')}
      </tbody>
    </table>
  `;
}

async function init() {
  if (!state.token) {
    document.getElementById('login-view').classList.remove('hidden');
    return;
  }
  await loadDashboard();
}

// Event listeners

document.querySelectorAll('.menu button').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const view = btn.dataset.view;
    setView(view);
    if (view === 'dashboard') await loadDashboard();
    if (view === 'catalog') await loadCatalog();
    if (view === 'stock') await loadStock();
    if (view === 'movements') await loadMovements();
  });
});

document.getElementById('catalog-search').addEventListener('input', () => loadCatalog());
document.getElementById('catalog-category').addEventListener('change', () => loadCatalog());

document.getElementById('login-btn').addEventListener('click', async () => {
  const username = document.getElementById('login-user').value;
  const password = document.getElementById('login-pass').value;
  const error = document.getElementById('login-error');
  error.textContent = '';
  try {
    const data = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    state.token = data.token;
    localStorage.setItem('token', data.token);
    document.getElementById('login-view').classList.add('hidden');
    await loadDashboard();
  } catch (err) {
    error.textContent = err.message;
  }
});

document.getElementById('logout').addEventListener('click', () => {
  localStorage.removeItem('token');
  state.token = '';
  document.getElementById('login-view').classList.remove('hidden');
});

document.getElementById('move-submit').addEventListener('click', async () => {
  const error = document.getElementById('move-error');
  error.textContent = '';
  try {
    await api('/api/stock/movements', {
      method: 'POST',
      body: JSON.stringify({
        consumableId: state.currentItem.id,
        locationId: document.getElementById('move-location').value,
        type: document.getElementById('move-type').value,
        qty: Number(document.getElementById('move-qty').value),
        reference: document.getElementById('move-ref').value
      })
    });
    await loadDetail(state.currentItem.id);
  } catch (err) {
    error.textContent = err.message;
  }
});

document.getElementById('export-moves').addEventListener('click', () => {
  window.open('/api/reports/movements.csv', '_blank');
});

document.getElementById('image-upload').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const preview = document.getElementById('detail-image');
  preview.src = URL.createObjectURL(file);
});

document.getElementById('image-submit').addEventListener('click', async () => {
  const fileInput = document.getElementById('image-upload');
  const file = fileInput.files?.[0];
  if (!file || !state.currentItem) return;
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`/api/consumables/${state.currentItem.id}/image`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${state.token}` },
    body: form
  });
  const data = await res.json();
  if (data.imagePath) {
    state.currentItem.imagePath = data.imagePath;
    document.getElementById('detail-image').src = data.imagePath;
  }
});

document.getElementById('csv-preview').addEventListener('click', () => {
  const text = document.getElementById('csv-input').value;
  document.getElementById('csv-preview-table').innerHTML = renderCsvPreview(text);
});

document.getElementById('csv-upload').addEventListener('click', async () => {
  const text = document.getElementById('csv-input').value;
  if (!text.trim()) return;
  await fetch('/api/import/consumables', {
    method: 'POST',
    headers: { Authorization: `Bearer ${state.token}` },
    body: text
  });
  document.getElementById('csv-preview-table').innerHTML = '<p class="muted">Importação concluída.</p>';
});

init();
