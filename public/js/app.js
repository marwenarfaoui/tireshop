document.addEventListener('DOMContentLoaded', () => {
  const catalogEl = document.getElementById('catalog');
  const productEl = document.getElementById('product');
  const q = document.getElementById('q');
  const brand = document.getElementById('brand');
  const size = document.getElementById('size');
  const sort = document.getElementById('sort');
  const quickFilters = document.querySelectorAll('[data-season]');
  const searchBtn = document.getElementById('search');
  const finderForm = document.getElementById('tire-finder-form');
  const productId = productEl ? new URLSearchParams(location.search).get('id') : null;
  const pageParams = new URLSearchParams(location.search);

  function apiUrl(route) {
    return `api/index.php?route=${encodeURIComponent(route)}`;
  }

  function formatMoney(value){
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

  function parseSpecs(specs){
    if(!specs) return {};
    if(typeof specs === 'object') return specs;
    try { return JSON.parse(specs); } catch (e) { return {}; }
  }

  function normalizeText(value){
    return String(value || '').toLowerCase();
  }

  function sortProducts(products){
    const mode = sort ? sort.value : 'featured';
    const items = [...products];
    if(mode === 'price-asc') return items.sort((a,b)=>a.price-b.price);
    if(mode === 'price-desc') return items.sort((a,b)=>b.price-a.price);
    if(mode === 'stock') return items.sort((a,b)=>b.stock-a.stock);
    return items;
  }

  function renderCard(p){
    const specs = parseSpecs(p.specs);
    const productName = escapeHtml(p.name);
    const productBrand = escapeHtml(p.brand);
    const productId = encodeURIComponent(String(p.id));
    const div = document.createElement('div');
    div.className = 'card';
    div.innerHTML = `
      <img src="assets/product-card.png" alt="${productName}" style="max-width:100%;height:160px;object-fit:contain">
      <div class="feature-strip" style="margin-top:4px">
        <span class="pill">${escapeHtml(specs.season || 'Tire')}</span>
        <span class="pill">${escapeHtml(specs.size || 'Size n/a')}</span>
      </div>
      <h4>${productName}</h4>
      <div class="muted">${productBrand}</div>
      <div><strong>${formatMoney(p.price)}</strong></div>
      <div style="margin-top:8px">
        <a href="product.html?id=${productId}">View</a>
        <button data-id="${escapeHtml(p.id)}" class="add-cart" style="margin-left:8px">Add to cart</button>
      </div>
    `;
    return div;
  }

  function fetchAndRender(params={}){
    const url = new URL(apiUrl('products'), window.location.href);
    Object.keys(params).forEach(k=>{ if(params[k]) url.searchParams.set(k, params[k])});
    fetch(url)
      .then(r=>r.json())
      .then(data=>{
        const filtered = sortProducts(data).filter(item => {
          const specs = parseSpecs(item.specs);
          const qMatch = !params.q || normalizeText(item.name).includes(normalizeText(params.q)) || normalizeText(item.brand).includes(normalizeText(params.q));
          const brandMatch = !params.brand || normalizeText(item.brand) === normalizeText(params.brand);
          const sizeMatch = !params.size || normalizeText(specs.size) === normalizeText(params.size);
          const seasonMatch = !params.season || normalizeText(specs.season) === normalizeText(params.season);
          return qMatch && brandMatch && sizeMatch && seasonMatch;
        });
        if(catalogEl){
          catalogEl.innerHTML='';
          if(filtered.length === 0){
            catalogEl.innerHTML = '<div class="card"><h4>No matching tires</h4><p class="muted">Try a different brand, size, or season filter.</p></div>';
          } else {
            filtered.forEach(p=>catalogEl.appendChild(renderCard(p)));
          }
          // attach add to cart handlers
          catalogEl.querySelectorAll('.add-cart').forEach(btn=>{
            btn.addEventListener('click', ()=>{
              const id = Number(btn.getAttribute('data-id'));
              const prod = filtered.find(x=>x.id===id);
              addToCart({ product_id: prod.id, name: prod.name, price: prod.price, quantity: 1 });
              alert('Added to cart');
            });
          });
        }
        if(productEl && productId){
          renderProductDetail(productId);
        }
      })
      .catch(err=>{ console.error(err); if(catalogEl) catalogEl.innerHTML='<p>Error loading products</p>' });
  }

  function syncCatalogInputsFromQuery(){
    if(!catalogEl) return;
    if(q && pageParams.get('q')) q.value = pageParams.get('q');
    if(brand && pageParams.get('brand')) brand.value = pageParams.get('brand');
    if(size && pageParams.get('size')) size.value = pageParams.get('size');
    if(sort && pageParams.get('sort')) sort.value = pageParams.get('sort');
    const season = pageParams.get('season');
    if(season){
      quickFilters.forEach(btn => btn.classList.toggle('active', btn.getAttribute('data-season') === season));
    }
  }

  function renderProductDetail(id){
    fetch(apiUrl(`products/${id}`))
      .then(r=>{
        if(!r.ok) throw new Error('not found');
        return r.json();
      })
      .then(prod=>{
        const specs = parseSpecs(prod.specs);
        const similarUrl = new URL(apiUrl('products'), window.location.href);
        similarUrl.searchParams.set('size', specs.size || '');
        return fetch(similarUrl).then(r=>r.json()).then(list => ({ prod, related: list.filter(item => item.id !== prod.id).slice(0,3) }));
      })
      .then(({ prod, related }) => {
        const specs = parseSpecs(prod.specs);
        const productName = escapeHtml(prod.name);
        const productBrand = escapeHtml(prod.brand);
        productEl.innerHTML = `
          <div class="catalog-shell" style="grid-template-columns:1.1fr .9fr;align-items:start">
            <section class="hero-panel" style="padding:22px">
              <div class="feature-strip">
                <span class="pill">${escapeHtml(specs.season || 'Tire')}</span>
                <span class="pill">${escapeHtml(specs.size || 'Size n/a')}</span>
                <span class="pill">Stock ${escapeHtml(prod.stock)}</span>
              </div>
              <img src="assets/product-card.png" alt="${productName}" style="width:100%;max-width:480px;margin:18px auto 0;display:block">
            </section>
            <section class="card">
              <h2 class="page-title" style="margin-bottom:6px">${productName}</h2>
              <div class="muted">${productBrand}</div>
              <div style="font-size:2rem;font-weight:800;margin:14px 0">${formatMoney(prod.price)}</div>
              <p class="section-copy">Built for drivers who want quick fitment checks and a clear tire buying experience.</p>
              <div class="grid" style="grid-template-columns:repeat(2,1fr);gap:12px;margin-top:18px">
                <div class="metric"><strong>${escapeHtml(specs.loadIndex || '—')}</strong><span>Load Index</span></div>
                <div class="metric"><strong>${escapeHtml(specs.speedRating || '—')}</strong><span>Speed Rating</span></div>
                <div class="metric"><strong>${escapeHtml(specs.season || '—')}</strong><span>Season</span></div>
                <div class="metric"><strong>${escapeHtml(prod.stock)}</strong><span>Available</span></div>
              </div>
              <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:18px">
                <button id="add-product-cart">Add to cart</button>
                <a href="cart.html" class="btn btn-secondary" style="text-decoration:none;display:inline-flex;align-items:center">Go to cart</a>
              </div>
            </section>
          </div>
          <section style="margin-top:22px">
            <h3 class="page-title" style="font-size:1.55rem">Specifications</h3>
            <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px">
              ${Object.entries(specs).map(([key, value]) => `<div class="card"><div class="muted" style="text-transform:capitalize">${escapeHtml(key)}</div><strong>${escapeHtml(value)}</strong></div>`).join('')}
            </div>
          </section>
          <section style="margin-top:22px">
            <h3 class="page-title" style="font-size:1.55rem">Related Tires</h3>
            <div class="grid">
              ${related.map(item => `<a class="card" href="product.html?id=${encodeURIComponent(String(item.id))}" style="text-decoration:none"><h4>${escapeHtml(item.name)}</h4><div class="muted">${escapeHtml(item.brand)}</div><div><strong>${formatMoney(item.price)}</strong></div></a>`).join('') || '<div class="card">No related products yet.</div>'}
            </div>
          </section>
        `;
        const addBtn = document.getElementById('add-product-cart');
        if(addBtn){
          addBtn.addEventListener('click', ()=>{
            addToCart({ product_id: prod.id, name: prod.name, price: prod.price, quantity: 1 });
            alert('Added to cart');
          });
        }
      })
      .catch(() => { productEl.innerHTML = '<div class="card"><h3>Product not found</h3><p class="muted">Try another tire from the catalog.</p></div>'; });
  }

  // CART MANAGEMENT (localStorage)
  function readCart(){
    try{ return JSON.parse(localStorage.getItem('tireshop_cart')||'[]'); }catch(e){ return []; }
  }
  function writeCart(cart){ localStorage.setItem('tireshop_cart', JSON.stringify(cart)); }
  function addToCart(item){
    const cart = readCart();
    const existing = cart.find(c=>c.product_id===item.product_id);
    if(existing) existing.quantity += item.quantity; else cart.push(item);
    writeCart(cart);
  }
  function removeFromCart(product_id){
    let cart = readCart(); cart = cart.filter(c=>c.product_id!==product_id); writeCart(cart);
  }
  function normalizeQuantity(value){
    const quantity = Number(value);
    return Number.isFinite(quantity) ? Math.max(1, Math.floor(quantity)) : 1;
  }
  function updateQuantity(product_id, qty){
    const cart = readCart();
    const item = cart.find(c=>c.product_id===product_id);
    if(item) item.quantity = normalizeQuantity(qty);
    writeCart(cart);
  }

  // render cart page
  function renderCartPage(){
    const cartContainer = document.getElementById('cart');
    if(!cartContainer) return;
    const cart = readCart();
    const cartSummary = document.getElementById('cart-summary');
    if(cart.length===0){
      cartContainer.innerHTML = `
        <div class="cart-empty">
          <div class="cart-empty-icon" aria-hidden="true">🛒</div>
          <h3>Your cart is empty</h3>
          <p class="muted">Find the right tires for your car and they will show up here.</p>
          <a href="catalog.html" class="btn">Browse tires</a>
        </div>
      `;
      if(cartSummary) cartSummary.classList.add('hidden');
      return;
    }
    cartContainer.innerHTML = '';
    cart.forEach(item=>{
      const row = document.createElement('article'); row.className='cart-item';
      const lineTotal = Number(item.price) * Number(item.quantity);
      const productId = escapeHtml(item.product_id);
      row.innerHTML = `
        <img src="assets/product-card.png" alt="" class="cart-item-image">
        <div class="cart-item-details">
          <h4>${escapeHtml(item.name)}</h4>
          <p class="muted">${formatMoney(item.price)} each</p>
          <label class="cart-quantity" for="cart-qty-${productId}">
            <span>Qty</span>
            <input id="cart-qty-${productId}" type="number" min="1" value="${escapeHtml(item.quantity)}" data-id="${productId}" class="cart-qty">
          </label>
        </div>
        <div class="cart-item-actions">
          <strong class="cart-line-total">${formatMoney(lineTotal)}</strong>
          <button type="button" data-remove="${productId}" class="cart-remove">Remove</button>
        </div>
      `;
      cartContainer.appendChild(row);
    });
    if(cartSummary){
      const itemCount = cart.reduce((count, item) => count + Number(item.quantity), 0);
      const subtotal = cart.reduce((total, item) => total + Number(item.price) * Number(item.quantity), 0);
      cartSummary.classList.remove('hidden');
      cartSummary.innerHTML = `
        <span class="pill">Order summary</span>
        <h3>Cart total</h3>
        <div class="cart-summary-row"><span>Items (${itemCount})</span><strong>${formatMoney(subtotal)}</strong></div>
        <div class="cart-summary-row"><span>Shipping</span><span class="muted">Calculated at checkout</span></div>
        <div class="cart-summary-total"><span>Subtotal</span><strong>${formatMoney(subtotal)}</strong></div>
        <p class="cart-summary-note">Taxes and delivery options are confirmed during checkout.</p>
        <a href="checkout.html" class="btn cart-summary-button">Proceed to checkout</a>
        <a href="catalog.html" class="cart-summary-link">Continue shopping</a>
      `;
    }
    // attach handlers
    cartContainer.querySelectorAll('[data-remove]').forEach(b=>b.addEventListener('click', ()=>{ removeFromCart(Number(b.getAttribute('data-remove'))); renderCartPage(); }));
    cartContainer.querySelectorAll('.cart-qty').forEach(input=>input.addEventListener('change', ()=>{
      const quantity = normalizeQuantity(input.value);
      input.value = String(quantity);
      updateQuantity(Number(input.getAttribute('data-id')), quantity);
      renderCartPage();
    }));
  }

  function renderCheckoutSummary(){
    const summary = document.getElementById('checkout-summary');
    if(!summary) return;
    const cart = readCart();
    const placeOrderButton = document.querySelector('#checkout-form button[type="submit"]');
    if(cart.length === 0){
      summary.innerHTML = `
        <span class="pill">Order summary</span>
        <h3>Your order</h3>
        <div class="checkout-summary-empty">
          <p>Your cart is empty. Add tires before placing an order.</p>
          <a href="catalog.html" class="btn btn-secondary">Browse tires</a>
        </div>
      `;
      if(placeOrderButton) placeOrderButton.disabled = true;
      return;
    }

    const itemCount = cart.reduce((count, item) => count + Number(item.quantity), 0);
    const subtotal = cart.reduce((total, item) => total + Number(item.price) * Number(item.quantity), 0);
    summary.innerHTML = `
      <span class="pill">Order summary</span>
      <h3>Your order</h3>
      <div class="checkout-summary-items">
        ${cart.map(item => `
          <div class="checkout-summary-item">
            <div>
              <strong>${escapeHtml(item.name)}</strong>
              <span class="muted">${escapeHtml(item.quantity)} × ${formatMoney(item.price)}</span>
            </div>
            <strong>${formatMoney(Number(item.price) * Number(item.quantity))}</strong>
          </div>
        `).join('')}
      </div>
      <div class="checkout-summary-row"><span>Items (${itemCount})</span><span>${formatMoney(subtotal)}</span></div>
      <div class="checkout-summary-row"><span>Shipping</span><span class="muted">Calculated later</span></div>
      <div class="checkout-summary-total"><span>Subtotal</span><strong>${formatMoney(subtotal)}</strong></div>
      <p class="cart-summary-note">Shipping and taxes are not included.</p>
    `;
    if(placeOrderButton) placeOrderButton.disabled = false;
  }

  // checkout page handler
  const checkoutForm = document.getElementById('checkout-form');
  if(checkoutForm){
    checkoutForm.addEventListener('submit', (e)=>{
      e.preventDefault();
      const form = new FormData(checkoutForm);
      const customer = { name: form.get('name'), email: form.get('email'), address: form.get('address') };
      const payment = form.get('payment');
      const items = readCart().map(c=>({ product_id: c.product_id, quantity: c.quantity }));
      fetch(apiUrl('orders'), { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ customer, items, payment_method: payment }) })
        .then(r=>r.json())
        .then(res=>{
          const resultEl = document.getElementById('checkout-result');
          if(res.error){ resultEl.innerText = 'Error: ' + res.error; } else { resultEl.innerText = 'Order placed — ID: ' + res.orderId + ' Total: $' + res.total.toFixed(2); localStorage.removeItem('tireshop_cart'); renderCheckoutSummary(); }
        })
        .catch(err=>{ document.getElementById('checkout-result').innerText = 'Error placing order'; });
    });
  }

  // initial renders
  renderCartPage();
  renderCheckoutSummary();

  if(finderForm){
    finderForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const form = new FormData(finderForm);
      const params = new URLSearchParams();
      const qValue = form.get('q');
      const sizeValue = form.get('size');
      const seasonValue = form.get('season');
      if(qValue) params.set('q', qValue);
      if(sizeValue) params.set('size', sizeValue);
      if(seasonValue) params.set('season', seasonValue);
      window.location.href = `catalog.html?${params.toString()}`;
    });
  }

  if(searchBtn){
    searchBtn.addEventListener('click', ()=>{
      fetchAndRender({ q: q?.value, brand: brand?.value, size: size?.value, season: document.querySelector('[data-season].active')?.getAttribute('data-season') });
    });
  }

  if(sort){
    sort.addEventListener('change', ()=> fetchAndRender({ q: q?.value, brand: brand?.value, size: size?.value, season: document.querySelector('[data-season].active')?.getAttribute('data-season') }));
  }

  quickFilters.forEach(btn=>{
    btn.addEventListener('click', () => {
      quickFilters.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      fetchAndRender({ q: q?.value, brand: brand?.value, size: size?.value, season: btn.getAttribute('data-season') });
    });
  });

  syncCatalogInputsFromQuery();

  // initial load
  if(catalogEl){
    fetchAndRender({
      q: pageParams.get('q') || q?.value,
      brand: pageParams.get('brand') || brand?.value,
      size: pageParams.get('size') || size?.value,
      season: pageParams.get('season') || document.querySelector('[data-season].active')?.getAttribute('data-season')
    });
  } else {
    fetchAndRender();
  }
});
