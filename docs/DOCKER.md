# Docker Deployment Guide — bConnect MCP gateway

This guide covers running the **bConnect MCP gateway** as a Docker container.

> **Only the gateway is distributed as a container** (per ADR-0003). The 13 domain MCP
> servers communicate over **stdio** and are run directly with Node.js / Claude Desktop —
> they are **not** containerized. To run a stdio server, see
> [INSTALLATION.md](INSTALLATION.md), not this guide.

The gateway (`bconnect-mcp-gateway`) serves all 13 servers on a single HTTP port for
teams and n8n. It has **no built-in authentication** — you MUST front it with a
TLS-terminating, authenticating reverse proxy (see
[TLS and authentication](#tls-and-authentication-operator-responsibility)). Downstream
bMS calls use a single `BCONNECT_*` service credential (bMS RBAC governs it — scope it
to least privilege).

---

## Get the image

The gateway image is published to the GitHub Container Registry as a **multi-arch**
image (linux/amd64 + linux/arm64) — browse it on the
[Packages page](https://github.com/orgs/baramundisoftware/packages?repo_name=bConnect-MCP):

```bash
docker pull ghcr.io/baramundisoftware/bconnect-mcp-gateway:26.2.0
# or the newest release: …/bconnect-mcp-gateway:latest
```

**Pin a version in your compose file or `docker run`** (`…:26.2.0`), so an update happens when you
change that line. `latest` moves with every release, but Docker keeps the copy it downloaded
first under that name: `docker compose up` and `docker run` don't download it again, and a restart
reuses the same image. A setup on `latest` therefore runs the release it was first started with
until you run `docker compose pull` (or `docker pull`) and then `docker compose up -d`.

Which version runs: the gateway names it in its first log line (from 26.2.1 on),
`[mcp-gateway] INFO bconnect-mcp-gateway starting version=<version> node=<node version>`, on the
"listening" line, and on every line that stops the start. For a local image, also before it runs:

```bash
docker image inspect ghcr.io/baramundisoftware/bconnect-mcp-gateway:latest \
  --format '{{index .Config.Labels "org.opencontainers.image.version"}}'
```

Each published version is signed by this repository's release workflow. With the
[GitHub CLI](https://cli.github.com/) you can check where an image was built (from 26.1.9 on)
and get its SBOM, a CycloneDX list of the packages in the image (from 26.1.12 on), for your
vulnerability management (Dependency-Track, Trivy, Grype, …):

```bash
# Build provenance: fails unless the image was built by this repository's workflow
gh attestation verify oci://ghcr.io/baramundisoftware/bconnect-mcp-gateway:<version> \
  --repo baramundisoftware/bConnect-MCP

# SBOM: verified the same way, then written to a file
gh attestation verify oci://ghcr.io/baramundisoftware/bconnect-mcp-gateway:<version> \
  --repo baramundisoftware/bConnect-MCP --predicate-type https://cyclonedx.org/bom \
  --format json --jq '.[0].verificationResult.statement.predicate' > gateway-<version>.cdx.json
```

To build it yourself instead, the build context must be the repo **root** — the gateway
bundles the shared `@bconnect/mcp-core` and all 13 servers:

```bash
docker build -f bconnect-mcp-gateway/Dockerfile -t bconnect-mcp-gateway:local .
```

---

## Quick Start — Docker Compose (recommended)

```bash
cp .env.gateway.example .env.gateway
# Edit .env.gateway — set BCONNECT_BASE_URL and the BCONNECT_* service credential

docker compose -f docker-compose.gateway.yml --env-file .env.gateway up -d

# Verify
curl http://localhost:3001/health
# → {"status":"ok"}
```

The compose file **builds the image from your checkout** (the first start takes a few
minutes). To run the published image instead, replace its `build:` block and `image:` line
with `image: ghcr.io/baramundisoftware/bconnect-mcp-gateway:<version>`.

---

## Manual `docker run`

```bash
# Inside the container the gateway binds 0.0.0.0 (the image sets
# MCP_GATEWAY_BIND), so it only starts with MCP_ALLOW_NO_AUTH=true: your
# assertion that a proxy in front handles authentication. Publish the port on
# 127.0.0.1 so that only the host and your proxy can reach it.
docker run -d \
  -p 127.0.0.1:3001:3001 \
  -e MCP_ALLOW_NO_AUTH=true \
  -e BCONNECT_BASE_URL=https://bms.company.com/bconnect \
  -e BCONNECT_API_KEY=your-service-key \
  ghcr.io/baramundisoftware/bconnect-mcp-gateway:latest
```

The service credential can be supplied from mounted secrets via the `*_FILE`
convention (audit M2), e.g. `-e BCONNECT_API_KEY_FILE=/run/secrets/bms_api_key`.

Clients connect **through your authenticating proxy** (which supplies whatever
credential/session the proxy requires):

```json
{
  "mcpServers": {
    "bconnect-endpoints": {
      "url": "https://mcp-gateway.company.com/endpoints/mcp"
    }
  }
}
```

### TLS and authentication (operator responsibility)

The gateway serves plain HTTP and has **no built-in TLS or authentication** — by
design. Any deployment beyond loopback **must** be fronted by a TLS-terminating,
authenticating reverse proxy of your choice (nginx, Caddy, Traefik, HAProxy, or
your IdP's application proxy). This is the standard pattern for self-hosted
infrastructure: the operator owns the perimeter.

The proxy in front of the gateway must:

- **Terminate TLS** — the callers' tokens or cookies and all tool data travel over
  this connection; never expose the gateway over plaintext beyond localhost.
- **Authenticate the caller** — via your IdP (OIDC/SAML) or the mechanism your
  organisation already runs.
- **Reach the gateway only over a private/loopback network** — publish the
  proxy, not the gateway. As a fail-closed default the gateway refuses to start
  on a non-loopback bind without auth unless `MCP_ALLOW_NO_AUTH=true` is set
  explicitly.
- **Check `Host` and `Origin`** — accept only the host names you serve the gateway
  under, and reject browser requests from origins you don't expect. The gateway
  itself answers only allowed host names (`MCP_GATEWAY_ALLOWED_HOSTS`): if your proxy
  passes on the original `Host` (in nginx: `proxy_set_header Host $host`), list that
  name there.
- **Strip any client-supplied identity headers** before injecting its own.

Clients then connect to `https://<host>/<domain>/mcp` through the proxy, which
supplies whatever credential/session it requires.

With [`MCP_GATEWAY_COMBINED`](CONFIGURATION.md#mcp_gateway_combined) set, the gateway also
serves `https://<host>/mcp`: one endpoint with the tools of the domains it names, for clients
and proxies that want one server entry. Whoever the proxy lets reach `/mcp` gets every one of
those domains. If some users may use only some `/<domain>/mcp` paths, name only those domains,
or don't let those users reach `/mcp`; and check that your proxy's path rules treat `/mcp` the
way you intend.

> Per-IP rate limiting is enforced in the gateway itself as a coarse backstop
> (`MCP_GATEWAY_RATE_LIMIT_*`). Behind a proxy, the gateway sees every request as coming
> from the proxy's address, so all callers share one limit and the access log shows the
> proxy's address, unless [`MCP_GATEWAY_TRUST_PROXY`](CONFIGURATION.md#mcp_gateway_trust_proxy)
> names that proxy: then both use the client address from its `X-Forwarded-For`. Do
> per-user limiting at your proxy either way.

### Resource limits

The gateway compose file sets memory/CPU/pids limits (audit H2) to bound a runaway
request rate. Tune via `.env.gateway`: `MCP_GATEWAY_MEM_LIMIT` (default `512m`) and
`MCP_GATEWAY_CPU_LIMIT` (`1.0`).

### Reproducible base image

The gateway Dockerfile pins `node:22-alpine` to a SHA256 **digest** (audit M3), so image
builds are reproducible and don't silently absorb upstream base-image changes. Nothing
updates the digest automatically yet (Dependabot covers npm and GitHub Actions only), so
bump it by hand to pick up Node.js and Alpine security fixes.

---

## Environment Variables

The gateway uses one bConnect **service credential** (`BCONNECT_API_KEY`, or
`BCONNECT_USERNAME` + `BCONNECT_PASSWORD`) for all downstream calls. With Compose, set the
settings in `.env.gateway`; `docker-compose.gateway.yml` passes them on.

> **Write tools and secret reads are off in the gateway.** The gateway has no authentication of
> its own, so whoever reaches it could use them. It therefore ignores `ALLOW_WRITE_OPERATIONS`
> and `ALLOW_SECRET_READ`, however it is started and wherever they are set (environment,
> `.env.gateway`, a `.env` file): every write tool and every tool that returns credentials
> (BitLocker keys and PIN, LAPS passwords) is refused, and the gateway logs a warning at startup
> if either was set. Write tools are also left out of the tool list, so clients only see read
> tools. This stays so until the gateway has its own authentication.

Every setting, with its default, is described in [CONFIGURATION.md](CONFIGURATION.md): the
connection, TLS and result settings apply to the gateway as they do to a server, plus the
[gateway's own settings](CONFIGURATION.md#gateway). With Compose, `.env.gateway.example` lists the
ones the compose file passes on.

Where the image or the compose file sets something other than the code's default:

- [`MCP_GATEWAY_BIND`](CONFIGURATION.md#mcp_gateway_bind): `0.0.0.0` in the image and the compose
  file, so the port mapping decides who can reach the gateway (see [Manual `docker run`](#manual-docker-run)).
- [`MCP_ALLOW_NO_AUTH`](CONFIGURATION.md#mcp_allow_no_auth): `true` in the compose file, which binds
  `0.0.0.0` inside the container and publishes the port on loopback only (`MCP_GATEWAY_HOST_BIND`,
  default `127.0.0.1`); change that only once an authenticating proxy is in front.
- [`MCP_GATEWAY_ALLOWED_HOSTS`](CONFIGURATION.md#mcp_gateway_allowed_hosts): `mcp-gateway` in the
  compose file (the Docker service name); setting it replaces that, so keep `mcp-gateway` in your list.
- [`BCONNECT_BASE_URL`](CONFIGURATION.md#bconnect_base_url): `https://bms-server/bconnect` in the
  compose file, a placeholder to replace.
- [`BCONNECT_SKIP_CONNECTIVITY_CHECK`](CONFIGURATION.md#bconnect_skip_connectivity_check): the
  gateway makes no connectivity check; the setting only skips its release detection at startup.

> The gateway writes a structured **access log** (method, path, status, duration, and the
> client address — behind a proxy that is the proxy's address unless
> `MCP_GATEWAY_TRUST_PROXY` is set; real identity lives at the proxy) for every request. Set `LOG_FORMAT=json` for machine-ingestible logs.

---

## Custom CA Certificates

If your bMS uses a custom CA, mount the PEM into the container and point
`BCONNECT_CA_CERT_PATH` at it:

```bash
docker run -d \
  -p 127.0.0.1:3001:3001 \
  -e MCP_ALLOW_NO_AUTH=true \
  -v /path/to/your-ca.pem:/certs/ca.pem:ro \
  -e BCONNECT_CA_CERT_PATH=/certs/ca.pem \
  -e BCONNECT_BASE_URL=https://bms.company.com/bconnect \
  -e BCONNECT_API_KEY=your-service-key \
  ghcr.io/baramundisoftware/bconnect-mcp-gateway:latest
```

Inside the container, the "OS trust store" is the image's own (Alpine's public CAs), not your
host's, so an internal CA always needs `BCONNECT_CA_CERT_PATH`. With Compose, set
`BCONNECT_CA_CERT_PATH` in `.env.gateway` to the file on the host, as an **absolute path in
`/…` form** (e.g. `/etc/ssl/certs/bms-ca.pem`): the compose file mounts it at the same path
inside the container, so a relative or Windows path doesn't work there. See
[INSTALLATION.md → TLS / SSL Configuration](INSTALLATION.md#tls--ssl-configuration) for how to
export the CA.

---

## Server Compatibility

The gateway serves all 13 servers on 26R1 (211 tools). On 25R2 the servers have 166 tools, and
two servers don't work (compliance and universal dynamic groups list no tools there). Each release
lists only the tools whose API routes it has. Because write tools are off in the gateway, its tool
lists contain only the read tools: 130 on 26R1, 100 on 25R2.

| Server | Requires 26R1 |
|--------|--------------|
| bconnect-compliance-mcp | Yes: on a 25R2 bMS, where the compliance API doesn't exist, it offers no tools |
| bconnect-universaldynamicgroups-mcp | Yes: on a 25R2 bMS it offers no tools |
| All others | No (works with 25R2 and 26R1) |

---

## Security Notes

- The gateway container runs as the non-root user `bconnect`.
- No credentials are embedded in the image.
- **Prefer mounted secrets over env vars (audit M2).** The gateway supports the
  Docker/Compose `*_FILE` convention for the service credential — mount the secret
  and point `<VAR>_FILE` at it instead of putting the value in the environment (where
  `docker inspect` would expose it). An explicit env var still wins if both are set.

  The shipped `docker-compose.gateway.yml` doesn't mount any secrets yet. Add them
  with a second compose file, e.g. `docker-compose.secrets.yml`, and start with
  `docker compose -f docker-compose.gateway.yml -f docker-compose.secrets.yml --env-file .env.gateway up -d`.
  Leave the credential itself empty in `.env.gateway`:

  ```yaml
  # docker-compose.secrets.yml (your own file, not shipped)
  services:
    mcp-gateway:
      environment:
        BCONNECT_API_KEY_FILE: /run/secrets/bms_api_key
      secrets:
        - bms_api_key
  secrets:
    bms_api_key:
      file: ./secrets/bms_api_key.txt
  ```

  Supported: `BCONNECT_USERNAME_FILE`, `BCONNECT_PASSWORD_FILE`, `BCONNECT_API_KEY_FILE`.
- See [SECURITY.md → HTTP Gateway](../SECURITY.md#http-gateway-bconnect-mcp-gateway) for the full gateway security model.
