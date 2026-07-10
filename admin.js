// =========================================================
// CASABLANCA ADMIN — admin.js
// =========================================================
const SUPABASE_URL = "https://coggfmkixbsbrxnzbuka.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNvZ2dmbWtpeGJzYnJ4bnpidWthIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2MDg2OTAsImV4cCI6MjA5OTE4NDY5MH0.xn-0bgUCPKOiWzKQJwPPfYQUufJ5n7OFGwTOQygp9Rw";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let me = null; // { session, profile }

function money(n){ return '₦' + Number(n||0).toLocaleString(); }
function toast(msg, isErr){
  const t = document.getElementById('toast');
  t.textContent = msg; t.style.color = isErr ? '#e05959' : 'var(--paper)';
  t.classList.add('show'); setTimeout(()=>t.classList.remove('show'), 2500);
}
async function logAction(action, details){
  await sb.from('audit_log').insert([{ actor_id: me?.profile?.id || null, action, details }]).catch(()=>{});
}

// ---------------- LOGIN GATE ----------------
document.getElementById('adminLoginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const msg = document.getElementById('adminLoginMsg');
  const { data, error } = await sb.auth.signInWithPassword({ email: fd.get('email'), password: fd.get('password') });
  if (error){ msg.textContent = error.message; msg.className='text-center text-sm text-red-400'; msg.classList.remove('hidden'); return; }
  const { data: profile } = await sb.from('profiles').select('*').eq('id', data.user.id).maybeSingle();
  if (!profile || !['admin','manager','cashier','kitchen','rider'].includes(profile.role)){
    msg.textContent = 'This account does not have staff access.';
    msg.className='text-center text-sm text-red-400'; msg.classList.remove('hidden');
    await sb.auth.signOut();
    return;
  }
  me = { session: data.session, profile };
  enterDashboard();
});

document.getElementById('adminLogoutBtn').addEventListener('click', async () => {
  await sb.auth.signOut();
  location.reload();
});

async function checkExistingSession(){
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return;
  const { data: profile } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  if (profile && ['admin','manager','cashier','kitchen','rider'].includes(profile.role)){
    me = { session, profile };
    enterDashboard();
  }
}

function enterDashboard(){
  document.getElementById('loginGate').classList.add('hidden');
  document.getElementById('adminShell').classList.remove('hidden');
  lucide.createIcons();
  loadOverview();
  loadCategoriesIntoSelect();
}

// ---------------- TAB NAVIGATION ----------------
document.querySelectorAll('.side-link').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.side-link').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-panel').forEach(p=>p.classList.remove('active'));
    document.querySelector(`.tab-panel[data-panel="${btn.dataset.tab}"]`).classList.add('active');
    const loaders = {
      overview: loadOverview, orders: loadOrders, reservations: loadReservations,
      menu: loadMenuAdmin, gallery: loadGalleryAdmin, events: loadEventsAdmin,
      coupons: loadCoupons, customers: loadCustomers, reviews: loadReviewsAdmin,
      qr: loadQRAdmin, settings: loadSettings, staff: loadStaff, audit: loadAudit
    };
    loaders[btn.dataset.tab]?.();
  });
});

// ---------------- OVERVIEW ----------------
async function loadOverview(){
  const todayStart = new Date(); todayStart.setHours(0,0,0,0);
  const { data: orders } = await sb.from('orders').select('*').gte('created_at', todayStart.toISOString());
  document.getElementById('statOrders').textContent = orders?.length || 0;
  document.getElementById('statRevenue').textContent = money((orders||[]).reduce((s,o)=>s+Number(o.total),0));
  const { count: pendingRes } = await sb.from('reservations').select('*', {count:'exact', head:true}).eq('status','pending');
  document.getElementById('statReservations').textContent = pendingRes || 0;
  const { count: custCount } = await sb.from('profiles').select('*', {count:'exact', head:true}).eq('role','customer');
  document.getElementById('statCustomers').textContent = custCount || 0;

  const { data: recent } = await sb.from('orders').select('*').order('created_at',{ascending:false}).limit(8);
  document.querySelector('#recentOrdersTable tbody').innerHTML = (recent||[]).map(o => `
    <tr><td class="font-mono text-gold">CB-${o.id.slice(0,8).toUpperCase()}</td><td>${o.guest_name||'—'}</td><td>${money(o.total)}</td><td>${o.status}</td></tr>`).join('');
}

// ---------------- ORDERS ----------------
async function loadOrders(){
  const filter = document.getElementById('orderStatusFilter').value;
  let q = sb.from('orders').select('*').order('created_at',{ascending:false});
  if (filter !== 'all') q = q.eq('status', filter);
  const { data } = await q;
  document.querySelector('#ordersTable tbody').innerHTML = (data||[]).map(o => `
    <tr>
      <td class="font-mono text-gold">CB-${o.id.slice(0,8).toUpperCase()}</td>
      <td>${o.guest_name||'—'}<br><span class="muted text-xs">${o.guest_phone||''}</span></td>
      <td>${o.order_type}</td><td>${money(o.total)}</td>
      <td>${o.payment_method} · ${o.payment_status}</td>
      <td>
        <select data-id="${o.id}" class="order-status-select rounded-lg px-2 py-1 text-xs">
          ${['pending','confirmed','preparing','out_for_delivery','ready','delivered','cancelled'].map(s=>`<option value="${s}" ${s===o.status?'selected':''}>${s}</option>`).join('')}
        </select>
      </td>
      <td></td>
    </tr>`).join('');
  document.querySelectorAll('.order-status-select').forEach(sel => sel.addEventListener('change', async () => {
    await sb.from('orders').update({ status: sel.value }).eq('id', sel.dataset.id);
    await logAction('order_status_update', { order_id: sel.dataset.id, status: sel.value });
    toast('Order status updated');
  }));
}
document.getElementById('orderStatusFilter').addEventListener('change', loadOrders);

// ---------------- RESERVATIONS ----------------
async function loadReservations(){
  const { data } = await sb.from('reservations').select('*').order('created_at',{ascending:false});
  document.querySelector('#reservationsTable tbody').innerHTML = (data||[]).map(r => `
    <tr>
      <td>${r.name}<br><span class="muted text-xs">${r.phone}</span></td>
      <td>${r.reservation_date}<br>${r.reservation_time}</td>
      <td>${r.guests}</td><td>${r.area}</td>
      <td><select data-id="${r.id}" class="res-status-select rounded-lg px-2 py-1 text-xs">
        ${['pending','confirmed','cancelled','completed'].map(s=>`<option ${s===r.status?'selected':''}>${s}</option>`).join('')}
      </select></td>
      <td></td>
    </tr>`).join('');
  document.querySelectorAll('.res-status-select').forEach(sel => sel.addEventListener('change', async () => {
    await sb.from('reservations').update({ status: sel.value }).eq('id', sel.dataset.id);
    toast('Reservation updated');
  }));
}

// ---------------- MENU MANAGER ----------------
async function loadCategoriesIntoSelect(){
  const { data } = await sb.from('categories').select('*').order('sort_order');
  document.getElementById('menuItemCategorySelect').innerHTML = (data||[]).map(c=>`<option value="${c.id}">${c.name}</option>`).join('');
}
async function loadMenuAdmin(){
  await loadCategoriesIntoSelect();
  const { data } = await sb.from('menu_items').select('*, categories(name)').order('created_at',{ascending:false});
  document.querySelector('#menuTable tbody').innerHTML = (data||[]).map(i => `
    <tr>
      <td>${i.name}</td><td>${i.categories?.name||'—'}</td><td>${money(i.price)}</td>
      <td>${i.is_featured?'✓':'—'}</td><td>${i.is_available?'✓':'—'}</td>
      <td class="flex gap-2"><button class="edit-menu-item text-gold" data-id="${i.id}">Edit</button><button class="del-menu-item text-red-400" data-id="${i.id}">Delete</button></td>
    </tr>`).join('');
  document.querySelectorAll('.edit-menu-item').forEach(btn => btn.addEventListener('click', async () => {
    const item = data.find(d=>d.id===btn.dataset.id);
    const f = document.getElementById('menuItemForm');
    f.classList.remove('hidden');
    f.id.value = item.id; f.name.value = item.name; f.category_id.value = item.category_id;
    f.price.value = item.price; f.calories.value = item.calories||''; f.prep_time_minutes.value = item.prep_time_minutes||'';
    f.image_url.value = item.image_url||''; f.description.value = item.description||'';
    f.is_featured.checked = item.is_featured; f.is_available.checked = item.is_available;
  }));
  document.querySelectorAll('.del-menu-item').forEach(btn => btn.addEventListener('click', async () => {
    if (!confirm('Delete this menu item?')) return;
    await sb.from('menu_items').delete().eq('id', btn.dataset.id);
    await logAction('menu_item_delete', { id: btn.dataset.id });
    toast('Item deleted'); loadMenuAdmin();
  }));
}
document.getElementById('newMenuItemBtn').addEventListener('click', () => {
  const f = document.getElementById('menuItemForm'); f.reset(); f.id.value=''; f.classList.remove('hidden');
});
document.getElementById('cancelMenuItemBtn').addEventListener('click', () => document.getElementById('menuItemForm').classList.add('hidden'));
document.getElementById('menuItemForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const payload = {
    name: fd.get('name'), category_id: fd.get('category_id')||null, price: parseFloat(fd.get('price')),
    calories: fd.get('calories')?parseInt(fd.get('calories')):null,
    prep_time_minutes: fd.get('prep_time_minutes')?parseInt(fd.get('prep_time_minutes')):null,
    image_url: fd.get('image_url')||null, description: fd.get('description')||null,
    is_featured: fd.get('is_featured')==='on', is_available: fd.get('is_available')==='on'
  };
  const id = fd.get('id');
  if (id) await sb.from('menu_items').update(payload).eq('id', id);
  else await sb.from('menu_items').insert([payload]);
  await logAction('menu_item_save', payload);
  toast('Menu item saved');
  e.target.reset(); e.target.classList.add('hidden');
  loadMenuAdmin();
});

// ---------------- GALLERY MANAGER ----------------
async function loadGalleryAdmin(){
  const { data } = await sb.from('gallery').select('*').order('sort_order');
  document.getElementById('galleryAdminGrid').innerHTML = (data||[]).map(g => `
    <div class="glass rounded-xl overflow-hidden">
      <img src="${g.image_url}" class="w-full h-32 object-cover">
      <div class="p-3 flex justify-between items-center"><span class="badge muted">${g.category}</span><button class="del-gallery text-red-400 text-xs" data-id="${g.id}">Delete</button></div>
    </div>`).join('');
  document.querySelectorAll('.del-gallery').forEach(btn => btn.addEventListener('click', async () => {
    await sb.from('gallery').delete().eq('id', btn.dataset.id); loadGalleryAdmin();
  }));
}
document.getElementById('galleryForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  await sb.from('gallery').insert([{ image_url: fd.get('image_url'), category: fd.get('category'), caption: fd.get('caption') }]);
  toast('Image added'); e.target.reset(); loadGalleryAdmin();
});

// ---------------- EVENT MANAGER ----------------
async function loadEventsAdmin(){
  const { data } = await sb.from('events').select('*').order('event_date',{ascending:true, nullsFirst:false});
  document.querySelector('#eventsTable tbody').innerHTML = (data||[]).map(ev => `
    <tr><td>${ev.title}</td><td>${ev.recurring_day||'—'}</td><td>${ev.active?'✓':'—'}</td>
    <td class="flex gap-2"><button class="toggle-event text-gold" data-id="${ev.id}" data-active="${ev.active}">${ev.active?'Deactivate':'Activate'}</button><button class="del-event text-red-400" data-id="${ev.id}">Delete</button></td></tr>`).join('');
  document.querySelectorAll('.toggle-event').forEach(btn => btn.addEventListener('click', async () => {
    await sb.from('events').update({ active: btn.dataset.active !== 'true' }).eq('id', btn.dataset.id);
    loadEventsAdmin();
  }));
  document.querySelectorAll('.del-event').forEach(btn => btn.addEventListener('click', async () => {
    await sb.from('events').delete().eq('id', btn.dataset.id); loadEventsAdmin();
  }));
}
document.getElementById('eventForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  await sb.from('events').insert([{ title: fd.get('title'), recurring_day: fd.get('recurring_day'), description: fd.get('description'), active: true }]);
  toast('Event added'); e.target.reset(); loadEventsAdmin();
});

// ---------------- COUPONS ----------------
async function loadCoupons(){
  const { data } = await sb.from('coupons').select('*').order('code');
  document.querySelector('#couponsTable tbody').innerHTML = (data||[]).map(c => `
    <tr><td class="font-mono text-gold">${c.code}</td><td>${c.discount_type==='percent'?c.discount_value+'%':money(c.discount_value)}</td>
    <td>${c.times_used}${c.usage_limit?'/'+c.usage_limit:''}</td><td>${c.active?'✓':'—'}</td>
    <td><button class="toggle-coupon text-gold" data-id="${c.id}" data-active="${c.active}">${c.active?'Disable':'Enable'}</button></td></tr>`).join('');
  document.querySelectorAll('.toggle-coupon').forEach(btn => btn.addEventListener('click', async () => {
    await sb.from('coupons').update({ active: btn.dataset.active !== 'true' }).eq('id', btn.dataset.id);
    loadCoupons();
  }));
}
document.getElementById('couponForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  await sb.from('coupons').insert([{
    code: fd.get('code').toUpperCase(), discount_type: fd.get('discount_type'), discount_value: parseFloat(fd.get('discount_value')),
    min_order: fd.get('min_order')?parseFloat(fd.get('min_order')):0, usage_limit: fd.get('usage_limit')?parseInt(fd.get('usage_limit')):null,
    expires_at: fd.get('expires_at') || null, active: true
  }]);
  toast('Coupon created'); e.target.reset(); loadCoupons();
});

// ---------------- CUSTOMERS ----------------
async function loadCustomers(){
  const { data: profiles } = await sb.from('profiles').select('*').eq('role','customer');
  const { data: orders } = await sb.from('orders').select('customer_id');
  const orderCounts = {};
  (orders||[]).forEach(o => { if (o.customer_id) orderCounts[o.customer_id] = (orderCounts[o.customer_id]||0)+1; });
  document.querySelector('#customersTable tbody').innerHTML = (profiles||[]).map(p => `
    <tr><td>${p.full_name||'—'}</td><td>${p.phone||'—'}</td><td>${p.loyalty_points||0} pts</td><td>${orderCounts[p.id]||0}</td></tr>`).join('');
}

// ---------------- REVIEWS ----------------
async function loadReviewsAdmin(){
  const { data } = await sb.from('reviews').select('*').order('created_at',{ascending:false});
  document.querySelector('#reviewsAdminTable tbody').innerHTML = (data||[]).map(r => `
    <tr><td>${r.name}</td><td>${'★'.repeat(r.rating)}</td><td>${r.comment||''}</td><td>${r.approved?'✓':'—'}</td>
    <td><button class="toggle-review text-gold" data-id="${r.id}" data-approved="${r.approved}">${r.approved?'Unapprove':'Approve'}</button></td></tr>`).join('');
  document.querySelectorAll('.toggle-review').forEach(btn => btn.addEventListener('click', async () => {
    await sb.from('reviews').update({ approved: btn.dataset.approved !== 'true' }).eq('id', btn.dataset.id);
    loadReviewsAdmin();
  }));
}

// ---------------- QR CODES ----------------
async function loadQRAdmin(){
  const { data } = await sb.from('qr_codes').select('*');
  document.getElementById('qrAdminGrid').innerHTML = (data||[]).map(q => `
    <div class="glass rounded-xl p-5">
      <p class="badge text-gold mb-3">${q.label}</p>
      <input class="qr-url w-full rounded-lg px-3 py-2 text-sm mb-2" data-id="${q.id}" placeholder="Target URL" value="${q.target_url||''}">
      <input class="qr-image w-full rounded-lg px-3 py-2 text-sm mb-3" data-id="${q.id}" placeholder="QR image URL" value="${q.image_url||''}">
      <button class="save-qr btn-gold w-full" data-id="${q.id}">Save</button>
    </div>`).join('');
  document.querySelectorAll('.save-qr').forEach(btn => btn.addEventListener('click', async () => {
    const id = btn.dataset.id;
    const url = document.querySelector(`.qr-url[data-id="${id}"]`).value;
    const img = document.querySelector(`.qr-image[data-id="${id}"]`).value;
    await sb.from('qr_codes').update({ target_url: url, image_url: img }).eq('id', id);
    toast('QR code updated');
  }));
}

// ---------------- SITE SETTINGS (CMS) ----------------
async function loadSettings(){
  const { data } = await sb.from('site_settings').select('*');
  const hero = data.find(d=>d.key==='hero')?.value || {};
  const contact = data.find(d=>d.key==='contact')?.value || {};
  const ann = data.find(d=>d.key==='announcement')?.value || {};
  document.querySelector('#heroSettingsForm [name="headline"]').value = hero.headline||'';
  document.querySelector('#heroSettingsForm [name="subheadline"]').value = hero.subheadline||'';
  document.querySelector('#contactSettingsForm [name="address"]').value = contact.address||'';
  document.querySelector('#contactSettingsForm [name="phone1"]').value = contact.phone1||'';
  document.querySelector('#contactSettingsForm [name="phone2"]').value = contact.phone2||'';
  document.querySelector('#contactSettingsForm [name="hours"]').value = contact.hours||'';
  document.querySelector('#announcementForm [name="text"]').value = ann.text||'';
  document.querySelector('#announcementForm [name="active"]').checked = !!ann.active;

  const { data: flags } = await sb.from('feature_flags').select('*');
  document.getElementById('featureFlagsList').innerHTML = (flags||[]).map(f => `
    <label class="flex items-center justify-between border-b border-hair pb-3">
      <span class="capitalize">${f.key.replace(/_/g,' ')}</span>
      <input type="checkbox" class="flag-toggle" data-key="${f.key}" ${f.enabled?'checked':''}>
    </label>`).join('');
  document.querySelectorAll('.flag-toggle').forEach(cb => cb.addEventListener('change', async () => {
    await sb.from('feature_flags').update({ enabled: cb.checked }).eq('key', cb.dataset.key);
    toast('Feature toggle updated');
  }));
}
document.getElementById('heroSettingsForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const fd = new FormData(e.target);
  await sb.from('site_settings').update({ value: { headline: fd.get('headline'), subheadline: fd.get('subheadline') } }).eq('key','hero');
  toast('Hero updated');
});
document.getElementById('contactSettingsForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const fd = new FormData(e.target);
  await sb.from('site_settings').update({ value: { address: fd.get('address'), phone1: fd.get('phone1'), phone2: fd.get('phone2'), hours: fd.get('hours') } }).eq('key','contact');
  toast('Contact info updated');
});
document.getElementById('announcementForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const fd = new FormData(e.target);
  await sb.from('site_settings').update({ value: { text: fd.get('text'), active: fd.get('active')==='on' } }).eq('key','announcement');
  toast('Announcement updated');
});

// ---------------- STAFF & ROLES ----------------
async function loadStaff(){
  const { data } = await sb.from('profiles').select('*').neq('role','customer');
  document.querySelector('#staffTable tbody').innerHTML = (data||[]).map(p => `
    <tr><td>${p.full_name||'—'}</td><td>${p.email||'—'}</td><td>${p.role}</td></tr>`).join('');
}
document.getElementById('promoteForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const { data: profile } = await sb.from('profiles').select('*').eq('email', fd.get('email')).maybeSingle();
  if (!profile){ toast('No account found with that email. They must sign up first.', true); return; }
  await sb.from('profiles').update({ role: fd.get('role') }).eq('id', profile.id);
  await logAction('role_change', { email: fd.get('email'), role: fd.get('role') });
  toast('Role updated'); e.target.reset(); loadStaff();
});

// ---------------- AUDIT LOG ----------------
async function loadAudit(){
  const { data } = await sb.from('audit_log').select('*').order('created_at',{ascending:false}).limit(100);
  document.querySelector('#auditTable tbody').innerHTML = (data||[]).map(a => `
    <tr><td>${a.action}</td><td class="text-xs muted">${JSON.stringify(a.details||{}).slice(0,80)}</td><td class="text-xs muted">${new Date(a.created_at).toLocaleString()}</td></tr>`).join('');
}

// ---------------- INIT ----------------
checkExistingSession();
