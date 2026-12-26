const apiBase = '../api/index.php?route=admin';

function money(value){
  return `$${Number(value).toFixed(2)}`;
}

function escapeHtml(value){
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function specsToForm(specs){
  const data = specs || {};
  return {
    size: data.size || '',
    season: data.season || '',
    loadIndex: data.loadIndex || '',
    speedRating: data.speedRating || '',
  };
}

function formSpecs(formData){
  return {
    size: formData.get('size'),
    season: formData.get('season'),
    loadIndex: formData.get('loadIndex'),
    speedRating: formData.get('speedRating'),
  };
}

async function request(path, options={}){
  const response = await fetch(`${apiBase}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const raw = await response.text();
  let data = {};

  if (raw.trim()) {
    try {
      data = JSON.parse(raw);
    } catch (error) {
      throw new Error(raw || 'Unexpected server response');
    }
  }

  if(!response.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function renderDashboard(stats, products, orders){
  const statsEl = document.getElementById('dashboard-stats');
  const productsEl = document.getElementById('dashboard-products');
  const ordersEl = document.getElementById('dashboard-orders');

  if(statsEl){
    statsEl.innerHTML = `
      <div class="stat"><strong>${stats.products}</strong><span class="muted">Products</span></div>
      <div class="stat"><strong>${stats.orders}</strong><span class="muted">Orders</span></div>
      <div class="stat"><strong>${money(stats.revenue)}</strong><span class="muted">Revenue</span></div>
      <div class="stat"><strong>${stats.lowStock}</strong><span class="muted">Low stock</span></div>
    `;
  }

  if(productsEl){
    productsEl.innerHTML = products.slice(0,5).map(product => `
      <div class="item">
        <div class="item-head">
          <div>
            <strong>${escapeHtml(product.name)}</strong>
            <div class="muted">${escapeHtml(product.brand)} • ${escapeHtml(product.specs?.size || '')}</div>
          </div>
          <strong>${money(product.price)}</strong>
        </div>
      </div>
    `).join('') || '<div class="item">No products yet.</div>';
  }

  if(ordersEl){
    ordersEl.innerHTML = orders.slice(0,5).map(order => `
      <div class="item">
        <div class="item-head">
          <div>
            <strong>Order #${order.id}</strong>
            <div class="muted">${escapeHtml(order.customer_name)} • ${escapeHtml(order.status)}</div>
          </div>
          <strong>${money(order.total)}</strong>
        </div>
      </div>
    `).join('') || '<div class="item">No orders yet.</div>';
  }
}

function renderProducts(products){
  const list = document.getElementById('product-list');
  const count = document.getElementById('product-count');
  if(!list) return;
  if(count) count.textContent = `${products.length} items`;

  list.innerHTML = products.map(product => `
    <div class="item" data-id="${product.id}">
      <div class="item-head">
        <div>
          <strong>${escapeHtml(product.name)}</strong>
          <div class="muted">${escapeHtml(product.brand)} • ${escapeHtml(product.specs?.size || '')} • ${escapeHtml(product.specs?.season || '')}</div>
        </div>
        <strong>${money(product.price)}</strong>
      </div>
      <div class="muted" style="margin-top:6px">Stock: ${product.stock}</div>
      <div class="item-actions">
        <button class="btn secondary edit-product" data-edit="${product.id}">Edit</button>
        <button class="btn danger delete-product" data-delete="${product.id}">Delete</button>
      </div>
    </div>
  `).join('') || '<div class="item">No products found.</div>';

  list.querySelectorAll('.edit-product').forEach(button => {
    button.addEventListener('click', async () => {
      const product = products.find(item => String(item.id) === button.dataset.edit);
      if(!product) return;
      const form = document.getElementById('product-form');
      form.elements.id.value = product.id;
      form.elements.name.value = product.name;
      form.elements.brand.value = product.brand;
      form.elements.price.value = product.price;
      form.elements.stock.value = product.stock;
      const specs = specsToForm(product.specs);
      form.elements.size.value = specs.size;
      form.elements.season.value = specs.season;
      form.elements.loadIndex.value = specs.loadIndex;
      form.elements.speedRating.value = specs.speedRating;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  list.querySelectorAll('.delete-product').forEach(button => {
    button.addEventListener('click', async () => {
      if(!confirm('Delete this product?')) return;
      await request(`/products/${button.dataset.delete}`, { method: 'DELETE' });
      await loadProducts();
    });
  });
}

function renderOrders(orders){
  const list = document.getElementById('order-list');
  const count = document.getElementById('order-count');
  if(!list) return;
  if(count) count.textContent = `${orders.length} orders`;

  list.innerHTML = orders.map(order => `
    <div class="item" data-id="${order.id}">
      <div class="item-head">
        <div>
          <strong>Order #${order.id}</strong>
          <div class="muted">${escapeHtml(order.customer_name)} • ${escapeHtml(order.customer_email)}</div>
          <div class="muted">${escapeHtml(order.created_at)} • ${escapeHtml(order.payment_method)}</div>
        </div>
        <strong>${money(order.total)}</strong>
      </div>
      <div class="muted" style="margin-top:6px">${order.items.length} items</div>
      <div class="item-actions" style="margin-top:10px">
        <select class="order-status" data-order="${order.id}">
          ${['pending','processing','shipped','delivered','cancelled'].map(status => `<option value="${status}" ${status===order.status ? 'selected' : ''}>${status}</option>`).join('')}
        </select>
        <button class="btn secondary update-order" data-order="${order.id}">Update status</button>
      </div>
    </div>
  `).join('') || '<div class="item">No orders found.</div>';

  list.querySelectorAll('.update-order').forEach(button => {
    button.addEventListener('click', async () => {
      const orderId = button.dataset.order;
      const select = list.querySelector(`.order-status[data-order="${orderId}"]`);
      await request(`/orders/${orderId}`, {
        method: 'PUT',
        body: JSON.stringify({ status: select.value }),
      });
      await loadOrders();
    });
  });
}

async function loadDashboard(){
  if(!(await ensureAdminSession())) return;
  const [stats, products, orders] = await Promise.all([
    request('/dashboard'),
    request('/products'),
    request('/orders'),
  ]);
  renderDashboard(stats, products, orders);
}

async function loadProducts(){
  if(!(await ensureAdminSession())) return;
  const products = await request('/products');
  renderProducts(products);
}

async function loadOrders(){
  if(!(await ensureAdminSession())) return;
  const orders = await request('/orders');
  renderOrders(orders);
}

document.addEventListener('DOMContentLoaded', () => {
  const view = document.body.dataset.view;
  const form = document.getElementById('product-form');

  if(form){
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const formData = new FormData(form);
      const payload = {
        name: formData.get('name'),
        brand: formData.get('brand'),
        price: Number(formData.get('price')),
        stock: Number(formData.get('stock')),
        specs: formSpecs(formData),
      };

      const id = formData.get('id');
      if(id){
        await request(`/products/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await request('/products', { method: 'POST', body: JSON.stringify(payload) });
      }

      form.reset();
      form.elements.id.value = '';
      await loadProducts();
      if(view === 'dashboard') {
        await loadDashboard();
      }
    });
  }

  if(view === 'dashboard') {
    loadDashboard().catch(error => console.error(error));
  }
  if(view === 'products') {
    loadProducts().catch(error => console.error(error));
  }
  if(view === 'orders') {
    loadOrders().catch(error => console.error(error));
  }
});

async function ensureAdminSession(){
  const response = await fetch('../api/index.php?route=auth/me');
  const raw = await response.text();
  let data = {};

  if (raw.trim()) {
    try {
      data = JSON.parse(raw);
    } catch (error) {
      throw new Error(raw || 'Unexpected server response');
    }
  }

  if(!response.ok){
    throw new Error(data.error || `Unable to verify admin session (${response.status})`);
  }

  if(!data.user || data.user.role !== 'admin'){
    window.location.href = '../login.html?redirect=admin/index.html';
    return null;
  }
  return data.user;
}
