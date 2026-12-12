// GET /api/status?ref=...  → a tela do checkout consulta aqui se o Pix foi pago
const { planFromRef, getByReference, downloadUrl } = require('../lib/paradise');

module.exports = async (req, res) => {
  const ref = String(req.query.ref || '');
  if (!planFromRef(ref)) return res.status(400).json({ error: 'Referência inválida' });

  try {
    const tx = await getByReference(ref);
    const status = tx ? tx.status : 'pending';
    res.setHeader('Cache-Control', 'no-store');
    if (status === 'approved') {
      return res.status(200).json({ status, redirect: downloadUrl(ref) });
    }
    return res.status(200).json({ status });
  } catch (e) {
    console.error('Erro ao consultar status', e.status, e.data || e.message);
    return res.status(200).json({ status: 'pending' });
  }
};
