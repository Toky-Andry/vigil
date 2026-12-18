import assert from "node:assert/strict";
import test from "node:test";

test("Brevo transmet le lien de confirmation par HTTPS et masque les erreurs du fournisseur", async t => {
  delete process.env.VIGIL_SMTP_URL;
  Object.assign(process.env, {
    NODE_ENV: "production",
    DATABASE_URL: "postgresql://localhost/test",
    CORS_ORIGINS: "https://vigil.example",
    VIGIL_WEB_ORIGIN: "https://vigil.example",
    VIGIL_BREVO_API_KEY: "fixture-key",
    VIGIL_MAIL_FROM: "sender@example.org",
    VIGIL_VERIFICATION_TTL_S: "1800",
  });
  const { sendVerification } = await import("../src/email-verification.js");
  const { sendPasswordReset } = await import("../src/password-reset.js");
  let expectedLink = "https://vigil.example/verify-email#confirm=fixture-token";
  const { testInbox } = await import("../src/mail.js");
  assert.deepEqual(testInbox, {});
  let status = 201;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.brevo.com/v3/smtp/email");
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("api-key"), "fixture-key");
    const body = JSON.parse(String(init.body));
    assert.equal(body.sender.email, "sender@example.org");
    assert.deepEqual(body.to, [{ email: "user@example.org" }]);
    assert.ok(body.textContent.includes(expectedLink));
    if (expectedLink.includes("/verify-email")) {
      assert.equal(body.htmlContent.split(`href="${expectedLink}"`).length, 3);
      assert.match(body.htmlContent, /Confirmer mon adresse/);
      assert.match(body.htmlContent, /30 min/);
      assert.match(body.textContent, /30 min/);
    }
    return new Response("private provider response", { status });
  });
  const send = () => sendVerification("user@example.org", "fixture-token");
  await send();
  expectedLink = "https://vigil.example/reset-password#token=fixture-reset";
  await sendPasswordReset("user@example.org", "fixture-reset");
  status = 429;
  await assert.rejects(sendPasswordReset("user@example.org", "fixture-reset"), { message: "Brevo HTTP 429" });
});
