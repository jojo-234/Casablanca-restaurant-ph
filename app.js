// =========================================================
// CASABLANCA — APP.JS
// Supabase connection, routing, cart, ordering, auth, dashboard
// =========================================================

const SUPABASE_URL = "https://coggfmkixbsbrxnzbuka.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNvZ2dmbWtpeGJzYnJ4bnpidWthIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM2MDg2OTAsImV4cCI6MjA5OTE4NDY5MH0.xn-0bgUCPKOiWzKQJwPPfYQUufJ5n7OFGwTOQygp9Rw";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Paystack public key placeholder — replace with your real key from the Paystack dashboard
const PAYSTACK_PUBLIC_KEY = "pk_test_REPLACE_WITH_YOUR_PAYSTACK_PUBLIC_KEY";
const DELIVERY_FEE = 1000;

let state = {
  session: null,
  profile: null,
  categories: [],
  menuItems: [],
  cart: JSON.parse(localStorage.getItem('cb_cart') || '[]'),
  appliedCoupon: null,
};

// ---------------- TOAST ----------------
function toast(msg, isError){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.color = isError ? 'var(--danger)' : 'var(--paper)';
  t.classList.add('show');
  setTimeout(()=> t.classList.remove('show'), 2600);
}

// ---------------- ROUTER ----------------
function navigate(route){
  document.querySelectorAll('.route').forEach(r => r.classList.remove('active'));
  const target = document.querySelector(`.route[data-route="${route}"]`);
  if (target) target.classList.add('active');
  else document.querySelector('.route[data-route="home"]').classList.add('active');
  window.scrollTo({top:0, behavior:'instant'});
  window.location.hash = route;
  document.getElementById('mobileMenu').classList.add('translate-x-full');
  if (route === 'dashboard') loadDashboard();
  if (route === 'checkout') renderCheckoutSummary();
  lucide.createIcons();
}
document.addEventListener('click', (e) => {
  const link = e.target.closest('.route-link');
  if (link) { e.preventDefault(); navigate(link.dataset.route); }
});
window.addEventListener('hashchange', () => navigate(location.hash.replace('#','') || 'home'));

// ---------------- LOADER / NAV / REVEAL ----------------
window.addEventListener('load', () => {
  setTimeout(() => document.getElementById('loader').classList.add('hide'), 800);
  navigate(location.hash.replace('#','') || 'home');
});
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => navbar.classList.toggle('scrolled', window.scrollY > 40));
document.getElementById('menuBtn').addEventListener('click', () => document.getElementById('mobileMenu').classList.remove('translate-x-full'));
document.getElementById('closeMenuBtn').addEventListener('click', () => document.getElementById('mobileMenu').classList.add('translate-x-full'));

function observeReveals(){
  const io = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: 0.15 });
  document.querySelectorAll('.reveal:not(.in)').forEach(el => io.observe(el));
}
document.getElementById('year').textContent = new Date().getFullYear();

// ---------------- LOAD SITE SETTINGS / FLAGS ----------------
async function loadSiteSettings(){
  const { data } = await sb.from('site_settings').select('*');
  if (data){
    const hero = data.find(d => d.key === 'hero');
    if (hero){
      document.getElementById('heroHeadline').innerHTML = hero.value.headline?.replace('24/7','<span class="text-gold italic">24/7</span>') || document.getElementById('heroHeadline').innerHTML;
      document.getElementById('heroSub').textContent = hero.value.subheadline || document.getElementById('heroSub').textContent;
    }
    const ann = data.find(d => d.key === 'announcement');
    if (ann && ann.value.active && ann.value.text){
      const b = document.getElementById('announcementBanner');
      b.textContent = ann.value.text; b.classList.remove('hidden');
    }
  }
}

// ---------------- TICKER (events) ----------------
async function loadTicker(){
  const { data } = await sb.from('events').select('*').eq('active', true);
  const track = document.getElementById('tickerTrack');
  const items = (data && data.length) ? data : [];
  const line = items.map(e => `<span class="mx-8">&#9679; ${e.recurring_day || ''} — ${e.title}</span>`).join('');
  track.innerHTML = line + line; // duplicate for seamless loop
}

// ---------------- MENU / CATEGORIES ----------------
async function loadMenu(){
  const [{ data: cats }, { data: items }] = await Promise.all([
    sb.from('categories').select('*').order('sort_order'),
    sb.from('menu_items').select('*').eq('is_available', true)
  ]);
  state.categories = cats || [];
  state.menuItems = items || [];
  renderCategoryTabs();
  renderMenuGrid('all', '');
  renderFeatured();
}

function money(n){ return '₦' + Number(n||0).toLocaleString(); }

function renderFeatured(){
  const grid = document.getElementById('featuredGrid');
  const featured = state.menuItems.filter(i => i.is_featured).slice(0,4);
  grid.innerHTML = featured.map(itemCard).join('');
  lucide.createIcons();
  bindCardButtons();
}

function renderCategoryTabs(){
  const tabs = document.getElementById('categoryTabs');
  tabs.innerHTML = `<button class="cat-tab border border-hair rounded-full px-4 py-2 bg-gold text-black" data-cat="all">All</button>` +
    state.categories.map(c => `<button class="cat-tab border border-hair rounded-full px-4 py-2" data-cat="${c.slug}">${c.name}</button>`).join('');
  tabs.querySelectorAll('.cat-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      tabs.querySelectorAll('.cat-tab').forEach(b => b.classList.remove('bg-gold','text-black'));
      btn.classList.add('bg-gold','text-black');
      renderMenuGrid(btn.dataset.cat, document.getElementById('menuSearch').value);
    });
  });
}

function itemCard(item){
  return `
  <div class="card-hover glass rounded-2xl overflow-hidden">
    <div class="h-40 overflow-hidden"><img src="${item.image_url}" class="w-full h-full object-cover" loading="lazy" alt="${item.name}"></div>
    <div class="p-5">
      <div class="flex justify-between items-start gap-2 mb-2">
        <h3 class="font-display text-lg leading-tight">${item.name}</h3>
        <button class="fav-btn muted hover:text-gold shrink-0" data-fav="${item.id}"><i data-lucide="heart" class="w-4 h-4"></i></button>
      </div>
      <p class="text-xs muted mb-3">${item.description||''}</p>
      <div class="flex items-center justify-between font-mono text-xs mb-3">
        <span class="text-gold">${money(item.price)}</span>
        <span class="muted">${item.prep_time_minutes||15} min</span>
      </div>
      <button class="add-cart-btn w-full btn-gold py-2.5" data-id="${item.id}">Add to Cart</button>
    </div>
  </div>`;
}

function renderMenuGrid(cat, search){
  const grid = document.getElementById('menuGrid');
  if (!grid) return;
  let list = state.menuItems;
  if (cat && cat !== 'all'){
    const catObj = state.categories.find(c => c.slug === cat);
    list = list.filter(i => i.category_id === (catObj?.id));
  }
  if (search) list = list.filter(i => i.name.toLowerCase().includes(search.toLowerCase()));
  grid.innerHTML = list.map(itemCard).join('') || `<p class="muted col-span-4 text-center py-10">No items found.</p>`;
  lucide.createIcons();
  bindCardButtons();
}
document.getElementById('menuSearch')?.addEventListener('input', (e) => {
  const activeCat = document.querySelector('.cat-tab.bg-gold')?.dataset.cat || 'all';
  renderMenuGrid(activeCat, e.target.value);
});

function bindCardButtons(){
  document.querySelectorAll('.add-cart-btn').forEach(btn => {
    btn.addEventListener('click', () => addToCart(btn.dataset.id));
  });
  document.querySelectorAll('.fav-btn').forEach(btn => {
    btn.addEventListener('click', () => toggleFavorite(btn.dataset.fav));
  });
}

// ---------------- CART ----------------
function saveCart(){ localStorage.setItem('cb_cart', JSON.stringify(state.cart)); updateCartCount(); }
function updateCartCount(){
  const count = state.cart.reduce((s,i)=>s+i.quantity,0);
  document.getElementById('cartCount').textContent = count;
  document.getElementById('cartCountMobile').textContent = count;
}
function addToCart(itemId){
  const item = state.menuItems.find(i => i.id === itemId);
  if (!item) return;
  const existing = state.cart.find(c => c.id === itemId);
  if (existing) existing.quantity++;
  else state.cart.push({ id:item.id, name:item.name, price:item.price, quantity:1 });
  saveCart();
  toast(`${item.name} added to cart`);
}
function renderCart(){
  const wrap = document.getElementById('cartItems');
  const empty = document.getElementById('cartEmpty');
  const summaryBox = document.getElementById('cartSummaryBox');
  if (!state.cart.length){ wrap.innerHTML=''; empty.classList.remove('hidden'); summaryBox.classList.add('hidden'); return; }
  empty.classList.add('hidden'); summaryBox.classList.remove('hidden');
  wrap.innerHTML = state.cart.map(c => `
    <div class="glass rounded-xl p-4 flex items-center justify-between gap-4">
      <div><p class="font-display">${c.name}</p><p class="font-mono text-xs text-gold">${money(c.price)}</p></div>
      <div class="flex items-center gap-3">
        <button class="qty-btn" data-act="dec" data-id="${c.id}">-</button>
        <span class="font-mono w-6 text-center">${c.quantity}</span>
        <button class="qty-btn" data-act="inc" data-id="${c.id}">+</button>
        <button class="ml-2 muted hover:text-red-400" data-act="remove" data-id="${c.id}"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
      </div>
    </div>`).join('');
  lucide.createIcons();
  wrap.querySelectorAll('[data-act]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.dataset.id; const act = btn.dataset.act;
    const item = state.cart.find(c=>c.id===id);
    if (act==='inc') item.quantity++;
    if (act==='dec'){ item.quantity--; if (item.quantity<=0) state.cart = state.cart.filter(c=>c.id!==id); }
    if (act==='remove') state.cart = state.cart.filter(c=>c.id!==id);
    saveCart(); renderCart();
  }));
  renderCartSummary();
}
function cartSubtotal(){ return state.cart.reduce((s,c)=>s+c.price*c.quantity,0); }
function renderCartSummary(){
  const sub = cartSubtotal();
  const orderType = document.getElementById('orderTypeSelect')?.value || 'delivery';
  const delivery = orderType === 'delivery' ? DELIVERY_FEE : 0;
  let discount = 0;
  if (state.appliedCoupon){
    const cp = state.appliedCoupon;
    discount = cp.discount_type === 'percent' ? sub * (cp.discount_value/100) : cp.discount_value;
  }
  const total = Math.max(sub + delivery - discount, 0);
  document.getElementById('sumSubtotal').textContent = money(sub);
  document.getElementById('sumDelivery').textContent = money(delivery);
  document.getElementById('sumDiscount').textContent = '-' + money(discount);
  document.getElementById('sumTotal').textContent = money(total);
  return { sub, delivery, discount, total };
}
document.getElementById('applyCouponBtn')?.addEventListener('click', async () => {
  const code = document.getElementById('couponInput').value.trim();
  if (!code) return;
  const { data } = await sb.from('coupons').select('*').eq('code', code).eq('active', true).maybeSingle();
  if (!data){ toast('Invalid or expired coupon', true); return; }
  state.appliedCoupon = data;
  toast('Coupon applied!');
  renderCartSummary();
});

// ---------------- CHECKOUT ----------------
document.querySelectorAll('#paymentMethods input').forEach(r => {
  r.addEventListener('change', () => {
    document.querySelectorAll('#paymentMethods label').forEach(l => l.style.borderColor = '');
    r.closest('label').style.borderColor = 'var(--gold)';
    document.getElementById('transferInfo').classList.toggle('hidden', r.value !== 'transfer');
  });
});
document.getElementById('orderTypeSelect')?.addEventListener('change', renderCartSummary);

function renderCheckoutSummary(){
  const { total } = renderCartSummary();
  document.getElementById('checkoutTotal').textContent = money(total);
  document.getElementById('deliveryAddressWrap').classList.toggle('hidden', document.getElementById('orderTypeSelect')?.value === 'pickup');
  if (state.profile){
    document.querySelector('#checkoutForm [name="name"]').value = state.profile.full_name || '';
    document.querySelector('#checkoutForm [name="phone"]').value = state.profile.phone || '';
    document.querySelector('#checkoutForm [name="email"]').value = state.profile.email || '';
  }
}

document.getElementById('checkoutForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.cart.length){ toast('Your cart is empty', true); return; }
  const fd = new FormData(e.target);
  const { sub, delivery, discount, total } = renderCartSummary();
  const orderType = document.getElementById('orderTypeSelect')?.value || 'delivery';
  const paymentMethod = fd.get('payment_method');
  const btn = document.getElementById('placeOrderBtn');
  btn.disabled = true; btn.textContent = 'Placing Order...';

  const orderPayload = {
    customer_id: state.session?.user?.id || null,
    guest_name: fd.get('name'), guest_phone: fd.get('phone'),
    order_type: orderType, status: 'pending',
    payment_method: paymentMethod, payment_status: paymentMethod === 'cash' ? 'pending' : 'pending',
    subtotal: sub, delivery_fee: delivery, discount, total,
    coupon_code: state.appliedCoupon?.code || null,
    delivery_address: fd.get('address') || null, notes: fd.get('notes') || null
  };

  try {
    const { data: order, error } = await sb.from('orders').insert([orderPayload]).select().single();
    if (error) throw error;
    const items = state.cart.map(c => ({ order_id: order.id, menu_item_id: c.id, name: c.name, price: c.price, quantity: c.quantity, subtotal: c.price*c.quantity }));
    await sb.from('order_items').insert(items);

    // Loyalty: 1 point per ₦1000 spent, only for logged-in customers
    if (state.session?.user?.id){
      const points = Math.floor(total / 1000);
      if (points > 0){
        await sb.from('loyalty_events').insert([{ customer_id: state.session.user.id, points, reason: `Order ${order.id.slice(0,8)}` }]);
        await sb.from('profiles').update({ loyalty_points: (state.profile.loyalty_points||0) + points }).eq('id', state.session.user.id);
      }
    }

    if (paymentMethod === 'paystack' && window.PaystackPop){
      const handler = PaystackPop.setup({
        key: PAYSTACK_PUBLIC_KEY,
        email: fd.get('email') || 'guest@casablanca.ng',
        amount: Math.round(total * 100),
        currency: 'NGN',
        ref: 'CB-' + order.id.slice(0,8).toUpperCase(),
        callback: async function(response){
          await sb.from('orders').update({ payment_status: 'paid', payment_reference: response.reference }).eq('id', order.id);
          completeOrder(order.id);
        },
        onClose: function(){ toast('Payment window closed. Your order is saved as pending.', true); completeOrder(order.id); }
      });
      handler.openIframe();
    } else {
      completeOrder(order.id);
    }
  } catch(err){
    console.error(err);
    document.getElementById('checkoutMsg').textContent = 'Something went wrong. Please call us at +234 806 662 7541.';
    document.getElementById('checkoutMsg').className = 'text-center text-sm mt-4 text-red-400';
    document.getElementById('checkoutMsg').classList.remove('hidden');
  } finally {
    btn.disabled = false; btn.textContent = 'Place Order';
  }
});

function completeOrder(orderId){
  state.cart = []; state.appliedCoupon = null; saveCart();
  document.getElementById('orderRefDisplay').textContent = 'CB-' + orderId.slice(0,8).toUpperCase();
  navigate('order-confirmation');
}

// ---------------- RESERVATIONS ----------------
document.getElementById('reservationForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const btn = document.getElementById('reserveBtn'); btn.disabled = true; btn.textContent = 'Booking...';
  const payload = {
    customer_id: state.session?.user?.id || null,
    name: fd.get('name'), phone: fd.get('phone'), email: fd.get('email') || null,
    reservation_date: fd.get('date'), reservation_time: fd.get('time'),
    guests: parseInt(fd.get('guests')), area: fd.get('area'), occasion: fd.get('occasion'),
    special_requests: fd.get('requests') || null, status: 'pending'
  };
  const msg = document.getElementById('reserveMsg');
  try {
    const { error } = await sb.from('reservations').insert([payload]);
    if (error) throw error;
    msg.textContent = "Reservation received! We'll confirm by phone shortly.";
    msg.className = 'text-center text-sm mt-4 text-gold'; msg.classList.remove('hidden');
    e.target.reset();
  } catch(err){
    msg.textContent = 'Something went wrong. Please call us directly.';
    msg.className = 'text-center text-sm mt-4 text-red-400'; msg.classList.remove('hidden');
    console.error(err);
  } finally { btn.disabled = false; btn.textContent = 'Confirm Reservation'; }
});

// ---------------- SPORTS BAR FIXTURES (sample — admin editable via events table tagged sportsbar) ----------------
function renderFixtures(){
  const list = document.getElementById('fixturesList');
  const fixtures = [
    { time:'Sat · 20:45', match:'Chelsea vs Arsenal', tag:'Big Screen' },
    { time:'Sun · 16:00', match:'Man City vs Liverpool', tag:'VIP Lounge' },
    { time:'Wed · 21:00', match:'Champions League Night', tag:'Big Screen' }
  ];
  list.innerHTML = fixtures.map(f => `
    <div class="flex items-center justify-between border-b border-hair pb-3">
      <span class="font-mono text-sm">${f.time}</span><span>${f.match}</span>
      <span class="text-gold font-mono text-xs uppercase">${f.tag}</span>
    </div>`).join('');
}

// ---------------- GALLERY ----------------
async function loadGallery(){
  const { data } = await sb.from('gallery').select('*').order('sort_order');
  state.gallery = data || [];
  renderGallery('all');
  document.querySelectorAll('.gallery-filter').forEach(btn => btn.addEventListener('click', () => {
    document.querySelectorAll('.gallery-filter').forEach(b=>b.classList.remove('bg-gold','text-black'));
    btn.classList.add('bg-gold','text-black');
    renderGallery(btn.dataset.cat);
  }));
}
function renderGallery(cat){
  const grid = document.getElementById('galleryGrid');
  const fallback = [
    {category:'restaurant', image_url:'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=700'},
    {category:'food', image_url:'https://images.unsplash.com/photo-1604329760661-e71dc83f8f26?q=80&w=700'},
    {category:'sportsbar', image_url:'https://images.unsplash.com/photo-1522069169874-c58ec4b76be5?q=80&w=700'},
    {category:'karaoke', image_url:'https://images.unsplash.com/photo-1571935441005-6f6d92ea9f97?q=80&w=700'},
    {category:'vip', image_url:'https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?q=80&w=700'},
    {category:'food', image_url:'https://images.unsplash.com/photo-1529193591184-b1d58069ecdd?q=80&w=700'},
  ];
  const items = (state.gallery && state.gallery.length) ? state.gallery : fallback;
  const list = cat==='all' ? items : items.filter(i=>i.category===cat);
  grid.innerHTML = list.map(g => `<div class="rounded-xl overflow-hidden break-inside-avoid"><img src="${g.image_url}" class="w-full object-cover" loading="lazy" alt="${g.caption||'Casablanca'}"></div>`).join('');
}

// ---------------- EVENTS PAGE ----------------
async function loadEvents(){
  const { data } = await sb.from('events').select('*').eq('active', true);
  const grid = document.getElementById('eventsGrid');
  grid.innerHTML = (data||[]).map(e => `
    <div class="card-hover glass rounded-2xl p-6">
      <span class="badge text-gold">${e.recurring_day || ''}</span>
      <h3 class="font-display text-2xl mt-2 mb-1">${e.title}</h3>
      <p class="text-sm muted">${e.description||''}</p>
    </div>`).join('');
}

// ---------------- REVIEWS ----------------
async function loadReviews(){
  const { data } = await sb.from('reviews').select('*').eq('approved', true).order('created_at', {ascending:false}).limit(6);
  const grid = document.getElementById('reviewsGrid');
  if (!data || !data.length){ grid.innerHTML = `<p class="muted text-center col-span-3">Be the first to leave a review after your visit.</p>`; return; }
  grid.innerHTML = data.map(r => `
    <div class="glass rounded-2xl p-6">
      <div class="stars mb-3">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</div>
      <p class="text-sm mb-4">${r.comment||''}</p>
      <p class="font-mono text-xs muted">— ${r.name}</p>
    </div>`).join('');
}

// ---------------- QR CODES ----------------
async function loadQR(){
  const { data } = await sb.from('qr_codes').select('*').eq('active', true);
  const grid = document.getElementById('qrGrid');
  grid.innerHTML = (data||[]).map(q => `
    <div class="glass rounded-xl p-4 flex flex-col items-center gap-2">
      <div class="w-20 h-20 bg-[var(--panel-2)] rounded-lg flex items-center justify-center overflow-hidden">
        ${q.image_url ? `<img src="${q.image_url}" class="w-full h-full object-cover">` : `<i data-lucide="qr-code" class="w-8 h-8 muted"></i>`}
      </div>
      <span class="badge muted">${q.label}</span>
    </div>`).join('');
  lucide.createIcons();
}

// ---------------- AUTH ----------------
document.getElementById('tabLogin').addEventListener('click', () => {
  document.getElementById('tabLogin').classList.add('bg-gold','text-black');
  document.getElementById('tabSignup').classList.remove('bg-gold','text-black');
  document.getElementById('loginForm').classList.remove('hidden');
  document.getElementById('signupForm').classList.add('hidden');
});
document.getElementById('tabSignup').addEventListener('click', () => {
  document.getElementById('tabSignup').classList.add('bg-gold','text-black');
  document.getElementById('tabLogin').classList.remove('bg-gold','text-black');
  document.getElementById('signupForm').classList.remove('hidden');
  document.getElementById('loginForm').classList.add('hidden');
});

document.getElementById('signupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const msg = document.getElementById('signupMsg');
  const { data, error } = await sb.auth.signUp({ email: fd.get('email'), password: fd.get('password') });
  if (error){ msg.textContent = error.message; msg.className='text-center text-sm text-red-400'; msg.classList.remove('hidden'); return; }
  if (data.user){
    await sb.from('profiles').insert([{ id: data.user.id, full_name: fd.get('full_name'), phone: fd.get('phone'), email: fd.get('email'), role:'customer' }]);
  }
  msg.textContent = 'Account created! Check your email to confirm, then log in.';
  msg.className='text-center text-sm text-gold'; msg.classList.remove('hidden');
  e.target.reset();
});

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const msg = document.getElementById('loginMsg');
  const { data, error } = await sb.auth.signInWithPassword({ email: fd.get('email'), password: fd.get('password') });
  if (error){ msg.textContent = error.message; msg.className='text-center text-sm text-red-400'; msg.classList.remove('hidden'); return; }
  state.session = data.session;
  await loadProfile();
  toast('Welcome back!');
  navigate('dashboard');
});

document.getElementById('forgotPasswordBtn').addEventListener('click', async () => {
  const email = prompt('Enter your account email to receive a reset link:');
  if (!email) return;
  const { error } = await sb.auth.resetPasswordForEmail(email);
  toast(error ? error.message : 'Password reset email sent.', !!error);
});

document.getElementById('logoutBtn').addEventListener('click', async () => {
  await sb.auth.signOut();
  state.session = null; state.profile = null;
  toast('Logged out');
  navigate('home');
});

async function loadProfile(){
  const { data: { session } } = await sb.auth.getSession();
  state.session = session;
  if (session){
    const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    state.profile = data;
  }
}

// ---------------- DASHBOARD ----------------
document.querySelectorAll('.dash-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.dash-tab').forEach(t=>t.classList.remove('bg-gold','text-black'));
    tab.classList.add('bg-gold','text-black');
    document.querySelectorAll('.dash-panel').forEach(p=>p.classList.add('hidden'));
    document.getElementById('dash' + tab.dataset.tab.charAt(0).toUpperCase() + tab.dataset.tab.slice(1)).classList.remove('hidden');
  });
});

async function loadDashboard(){
  await loadProfile();
  if (!state.session){ navigate('account'); toast('Please log in to view your account', true); return; }
  document.getElementById('dashGreeting').textContent = `Welcome, ${state.profile?.full_name || 'Guest'}`;
  document.getElementById('loyaltyPointsDisplay').textContent = state.profile?.loyalty_points || 0;
  document.getElementById('loyaltyTierDisplay').textContent = (state.profile?.loyalty_tier || 'bronze').replace(/^\w/, c=>c.toUpperCase());
  document.getElementById('walletDisplay').textContent = money(state.profile?.wallet_balance || 0);
  document.querySelector('#profileForm [name="full_name"]').value = state.profile?.full_name || '';
  document.querySelector('#profileForm [name="phone"]').value = state.profile?.phone || '';

  const { data: orders } = await sb.from('orders').select('*, order_items(*)').eq('customer_id', state.session.user.id).order('created_at', {ascending:false});
  document.getElementById('orderCountDisplay').textContent = orders?.length || 0;
  document.getElementById('dashOrders').innerHTML = (orders||[]).map(o => `
    <div class="glass rounded-xl p-5">
      <div class="flex justify-between items-center mb-2">
        <span class="font-mono text-gold">CB-${o.id.slice(0,8).toUpperCase()}</span>
        <span class="badge px-3 py-1 rounded-full border border-hair">${o.status}</span>
      </div>
      <p class="text-sm muted">${(o.order_items||[]).map(i=>`${i.quantity}× ${i.name}`).join(', ')}</p>
      <p class="font-mono text-sm mt-2">${money(o.total)}</p>
    </div>`).join('') || `<p class="muted text-center py-10">No orders yet.</p>`;

  const { data: reservations } = await sb.from('reservations').select('*').eq('customer_id', state.session.user.id).order('created_at', {ascending:false});
  document.getElementById('dashReservations').innerHTML = (reservations||[]).map(r => `
    <div class="glass rounded-xl p-5 flex justify-between items-center">
      <div><p class="font-display">${r.reservation_date} · ${r.reservation_time}</p><p class="text-sm muted">${r.guests} guests · ${r.area}</p></div>
      <span class="badge px-3 py-1 rounded-full border border-hair">${r.status}</span>
    </div>`).join('') || `<p class="muted text-center py-10">No reservations yet.</p>`;

  const favIds = JSON.parse(localStorage.getItem('cb_favs') || '[]');
  const favItems = state.menuItems.filter(i => favIds.includes(i.id));
  document.getElementById('dashFavorites').innerHTML = favItems.map(itemCard).join('') || `<p class="muted text-center col-span-3 py-10">No favorites yet.</p>`;

  const { data: addresses } = await sb.from('addresses').select('*').eq('customer_id', state.session.user.id);
  document.getElementById('addressList').innerHTML = (addresses||[]).map(a => `
    <div class="glass rounded-xl p-4 flex justify-between items-center">
      <div><p class="font-display">${a.label}</p><p class="text-sm muted">${a.address}</p></div>
      <button class="del-address muted hover:text-red-400" data-id="${a.id}"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
    </div>`).join('') || `<p class="muted text-center py-6">No saved addresses.</p>`;
  lucide.createIcons();
  document.querySelectorAll('.del-address').forEach(btn => btn.addEventListener('click', async () => {
    await sb.from('addresses').delete().eq('id', btn.dataset.id);
    loadDashboard();
  }));

  const { data: notifs } = await sb.from('notifications').select('*').eq('customer_id', state.session.user.id).order('created_at',{ascending:false});
  document.getElementById('dashNotifications').innerHTML = (notifs||[]).map(n => `
    <div class="glass rounded-xl p-4"><p class="font-display">${n.title}</p><p class="text-sm muted">${n.message||''}</p></div>`
  ).join('') || `<p class="muted text-center py-10">No notifications.</p>`;
}

document.getElementById('addAddressForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  if (!state.session) return;
  await sb.from('addresses').insert([{ customer_id: state.session.user.id, label: fd.get('label')||'Home', address: fd.get('address') }]);
  e.target.reset();
  loadDashboard();
});

document.getElementById('profileForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  if (!state.session) return;
  await sb.from('profiles').update({ full_name: fd.get('full_name'), phone: fd.get('phone') }).eq('id', state.session.user.id);
  toast('Profile updated');
  loadDashboard();
});

function toggleFavorite(id){
  let favs = JSON.parse(localStorage.getItem('cb_favs') || '[]');
  if (favs.includes(id)) favs = favs.filter(f=>f!==id); else favs.push(id);
  localStorage.setItem('cb_favs', JSON.stringify(favs));
  toast(favs.includes(id) ? 'Added to favorites' : 'Removed from favorites');
}

// ---------------- CONTACT FORM ----------------
document.getElementById('contactForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  await sb.from('notifications').insert([{ title:`Contact form: ${fd.get('name')}`, message:`${fd.get('contact')} — ${fd.get('message')}` , customer_id:null }]).catch(()=>{});
  const msg = document.getElementById('contactMsg');
  msg.textContent = "Message sent! We'll get back to you shortly.";
  msg.className='text-center text-sm text-gold'; msg.classList.remove('hidden');
  e.target.reset();
});

// ---------------- CART ROUTE RENDER HOOK ----------------
const originalNavigate = navigate;
navigate = function(route){
  originalNavigate(route);
  if (route === 'cart') renderCart();
  observeReveals();
};

// ---------------- PWA SERVICE WORKER ----------------
if ('serviceWorker' in navigator){
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  });
}

// ---------------- INIT ----------------
(async function init(){
  updateCartCount();
  await loadProfile();
  await Promise.all([loadSiteSettings(), loadTicker(), loadMenu(), loadGallery(), loadEvents(), loadReviews(), loadQR()]);
  renderFixtures();
  observeReveals();
  lucide.createIcons();
})();
