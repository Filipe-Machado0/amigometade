// POST /api/webhook?token=...  → a Paradise avisa aqui quando o status muda.
// A doc da Paradise não traz assinatura no webhook, então:
// 1) exigimos um token secreto na URL; 2) reconsultamos a transação na API antes de entregar.
const crypto = require('crypto');
const { PLANS, planFromHash, makeRef, getTx, downloadUrl } = require('../lib/paradise');

function sha256(v) {
  return crypto.createHash('sha256').update(String(v || '').trim().toLowerCase()).digest('hex');
}

async function sendEmail({ to, name, link, plan }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return console.warn('E-mail não configurado (RESEND_API_KEY / EMAIL_FROM)');
  const first = String(name || '').split(' ')[0] || 'Oi';
  const html = `
  <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#241A14">
    <h2 style="color:#C8102E">${first}, seu kit chegou! 🎄</h2>
    <p>Pagamento confirmado. Aqui está o seu <b>${PLANS[plan].name.replace('Amigo Secreto Cara Metade - ', 'Amigo Secreto Cara Metade · ')}</b>.</p>
    <p style="text-align:center;margin:28px 0">
      <a href="${link}" style="background:#C8102E;color:#fff;padding:16px 24px;border-radius:12px;text-decoration:none;font-weight:bold">BAIXAR MEU KIT</a>
    </p>
    <p>Guarde este e-mail: o link funciona sempre que você precisar baixar de novo.</p>
    <p>Boa confra! 😂</p>
  </div>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject: 'Seu kit Amigo Secreto Cara Metade chegou 🎄', html })
  });
  if (!r.ok) console.error('Falha no e-mail', r.status, await r.text());
}

async function sendPurchaseCAPI({ ref, plan, customer, tracking }) {
  const pixel = process.env.META_PIXEL_ID;
  const token = process.env.META_CAPI_TOKEN;
  if (!pixel || !token) return;
  const event = {
    event_name: 'Purchase',
    event_time: Math.floor(Date.now() / 1000),
    event_id: ref, // mesmo ID do pixel na página de obrigado (deduplicação)
    action_source: 'website',
    event_source_url: (process.env.SITE_URL || '') + '/obrigado/',
    user_data: {
      em: [sha256(customer.email)],
      ph: [sha256('55' + String(customer.phone || '').replace(/\D/g, ''))],
      fn: [sha256(String(customer.name || '').split(' ')[0])]
    },
    custom_data: { currency: 'BRL', value: PLANS[plan].amount / 100, content_name: PLANS[plan].name, utm_campaign: tracking && tracking.utm_campaign }
  };
  const r = await fetch(`https://graph.facebook.com/v21.0/${pixel}/events?access_token=${token}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [event] })
  });
  if (!r.ok) console.error('Falha no CAPI', r.status, await r.text());
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).end();
  if (!process.env.WEBHOOK_TOKEN || req.query.token !== process.env.WEBHOOK_TOKEN) return res.status(401).end();

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const plan = planFromHash(body.product && body.product.hash);
  if (!plan || body.status !== 'approved' || body.transaction_id == null) return res.status(200).json({ ok: true });
  const ref = makeRef(plan, String(body.transaction_id));

  try {
    // Confirma direto na Paradise: só entrega se a API disser que está aprovado
    // e se o valor bater com o plano.
    const tx = await getTx(ref);
    if (!tx || tx.status !== 'approved' || Number(tx.amount) !== PLANS[plan].amount) {
      console.warn('Webhook não confirmado na API', ref, tx && tx.status, tx && tx.amount);
      return res.status(200).json({ ok: true });
    }
    const customer = body.customer || {};
    await sendEmail({ to: customer.email, name: customer.name, link: downloadUrl(ref), plan });
    await sendPurchaseCAPI({ ref, plan, customer, tracking: body.tracking });
  } catch (e) {
    console.error('Erro no webhook', e.status, e.data || e.message);
  }
  return res.status(200).json({ received: true });
};
