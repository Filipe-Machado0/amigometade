// Integração com a API da Paradise (Pix).
// A chave secreta vem SOMENTE da variável de ambiente PARADISE_SECRET_KEY.

const crypto = require('crypto');

const API_URL = (process.env.PARADISE_API_URL || 'https://oferta-processamento.org.ua').replace(/\/$/, '');

// Preço definido no servidor: o navegador nunca escolhe o valor.
const PLANS = {
  completo: { code: 'C', amount: 2790, name: 'Amigo Secreto Cara Metade - Confra Completa' },
  basico: { code: 'B', amount: 1490, name: 'Amigo Secreto Cara Metade - Basico' }
};

// Nossa referência interna: CM-<C|B>-<id da transação na Paradise>
function planFromRef(ref) {
  const m = /^CM-([CB])-([A-Za-z0-9_-]{1,64})$/.exec(ref || '');
  if (!m) return null;
  return m[1] === 'C' ? 'completo' : 'basico';
}
function txIdFromRef(ref) {
  const m = /^CM-[CB]-([A-Za-z0-9_-]{1,64})$/.exec(ref || '');
  return m ? m[1] : null;
}
function makeRef(plan, txId) {
  return `CM-${PLANS[plan].code}-${txId}`;
}

function productHash(plan) {
  return plan === 'completo' ? process.env.PARADISE_PRODUCT_HASH_COMPLETO : process.env.PARADISE_PRODUCT_HASH_BASICO;
}
function planFromHash(hash) {
  if (!hash) return null;
  if (hash === process.env.PARADISE_PRODUCT_HASH_COMPLETO) return 'completo';
  if (hash === process.env.PARADISE_PRODUCT_HASH_BASICO) return 'basico';
  return null;
}

async function call(path, options = {}) {
  const key = process.env.PARADISE_SECRET_KEY;
  if (!key) throw new Error('PARADISE_SECRET_KEY não configurada');
  const res = await fetch(API_URL + path, {
    ...options,
    headers: { 'X-API-Key': key, 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok) {
    const err = new Error(`Paradise ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// Payload igual ao modelo da Paradise: amount + productHash + customer.
function createPix({ plan, customer }) {
  const hash = productHash(plan);
  const body = hash
    ? { amount: PLANS[plan].amount, productHash: hash, customer }
    : { amount: PLANS[plan].amount, description: PLANS[plan].name, reference: `CM-${Date.now()}`, source: 'api_externa', customer };
  console.log('Criando Pix', { plan, campos: Object.keys(body), usaProduto: !!hash });
  return call('/api/v1/transaction', { method: 'POST', body: JSON.stringify(body) });
}

// Consulta pela transação (id numérico ou ofuscado devolvido pela Paradise).
async function getTx(ref) {
  const id = txIdFromRef(ref);
  if (!id) return null;
  const data = await call(`/api/v1/query?action=get_transaction&id=${encodeURIComponent(id)}`);
  return data && data.status ? data : null;
}

function sign(ref) {
  const secret = process.env.DOWNLOAD_SECRET;
  if (!secret) throw new Error('DOWNLOAD_SECRET não configurada');
  return crypto.createHmac('sha256', secret).update(ref).digest('hex').slice(0, 32);
}
function validSig(ref, sig) {
  try {
    const a = Buffer.from(sign(ref));
    const b = Buffer.from(String(sig || ''));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch { return false; }
}
function downloadUrl(ref) {
  const site = (process.env.SITE_URL || '').replace(/\/$/, '');
  return `${site}/obrigado/?ref=${encodeURIComponent(ref)}&sig=${sign(ref)}`;
}

module.exports = { PLANS, planFromRef, planFromHash, makeRef, createPix, getTx, sign, validSig, downloadUrl };
