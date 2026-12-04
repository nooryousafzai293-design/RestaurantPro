// POS - FIXED - Menu from Supabase + Dual Save (Supabase + Local) + Thermal Receipt
const SUPABASE_URL = "https://ryixnwawmtglcibjmhjh.supabase.co";
const SUPABASE_KEY = "sb_publishable_zcD4aBCDk1yz8RFD1JoBqA_aToCuo7k";
let supabaseClient = null;
if (window.supabase) supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

function getRestaurantId(){
  return localStorage.getItem("restaurantpro_restaurant_id") || localStorage.getItem("restaurant_id") || localStorage.getItem("currentRestaurantId");
}

let allFoods = [];
let allCategories = [];
let selectedCategory = "all";
let cart = [];
window.cart = cart;
let selectedPayment = "cash";
let pendingFood = null;

document.addEventListener("DOMContentLoaded", async () => {
  const rid = getRestaurantId();
  if(!rid){ window.location.href="login.html"; return; }
  await loadPOSData();
  setupPOSListeners();
});

function syncWindowCart(){ window.cart = cart; }

function setupPOSListeners(){
  const search = document.getElementById("posSearch");
  if(search) search.addEventListener("input", () => renderProducts());
  const disc = document.getElementById("discount");
  if(disc) disc.addEventListener("input", updateBill);
  const tax = document.getElementById("taxRate");
  if(tax) tax.addEventListener("input", updateBill);
  document.querySelectorAll(".payment-method").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      document.querySelectorAll(".payment-method").forEach(b=>b.classList.remove("active"));
      btn.classList.add("active");
      selectedPayment = btn.dataset.payment;
    });
  });
  const orderType = document.getElementById("orderType");
  if(orderType) orderType.addEventListener("change", ()=>{
    document.getElementById("tableField").style.display = orderType.value==="dine-in" ? "block" : "none";
  });
}

async function loadPOSData(){
  const rid = getRestaurantId();
  const { data: cats } = await supabaseClient.from("categories").select("*").eq("restaurant_id", rid).order("created_at");
  const { data: foods } = await supabaseClient.from("menu_items").select("*").eq("restaurant_id", rid).order("created_at", {ascending:false});
  allCategories = cats || [];
  allFoods = foods || [];
  renderCategories();
  renderProducts();
  try{
    const { data: custs } = await supabaseClient.from("customers").select("phone").eq("restaurant_id", rid);
    const list = document.getElementById("customerPhoneList");
    if(list && custs) list.innerHTML = custs.map(c=>`<option value="${c.phone}">`).join("");
  }catch(e){}
}

function renderCategories(){
  const wrap = document.getElementById("posCategories");
  if(!wrap) return;
  let html = `<button class="pos-cat-btn ${selectedCategory==="all"?"active":""}" onclick="filterCategory('all')">All</button>`;
  allCategories.forEach(c=>{
    html += `<button class="pos-cat-btn ${selectedCategory===c.id?"active":""}" onclick="filterCategory('${c.id}')">${c.name}</button>`;
  });
  wrap.innerHTML = html;
}
function filterCategory(id){ selectedCategory = id; renderCategories(); renderProducts(); }

function renderProducts(){
  const box = document.getElementById("posProducts");
  if(!box) return;
  const q = (document.getElementById("posSearch")?.value || "").toLowerCase();
  let list = allFoods.filter(f => (selectedCategory==="all" || f.category_id===selectedCategory) && f.name.toLowerCase().includes(q));
  if(list.length===0){ box.innerHTML = `<p style="padding:20px">No items found. Please add items in Menu first.</p>`; return; }
  box.innerHTML = list.map(f=>{
    const opts = f.options || [];
    const firstPrice = opts.length ? opts[0].price : 0;
    return `<div class="pos-product-card" onclick="openPriceModal('${f.id}')">
      <div class="pos-product-emoji">🍽️</div>
      <h4>${f.name}</h4>
      <span>${opts.length ? opts.map(o=>o.name).join(" / ") : ""}</span>
      <strong>Rs. ${Number(firstPrice).toLocaleString()}</strong>
    </div>`;
  }).join("");
}

function openPriceModal(foodId){
  const food = allFoods.find(f=>String(f.id)===String(foodId));
  if(!food) return;
  pendingFood = food;
  const opts = food.options || [];
  document.getElementById("priceModalFoodName").textContent = food.name;
  const box = document.getElementById("priceOptions");
  if(opts.length===0){ addToCart(food, {name:"Standard", price:0}); return; }
  if(opts.length===1){ addToCart(food, opts[0]); return; }
  box.innerHTML = opts.map(o=>`<button class="price-option-btn" onclick="selectPriceOption('${o.name}', ${o.price})">${o.name} - Rs. ${Number(o.price).toLocaleString()}</button>`).join("");
  document.getElementById("priceModal").classList.add("show");
  document.getElementById("priceModal").style.display = "flex";
}
function selectPriceOption(name, price){
  if(pendingFood) addToCart(pendingFood, {name, price});
  closePriceModal();
}
function closePriceModal(){
  const m = document.getElementById("priceModal");
  if(m){ m.classList.remove("show"); m.style.display="none"; }
}

function addToCart(food, opt){
  const found = cart.find(i=>i.foodId===food.id && i.variant===opt.name);
  if(found) found.qty++;
  else cart.push({foodId:food.id, name:food.name, variant:opt.name, price:Number(opt.price), qty:1, quantity:1});
  syncWindowCart();
  renderCart();
}

function renderCart(){
  if(window.cart && window.cart !== cart){
    window.cart.forEach(function(it){
      if(!cart.includes(it)) cart.push(it);
    });
    window.cart = cart;
  }
  const box = document.getElementById("cartItems");
  document.getElementById("cartItemCount").textContent = cart.reduce((s,i)=>s+(i.qty||i.quantity||1),0) + " items";
  if(cart.length===0){ box.innerHTML = `<p style="text-align:center;color:#999;padding:20px">Cart is empty</p>`; updateBill(); return; }
  box.innerHTML = cart.map((item,idx)=>`
    <div class="cart-item">
      <div><strong>${item.name}</strong><br><small>${item.variant||""} - Rs. ${item.price}</small></div>
      <div class="qty-controls">
        <button onclick="changeQty(${idx},-1)">-</button><span>${item.qty||item.quantity||1}</span><button onclick="changeQty(${idx},1)">+</button>
      </div>
      <strong>Rs. ${((item.price*(item.qty||item.quantity||1))).toLocaleString()}</strong>
      <button onclick="removeCartItem(${idx})">×</button>
    </div>`).join("");
  updateBill();
}
function changeQty(idx, d){
  cart[idx].qty = (cart[idx].qty||cart[idx].quantity||1) + d;
  cart[idx].quantity = cart[idx].qty;
  if(cart[idx].qty<=0) cart.splice(idx,1);
  syncWindowCart();
  renderCart();
}
function removeCartItem(idx){ cart.splice(idx,1); syncWindowCart(); renderCart(); }
function clearCart(){ cart=[]; window.cart = cart; renderCart(); }

function updateBill(){
  const sub = cart.reduce((s,i)=>s+i.price*(i.qty||i.quantity||1),0);
  const disc = Number(document.getElementById("discount")?.value || 0);
  const taxRate = Number(document.getElementById("taxRate")?.value || 0);
  const taxAmt = (sub - disc) * taxRate / 100;
  const grand = sub - disc + taxAmt;
  document.getElementById("subtotal").textContent = "Rs. " + sub.toLocaleString();
  document.getElementById("taxAmount").textContent = "Rs. " + Math.round(taxAmt).toLocaleString();
  document.getElementById("grandTotal").textContent = "Rs. " + Math.round(grand).toLocaleString();
  return {sub, disc, taxAmt, grand};
}

async function completeOrder(){
  if(cart.length===0){ alert("Cart is empty!"); return; }
  if(!confirm("Are you sure you want to complete this order?")) return;
  const rid = getRestaurantId();
  const {sub, disc, taxAmt, grand} = updateBill();
  const orderTypeVal = document.getElementById("orderType").value;
  const custName = document.getElementById("customerName").value || "Walk-in";
  const custPhone = document.getElementById("customerPhone").value || null;
  const tableNo = document.getElementById("tableNumber").value || null;
  const orderNumber = "ORD-" + Date.now().toString().slice(-6);
  const nowISO = new Date().toISOString();
  const cartForSupabase = cart.map(i=>({ foodId: i.foodId||null, name: i.name, variant: i.variant||"", price: Number(i.price), qty: (i.qty||i.quantity||1), quantity: (i.qty||i.quantity||1) }));
  const orderData = {
    restaurant_id: rid,
    order_type: orderTypeVal,
    table_no: tableNo,
    customer_name: custName,
    customer_phone: custPhone,
    items: cartForSupabase,
    subtotal: sub, discount: disc, tax: taxAmt, total: grand,
    payment_method: selectedPayment,
    status: "pending",
    created_at: nowISO
  };
  const { error } = await supabaseClient.from("orders").insert([orderData]);
  if(error){ alert("Order could not be saved: " + error.message); return; }
  try{
    const localOrder = {
      id: "local_" + Date.now(),
      orderNumber: orderNumber,
      customerName: custName,
      customerPhone: custPhone || "",
      orderType: orderTypeVal,
      tableNumber: tableNo || "",
      items: cart.map(i=>({ name: i.name, optionName: i.variant||"", price: Number(i.price), quantity: (i.qty||i.quantity||1), qty: (i.qty||i.quantity||1) })),
      subtotal: sub,
      discount: disc,
      taxAmount: taxAmt,
      taxRate: Number(document.getElementById("taxRate")?.value || 0),
      grandTotal: grand,
      total: grand,
      paymentMethod: selectedPayment,
      payment_method: selectedPayment,
      status: "pending",
      date: nowISO,
      created_at: nowISO,
      createdAt: nowISO
    };
    const existing = JSON.parse(localStorage.getItem("restaurantpro_orders") || "[]");
    existing.unshift(localOrder);
    localStorage.setItem("restaurantpro_orders", JSON.stringify(existing));
  }catch(e){ console.log("Local save failed", e); }

  // Print Thermal Receipt - Cart clear karne se PEHLE print karo
  printCurrentBill(orderData, cart);
  alert("Order Completed! Sent to Kitchen. Total: Rs. " + Math.round(grand).toLocaleString());
  clearCart();
  document.getElementById("customerName").value="";
  document.getElementById("customerPhone").value="";
}

// PRINT - FIXED: Thermal Receipt 80mm - Jaisa Restaurant me milta hai
function printCurrentBill(lastOrder, cartSnapshot){
  const useCart = cartSnapshot || cart;
  const order = lastOrder || {
    customer_name: document.getElementById("customerName")?.value || "Walk-in",
    table_no: document.getElementById("tableNumber")?.value || "-",
    order_type: document.getElementById("orderType")?.value || "",
    payment_method: selectedPayment
  };
  if(useCart.length===0 && !lastOrder){ alert("Please add items first"); return; }
  const {sub, disc, taxAmt, grand} = updateBill();
  // Agar cartSnapshot hai to us se totals lo, warna updateBill se
  let finalSub = sub, finalDisc = disc, finalTax = taxAmt, finalGrand = grand;
  if(cartSnapshot){
    finalSub = cartSnapshot.reduce((s,i)=>s+i.price*(i.qty||i.quantity||1),0);
    finalTax = (finalSub - finalDisc) * Number(document.getElementById("taxRate")?.value || 0) / 100;
    finalGrand = finalSub - finalDisc + finalTax;
  }
  const restName = localStorage.getItem("restaurantpro_restaurant_name") || localStorage.getItem("restaurant_name") || "RestaurantPro";
  const restLogo = localStorage.getItem("restaurantpro_restaurant_logo") || localStorage.getItem("restaurant_logo") || localStorage.getItem("restaurantpro_logo") || localStorage.getItem("restaurantLogo") || "";
  const restPhone = localStorage.getItem("restaurantpro_restaurant_phone") || localStorage.getItem("restaurant_phone") || "";
  const restAddress = localStorage.getItem("restaurantpro_restaurant_address") || localStorage.getItem("restaurant_address") || "";
  let settingsLogo = "";
  try{ const s = JSON.parse(localStorage.getItem("restaurantpro_settings") || localStorage.getItem("settings") || "{}"); settingsLogo = s.logo || s.restaurantLogo || s.image || ""; }catch(e){}
  const finalLogo = restLogo || settingsLogo;

  const itemsHtml = useCart.map(i=>`
    <tr><td>${i.name} (${i.variant||""})<br><small>${i.qty||i.quantity||1} x Rs.${Number(i.price).toLocaleString()}</small></td>
    <td style="text-align:right">Rs.${(i.price*(i.qty||i.quantity||1)).toLocaleString()}</td></tr>`).join("");

  const billWindow = window.open("", "_blank", "width=400,height=650");
  if(!billWindow){ alert("Please allow popups to print bill."); return; }
  billWindow.document.write(`<!DOCTYPE html><html><head><title>${restName} Bill</title><style>
    @page{ size:80mm auto; margin:0; }
    *{box-sizing:border-box}
    body{font-family:'Courier New',monospace;width:300px;margin:0 auto;padding:8px;color:#000;font-size:12px}
    .logo-wrap{text-align:center;margin-bottom:4px}.logo-wrap img{width:60px;height:60px;object-fit:cover;border-radius:50%}
    .restaurant-name{text-align:center;font-size:18px;font-weight:bold;margin:2px 0}
    .restaurant-subtitle{text-align:center;color:#333;font-size:10px;line-height:1.4;margin-bottom:8px}
    .line{border-top:1px dashed #000;margin:8px 0}
    .info{font-size:11px;line-height:1.6}
    table{width:100%;border-collapse:collapse;margin-top:8px}
    th{text-align:left;border-bottom:1px solid #000;padding:4px 0;font-size:11px}
    td{padding:5px 0;vertical-align:top;font-size:11px}
    td:last-child,th:last-child{text-align:right}
    small{color:#333;font-size:10px}
    .total{display:flex;justify-content:space-between;padding:4px 0;font-size:12px}
    .grand{border-top:1px solid #000;padding-top:8px;margin-top:4px;font-size:16px;font-weight:bold}
    .thank{text-align:center;margin-top:16px;color:#000;font-size:11px;line-height:1.5}
    @media print{ body{width:100%;padding:0} }
  </style></head><body>
    ${finalLogo ? `<div class="logo-wrap"><img src="${finalLogo}" /></div>` : `<div class="logo-wrap" style="font-size:32px;">🍽️</div>`}
    <div class="restaurant-name">${restName}</div>
    <div class="restaurant-subtitle">Restaurant Management ${restPhone ? "<br>"+restPhone : ""} ${restAddress ? "<br>"+restAddress : ""}</div>
    <div class="line"></div>
    <div class="info">Customer: ${order.customer_name}<br>
    Table: ${order.table_no || "-"} | Type: ${order.order_type}<br>
    Date: ${new Date().toLocaleString("en-PK")}<br>
    Payment: ${order.payment_method}</div>
    <div class="line"></div>
    <table><thead><tr><th>Item</th><th>Amount</th></tr></thead><tbody>${itemsHtml}</tbody></table>
    <div class="line"></div>
    <div class="total"><span>Subtotal</span><strong>Rs.${finalSub.toLocaleString()}</strong></div>
    <div class="total"><span>Discount</span><strong>Rs.${finalDisc}</strong></div>
    <div class="total"><span>Tax</span><strong>Rs.${Math.round(finalTax)}</strong></div>
    <div class="total grand"><span>TOTAL</span><strong>Rs.${Math.round(finalGrand).toLocaleString()}</strong></div>
    <div class="line"></div>
    <div class="thank">Thank You! Visit Again<br>Please come again.</div>
  </body></html>`);
  billWindow.document.close();
  billWindow.focus();
  setTimeout(function(){ billWindow.print(); }, 300);
}

async function doLogout(){
  if(!confirm("Are you sure you want to logout?")) return;
  try{ await supabaseClient.auth.signOut(); }catch(e){ console.log(e); }
  localStorage.clear();
  sessionStorage.clear();
  window.location.replace("login.html");
}
