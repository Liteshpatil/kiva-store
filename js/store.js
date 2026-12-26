import { db } from "./firebase-config.js";
import { collection, getDocs, addDoc, doc, getDoc, setDoc, query, where, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
import { getCart, addToCart, changeQty, clearCart, updateNavCount } from "./cart.js";

updateNavCount();
let allProducts = [];
let appliedDiscount = 0;
let settings = {
  announce: "Pure Raw Indian Honey • Free Delivery on Orders Above ₹999",
  whatsapp: "919999999999",
  freeShipAbove: 999,
  shipFee: 79,
  fssai: "FSSAI Certified",
  workerUrl: ""
};

async function initStore() {
  const sSnap = await getDoc(doc(db, "settings", "store"));
  if (sSnap.exists()) settings = { ...settings, ...sSnap.data() };

  const bar = document.getElementById("announce-bar");
  if (bar) bar.textContent = settings.announce;
  const fssaiEl = document.getElementById("footer-fssai");
  if (fssaiEl) fssaiEl.textContent = settings.fssai;
  const waEl = document.getElementById("wa-float-link");
  if (waEl) waEl.href = `https://wa.me/${settings.whatsapp}?text=${encodeURIComponent("Hi Kiva Honey, I have a question about your honey.")}`;

  await loadProducts();
  await loadReviews();
  renderCheckout();
}

async function loadProducts() {
  const shopGrid = document.getElementById("shop-grid");
  const featGrid = document.getElementById("featured-grid");
  if (!shopGrid && !featGrid) return;

  const snap = await getDocs(collection(db, "products"));
  allProducts = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => p.active !== false);

  if (featGrid) renderCards(featGrid, allProducts.slice(0, 3));
  if (shopGrid) renderCards(shopGrid, allProducts);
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
          ${inStock
            ? `<button class="btn" style="width:100%;" data-add="${p.id}">Add to Cart</button>`
            : `<button class="btn" style="width:100%;" disabled>Out of Stock</button>`}
        </div>
      </div>`;
  }).join("");

  container.querySelectorAll("[data-add]").forEach(btn => {
    btn.addEventListener("click", () => {
      const p = allProducts.find(x => x.id === btn.dataset.add);
      const v = p.variants[document.getElementById(`var-${p.id}`).value];
      if (Number(v.stock ?? 1) <= 0) return alert("Selected jar size is out of stock.");
      addToCart({ productId: p.id, name: p.name, weight: v.weight, price: Number(v.price) });
      btn.textContent = "Added ✓";
      setTimeout(() => (btn.textContent = "Add to Cart"), 800);
    });
  });
}

// Shop Search, Filter & Sort
const searchEl = document.getElementById("search-input");
const catEl = document.getElementById("category-filter");
const sortEl = document.getElementById("sort-filter");
if (searchEl) {
  const updateShop = () => {
    const q = searchEl.value.toLowerCase();
    let list = allProducts.filter(p =>
      (catEl.value === "all" || p.category === catEl.value) &&
      (p.name.toLowerCase().includes(q) || (p.description || "").toLowerCase().includes(q))
    );
    if (sortEl.value === "low") list.sort((a, b) => (a.variants?.[0]?.price || 0) - (b.variants?.[0]?.price || 0));
    if (sortEl.value === "high") list.sort((a, b) => (b.variants?.[0]?.price || 0) - (a.variants?.[0]?.price || 0));
    renderCards(document.getElementById("shop-grid"), list);
  };
  searchEl.addEventListener("input", updateShop);
  catEl.addEventListener("change", updateShop);
  sortEl.addEventListener("change", updateShop);
}

// Approved Reviews
async function loadReviews() {
  const el = document.getElementById("reviews-grid");
  if (!el) return;
  const q = query(collection(db, "reviews"), where("approved", "==", true));
  const snap = await getDocs(q);
  if (snap.empty) return (el.innerHTML = "<p>No reviews yet. Be the first to review Kiva Honey!</p>");
  el.innerHTML = snap.docs.map(d => {
    const r = d.data();
    return `<div class="card"><div><strong>${r.name}</strong><div style="color:#d99b1e;">${"★".repeat(r.rating)}</div><p style="margin-top:0.4rem;">"${r.text}"</p></div></div>`;
  }).join("");
}

// Checkout Rendering
function renderCheckout() {
  const el = document.getElementById("cart-items");
  if (!el) return;
  const cart = getCart();
  if (!cart.length) {
    el.innerHTML = "<p>Your cart is empty. <a href='shop.html'>Browse Honey</a></p>";
  } else {
    el.innerHTML = cart.map((i, idx) => `
      <div class="row" style="border-bottom:1px solid var(--border); padding:0.45rem 0;">
        <span>${i.name} (${i.weight})</span>
        <span>
          <button class="btn btn-sm" data-qty="${idx}" data-d="-1">-</button>
          <strong style="margin:0 0.4rem;">${i.qty}</strong>
          <button class="btn btn-sm" data-qty="${idx}" data-d="1">+</button>
          <span style="margin-left:0.5rem;">₹${i.price * i.qty}</span>
        </span>
      </div>`).join("");
    el.querySelectorAll("[data-qty]").forEach(b => b.addEventListener("click", () => {
      changeQty(Number(b.dataset.qty), Number(b.dataset.d));
      renderCheckout();
    }));
  }

  const sub = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const ship = sub === 0 || sub >= Number(settings.freeShipAbove) ? 0 : Number(settings.shipFee);
  const total = Math.max(0, sub - appliedDiscount + ship);

  document.getElementById("ship-label").textContent = `Shipping (Free above ₹${settings.freeShipAbove})`;
  document.getElementById("sub-total").textContent = `₹${sub}`;
  document.getElementById("discount-val").textContent = `-₹${appliedDiscount}`;
  document.getElementById("shipping-val").textContent = `₹${ship}`;
  document.getElementById("grand-total").textContent = `₹${total}`;
}

document.getElementById("apply-coupon-btn")?.addEventListener("click", async () => {
  const code = document.getElementById("coupon-code").value.trim().toUpperCase();
  const msg = document.getElementById("coupon-msg");
  const snap = await getDoc(doc(db, "coupons", code));
  const sub = getCart().reduce((s, i) => s + i.price * i.qty, 0);
  if (!snap.exists() || !snap.data().active || sub < Number(snap.data().minOrder || 0)) {
    appliedDiscount = 0;
    msg.textContent = "Invalid coupon or minimum order not met.";
    msg.style.color = "crimson";
  } else {
    const c = snap.data();
    appliedDiscount = c.type === "percent" ? Math.round((sub * c.value) / 100) : Number(c.value);
    msg.textContent = `Applied ${code}! Saved ₹${appliedDiscount}.`;
    msg.style.color = "green";
  }
  renderCheckout();
});

// Place Order (COD / Manual UPI / Razorpay)
document.getElementById("checkout-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const cart = getCart();
  if (!cart.length) return alert("Your cart is empty.");

  const sub = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping = sub >= Number(settings.freeShipAbove) ? 0 : Number(settings.shipFee);
  const total = Math.max(0, sub - appliedDiscount + shipping);
  const payMethod = document.getElementById("pay-method").value;
  const orderId = "KIVA-" + Date.now().toString().slice(-6);

  const orderData = {
    orderId,
    customer: {
      name: document.getElementById("cust-name").value.trim(),
      phone: document.getElementById("cust-phone").value.trim(),
      email: document.getElementById("cust-email").value.trim(),
      address: document.getElementById("cust-address").value.trim(),
      pincode: document.getElementById("cust-pincode").value.trim()
    },
    items: cart, paymentMethod: payMethod, paymentStatus: "Pending",
    subtotal: sub, discount: appliedDiscount, shipping, total,
    status: "Pending", trackingNumber: "", createdAt: serverTimestamp()
  };

  const finalizeOrder = async (extra = {}) => {
    await setDoc(doc(db, "orders", orderId), { ...orderData, ...extra });
    clearCart();
    renderCheckout();
    const waText = `Hi Kiva Honey! I placed Order *${orderId}* for *₹${total}* (${payMethod}).`;
    document.getElementById("order-result").innerHTML = `
      <div style="background:#e9f7ef; padding:1rem; border-radius:8px; color:#155724;">
        <strong>Order Confirmed!</strong><br/>Order ID: <b>${orderId}</b><br/>
        <a class="btn btn-sm" style="margin-top:0.6rem; background:#25D366;" target="_blank" href="https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(waText)}">Confirm on WhatsApp</a>
      </div>`;
    e.target.reset();
  };

  if (payMethod === "RAZORPAY") {
    if (!settings.workerUrl) return alert("Online payment is not configured yet. Please choose COD or Manual UPI.");
    const res = await fetch(`${settings.workerUrl}/create-order`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: total, receipt: orderId })
    });
    const rzpOrder = await res.json();
    new Razorpay({
      key: rzpOrder.key_id, amount: rzpOrder.amount, currency: "INR",
      name: "Kiva Honey", description: `Order ${orderId}`, order_id: rzpOrder.id,
      prefill: { name: orderData.customer.name, contact: orderData.customer.phone, email: orderData.customer.email },
      handler: async (resp) => {
        const vRes = await fetch(`${settings.workerUrl}/verify-payment`, {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(resp)
        });
        const vData = await vRes.json();
        if (vData.verified) await finalizeOrder({ paymentStatus: "Paid", razorpayPaymentId: resp.razorpay_payment_id });
        else alert("Payment verification failed. Contact support.");
      }
    }).open();
  } else {
    await finalizeOrder();
  }
});

// Track, Batch Check, B2B Inquiry & Reviews
document.getElementById("track-order-btn")?.addEventListener("click", async () => {
  const id = document.getElementById("track-order-id").value.trim().toUpperCase();
  const snap = await getDoc(doc(db, "orders", id));
  const el = document.getElementById("track-result");
  if (!snap.exists()) return (el.innerHTML = "<p style='color:crimson;'>Order not found.</p>");
  const o = snap.data();
  el.innerHTML = `<div class="card"><strong>Status: ${o.status}</strong><p>Payment: ${o.paymentMethod} (${o.paymentStatus})</p><p>Total: ₹${o.total}</p><p>Tracking: ${o.trackingNumber || "Pending dispatch"}</p></div>`;
});

document.getElementById("batch-check-btn")?.addEventListener("click", async () => {
  const code = document.getElementById("batch-code-input").value.trim().toUpperCase();
  const snap = await getDoc(doc(db, "batches", code));
  const el = document.getElementById("batch-result");
  if (!snap.exists()) return (el.innerHTML = "<p style='color:crimson;'>Batch not found.</p>");
  const b = snap.data();
  el.innerHTML = `<div class="card"><strong>Batch ${code}</strong><p>Floral: ${b.floralSource} | Region: ${b.region}</p><p>Moisture: ${b.moisture}% | HMF: ${b.hmf} mg/kg</p><p>Status: <b style="color:green;">${b.labStatus}</b></p>${b.reportUrl ? `<a href="${b.reportUrl}" target="_blank">View Lab PDF</a>` : ''}</div>`;
});

document.getElementById("b2b-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "inquiries"), {
    name: document.getElementById("b2b-name").value.trim(),
    phone: document.getElementById("b2b-phone").value.trim(),
    qty: document.getElementById("b2b-qty").value.trim(),
    message: document.getElementById("b2b-msg").value.trim(),
    createdAt: serverTimestamp()
  });
  document.getElementById("b2b-res").textContent = "Inquiry submitted! Our team will contact you shortly.";
  e.target.reset();
});

document.getElementById("review-form")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  await addDoc(collection(db, "reviews"), {
    name: document.getElementById("rev-name").value.trim(),
    rating: Number(document.getElementById("rev-rating").value),
    text: document.getElementById("rev-text").value.trim(),
    approved: false, createdAt: serverTimestamp()
  });
  document.getElementById("rev-res").textContent = "Thank you! Your review will appear once approved.";
  e.target.reset();
});

initStore();

