// POST /api/pix  → gera a cobrança Pix na Paradise
const { PLANS, newReference, createPix } = require('../lib/paradise');

const digits = (v) => String(v || '').replace(/\D/g, '');

function validCPF(cpf) {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  for (let t = 9; t < 11; t++) {
    let s = 0;
    for (let i = 0; i < t; i++) s += Number(cpf[i]) * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(cpf[t])) return false;
  }
  return true;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const plan = PLANS[body.plan] ? body.plan : null;
  const name = String(body.name || '').trim().slice(0, 120);
  const email = String(body.email || '').trim().toLowerCase().slice(0, 160);
  const document = digits(body.document);
  const phone = digits(body.phone);

  if (!plan) return res.status(400).json({ error: 'Plano inválido' });
  if (name.split(/\s+/).length < 2) return res.status(400).json({ error: 'Informe nome e sobrenome' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'E-mail inválido' });
  if (!validCPF(document)) return res.status(400).json({ error: 'CPF inválido' });
  if (phone.length < 10 || phone.length > 11) return res.status(400).json({ error: 'WhatsApp com DDD inválido' });

  const t = body.tracking || {};
  const tracking = {};
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'src', 'sck'].forEach((k) => {
    if (t[k]) tracking[k] = String(t[k]).slice(0, 200);
  });

  const reference = newReference(plan);
  const site = (process.env.SITE_URL || '').replace(/\/$/, '');
  const postbackUrl = `${site}/api/webhook?token=${encodeURIComponent(process.env.WEBHOOK_TOKEN || '')}`;

  try {
    const r = await createPix({ plan, reference, customer: { name, email, document, phone }, tracking, postbackUrl });
    if (!r || !r.qr_code) throw new Error('Resposta sem QR Code');
    return res.status(200).json({
      reference,
      amount: PLANS[plan].amount,
      qr_code: r.qr_code,
      qr_code_base64: r.qr_code_base64,
      expires_at: r.expires_at || null
    });
  } catch (e) {
    console.error('Erro ao gerar Pix', e.status, e.data || e.message);
    if (e.status === 400 || e.status === 422) {
      return res.status(400).json({ error: 'Não conseguimos gerar o Pix com esses dados. Confira nome completo e CPF (precisam ser do titular) e tente de novo.' });
    }
    return res.status(502).json({ error: 'Não conseguimos gerar o Pix agora. Tente de novo em instantes.' });
  }
};
