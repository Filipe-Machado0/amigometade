// GET /api/download?ref=...&sig=...  → confere assinatura + pagamento e manda pro PDF
const { planFromRef, validSig, getByReference } = require('../lib/paradise');

module.exports = async (req, res) => {
  const ref = String(req.query.ref || '');
  const plan = planFromRef(ref);
  if (!plan || !validSig(ref, req.query.sig)) return res.status(403).send('Link inválido.');

  try {
    const tx = await getByReference(ref);
    if (!tx || tx.status !== 'approved') return res.status(403).send('Pagamento ainda não confirmado.');
  } catch (e) {
    console.error('Erro ao validar download', e.status, e.data || e.message);
    return res.status(503).send('Tente de novo em instantes.');
  }

  const url = plan === 'completo' ? process.env.PDF_URL_COMPLETO : process.env.PDF_URL_BASICO;
  if (!url) return res.status(500).send('Arquivo não configurado.');
  res.setHeader('Cache-Control', 'no-store');
  res.writeHead(302, { Location: url });
  res.end();
};
