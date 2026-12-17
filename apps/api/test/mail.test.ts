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
  });
  const { sendVerification } = await import("../src/email-verification.js");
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
    assert.ok(body.textContent.includes("https://vigil.example/verify-email#confirm=fixture-token"));
    return new Response("private provider response", { status });
  });
  const send = () => sendVerification("user@example.org", "fixture-token");
  await send();
  status = 429;
  await assert.rejects(send(), { message: "Brevo HTTP 429" });
});
