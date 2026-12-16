# Configuration

Every setting of the bConnect MCP servers and the HTTP gateway, in one place. The servers and the
gateway are configured through environment variables only.

- **A server started by an MCP client** (Claude Desktop, Claude Code, …): set the variables in the
  client configuration's `env` block, or keep them out of it with `node --env-file`
  ([CLIENTS.md](CLIENTS.md)).
- **A server you start yourself:** it also reads a `.env` file from the **current working
  directory** (copy the server's `.env.example`). A variable that is already set is never
  overridden by the file.
- **The HTTP gateway:** with Compose, set the variables in `.env.gateway`
  (`.env.gateway.example` lists them); `docker-compose.gateway.yml` passes them on. See
  [DOCKER.md](DOCKER.md). Started with Node.js, it also reads a `.env` file from its working
  directory, but only after its logger and the gates are set up: `LOG_LEVEL`, `LOG_FORMAT` and the
  write and secret gates have no effect there.

Each server's README lists exactly the variables that server reads (a test checks it) and says
where a setting behaves differently for that server.

**Invalid values.** A server stops at startup, with a message naming the setting, on a missing base
URL or credential, a non-ASCII password, a CA file it can't read, and an invalid
`BCONNECT_RELEASE`, `BCONNECT_TIMEOUT_MS`, `BCONNECT_MAX_RETRIES`, `BCONNECT_AUDIT_LEVEL` or
`BCONNECT_PRETTY_JSON`. The gateway stops at startup on the same base URL and credential problems,
an invalid `BCONNECT_RELEASE`, `BCONNECT_PRETTY_JSON`, `MCP_GATEWAY_MAX_BODY`, `MCP_GATEWAY_TRUST_PROXY` or `MCP_GATEWAY_COMBINED`, or a `*_FILE` it
can't read; for the others, every tool call reports the problem. The switches (`ALLOW_*`, `MCP_ALLOW_NO_AUTH`, `BCONNECT_RATE_LIMIT_ENABLED`,
`BCONNECT_SKIP_CONNECTIVITY_CHECK`, …) take effect only when set to exactly `true`; other numbers
and levels that aren't checked fall back to their default.

**Contents:** [What the key may see](#what-the-key-may-see) ·
[What leaves the network](#what-leaves-the-network) ·
[Connection](#connection) · [TLS and CA certificates](#tls-and-ca-certificates) ·
[Write and secret gates](#write-and-secret-gates) ·
[Results, auditing and rate limiting](#results-auditing-and-rate-limiting) ·
[A server's own HTTP mode](#a-servers-own-http-mode) · [Gateway](#gateway) ·
[How to find your bMS server URL](#how-to-find-your-bms-server-url) ·
[How to generate an API key](#how-to-generate-an-api-key)

---

## What the key may see

The servers act with the bMS account behind the configured credential (API key, or username and
password), and bMS decides what that account may see and do. A list tool returns only the objects
the account may read; an object it may not read is missing from the list, not reported as an error.
A tool that needs a right the account lacks gets HTTP 403 from bMS, which the tool reports.

Use a dedicated account or API key for the MCP servers, with a security profile that gives it only
what the servers you run need:

- **Read rights** on the areas of those servers (endpoints, jobs, software, …). That is enough as
  long as [`ALLOW_WRITE_OPERATIONS`](#allow_write_operations) is off.
- **No rights on API keys, security groups and profiles, object permissions or server settings**,
  unless you deliberately run the servermanagement tools for them. With such rights, a model can
  read who may do what in bMS.
- **No rights on BitLocker recovery keys, startup PINs or local administrator passwords**, unless
  reading them is an intended use (they also need [`ALLOW_SECRET_READ`](#allow_secret_read)).
- **Write rights** only where [`ALLOW_WRITE_OPERATIONS`](#allow_write_operations) is on, and only
  for the areas that may change.

A server's startup check reads one list route of its domain. If the account may not read it, the
server starts with a warning naming the route ([TROUBLESHOOTING.md](TROUBLESHOOTING.md)).

## What leaves the network

- **To bMS only.** The servers and the gateway send requests only to
  [`BCONNECT_BASE_URL`](#bconnect_base_url), over https. They follow no redirects, so no request
  goes to another host.
- **No telemetry.** Nothing is sent to baramundi, Anthropic or anyone else: no usage data, no error
  reports, no update checks.
- **Tool results go to the client's model.** Whatever a tool returns is passed to the MCP client
  that called it (Claude Desktop, Claude Code, VS Code, n8n, …), and from there to the language
  model that client uses. Where that model runs and what its provider keeps is set by the client
  you chose, not by these servers. Limit what the model can see with the account's rights (above),
  the write and secret gates, and the servers you run.
- **Audit entries stay local**: one line per recorded call on stderr ([AUDIT.md](AUDIT.md)).

## Connection

### `BCONNECT_BASE_URL`

**Required.** The bConnect base URL, e.g. `https://bms.corp.local:443/bconnect` (see
[How to find your bMS server URL](#how-to-find-your-bms-server-url)). It must be `https://`, except
to this machine (see [`BCONNECT_ALLOW_INSECURE_HTTP`](#bconnect_allow_insecure_http)). Without it a
server or the gateway doesn't start.

### `BCONNECT_API_KEY`

**One credential is required:** this API key, or [`BCONNECT_USERNAME`](#bconnect_username) and
[`BCONNECT_PASSWORD`](#bconnect_password). The key is used instead of them when both are set. See
[How to generate an API key](#how-to-generate-an-api-key).

### `BCONNECT_USERNAME`

User for Basic authentication, together with `BCONNECT_PASSWORD` (the alternative to an API key).
Latin-1 characters only (e.g. `ö` works, `€` doesn't).

### `BCONNECT_PASSWORD`

Password for `BCONNECT_USERNAME`. **ASCII characters only:** bConnect's API rejects a password with
`§`, an umlaut or `ß` (401) even though Windows accepts it, so such a password is refused at
startup (in the gateway: on every tool call) before anything is sent, and no attempt counts toward
the account lockout. Use an ASCII-only password or an API key.

The credentials are stored in plaintext wherever you put them (`.env`, a client configuration):
restrict the file to the running user, use a least-privilege bMS service account, and never commit
it. See [SECURITY.md → Credentials at rest](../SECURITY.md#credentials-at-rest-env-and-client-config).

### `BCONNECT_API_KEY_FILE`

Gateway only: a file whose content is the API key, instead of `BCONNECT_API_KEY` in the
environment (the Docker / Compose secrets convention), e.g. `/run/secrets/bms_api_key`. The shipped
compose file mounts no secrets; [DOCKER.md](DOCKER.md) shows an override file that does.

### `BCONNECT_USERNAME_FILE`

Gateway only: a file whose content is the user name, instead of `BCONNECT_USERNAME`; as
[`BCONNECT_API_KEY_FILE`](#bconnect_api_key_file).

### `BCONNECT_PASSWORD_FILE`

Gateway only: a file whose content is the password, instead of `BCONNECT_PASSWORD`; as
[`BCONNECT_API_KEY_FILE`](#bconnect_api_key_file).

### `BCONNECT_RELEASE`

**Default:** `26R2` (until 2026-11: `26R1`). The fallback for the release of your bMS: `26R2`,
`26R1` or `25R2`, spelt exactly so. On a 26R1 bMS whose release the servers can't detect, set
`26R1`: the default would list 26R2's tools there (without `list_cloud_connectors`, with tools
the 26R1 API doesn't have).
Each server (and the gateway, with its service credential) reads the release from the bMS at
startup (`version` of the management server; the account needs read access to server management)
and uses this value only when it can't; a different value is overridden, with a warning. The
release selects the tools and list filters for that release and the API documentation used to
explain an error. On 25R2 the compliance and universaldynamicgroups servers stop at startup: their
APIs need 26R1 or later (in the gateway they list no tools). What differs between the releases:
[BMS_RELEASES.md](BMS_RELEASES.md).

### `BCONNECT_TIMEOUT_MS`

**Default:** `30000`. How long to wait for bConnect's answer, in milliseconds, 1000 to 600000. A
request that runs out says so ("didn't answer within …"). Slow reads on a busy bMS may need
`90000`.

### `BCONNECT_MAX_RETRIES`

**Default:** `0`. Retries for read requests (GET) after a network error, a timeout or HTTP
502/503/504, 0 to 5. Write requests are never retried. A read can then take up to (retries + 1) ×
the timeout, e.g. 90 s with 2 retries and the default timeout; keep that below your MCP client's
own timeout.

### `BCONNECT_SKIP_CONNECTIVITY_CHECK`

**Default:** off. `true` skips a server's startup calls to bConnect (the release detection and the
connectivity check); the settings are still checked, and the release comes from
[`BCONNECT_RELEASE`](#bconnect_release). The gateway makes no connectivity check; with this set it
also skips its release detection.

### `BCONNECT_ALLOW_INSECURE_HTTP`

**Default:** off. `true` allows an `http://` base URL to a host other than this machine, which
sends the bConnect credentials unencrypted; the server warns once at startup. Test setups only.
`http://` to `localhost`, `127.x.x.x` or `[::1]` (the bundled mock) needs no opt-in.

---

## TLS and CA certificates

If your bMS server uses a certificate from an internal CA:

- On **Node.js 22.15 or later** the servers also trust the machine's operating-system certificate
  store, so a CA the machine already trusts needs no setting.
- Otherwise set [`BCONNECT_CA_CERT_PATH`](#bconnect_ca_cert_path), or Node's own
  `NODE_EXTRA_CA_CERTS`, to the CA certificate. How to export it from the bMS:
  [INSTALLATION.md → TLS / SSL Configuration](INSTALLATION.md#tls--ssl-configuration).
- In the gateway container, the operating-system store is the image's own, so an internal CA always
  needs `BCONNECT_CA_CERT_PATH` (or `NODE_EXTRA_CA_CERTS`) ([DOCKER.md → Custom CA Certificates](DOCKER.md#custom-ca-certificates)).

### `BCONNECT_CA_CERT_PATH`

PEM file with the CA certificate that signed the bMS server certificate. When set, only this CA is
trusted; when unset, Node's default and (Node 22.15 or later) the operating system's trusted CAs are
used. The server stops at startup if the file can't be read or is empty.

### `NODE_TLS_REJECT_UNAUTHORIZED`

**Leave it unset**, not even for a test. `0` turns certificate verification off for every TLS
connection of the process, so anyone in the network path can pose as the bMS, receive the
credentials and send the model forged data. Trust the CA instead (above).

---

## Write and secret gates

Both are off by default, and a running server doesn't pick up a change: set the value, then restart
the server. The assistant can't set them.

**The HTTP gateway ignores both:** it has no authentication of its own, so whoever reaches it could
use them. Every write tool and every tool that returns credentials is refused there, write tools are
left out of its tool lists, and the gateway logs a warning at startup if either was set. This stays
so until the gateway has its own authentication.

### `ALLOW_WRITE_OPERATIONS`

**Default:** off. `true` enables the tools that create, change or delete data, or start actions
(create, update, delete, start, assign, …). Off, they are left out of the tool list, which keeps
their descriptions out of the model's context, and refused when called by name. The shared HTTP
client refuses every request but GET, HEAD and OPTIONS as well, so no write goes out while it is off.

With it on, the assistant can create, change, start, assign and delete many bMS objects, within
what bConnect exposes and what the service account is allowed to do. It can't author what bConnect
doesn't expose: the steps of a job definition are read-only over bConnect, so it can create and
assign instances of an existing job, not define a new one; it bundles already-imported
applications, not installer packages.

### `ALLOW_SECRET_READ`

**Default:** off. `true` lets the tools that return live credentials run: in defensecontrol
`get_bitlocker_secrets` and `update_bitlocker_pin` (BitLocker recovery keys and startup PIN),
`get_local_admin_accounts` and `update_local_admin_credentials` (cleartext LAPS password); in
servermanagement `create_api_key` (bMS 26R2: the new API key's secret). It also lets
`list_api_keys` and `get_api_key` run: they return no secret, but the API keys with their security
profiles, so who can reach bMS with which rights. Off, those secrets can't land in a model's context
or transcript by accident. It is independent of
`ALLOW_WRITE_OPERATIONS`: the write tools among them (the two defensecontrol ones and
`create_api_key`) need both. Every server reads it (the shared client checks it), but only
defensecontrol and servermanagement have tools that use it. Set it only on a server where
retrieving these secrets, or handing out new API keys, is an intended, authorized use.

---

## Results, auditing and rate limiting

### `BCONNECT_PRETTY_JSON`

**Default:** `false`. `true` writes tool results as indented JSON, as earlier versions did, for
debugging. By default they are compact JSON, which keeps 16–22 % of each result out of the model's
context (measured on list results). `true` or `false`, in any case.

### `BCONNECT_AUDIT_LEVEL`

**Default:** `security`. `none`, `security`, `write` or `all`, in any case. Levels are cumulative:
`security` records security-relevant calls (credentials, API keys, rights, security groups and
profiles, enrollments, restarts) and refused requests, `write` adds every write, `all` records
every request. Entries go to stderr. With `ALLOW_WRITE_OPERATIONS=true`, `write` is recommended;
`none` switches auditing off. What each level records: [AUDIT.md](AUDIT.md).

### `BCONNECT_RATE_LIMIT_ENABLED`

**Default:** off. `true` limits the requests a server sends to bConnect, across all its tool calls
(in the gateway: per domain); a call over the limit fails at once. This limits **outbound** calls to
the bMS; the gateway's **inbound** limit is [`MCP_GATEWAY_RATE_LIMIT_ENABLED`](#mcp_gateway_rate_limit_enabled).

### `BCONNECT_RATE_LIMIT_MAX_REQUESTS`

**Default:** `100`. Requests allowed per window when the rate limit is on.

### `BCONNECT_RATE_LIMIT_WINDOW_MS`

**Default:** `60000`. Window length in milliseconds.

---

## A server's own HTTP mode

A server normally talks to its MCP client over stdio. These settings run one server over HTTP
instead. To serve several users, use the [gateway](#gateway).

### `MCP_TRANSPORT`

**Default:** `stdio`. `http` serves MCP over HTTP instead of stdio. Not used when the gateway hosts
the servers.

### `MCP_PORT`

**Default:** `3000`. Port in HTTP mode.

### `MCP_BIND`

**Default:** `127.0.0.1`. Address to bind in HTTP mode. HTTP mode has no client authentication: keep
it on loopback, or put an authenticating reverse proxy in front.

### `MCP_ALLOWED_HOSTS`

HTTP mode answers only requests addressed to `localhost`, `127.0.0.1`, `[::1]` or a host name
listed here (comma-separated, ports ignored); others get 403. The gateway has
[`MCP_GATEWAY_ALLOWED_HOSTS`](#mcp_gateway_allowed_hosts).

### `MCP_ALLOW_NO_AUTH`

**Default:** off. `true` means: an authenticating reverse proxy is in front. Only then does a
server's HTTP mode, or the gateway, start on an address other than loopback; without it, both refuse
and say why. Neither has authentication of its own, so the supported setups are loopback only, or
behind an authenticating proxy that is the only way to reach them. Don't set it to expose the
gateway without a proxy.

---

## Gateway

The gateway serves all 13 servers over HTTP with one bConnect service credential; it reads the
settings above (except `MCP_TRANSPORT`, `MCP_PORT`, `MCP_BIND` and `MCP_ALLOWED_HOSTS`) and these. The image and the compose file set a
few defaults of their own; [DOCKER.md](DOCKER.md) says which.

Like a server, the gateway doesn't start without `BCONNECT_BASE_URL` and a credential (an API key,
or a username and a password, also as `*_FILE` secrets), or with an `http://` address other than
loopback; it stops with one line naming the setting. A bMS it can't reach is only a warning.

### `MCP_GATEWAY_PORT`

**Default:** `3001`. Gateway listen port.

### `MCP_GATEWAY_BIND`

**Default:** `127.0.0.1` (the image and the compose file: `0.0.0.0`). Gateway bind address; any
address other than loopback also needs [`MCP_ALLOW_NO_AUTH`](#mcp_allow_no_auth).

### `MCP_GATEWAY_ALLOWED_HOSTS`

Host names the gateway answers to besides `localhost`, `127.0.0.1` and `[::1]`, comma-separated
(ports ignored); requests addressed to other names get 403. List the name your proxy passes on as
`Host`, and the Docker service name for clients on the same network (the compose file sets
`mcp-gateway`; setting it replaces that, so keep `mcp-gateway` in your list).

### `MCP_GATEWAY_RATE_LIMIT_ENABLED`

**Default:** `true`. Per-client-IP rate limiting of the requests the gateway receives; only exactly
`false` turns it off. The limit applies before the request body is read. `GET /health` (and `HEAD`)
counts in a limit of its own with the same settings, so health checks and MCP requests can't use up
each other's; `/health` answers other methods with 405. The gateway tracks up to 10,000 client
addresses at once and forgets one that sent nothing for a whole window.

### `MCP_GATEWAY_RATE_LIMIT_MAX`

**Default:** `300`. Requests per window, per client IP.

### `MCP_GATEWAY_RATE_LIMIT_WINDOW_MS`

**Default:** `60000`. Rate-limit window in milliseconds.

### `MCP_GATEWAY_MAX_BODY`

**Default:** `1mb`. Largest request body the gateway accepts; a larger one gets HTTP 413 with a
JSON-RPC error. A whole number of bytes, optionally followed by `b`, `kb` or `mb` (any case,
1kb = 1024 bytes), from `1kb` to `100mb`, for example `512kb` or `2mb`. Any other value (`1m`,
`10mib`, `1.5mb`) stops the gateway at startup with one line. Bodies must be plain JSON: a request with a `Content-Encoding` other than
`identity` (gzip, deflate, br) gets HTTP 415 and is not decompressed. MCP clients don't compress
requests; the servers' own HTTP mode behaves the same.

### `MCP_GATEWAY_TRUST_PROXY`

**Default:** off. Behind a reverse proxy every request reaches the gateway from the proxy's
address, so all callers share one [rate limit](#mcp_gateway_rate_limit_enabled) and the access log
shows only the proxy. Name the proxy here, and the gateway takes the client address from the
`X-Forwarded-For` header that proxy adds, for the rate limit and the access log:

- a number of proxy hops from `1` to `10`: `1` for one proxy directly in front;
- the proxy's addresses or ranges, comma-separated: `10.0.0.5`, `10.0.0.0/8`, `fd00::/8`.

`false` or no value leaves it off. Any other value, `true` included, stops the gateway at startup
with one line: trusting every hop would let any client name any address and get a fresh rate-limit
bucket. Set it only when a proxy is actually in front and it matches that proxy: with a hop count
too high, or an address that isn't the proxy, a client can set `X-Forwarded-For` itself and choose
the address the gateway sees. The proxy must replace or append to `X-Forwarded-For`, never pass on
a client's value unchecked. Limit each user at the proxy too: the gateway sees addresses, not users.

### `MCP_GATEWAY_COMBINED`

**Default:** off. One more endpoint, `POST /mcp`, that offers the tools of several domains as one
MCP server, for clients and proxies (LiteLLM and the like) that want one server entry instead of one
per domain. The per-domain endpoints (`/<domain>/mcp`) stay as they are.

- `all`: every domain;
- domain names separated by commas, for example `assets,endpoints,compliance` (any case; spaces
  ignored).

Empty or unset leaves it off: `/mcp` then answers 404, like any path the gateway doesn't serve.
`all` together with names, a list that names no domain, or a name that isn't a domain stops the
gateway at startup with one line naming the accepted values.

Tool names are those of the domains, with no domain prefix (`list_assets`, `get_vulnerability`, …);
they are unique across the domains. At startup the gateway lists the tools of the chosen domains for
the detected bMS release and stops if two of them offer the same name; the startup log says whether
the endpoint is on, which domains it offers and how many tools. The write and secret gates stay
closed as on every gateway endpoint, so `/mcp` lists only read tools; a call is answered exactly as
on the domain's own endpoint, refusals included. The host check, rate limit, body limit and access
log apply to `/mcp` as to the other endpoints; `GET` and `DELETE /mcp` get 405.

**Behind a proxy:** whoever may reach `/mcp` gets every domain it includes. If your proxy allows
some users only some `/<domain>/mcp` paths, name only those domains here, or don't let those users
reach `/mcp`. Check how your proxy's path rules treat `/mcp`: a glob such as `/*/mcp` needs a
segment before `mcp` and doesn't match it, a regular expression such as `.*/mcp$` does.

### `LOG_LEVEL`

**Default:** `info`. Gateway log level: `error`, `warn`, `info` or `debug`.

### `LOG_FORMAT`

**Default:** `text`. Gateway log format: `text` or `json` (for ELK, Loki and the like). The gateway
writes an access log line for every request (method, path, status, duration, client address).

---

## How to find your bMS server URL

1. Open the **baramundi Management Center** on your bMS server.
2. The server address is the machine name or IP where bMS is installed.
3. bConnect listens on **port 443** by default (HTTPS). If your installation uses a different port
   (e.g. **444** in older or test setups), use that port instead; you can check it in the bConnect
   settings of the Management Center.
4. Your URL is `https://<server-name>:443/bconnect`.

## How to generate an API key

1. Open the **baramundi Management Center**.
2. Go to **Server Management > API Keys**.
3. Click **Create New API Key**.
4. Give it a descriptive name (e.g. "MCP Server bConnect").
5. Copy the generated key; you won't see it again.
6. Use it as [`BCONNECT_API_KEY`](#bconnect_api_key).
