const { test } = require("node:test");
const assert = require("node:assert/strict");
const { detect } = require("../provider.cjs");
const { bill } = require("../discovery.cjs");
const zoho = require("../zoho.cjs");
const { signIn } = require("../identity.cjs");
const { page } = require("../inbox.cjs");
const message = (subject, body, domain = "openai.com") =>
  "From: hello@" +
  domain +
  "\r\nTo: user@example.com\r\nSubject: " +
  subject +
  "\r\n\r\n" +
  body;
test("look up only the domain, choose the preferred route and reject deceptive suffixes", async () => {
  assert.deepEqual(
    await detect("me@custom.example", async (d) => {
      assert.equal(d, "custom.example");
      return [
        { exchange: "mx2.ZOHO.eu.", priority: 10 },
        { exchange: "smtp.google.com", priority: 20 },
      ];
    }),
    { provider: "Zoho Europe" },
  );
  assert.equal((await detect("name@gmail.com")).provider, "Google");
  assert.equal((await detect("invalid")).invalid, true);
  assert.equal(
    (
      await detect("user@custom.example", async () => [
        { priority: 1, exchange: "mx.zoho.eu.example.org" },
      ])
    ).provider,
    null,
  );
  assert.equal(
    (
      await detect("user@custom.example", async () => [
        { priority: 5, exchange: "myorg.mail.protection.outlook.com" },
      ])
    ).provider,
    "Microsoft",
  );
});
test("signup, trial, a paid plan, a credit purchase and a failed payment remain distinct", async () => {
  const { total, empty } = await import("../src/model.mjs");
  const cases = [
    ["Welcome to OpenAI", "Choose a plan for $30", "signup"],
    [
      "Your Claude free trial ends tomorrow",
      "Afterwards, $20 per month",
      "trial",
    ],
    [
      "Receipt for ChatGPT Plus",
      "Monthly subscription payment received $20",
      "subscription",
    ],
    ["API credits purchased", "Prepaid credits $50", "purchase"],
    ["Subscription payment failed", "Amount due $30", "notice"],
    ["Subscription canceled", "Monthly subscription $45", "notice"],
  ];
  const bills = [];
  for (const [subject, body, kind] of cases) {
    const b = await bill(
      message(subject, body, kind === "trial" ? "claude.com" : "openai.com"),
    );
    assert.equal(b.kind, kind);
    if (kind === "trial") assert.equal(b.provider, "Anthropic");
    if (["trial", "notice", "signup"].includes(kind))
      assert.equal(b.amount, undefined);
    bills.push(b);
  }
  const d = { ...empty(), bills };
  assert.equal(total(d), 0);
  bills.forEach((b) => (b.approved = true));
  assert.equal(total(d), 20);
});
test("Zoho Europe native authorization and message sync use only the selected account", async () => {
  const provider = zoho.client(
    {},
    { ZOHO_EU_CLIENT_ID: "fake-id", ZOHO_EU_CLIENT_SECRET: "fake-secret" },
  )["Zoho Europe"];
  const expected = "user@example.com";
  const open = async (url) => {
    const u = new URL(url),
      q = u.searchParams;
    assert.equal(u.origin, "https://accounts.zoho.eu");
    assert.equal(
      q.get("scope"),
      "ZohoMail.accounts.READ,ZohoMail.messages.READ",
    );
    assert.equal(q.get("code_challenge_method"), "S256");
    const back = new URL(q.get("redirect_uri"));
    assert.equal(back.port, "43867");
    back.searchParams.set("state", q.get("state"));
    back.searchParams.set("code", "fake");
    await fetch(back);
  };
  const now = Date.now(),
    calls = [];
  async function request(url, opts) {
    calls.push(url);
    if (url === "https://accounts.zoho.eu/oauth/v2/token") {
      assert.ok(opts.body.get("code_verifier"));
      return Response.json({
        access_token: "access",
        refresh_token: "refresh",
      });
    }
    assert.equal(new URL(url).origin, "https://mail.zoho.eu");
    assert.equal(opts.headers.Authorization, "Zoho-oauthtoken access");
    const wrap = (data) => Response.json({ status: { code: 200 }, data });
    if (url.endsWith("/accounts"))
      return wrap([
        { accountId: "987", primaryEmailAddress: "different@example.com" },
        { accountId: "789", primaryEmailAddress: expected },
      ]);
    if (url.includes("/789/messages/view?"))
      return wrap([
        {
          messageId: "21",
          subject: "Welcome to OpenAI",
          receivedTime: now - 2000,
        },
        {
          messageId: "22",
          subject: "Private conversation",
          receivedTime: now - 3000,
        },
        {
          messageId: "23",
          subject: "Invoice",
          receivedTime: now - 100 * 86400000,
        },
      ]);
    assert.ok(url.endsWith("/789/messages/21/originalmessage"));
    return wrap({ content: message("Welcome to OpenAI", "New signup") });
  }
  const user = await signIn(provider, open, request, undefined, expected);
  assert.equal(user.email, expected);
  const res = await page(
    { ...user, source: "Zoho Europe" },
    user.access,
    now,
    null,
    request,
  );
  assert.equal(calls.length, 4);
  assert.equal(res.bills.length, 1);
  assert.equal(res.bills[0].kind, "signup");
  await assert.rejects(zoho.profile("access", "unknown@example.com", request), {
    code: "mismatch",
  });
});
test("multilingual cancellations, failed payments, notices, annual plans, credits, and currencies", async () => {
  const { total, empty } = await import("../src/model.mjs");
  const noticeCases = [
    ["Subscription canceled", "Monthly subscription $45"],
    ["Abbonamento annullato", "Piano mensile €20"],
    ["Abonnement annulé", "Facture €19"],
    ["Abonnement gekündigt", "Monatsabo €15"],
    ["Suscripción cancelada", "Plan mensual €12"],
    ["Payment failed for your plan", "Amount due $30"],
    ["Pagamento non riuscito", "Totale €29"],
    ["Paiement échoué", "Montant €29"],
    ["Zahlung fehlgeschlagen", "Betrag €29"],
    ["Pago fallido", "Total €29"],
    ["Your monthly subscription", "Reminder: plan continues next week"],
    ["Your OpenAI subscription", "Your payment failed while processing"],
  ];
  for (const [subject, body] of noticeCases) {
    const b = await bill(message(subject, body));
    assert.equal(b.kind, "notice", `Expected notice for: ${subject}`);
    assert.equal(b.amount, undefined, `No amount for notice: ${subject}`);
  }
  const annual = await bill(
    message("Receipt for Vercel", "Annual subscription payment received $240", "vercel.com"),
  );
  assert.equal(annual.kind, "subscription");
  assert.equal(annual.period, "year");
  assert.equal(annual.amount, 240);
  annual.approved = true;
  assert.equal(total({ ...empty(), bills: [annual] }), 20);

  const credits = await bill(
    message("OpenAI credit purchase", "Credits purchased $50"),
  );
  assert.equal(credits.kind, "purchase");
  assert.equal(credits.period, "once");
  credits.approved = true;
  assert.equal(total({ ...empty(), bills: [credits] }), 0);

  const trialQuote = await bill(
    message("Your free trial starts today", "After 14 days, $29 per month"),
  );
  assert.equal(trialQuote.kind, "trial");
  assert.equal(trialQuote.amount, undefined);

  const currencies = [
    ["Invoice PLN", "Paid 99 PLN", "PLN", 99],
    ["Invoice MXN", "Paid MXN 450", "MXN", 450],
    ["Invoice CHF", "Paid CHF 25", "CHF", 25],
    ["Invoice CAD", "Paid C$20", "CAD", 20],
    ["Invoice AUD", "Paid A$15", "AUD", 15],
    ["Invoice BRL", "Paid R$50", "BRL", 50],
  ];
  const foreignBills = [];
  for (const [subject, body, code, amt] of currencies) {
    const b = await bill(message(subject, body));
    assert.equal(b.currency, code, `Currency mismatch for ${body}`);
    assert.equal(b.amount, amt, `Amount mismatch for ${body}`);
    assert.notEqual(b.currency, "USD");
    foreignBills.push({ ...b, approved: true, kind: "subscription", period: "month" });
  }
  assert.equal(total({ ...empty(), currency: "USD", bills: foreignBills }), 0);
});
test("Zoho Europe reports no_mail, rate_limited, and denied distinctly", async () => {
  const emptyAccounts = async () =>
    Response.json({ status: { code: 200 }, data: [] });
  await assert.rejects(
    zoho.profile("access", "user@example.com", emptyAccounts),
    { code: "no_mail" },
  );
  const throttled = async () =>
    new Response("rate limit", {
      status: 429,
      headers: { "Retry-After": "120" },
    });
  await assert.rejects(
    zoho.profile("access", "user@example.com", throttled),
    (err) => err.code === "rate_limited" && err.retryAfterMs === 120000,
  );
  const denied = async () =>
    new Response("OAUTH_SCOPE_MISMATCH", { status: 403 });
  await assert.rejects(
    zoho.profile("access", "user@example.com", denied),
    { code: "denied" },
  );
});
test("labeled totals and HTML-only receipts capture the final paid amount", async () => {
  const multiLine = await bill(
    message(
      "Receipt from Vercel",
      "Subtotal: $20.00\r\nVAT (20%): $4.00\r\nAmount paid: $24.00\r\nPrevious balance: $0.00",
      "vercel.com",
    ),
  );
  assert.equal(multiLine.currency, "USD");
  assert.equal(multiLine.amount, 24);

  const htmlOnly =
    "From: billing@openai.com\r\n" +
    "To: owner@example.com\r\n" +
    "Subject: Your OpenAI invoice\r\n" +
    'Content-Type: text/html; charset="utf-8"\r\n' +
    "\r\n" +
    "<html><body><p>Subtotal: &euro;20.00</p><p>Tax: &euro;4.00</p><tr><td><strong>Total:</strong></td><td>&euro;24.00</td></tr></body></html>";
  const parsedHtml = await bill(htmlOnly);
  assert.equal(parsedHtml.currency, "EUR");
  assert.equal(parsedHtml.amount, 24);

  const htmlInlineTotal =
    "From: billing@vercel.com\r\n" +
    "To: owner@example.com\r\n" +
    "Subject: Payment receipt\r\n" +
    'Content-Type: text/html; charset="utf-8"\r\n' +
    "\r\n" +
    "<html><body><div>Subtotal &#163;10.00</div><div>Total paid &#163;12.00</div></body></html>";
  const parsedGbp = await bill(htmlInlineTotal);
  assert.equal(parsedGbp.currency, "GBP");
  assert.equal(parsedGbp.amount, 12);
});
