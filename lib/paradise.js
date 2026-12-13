// Integração com a API da Paradise (Pix).
// A chave secreta vem SOMENTE da variável de ambiente PARADISE_SECRET_KEY.

const crypto = require('crypto');

const API_URL = (process.env.PARADISE_API_URL || 'https://oferta-processamento.org.ua').replace(/\/$/, '');

// Preço definido no servidor: o navegador nunca escolhe o valor.
const PLANS = {
  completo: { code: 'C', amount: 2790, name: 'Amigo Secreto Cara Metade - Confra Completa' },
  basico: { code: 'B', amount: 1490, name: 'Amigo Secreto Cara Metade - Basico' }
};

function planFromRef(ref) {
  const m = /^CM-([CB])-/.exec(ref || '');
  if (!m) return null;
  return m[1] === 'C' ? 'completo' : 'basico';
}

function newReference(plan) {
  return `CM-${PLANS[plan].code}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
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

// Se o produto estiver cadastrado na Paradise, usa o hash dele; senão, api_externa.
function productHash(plan) {
  return plan === 'completo' ? process.env.PARADISE_PRODUCT_HASH_COMPLETO : process.env.PARADISE_PRODUCT_HASH_BASICO;
}

function createPix({ plan, reference, customer, tracking, postbackUrl }) {
  const p = PLANS[plan];
  return call('/api/v1/transaction', {
    method: 'POST',
    body: JSON.stringify({
      amount: p.amount,
      description: p.name,
      reference,
      postback_url: postbackUrl,
      ...(productHash(plan) ? { productHash: productHash(plan) } : { source: 'api_externa' }),
      customer,
      ...(tracking && Object.keys(tracking).length ? { tracking } : {})
    })
  });
}

// Consulta pela nossa referência. A resposta é sempre um array.
async function getByReference(reference) {
  const data = await call(`/api/v1/query?action=list_transactions&external_id=${encodeURIComponent(reference)}`);
  const list = Array.isArray(data) ? data : [];
  return list[0] || null;
}

// Assinatura do link de download (evita que alguém gere link sem pagar).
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

module.exports = { PLANS, planFromRef, newReference, createPix, getByReference, sign, validSig, downloadUrl };
