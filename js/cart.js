const KEY = "kiva_cart_v2";
export const getCart = () => JSON.parse(localStorage.getItem(KEY) || "[]");
export const saveCart = (c) => { localStorage.setItem(KEY, JSON.stringify(c)); updateNavCount(); };

export function addToCart(item) {
  const c = getCart();
  const idx = c.findIndex(i => i.productId === item.productId && i.weight === item.weight);
  if (idx > -1) c[idx].qty += 1;
  else c.push({ ...item, qty: 1 });
  saveCart(c);
}
export function changeQty(index, delta) {
  const c = getCart();
  c[index].qty += delta;
  if (c[index].qty <= 0) c.splice(index, 1);
  saveCart(c);
}
export function clearCart() { localStorage.removeItem(KEY); updateNavCount(); }
export function updateNavCount() {
  const el = document.getElementById("nav-cart-count");
  if (el) el.textContent = getCart().reduce((s, i) => s + i.qty, 0);
}

