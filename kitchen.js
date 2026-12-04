const KITCHEN_ORDER_KEY = "restaurantpro_orders";
const KITCHEN_SUPABASE_URL = "https://ryixnwawmtglcibjmhjh.supabase.co";
const KITCHEN_SUPABASE_KEY = "sb_publishable_zcD4aBCDk1yz8RFD1JoBqA_aToCuo7k";
let kitchenFilter = "all";
let autoRefreshTimer = null;
let kitchenOrdersCache = [];
let kitchenSupabase = null;

function getKitchenSupabase(){
    if(kitchenSupabase) return kitchenSupabase;
    if(window.supabase){
        kitchenSupabase = window.supabase.createClient(KITCHEN_SUPABASE_URL, KITCHEN_SUPABASE_KEY);
        return kitchenSupabase;
    }
    return null;
}
async function ensureKitchenSupabase(){
    if(window.supabase) return true;
    await new Promise(function(res){
        const s=document.createElement("script");
        s.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
        s.onload=res; s.onerror=res; document.head.appendChild(s);
    });
    return !!window.supabase;
}

document.addEventListener("DOMContentLoaded", async function () {
    setupKitchenFilters();
    setupKitchenSearch();
    setupAutoRefresh();
    await ensureKitchenSupabase();
    await loadKitchenOrders();
    renderKitchen();
});

async function loadKitchenOrders(){
    const local = getKitchenOrders();
    let supa = [];
    try{
        const client = getKitchenSupabase();
        if(client){
            const rid = localStorage.getItem("restaurantpro_restaurant_id");
            let q = client.from("orders").select("*").order("created_at", {ascending:false}).limit(500);
            if(rid) q = q.eq("restaurant_id", rid);
            const { data, error } = await q;
            if(!error && Array.isArray(data)){
                supa = data.map(function(o){
                    let items = o.items || [];
                    if(typeof items==="string"){ try{ items=JSON.parse(items); }catch(e){ items=[]; } }
                    return {
                        id: String(o.id),
                        orderNumber: "ORD-" + String(o.id).slice(-6),
                        customerName: o.customer_name || "Walk-in Customer",
                        customer: o.customer_name || "Walk-in Customer",
                        orderType: o.order_type || "dine-in",
                        type: o.order_type || "dine-in",
                        table: o.table_no || "Takeaway",
                        tableName: o.table_no || "Takeaway",
                        tableNumber: o.table_no || "",
                        items: items,
                        status: o.status || "pending",
                        kitchenStatus: o.status || "pending",
                        createdAt: o.created_at,
                        date: o.created_at,
                        time: o.created_at,
                        grandTotal: Number(o.total||0),
                        subtotal: Number(o.subtotal||0)
                    };
                });
            }
        }
    }catch(e){ console.log(e); }
    const merged = [...supa];
    local.forEach(function(lo){
        const dup = merged.some(function(m){
            return String(m.date)===String(lo.date||lo.createdAt||lo.created_at) && (m.customerName===(lo.customerName||lo.customer));
        });
        if(!dup) merged.push(lo);
    });
    // Newest first
    merged.sort(function(a,b){ return new Date(b.createdAt||b.date||b.time) - new Date(a.createdAt||a.date||a.time); });
    kitchenOrdersCache = merged;
}

function getKitchenOrders() {
    if(kitchenOrdersCache.length) return kitchenOrdersCache;
    const saved = localStorage.getItem(KITCHEN_ORDER_KEY);
    if (!saved) return [];
    try { return JSON.parse(saved) || []; } catch (error) { return []; }
}

function saveKitchenOrders(orders) {
    kitchenOrdersCache = orders;
    // Save only local orders to localStorage (Supabase ones are already in Supabase)
    const localOnly = orders.filter(function(o){ return String(o.id||"").startsWith("local_"); });
    localStorage.setItem(KITCHEN_ORDER_KEY, JSON.stringify(localOnly.length ? localOnly : orders.filter(function(o){ return String(o.id||"").startsWith("local_"); })));
    // Also keep a full backup for Orders page fallback
    try{ localStorage.setItem(KITCHEN_ORDER_KEY, JSON.stringify(orders.filter(function(o){ return String(o.id||"").startsWith("local_"); }))); }catch(e){}
}

function renderKitchen() {
    const board = document.getElementById("kitchenBoard");
    const empty = document.getElementById("kitchenEmpty");
    if (!board || !empty) return;
    let orders = getKitchenOrders();
    const searchInput = document.getElementById("kitchenSearch");
    const search = searchInput ? searchInput.value.toLowerCase().trim() : "";
    if (kitchenFilter !== "all") {
        orders = orders.filter(function (order) { return (getOrderStatus(order) === kitchenFilter); });
    }
    if (search) {
        orders = orders.filter(function (order) {
            const orderNumber = String(order.id || order.orderNumber || "").toLowerCase();
            const customer = String(order.customer || order.customerName || "").toLowerCase();
            return (orderNumber.includes(search) || customer.includes(search));
        });
    }
    board.innerHTML = "";
    if (orders.length === 0) { empty.classList.remove("hidden"); }
    else {
        empty.classList.add("hidden");
        orders.forEach(function (order) { board.appendChild(createKitchenCard(order)); });
    }
    updateKitchenStats();
}

function createKitchenCard(order) {
    const card = document.createElement("div");
    const status = getOrderStatus(order);
    card.className = "kitchen-order-card " + status;
    const orderNumber = order.orderNumber || order.id || "Order";
    const customer = order.customerName || order.customer || "Walk-in Customer";
    const table = order.table || order.tableName || order.tableNumber || "Takeaway";
    const time = formatOrderTime(order.createdAt || order.time || order.date);
    const items = normalizeItems(order);
    let itemsHTML = "";
    items.forEach(function (item) {
        const itemName = item.name || item.itemName || "Food Item";
        const quantity = Number(item.quantity || item.qty || 1);
        const note = item.note || item.notes || "";
        itemsHTML += `<div class="kitchen-item"><div class="kitchen-item-top"><span class="kitchen-item-name">${escapeHTML(itemName)}</span><span class="kitchen-item-qty">× ${quantity}</span></div>${note ? `<div class="kitchen-item-note">📝 ${escapeHTML(note)}</div>` : ""}</div>`;
    });
    card.innerHTML = `
        <div class="kitchen-order-header">
            <div><div class="kitchen-order-number">#${escapeHTML(String(orderNumber))}</div><div class="kitchen-order-meta">${escapeHTML(customer)}</div></div>
            <span class="kitchen-order-status ${status}">${getStatusIcon(status)} ${getStatusText(status)}</span>
        </div>
        <div class="kitchen-order-body">
            <div class="kitchen-order-info"><span class="kitchen-order-type">🍽️ ${escapeHTML(getOrderType(order))}</span><span class="kitchen-order-time">${time}</span></div>
            <div class="kitchen-items">${itemsHTML}</div>
        </div>
        <div class="kitchen-order-footer">
            <div class="kitchen-table-info"><span>Table / Service</span><strong>${escapeHTML(String(table))}</strong></div>
            <button type="button" class="kitchen-status-button" onclick="advanceOrderStatus('${escapeHTML(String(order.id || order.orderNumber))}')">${getActionText(status)}</button>
        </div>
    `;
    return card;
}

function getOrderStatus(order) {
    const status = String(order.status || order.kitchenStatus || "new").toLowerCase();
    if (status === "preparing" || status === "cooking" || status === "in_progress") return "preparing";
    if (status === "ready" || status === "completed") return "ready";
    if (status === "pending") return "new";
    return "new";
}
function getStatusText(status) {
    if (status === "preparing") return "Preparing";
    if (status === "ready") return "Ready";
    return "New";
}
function getStatusIcon(status) {
    if (status === "preparing") return "👨‍🍳";
    if (status === "ready") return "✅";
    return "🔔";
}
function getActionText(status) {
    if (status === "new") return "Start Preparing";
    if (status === "preparing") return "Mark Ready";
    return "Order Completed";
}

// MAIN FIX - Status Supabase + Local dono me update hoga
async function advanceOrderStatus(id) {
    let orders = getKitchenOrders();
    const index = orders.findIndex(function (order) { return String(order.id || order.orderNumber) === String(id); });
    if (index === -1) return;
    const current = getOrderStatus(orders[index]);
    let newStatus = "preparing";
    if (current === "new") newStatus = "preparing";
    else if (current === "preparing") newStatus = "ready";
    else if (current === "ready") { newStatus = "completed"; orders[index].completedAt = new Date().toISOString(); }

    orders[index].status = newStatus;
    orders[index].kitchenStatus = newStatus;
    saveKitchenOrders(orders);
    renderKitchen();

    // Update Supabase - So Orders page also shows same status
    try{
        const client = getKitchenSupabase();
        const orderId = orders[index].id;
        // Only Supabase orders have UUID, local_ ones are only in localStorage
        if(client && orderId && !String(orderId).startsWith("local_") && !String(orderId).startsWith("ORD-")){
            await client.from("orders").update({ status: newStatus }).eq("id", orderId);
        } else if(client && orderId && String(orderId).startsWith("local_")){
            // Local order - also update localStorage list
            const localList = JSON.parse(localStorage.getItem(KITCHEN_ORDER_KEY) || "[]");
            const li = localList.findIndex(function(o){ return String(o.id)===String(orderId); });
            if(li !== -1){ localList[li].status = newStatus; localStorage.setItem(KITCHEN_ORDER_KEY, JSON.stringify(localList)); }
        }
    }catch(e){ console.log("Supabase status update failed", e); }
}

function normalizeItems(order) {
    let items = order.items || order.cart || order.products || [];
    if (!Array.isArray(items)) return [];
    return items;
}
function getOrderType(order) { return (order.orderType || order.type || "Dine In"); }
function formatOrderTime(value) {
    if (!value) return "Just now";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}
function updateKitchenStats() {
    const orders = getKitchenOrders();
    const newOrders = orders.filter(function (order) { return (getOrderStatus(order) === "new"); }).length;
    const preparing = orders.filter(function (order) { return (getOrderStatus(order) === "preparing"); }).length;
    const ready = orders.filter(function (order) { return (getOrderStatus(order) === "ready"); }).length;
    const newCount = document.getElementById("newOrdersCount");
    const preparingCount = document.getElementById("preparingCount");
    const readyCount = document.getElementById("readyCount");
    const todayCount = document.getElementById("todayOrdersCount");
    if (newCount) newCount.textContent = newOrders;
    if (preparingCount) preparingCount.textContent = preparing;
    if (readyCount) readyCount.textContent = ready;
    if (todayCount) todayCount.textContent = orders.length;
}
function setupKitchenFilters() {
    const buttons = document.querySelectorAll(".kitchen-filter");
    buttons.forEach(function (button) {
        button.addEventListener("click", function () {
            buttons.forEach(function (item) { item.classList.remove("active"); });
            button.classList.add("active");
            kitchenFilter = button.dataset.status || "all";
            renderKitchen();
        });
    });
}
function setupKitchenSearch() {
    const input = document.getElementById("kitchenSearch");
    if (!input) return;
    input.addEventListener("input", function () { renderKitchen(); });
}
async function refreshKitchen() { await loadKitchenOrders(); renderKitchen(); }
function setupAutoRefresh() {
    const checkbox = document.getElementById("autoRefresh");
    if (!checkbox) return;
    startAutoRefresh();
    checkbox.addEventListener("change", function () { if (checkbox.checked) { startAutoRefresh(); } else { stopAutoRefresh(); } });
}
function startAutoRefresh() {
    stopAutoRefresh();
    autoRefreshTimer = setInterval(async function () {
        const checkbox = document.getElementById("autoRefresh");
        if (checkbox && checkbox.checked) { await loadKitchenOrders(); renderKitchen(); }
    }, 5000);
}
function stopAutoRefresh() { if (autoRefreshTimer) { clearInterval(autoRefreshTimer); autoRefreshTimer = null; } }
function escapeHTML(value) { return String(value || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;"); }
