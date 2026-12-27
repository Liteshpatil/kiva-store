const API_URL = "https://kiva-admin.web--dev.workers.dev"; // Replace with your Worker URL

import { getCart, addToCart, changeQty, clearCart, updateNavCount } from "./cart.js";

updateNavCount();
let allProducts = [];
let appliedDiscount = 0;
let settings = {
  announce: "Pure Raw Indian Honey • Free Delivery on Orders Above ₹999",
  whatsapp: "919999999999", freeShipAbove: 999, shipFee: 79, fssai: "FSSAI Certified"
};

async function initStore() {
  const res = await fetch(`${API_URL}/api/store-init`);
  const data = await res.json();
  if (data.settings) settings = { ...settings, ...data.settings };
  allProducts = data.products || [];

  const bar = document.getElementById("announce-bar");
  if (bar) bar.textContent = settings.announce;
  const fssaiEl = document.getElementById("footer-fssai");
  if (fssaiEl) fssaiEl.textContent = settings.fssai;
  const waEl = document.getElementById("wa-float-link");
  if (waEl) waEl.href = `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent("Hi Kiva Honey, I have a question.")}`;

  const featGrid = document.getElementById("featured-grid");
  const shopGrid = document.getElementById("shop-grid");
  if (featGrid) renderCards(featGrid, allProducts.slice(0, 3));
  if (shopGrid) renderCards(shopGrid, allProducts);

  const revGrid = document.getElementById("reviews-grid");
  if (revGrid) {
    revGrid.innerHTML = (data.reviews || []).length
      ? data.reviews.map(r => `<div class="card"><div><strong>${r.name}</strong><div style="color:#d99b1e;">${"★".repeat(r.rating)}</div><p style="margin-top:0.4rem;">"${r.text}"</p></div></div>`).join("")
      : "<p>No reviews yet.</p>";
  }
  renderCheckout();
}

function renderCards(container, list) {
  if (!list.length) return (container.innerHTML = "<p>No products found.</p>");
  container.innerHTML = list.map(p => {
    const vars = p.variants || [{ weight: "500g", price: 499, stock: 10 }];
    const opts = vars.map((v, i) => `<option value="${i}">${v.weight} — ₹${v.price} ${v.stock <= 0 ? '(Out of Stock)' : ''}</option>`).join("");
    const inStock = vars.some(v => Number(v.stock ?? 1) > 0);
    return `
      <div class="card">
        <div>
          <img src="${p.image || 'https://placehold.co/400x300?text=Kiva+Honey'}" alt="${p.name}" />
          <span class="tag">${p.category || 'Raw Honey'}</span>
          <h3 style="margin-top:0.4rem;">${p.name}</h3>
          <p style="font-size:0.86rem; color:var(--muted); margin:0.35rem 0;">${p.description || ''}</p>
        </div>
        <div>
          <select id="var-${p.id}">${opts}</select>
          ${inStock ? `<button class="btn" style="width:100%;" data-add="${p.id}">Add to Cart</button>` : `<button class="btn" style="width:100%;" disabled>Out of Stock</button>`}
        </div>
      </div>`;
  }).join("");

  container.querySelectorAll("[data-add]").forEach(btn => btn.addEventListener("click", () => {
    const p = allProducts.find(x => x.id === btn.dataset.add);
    const v = p.variants[document.getElementById(`var-${p.id}`).value];
    if (Number(v.stock ?? 1) <= 0) return alert("Selected jar size is out of stock.");
    addToCart({ productId: p.id, name: p.name, weight: v.weight, price: Number(v.price) });
    btn.textContent = "Added ✓";
    setTimeout(() => (btn.textContent = "Add to Cart"), 800);
  }));
}

const searchEl = document.getElementById("search-input");
const catEl = document.getElementById("category-filter");
const sortEl = document.getElementById("sort-filter");
if (searchEl) {
  const updateShop = () => {
    const q = searchEl.value.toLowerCase();
    let list = allProducts.filter(p => (catEl.value === "all" || p.category === catEl.value) && (p.name.toLowerCase().includes(q) || (p.description || "").toLowerCase().includes(q)));
    if (sortEl.value === "low") list.sort((a, b) => (a.variants?.[0]?.price || 0) - (b.variants?.[0]?.price || 0));
    if (sortEl.value === "high") list.sort((a, b) => (b.variants?.[0]?.price || 0) - (a.variants?.[0]?.price || 0));
    renderCards(document.getElementById("shop-grid"), list);
  };
  searchEl.addEventListener("input", updateShop);
  catEl.addEventListener("change", updateShop);
  sortEl.addEventListener("change", updateShop);
}

function renderCheckout() {
  const el = document.getElementById("cart-items");
  if (!el) return;
  const cart = getCart();
  el.innerHTML = cart.length ? cart.map((i, idx) => `
    <div class="row" style="border-bottom:1px solid var(--border); padding:0.45rem 0;">
      <span>${i.name} (${i.weight})</span>
      <span><button class="btn btn-sm" data-qty="${idx}" data-d="-1">-</button><strong style="margin:0 0.4rem;">${i.qty}</strong><button class="btn btn-sm" data-qty="${idx}" data-d="1">+</button><span style="margin-left:0.5rem;">₹${i.price * i.qty}</span></span>
    </div>`).join("") : "<p>Your cart is empty. <a href='shop.html'>Browse Honey</a></p>";
  el.querySelectorAll("[data-qty]").forEach(b => b.addEventListener("click", () => { changeQty(Number(b.dataset.qty), Number(b.dataset.d)); renderCheckout(); }));

  const sub = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const ship = sub === 0 || sub >= Number(settings.freeShipAbove) ? 0 : Number(settings.shipFee);
  document.getElementById("ship-label").textContent = `Shipping (Free above ₹${settings.freeShipAbove})`;
  document.getElementById("sub-total").textContent = `₹${sub}`;
  document.getElementById("discount-val").textContent = `-₹${appliedDiscount}`;
  document.getElementById("shipping-val").textContent = `₹${ship}`;
  document.getElementById("grand-total").textContent = `₹${Math.max(0, sub - appliedDiscount + ship)}`;
}

document.getElementById("apply-coupon-btn")?.addEventListener("click", async () => {
  const code = document.getElementById("coupon-code").value.trim().toUpperCase();
  const msg = document.getElementById("coupon-msg");
  const res = await fetch(`${API_URL}/api/coupons/${code}`);
  const sub = getCart().reduce((s, i) => s + i.price * i.qty, 0);
  if (!res.ok) { appliedDiscount = 0; msg.textContent = "Invalid coupon."; msg.style.color = "crimson"; }
  else {
    const c = await res.json();
    if (sub < Number(c.minOrder || 0)) { appliedDiscount = 0; msg.textContent = `Minimum order ₹${c.minOrder} required.`; msg.style.color = "crimson"; }
    else { appliedDiscount = c.type === "percent" ? Math.round((sub * c.value) / 100) : Number(c.value); msg.textContent = `Applied ${code}! Saved ₹${appliedDiscount}.`; msg.style.color = "green"; }
  }
  renderCheckout();
});

document.getElementById("checkout-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const cart = getCart();
  if (!cart.length) return alert("Your cart is empty.");
  const sub = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping = sub >= Number(settings.freeShipAbove) ? 0 : Number(settings.shipFee);
  const total = Math.max(0, sub - appliedDiscount + shipping);
  const orderId = "KIVA-" + Date.now().toString().slice(-6);
  const payMethod = document.getElementById("pay-method").value;

  await fetch(`${API_URL}/api/orders`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      orderId, items: cart, paymentMethod: payMethod, subtotal: sub, discount: appliedDiscount, shipping, total,
      customer: {
        name: document.getElementById("cust-name").value.trim(), phone: document.getElementById("cust-phone").value.trim(),
        email: document.getElementById("cust-email").value.trim(), address: document.getElementById("cust-address").value.trim(),
        pincode: document.getElementById("cust-pincode").value.trim()
      }
    })
  });
  clearCart(); renderCheckout();
  const waText = `Hi Kiva Honey! I placed Order *${orderId}* for *₹${total}* (${payMethod}).`;
  document.getElementById("order-result").innerHTML = `<div style="background:#e9f7ef;padding:1rem;border-radius:8px;color:#155724;"><strong>Order Confirmed!</strong><br/>Order ID: <b>${orderId}</b><br/><a class="btn btn-sm" style="margin-top:0.6rem;background:#25D366;" target="_blank" href="https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(waText)}">Confirm on WhatsApp</a></div>`;
  e.target.reset();
});

document.getElementById("track-order-btn")?.addEventListener("click", async () => {
  const id = document.getElementById("track-order-id").value.trim().toUpperCase();
  const res = await fetch(`${API_URL}/api/orders/${id}`);
  const el = document.getElementById("track-result");
  if (!res.ok) return (el.innerHTML = "<p style='color:crimson;'>Order not found.</p>");
  const o = await res.json();
  el.innerHTML = `<div class="card"><strong>Status: ${o.status}</strong><p>Total: ₹${o.total} (${o.paymentMethod})</p><p>Tracking: ${o.trackingNumber || "Pending dispatch"}</p></div>`;
});

document.getElementById("batch-check-btn")?.addEventListener("click", async () => {
  const code = document.getElementById("batch-code-input").value.trim().toUpperCase();
  const res = await fetch(`${API_URL}/api/batches/${code}`);
  const el = document.getElementById("batch-result");
  if (!res.ok) return (el.innerHTML = "<p style='color:crimson;'>Batch not found.</p>");
  const b = await res.json();
  el.innerHTML = `<div class="card"><strong>Batch ${code}</strong><p>Floral: ${b.floralSource} | Region: ${b.region}</p><p>Moisture: ${b.moisture}% | HMF: ${b.hmf} mg/kg</p><p>Status: <b style="color:green;">${b.labStatus}</b></p></div>`;
});

document.getElementById("b2b-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await fetch(`${API_URL}/api/inquiries`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: document.getElementById("b2b-name").value.trim(), phone: document.getElementById("b2b-phone").value.trim(), qty: document.getElementById("b2b-qty").value.trim(), message: document.getElementById("b2b-msg").value.trim() })
  });
  document.getElementById("b2b-res").textContent = "Inquiry submitted!"; e.target.reset();
});

document.getElementById("review-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await fetch(`${API_URL}/api/reviews`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: document.getElementById("rev-name").value.trim(), rating: Number(document.getElementById("rev-rating").value), text: document.getElementById("rev-text").value.trim() })
  });
  document.getElementById("rev-res").textContent = "Thank you! Your review will appear once approved."; e.target.reset();
});

initStore();
