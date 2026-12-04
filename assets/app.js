import { db, C, readSettings, listDocs, fmtPrice, doc, addDoc, collection, serverTimestamp } from './fb.js';

const $ = id => document.getElementById(id);
const state = { products: [], posts: [], banners: [], settings: {}, cart: JSON.parse(localStorage.getItem('alimad_cart') || '[]'), cat: 'all', q: '' };
const CATS = ['مستلزمات طبية', 'عناية بالبشرة', 'عناية بالشعر', 'فيتامينات ومكملات'];

document.getElementById('year').textContent = new Date().getFullYear();

function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(t._tm); t._tm = setTimeout(() => t.classList.remove('on'), 2200);
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ph = c => './assets/ph-' + (c === 'عناية بالبشرة' ? 'skin' : c === 'عناية بالشعر' ? 'hair' : c === 'فيتامينات ومكملات' ? 'vit' : 'med') + '.svg';
const imgOf = p => p.image || ph(p.category);

/* ---------- load ---------- */
async function boot() {
  const [settings, products, posts, banners] = await Promise.all([
    readSettings(), listDocs(C.products), listDocs(C.posts), listDocs(C.banners)
  ]);
  state.settings = settings; state.products = products.filter(p => p.active !== false);
  state.posts = posts.filter(p => p.published !== false).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0));
  state.banners = banners.filter(b => b.active !== false);
  renderChrome(); renderCats(); renderGrid(); renderPosts(); renderCart();
}
function renderChrome() {
  const s = state.settings;
  if (s.announcement) { const a = $('announce'); a.textContent = s.announcement; a.classList.remove('hidden'); }
  if (s.phone) $('footContact').innerHTML = `موبايل: <a href="tel:${esc(s.phone)}" dir="ltr">${esc(s.phone)}</a>` + (s.whatsapp ? `<br>واتساب: <a href="https://wa.me/${esc(s.whatsapp)}" target="_blank" rel="noopener" dir="ltr">${esc(s.whatsapp)}</a>` : '') + (s.address ? `<br>${esc(s.address)}` : '');
  if (s.about) $('footAbout').textContent = s.about;
  renderBanners();
}
function renderBanners() {
  const wrap = $('banners'); const bs = state.banners;
  if (!bs.length) return;
  wrap.innerHTML = bs.map((b, i) => `
    <div class="banner-slide ${i===0?'on':''}">
      <div class="txt"><small>${esc(b.tag || 'عرض خاص')}</small><h2>${esc(b.title)}</h2><p>${esc(b.text || '')}</p>
      ${b.link ? `<a class="cta" href="${esc(b.link)}">${esc(b.cta || 'اطلب الآن')}</a>` : `<a class="cta" href="#shop">${esc(b.cta || 'تسوّق الآن')}</a>`}</div>
      ${b.image ? `<img src="${esc(b.image)}" alt="">` : ''}
    </div>`).join('') + `<div class="banner-dots">${bs.map((_,i)=>`<i data-i="${i}" class="${i===0?'on':''}"></i>`).join('')}</div>`;
  let cur = 0;
  const show = i => { cur = i; wrap.querySelectorAll('.banner-slide').forEach((s,j)=>s.classList.toggle('on', j===i)); wrap.querySelectorAll('.banner-dots i').forEach((d,j)=>d.classList.toggle('on', j===i)); };
  wrap.querySelectorAll('.banner-dots i').forEach(d => d.onclick = () => show(+d.dataset.i));
  if (bs.length > 1) setInterval(() => show((cur+1) % bs.length), 5000);
}

/* ---------- products ---------- */
function renderCats() {
  const cats = ['all', ...CATS.filter(c => state.products.some(p => p.category === c))];
  $('cats').innerHTML = cats.map(c => `<button class="chip ${state.cat===c?'on':''}" data-c="${esc(c)}">${c==='all'?'الكل':esc(c)}</button>`).join('');
  $('cats').querySelectorAll('.chip').forEach(b => b.onclick = () => { state.cat = b.dataset.c; renderCats(); renderGrid(); });
}
function visible() {
  return state.products.filter(p =>
    (state.cat === 'all' || p.category === state.cat) &&
    (!state.q || (p.name + ' ' + (p.desc||'')).includes(state.q)));
}
function renderGrid() {
  const list = visible();
  $('shopTitle').textContent = state.q ? `نتائج البحث: ${state.q}` : (state.cat === 'all' ? 'كل المنتجات' : state.cat);
  $('emptyShop').classList.toggle('hidden', list.length > 0);
  $('grid').innerHTML = list.map(p => {
    const inCart = state.cart.some(c => c.id === p.id);
    const out = p.stock === 0;
    const off = p.oldPrice && Number(p.oldPrice) > Number(p.price);
    return `<div class="card ${out?'outofstock':''}">
      <div class="ph"><img loading="lazy" src="${esc(imgOf(p))}" alt="${esc(p.name)}" onerror="this.src='${ph(p.category)}'">
        ${out ? '<span class="badge">نفدت الكمية</span>' : off ? `<span class="badge">خصم ${Math.round((1-p.price/p.oldPrice)*100)}%</span>` : p.badge ? `<span class="badge green">${esc(p.badge)}</span>` : ''}
      </div>
      <div class="body">
        <span class="cat">${esc(p.category||'')}</span>
        <div class="name">${esc(p.name)}</div>
        ${p.desc ? `<div class="desc">${esc(p.desc)}</div>` : ''}
        <div class="price"><b>${fmtPrice(p.price)}</b>${off?`<s>${fmtPrice(p.oldPrice)}</s>`:''}</div>
        <button class="addbtn ${inCart?'in':''}" data-add="${p.id}">${out?'غير متوفر':inCart?'✓ في السلة — أضف قطعة':'أضف إلى السلة'}</button>
      </div></div>`;
  }).join('');
  $('grid').querySelectorAll('[data-add]').forEach(b => b.onclick = () => addToCart(b.dataset.add));
}
$('searchInput').addEventListener('input', e => { state.q = e.target.value.trim(); renderGrid(); });

/* ---------- cart ---------- */
function saveCart() { localStorage.setItem('alimad_cart', JSON.stringify(state.cart)); renderCart(); renderGrid(); }
function addToCart(id) {
  const p = state.products.find(x => x.id === id); if (!p || p.stock === 0) return;
  const it = state.cart.find(c => c.id === id);
  if (it) it.qty++; else state.cart.push({ id, qty: 1 });
  saveCart(); toast('اتضافت للسلة: ' + p.name); openDrawer();
}
function renderCart() {
  const count = state.cart.reduce((s,c)=>s+c.qty,0);
  $('cartCount').textContent = count;
  const items = state.cart.map(c => ({...c, p: state.products.find(x=>x.id===c.id)})).filter(c=>c.p);
  $('cartItems').innerHTML = items.length ? items.map(c => `
    <div class="ci"><img src="${esc(imgOf(c.p))}" onerror="this.src='${ph(c.p.category)}'">
      <div><div class="nm">${esc(c.p.name)}</div><div class="pr">${fmtPrice(c.p.price)}</div>
      <div class="qty"><button data-d="${c.id}">−</button><span>${c.qty}</span><button data-i="${c.id}">+</button></div></div>
      <button class="rm" data-r="${c.id}">حذف</button></div>`).join('')
    : '<p style="text-align:center;color:var(--mut);padding:2rem">السلة فاضية — اختار منتجاتك.</p>';
  const sub = items.reduce((s,c)=>s + c.qty * Number(c.p.price||0), 0);
  const fee = Number(state.settings.deliveryFee) || 0;
  $('subTotal').textContent = fmtPrice(sub);
  $('delFee').textContent = fee ? fmtPrice(fee) : 'حسب المنطقة';
  $('grandTotal').textContent = fmtPrice(sub + fee);
  $('checkoutBtn').style.display = items.length ? '' : 'none';
  $('cartItems').querySelectorAll('[data-i]').forEach(b=>b.onclick=()=>{state.cart.find(c=>c.id===b.dataset.i).qty++;saveCart();});
  $('cartItems').querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{const it=state.cart.find(c=>c.id===b.dataset.d);it.qty--;if(it.qty<1)state.cart=state.cart.filter(c=>c!==it);saveCart();});
  $('cartItems').querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{state.cart=state.cart.filter(c=>c.id!==b.dataset.r);saveCart();});
}
const openDrawer = () => { $('drawer').classList.add('on'); $('overlay').classList.add('on'); };
const closeDrawer = () => { $('drawer').classList.remove('on'); $('overlay').classList.remove('on'); };
$('cartOpen').onclick = openDrawer;
$('cartClose').onclick = closeDrawer;
$('overlay').onclick = () => { closeDrawer(); closeModal(); };

/* ---------- checkout ---------- */
const openModal = () => $('checkoutModal').classList.remove('hidden');
const closeModal = () => $('checkoutModal').classList.add('hidden');
$('checkoutBtn').onclick = () => { closeDrawer(); $('coForm').classList.remove('hidden'); $('coDone').classList.add('hidden'); openModal(); };
$('coCancel').onclick = closeModal;
document.querySelectorAll('.payopt').forEach(o => o.addEventListener('click', () => {
  document.querySelectorAll('.payopt').forEach(x=>x.classList.remove('sel'));
  o.classList.add('sel'); o.querySelector('input').checked = true;
  const insta = o.querySelector('input').value === 'instapay';
  const note = $('instaNote');
  if (insta) {
    const h = state.settings.instapay || 'هيتم إرسال بيانات التحويل على واتساب بعد تأكيد الطلب';
    note.textContent = 'حساب إنستاباي: ' + h;
    note.classList.remove('hidden');
  } else note.classList.add('hidden');
}));
$('placeOrder').onclick = async () => {
  const name = $('coName').value.trim(), phone = $('coPhone').value.trim(), addr = $('coAddr').value.trim();
  if (!name || !phone || !addr) { toast('املأ الاسم والموبايل والعنوان'); return; }
  if (!/^01[0-9]{9}$/.test(phone.replace(/\s/g,''))) { toast('رقم الموبايل غير صحيح'); return; }
  const items = state.cart.map(c => { const p = state.products.find(x=>x.id===c.id); return { id:c.id, name:p?.name||'', price:Number(p?.price)||0, qty:c.qty }; });
  const sub = items.reduce((s,i)=>s+i.price*i.qty,0), fee = Number(state.settings.deliveryFee)||0;
  const payment = document.querySelector('input[name=pay]:checked').value;
  const btn = $('placeOrder'); btn.disabled = true; btn.textContent = 'جاري إرسال الطلب…';
  try {
    const ref = await addDoc(collection(db, C.orders), {
      customer: { name, phone, address: addr, notes: $('coNotes').value.trim() },
      items, subtotal: sub, deliveryFee: fee, total: sub + fee,
      payment, status: 'new', createdAt: serverTimestamp(), source: 'web'
    });
    $('orderNo').textContent = ref.id.slice(0,8).toUpperCase();
    const wa = (state.settings.whatsapp||'').replace(/[^0-9]/g,'');
    if (wa) $('waConfirm').href = `https://wa.me/${wa}?text=` + encodeURIComponent(`طلب جديد رقم ${ref.id.slice(0,8).toUpperCase()} من متجر مكتب العماد\nالاسم: ${name}\nالإجمالي: ${fmtPrice(sub+fee)}\nالدفع: ${payment==='cod'?'عند الاستلام':'إنستاباي'}`);
    else $('waConfirm').style.display = 'none';
    state.cart = []; saveCart();
    $('coForm').classList.add('hidden'); $('coDone').classList.remove('hidden');
  } catch (e) { console.error(e); toast('حصلت مشكلة — جرب تاني'); }
  btn.disabled = false; btn.textContent = 'تأكيد الطلب';
};
$('coBack').onclick = () => { closeModal(); };

/* ---------- posts ---------- */
function renderPosts() {
  const ps = state.posts.slice(0, 6);
  $('postsSec').style.display = ps.length ? '' : 'none';
  $('posts').innerHTML = ps.map(p => `
    <article class="post">${p.image?`<img src="${esc(p.image)}" alt="">`:''}
      <div class="p"><h3>${esc(p.title)}</h3>
      <time>${p.createdAt?.seconds ? new Date(p.createdAt.seconds*1000).toLocaleDateString('ar-EG',{day:'numeric',month:'long',year:'numeric'}) : ''}</time>
      <p>${esc((p.body||'').slice(0,160))}</p>
      <a href="#post/${p.id}" style="font-weight:700;font-size:.85rem">اقرأ المزيد ←</a></div></article>`).join('');
}
function route() {
  const m = location.hash.match(/^#post\/(.+)$/);
  const pv = $('postView');
  const show = on => { $('hero').style.display = on?'':'none'; $('shop').style.display = on?'':'none'; $('postsSec').style.display = on?'':'none'; document.querySelector('.cats').style.display = on?'':'none'; };
  if (!m) { pv.classList.add('hidden'); show(true); return; }
  const p = state.posts.find(x => x.id === m[1]);
  if (!p) { pv.classList.add('hidden'); show(true); return; }
  show(false);
  pv.innerHTML = `<div class="postview"><h1>${esc(p.title)}</h1>
    <time>${p.createdAt?.seconds ? new Date(p.createdAt.seconds*1000).toLocaleDateString('ar-EG',{day:'numeric',month:'long',year:'numeric'}) : ''}</time>
    ${p.image?`<img src="${esc(p.image)}">`:''}<div class="body">${esc(p.body||'')}</div>
    <p style="margin-top:1rem"><a href="#shop">← رجوع للمتجر</a></p></div>`;
  pv.classList.remove('hidden'); window.scrollTo(0,0);
}
window.addEventListener('hashchange', route);
boot().then(route).catch(e => { console.error(e); toast('مشكلة في تحميل المتجر'); });
