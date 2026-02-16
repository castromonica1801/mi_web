const Stripe = require("stripe");

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Catálogo seguro en el servidor (NO confíes en precios del navegador)
const CATALOG = {
  prod_01: { name: "Product 1", price_cents: 1200, currency: "aud" },
  prod_02: { name: "Product 2", price_cents: 1800, currency: "aud" }
};

function getBaseUrl(req) {
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  return `${proto}://${host}`;
}

async function readJsonBody(req) {
  return await new Promise((resolve, reject) => {
    let data = "";
    req.on("data", chunk => (data += chunk));
    req.on("end", () => {
      try { resolve(JSON.parse(data || "{}")); }
      catch (e) { reject(e); }
    });
    req.on("error", reject);
  });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  try {
    const { items } = await readJsonBody(req);

    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: "Cart is empty" });
      return;
    }

    const line_items = items.map(({ id, qty }) => {
      const p = CATALOG[id];
      if (!p) throw new Error("Invalid product: " + id);

      const quantity = Math.max(1, Math.min(99, Number(qty || 1)));

      return {
        quantity,
        price_data: {
          currency: p.currency,
          unit_amount: p.price_cents,
          product_data: { name: p.name }
        }
      };
    });

    const baseUrl = process.env.SITE_URL || getBaseUrl(req);

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items,
      success_url: `${baseUrl}/success.html`,
      cancel_url: `${baseUrl}/cancel.html`
    });

    res.status(200).json({ url: session.url });
  } catch (err) {
    res.status(500).json({ error: err.message || "Server error" });
  }
};
