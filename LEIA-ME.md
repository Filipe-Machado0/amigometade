# Checkout Pix · Amigo Secreto Cara Metade (Paradise)

## O que tem aqui
- `checkout/` → página de checkout (`/checkout/?plano=completo` ou `?plano=basico`)
- `obrigado/` → página de obrigado com o download
- `api/pix.js` → gera o Pix na Paradise (preço definido no servidor)
- `api/status.js` → a tela consulta se o Pix foi pago
- `api/webhook.js` → recebe o aviso da Paradise, confirma na API, manda o e-mail e o Purchase (CAPI)
- `api/download.js` → confere o pagamento e libera o PDF certo de cada plano

## Variáveis de ambiente (Vercel → Project → Settings → Environment Variables)
| Nome | O que é |
|---|---|
| `PARADISE_SECRET_KEY` | Sua chave secreta da Paradise (gere uma NOVA no painel) |
| `PARADISE_API_URL` | `https://oferta-processamento.org.ua` (confirme com a Paradise) |
| `SITE_URL` | `https://amigo-secreto-cara-metade.vercel.app` (ou seu domínio próprio, sem barra no final) |
| `WEBHOOK_TOKEN` | Uma senha longa aleatória que você inventa (protege o webhook) |
| `DOWNLOAD_SECRET` | Outra senha longa aleatória (assina os links de download) |
| `PDF_URL_BASICO` | Link do PDF do kit Básico (Drive/Dropbox com acesso por link) |
| `PDF_URL_COMPLETO` | Link do arquivo (ou pasta) do kit Completo |
| `RESEND_API_KEY` | Chave do Resend (resend.com, plano grátis) |
| `EMAIL_FROM` | Remetente, ex.: `Cara Metade <kit@seudominio.com.br>` (domínio verificado no Resend) |
| `PARADISE_PRODUCT_HASH_BASICO` | (opcional) hash do produto Básico cadastrado na Paradise |
| `PARADISE_PRODUCT_HASH_COMPLETO` | (opcional) hash do produto Completo cadastrado na Paradise |
| `META_PIXEL_ID` | ID do pixel (opcional, para o Purchase via CAPI) |
| `META_CAPI_TOKEN` | Token da API de Conversões (opcional) |

Dica para gerar as senhas aleatórias: no terminal, `openssl rand -hex 24`.

## Pixel no navegador
Em `checkout/index.html` e `obrigado/index.html`, troque `SEU_PIXEL_ID` pelo ID do pixel.
O Purchase usa o mesmo `eventID` no navegador e no CAPI, então a Meta deduplica.

## Links da LP
- Botão Confra Completa → `/checkout/?plano=completo`
- Botão Básico → `/checkout/?plano=basico`
Repasse as UTMs do anúncio pra esses links, que o checkout manda pra Paradise no `tracking`.

## Teste antes de rodar anúncio
1. Faça uma compra real de R$ 14,90 com seu próprio Pix.
2. Confira: redireciona pro obrigado, o download abre, o e-mail chega, a venda aparece na Paradise.
3. Reembolse pelo painel da Paradise.

## Limites desta versão (MVP)
- Sem banco de dados: se a Paradise reenviar o mesmo webhook, o cliente pode receber o e-mail duas vezes.
- O link do PDF fica atrás do nosso link assinado, mas quem receber o link final do Drive consegue abrir.
