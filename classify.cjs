const signup =
  /\b(?:welcome (?:to|aboard)|account (?:created|activated|confirmed|is ready)|confirm your (?:new )?account|verify your (?:email|account)|thank you for (?:signing up|registering)|thanks for signing up|benvenut[oa]|conferma il tuo account|verifica la tua email|bienvenue|confirmez votre compte|votre compte est prêt|willkommen|konto (?:erstellt|aktiviert)|e-mail bestätigen|bienvenid[oa]|cuenta creada|confirmar tu cuenta|bem-vind[oa]|conta criada|welkom|account aangemaakt)\b/i;
const trial =
  /\b(?:free trial|trial (?:period|starts?|ends?|expires?|ending|will|has|is|expired|access)|your trial|prova gratuita|periodo di prova|essai gratuit|période d'essai|kostenlose testversion|testphase|testzeitraum|prueba gratuita|periodo de prueba|teste gratuito|período de teste|gratis proefperiode|proefperiode)\b/i;
const recurring =
  /\b(?:subscriptions?|renewals?|renewed|recurring|monthly plan|annual plan|abonnements?|verlängerung|wiederkehrend|monatsabo|jahresabo|abbonament[oi]|rinnovo|renouvellement|piano mensile|piano annuale|suscripci[oó]n|renovaci[oó]n|assinatura|renova[çc][aã]o|maandelijks abonnement|jaarabonnement|verlenging)\b/i;
const billing =
  /invoice|receipt|billing|payment|paiement|factur|re[çc]u|ricevuta|fattura|addebito|prelievo|rechnung|zahlung|zahlungsbestätigung|quittung|pagamento|fatura|recibo|pago|cobro|cobrança|factuur|betaling|d[ée]bit|pr[ée]l[èe]vement|charged|credit purchase|credits purchased|auto.recharge|budget|usage alert/i;
const receiptSubject = new RegExp(
  [signup, trial, recurring, billing].map((r) => r.source).join("|"),
  "i",
);
const MAX_SUBJECT_LEN = 1000;
function hasTryForFree(s) {
  const lower = s.toLowerCase();
  const idx = lower.indexOf("try ");
  return idx !== -1 && lower.indexOf(" for free", idx + 4) !== -1;
}
function classify(subject, body = "") {
  const safeSubject = String(subject || "").slice(0, MAX_SUBJECT_LEN);
  const safeBody = String(body || "");
  const text = safeSubject + " " + safeBody.slice(0, 2500);
  const paid =
    /\b(?:payment (?:received|successful|succeeded|confirmed)|charge succeeded|thank you for your payment|amount paid|invoice paid|receipt (?:for|from)|you(?:'ve| have) paid|successfully charged|has been charged|pagamento ricevuto|pagamento confermato|fattura pagata|grazie per il pagamento|paiement re[çc]u|paiement confirm[ée]|facture pay[ée]e|merci pour votre paiement|zahlung erhalten|rechnung bezahlt|vielen dank für ihre zahlung|pago recibido|pago confirmado|factura pagada|gracias por tu pago|fatura paga|betaling ontvangen|factuur betaald)\b/i.test(
      text,
    );
  const unpaidNotice =
    /\b(?:payment (?:failed|declined|unsuccessful)|subscription (?:has been |was |is )?cancell?ed|we couldn'?t process your payment|charge failed|abbonamento (?:annullato|cancellato)|abonnement annul[ée]|abonnement gekündigt|suscripci[oó]n cancelada)\b/i;
  if (
    /cancel(?:led|ed|lation)|failed|past due|refund|declined|budget|usage alert|payment reminder|payment due|expir(?:ed|ing) subscription|upcoming (?:payment|renewal|invoice)|will renew|auto-renew|upcoming charge|annullat[oa]|disdett[ao]|cancellat[oa]|scadut[oa]|pagamento non riuscito|pagamento fallito|annul[ée]|r[ée]sili[ée]|paiement [ée]chou[ée]|[ée]chec de paiement|gekündigt|kündigung|storniert|zahlung fehlgeschlagen|cancelad[oa]|pago fallido|pago rechazado|pagamento recusado|opgezegd|geannuleerd|betaling mislukt|promemoria|erinnerung|rappel|recordatorio|card expired|update payment|action required/i.test(
      safeSubject,
    )
  )
    return "notice";
  if (!paid && unpaidNotice.test(safeBody.slice(0, 1200))) return "notice";
  if (
    (/(?:start|claim|try|activate|unlock) (?:a |your )?(?:free )?trial|trial offer/i.test(
      safeSubject,
    ) ||
      hasTryForFree(safeSubject)) &&
    !paid
  )
    return "notice";
  if (trial.test(safeSubject) && !paid) return "trial";
  if (signup.test(safeSubject) && !paid && !billing.test(safeSubject))
    return trial.test(safeBody.slice(0, 600)) ? "trial" : "signup";
  if (
    /credit(?:s)? (?:purchase|top.up)|auto.recharge|prepaid credits|purchased credits|crediti acquistati|ricarica crediti|cr[ée]dits achet[ée]s|guthaben aufgeladen|cr[ée]ditos comprados|prepaid balance|wallet top-up|add funds/i.test(
      text,
    )
  )
    return "purchase";
  if (
    (recurring.test(text) ||
      /\b(?:per month|per year|monthly|annually|yearly|mensile|annuale|mensuel(?:le)?|annuel(?:le)?|monatlich|jährlich|mensual|anual|mensal|maandelijks|jaarlijks|chatgpt (?:plus|pro)|claude (?:pro|max))\b/i.test(
        text,
      )) &&
    (paid ||
      /receipt|invoice|renewed|payment|fattura|ricevuta|re[çc]u|facture|rechnung|quittung|recibo|fatura|factuur/i.test(
        safeSubject,
      ))
  )
    return "subscription";
  if (
    (recurring.test(safeSubject) ||
      /billing|renewal|charge reminder/i.test(safeSubject)) &&
    !paid
  )
    return "notice";
  return "purchase";
}
module.exports = { classify, receiptSubject };
