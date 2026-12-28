import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { afterEach, beforeEach, test } from "node:test";
import { NextRequest } from "next/server.js";
import testing from "next/experimental/testing/server.js";
import { config, proxy } from "./proxy.ts";

const names = ["MOCK_MODE", "ONLINE", "TEACHER_PASSWORD"];
const before = names.map((name) => process.env[name]);
beforeEach(() => {
  names.forEach((name) => delete process.env[name]);
  process.env.TEACHER_PASSWORD = "chalk";
});
afterEach(() => names.forEach((name, i) => (before[i] === undefined ? delete process.env[name] : (process.env[name] = before[i]))));

const guarded = (url: string) => testing.unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });
const status = (url: string, password?: string, method = "GET", site = "same-origin") =>
  proxy(new NextRequest(`http://localhost${url}`, { method, headers: { "sec-fetch-site": site, ...(password && { authorization: `Basic ${btoa(`t:${password}`)}` }) } })).status;

/** Anyone may open these. Every other page has to be in the matcher. */
const open = ["api", "enquiry", "get-started", "parent-phone", "sign-in"];

test("every teacher page is behind the password, also a new one", () => {
  const pages = readdirSync(new URL("./app", import.meta.url), { withFileTypes: true }).filter((entry) => entry.isDirectory() && !open.includes(entry.name)).map(({ name }) => `/${name}`);
  assert.ok(pages.includes("/setup") && pages.includes("/report"));
  for (const page of pages) assert.ok(guarded(page) && guarded(`${page}/1`), page);
  for (const page of open.slice(1)) assert.ok(!guarded(`/${page}`), page);
});

test("institute details need the teacher password", () => {
  for (const url of ["/setup", "/api/institute", "/api/institute/approve", "/api/learned", "/api/learned/1", "/api/questions/1/answer"]) {
    assert.ok(guarded(url), url);
    assert.equal(status(url), 401);
    assert.equal(status(url, "wrong"), 401);
    assert.equal(status(url, "chalk"), 200);
  }
  assert.equal(status("/api/institute", "chalk", "PUT", "cross-site"), 403);
});

test("a new caller doesn't need it, but the list of enquiries does", () => {
  for (const url of ["/api/enquiry/start", "/api/enquiry/1/complete"]) assert.equal(status(url, undefined, "POST"), 200, url);
  assert.equal(status("/api/enquiry/start", undefined, "POST", "cross-site"), 403);
  for (const url of ["/api/enquiries", "/api/enquiries/1/handled", "/api/enquiry"]) assert.equal(status(url, undefined, "POST"), 401, url);
});

test("parents don't need it, and a missing password closes the app online", () => {
  for (const url of ["/api/parent/login", "/api/calls/ringing", "/api/sarvam/x"]) assert.equal(status(url), 200, url);
  delete process.env.TEACHER_PASSWORD;
  assert.equal(status("/setup"), 200, "practice mode on this computer");
  process.env.ONLINE = "true";
  assert.equal(status("/setup"), 503);
});
