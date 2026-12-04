// Shared Firebase bootstrap for Al-Imad store (project linkbox-1f3f1).
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, serverTimestamp, query, where, orderBy, limit } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

export const firebaseConfig = {
  apiKey: "AIzaSyBVqLK-zM4jpqgUsYUULTXmJswevtRbZZE",
  authDomain: "linkbox-1f3f1.firebaseapp.com",
  projectId: "linkbox-1f3f1",
  storageBucket: "linkbox-1f3f1.firebasestorage.app",
  messagingSenderId: "270043434972",
  appId: "1:270043434972:web:2c15f53eab44d8fa8ec919"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export const C = {
  products: 'store_products',
  posts: 'store_posts',
  banners: 'store_banners',
  orders: 'store_orders',
  settings: 'store_settings',
};

export async function readSettings() {
  try {
    const s = await getDoc(doc(db, C.settings, 'main'));
    if (s.exists()) return s.data();
  } catch (e) { console.warn('settings read failed', e); }
  return {};
}

export async function listDocs(name, max = 200) {
  const snap = await getDocs(query(collection(db, name), limit(max)));
  const out = [];
  snap.forEach(d => out.push({ id: d.id, ...d.data() }));
  return out;
}

export function fmtPrice(n) {
  const v = Number(n) || 0;
  return v.toLocaleString('ar-EG', { maximumFractionDigits: 2 }) + ' ج.م';
}

export { doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection, getDocs, serverTimestamp, query, where, orderBy, limit, signInWithEmailAndPassword, signOut, onAuthStateChanged };
