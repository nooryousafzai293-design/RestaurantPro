const ORDER_KEY = "restaurantpro_orders";
const SUPABASE_URL_O = "https://ryixnwawmtglcibjmhjh.supabase.co";
const SUPABASE_KEY_O = "sb_publishable_zcD4aBCDk1yz8RFD1JoBqA_aToCuo7k";
let selectedOrder = null;
let allOrdersCache = [];

document.addEventListener("DOMContentLoaded", async function () {
    await loadAllOrders();
    renderOrders();
    setupSearch();
    setupFilter();
});

async function loadAllOrders(){
    const local = getLocalOrders();
    let supa = [];
    try{
        if(!window.supabase){
            await new Promise(function(res){
                const s=document.createElement("script");
                s.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
                s.onload=res; s.onerror=res; document.head.appendChild(s);
            });
        }
        if(window.supabase){
            const client = window.supabase.createClient(SUPABASE_URL_O, SUPABASE_KEY_O);
            const rid = localStorage.getItem("restaurantpro_restaurant_id");
            let q = client.from("orders").select("*").order("created_at", {ascending:false}).limit(500);
            if(rid) q = q.eq("restaurant_id", rid);
            const { data, error } = await q;
            if(!error && Array.isArray(data)){ supa = data.map(normalizeSupaOrder); }
        }
    }catch(e){ console.log(e); }
    const merged = [...supa];
    local.forEach(function(lo){
        const dup = merged.some(function(m){ return m.grandTotal === lo.grandTotal && String(m.date) === String(lo.date) && m.customerName === lo.customerName; });
        if(!dup) merged.push(lo);
    });
    allOrdersCache = merged;
}

function normalizeSupaOrder(o){
    let items = o.items || [];
    if(typeof items === "string"){ try{ items = JSON.parse(items); }catch(e){ items=[]; } }
    if(!Array.isArray(items)) items=[];
    items = items.map(function(it){ return { name: it.name||"Item", optionName: it.variant||it.optionName||"", price: Number(it.price||0), quantity: Number(it.quantity||it.qty||1), qty: Number(it.quantity||it.qty||1) }; });
    return {
        id: String(o.id),
        orderNumber: "ORD-" + String(o.id).slice(-6),
        customerName: o.customer_name || o.customerName || "Walk-in Customer",
        customerPhone: o.customer_phone || o.customerPhone || "",
        orderType: o.order_type || o.orderType || "dine-in",
        tableNumber: o.table_no || o.tableNumber || "",
        items: items,
        subtotal: Number(o.subtotal||0),
        discount: Number(o.discount||0),
        taxAmount: Number(o.tax||o.taxAmount||0),
        taxRate: 0,
        grandTotal: Number(o.total||o.grandTotal||0),
        paymentMethod: o.payment_method || o.paymentMethod || "cash",
        status: o.status || "pending",
        date: o.created_at || o.date,
    };
}

function getLocalOrders(){ try{ return JSON.parse(localStorage.getItem(ORDER_KEY)) || []; }catch(e){ return []; } }
function getOrders(){ return allOrdersCache.length ? allOrdersCache : getLocalOrders(); }
function setupSearch(){ const search = document.getElementById("ordersSearch"); if (!search) return; search.addEventListener("input", function () { renderOrders(); }); }
function setupFilter(){ const filter = document.getElementById("orderFilter"); if (!filter) return; filter.addEventListener("change", function () { renderOrders(); }); }

function renderOrders() {
    const tbody = document.getElementById("ordersTableBody");
    const empty = document.getElementById("ordersEmpty");
    if (!tbody) return;
    let orders = getOrders();
    const searchInput = document.getElementById("ordersSearch");
    const filter = document.getElementById("orderFilter");
    const search = searchInput ? searchInput.value.toLowerCase().trim() : "";
    const filterValue = filter ? filter.value : "all";
    if (search) {
        orders = orders.filter(function (order) {
            const customer = order.customerName || "";
            const phone = order.customerPhone || "";
            const orderNumber = order.orderNumber || "";
            return (orderNumber.toLowerCase().includes(search) || customer.toLowerCase().includes(search) || phone.toLowerCase().includes(search));
        });
    }
    if (filterValue === "today") { orders = orders.filter(function (order) { return isToday(order.date); }); }
    if (filterValue === "dine-in" || filterValue === "takeaway" || filterValue === "delivery") {
        orders = orders.filter(function (order) { return (order.orderType === filterValue); });
    }
    orders.sort(function (a, b) { return (new Date(b.date) - new Date(a.date)); });
    tbody.innerHTML = "";
    if (orders.length === 0) { if(empty) empty.classList.remove("hidden"); }
    else { if(empty) empty.classList.add("hidden"); orders.forEach(function (order) { tbody.appendChild(createOrderRow(order)); }); }
    updateStats();
}

function createOrderRow(order) {
    const tr = document.createElement("tr");
    const customerName = order.customerName || "Walk-in Customer";
    const phone = order.customerPhone || "";
    const itemCount = order.items ? order.items.reduce(function (total, item) { return (total + Number(item.quantity||item.qty||1)); }, 0) : 0;
    const typeName = formatOrderType(order.orderType);
    const paymentName = formatPayment(order.paymentMethod);
    const date = formatDate(order.date);
    const status = String(order.status || "new").toLowerCase();
    // Kitchen status mapping: pending = New, preparing = Preparing, ready/completed = Ready/Completed
    const statusNames = { new: "New", pending: "New", preparing: "Preparing", ready: "Ready", completed: "Completed" };
    const statusLabel = statusNames[status] || status;
    const statusClass = status === "pending" ? "new" : status;
    tr.innerHTML = `
        <td><span class="order-number" onclick="openOrderModal('${order.id}')">${escapeHTML(order.orderNumber)}</span></td>
        <td><div class="customer-name">${escapeHTML(customerName)}</div>${phone ? `<div class="customer-phone">${escapeHTML(phone)}</div>` : ""}</td>
        <td><span class="order-type ${order.orderType}">${typeName}</span></td>
        <td><span class="items-count">${itemCount} ${itemCount === 1 ? " item" : " items"}</span></td>
        <td><span class="payment-badge ${order.paymentMethod}">${paymentIcon(order.paymentMethod)} ${paymentName}</span></td>
        <td><span class="order-status ${escapeHTML(statusClass)}">${escapeHTML(statusLabel)}</span></td>
        <td><span class="order-total">Rs. ${Number(order.grandTotal).toLocaleString()}</span></td>
        <td><div class="order-date">${date}</div></td>
        <td><button type="button" class="view-order-button" onclick="openOrderModal('${order.id}')">View</button></td>
    `;
    return tr;
}

function updateStats() {
    const orders = getOrders();
    const totalOrders = orders.length;
    const totalSales = orders.reduce(function (total, order) { return (total + Number(order.grandTotal||0)); }, 0);
    const todayOrders = orders.filter(function (order) { return isToday(order.date); });
    const todaySales = todayOrders.reduce(function (total, order) { return (total + Number(order.grandTotal||0)); }, 0);
    const el1 = document.getElementById("totalOrders"); if(el1) el1.textContent = totalOrders;
    const el2 = document.getElementById("totalSales"); if(el2) el2.textContent = formatMoney(totalSales);
    const el3 = document.getElementById("todayOrders"); if(el3) el3.textContent = todayOrders.length;
    const el4 = document.getElementById("todaySales"); if(el4) el4.textContent = formatMoney(todaySales);
}

function openOrderModal(orderId) {
    const orders = getOrders();
    selectedOrder = orders.find(function (order) { return (String(order.id) === String(orderId)); });
    if (!selectedOrder) { alert("Order not found."); return; }
    document.getElementById("modalOrderNumber").textContent = selectedOrder.orderNumber;
    const content = document.getElementById("orderModalContent");
    const order = selectedOrder;
    const customerName = order.customerName || "Walk-in Customer";
    const phone = order.customerPhone || "Not provided";
    const table = order.tableNumber || "N/A";
    let itemsHTML = "";
    order.items.forEach(function (item) {
        const itemTotal = Number(item.price) * Number(item.quantity||item.qty||1);
        itemsHTML += `<div class="modal-item-row"><div><div class="modal-item-name">${escapeHTML(item.name)}</div><div class="modal-item-option">${escapeHTML(item.optionName||"")}</div></div><div class="modal-item-quantity">× ${item.quantity||item.qty||1}</div><div class="modal-item-price">Rs. ${itemTotal.toLocaleString()}</div></div>`;
    });
    content.innerHTML = `
        <div class="modal-info-grid">
            <div class="modal-info-box"><span>Customer</span><strong>${escapeHTML(customerName)}</strong></div>
            <div class="modal-info-box"><span>Phone</span><strong>${escapeHTML(phone)}</strong></div>
            <div class="modal-info-box"><span>Order Type</span><strong>${formatOrderType(order.orderType)}</strong></div>
            <div class="modal-info-box"><span>Table</span><strong>${escapeHTML(table)}</strong></div>
            <div class="modal-info-box"><span>Payment</span><strong>${formatPayment(order.paymentMethod)}</strong></div>
            <div class="modal-info-box"><span>Date</span><strong>${formatDate(order.date)}</strong></div>
        </div>
        <div class="modal-items"><div class="modal-items-header"><span>Item</span><span>Qty</span><span>Amount</span></div>${itemsHTML}</div>
        <div class="modal-totals">
            <div class="modal-total-row"><span>Subtotal</span><strong>${formatMoney(order.subtotal)}</strong></div>
            ${Number(order.discount) > 0 ? `<div class="modal-total-row"><span>Discount</span><strong>- ${formatMoney(order.discount)}</strong></div>` : ""}
            ${Number(order.taxAmount) > 0 ? `<div class="modal-total-row"><span>Tax</span><strong>${formatMoney(order.taxAmount)}</strong></div>` : ""}
            <div class="modal-grand-total"><span>Grand Total</span><strong>${formatMoney(order.grandTotal)}</strong></div>
        </div>
    `;
    document.getElementById("orderModal").classList.add("show");
}
function closeOrderModal() { document.getElementById("orderModal").classList.remove("show"); selectedOrder = null; }
function printSelectedOrder() { if (!selectedOrder) return; printBill(selectedOrder); }

// PRINT BILL - Same as POS Bill + Restaurant Logo / DP
function printBill(order) {
    const restName = localStorage.getItem("restaurantpro_restaurant_name") || localStorage.getItem("restaurant_name") || localStorage.getItem("restaurantName") || "RestaurantPro";
    const restLogo = localStorage.getItem("restaurantpro_restaurant_logo") || localStorage.getItem("restaurant_logo") || localStorage.getItem("restaurantpro_logo") || localStorage.getItem("restaurantLogo") || "";
    const restPhone = localStorage.getItem("restaurantpro_restaurant_phone") || localStorage.getItem("restaurant_phone") || "";
    const restAddress = localStorage.getItem("restaurantpro_restaurant_address") || localStorage.getItem("restaurant_address") || "";
    // Try settings object also
    let settingsLogo = "";
    try{ const s = JSON.parse(localStorage.getItem("restaurantpro_settings") || localStorage.getItem("settings") || "{}"); settingsLogo = s.logo || s.restaurantLogo || s.image || ""; if(s.name && restName==="RestaurantPro") restName = s.name; }catch(e){}
    const finalLogo = restLogo || settingsLogo;
    const paymentNames = { cash: "Cash", card: "Card", online: "Online Payment" };
    let itemsHTML = "";
    order.items.forEach(function (item) {
        itemsHTML += `<tr><td>${escapeHTML(item.name)}<br><small>${escapeHTML(item.optionName||"")} × ${item.quantity||item.qty||1}</small></td><td>Rs. ${(item.price * (item.quantity||item.qty||1)).toLocaleString()}</td></tr>`;
    });
    const billWindow = window.open("", "_blank", "width=450,height=700");
    if (!billWindow) { alert("Please allow pop-ups to print the bill."); return; }
    billWindow.document.write(`<!DOCTYPE html><html><head><title>${restName} Bill</title><style>*{box-sizing:border-box}body{font-family:Arial,sans-serif;width:380px;margin:0 auto;padding:20px;color:#222;font-size:13px}.logo-wrap{text-align:center;margin-bottom:8px}.logo-wrap img{width:70px;height:70px;object-fit:cover;border-radius:50%;border:2px solid #eee}.restaurant-name{text-align:center;font-size:22px;font-weight:bold;margin-bottom:4px}.restaurant-subtitle{text-align:center;color:#777;font-size:11px;margin-bottom:15px}.line{border-top:1px dashed #999;margin:12px 0}.info{font-size:11px;line-height:1.7}table{width:100%;border-collapse:collapse;margin-top:12px}th{text-align:left;border-bottom:1px solid #222;padding:6px 0}td{padding:7px 0;vertical-align:top}td:last-child,th:last-child{text-align:right}small{color:#777;font-size:10px}.total{display:flex;justify-content:space-between;padding:5px 0}.grand{border-top:1px solid #222;padding-top:10px;margin-top:5px;font-size:18px;font-weight:bold}.thank{text-align:center;margin-top:25px;color:#555;font-size:12px}@media print{body{width:100%}}</style></head><body>${finalLogo ? `<div class="logo-wrap"><img src="${finalLogo}" /></div>` : `<div class="logo-wrap" style="font-size:40px;">🍽️</div>`}<div class="restaurant-name">${restName}</div><div class="restaurant-subtitle">Restaurant Management ${restPhone ? "<br>"+restPhone : ""} ${restAddress ? "<br>"+restAddress : ""}</div><div class="line"></div><div class="info"><strong>Order:</strong> ${escapeHTML(order.orderNumber)}<br><strong>Date:</strong> ${formatDate(order.date)}<br><strong>Type:</strong> ${formatOrderType(order.orderType)}${order.tableNumber ? `<br><strong>Table:</strong> ${escapeHTML(order.tableNumber)}` : ""}${order.customerName ? `<br><strong>Customer:</strong> ${escapeHTML(order.customerName)}` : ""}${order.customerPhone ? `<br><strong>Phone:</strong> ${escapeHTML(order.customerPhone)}` : ""}</div><div class="line"></div><table><thead><tr><th>Item</th><th>Amount</th></tr></thead><tbody>${itemsHTML}</tbody></table><div class="line"></div><div class="total"><span>Subtotal</span><strong>${formatMoney(order.subtotal)}</strong></div>${Number(order.discount) > 0 ? `<div class="total"><span>Discount</span><strong>- ${formatMoney(order.discount)}</strong></div>` : ""}${Number(order.taxAmount) > 0 ? `<div class="total"><span>Tax</span><strong>${formatMoney(order.taxAmount)}</strong></div>` : ""}<div class="total grand"><span>TOTAL</span><strong>${formatMoney(order.grandTotal)}</strong></div><div class="total"><span>Payment</span><strong>${paymentNames[order.paymentMethod] || order.paymentMethod}</strong></div><div class="thank">Thank You! Visit Again<br>Please come again.</div></body></html>`);
    billWindow.document.close();
    billWindow.focus();
    setTimeout(function () { billWindow.print(); }, 300);
}

function isToday(date) { const orderDate = new Date(date); const today = new Date(); return (orderDate.getFullYear() === today.getFullYear() && orderDate.getMonth() === today.getMonth() && orderDate.getDate() === today.getDate()); }
function formatMoney(amount) { return ("Rs. " + Number(amount || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })); }
function formatDate(date) { return new Date(date).toLocaleString("en-PK", { dateStyle: "medium", timeStyle: "short" }); }
function formatOrderType(type) { const names = { "dine-in": "Dine In", "takeaway": "Takeaway", "delivery": "Delivery" }; return (names[type] || type || "Unknown"); }
function formatPayment(payment) { const names = { cash: "Cash", card: "Card", online: "Online Payment" }; return (names[payment] || payment || "Unknown"); }
function paymentIcon(payment) { const icons = { cash: "💵", card: "💳", online: "📱" }; return (icons[payment] || "💰"); }
function escapeHTML(value) { return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;"); }
document.addEventListener("click", function (event) { if (event.target.id === "orderModal") { closeOrderModal(); } });
document.addEventListener("keydown", function (event) { if (event.key === "Escape") { closeOrderModal(); } });
