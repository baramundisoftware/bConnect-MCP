#!/usr/bin/env node

/**
 * bconnect-mcp-gateway
 *
 * Unified MCP gateway that serves all 13 bConnect MCP servers on a single
 * HTTP port. Each server is mounted under POST /<domain>/mcp using the
 * Streamable HTTP transport from the MCP SDK.
 *
 * The gateway has NO built-in authentication (ADR-0003). Authentication and
 * TLS are the operator's responsibility: front it with an authenticating,
 * TLS-terminating reverse proxy / IdP (see docs/DOCKER.md → "TLS and
 * authentication"). The gateway uses a single BCONNECT_* service credential for
 * downstream bMS calls; bMS RBAC governs what that credential can do.
 *
 * Environment variables:
 *   MCP_GATEWAY_PORT    — listen port (default: 3001)
 *   MCP_GATEWAY_BIND    — bind address (default: 127.0.0.1)
 *   MCP_ALLOW_NO_AUTH   — "true" to permit a non-loopback bind, asserting an
 *                         authenticating proxy is in front (fail-closed default).
 *   BCONNECT_BASE_URL / BCONNECT_API_KEY / BCONNECT_USERNAME / BCONNECT_PASSWORD
 *                       — the service credential (see secrets.ts for *_FILE support);
 *                         required: the gateway doesn't start without it.
 *   MCP_GATEWAY_MAX_BODY — request body limit (see body-limit.ts); checked at startup.
 *   MCP_GATEWAY_TRUST_PROXY — the proxy whose X-Forwarded-For to trust (see trust-proxy.ts);
 *                         checked at startup.
 *   MCP_GATEWAY_COMBINED — the combined endpoint POST /mcp (see combined.ts): unset
 *                         is off; `all` or a list of domains turns it on. Checked at startup,
 *                         with the tool names of the chosen domains (no name twice).
 *   ALLOW_WRITE_OPERATIONS / ALLOW_SECRET_READ — ignored: kept off (see gates.ts).
 */

import { BConnectClientBase, checkReleaseSetting, clientConfigFromEnv, combinedTools, detectRelease, loadEnvOnce, prettyJsonSetting } from "@bconnect/mcp-core";
import { combinedParts, createApp, domains, gatewayAllowedHosts } from "./app.js";
import { COMBINED_INFO, COMBINED_PATH, combinedDomains } from "./combined.js";
import { maxBodyBytes } from "./body-limit.js";
import { trustProxySetting } from "./trust-proxy.js";
import { closeGates } from "./gates.js";
import { createLogger } from "./logger.js";
import { resolveFileSecrets } from "./secrets.js";

const log = createLogger();

// The version first (#435), so every line after it, a refused setting included, comes
// from a known version: with `image: …:latest`, Docker can keep an older image without
// anything showing it (#434). The version is the package's, which the release-version
// guard keeps equal to the release.
const VERSION = COMBINED_INFO.version;
log.info("bconnect-mcp-gateway starting", { version: VERSION, node: process.version });

/** Stops the start: the reason, with the version also on this line (LOG_LEVEL=error hides the line above). */
function refuse(message: string, fields: Record<string, unknown> = {}): never {
  log.error(message, { ...fields, version: VERSION });
  process.exit(1);
}

// Before any server runs: writes and secret reads stay off in the gateway, whatever
// the environment or a .env file says (see gates.ts).
const ignoredGates = closeGates();
if (ignoredGates.length > 0) {
  log.warn(
    "ignored: the gateway has no built-in auth, so write tools and secret reads stay off",
    { settings: ignoredGates.join(",") },
  );
}

// The servers build their tool list from the release before any client checks
// BCONNECT_RELEASE, so an invalid value would quietly serve the 25R2 list. Stop
// instead, as a stdio server does; likewise for the result format (BCONNECT_PRETTY_JSON).
// The settings below, and the service credential for the release detection, may come
// from a .env file, as for a stdio server; it never overrides the gates closed above.
loadEnvOnce();

try {
  checkReleaseSetting();
  prettyJsonSetting(process.env.BCONNECT_PRETTY_JSON);
  maxBodyBytes();
  trustProxySetting();
  combinedDomains(process.env.MCP_GATEWAY_COMBINED, domains);
} catch (err) {
  refuse((err as Error).message);
}

// Hydrate credential env vars from mounted secret files (*_FILE).
try {
  resolveFileSecrets();
} catch (err) {
  refuse("cannot read a *_FILE secret referenced in the environment", { error: String(err) });
}

// The service credential, checked as a stdio server checks its own (#330): without a
// base URL or credentials, or with an http:// address, every tool call would fail.
// An unreachable bMS is not checked here; the release detection below warns about it.
try {
  clientConfigFromEnv(process.env);
} catch (err) {
  refuse((err as Error).message);
}

const app = createApp();

const port = parseInt(process.env.MCP_GATEWAY_PORT ?? "3001", 10);
const bind = process.env.MCP_GATEWAY_BIND ?? "127.0.0.1";

// Fail closed: the gateway has no built-in auth, so a non-loopback bind is only
// safe behind an authenticating reverse proxy. Refuse to start on a non-loopback
// address unless the operator explicitly asserts a proxy is in front via
// MCP_ALLOW_NO_AUTH=true.
const isLoopbackBind = bind === "127.0.0.1" || bind === "::1" || bind === "localhost";
if (!isLoopbackBind && process.env.MCP_ALLOW_NO_AUTH !== "true") {
  refuse(
    "Refusing to start: non-loopback bind without MCP_ALLOW_NO_AUTH=true. The gateway has no " +
      "built-in auth — front it with an authenticating reverse proxy and keep the gateway on " +
      "loopback, or set MCP_ALLOW_NO_AUTH=true to assert a proxy is in front.",
    { bind },
  );
}

// The bMS release (#159), detected once with the service credential after the bind check and
// before any server lists its tools. Never stops the gateway: without it, BCONNECT_RELEASE applies.
await detectRelease(
  () => new BConnectClientBase(clientConfigFromEnv(process.env)),
  { info: (line) => log.info(line), warn: (line) => log.warn(line) },
);

// The combined endpoint (#131): the tools of the chosen domains, listed once with the
// detected release, must have unique names; the endpoint routes calls by name.
const combined = combinedDomains(process.env.MCP_GATEWAY_COMBINED, domains);
let combinedToolCount = 0;
if (combined) {
  try {
    const tools = await combinedTools(combinedParts(combined), COMBINED_INFO);
    combinedToolCount = Object.values(tools).reduce((sum, names) => sum + names.length, 0);
  } catch (err) {
    refuse(`MCP_GATEWAY_COMBINED: ${(err as Error).message}`);
  }
}

app.listen(port, bind, () => {
  log.info("listening", { url: `http://${bind}:${port}`, servers: domains.length, version: VERSION });
  log.info("domains", { domains: domains.join(",") });
  if (combined) {
    log.info("combined endpoint on (MCP_GATEWAY_COMBINED)", { path: COMBINED_PATH, domains: combined.join(","), tools: combinedToolCount });
  } else {
    log.info("combined endpoint off (MCP_GATEWAY_COMBINED unset)", { path: COMBINED_PATH });
  }
  const hosts = gatewayAllowedHosts((entry) => {
    log.warn("MCP_GATEWAY_ALLOWED_HOSTS entry ignored: not a host name or address", { entry: JSON.stringify(entry) });
  });
  log.info("allowed host names", { hosts: hosts.join(",") });
  const trustProxy = trustProxySetting();
  log.info("client address", {
    from: trustProxy === false ? "connection" : `X-Forwarded-For via ${Array.isArray(trustProxy) ? trustProxy.join(",") : `${trustProxy} proxy hop(s)`}`,
  });
  log.warn(
    "no built-in auth — authentication is delegated to the fronting reverse proxy (ADR-0003); " +
      "the gateway uses a single BCONNECT_* service credential",
  );
});
