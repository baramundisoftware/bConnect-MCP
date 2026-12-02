# Troubleshooting — bConnect MCP Suite

Complete guide for diagnosing and resolving common issues with the bConnect MCP Suite (13 servers).

## Table of Contents

1. [Quick Diagnostics](#quick-diagnostics)
2. [Server Exits at Startup](#server-exits-at-startup)
3. [Build Errors](#build-errors)
4. [Authentication Errors](#authentication-errors)
5. [Network & Connection Errors](#network--connection-errors)
6. [API Errors (4xx / 5xx)](#api-errors-4xx--5xx)
7. [Configuration Issues](#configuration-issues)
8. [MCP Tool Errors](#mcp-tool-errors)
9. [Refused Calls](#refused-calls)
10. [Performance Issues](#performance-issues)
11. [Debugging Techniques](#debugging-techniques)
12. [Getting Help](#getting-help)

---

## Quick Diagnostics

### Check if a Server is Running

Each server is a standalone Node.js process. Example for `bconnect-endpoints-mcp`:

```bash
cd bconnect-endpoints-mcp
node build/index.js
```

Expected output (on stderr), once the startup check has reached bConnect:

```text
bconnect-endpoints-mcp: verifying bConnect API connectivity...
bconnect-endpoints-mcp: API connectivity verified.
bconnect-endpoints-mcp started on stdio
```

If the check fails, the server prints one line and exits:
`bconnect-endpoints-mcp: cannot reach bConnect API at <url> (<cause>). Check BCONNECT_BASE_URL, credentials, and network.`
The cause in brackets says what went wrong (wrong credentials, untrusted certificate, timeout,
or a network error with its code, e.g. `[ECONNREFUSED]` or `[ENOTFOUND]`); the sections below explain each one. Every startup error is one such line,
starting with the server's name.

If bMS answers the check with 403, the server **starts** with a warning instead of "API connectivity
verified" (#334): bMS is reachable and the credentials were accepted, but they may not read the route
the check uses. Tools that need that route fail with 403; the others work within the key's rights.

```text
bconnect-endpoints-mcp: warning: the connectivity check was answered with 403 for GET /endpoints/v2.0/Endpoints: bMS is reachable and the credentials were accepted, but they may not read this route. Tools that need it will fail with 403; check the rights of the configured user or API key.
bconnect-endpoints-mcp started on stdio
```

### Verify Configuration

A server reads the environment it is started with, plus a `.env` file in the **current working
directory** (not the server's directory). Claude Desktop and Claude Code start servers from another
directory, so for them put the variables in the client configuration's `env` block. Needed:

```env
BCONNECT_BASE_URL=https://your-bms-server:443/bconnect
BCONNECT_API_KEY=your-api-key           # or BCONNECT_USERNAME + BCONNECT_PASSWORD
BCONNECT_RELEASE=26R2                   # optional, default 26R2; 26R1 or 25R2 for those bMS
```

### Test API Connection Directly

```bash
curl --cacert /path/to/bms-ca.pem -u "username" -w '\nHTTP %{http_code}\n' \
  "https://your-bms-server:443/bconnect/endpoints/v2.0/Endpoints?PageSize=1"
```

curl asks for the password, so it doesn't end up in your shell history. With an API key,
use `-H "X-Api-Key: <key>"` instead of `-u`. Leave out `--cacert` if your system already
trusts the bMS certificate. Don't add `-k`: it skips the certificate check, so curl would
succeed where the MCP servers fail.

---

## Server Exits at Startup

A server checks its settings, then calls bConnect once, before it accepts MCP requests. If
either fails it prints the reason on stderr and exits. Claude then shows the server as
failed or disconnected; the reason is in the client's MCP log.

| Message (stderr) | Cause | Fix |
|---|---|---|
| `Either BCONNECT_API_KEY or both BCONNECT_USERNAME and BCONNECT_PASSWORD are required` | No credential reached the server | Set them in the client config's `env` block (a `.env` file is read only from the working directory) |
| `BCONNECT_BASE_URL isn't set. Set it to the bConnect address, …` | No base URL reached the server; there is no default address | Set `BCONNECT_BASE_URL`, e.g. `https://<bms>/bconnect` |
| `BCONNECT_BASE_URL uses http:// for <host>, which would send the bConnect credentials unencrypted. …` | `http://` to a host other than this machine | Use `https://`; `BCONNECT_ALLOW_INSECURE_HTTP=true` only for a test setup |
| `BCONNECT_TIMEOUT_MS="…" isn't valid. Use a whole number from 1000 to 600000.` (same for `BCONNECT_MAX_RETRIES`, 0 to 5) | Not a whole number, or out of range | Fix the value |
| `BCONNECT_AUDIT_LEVEL "…" isn't valid. Use one of: none, security, write, all.` | Misspelt audit level | Fix the value; the server refuses to run with auditing in an unknown state |
| `BCONNECT_PRETTY_JSON "…" isn't valid. Use true or false, or leave it unset for compact JSON.` | A value other than `true`/`false` (e.g. `yes`, `1`) | Fix the value, or remove the line for compact results |
| `BCONNECT_RELEASE "…" isn't valid. Use 26R2, 26R1 or 25R2, spelt exactly so, or leave it unset for 26R2.` | A release other than `26R2`/`26R1`/`25R2` (also `26r1` or an empty value) | Fix the value, or remove the line for 26R2 |
| `BCONNECT_CA_CERT_PATH can't be read: <path> (<code>)` or `… points to an empty file` | CA file missing, unreadable or empty | Fix the path or the file |
| `<server>: cannot reach bConnect API at <url> (<cause>). Check BCONNECT_BASE_URL, credentials, and network.` | The startup call failed. The cause in brackets: 401, TLS, timeout, unreachable | See [Authentication Errors](#authentication-errors), [TLS Certificate Errors](#tls-certificate-errors) or [Network & Connection Errors](#network--connection-errors) |
| `<server>: needs bMS <release>; this server uses <release in use>. None of its APIs exist in that release.` | A server whose APIs the bMS release doesn't have (compliance, universaldynamicgroups on 25R2) | Use it with a 26R1 bMS, or remove it from your config; see [Wrong bMS Release](#wrong-bms-release) |

**The HTTP gateway** names its version first (from 26.2.1 on), and again on any line that stops
the start: `[mcp-gateway] INFO bconnect-mcp-gateway starting version=<version> …`. If a message
doesn't match the docs of the version you meant to run (e.g. a `BCONNECT_RELEASE` error that offers
only 26R1 and 25R2, as 26.1.x said), an older image runs: with `image: …:latest`, Docker keeps
the copy it downloaded first. Run `docker compose pull`, then `docker compose up -d`, and pin a
version tag ([DOCKER.md → Get the image](DOCKER.md#get-the-image)). A gateway older than 26.2.1
logs no version line; `docker image inspect <image> --format '{{index .Config.Labels "org.opencontainers.image.version"}}'`
shows the image's version.

The startup call goes to a light list route of the server's domain. Three cases to know:

- **A key restricted to some areas:** a 403 on the startup call is a warning, not a stop (see
  above); 401 (credentials rejected), TLS and network errors still stop the server.

- **25R2 and the software server:** on 25R2 the software server checks
  `/software/v2.0/InstalledWindowsSoftware`, which can take longer than the default 30 s on a
  large bMS. Raise `BCONNECT_TIMEOUT_MS` for that server (e.g. `90000`).
- **26R1-only servers on 25R2:** compliance and universaldynamicgroups fail the check, because a
  25R2 bMS doesn't have their routes. Don't configure them for a 25R2 bMS.

`BCONNECT_SKIP_CONNECTIVITY_CHECK=true` skips the startup call (the settings are still checked);
the server then says `connectivity check skipped (BCONNECT_SKIP_CONNECTIVITY_CHECK=true); the settings were checked.`
instead of "API connectivity verified". It starts even if bConnect is unreachable, and the first
tool call reports the problem instead.

---

## Build Errors

### Error: `TS2307: Cannot find module '@bconnect/mcp-core'`

**Cause:** You tried to build a **single server directory** (e.g. `cd bconnect-endpoints-mcp && npm ci && npm run build`). The suite is an npm workspaces monorepo — every server imports the shared `@bconnect/mcp-core` package, which must be built from the repo **root**, core first. A server directory cannot be built on its own.

**Solution:** Build from the repository root:

```bash
cd bConnect-MCP          # the repo root, NOT a server subdirectory
npm ci
npm run build -w @bconnect/mcp-core   # build the shared core first
npm run build                          # then all servers (or -w bconnect-endpoints-mcp for one)
```

> Prefer to skip building? Download the pre-built `bconnect-mcp-suite-<version>.zip` from the [Releases page](https://github.com/baramundisoftware/bConnect-MCP/releases) — it ships compiled output; just run `npm ci --omit=dev` at the extracted root.

---

## Authentication Errors

### Error: "Authentication failed" (HTTP 401)

The server log says `Authentication failed. Check your credentials (username/password or API key).`
A tool call answers `bConnect answered HTTP 401 (Unauthorized) to …` followed by
`Authentication failed: bConnect rejected the configured credentials (API key or username/password).`

**Cause:** Invalid credentials (HTTP 401)

**Solutions:**

1. **Test credentials with curl:**
   ```bash
   curl --cacert /path/to/bms-ca.pem -u "username" -w '\nHTTP %{http_code}\n' \
     "https://your-bms-server:443/bconnect/endpoints/v2.0/Endpoints?PageSize=1"
   ```
   `HTTP 401` means bConnect rejected the credentials (see
   [Test API Connection Directly](#test-api-connection-directly) for the options).

2. **Check for special characters in password:**
   - In `.env`, an unquoted `#` starts a comment: `BCONNECT_PASSWORD=ab#cd` sets `ab`. Put such a
     password in single quotes: `BCONNECT_PASSWORD='ab#cd'` (`$` needs no escaping in `.env`)
   - In a JSON client config, escape `"` and `\` as `\"` and `\\`
   - **ASCII characters only.** bConnect's API rejects a password with `§`, an umlaut or `ß` (401)
     even though Windows accepts it. The servers refuse such a password before signing in, so no
     attempt counts toward the account lockout. Use an ASCII-only password or an API key.

3. **Verify account status in baramundi console:**
   - Account not locked or expired
   - API access permissions are granted

### Error: "Access denied. Insufficient permissions for this operation."

**Cause:** User lacks required permissions (HTTP 403)

**Solutions:**

1. Check user permissions in the baramundi Management Console
2. Verify API access is enabled for the account
3. Use an administrator account for testing

### A list is empty although bMS has the objects

**Symptom:** a list tool succeeds but returns no entries (or far fewer than the Management Center
shows), for example `list_endpoints` → `"totalItems": 0`. There's no error, and the server's
startup line still says `API connectivity verified`. A list called without a filter that comes back
empty ends with the hint "No entries. bMS also returns an empty list when the account has no rights
on these objects: …"; a filtered list (search, filter or parent ID) doesn't, as an empty answer is
expected there.

**Cause:** the account has no rights on those objects. bMS doesn't answer such a list with 403: it
answers 200 and leaves out what the account may not see. Seen on bMS 26R1 (26.1.161, 2026-11-19): a
user whose security profile had rights on jobs only got 0 endpoints, while the read-only account got
20; all 13 startup checks answered 200 for that user. The same on bMS 26R2 (26.2.147.11,
2026-11-26): for that user 32 lists without a filter came back empty, each with the hint. The
startup check only shows that bMS is reachable and accepted the credentials, not what the account
may read.

One list answers 404 instead: `list_asset_stock_assets` (`GET /v2.0/AssetStock/Assets`) answered
that user 404, while the read-only account got a list from the same route (26R2, 2026-11-26). A
404 from this tool without an ID can therefore mean missing rights on the asset stock as well.

**How to check:**

1. Open the same list in the Management Center with an administrator account and compare.
2. Look at the security profile of the account the server uses (`BCONNECT_USERNAME`, or the user the
   API key belongs to): which object types and groups it has rights on.
3. Include the profiles the account gets through AD groups: rights can come from a group
   membership rather than from the account itself.
4. Give the account read rights on the objects (or use an account that has them), then call the tool
   again.

---

## Network & Connection Errors

### Error: "Cannot connect to the bConnect API."

**Cause:** Server unreachable or network issue

**Solutions:**

1. **Verify server is reachable:**
   ```bash
   ping your-bms-server
   curl -sS -o /dev/null -w 'HTTP %{http_code}\n' https://your-bms-server:443/bconnect/
   ```
   Any `HTTP` code means the server is reachable. A certificate error means it is reachable
   but not trusted: see [TLS Certificate Errors](#tls-certificate-errors).

2. **Verify firewall:** Port 443 must be open between client and server.

3. **Wrong port?** 443 is the default, but bConnect can be configured on a different port. Older or test installations commonly use **444**. Confirm the port in the baramundi Management Center (bConnect settings) and make sure it matches the port in `BCONNECT_BASE_URL`. A `curl` to the wrong port typically hangs (timeout) or is refused.

4. **Check the URL path.** `BCONNECT_BASE_URL` must end in `/bconnect`
   (e.g. `https://your-bms-server:443/bconnect`).

### Connection refused

The servers report a refused connection as "Cannot connect to the bConnect API." too (above).
A common cause: nothing is listening on the port in `BCONNECT_BASE_URL` (443 by default; some installations use 444 — see above). Check that the baramundi bConnect service is running on the BMS server and that the port matches:

```powershell
Get-Service | Where-Object {$_.Name -like "*baramundi*"}
```

### Error: "The bConnect API didn't answer within 30 s (BCONNECT_TIMEOUT_MS)"

Each request waits up to `BCONNECT_TIMEOUT_MS` (default 30000 ms, allowed 1000 to 600000). If calls time out:

- **Some reads are slow on a large or busy bMS.** On a test bMS 26R1 (26.1.161),
  `list_detected_vulnerabilities` and `list_vulnerabilities` took about 30 s and
  `list_installed_windows_software` about 50 s, even for a small page. Set
  `BCONNECT_TIMEOUT_MS=90000` for the compliance and software servers (or all of them). With
  `BCONNECT_MAX_RETRIES`, a read can take up to (retries + 1) × the timeout, so keep the total below
  your MCP client's own timeout.
- Check network latency / reachability to the bMS server (the `curl` test above).
- Reduce `PageSize` and page through large result sets so each call returns quickly.
- **A write that times out** says that its outcome is unknown: bMS may still carry it out. Check
  the object's current state before you repeat the call.

### TLS Certificate Errors

The message starts with `TLS certificate verification failed (<CODE>): the bConnect server's
certificate is not trusted`, where `<CODE>` is for example `UNABLE_TO_VERIFY_LEAF_SIGNATURE`,
`SELF_SIGNED_CERT_IN_CHAIN` or `UNABLE_TO_GET_ISSUER_CERT_LOCALLY`.

These mean the bMS server's certificate isn't trusted by the **Node.js process**. Node
does not read the OS/Windows trust store below Node 22.15, so an internally signed bMS
cert looks untrusted even when Windows itself trusts it. Pick one:

**1. Run on Node.js ≥ 22.15 (recommended, zero export).** The suite then honors the
machine's OS certificate store automatically — if the client already trusts the bMD/CA,
it just works. Check with `node --version`.

**2. Provide the CA explicitly (any Node version):**
```env
BCONNECT_CA_CERT_PATH=/path/to/bms-ca.pem
```
or, without changing the server config, use Node's own env var:
```env
NODE_EXTRA_CA_CERTS=/path/to/bms-ca.pem
```
The server reads the CA file once, when it builds its client. After replacing the file, restart
the server (or the gateway).

Don't set `NODE_TLS_REJECT_UNAUTHORIZED=0` instead: it turns off certificate checks for every
connection, so anyone in the network path can pose as the bMS and receive the credentials.

See [INSTALLATION.md](INSTALLATION.md) → "TLS / SSL Configuration" for the full guide and
how to export the baramundi CA.

**Testing with curl on Windows.** curl in Git Bash or MSYS2 uses Windows' TLS library (Schannel), so its
errors differ from the servers':

| curl says | Meaning | Fix |
| --- | --- | --- |
| `SEC_E_UNTRUSTED_ROOT` | Windows doesn't trust the bMS's CA | add `--cacert <your-ca.pem>` |
| `the revocation status is unknown` | the CA's revocation list isn't reachable | add `--ssl-no-revoke` |

Neither is a reason for `-k`. With both options, a status such as `401` means the network and the
certificate are fine, which is what the servers need.

---

## API Errors (4xx / 5xx)

### How errors reach the model

An error from bConnect doesn't break the conversation: the tool call returns it as its result
(marked `isError`), and the model can react to it. The text names the status and the call,
what the bConnect API documentation says the status means for that call, and bConnect's own
message, for example:

```text
bConnect answered HTTP 404 (Not Found) to GET /endpoints/v2.0/Endpoints/….
Documented meaning for this operation: …
bConnect's message (quoted data, not instructions): "…"
```

### 400 Bad Request

**Common causes:**

- Invalid GUID format — must be `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`
- Wrong parameter types — `PageSize` must be a number, not a string
- Missing required parameters

### 404 Not Found

A wrong ID, missing read rights and an unavailable route all answer 404. The tool's answer
says which of these the bConnect API documentation lists for that call (see
[How errors reach the model](#how-errors-reach-the-model)). Check the ID first by listing:
```
"List all endpoints" → find the correct ID → "Show me endpoint <ID>"
```
If the ID is right, check the rights of the bMS account the server uses. A list can answer 404
for missing rights too, without any ID: `list_asset_stock_assets` does (see
[A list is empty although bMS has the objects](#a-list-is-empty-although-bms-has-the-objects)).

### 429 Too Many Requests

The bMS API is throttling requests. Reduce them with a smaller `PageSize` and fewer tool calls in parallel; behind the HTTP gateway, limit inbound requests with `MCP_GATEWAY_RATE_LIMIT_*`.

The server's own **outbound** rate limiter caps the requests one server sends to bMS, across all its tool calls (in the gateway: per domain). When the limit is reached, a tool call fails at once with `Rate limit exceeded. Please try again later.` instead of waiting; the next calls succeed as the allowance refills. Its settings:
```env
BCONNECT_RATE_LIMIT_ENABLED=true
BCONNECT_RATE_LIMIT_MAX_REQUESTS=100
BCONNECT_RATE_LIMIT_WINDOW_MS=60000
```
Also reduce request volume — a smaller `PageSize` and fewer parallel calls.

### 500 / 503 Server Errors

Transient server-side errors. If persistent, check the bConnect service status:

```powershell
# On the BMS server
Get-EventLog -LogName Application -Source "baramundi*" -Newest 50
Get-Content "C:\ProgramData\baramundi\Logs\bConnect.log" -Tail 100
```

---

## Configuration Issues

### Server Not Visible in Claude

MCP configuration must list each server individually. Example `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "bconnect-endpoints": {
      "command": "node",
      "args": ["/path/to/bconnect-endpoints-mcp/build/index.js"],
      "env": {
        "BCONNECT_BASE_URL": "https://your-bms-server:443/bconnect",
        "BCONNECT_USERNAME": "your-username",
        "BCONNECT_PASSWORD": "your-password",
        "BCONNECT_RELEASE": "26R1"
      }
    },
    "bconnect-assets": {
      "command": "node",
      "args": ["/path/to/bconnect-assets-mcp/build/index.js"],
      "env": {
        "BCONNECT_BASE_URL": "https://your-bms-server:443/bconnect",
        "BCONNECT_USERNAME": "your-username",
        "BCONNECT_PASSWORD": "your-password",
        "BCONNECT_RELEASE": "26R1"
      }
    }
  }
}
```

Add an entry for each server you want to use. Restart Claude after changes.

### `.env` settings are ignored

A `.env` file is read from the **current working directory** only. Start the server from its own
directory (`cd bconnect-<domain>-mcp && node build/index.js`), or, for Claude Desktop and Claude
Code, put the variables in the client configuration's `env` block. To create one:

```bash
cd bconnect-<domain>-mcp
cp .env.example .env
# Edit .env with your credentials
```

### Wrong bMS Release

`bconnect-compliance-mcp` and `bconnect-universaldynamicgroups-mcp` need **26R1 or later**. A 25R2 bMS
doesn't have their APIs, so on 25R2 they stop at startup, before the connectivity check, with
`bconnect-compliance-mcp: needs bMS 26R1 or 26R2; this server uses 25R2 (detected: bMS 25.2.…). None of its
APIs exist in that release.` (the brackets say whether the release was detected or comes from
`BCONNECT_RELEASE`). Don't configure them for a 25R2 bMS. In the HTTP gateway they don't stop: their
tool lists are empty on 25R2. If the version can't be read (for example, the account has no read
access to server management) and `BCONNECT_RELEASE` isn't set, the server assumes 26R1 and its
probe fails with `cannot reach bConnect API at …` (the route doesn't exist in 25R2); set `BCONNECT_RELEASE=25R2` to get the
message above.

Each server reads the release from the bMS at startup and logs it, for example
`bMS 26.1.161.0 → release 26R1`. A `BCONNECT_RELEASE` that differs is overridden:
`bMS 25.2.0.0 → release 25R2; BCONNECT_RELEASE=26R1 is ignored`. When the version can't be read —
most often because the account has no read access to server management — the server starts with
`BCONNECT_RELEASE` (default `26R2`) and warns: `could not detect the bMS release (…); using …`.
Then set `BCONNECT_RELEASE` to the release of your bMS, or give the account that read access. Each
release lists only the tools whose API routes it has (26R1 has no industrial-endpoint tools); a tool
called by name on a release that lacks it answers
`<tool> is only available in bMS <release>; this server uses <release> (…).`

---

## MCP Tool Errors

### Error: "Unknown tool: <name>"

The client called a tool the server doesn't have. Usually the correct server is not loaded in Claude. Verify the MCP configuration includes the server that exposes the tool you need:

| Tool domain | Server |
|---|---|
| Endpoints | `bconnect-endpoints-mcp` |
| Assets | `bconnect-assets-mcp` |
| Jobs | `bconnect-jobs-mcp` |
| Groups | `bconnect-groups-mcp` |
| Active Directory | `bconnect-activedirectory-mcp` |
| Server Management | `bconnect-servermanagement-mcp` |
| Defense Control | `bconnect-defensecontrol-mcp` |
| Software | `bconnect-software-mcp` |
| Variables | `bconnect-variables-mcp` |
| Update Management | `bconnect-updatemanagement-mcp` |
| Operating Systems | `bconnect-operatingsystems-mcp` |
| Compliance (26R1) | `bconnect-compliance-mcp` |
| Universal Dynamic Groups (26R1) | `bconnect-universaldynamicgroups-mcp` |

### Invalid parameters or unknown arguments

The answer starts with `Invalid parameters: …` or `Unknown argument(s) for <tool>: …`. The call was refused before anything was sent to bConnect. `Unknown argument(s)` names the
arguments the tool accepts. Common causes of `Invalid parameters`:


- GUIDs must be strings in `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx` format
- `PageSize` must be a number, not a string
- Booleans must be `true`/`false`, not `"true"`/`"false"`

### A tool call times out

Each request waits up to `BCONNECT_TIMEOUT_MS` (default 30000). See
[The bConnect API didn't answer …](#error-the-bconnect-api-didnt-answer-within-30-s-bconnect_timeout_ms)
above. Your MCP client may also have its own timeout; keep `(BCONNECT_MAX_RETRIES + 1) × BCONNECT_TIMEOUT_MS`
below it.

---

## Refused Calls

These calls are refused by the server itself, before anything is sent to bConnect.

**A write tool isn't in the tool list.** While `ALLOW_WRITE_OPERATIONS` isn't `true` (the
default, and always in the gateway), the servers leave the write tools out of `tools/list`; the
assistant only sees the read tools. To use them, an operator sets `ALLOW_WRITE_OPERATIONS=true` for
that server, restarts it, and reconnects the client so it fetches the list again. A client that
calls a write tool by name anyway gets the first answer below.

| Answer | Why | What to do |
|---|---|---|
| `Write operation '<tool>' is disabled. Set ALLOW_WRITE_OPERATIONS=true to enable write operations.` | Write tools are off by default | An operator sets `ALLOW_WRITE_OPERATIONS=true` in the server's environment and restarts it. The HTTP gateway ignores it: it has no authentication (see [DOCKER.md](DOCKER.md#environment-variables)). |
| `Secret-returning operation '<tool>' is disabled …`, `Operation '<tool>' is disabled because …` or `Refusing GET …: the response contains live credentials …` | BitLocker keys/PIN, LAPS passwords and the API keys need their own opt-in | An operator sets `ALLOW_SECRET_READ=true` and restarts the server (independent of `ALLOW_WRITE_OPERATIONS`; the gateway ignores it) |
| `Forbidden: the request's <Host or Origin> isn't an allowed host name.` (HTTP 403) | The gateway or a server's HTTP mode was called under a host name it doesn't know, e.g. through a proxy that passes on the original `Host` | Add the name to `MCP_GATEWAY_ALLOWED_HOSTS` (gateway) or `MCP_ALLOWED_HOSTS` (server); the gateway logs the refused name |
| `Unknown argument(s) for <tool>: … This tool accepts: …` | The call passed an argument the tool doesn't have (often a misspelt filter) | Use one of the listed arguments |
| `Invalid parameters: …` | An argument has the wrong type or format | See [Invalid parameters](#invalid-parameters-or-unknown-arguments) |
| `bConnect answered with a redirect to another address. Redirects are not followed …` | bConnect (or a proxy) redirected, e.g. from `http` to `https` or to another host name | Set `BCONNECT_BASE_URL` to the final address; credentials only go to the configured host |
| `bConnect didn't answer the <METHOD> request (…)` … outcome unknown | A write timed out or the connection closed after it was sent | bMS may still carry it out: check the object's state before repeating the call |

---

## Performance Issues

### Slow API Responses

```
❌ PageSize=1000  (slow)
✅ PageSize=50    (faster)
```

Use filters and specific queries to reduce result set size.

### Frequent Timeouts

- Use a smaller `PageSize` and page through results.
- Reduce parallel tool calls if bursts overload the bMS server. The outbound rate limiter (`BCONNECT_RATE_LIMIT_*`) caps the requests per server across calls and fails a call instead of waiting.
- Check network latency between the MCP host and the bMS server.

---

## Debugging Techniques

### Test API Directly

```bash
# Test authentication (-v shows the TLS handshake and the status line; curl asks for the password)
curl -v --cacert /path/to/bms-ca.pem -u "username" \
  "https://your-bms-server:443/bconnect/endpoints/v2.0/Endpoints?PageSize=1"

# Save response
curl --cacert /path/to/bms-ca.pem -u "username" \
  "https://your-bms-server:443/bconnect/endpoints/v2.0/Endpoints?PageSize=1" \
  -o response.json && jq . response.json
```

### Enable Verbose Logging

The 13 servers write their messages to stderr; they have no debug level. To record every request
they send, set `BCONNECT_AUDIT_LEVEL=all` (see [AUDIT.md](AUDIT.md)). The gateway reads
`LOG_LEVEL` (`debug`, `info`, `warn`, `error`):

```env
BCONNECT_AUDIT_LEVEL=all   # servers: one entry per request, on stderr
LOG_LEVEL=debug            # gateway only
```

### Run Tests

```bash
# Build first: the shared core, then all servers + template (tests of a server
# run against its last build, and `npm test` refuses an outdated one)
npm run build

# Unit tests across all 13 servers and the suite-wide checks (root aggregate)
npm test

# Per-server tests
cd bconnect-<domain>-mcp && npm test

# Audit all manifests for high-severity advisories
npm run audit
```

### Check BMS Server Logs

```powershell
# Windows Event Viewer
Get-EventLog -LogName Application -Source "baramundi*" -Newest 50

# bConnect log
Get-Content "C:\ProgramData\baramundi\Logs\bConnect.log" -Tail 100
```

### Monitor Network Traffic

```bash
sudo tcpdump -i any host your-bms-server and port 443 -A
```

---

## Common Mistake Checklist

- [ ] Variables set where the server reads them (client config `env` block, or `.env` in the working directory)
- [ ] Credentials verified with curl; password ASCII only (or use an API key)
- [ ] `BCONNECT_BASE_URL` is `https://…/bconnect`, with the port if bConnect doesn't use 443
- [ ] `BCONNECT_RELEASE` matches your bMS version (default `26R2`; set `26R1` or `25R2` for those)
- [ ] bMS certificate trusted: Node.js ≥ 22.15 (OS store), `BCONNECT_CA_CERT_PATH` or `NODE_EXTRA_CA_CERTS`; verification not turned off
- [ ] Claude MCP config lists the correct server(s) for the domain you need
- [ ] Claude was restarted after config changes
- [ ] BMS server is reachable (ping / curl test)
- [ ] Port 443 is open (firewall)
- [ ] bConnect service is running on the BMS server
- [ ] GUIDs are in correct UUID format
- [ ] An empty list isn't the account's missing rights: bMS filters lists by rights instead of answering 403 ([details](#a-list-is-empty-although-bms-has-the-objects))
- [ ] 26R1-only servers not used with `BCONNECT_RELEASE=25R2`

---

## Getting Help

- **README.md** — project overview and quick start
- **docs/DOCKER.md** — Docker deployment
- **docs/INSTALLATION.md** — full installation and TLS setup
- **Questions**: baramundi Support at support@baramundi.com, mentioning bConnect-MCP (see [../SUPPORT.md](../SUPPORT.md))
- **GitHub Issues**: open an issue in this repository

---

*bConnect MCP Suite — 13 servers; 211 tools on bMS 26R1, 166 on 25R2*
