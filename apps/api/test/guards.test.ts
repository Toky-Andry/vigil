import assert from "node:assert/strict";
import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";
import { postgresUrl } from "../src/postgres.js";
import test from "node:test";
import { migrationFiles } from "../src/scripts/migration-files.js";
import { allowsOrigin, validDatabaseUrl } from "../src/guards.js";
import { checkRateLimit, resetRateLimits } from "../src/rate-limit.js";

test("les compteurs expirent selon leur propre durée et restent bornés", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  t.after(resetRateLimits);
  const minute = 60_000;
  checkRateLimit("registration", 1, 60 * minute);
  for (let i = 0; i < 10_000; i++) {
    assert.ok(checkRateLimit(String(i), 2, minute).allowed);
  }
  assert.deepEqual(checkRateLimit("new", 2, minute), { allowed: false, retryAfter: 60 });
  t.mock.timers.tick(30_000);
  assert.ok(checkRateLimit("0", 2, minute).allowed);
  t.mock.timers.tick(30_000);
  assert.ok(checkRateLimit("new", 2, minute).allowed);
  assert.deepEqual(checkRateLimit("0", 1, minute), { allowed: false, retryAfter: 30 });
  assert.deepEqual(checkRateLimit("registration", 1, 60 * minute), { allowed: false, retryAfter: 3540 });
});

test("une baseline ne marque que les fichiers explicitement confirmés", () => {
  const files = ["001_init.sql", "002_indexes.sql", "003_alerts.sql"];
  assert.deepEqual(migrationFiles(files, []), files);
  assert.deepEqual(migrationFiles(files, ["--baseline", files[1]]), files.slice(0, 2));
  for (const args of [["--baseline"], ["--baseline", "unknown.sql"], ["--basline"], ["--baseline", files[0], "extra"]]) {
    assert.throws(() => migrationFiles(files, args));
  }
});

test("les accès web de production exigent une origine explicite autorisée", () => {
  const trusted = ["https://web.example"];
  assert.equal(allowsOrigin(trusted[0], trusted, true), true);
  assert.equal(allowsOrigin(undefined, trusted, true), false);
  assert.equal(allowsOrigin(undefined, trusted, false), true);
  for (const origin of ["", "null", "https://other.example"]) {
    assert.equal(allowsOrigin(origin, trusted, false), false);
    assert.equal(allowsOrigin(origin, trusted, true), false);
  }
});

test("la configuration PostgreSQL de production vérifie l’hôte et le mode TLS", () => {
  assert.ok(validDatabaseUrl("postgresql://localhost/db"));
  assert.ok(validDatabaseUrl("postgres://db.example/db?sslmode=verify-full"));
  assert.ok(!validDatabaseUrl("postgres://db.example/localhost"));
  assert.ok(!validDatabaseUrl("postgres://db.example/db?sslmode=require&sslmode=disable"));
  assert.ok(!validDatabaseUrl("postgres://localhost/db?host=db.example"));
  assert.ok(!validDatabaseUrl("not a URL"));
});

test("le pooler Supabase vérifie le certificat et le nom d’hôte", () => {
  const raw = "postgres://user:a%40b@aws-0-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=require";
  const url = new URL(postgresUrl(raw));
  assert.equal(url.password, "a%40b");
  assert.equal(url.searchParams.get("sslmode"), "verify-full");
  const ca = new X509Certificate(readFileSync(url.searchParams.get("sslrootcert")!));
  assert.ok(ca.ca && ca.verify(ca.publicKey));
  assert.match(ca.subject, /Supabase Root 2021 CA/);
  const other = raw.replace(".com:", ".com.example:");
  assert.equal(postgresUrl(other), other);
});
