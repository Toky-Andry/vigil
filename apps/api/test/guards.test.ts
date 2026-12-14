import assert from "node:assert/strict";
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
