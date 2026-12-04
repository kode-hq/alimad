import { auth, db, C, fmtPrice, listDocs, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, collection, getDocs, query, orderBy, limit, serverTimestamp, signInWithEmailAndPassword, signOut, onAuthStateChanged } from './fb.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function toast(msg){const t=$('toast');t.textContent=msg;t.classList.add('on');clearTimeout(t._tm);t._tm=setTimeout(()=>t.classList.remove('on'),2400);}
const CATS = ['مستلزمات طبية', 'عناية بالبشرة', 'عناية بالشعر', 'فيتامينات ومكملات'];
const state = { products: [], posts: [], banners: [], orders: [] };

/* ---------- auth ---------- */
onAuthStateChanged(auth, u => {
  // Only the store owner's email/password account counts. Anonymous sessions
  // (shared with the Kode app on this origin) are signed out.
  if (u && u.isAnonymous) { signOut(auth); return; }
  $('loginView').classList.toggle('hidden', !!u);
  $('panelView').classList.toggle('hidden', !u);
  if (u) { $('whoami').textContent = u.email; refreshAll(); }
});
$('loginBtn').onclick = async () => {
  $('loginErr').classList.add('hidden');
  try { await signInWithEmailAndPassword(auth, $('liEmail').value.trim(), $('liPass').value); }
  catch (e) { console.error(e); $('loginErr').textContent = 'بيانات الدخول غير صحيحة'; $('loginErr').classList.remove('hidden'); }
};
$('liPass').addEventListener('keydown', e => { if (e.key === 'Enter') $('loginBtn').click(); });
$('logoutBtn').onclick = () => signOut(auth);

/* ---------- tabs ---------- */
document.querySelectorAll('.adm-nav button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.adm-nav button').forEach(x=>x.classList.remove('on'));
  b.classList.add('on');
  ['orders','products','posts','banners','settings'].forEach(t => $('tab-'+t).classList.toggle('hidden', t !== b.dataset.tab));
});

async function refreshAll() {
  const [products, posts, banners] = await Promise.all([listDocs(C.products), listDocs(C.posts), listDocs(C.banners)]);
  state.products = products; state.posts = posts; state.banners = banners;
  try {
    const os = await getDocs(query(collection(db, C.orders), orderBy('createdAt','desc'), limit(200)));
    state.orders = []; os.forEach(d => state.orders.push({ id: d.id, ...d.data() }));
  } catch (e) { console.warn('orders query', e); state.orders = []; }
  $('stProducts').textContent = products.length;
  $('stPosts').textContent = posts.length;
  $('stOrders').textContent = state.orders.length;
  $('stNewOrders').textContent = state.orders.filter(o=>o.status==='new').length;
  renderOrders(); renderProducts(); renderPosts(); renderBanners(); loadSettings();
}

/* ---------- orders ---------- */
const STATUSES = { new:'جديد', confirmed:'مؤكد', delivered:'تم التوصيل', canceled:'ملغي' };
function renderOrders() {
  $('noOrders').classList.toggle('hidden', state.orders.length > 0);
  $('ordersBody').innerHTML = state.orders.map(o => `
    <tr><td><b>${esc(o.id.slice(0,8).toUpperCase())}</b><br><small>${o.createdAt?.seconds?new Date(o.createdAt.seconds*1000).toLocaleString('ar-EG'):''}</small></td>
    <td><b>${esc(o.customer?.name)}</b><br><small dir="ltr">${esc(o.customer?.phone)}</small><br><small>${esc(o.customer?.address)}</small>
    <br><small>${(o.items||[]).map(i=>esc(i.name)+' ×'+i.qty).join('، ')}</small>
    ${o.customer?.notes?`<br><small>ملاحظات: ${esc(o.customer.notes)}</small>`:''}</td>
    <td>${fmtPrice(o.total)}</td>
    <td>${o.payment==='cod'?'عند الاستلام':'إنستاباي'}</td>
    <td><span class="pill ${esc(o.status)}">${STATUSES[o.status]||o.status}</span></td>
    <td>${Object.keys(STATUSES).filter(s=>s!==o.status).map(s=>`<button class="actbtn" data-o="${o.id}" data-s="${s}">${STATUSES[s]}</button>`).join('')}</td></tr>`).join('');
  $('ordersBody').querySelectorAll('[data-o]').forEach(b => b.onclick = async () => {
    await updateDoc(doc(db, C.orders, b.dataset.o), { status: b.dataset.s });
    toast('تم تحديث حالة الطلب'); refreshAll();
  });
}

/* ---------- generic editor ---------- */
let editing = null; // {coll, id, fields:[{key,label,type}], title}
function openEditor(title, coll, id, fields, values) {
  editing = { coll, id, fields };
  $('emTitle').textContent = title;
  $('emFields').innerHTML = fields.map(f => {
    const v = values?.[f.key] ?? '';
    if (f.type === 'textarea') return `<div class="frow"><label>${f.label}</label><textarea data-k="${f.key}" rows="4">${esc(v)}</textarea></div>`;
    if (f.type === 'select') return `<div class="frow"><label>${f.label}</label><select data-k="${f.key}">${f.options.map(o=>`<option ${o===v?'selected':''}>${o}</option>`).join('')}</select></div>`;
    if (f.type === 'checkbox') return `<div class="frow"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-k="${f.key}" ${v!==false?'checked':''} style="width:auto"> ${f.label}</label></div>`;
    return `<div class="frow"><label>${f.label}</label><input data-k="${f.key}" type="${f.type||'text'}" value="${esc(v)}"></div>`;
  }).join('');
  $('editModal').classList.remove('hidden');
}
$('emCancel').onclick = () => $('editModal').classList.add('hidden');
$('emSave').onclick = async () => {
  const data = {};
  editing.fields.forEach(f => {
    const el = $('emFields').querySelector(`[data-k="${f.key}"]`);
    if (f.type === 'checkbox') data[f.key] = el.checked;
    else if (f.type === 'number') data[f.key] = Number(el.value) || 0;
    else data[f.key] = el.value.trim();
  });
  try {
    if (editing.id) await updateDoc(doc(db, editing.coll, editing.id), data);
    else { data.createdAt = serverTimestamp(); await addDoc(collection(db, editing.coll), data); }
    $('editModal').classList.add('hidden'); toast('تم الحفظ'); refreshAll();
  } catch (e) { console.error(e); toast('فشل الحفظ — تأكد من صلاحيات الدخول'); }
};

/* ---------- products ---------- */
const P_FIELDS = [
  { key:'name', label:'اسم المنتج *' },
  { key:'category', label:'القسم', type:'select', options: CATS },
  { key:'price', label:'السعر (ج.م) *', type:'number' },
  { key:'oldPrice', label:'السعر قبل الخصم (اختياري)', type:'number' },
  { key:'stock', label:'المخزون (0 = نفدت الكمية)', type:'number' },
  { key:'image', label:'رابط صورة المنتج (اختياري)', },
  { key:'badge', label:'شارة مميزة (اختياري: جديد / الأكثر مبيعًا)' },
  { key:'desc', label:'وصف قصير', type:'textarea' },
  { key:'active', label:'ظاهر في المتجر', type:'checkbox' },
];
function renderProducts() {
  $('productsBody').innerHTML = state.products.map(p => `
    <tr><td><img src="${esc(p.image||'./assets/ph-med.svg')}" onerror="this.src='./assets/ph-med.svg'"></td>
    <td><b>${esc(p.name)}</b></td><td>${esc(p.category)}</td>
    <td>${fmtPrice(p.price)}${p.oldPrice?`<br><s style="color:#999;font-size:.75rem">${fmtPrice(p.oldPrice)}</s>`:''}</td>
    <td>${p.stock===0?'<span class="pill canceled">نفد</span>':(p.stock??'—')}</td>
    <td>${p.active!==false?'✅':'🚫'}</td>
    <td><button class="actbtn" data-e="${p.id}">تعديل</button><button class="actbtn red" data-x="${p.id}">حذف</button></td></tr>`).join('');
  $('productsBody').querySelectorAll('[data-e]').forEach(b => b.onclick = () => {
    const p = state.products.find(x=>x.id===b.dataset.e);
    openEditor('تعديل منتج', C.products, p.id, P_FIELDS, p);
  });
  $('productsBody').querySelectorAll('[data-x]').forEach(b => b.onclick = async () => {
    if (!confirm('حذف المنتج نهائيًا؟')) return;
    await deleteDoc(doc(db, C.products, b.dataset.x)); toast('تم الحذف'); refreshAll();
  });
}
$('addProduct').onclick = () => openEditor('منتج جديد', C.products, null, P_FIELDS, { active:true, stock:10 });
$('seedBtn').onclick = async () => {
  const seed = [
    { name:'ترمومتر ديجيتال', category:'مستلزمات طبية', price:120, oldPrice:150, stock:25, badge:'الأكثر مبيعًا', desc:'ترمومتر ديجيتال سريع القياس مع شاشة واضحة وجرس تنبيه.' },
    { name:'جهاز قياس ضغط الدم', category:'مستلزمات طبية', price:950, stock:8, desc:'جهاز قياس ضغط دم أوتوماتيك للذراع مع ذاكرة للقراءات.' },
    { name:'جهاز قياس السكر + 50 شريط', category:'مستلزمات طبية', price:780, oldPrice:890, stock:12, desc:'طقم كامل لمتابعة السكر في المنزل بدقة عالية.' },
    { name:'ماسك طبي 3 طبقات (50 قطعة)', category:'مستلزمات طبية', price:95, stock:60, desc:'علبة ماسكات طبية 3 طبقات بفلتر عالي الكفاءة.' },
    { name:'قفازات طبية (100 قطعة)', category:'مستلزمات طبية', price:180, stock:40, desc:'قفازات لاتكس/نيتريل للاستخدام الطبي والمنزلي.' },
    { name:'كريم مرطب للبشرة الجافة', category:'عناية بالبشرة', price:220, oldPrice:265, stock:20, badge:'جديد', desc:'ترطيب عميق يدوم 48 ساعة، مناسب للبشرة الحساسة.' },
    { name:'واقي شمس SPF50', category:'عناية بالبشرة', price:340, stock:15, desc:'حماية عالية من الشمس بدون ملمس دهني.' },
    { name:'غسول للبشرة الدهنية', category:'عناية بالبشرة', price:185, stock:18, desc:'ينظف بعمق وينظم إفراز الدهون بدون جفاف.' },
    { name:'شامبو ضد القشرة', category:'عناية بالشعر', price:165, stock:22, desc:'شامبو علاجي ضد القشرة بخلاصة المنثول المنعش.' },
    { name:'سيروم للشعر بالكيراتين', category:'عناية بالشعر', price:260, oldPrice:310, stock:14, desc:'سيروم مغذي يعالج التقصف والهيشان.' },
    { name:'فيتامين سي 1000 مجم (20 قرص فوار)', category:'فيتامينات ومكملات', price:145, stock:30, desc:'دعم المناعة اليومي بفيتامين سي عالي التركيز.' },
    { name:'أوميجا 3 (60 كبسولة)', category:'فيتامينات ومكملات', price:390, stock:10, desc:'زيت سمك نقي لدعم القلب والتركيز.' },
  ];
  for (const s of seed) await addDoc(collection(db, C.products), { ...s, active:true, createdAt: serverTimestamp() });
  toast('اتضافت المنتجات التجريبية'); refreshAll();
};

/* ---------- posts ---------- */
const PO_FIELDS = [
  { key:'title', label:'عنوان المنشور *' },
  { key:'image', label:'رابط صورة (اختياري)' },
  { key:'body', label:'نص المنشور *', type:'textarea' },
  { key:'published', label:'منشور على الموقع', type:'checkbox' },
];
function renderPosts() {
  $('postsBody').innerHTML = state.posts.map(p => `
    <tr><td><b>${esc(p.title)}</b></td>
    <td>${p.createdAt?.seconds?new Date(p.createdAt.seconds*1000).toLocaleDateString('ar-EG'):'—'}</td>
    <td>${p.published!==false?'✅':'🚫'}</td>
    <td><button class="actbtn" data-e="${p.id}">تعديل</button><button class="actbtn red" data-x="${p.id}">حذف</button></td></tr>`).join('');
  $('postsBody').querySelectorAll('[data-e]').forEach(b => b.onclick = () => openEditor('تعديل منشور', C.posts, b.dataset.e, PO_FIELDS, state.posts.find(x=>x.id===b.dataset.e)));
  $('postsBody').querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { if(confirm('حذف المنشور؟')){ await deleteDoc(doc(db,C.posts,b.dataset.x)); toast('تم الحذف'); refreshAll(); } });
}
$('addPost').onclick = () => openEditor('منشور جديد', C.posts, null, PO_FIELDS, { published:true });

/* ---------- banners ---------- */
const B_FIELDS = [
  { key:'title', label:'عنوان البانر *' },
  { key:'tag', label:'كلمة صغيرة فوق العنوان (مثال: عرض خاص)' },
  { key:'text', label:'نص قصير' },
  { key:'image', label:'رابط صورة خلفية (اختياري)' },
  { key:'cta', label:'نص الزر (مثال: تسوّق الآن)' },
  { key:'link', label:'رابط الزر (اختياري)' },
  { key:'active', label:'مفعّل', type:'checkbox' },
];
function renderBanners() {
  $('bannersBody').innerHTML = state.banners.map(b => `
    <tr><td><b>${esc(b.title)}</b></td><td>${esc(b.text||'')}</td><td>${b.active!==false?'✅':'🚫'}</td>
    <td><button class="actbtn" data-e="${b.id}">تعديل</button><button class="actbtn red" data-x="${b.id}">حذف</button></td></tr>`).join('');
  $('bannersBody').querySelectorAll('[data-e]').forEach(b => b.onclick = () => openEditor('تعديل بانر', C.banners, b.dataset.e, B_FIELDS, state.banners.find(x=>x.id===b.dataset.e)));
  $('bannersBody').querySelectorAll('[data-x]').forEach(b => b.onclick = async () => { if(confirm('حذف البانر؟')){ await deleteDoc(doc(db,C.banners,b.dataset.x)); toast('تم الحذف'); refreshAll(); } });
}
$('addBanner').onclick = () => openEditor('بانر جديد', C.banners, null, B_FIELDS, { active:true });

/* ---------- settings ---------- */
async function loadSettings() {
  const s = await getDoc(doc(db, C.settings, 'main'));
  const v = s.exists() ? s.data() : {};
  $('sAnnouncement').value = v.announcement || '';
  $('sPhone').value = v.phone || '';
  $('sWhatsapp').value = v.whatsapp || '';
  $('sInstapay').value = v.instapay || '';
  $('sDeliveryFee').value = v.deliveryFee ?? 0;
  $('sAddress').value = v.address || '';
  $('sAbout').value = v.about || '';
}
$('saveSettings').onclick = async () => {
  try {
    await setDoc(doc(db, C.settings, 'main'), {
      announcement: $('sAnnouncement').value.trim(),
      phone: $('sPhone').value.trim(),
      whatsapp: $('sWhatsapp').value.trim(),
      instapay: $('sInstapay').value.trim(),
      deliveryFee: Number($('sDeliveryFee').value) || 0,
      address: $('sAddress').value.trim(),
      about: $('sAbout').value.trim(),
    }, { merge: true });
    toast('تم حفظ الإعدادات');
  } catch (e) { console.error(e); toast('فشل الحفظ'); }
};
