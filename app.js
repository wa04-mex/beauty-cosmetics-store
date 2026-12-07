import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from "./config.js";

const $ = (id) => document.getElementById(id);
const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
let cart = [];

$("year").textContent = new Date().getFullYear();

function productName(p) { return p.name ?? p.title ?? p.product_name ?? "สินค้า Beauty&Cosmetics"; }
function productPrice(p) { return Number(p.price ?? p.sale_price ?? 0); }
function productImage(p) { return p.image_url ?? p.image ?? p.image_path ?? ""; }

async function loadProducts() {
  const status = $("connection-status");
  const grid = $("product-grid");
  try {
    const { data, error } = await supabase.from("products").select("*").limit(12);
    if (error) throw error;
    status.textContent = "เชื่อมต่อฐานข้อมูลแล้ว";
    status.style.color = "#548b6a";
    if (!data?.length) {
      grid.innerHTML = '<div class="empty">เชื่อมต่อฐานข้อมูลสำเร็จ แต่ยังไม่มีสินค้าในตาราง products</div>';
      return;
    }
    grid.innerHTML = data.map((p, i) => {
      const name = escapeHtml(productName(p));
      const price = productPrice(p);
      const image = productImage(p);
      return `<article class="product-card">
        <div class="product-image">${image ? `<img src="${escapeAttr(image)}" alt="${name}" onerror="this.remove()">` : "✿"}</div>
        <div class="product-info"><h3>${name}</h3><p>${escapeHtml(p.description ?? "ไอเท็มความงามสำหรับคุณ")}</p>
        <div class="product-bottom"><span class="price">${price ? "฿" + price.toLocaleString("th-TH") : "สอบถามราคา"}</span>
        <button class="add-btn" data-add="${i}">+ เพิ่มลงตะกร้า</button></div></div></article>`;
    }).join("");
    grid.querySelectorAll("[data-add]").forEach(btn => btn.addEventListener("click", () => addToCart(data[Number(btn.dataset.add)])));
  } catch (err) {
    status.textContent = "ยังเชื่อมต่อฐานข้อมูลไม่ได้";
    status.style.color = "#b45b77";
    grid.innerHTML = `<div class="empty">ยังโหลดสินค้าไม่ได้ค่ะ กรุณาตรวจสอบไฟล์ config.js และสิทธิ์การอ่านตาราง products<br><small>${escapeHtml(err.message || "Connection error")}</small></div>`;
  }
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function escapeAttr(s) { return escapeHtml(s); }
function addToCart(p) { const found = cart.find(x => x.id === p.id); if (found) found.qty++; else cart.push({...p, qty:1}); renderCart(); }
function renderCart() {
  $("cart-count").textContent = cart.reduce((n,p)=>n+p.qty,0);
  $("cart-items").innerHTML = cart.length ? cart.map(p=>`<div class="cart-line"><span>${escapeHtml(productName(p))} × ${p.qty}</span><b>฿${(productPrice(p)*p.qty).toLocaleString("th-TH")}</b></div>`).join("") : "ยังไม่มีสินค้าในตะกร้า";
  $("cart-total").textContent = "฿" + cart.reduce((n,p)=>n+productPrice(p)*p.qty,0).toLocaleString("th-TH");
}
$("cart-button").addEventListener("click", () => $("cart-dialog").showModal());
$("#checkout-button").addEventListener("click", async () => {
  try {
    if (cart.length === 0) {
      alert("กรุณาเลือกสินค้าก่อนสั่งซื้อ");
      return;
    }

    const { data: { user }, error: authError } =
      await supabase.auth.getUser();

    if (authError) throw authError;

    if (!user) {
      alert("กรุณาเข้าสู่ระบบก่อนสั่งซื้อ");
      $("#account-dialog").showModal();
      return;
    }

    const shipping_name = prompt("ชื่อผู้รับสินค้า");
    if (!shipping_name) return;

    const shipping_phone = prompt("เบอร์โทรศัพท์");
    if (!shipping_phone) return;

    const shipping_address = prompt("ที่อยู่จัดส่ง");
    if (!shipping_address) return;

    const total = cart.reduce(
      (sum, item) => sum + productPrice(item.p) * item.qty,
      0
    );

    const { data: order, error } = await supabase
      .from("orders")
      .insert([{
        order_number: "ORD-" + Date.now(),
        user_id: user.id,
        total: total,
        status: "pending",
        shipping_name,
        shipping_phone,
        shipping_address
      }])
      .select()
      .single();

    if (error) throw error;

    const items = cart.map(item => ({
      order_id: order.id,
      product_id: item.p.id,
      product_name: productName(item.p),
      price: productPrice(item.p),
      quantity: item.qty
    }));

    const { error: itemError } = await supabase
      .from("order_items")
      .insert(items);

    if (itemError) throw itemError;

    cart = [];
    renderCart();
    $("#cart-dialog").close();

    alert("สั่งซื้อสำเร็จ เลขที่คำสั่งซื้อ: " + order.order_number);

  } catch (error) {
    console.error(error);
    alert("สั่งซื้อไม่สำเร็จ: " + error.message);
  }
});
$("account-button").addEventListener("click", async () => {
  const { data: { user } } = await supabase.auth.getUser();
  if (user) { $("auth-message").textContent = `เข้าสู่ระบบแล้ว: ${user.email}`; }
  $("account-dialog").showModal();
});
$("login-button").addEventListener("click", async (e) => {
  e.preventDefault();
  $("auth-message").textContent = "กำลังเข้าสู่ระบบ…";
  const { error } = await supabase.auth.signInWithPassword({ email: $("email").value, password: $("password").value });
  $("auth-message").textContent = error ? error.message : "เข้าสู่ระบบสำเร็จ";
  if (!error) $("account-button").textContent = "บัญชีของฉัน";
});
$("signup-button").addEventListener("click", async () => {
  $("auth-message").textContent = "หากต้องการสมัครสมาชิก ให้ใช้อีเมลและรหัสผ่านแล้วกดสมัครผ่านระบบ Auth ในขั้นตอนถัดไป";
});
supabase.auth.onAuthStateChange((_event, session) => {
  $("account-button").textContent = session?.user ? "บัญชีของฉัน" : "เข้าสู่ระบบ";
});
loadProducts();
