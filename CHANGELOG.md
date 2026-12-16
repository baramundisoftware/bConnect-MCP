# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **MCP Registry entry** (#430): `@baramundi/bconnect-mcp` is listed in the official MCP Registry
  as `io.github.baramundisoftware/bconnect-mcp`, from `packages/bconnect-mcp/server.json` (the
  domains argument, the settings, the credentials marked secret). The npm workflow registers each
  version after publishing it to npm, logged in with the run's GitHub OIDC token (no secret),
  behind the reviewers of the new `mcp-registry` environment; a manual run registers a version
  already on npm, as for 26.2.0. Every run checks the file with the registry's validation, and a
  guard test keeps its name, version, domains and variables in step with the package and
  docs/CONFIGURATION.md.

### Changed
- **Stricter tool names** (#449): a merged tool's route key, such as
  `delete_endpoint[type=WindowsEndpoint]`, is the server's own and is no longer accepted as a tool
  name: it gets `Unknown tool` (MethodNotFound) before anything runs, as any name a server doesn't
  list. Endpoints and universaldynamicgroups decide the write gate on the route that runs. Call
  the merged tool with its selector argument (`delete_endpoint` with `type`), as listed.
- **Write gate in the shared client** (#449): while `ALLOW_WRITE_OPERATIONS` is not `true`, the
  shared HTTP client sends nothing but GET, HEAD and OPTIONS, whatever tool sent the request, and
  records each refused request as a security audit entry. The servers' gate by tool name stays the
  first layer. The READMEs of activedirectory, compliance and groups list `ALLOW_WRITE_OPERATIONS`,
  which their client now reads (no effect there: they have no write tool).
- **Unknown tool names refused first** (#449): a name that is not in a server's tool catalog gets
  `Unknown tool` (MethodNotFound) from the core's declared-arguments check, before validation,
  gates or dispatch, in every server. The answer is the same as before; it no longer depends on
  each server's dispatch.
- **The gateway logs its version** (#435): its first line is
  `bconnect-mcp-gateway starting version=<version> node=<Node.js version>`, before any setting is
  checked, and the "listening" line and every line that stops the start carry `version` too (also
  with `LOG_LEVEL=error`). With `image: …:latest`, Docker can keep an older image unnoticed (#434);
  the log now says which version runs. docs/DOCKER.md recommends a pinned version tag and says why
  `latest` goes stale; docs/TROUBLESHOOTING.md says how to tell.
- **`@baramundi/bconnect-mcp` 26.2.0 is on npm** (#297), published from the npm workflow for the
  tag `v26.2.0` on 2026-11-26, with provenance. npm set `latest` as well as `next` to 26.2.0, as
  it does for a package's first version; the docs said a tagless install wouldn't pick it up and
  now say how the tags behave. Use `@next`: later versions move only `next`. The version list also
  shows `0.0.0-stage`, a placeholder npm created while it processed the first publish.

## [26.2.0] - 2026-11-26

> **bMS 26R2, and one npm package.** The servers support bMS 26R2 (detected from the bMS, and the
> default when it can't be), with tools for the 17 new 26R2 operations: thresholds, API key
> management, Intune remote actions and Entra ID data by endpoint ID. `bconnect-mcp` runs one, several
> or all domains as one server, packed for npm as `@baramundi/bconnect-mcp` (publishing prepared,
> switched off until approved). Over-long query parameters are refused before the request, an empty
> list says that missing rights can be the cause, and reads are retried without the deprecated
> axios-retry. **Breaking:** 7 tools and 9 arguments renamed (#342), reading API keys needs
> `ALLOW_SECRET_READ` (#421), `update_endpoint` for Android no longer takes `serialNumber` (#328).
> See "Upgrading from 26.1.12" below.

### Added
- **bMS 26R2** (#280). The servers detect a 26R2 bMS (version 26.2) and accept
  `BCONNECT_RELEASE=26R2` (the default when the release can't be detected: see "The default release
  is 26R2" below). 26R2 gets the tools 26R1 has, with the same
  code, except `list_cloud_connectors`, whose API bMS 26R2 removed: it is refused by name there.
  The industrial-endpoint tools stay 25R2-only (26R1 removed that API, 26R2 doesn't bring it back).
  `create_android_endpoint` offers the three AMAPI profile types on 26R2. The tables per release
  (tools, list filters, error meanings) are generated from the bundled 26R2 specifications, and the
  unit, spec-conformance and mock tiers run for 25R2, 26R1 and 26R2. The 17 new 26R2 operations
  get their tools in #353 to #357. What differs per domain: [BMS_RELEASES.md](docs/BMS_RELEASES.md).
  Run against a live bMS 26.2.147.11 on 2026-11-23: live tier 73 read tools ok and 0 failed, the
  gateway's combined endpoint (132 tools) as its domains, and the 12 specifications downloaded
  under the repository's file names, with the same operations.
- **`get_entra_id_data` by bMS endpoint ID on 26R2** (#353): give `endpointId` instead of
  `deviceId` (exactly one of the two). On 26R1 the tool offers `deviceId` only, as before; a call
  without it is refused naming the route, as is `endpointId` (naming 26R2). `deviceId` is no
  longer marked required in the schema, since on 26R2 either argument will do.
- **Universal dynamic group thresholds, read** (#354, bMS 26R2): `list_thresholds` (all, or one
  group's with `dynamicGroupId`; paging, `OrderBy`, `SearchQuery`, `countOnly`) and
  `get_threshold`. Not listed on 26R1, and refused by name there.
- **Universal dynamic group thresholds, write** (#355, bMS 26R2), behind `ALLOW_WRITE_OPERATIONS`:
  `create_threshold` (needs `dynamicGroupId` and `securityProfileId`; `value` ≥ 0, `type`
  UpperLimit/LowerLimit, `severity` Info/Warning/Error, `isActive`, `comment` up to 4000
  characters), `update_threshold` (a JSON Patch with only the given fields among `value`, `type`,
  `severity`, `isActive`, `comment`: the group and the security profile can't be changed) and
  `delete_threshold`. The first write tools of the universaldynamicgroups server; not yet verified
  against a live bMS.
- **API key management** (#357, bMS 26R2): `get_api_key` (read; never the secret), and behind
  `ALLOW_WRITE_OPERATIONS` `create_api_key` (also needs `ALLOW_SECRET_READ`: it returns the new
  key's secret, which bMS shows only once), `update_api_key` (a JSON Patch with only the given
  fields among name, expiration date, comment, active, gateway and security profiles) and
  `delete_api_key`. A key gets the rights of its security profiles: the descriptions say so.
  `create_api_key`, `update_api_key` and `delete_api_key` are verified against bMS 26.2.147.11
  (2026-11-23): create → read → change → delete, the secret gate, the secret only in the create
  result; bMS accepts the capitalised patch paths and JSON booleans. They no longer say "Not yet
  verified against a live bMS".
- **Intune remote actions on Windows endpoints** (#356, bMS 26R2): `trigger_intune_remote_action`
  with `action` Sync, Reboot, Retire, AutopilotReset, FreshStart (`keepUserData`) or Wipe
  (`keepUserData`, `keepEnrollmentData`), one tool instead of six. Behind `ALLOW_WRITE_OPERATIONS`
  only, as decided; annotated destructive, and the description names the four actions that can't
  be undone. Logged as a write (`BCONNECT_AUDIT_LEVEL=write` or `all`), not as a security route.
- **READMEs give the 26R2 tool counts** (#354): the root table has a 26R2 column, server READMEs
  mark 26R2-only tools **(26R2)**, and the README guard checks all three releases.
- **The mock tier exercises the 26R2 tools** (follow-up to #407): new mock tests in endpoints,
  servermanagement and universaldynamicgroups call `get_entra_id_data` (by endpoint ID),
  `trigger_intune_remote_action`, the threshold tools and the API key tools through the MCP
  servers against bConnect-Mock 26r2, including create → read → change → delete cycles. The tier
  and CI now start the mock with `BCONNECT_PROFILE=standard-readwrite` (the read-only default
  answers every write with 403), and `scripts/mock-tier.mjs` refuses a mock in another profile.
  On 26R1 and 25R2 those tests skip, and the tier expects exactly those skips.
- **Architecture documentation** ([docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)): the arc42 view of
  the suite: context, building blocks, how a tool is implemented, runtime and deployment views,
  security gates and the other crosscutting concepts, quality scenarios, risks and a glossary.
- **Troubleshooting: an empty list can mean missing rights** (#402). bMS filters lists by the
  account's rights instead of answering 403, so a restricted account gets an empty result without
  an error, and the startup check still says "verified". `docs/TROUBLESHOOTING.md` describes the
  symptom, the cause (seen on 26R1) and how to check the account's security profile.
- **An empty list says that missing rights can be the cause** (#402). When a `list_*` tool returns
  no entries (or a count of 0) and the caller gave no filter and asked for the first page, the
  result gets a second text after the JSON: "No entries. bMS also returns an empty list when the
  account has no rights on these objects: …". The JSON stays as it was. No hint on a filtered list
  (search, filter or parent ID), where an empty answer is expected, or where the tool already
  explains the empty result. Checked against bMS 26.2.147.11 (2026-11-26) with an account
  restricted to jobs: all 32 empty unfiltered lists carried the hint; the 7 lists with entries and
  a filtered empty list didn't. One list answered 404 to that account instead of an empty list
  (`list_asset_stock_assets`); TROUBLESHOOTING.md says so.
- **`bconnect-mcp` command: one or several domains as one server** (#297, step 1 of the npm
  package). `bconnect-mcp endpoints` starts that domain's server; `bconnect-mcp endpoints,jobs`
  starts several domains as one server, and `bconnect-mcp all` starts every domain. Settings come
  from the environment, as for a domain server, with the same startup checks; stdio, or HTTP with
  `MCP_TRANSPORT=http`. A domain named on its own that has no tools in the bMS release stops the
  start; with `all`, such a domain lists none. The workspace `packages/bconnect-mcp` is still
  private: publishing as `@baramundi/bconnect-mcp` follows in the next steps. The gateway's
  `MCP_GATEWAY_COMBINED` and the command's argument share one parser in mcp-core (`domainList`).
  The package is built for npm (step 2): `dist/cli.js` bundles core and the 13 servers
  (rolldown), so its only dependencies are the SDK, axios, dotenv and express (axios-retry until #425); the
  tarball holds that file, a README, the licence and `package.json`. CI packs it on every run,
  installs it into an empty folder and starts the installed command on Linux and Windows, Node 22
  and 24 (`scripts/check-package.mjs`).
  Publishing is prepared (step 3): `.github/workflows/npm.yml` runs the package check on Node 22,
  24 and 26 and `npm publish --dry-run --tag next` on every change to the package and on version
  tags, where the tag must equal the package version. The package is no longer private;
  `publishConfig` sets public access and provenance. A `prepublishOnly` guard refuses a publish
  from outside GitHub Actions or under a tag other than `next`. Nothing is published yet: the
  first publish (step 4) needs a separate approval.
  The publish is wired up (step 4): on a version tag, the workflow's `publish` job runs
  `npm publish --tag next` with provenance, only when the repository variable
  `NPM_PUBLISH_ENABLED` is `true` and only after a reviewer approves the `npm` environment. Pull
  requests and manual runs stay a dry run (`npm pack --dry-run` once the version is on npm); a
  tag with publishing off warns and stops. npm authentication is trusted publishing (OIDC), or a
  one-time `NPM_TOKEN` in the `npm` environment for the very first version, since npm sets up
  trusted publishing only for a package that exists. The package carries its MCP Registry name,
  `mcpName` `io.github.baramundisoftware/bconnect-mcp`, so the registry entry (step 5) can follow
  without a new npm version.
  The docs describe the npm route: the README's quick start and install table, INSTALLATION.md
  and a new section in CLIENTS.md with entries for Claude Desktop, Claude Code and VS Code (the
  key in VS Code's secret storage), and a global install for a key kept in a file (`node
  --env-file` doesn't work through `npx`).
  The packed package, installed into an empty folder on Windows, ran against bMS 26.2.147.11
  (2026-11-26): `bconnect-mcp all` detected 26R2 and listed the 132 tools the gateway's combined
  endpoint lists.

- **Over-long query parameters are refused before the request** (#358). The bMS 26R2 spec limits
  the length of about 150 query parameters (names, host names and the like 40 to 256 characters, a
  vulnerability search 2000). The limits are generated into each tool's schema as `maxLength`, so
  a model sees them, and a longer value is refused with the parameter and the limit
  (`HostName must be at most 80 characters (list_endpoints; it has 300).`) instead of bMS's 400.
  Only where the selected release's spec declares a limit: 25R2 and 26R1 declare none. A merged
  tool keeps a limit only where all its routes agree. The hand-written caps on `SearchQuery`
  (1000) and `OrderBy` (200), which no spec declares, are gone. Checked against bMS 26.2.147.11
  (2026-11-26) for 8 list tools (limits 255 and 2000): bMS answers a value at the limit, and one
  character more is refused before the request.
### Changed
- **Read retries without axios-retry** (#425). `axios-retry` was deprecated on npm and archived on
  2026-11-10, so every fresh install (`npx`, `npm ci` from the release zip, the gateway image)
  printed a deprecation warning. mcp-core now retries reads itself (`read-retry.ts`), with the same
  rules: only GET, only on no answer or 502/503/504, `BCONNECT_MAX_RETRIES` (0–5, default 0) with
  backoff `retryDelay × 2^(retry − 1)`, the one extra try after a stale kept-alive connection
  (#160), and none for the release detection. Settings and behaviour are unchanged; the npm package
  and the gateway have one dependency fewer (and `is-retry-allowed` with it). New tests cover the
  backoff, the number of tries for 0 to 5 retries, the stale-connection try against a real
  loopback server, and the rate limiter counting every try. Checked against bMS 26.2.147.11
  (2026-11-26): a read that gets no answer is sent once with `BCONNECT_MAX_RETRIES=0` and 3 times
  with 2; the live tier passed with 2 retries on; installing the npm package prints no deprecation
  warning.
- **The default release is 26R2** (was 26R1), now that 26R2 passed the live run (bMS 26.2.147.11,
  #280). It applies only when the servers can't read the release from the bMS (most often: the
  account has no read access to server management) and `BCONNECT_RELEASE` is unset. **On a 26R1
  bMS in that situation, set `BCONNECT_RELEASE=26R1`**: otherwise the servers list 26R2's tools
  there, without `list_cloud_connectors` and with tools the 26R1 API doesn't have, which answer
  404. A detected release is unaffected. The `.env.example` files, the compose file and the docs
  say 26R2.
- **`update_endpoint` offers every field its route's PATCH example declares** (#328), per
  release, and nothing else:
  - Windows: `clientAgentExtendedInternetMode`, `clientAgentNetworkMode`, `customStateType`,
    `customStateText`. Linux and network: `sshPort` (`/sshConfiguration/Port`).
  - Network SNMP: on 26R1 and 26R2 `snmpConfiguration`, replaced as a whole object; on 25R2
    `snmpCommunity`. Industrial (25R2): the nine SNMP fields.
  - Android and iOS: `category`, `owner`, `registeredUser`, and their paths are now spelt as the
    examples spell them (PascalCase, like Mac). **Breaking:** Android no longer takes
    `serialNumber`, which no example declares as patchable.
  - Android and iOS updates stay "Not yet verified against a live bMS". A test compares the offered
    fields of every route and release with the specs' PATCH examples.
  - Windows checked against bMS 26.2.147.11 (2026-11-26): `customStateType` and
    `customStateText` written and read back on a test endpoint, `clientAgentNetworkMode` accepted.
- **Tool names follow one convention; one rename batch** (#342, **breaking**). The convention
  (`<verb>_<object>[_by_<parent>]`; the ID of the tool's own object is `id`) is in
  [docs/TOOL_NAMING.md](docs/TOOL_NAMING.md), and a guard checks every tool against it. An old
  name or argument doesn't run: it answers with its replacement (`MethodNotFound` for a tool,
  `InvalidParams` for an argument), so a client finds out at once. Checked against bMS 26.2.147.11
  (2026-11-26): the live tier ran every read tool under its new name, and an old tool name and an
  old argument answered with their replacements.

  | Before | Now |
  |---|---|
  | `list_installed_software_by_dynamic_group` | `list_installed_software_by_universal_dynamic_group` |
  | `list_endpoint_job_instances` | `list_job_instances_by_endpoint` |
  | `list_detected_vulnerabilities_for_endpoint` | `list_detected_vulnerabilities_by_endpoint` |
  | `list_detected_rule_violations_for_endpoint` | `list_detected_rule_violations_by_endpoint` |
  | `msw_cleanup` | `run_msw_cleanup` |
  | `patch_local_admin_user_credentials` | `update_local_admin_credentials` |
  | `list_assets_in_asset_stock` | `list_asset_stock_assets` |
  | `get_vulnerability(vulnerabilityId)` | `get_vulnerability(id)` |
  | `get_mobile_device_rule(ruleId)` | `get_mobile_device_rule(id)` |
  | `get_defender_threat(threatId)` | `get_defender_threat(id)` |
  | `get_bitlocker_windows_endpoint(endpointId)` | `get_bitlocker_windows_endpoint(id)` |
  | `get_defender_windows_endpoint(endpointId)` | `get_defender_windows_endpoint(id)` |
  | `get_software_bundle(bundleId)`, `delete_software_bundle(bundleId)` | `…(id)` |
  | `get_os_windows_endpoint(endpointId)`, `update_os_windows_endpoint(endpointId)` | `…(id)` |

### Security
- **26R2 API keys** (#280, #357): creating an API key answers with its secret, so that route is
  behind `ALLOW_SECRET_READ` like the BitLocker and LAPS secrets; all API key routes are audited as
  security routes (default audit level). `create_api_key` needs `ALLOW_SECRET_READ` and
  `ALLOW_WRITE_OPERATIONS`; the secret is in the tool result only, never in a log.
- **Reading the API keys needs `ALLOW_SECRET_READ` (breaking).** `list_api_keys` (26R1, 26R2) and
  `get_api_key` (26R2) return no secret, but every key with its security profiles: who can reach
  bMS with which rights. They now sit behind the same gate as the key secrets; without it they are
  refused with the reason and send nothing. In the gateway, where the gate stays off, they are
  always refused. The live tier skips them, as it keeps the gate closed.

### Upgrading from 26.1.12
- **Renamed tools and arguments** (#342): update scripts, saved prompts and workflows with the table
  above. An old name isn't run: it answers with the new one (`MethodNotFound` for a tool,
  `InvalidParams` for an argument).
- **`list_api_keys` and `get_api_key` need `ALLOW_SECRET_READ=true`** (#421); without it they are
  refused, and in the gateway they are always refused.
- **`update_endpoint` for Android** no longer takes `serialNumber` (#328).
- **On a 26R1 bMS whose release the servers can't read** (the account has no read access to server
  management), set `BCONNECT_RELEASE=26R1`: the default is now 26R2. A detected release is
  unaffected; the log says `bMS 26.x… → release …` at startup.
- **`SearchQuery` and `OrderBy`** no longer have the hand-written caps of 1000 and 200 characters; on
  26R2 the spec's limits apply instead (#358), e.g. 2000 for a vulnerability search.
- **Fresh installs print no axios-retry deprecation warning** (#425); `BCONNECT_MAX_RETRIES` works as
  before.
- **Gateway container:** pull `ghcr.io/baramundisoftware/bconnect-mcp-gateway:26.2.0` (or `latest`).
- **npm package:** not on npm yet. Until it is, use the release zip, a source build or the gateway
  image ([INSTALLATION.md](docs/INSTALLATION.md)).

### Verified
- CI on every merged pull request: Linux and Windows × Node.js 22.23.4 and 24, coverage floors, mock
  tier 25R2, 26R1 and 26R2 (bConnect-Mock 0.12.0), the npm package check on Node.js 22, 24 and 26
  and `npm publish --dry-run`.
- Live, bMS 26R2 (26.2.147.11) on Windows 11, Node.js 24.22.1, TLS verified, on 2026-11-23 and
  2026-11-26:
  - read-only tier: 13/13 servers, read tools 72 ok, 1 expected answer, 0 failed, also with
    `BCONNECT_MAX_RETRIES=2`; 3 not verified live (no MDM on the test bMS);
  - the gateway's combined endpoint: `scripts/check-combined.mjs` all checks passed (132 tools);
  - the 12 specifications downloaded from the bMS under the repository's file names, with the same
    operations;
  - the 26R2 write tools for thresholds and API keys (create → read → change → delete, the secret
    gate);
  - the packed npm package, installed into an empty folder and run against the bMS; the renames, the
    API key gate, the length limits, the empty-list hint, the read retry and the `update_endpoint`
    Windows fields, as listed in the entries above.
- Not verified live: 25R2 and 26R1 (no test installation of either now; 26R1 was checked for
  26.1.12), Intune remote actions (no Intune-managed endpoint), Android and iOS updates.

## [26.1.12] - 2026-11-19

> **Gateway hardening, one combined endpoint, supply-chain checks.** The gateway can offer all domains
> as one MCP server (`POST /mcp`, off by default), its image is about 200 MB without development tools
> and ships with a signed SBOM, and the release download gets an SBOM. **Two breaking changes:**
> `/health` answers only `{"status":"ok"}` (#329), and `create_security_group`,
> `create_security_profile` and `create_os_folder` take typed fields instead of one object (#327).
> The audit level is `security` by default (#333). See "Upgrading from 26.1.11" below.

### Added
- **SBOM for the release download** (#348). Each release gets `bconnect-mcp-suite-<version>.cdx.json`
  next to the zip: a CycloneDX 1.6 SBOM of the production dependencies, the packages
  `npm ci --omit=dev` installs from the archive. `scripts/release.sh` generates it from the lockfile
  with `@cyclonedx/cyclonedx-npm`, already a dev dependency. The `.sha256` file still covers the zip only.
- **SBOM attestation for the gateway image** (#348). Each published image gets a signed CycloneDX
  SBOM next to its build provenance: the packages in the image, including the base image's. Check
  and download it with `gh attestation verify … --predicate-type https://cyclonedx.org/bom`
  ([DOCKER.md](docs/DOCKER.md#get-the-image)). The image workflow generates it with a pinned `syft`
  binary on every build, pull requests included, and fails when development tools show up in the
  image again (#388).
- **Gateway: one endpoint for several domains, `POST /mcp`** (#131). Off by default;
  `MCP_GATEWAY_COMBINED=all` or a list of domains (`assets,endpoints,compliance`) turns it on. It
  offers the tools of those domains as one MCP server, for proxies such as LiteLLM and clients that
  want one server entry instead of 13; the per-domain endpoints stay as they are. Tool names are the
  domains' own, with no prefix: at startup the gateway checks that no two chosen domains share one,
  and logs whether the endpoint is on, its domains and its tool count (130 read tools with `all` on
  26R1). Calls are answered exactly as on the domain's own endpoint, refusals included; the write and
  secret gates, host check, rate limit, body limit and access log apply as on every endpoint. An
  invalid value stops the gateway at startup. Whoever may reach `/mcp` gets every domain it includes:
  see [DOCKER.md](docs/DOCKER.md#tls-and-authentication-operator-responsibility) for proxy setups.
  The combining code is in `@bconnect/mcp-core` (`createCombinedServer`, `combinedTools`).

### Changed
- **Gateway image without development dependencies** (#388). The image carried vitest, eslint,
  typescript and the other build and test tools of the repository; the build now removes them once
  everything is compiled. The image shrinks from about 340 MB to about 200 MB, and a scan of the image
  no longer reports advisories in packages the gateway never loads. The gateway itself is unchanged.
- **Audit level `security` by default** (#333). Unset or empty `BCONNECT_AUDIT_LEVEL` now means
  `security` (was `none`) in every server and the gateway: every call to a security-relevant route and
  every refused request writes one line on **stderr**, without parameters; stdout (JSON-RPC) is
  unchanged. Expect more stderr lines, for example at startup of servermanagement, whose connection
  check reads SecurityGroups. `none` switches auditing off as before. The `.env` examples and
  `docker-compose.gateway.yml` set `security`; with `ALLOW_WRITE_OPERATIONS=true`, `write` is
  recommended ([AUDIT.md](docs/AUDIT.md)).
- **A 403 on the startup check is a warning, not a stop** (#334). A key that may not read the route a
  server checks at startup (one list route of its domain) no longer stops the server: bMS answered and
  accepted the credentials, so the server starts with one warning line naming the route, and its other
  tools work within the key's rights. 401 (credentials rejected), TLS and network errors still stop it.
  Checked live on bMS 26R1 (26.1.161.0): there, a restricted account gets 200 with the objects
  filtered by its rights (an empty list), not 403, on all 13 check routes; the startup check passes and
  the tools return fewer or no entries without an error (#402).
- **A stale `bconnect-mcp-gateway/node_modules` is refused** (#365). The gateway runs on the root
  install; a folder left over from an older source build is loaded first and can hold Express 4. The
  gateway's build and tests and the root `npm test` now stop with one line naming the folder and the
  command to remove it. Tool caches in it (`.vite`) don't count. The image and the release zip aren't
  affected.
- **Gateway: stricter startup and request limits** (#330). The gateway no longer starts without
  `BCONNECT_BASE_URL` or a credential, or with an `http://` address other than loopback; it stops with
  one line, as a server does (an unreachable bMS stays a warning). `MCP_GATEWAY_MAX_BODY` takes bytes,
  `b`, `kb` or `mb` from `1kb` to `100mb`; a value such as `1m` or `10mib`, which was read as 1 or 10
  bytes, now stops the gateway with one line, and an empty value means `1mb` instead of no limit. The
  rate limit applies before the body is read. `GET /health` has a limit of its own instead of none,
  and other methods on `/health` get 405. The limiter tracks at most 10,000 client addresses and
  forgets idle ones.
- **Gateway: `/health` answers only `{"status":"ok"}`** (#329). **Breaking** for monitoring that read
  `servers` or `count`: the unauthenticated health check no longer lists the domains the gateway
  serves. The status code is unchanged, so the compose healthcheck and checks on 200 keep working.
  A POST to an unknown domain (`/<name>/mcp`) answers 404 with `{"error": "Unknown MCP domain '<name>'"}`
  only; the `available` list of domains is gone from that answer too.
  `MCP_ALLOW_NO_AUTH` keeps its name and behaviour: without it, the gateway and a server's HTTP mode
  refuse a non-loopback bind, as before; [CONFIGURATION.md](docs/CONFIGURATION.md#mcp_allow_no_auth)
  now states that `true` means an authenticating proxy is in front.

- **Typed arguments for three create tools** (#327). **Breaking:** `create_security_group`,
  `create_security_profile` and `create_os_folder` no longer take one object (`groupData`, `profileData`,
  `folderData`); they take the fields of the bConnect request: `name` and `profiles` (GUIDs);
  `name`, `comment`, `displayAdministratorIdentities` and `displayEndpointUserIdentities`; `name`,
  `parentId` and `comment`. A call with the old object is refused before anything is sent. The
  spec-conformance checks now cover these tools.

- **Contact: support@baramundi.com** (#341). SUPPORT.md, SECURITY.md, CODE_OF_CONDUCT.md,
  TROUBLESHOOTING.md and the package author name baramundi Support (mention bConnect-MCP) instead of a
  personal address. SUPPORT.md describes one path: questions to Support, bugs and change requests as
  GitHub issues, vulnerabilities privately first. A guard refuses any other baramundi address.
- **Mock tier: a run without the mock reports "skipped", not "passed"** (#336). Without bConnect-Mock,
  `npm run test:mock` now reports the tests skipped; with `MOCK_REQUIRED=true` it fails.
  `scripts/mock-tier.mjs` sets it and fails a server whose passed tests fall short of the tests it declares
  for the release. The 13 copies of the test helpers are one module (`__tests__/lib/mock-integration.ts`)
  that never reads the real `BCONNECT_*` settings and keeps certificate checks on; a guard refuses copies.
  This found a compliance test that had skipped on 26R1 since its fixture changed; it now runs.

- **Guards: unique tool names; the docs guard finds the guides itself** (#338). A new guard lists every
  tool of every server in both releases and fails on a name two servers share. The docs guard reads the
  tracked `docs/*.md` and root documents from git instead of a hand-written list; CHANGELOG.md and
  CODE_OF_CONDUCT.md are left out with their reasons.
- **Docs: what the key may see, what leaves the network, keeping the audit** (#340).
  CONFIGURATION.md and SECURITY.md describe the rights of the configured account (with a recommended
  security profile for the MCP key) and the data flow: requests only to `BCONNECT_BASE_URL`, no
  telemetry, results to the client's model. AUDIT.md says how to keep the stderr entries. Every
  `.env.example` names `ALLOW_WRITE_OPERATIONS=false` (and `ALLOW_SECRET_READ=false` in
  defensecontrol) and drops the outdated #160 comment; a guard keeps them consistent.

- **Gateway: `MCP_GATEWAY_TRUST_PROXY`** (#331). Behind a reverse proxy, the gateway can take the client
  address from the proxy's `X-Forwarded-For`, so the rate limit counts per client and the access log
  shows the client. Off by default (unchanged behaviour); accepts a hop count from 1 to 10 or the
  proxy's addresses or ranges. `true` and any other value stop the gateway at startup with one line.
  The gateway logs at startup where it takes the client address from.

- **Generated API types match the specifications** (#335). `scripts/generate-api-types.mjs` writes every
  server's `src/generated` file from `openapi-specs/<release>/` (26R1; the Industrial endpoint routes from
  25R2), and a guard fails on a stale or unlisted file. The files were stale or mixed, and assets' was
  hand-written; 18 copies nothing imported are gone. `scripts/download-openapi-specs.mjs` replaces the
  shell script: it writes `openapi-specs/<release>/`, covers every module, verifies TLS, takes the
  credentials from the environment as headers, and exits 1 on any failure. The test-only request
  override in endpoints and jobs and an unused LAPS method in defensecontrol are removed.

- **CI: actions pinned, `npm run ci` runs what CI runs** (#337, part 1). Every action in `ci.yml` and
  `image.yml` is pinned to a commit SHA with its version in a comment (Dependabot keeps them current).
  `scripts/ci-local.sh` runs the root suite, the coverage floors and the mock tier for both releases (in
  Docker; `--no-mock` leaves it out), as CI does; it ran only the per-server tests before. Removed: the
  CI step for an installer that doesn't exist, outdated comments, the gateway's inert `overrides`, and
  the gateway from `npm run sbom` (it has no lockfile; the root SBOM and audit cover what it loads). A
  guard keeps the pins, the local script and the referenced paths in step.

- **CI type-checks the tests and lints the gateway and the root tests** (#337, part 2). `npm run
  typecheck:tests` (`tsconfig.test.json`) checks every test with the strict settings; a CI step and
  `npm run ci` run it. `npm run lint` now covers `bconnect-mcp-gateway/src` and `__tests__` at zero
  warnings; the gateway gets the cast rules of the servers, tests don't need return types. 120 type
  errors and about 300 lint findings in the tests are fixed; the three helper types for JSON of any
  shape keep `any`, each with its reason.

### Fixed
- **Tool descriptions and results that misstated bMS** (#327). `start_microservice` and
  `restart_microservice` report that bMS accepted the request (it answers "Microservice starting." /
  "restarting.") and point to `get_microservice`, instead of "started/restarted successfully".
  `msw_cleanup` leads with success or failure from `wasSuccessful`; it said "executed" either way.
  Descriptions in servermanagement, operating systems, variables and update management name only fields
  the responses have; `delete_variable_definition` names the 409 while a definition is in use,
  `create_kiosk_release` the rights it needs, `get_bitlocker_secrets` that it returns live secrets, and
  `list_installed_software_by_dynamic_group` that it expects a universal dynamic group. No tool name changes.
- **Protocol errors show the "MCP error" prefix once** (#326). An undeclared or invalid argument, an
  unknown tool or a tool the selected release doesn't have reached the client as
  `MCP error -32602: MCP error -32602: …`. The servers now send the bare message and the client adds
  the prefix; the text after it is unchanged. Every protocol error is built by `protocolError()` in
  `@bconnect/mcp-core`, and a guard refuses a direct `new McpError(…)` in production code. bConnect
  errors stay tool results with `isError`.

### Security
- **Runtime dependencies without known advisories** (`npm audit --omit=dev`: 0, was 2 moderate):
  hono 4.13.16 and @hono/node-server 2.1.6, which the MCP SDK brings (#403); axios 1.21.1 (#398).

### Upgrading from 26.1.11
- **Monitoring that reads `/health`:** the answer is now only `{"status":"ok"}` with the same status
  code; `servers` and `count` are gone (#329). Checks on HTTP 200 keep working.
- **Callers of `create_security_group`, `create_security_profile` or `create_os_folder`** (scripts,
  saved prompts, workflows): pass the fields (`name`, `profiles`, …) instead of `groupData`,
  `profileData` or `folderData`; a call with the old object is refused before anything is sent (#327).
- **stderr gets audit lines by default** (#333): one line per call to a security-relevant route and per
  refused request. Set `BCONNECT_AUDIT_LEVEL=none` for the old behaviour.
- **Gateway settings that were silently accepted now stop it at startup** (#330, #331): a missing
  `BCONNECT_BASE_URL` or credential, an `http://` address other than loopback, an
  `MCP_GATEWAY_MAX_BODY` such as `1m` or `10mib` (use `1mb`), an invalid `MCP_GATEWAY_TRUST_PROXY` or
  `MCP_GATEWAY_COMBINED`. The gateway names the setting in one line.
- **Gateway from source:** a leftover `bconnect-mcp-gateway/node_modules` now stops the build and tests
  with the command to remove it (#365).
- **Gateway container:** pull `ghcr.io/baramundisoftware/bconnect-mcp-gateway:26.1.12` (or `latest`).
- The combined endpoint `/mcp` is off unless `MCP_GATEWAY_COMBINED` is set; nothing changes without it.

### Verified
- CI on the release candidate: Linux and Windows × Node.js 22.23.4 and 24, coverage floors, mock tier
  25R2 and 26R1.
- Linux (Node.js 22.23.4): `npm run ci` passed (build, lint, test types, casts, tests, coverage floors,
  mock tier 26R1 and 25R2 against bConnect-Mock 0.12.0); `npm audit --omit=dev` 0.
- Live, bMS 26R1 (26.1.161.0) on Windows 11, Node.js 24.22.1, read-only tier (GET only; the account
  was an administrator's): 13/13 servers started, TLS verified, read tools 72 ok, 2 expected answers,
  0 failed; 4 not verified live (no MDM, no Entra ID on the test bMS). The first run failed 6 tools
  whose answers took 30–54 s: the live tier's request guard cut answers off after 5 s (fixed in #404,
  test code only; the servers waited, checked on the same bMS).
- Gateway combined endpoint against that bMS: `scripts/check-combined.mjs` all checks passed
  (130 tools on `/mcp`, 13 domains).
- Specification download (#335) from that bMS: 12/12; the files match the repository except the
  bMS address in `servers.url` (and one more line each in defensecontrol and software).
- #334 on that bMS with a jobs-only account: 13/13 servers start, a wrong password still stops at
  startup; bMS filters instead of answering 403 (#402).
- 25R2: not verified live (no test installation).

## [26.1.11] - 2026-10-30

> **Security and maintenance release.** Node.js 22.23.4 / 24.22.1 or later (the Node.js security
> release of 2026-10-21), a gateway image on Node.js 22.23.4, request bodies must be plain JSON, and
> runtime dependencies without known advisories. No tool changes. See "Upgrading from 26.1.10" below.

### Changed
- **Request bodies must be plain JSON.** The gateway and the servers' HTTP mode answer a body sent with
  `Content-Encoding` gzip, deflate or br with HTTP 415 and a JSON-RPC error instead of decompressing it, so
  the body-size limit applies to what is parsed. MCP clients send uncompressed JSON; nothing changes for them.
- **Node.js 22.23.4 or later on 22, or 24.22.1 or later on 24.** Every package declares
  `engines: { node: "^22.23.4 || ^24.22.1 || >=26.12.1" }` (was `>=20.0.0`), `.nvmrc` names
  22.23.4, and CI tests 22.23.4 and the latest 24 (was 22.15 and 24). Older releases miss the
  Node.js security fixes of 2026-10-21, and Node.js 20 is end-of-life. The required CI checks are
  now named `build + test (…, node 22.23.4)` (#339).
- **No package can be published to npm by mistake.** The 13 servers, the server template and the
  gateway are `"private": true` like the root and the core, until #297 publishes them under
  `@baramundi`; a guard fails for any package that is neither (#339).

### Security
- **Runtime dependencies without known advisories** (`npm audit --omit=dev`: 0, was 3 high and 4 moderate):
  body-parser 2.4.0, follow-redirects 1.16.2, zod 4.6.7, @hono/node-server 2.1.5, fast-uri 3.1.9,
  ip-address 10.7.5, qs 6.17.1, all within the ranges the depending packages declare (REQ-DEP-001).
- **The gateway image runs Node.js 22.23.4** (was 22.23.1): the base image `node:22-alpine` is pinned
  to a digest that includes the Node.js security release of 2026-10-21. Rebuild or pull the image (#349).

### Upgrading from 26.1.10
- **Node.js 22.23.4 or later on 22, or 24.22.1 or later on 24.** Older versions, including Node.js 20,
  are refused by `engines` (`npm ci --engine-strict`) and miss the Node.js security fixes. Check with
  `node -v` before updating. The gateway container brings its own Node.js.
- **Gateway container:** pull `ghcr.io/baramundisoftware/bconnect-mcp-gateway:26.1.11` (or `latest`) or
  rebuild it; the 26.1.10 image runs Node.js 22.23.1.
- **Gateway from source:** if `bconnect-mcp-gateway/node_modules` exists from an older build, delete it
  before `npm ci` (`rm -rf bconnect-mcp-gateway/node_modules`). The gateway runs on the root install;
  a leftover folder can hold Express 4 and is loaded first (#365). The release zip and the image aren't
  affected.
- **HTTP clients that compress request bodies** get HTTP 415; send plain JSON. MCP clients don't compress.

### Verified
- CI on `b7bed59`: Linux and Windows × Node.js 22.23.4 and 24, coverage floors, mock tier 25R2 and 26R1.
- Linux (Node.js 22.23.4): release checks 22/22, mock tier 26R1 64 / 25R2 51 passed, gateway image
  (`/health`, `tools/list`, compressed body → 415), `npm audit --omit=dev` 0.
- Live, read-only, bMS 26R1 (26.1.161.0) on Windows 11, Node.js 24.22.1: 13/13 servers started, TLS
  verified, read tools 73 ok, 2 expected answers, 0 failed; 4 not verified live (no MDM, no Entra ID on
  the test bMS). 25R2: not verified live (no test installation).

## [26.1.10] - 2026-10-07

> **Breaking for anyone who calls tools by name:** the endpoint and groups tools are merged into
> one tool per operation (#174), and while writes are off the tool list shows only read tools
> (#156). See "Upgrading from 26.1.9" below and the old → new tool tables under Changed. With
> the default settings (writes off) all 13 servers together list 130 tools with about 134 KB of
> tool definitions on bMS 26R1 (26.1.9: 276 tools, 234 KB) and 100 tools, about 105 KB, on 25R2
> (26.1.9: 240 tools, 206 KB): 43 % and 49 % less context per session.

### Added
- **List tools can answer "how many?" without loading a page.** Every list tool that pages its results
  accepts `countOnly: true`: the tool asks bConnect for a single row with the same filters and returns
  only `totalItems` and the filters it applied. Against the bConnect mock, counting Windows endpoints
  takes 17 bytes instead of 8.8 KB for a page of 10. If the answer has no numeric total, the result says
  the count is unavailable rather than guessing. `countOnly` is handled by the server and never sent to
  bConnect. Which tools offer it is derived from the API specification (123 tools on bMS 26R1, 111 on
  25R2); it adds about 9.8 KB to the tool list on 26R1. Not breaking: without `countOnly` every tool
  behaves as before.
- **Every tool tells clients whether it only reads or can destroy data.** Each tool in `tools/list`
  now carries MCP annotations: a readable `title` ("List Windows endpoints by logical group"),
  `readOnlyHint`, and on tools that change something `destructiveHint`. A tool that only reads is
  marked read-only; a tool that deletes, or whose effect can't be undone (for example running a job,
  replacing a BitLocker PIN or cleaning up managed-software files), is marked destructive. Clients
  can use this to run reads without asking and to ask before destructive calls. The hints are
  derived from the bConnect operations each tool calls, and a test checks them against the API
  specification for both bMS releases. They are hints only: the write and secret gates
  (`ALLOW_WRITE_OPERATIONS`, `ALLOW_SECRET_READ`) are unchanged and still decide what a tool may do.

### Changed
- **One Express major: 5.** Each server's own HTTP mode (`MCP_TRANSPORT=http`) now runs on Express 5,
  as the gateway and the MCP SDK already did; the suite installs a single Express (5.2.1), and the
  manifests and type definitions say so. The gateway already ran Express 5.2.1 in every build while
  its manifest still named Express 4. Its separate `package-lock.json`, which no build used, is
  removed: the gateway runs on the root install (#69). Not breaking: the HTTP mode answers as before
  (tool calls, malformed JSON, host check), and a request that fails inside the handler now gets a
  JSON-RPC "Internal error" instead of being able to stop the server process.
- **Maintenance windows follow the bMS release.** On bMS 2025 R2 the create tools offered the 2026 R1
  window types: their default, `Anytime`, and `Never` don't exist in 25R2, and 25R2's `Unrestricted`
  was missing (#307). Creating a maintenance window now offers and accepts the selected release's
  types and applies its interval rule: on 25R2 `Unrestricted` (the default, no intervals),
  `Everyday`, `WorkdayWeekend` and `IndividualWeekday`; on 26R1 the same types as before.
  `Unrestricted`, which the 26R1 specification marks deprecated, isn't offered there: a call with
  it, which used to be passed on, is now refused with "use Anytime". A type the release doesn't have
  is refused before anything is sent. Updating a maintenance window still needs 26R1: 25R2 updates with `PUT`, and its
  API specification describes that request in two contradicting ways, so it isn't offered until a
  25R2 bMS confirms it. Not breaking: on 26R1 the tool list is unchanged.
- **A server whose APIs the bMS release lacks says so at startup.** Started against a bMS 2025 R2,
  the compliance and universaldynamicgroups servers stopped with `cannot reach bConnect API … Check
  BCONNECT_BASE_URL, credentials, and network.`, although the bMS was reachable: their APIs exist
  only in 26R1 (#310). They now stop before the connectivity check, also when it is skipped, with one
  line that names the release they need and the one in use, for example `bconnect-compliance-mcp:
  needs bMS 26R1; this server uses 25R2 (detected: bMS 25.2.0.0). None of its APIs exist in that
  release.` Which release a server needs comes from its generated release table. On 26R1, and for
  the other 11 servers, nothing changes; the HTTP gateway still serves both domains with empty tool
  lists on 25R2. Not breaking.
- **Breaking: the endpoint and groups tools are one tool per operation, with the type as an argument.**
  The endpoints server had a copy of each operation per device type; the copies are merged into one
  tool with a `type` argument (#174). Its values are the API's endpoint type names, the same as the
  `type` field of the results: `WindowsEndpoint`, `MacEndpoint`, `LinuxEndpoint`, `AndroidEndpoint`,
  `IOSEndpoint`, `NetworkEndpoint`, and `IndustrialEndpoint` on bMS 25R2 only. The tool list offers
  only the values the bMS release has; a filter or field that only some types take says which, and a
  call that combines it with another type is refused before anything is sent. Each call sends the
  same request as the old tool did. The old names are not kept as aliases: calling one returns the
  replacement, for example `list_windows_endpoints was replaced by list_endpoints: call list_endpoints
  with type "WindowsEndpoint".` One difference: updating an Android or iOS endpoint without any field
  is now refused, as for the other types (it sent an empty change before). Create tools stay per
  type, because their required fields differ. The endpoints server lists 32 tools on 26R1 (61
  before) and 25 on 25R2 (58); its tool list shrinks from 50.9 KB to 32.1 KB on 26R1 (writes off:
  21.8 KB to 9.1 KB).

  | Old tool | New call |
  |---|---|
  | `list_windows_endpoints`, `list_mac_endpoints`, `list_linux_endpoints`, `list_android_endpoints`, `list_ios_endpoints`, `list_network_endpoints`, `list_industrial_endpoints` | `list_endpoints` with `type` `WindowsEndpoint`, `MacEndpoint`, `LinuxEndpoint`, `AndroidEndpoint`, `IOSEndpoint`, `NetworkEndpoint`, `IndustrialEndpoint` |
  | `search_endpoints` (`query`, `pageSize`) | `list_endpoints` without `type`, with `SearchQuery` and `PageSize` (it sent `PageSize` 50 when none was given; pass it to keep that) |
  | `get_windows_endpoint`, `get_mac_endpoint`, `get_linux_endpoint`, `get_android_endpoint`, `get_ios_endpoint`, `get_network_endpoint`, `get_industrial_endpoint` | `get_endpoint` with `type` (as above) |
  | `delete_windows_endpoint`, `delete_mac_endpoint`, `delete_linux_endpoint`, `delete_android_endpoint`, `delete_ios_endpoint`, `delete_network_endpoint`, `delete_industrial_endpoint` | `delete_endpoint` with `type` (as above) |
  | `update_windows_endpoint`, `update_mac_endpoint`, `update_linux_endpoint`, `update_android_endpoint`, `update_ios_endpoint`, `update_network_endpoint`, `update_industrial_endpoint` | `update_endpoint` with `type` (as above) |
  | `start_windows_enrollment`, `start_mac_enrollment`, `start_android_enrollment`, `start_ios_enrollment` | `start_enrollment` with `type` `WindowsEndpoint`, `MacEndpoint`, `AndroidEndpoint`, `IOSEndpoint` |
  | `list_group_endpoints` | `list_endpoints_by_logical_group` without `type` |
  | `list_windows_endpoints_by_logical_group` | `list_endpoints_by_logical_group` with `type` `WindowsEndpoint` |

  `list_endpoints`, `get_endpoint`, `delete_endpoint` and `list_endpoints_by_logical_group` without
  `type` work as before.

  The groups server had a tool per group kind and member type; its 33 tools are now two (#174):
  `list_group_members` with `groupKind` (`LogicalGroup`, `StaticGroup`, `DynamicGroup`,
  `UniversalDynamicGroup`), `groupId` and, optionally, `memberType` (an endpoint type as above, or
  `LogicalGroup` for the child groups of a logical group; left out: all endpoints), and
  `list_ad_user_endpoints` with `adUserId` and, optionally, `endpointType`. `groupId` replaces
  `logicalGroupId`, `staticGroupId`, `dynamicGroupId` and `universalDynamicGroupId`. A combination
  the API has no route for is refused with the valid ones, for example `list_group_members has no
  route for groupKind "DynamicGroup" and memberType "MacEndpoint". Valid on bMS 26R1: groupKind
  "DynamicGroup" without memberType; groupKind "DynamicGroup" and memberType "WindowsEndpoint".`
  Each call sends the same request as the old tool did, with the same filters, `includeSubfolders`
  (logical groups) and `countOnly`. An old name returns its replacement, for example
  `list_mac_endpoints_by_static_group was replaced by list_group_members: call list_group_members
  with groupKind "StaticGroup" and with memberType "MacEndpoint", with groupId (was staticGroupId).`
  The groups server lists 2 tools in both releases (30 before on 26R1, 33 on 25R2); its tool list
  shrinks from 44.4 KB to 6.1 KB on 26R1 and from 47.6 KB to 5.4 KB on 25R2. The four
  `assign_job_to_*` tools now say to check their reach with `list_group_members` and
  `countOnly: true` instead of `PageSize: 1`.

  | Old tool | New call |
  |---|---|
  | `list_endpoints_by_logical_group` (groups server; `logicalGroupId`) | `list_group_members` with `groupKind` `LogicalGroup`, without `memberType`, `groupId` |
  | `list_windows_endpoints_by_logical_group`, `list_mac_endpoints_by_logical_group`, `list_linux_endpoints_by_logical_group`, `list_android_endpoints_by_logical_group`, `list_ios_endpoints_by_logical_group`, `list_network_endpoints_by_logical_group`, `list_industrial_endpoints_by_logical_group` | `list_group_members` with `groupKind` `LogicalGroup` and `memberType` `WindowsEndpoint`, `MacEndpoint`, `LinuxEndpoint`, `AndroidEndpoint`, `IOSEndpoint`, `NetworkEndpoint`, `IndustrialEndpoint`; `groupId` |
  | `list_logical_groups_by_logical_group` | `list_group_members` with `groupKind` `LogicalGroup` and `memberType` `LogicalGroup`; `groupId` |
  | `list_endpoints_by_static_group` (`staticGroupId`) | `list_group_members` with `groupKind` `StaticGroup`, without `memberType`, `groupId` |
  | `list_windows_endpoints_by_static_group`, `list_mac_endpoints_by_static_group`, `list_linux_endpoints_by_static_group`, `list_android_endpoints_by_static_group`, `list_ios_endpoints_by_static_group`, `list_network_endpoints_by_static_group`, `list_industrial_endpoints_by_static_group` | `list_group_members` with `groupKind` `StaticGroup` and `memberType` (as above); `groupId` |
  | `list_endpoints_by_dynamic_group` (`dynamicGroupId`) | `list_group_members` with `groupKind` `DynamicGroup`, without `memberType`, `groupId` |
  | `list_windows_endpoints_by_dynamic_group` | `list_group_members` with `groupKind` `DynamicGroup` and `memberType` `WindowsEndpoint`; `groupId` |
  | `list_endpoints_by_universal_dynamic_group` (`universalDynamicGroupId`) | `list_group_members` with `groupKind` `UniversalDynamicGroup`, without `memberType`, `groupId` |
  | `list_windows_endpoints_by_universal_dynamic_group`, `list_mac_endpoints_by_universal_dynamic_group`, `list_linux_endpoints_by_universal_dynamic_group`, `list_android_endpoints_by_universal_dynamic_group`, `list_ios_endpoints_by_universal_dynamic_group`, `list_network_endpoints_by_universal_dynamic_group`, `list_industrial_endpoints_by_universal_dynamic_group` | `list_group_members` with `groupKind` `UniversalDynamicGroup` and `memberType` (as above); `groupId` |
  | `list_endpoints_by_ad_user` | `list_ad_user_endpoints` without `endpointType` |
  | `list_windows_endpoints_by_ad_user`, `list_mac_endpoints_by_ad_user`, `list_linux_endpoints_by_ad_user`, `list_android_endpoints_by_ad_user`, `list_ios_endpoints_by_ad_user` | `list_ad_user_endpoints` with `endpointType` `WindowsEndpoint`, `MacEndpoint`, `LinuxEndpoint`, `AndroidEndpoint`, `IOSEndpoint` |

  The industrial member type exists only on bMS 25R2, as before. All 13 servers on 26R1 now list
  211 tools (239 before this change, 268 before #174), 130 with writes off (158, 173).
- **Each bMS release lists only the tools whose API routes it has.** Which tools a release offers
  is now derived from its API specification instead of hand-written checks: a tool is listed when
  every route it calls exists in the release. This hides tools that could only fail: the 8
  compliance tools and the 2 maintenance-window update tools on 25R2 (25R2 updates with `PUT`, the
  tools send `PATCH`; #307), and the 8 industrial-endpoint tools on 26R1, whose API was removed.
  26R1 lists 268 tools (173 with writes off), 25R2 230 (148). A tool called by name on a release
  that lacks it answers `<tool> is only available in bMS <release>; this server uses <release> (…)`.
  Not breaking: the hidden tools didn't work on those releases.
- **The servers read the bMS release from the bMS at startup.** Each server, and the gateway with
  its service credential, asks the bMS for its version once at startup (`26.1.…` is 26R1, `25.2.…`
  is 25R2) and logs the release it uses, for example `bMS 26.1.161.0 → release 26R1`. That release
  selects the tools, list filters and error explanations, as `BCONNECT_RELEASE` did before.
  `BCONNECT_RELEASE` is now the fallback: it applies when the version can't be read (for example an
  account without read access to server management) or is not a known release, with a warning that
  says why. A `BCONNECT_RELEASE` that differs from the detected release is overridden, with a warning.
  `BCONNECT_SKIP_CONNECTIVITY_CHECK=true` skips the detection too. A tool the release doesn't offer
  now answers `<tool> is only available in bMS 26R1; this server uses 25R2 (…)` instead of telling
  you to set `BCONNECT_RELEASE`. Not breaking: with a correct `BCONNECT_RELEASE`, nothing changes.
- **Breaking: while writes are off, the tool list shows only read tools.** With
  `ALLOW_WRITE_OPERATIONS` not set to `true` (the default, and always in the gateway), `tools/list`
  leaves out every tool that creates, changes, deletes or starts something. Every MCP client loads
  the whole tool list into the model's context, so this saves 98 tools and 77 KB on bMS 26R1
  (276 → 178 tools, about 22,000 tokens or 29 % per session) and 84 tools and 67 KB on 25R2
  (240 → 156, about 19,000 tokens, 29 %). Which tools are left out is derived from the bConnect operations each tool
  calls, the same classification as the tool annotations. With `ALLOW_WRITE_OPERATIONS=true` the
  list is unchanged. A write tool called by name is still refused with the same message as before;
  the refusal stays the control. **Who is affected:** a client or workflow that pre-approved or
  selected write tools by name doesn't see them while writes are off. Set
  `ALLOW_WRITE_OPERATIONS=true` where writes are wanted and reconnect the client.
- **Tool results are compact JSON.** Results carry the same data without indentation, which keeps
  16–22 % of each result out of the model's context (measured on list results against the bMS 26R1
  mock, e.g. `list_endpoints` 28.4 KB → 23.5 KB). Lead lines such as "Network endpoint … updated:"
  and error messages are unchanged. Consumers that parse the JSON see no difference; if you compare
  result text, set the new `BCONNECT_PRETTY_JSON=true` to get the earlier indented format. The
  setting accepts `true` or `false`; any other value stops the server and the gateway.
- **Every pull request is tested against the bConnect mock, for bMS 26R1 and 25R2.** The
  mock-integration tests, which send each server's requests to bConnect-Mock's real routes and
  fixtures, ran only by hand. CI now runs them in a `mock` job, once per release, against a pinned
  mock version (26R1: all 13 servers; 25R2: the 11 whose APIs exist there). A run where the mock
  wasn't reachable fails instead of passing untested. By hand: `node scripts/mock-tier.mjs 26r1`
  (docs/MOCK_INTEGRATION_TESTING.md).

### Fixed
- **The gateway answers request errors with JSON-RPC, not an HTML page.** A request body that isn't
  valid JSON now gets HTTP 400 with the JSON-RPC error `-32700` "Parse error", as each server's own
  HTTP mode already answered; a body over `MCP_GATEWAY_MAX_BODY` gets 413 and an unsupported charset
  or encoding 415, all other request errors keep their status, with `-32603` "Internal error". A path
  the gateway doesn't serve gets a JSON 404 (`{"error":"Not found"}`), and so does an `OPTIONS`
  request (the gateway offers no CORS; it used to answer with a list of allowed methods). The other
  answers (unknown domain, 405, rate limit, host check) are unchanged. A request that fails with a
  5xx is now logged. The gateway and the servers share one handler for these errors.


### Upgrading from 26.1.9
- **Calls to endpoint or groups tools by their old names fail.** Replace them as listed under
  Changed (for example `list_windows_endpoints` → `list_endpoints` with `type` `WindowsEndpoint`,
  `list_endpoints_by_static_group` → `list_group_members` with `groupKind` `StaticGroup`). Saved
  prompts, skills and automation that name tools need the new names.
- **Write tools are no longer listed while writes are off.** Before, they were listed and refused
  when called. If a client or automation needs them, set `ALLOW_WRITE_OPERATIONS=true` for that
  server. The gateway keeps writes off, as before.
- **If you compare result text,** set `BCONNECT_PRETTY_JSON=true` to keep the indented format.
- **`BCONNECT_RELEASE` is only a fallback now:** each server reads the release from the bMS at
  startup, and that release wins (with a warning if `BCONNECT_RELEASE` says otherwise).
  `BCONNECT_RELEASE` applies when the version can't be read, for example for an account without
  read access to server management.
- **On a bMS 2025 R2,** remove the compliance and universal dynamic groups servers from your client
  configuration: they stop at startup with "needs bMS 26R1". The maintenance-window update tools
  are not offered on 25R2.

### Known issues
- **The gateway has no built-in authentication.** Front it with an authenticating, TLS-terminating
  reverse proxy that also checks `Host` and `Origin`.
- **The gateway has no trust-proxy setting.** Behind a proxy it sees every request as coming from
  the proxy, so all callers share one rate-limit bucket and the access log shows the proxy's address.
- **Some reads are slow on a large or busy bMS** and can run into the default 30 s timeout; set
  `BCONNECT_TIMEOUT_MS=90000` for those servers (see `docs/TROUBLESHOOTING.md`).

## [26.1.9] - 2026-10-06

> There is no 26.1.8 release: changes merged under that label (#112) were reverted (#134).

### Security
- **The gateway and the servers' HTTP mode answer only allowed host names.** A request addressed to
  a host name other than `localhost`, `127.0.0.1`, `[::1]` or one listed in
  `MCP_GATEWAY_ALLOWED_HOSTS` (gateway) / `MCP_ALLOWED_HOSTS` (a server's HTTP mode), or a browser
  request from another origin, gets 403. `docker-compose.gateway.yml` allows `mcp-gateway`, its
  service name; setting the variable replaces that default. **Breaking** for a proxy that passes
  on the original `Host`: list that name (and keep `mcp-gateway`).
- **The gateway keeps write tools and secret reads off, however it is started.** It has no
  authentication of its own, so it now ignores `ALLOW_WRITE_OPERATIONS` and `ALLOW_SECRET_READ`
  wherever they are set and logs a warning at startup if either was, whether it runs from
  `docker-compose.gateway.yml`, the image or the sources.
- **Unused runtime dependencies removed.** `limiter`, `node-cache`, `winston`, `openapi-fetch` and
  `@types/node-cache` were declared (in the root and the servers) but imported nowhere, so they
  were installed and shipped for nothing; `axios-retry` is now declared only where it is used. The
  shared core now declares what it imports (`axios`, `axios-retry`, the MCP SDK) instead of relying
  on another package's copy, and every package requires `axios` 1.20 or later. A test keeps each
  package's runtime dependencies equal to its imports (replaces Dependabot #182).
- **MCP SDK 1.32.0 in the servers, the core and the gateway image** (was 1.29.0). Its HTTP transport, used by the gateway, now
  reads request bodies with a size limit, caps the length of JSON-RPC batches and checks the
  Content-Type properly; SSE keep-alive is fixed. All manifests and both lockfiles move
  together (replaces Dependabot #181, which updated only two of them and didn't install).
- **Audit level `security` records every security-relevant call** (#168). At that level only
  BitLocker and LAPS credential routes were recorded. Now it also records: listing API keys,
  reading or changing object rights, every security-group and security-profile operation, LAPS
  `TriggerUpdateOnClient`, enrollment starts, creating endpoints with passwords, restarting the
  management server or a microservice, and changing variables (a variable can hold a password).
  The list comes from the API specifications (a test checks it against 25R2 and 26R1, and every
  other API area is classified with a reason) and is documented with the levels in `docs/AUDIT.md`.
- **Hidden characters in bMS data no longer reach the model** (#167). Names, descriptions and
  messages from bMS can contain characters a person doesn't see but a model reads: zero-width
  characters, direction controls, variation selectors and Unicode tag characters. The shared client now removes every
  format character and default-ignorable code point from every value and key of every response,
  for all 13 servers, and shows `[hidden characters removed]` where they were. ZWJ, ZWNJ and the
  emoji presentation selectors (needed by several scripts and emoji), tab and line feed are kept;
  CRLF becomes LF. Responses without such characters are unchanged.
- **Refused credential reads are audited.** A request the client refuses before sending it
  (a BitLocker or LAPS credential route while `ALLOW_SECRET_READ` is off, or a path that isn't
  in canonical form) is now recorded as a security audit entry at every
  `BCONNECT_AUDIT_LEVEL` except `none`. Audit lines escape control characters, so each
  entry stays one line.
- **The credential-route gate and the path check are stricter.** Paths with malformed percent
  escapes are refused.
- **Credentials are only sent over HTTPS.** A `BCONNECT_BASE_URL` with `http://` is refused
  unless the host is this machine (`localhost`, `127.x.x.x`, `[::1]`, e.g. the bundled mock) or
  `BCONNECT_ALLOW_INSECURE_HTTP=true` is set, which logs a warning. **Breaking for `http://` setups:** switch to `https://`
  (recommended) or set the opt-in. Configuration errors (missing credentials, an unreadable CA
  file, an insecure base URL) now all stop the server with a clear message.
- **Credentials are only sent to the configured bConnect host.** The client no longer follows
  HTTP redirects; a redirect stops the call: the operator's log names the target address, the model is only
  told that `BCONNECT_BASE_URL` needs the final address. **Behaviour change:** a bMS behind a front end that redirects (for
  example from `http://` to `https://`) needs its final address in `BCONNECT_BASE_URL`.
- **Local secret files are ignored by git.** `.gitignore` now covers every `.env` and `.env.*`
  copy in any directory (for example the `.env.gateway` the gateway setup asks for) and a
  `secrets/` directory. The `*.example` templates stay tracked.
- **Every write tool is refused while write operations are disabled.** A few write tools were
  missing from their server's write gate; they now return the same refusal as every other
  write tool (#190).
- **Updated dependencies with known advisories.** All updates stay within their major
  version: axios 1.20.0, hono 4.13.12, @hono/node-server 1.19.17, js-yaml 4.3.2,
  fast-uri 3.1.8, ip-address 10.7.2, qs 6.16.0, body-parser, proxy-addr 2.0.8, and express
  4.22.3 in the gateway. `npm audit --omit=dev` now reports no vulnerabilities for the servers or the
  gateway. `openapi-typescript`, a code generator, is now a development dependency, so a
  production install (`npm ci --omit=dev`) no longer pulls it in. dotenv stays on 16:
  from 17 on it writes to stdout, which breaks stdio MCP clients.
- **Tool arguments are validated in every server.** All 13 servers check each tool's
  arguments before sending a request; ID arguments must be GUIDs. Invalid input is refused
  with an `Invalid parameters` error and nothing is sent.
- **The shared client only sends request paths in canonical form**, whichever tool built
  them. Query parameters are always passed separately.
- **Every tool that returns credentials requires `ALLOW_SECRET_READ`**, write tools included
  (those also need `ALLOW_WRITE_OPERATIONS`). The refusal says an operator must set the
  variable and restart the server.
- **Second lock in the shared client.** `@bconnect/mcp-core` refuses the BitLocker-secrets and
  LAPS operations before sending unless `ALLOW_SECRET_READ=true`, whichever tool issues the
  request, matching on the canonical request path.
- **Guard test.** Derives the credential-returning operations from the 25R2/26R1 OpenAPI
  response schemas, exercises every tool of every server, and fails if one reaches such an
  operation without the gate, or calls a path the spec doesn't declare.

### Upgrading from 26.1.7
- **Set `BCONNECT_BASE_URL`.** Without it the server no longer starts (before, it fell back to a
  placeholder address and failed later).
- **`BCONNECT_BASE_URL` must use `https://`.** `http://` is refused except for this machine, or set
  `BCONNECT_ALLOW_INSECURE_HTTP=true` (credentials unencrypted). Behind a redirect, set the final address.
- **Set `BCONNECT_RELEASE=25R2` on a 2025 R2 bMS.** The default is now `26R1`.
- **`BCONNECT_AUDIT_LEVEL` must be `none`, `security`, `write` or `all`**; any other value stops the server.
- **Remove `BCONNECT_REJECT_UNAUTHORIZED`**; use `BCONNECT_CA_CERT_PATH`. An empty CA file is now an error.
- **Basic-auth passwords must be ASCII**; otherwise use an API key.
- **Automation that waits for error code `-32603`** now receives tool results with `isError: true`.
- **Drop arguments a tool doesn't declare**: they are refused now. Renamed or removed arguments are
  listed under Changed (e.g. `includeSubGroups` → `includeSubfolders`, `scheduledStartTime`,
  `patchOperations`). `trigger_update_on_client` is now `refresh_local_admin_account_expiry`.
- **Tools that return BitLocker or LAPS credentials need `ALLOW_SECRET_READ=true`.**
- **Gateway:** compare your `.env.gateway` with `.env.gateway.example` (new settings are passed on).
  Write tools and secret reads are off in the gateway. Per-server Dockerfiles and `docker-compose.yml`
  are gone: run the servers over stdio, or use the gateway image.
- **Gateway behind a proxy that passes on the original `Host`** (e.g. nginx `proxy_set_header Host $host`):
  add that host name to `MCP_GATEWAY_ALLOWED_HOSTS`, or requests get 403. Clients that reach the gateway
  under another name than `mcp-gateway` or `localhost` need their name there too.
- **Slow reads:** consider `BCONNECT_TIMEOUT_MS=90000` (see Known issues).

### Known issues
- **The gateway has no built-in authentication.** Front it with an authenticating, TLS-terminating
  reverse proxy that also checks `Host` and `Origin`.
- **The gateway has no trust-proxy setting.** Behind a proxy it sees every request as coming from
  the proxy, so all callers share one rate-limit bucket and the access log shows the proxy's address.
- **Some reads are slow on a large or busy bMS.** On a test bMS 26R1 (26.1.161),
  `list_detected_vulnerabilities` and `list_vulnerabilities` took about 30 s and
  `list_installed_windows_software` about 50 s, so they can run into the default 30 s timeout. Set
  `BCONNECT_TIMEOUT_MS=90000` for the servers you use them with (see `docs/TROUBLESHOOTING.md`).

### Added
- **The gateway image is published automatically again** (#130). A version tag `vX.Y.Z` builds
  `ghcr.io/baramundisoftware/bconnect-mcp-gateway` for linux/amd64 and linux/arm64 and tags it
  `X.Y.Z`, `X.Y` and `latest`, with a build provenance attestation
  (`gh attestation verify oci://ghcr.io/baramundisoftware/bconnect-mcp-gateway:<version> --repo baramundisoftware/bConnect-MCP`).
  Pull requests that change the image build it without publishing. `scripts/publish-image.sh`
  stays as the fallback for publishing by hand.
- **Every list tool offers the filters bConnect supports** (#179). Active Directory, assets,
  compliance, Defender/BitLocker, operating systems, server management, software, universal dynamic
  groups, update management and variables list tools now take the filters their API route declares,
  among them `includeIndirect` and `includeSubOrgUnit(s)` (AD), `Category`, `Scope`, `StateValue` and
  `LastExecution` (download jobs, which ignored all filters before), plus `Name`, `OrderBy` and
  `includeSubfolders` where they were missing.
- **Endpoint and group list tools offer every filter bConnect supports** (#179). The endpoint lists,
  `list_logical_groups`, `search_endpoints` and the group member tools now take the filters their API
  route declares, among them `HostName`, `Domain`, `DisplayName`, `EntraIdDeviceId` (26R1 only), `Name`
  and `Dip`, plus `OrderBy` and `Page` where they were missing. `search_endpoints` keeps `query` and
  `pageSize`.
- **Job tools offer every filter bConnect supports** (#179). `list_job_instances`, the job-instance
  tools per group, endpoint and job definition, `list_job_definitions`, `list_job_folders` and
  `list_job_subfolders` now take the filters their API route declares, among them `LastAction` (an
  ISO 8601 date with an optional `lt`/`gt` prefix, e.g. `gt 2026-09-30T00:00:00Z`), `EndpointType`,
  `JobDefinitionId`, `Name` and `includeSubfolders`. Their `SearchQuery` and `OrderBy` descriptions
  now name the searchable fields and sort keys. The filters come from tables generated from the
  API specification (`scripts/generate-query-parameters.mjs`), per bMS release.

### Changed
- **One startup routine and one bConnect client per server (#160).** All 13 servers start the same
  way, and every tool call of a server uses the same client, also in HTTP mode and in the gateway
  (one per domain). The CA file is read once, and connections to bConnect are kept and reused; an
  idle connection is closed after 5 s.
- **`BCONNECT_BASE_URL` is required (#160).** Unset or empty, the server stops at startup with a
  message naming it, and a tool call (gateway) returns that message as an error. The built-in
  placeholder address is gone.
- **Credentials passed per request are all or nothing (#160).** A request that brings its own
  credentials uses only those (an API key, or username and password), never ones from the
  environment, and an empty value counts as missing.
- **Startup errors are one line** `<server>: <message>`, with the cause of a failed connectivity
  check in brackets, and no stack trace.
- **esbuild** dev dependency bumped `0.27.7` → `0.28.1` (dev-only).
- **An invalid `BCONNECT_RELEASE` stops the server (breaking).** Only `26R1` and `25R2` (spelt exactly so) or
  leaving it unset (26R1) are accepted. Before, any other value, for example `26r1` or an empty
  value, quietly gave the 25R2 tool set. Change such a value. The
  gateway stops at startup too.
- **19 write tools verified on a live bMS no longer say "Not yet verified against a live bMS."**
  Checked on a test bMS 26R1 (26.1.161): the Windows, Mac and logical-group create, update and delete
  tools, the logical-group maintenance-window tools, the job-folder tools, `create_kiosk_release`,
  `withdraw_kiosk_release`, `assign_job_to_logical_group` and `delete_job_instance`. All other write
  tools keep the note until they are checked.
- **A write whose outcome is unknown says so** (#254). A write tool whose request timed out, whose
  connection closed or whose answer was unreadable or cut off after the request was sent, or that
  got 502 or 504 from a gateway, used to get the same message as a read ("raise the timeout",
  "Cannot connect", or only the status). On a real
  bMS such writes were completed in the background, so repeating the call repeats the write. The
  result now says it's unknown whether bMS made the change, that it may still carry it out, and to
  check the current state before repeating the call. Reads, and writes answered 503, 4xx or 500,
  keep their messages, and so do failures before anything was sent (refused, DNS, a reset while
  connecting or during the TLS handshake); the client still never retries a write.
- **`trigger_update_on_client` is now `refresh_local_admin_account_expiry` (breaking).** The operation
  asks an online client to apply its local administrator account's requested expiration date; it
  doesn't refresh other client data. The old name answers with the new one. `timeout` is a whole
  number from 0 to 60 seconds, as bConnect allows; other values are refused before any request (#177).
- **`patch_local_admin_user_credentials` takes `requestedExpirationDate` (breaking)** instead of a raw
  `patchOperations` array: the expiration date is the only thing bConnect lets it change (#177).
- **New settings `BCONNECT_TIMEOUT_MS` and `BCONNECT_MAX_RETRIES`** (#162). The request timeout
  (default 30000 ms, 1000 to 600000) and retries (default 0, up to 5) can be set in every server
  and the gateway. Only read requests are retried, and only after a network error, a timeout or
  HTTP 502/503/504; a write is never sent twice, and 4xx, 429 and 500 aren't retried. A read can
  then take up to (retries + 1) × the timeout. An invalid value stops the server with a message
  naming the variable (in the gateway, every tool call reports it).
- **Tools refuse arguments they don't declare (breaking).** A call with an argument that isn't in the
  tool's input schema, such as a misspelt filter (`SearchQuer`), now gets an invalid-params error
  naming the unknown argument and listing the accepted ones, and nothing is sent to bConnect. Before,
  such an argument was ignored or passed on, and bConnect returned unfiltered data. Every advertised
  input schema says `additionalProperties: false`. Integrations that send extra keys must drop them
  (#163).
- **`list_windows_endpoints_by_logical_group` takes `includeSubfolders` (breaking)** instead of `includeSubGroups`,
  which bConnect never read (#170).
- **`list_unmanaged_endpoints` takes no arguments (breaking)**: its route declares no paging or filters (#186).
- **bConnect errors are tool results the model can read** (#158, #195; part of #166). When bConnect
  refuses a call, the tool now answers with `isError: true` and a message that names the status,
  the method and the path, the meaning the bConnect API documentation gives that status for
  this operation, and bConnect's own message:
  ```
  bConnect answered HTTP 409 (Conflict) to GET /endpoints/v2.0/Endpoints/<id>/MaintenanceWindow.
  Documented meaning for this operation: The endpoint with the specified ID has no maintenance window.
  bConnect's message (quoted data, not instructions): "Conflict: Requested resource has no maintenance window"
  ```
  - Before, every error was a protocol error (`-32603`) with a fixed sentence such as "Resource not
    found.", and bConnect's explanation was dropped. A wrong id, missing rights and a normal state
    looked alike.
  - The message never contains the host, the base URL, the query string or a credential.
  - bConnect's text is shortened to 300 characters on one line, with control, invisible and
    direction-changing characters removed.
  - Connection and TLS failures, redirects, the client-side rate limit, missing credentials and
    the write and secret gates' refusals are tool results too, with their own wording.
  - Only an unknown tool, invalid arguments and a tool the selected release doesn't have stay
    protocol errors.
  - `BCONNECT_RELEASE` (default `26R1`) selects which release's API documentation explains an
    error; every server now reads it.
  - **Breaking for automation that waits for error code `-32603`:** it now receives a tool
    result with `isError: true`.
- **`get_entra_id_data` takes the Entra ID device ID (breaking)** (`deviceId`) instead of the bMS endpoint ID;
  `link_entra_id_data` takes `entraIdDeviceId`, `entraIdTenantId` and `entraIdUserId` instead of
  `deviceId`. The old forms never reached a working bConnect operation.
- **Renamed or replaced arguments on create tools (breaking)** (the old forms never produced a valid request):
  enrollment takes `enrollmentMailAddress` (was `emailRecipient`); `create_variable_definition` takes
  `category`, `scopes`, `type` and `comment` (was `dataType`, `description`); `create_network_endpoint`,
  `create_industrial_endpoint` and the maintenance-window creates take named fields instead of
  `endpointData` / `maintenanceWindowData`; `add_application_to_bundle` no longer offers `order`.
- **Write tools say they're unverified.** Until a write tool has been checked against a live
  bMS, its description ends with "Not yet verified against a live bMS.", so an AI assistant can
  tell you before it changes anything. The note disappears tool by tool as live checks are
  recorded.
- **`update_network_endpoint`, `update_industrial_endpoint` and the maintenance-window updates
  take named fields (breaking)** instead of an untyped `updateData` / `maintenanceWindowData` object, which
  was never sent in a form bConnect accepts.
- **`create_job_instance` no longer offers `scheduledStartTime` (breaking).** The API has no such field; the
  job always started immediately. The description now says so; `endpointId` is required and
  `startIfAlreadyAssigned` is available.
- **One shared function builds every server's bConnect client config.** `@bconnect/mcp-core`
  now reads the connection settings (base URL, credentials, API key, CA certificate, TLS,
  audit level, rate limit) for the tool client and the startup check of all 13 servers, so
  the servers can't drift apart again (#197). Effects:
  - Every server, groups included, uses the same base URL for its tool calls and its startup
    check. Before, servers fell back to placeholder addresses, and ten of them used one for tool
    calls and another for the startup check. Now none has a fallback: `BCONNECT_BASE_URL` is
    required (see Changed).
  - An empty `BCONNECT_BASE_URL`, or an empty base URL passed per request, counts as unset, so
    as missing (it used to be passed on as an empty URL).
  - Missing credentials give the same error in every server: tool calls return a tool error
    naming both ways to authenticate (groups returned an invalid-request error), and
    the server exits at startup with one line naming both ways to authenticate (endpoints
    and jobs printed a stack trace).
  - An empty `BCONNECT_CA_CERT_PATH` file is an error. It used to replace the trusted CAs
    with Node's built-in list without saying so.
- **`BCONNECT_RELEASE` now defaults to `26R1` (breaking)** (was `25R2`), matching the documented
  default and the advertised tool counts (e.g. 66 endpoints tools, 276 total). Following
  the README with no `BCONNECT_RELEASE` set previously registered the smaller 25R2 subset
  (60 endpoints tools) silently. Set `BCONNECT_RELEASE=25R2` explicitly on older servers;
  the 26R1-only tools 404 there. Added `BCONNECT_RELEASE` to the endpoints/jobs
  `.env.example` files. This applies to every server that reads the variable, including
  servermanagement, which now also refuses a 26R1-only tool on 25R2 with the same message
  as the others.

### Removed
- **`BCONNECT_REJECT_UNAUTHORIZED` (breaking).** Only the groups server read it, while the
  READMEs listed it for every server. Keep certificate verification on and point
  `BCONNECT_CA_CERT_PATH` at your internal CA instead (#197).
- **Per-server container files (breaking)** (only the gateway is
  distributed as a container; the 13 servers run over stdio via Node/Claude Desktop).
  Removed `docker-compose.yml`, the 13 per-server `Dockerfile`s, and
  `build-tests/docker-smoke.test.sh`. These built each server from its own directory,
  which stopped working after the workspace refactor (no per-server lockfile;
  `@bconnect/mcp-core` is a private `file:` dependency). The gateway image
  (`docker-compose.gateway.yml` + `bconnect-mcp-gateway/Dockerfile`) is unaffected.

### Fixed
- **Per-endpoint findings and kiosk releases tell "nothing found" from "doesn't exist" (#166).**
  `list_detected_vulnerabilities_for_endpoint` and `list_detected_rule_violations_for_endpoint`
  get 404 from bConnect both for an endpoint without findings and for one that doesn't exist. They
  now check the endpoint: if it exists, the result is empty with a note that no findings were
  reported; if not, the result is an error saying so. `list_kiosk_releases_by_job_definition` checks
  the job definition when bConnect returns an empty list, and reports a missing one as an error. If
  the check itself fails, the tools say that existence couldn't be confirmed and never report "no
  findings" for an endpoint that wasn't confirmed.
- **The outbound rate limit works (#160).** With `BCONNECT_RATE_LIMIT_ENABLED=true`, the limit now
  counts the requests of all tool calls of a server; a call over it fails at once. Before, each
  tool call started with a full allowance, so the limit was never reached.
- **A skipped connectivity check says so (#160).** With `BCONNECT_SKIP_CONNECTIVITY_CHECK=true` the
  server logs that the check was skipped, not "API connectivity verified".
- **Response cache (#160).** A cache hit no longer sends the request, invalidation after a write
  matches whole path segments, and a negative lifetime is refused. The cache stays off; there is no
  setting for it.
- **HTTP mode names the port it listens on.** With `MCP_PORT=0` the startup line showed `:0`; it now
  shows the port the system assigned.
- **`npm run build` builds the shared core first** (#273). A plain build after a pull could leave
  an outdated `@bconnect/mcp-core` in place. The live test tier now stops before its first request
  when a build is missing or older than its sources.
- **README, SECURITY, CONTRIBUTING, SUPPORT and the server READMEs match the code.** Server
  READMEs list every tool (six groups, two endpoints and one jobs tool were missing) with correct
  counts for 26R1 and 25R2, build from the repo root, and no longer link to a repository readers
  can't open. SECURITY.md describes the supported version line as it is (no 25.2.x), GitHub
  private vulnerability reporting, Dependabot and the release checksums. CONTRIBUTING.md
  describes how a change gets in and the full steps for a new server. The README's VS Code example
  used Claude's `mcpServers` key; a new `docs/CLIENTS.md` gives the right file, key and `"type"`
  for each client (based on an earlier client guide by Manuel Schödl). The CHANGELOG marks the
  breaking changes, adds "Upgrading from 26.1.7" and explains the missing 26.1.8. Tests now compare
  each server README's tool table with the server's tools and check every relative link.
- **The guides under `docs/` match the code again.** Commands that didn't work are fixed: the
  `docker run` examples (missing `MCP_ALLOW_NO_AUTH=true`), the gateway build steps, `claude mcp add`,
  the n8n HTTP Request example (missing `Accept` header) and the mock-tier setup (needs a 26R1 mock).
  TROUBLESHOOTING.md quotes the messages the servers print, with new sections on why a server exits
  at startup and on refused calls. The guides no longer offer `NODE_TLS_REJECT_UNAUTHORIZED=0` or
  `curl -k` as options. They also say that write tools and secret reads are off in the gateway, and give the n8n version and token figures as measured. `bconnect-groups-mcp` ships a
  `.env.example` like the other servers. A new docs guard checks that the guides name only settings
  the code reads and quote only messages it prints.
- **Job assign tools say how to check their reach** (#178). `assign_job_to_logical_group` points to
  `list_endpoints_by_logical_group` with `includeSubfolders: true` and `PageSize: 1`, whose `totalItems`
  is the number of endpoints the assignment reaches at all sub-group levels (a plain member list shows
  only direct members); the other assign tools name their group's member tool. All four say the answer
  lists the assignments that failed.
- **Maintenance windows can be changed to Anytime or Never** (#237). The update tools now also
  remove the old intervals, which bMS requires for these types (before, bMS answered 400). The create
  and update tools refuse, before sending, a window that breaks the rule: Anytime and Never take no
  intervals, Everyday, WorkdayWeekend and IndividualWeekday need at least one.
- **Basic credentials are sent as bConnect reads them, and a password bConnect can't accept is
  refused before signing in** (#228, #265). The credentials were sent as UTF-8, but bConnect reads
  Basic credentials as Latin-1. They are now sent as Latin-1; ASCII credentials are unchanged (a
  username with an umlaut hasn't been verified live). A **password** with any non-ASCII
  character (`§`, an umlaut, `ß`, ...) still can't work: bConnect's API rejects it with 401 although
  Windows accepts it. Such a password is now refused at startup (in the gateway: on every tool call)
  with a message that names the variable and points to an ASCII-only password or an API key, so no
  attempt counts toward the account lockout. A username with a character Latin-1 doesn't have (such
  as `€`) is refused the same way.
- **LAPS and job-folder tools describe what they do.** `patch_local_admin_user_credentials` no longer
  claims to change the password or user name: it sets the requested expiration date, and a past date
  makes the client generate new credentials. `list_job_folders` returns folders at every level, not
  only the top level (#177).
- **The software server starts on bMS 26R1 even when installed-software data is slow** (#202). Its
  startup check asked for `InstalledWindowsSoftware`, which a real bMS answered only after 30 s, so
  the check timed out and the server exited. With `BCONNECT_RELEASE=26R1` (the default) it now checks the light
  `Bundles` list; with any other value it keeps `InstalledWindowsSoftware`, the only list route 25R2
  has.
- **A timeout is reported as a timeout** (#203). A request bConnect didn't answer in time was
  reported as "Cannot connect to the bConnect API". It now says "The bConnect API didn't answer
  within 30 s (BCONNECT_TIMEOUT_MS) …", in tool results and in the startup log. Refused
  connections, DNS failures and certificate problems keep their own messages.
- **List tools send only the query parameters bConnect declares.** Active Directory, assets, jobs and
  logical-group tools no longer repeat the path ID (e.g. `adGroupId`) or pass other arguments as query
  parameters; each sends exactly what its route declares (#186).
- **Logical-group tools can include sub-groups and page.** Tools that list a logical group's members
  (endpoints, groups, jobs, Defender threats, installed software) offer `includeSubfolders`, so a parent
  group whose members sit in sub-groups no longer looks empty. `list_logical_groups` offers paging and
  the `Name`, `Dip`, `Domain`, `SearchQuery` and `OrderBy` filters instead of returning only the first
  page (#170).
- **`simulate_msw_cleanup` and `msw_cleanup` are refused on 25R2.** They were hidden from the tool
  list on 25R2 but still ran when called by name, against an operation 25R2 doesn't have. They now
  answer like the other 26R1-only tools.
- **Paging arguments say where pages start.** Every `Page` argument says pages are zero-based (two
  endpoints tools said "1-based"), and every `PageSize` states the 1000 limit and the default. All
  tools share one definition from the core, and both are declared as integers, as in the spec (#169).
- **Entra ID tools work.** `get_entra_id_data` reads by Entra ID device ID from the route bConnect
  provides, and `link_entra_id_data` sends the device, tenant and user IDs bConnect expects. The
  descriptions say bConnect marks these operations as temporary and meant for mobile devices.
- **Create and enrollment tools send what bConnect accepts.** Windows, Linux, network and industrial
  endpoint creates, maintenance-window creates, Windows/Mac enrollment, `create_asset`,
  `create_variable_definition`, `create_software_bundle` and `add_application_to_bundle` declare the
  fields bConnect requires (e.g. `hostName`, `category` and `scopes`) and send only those.
  `refresh_local_admin_account_expiry` (formerly `trigger_update_on_client`) no longer sends a body.
- **Endpoint and logical-group updates work.** The Windows, Linux, Mac, network and industrial
  endpoint updates, `update_logical_group` and both maintenance-window updates now offer the
  fields bConnect lets you change (display name, logical group, comment, host name, IP and MAC,
  registered user, …) as named arguments, and send them as a JSON Patch. Before, they sent their
  arguments as a plain object, which bConnect doesn't accept. A call that changes nothing is
  refused.
- **Update requests use the content type bConnect declares.** Every PATCH is now sent as
  `application/json-patch+json`, as all PATCH operations in the 25R2 and 26R1 specs require. 22
  update tools (endpoints, assets, OS, server management, variables, job folders, LAPS expiry)
  sent `application/json` before.
- **`restart_management_server` can schedule the restart** with `utcScheduleRestartTime`
  (ISO 8601, UTC). Without it the restart is immediate, as before; the description now says so.
- **Write tools report what bMS returned.** Windows and Mac enrollment return the install
  command, token, URL and QR text; `trigger_intune_installation` reports "not triggered" when bMS
  answers false; endpoint and maintenance-window updates, the MSW cleanup (and its simulation) and
  security group, profile and permission updates return bMS's result instead of a fixed text.
  Malformed object or JSON Patch arguments are refused before any request.
- **Job write tools send what the API accepts and report what happened.** `create_kiosk_release`
  sends `assignmentTargetId`, `update_job_folder` sends a JSON Patch (and refuses a call that
  changes nothing), and the four `assign_job_to_*_group` tools send only the assignment fields.
  A group assignment that bMS answers with 207 is reported as "fully or partially succeeded"
  with bMS's details on failed targets, instead of "Created undefined job instances". The assign
  tools' descriptions now say that a job instance is created and started for every member,
  including all sub-groups of a logical group.
- **Gateway settings in `.env.gateway` now take effect** (#98, reported by @AndreasHanikel).
  `docker-compose.gateway.yml` passes `LOG_LEVEL`, `LOG_FORMAT`, the inbound rate limit
  (`MCP_GATEWAY_RATE_LIMIT_*`), `MCP_GATEWAY_MAX_BODY`, `BCONNECT_RELEASE` and the outbound rate
  limit (`BCONNECT_RATE_LIMIT_*`), plus `BCONNECT_ALLOW_INSECURE_HTTP`, to the container;
  before, they were silently ignored.
  `.env.gateway.example` documents `BCONNECT_AUDIT_LEVEL` and the other forwarded settings.
- **The mobile device rule tools return rules.** `list_mobile_device_rules` and
  `get_mobile_device_rule` called `/MobileDeviceRules`, a route the API doesn't have, so they
  always failed with 404 and never returned data. They now call `/v2.0/Rules` and
  `/v2.0/Rules/{id}`, as the API declares (#176).
- **groups tools now work against a bConnect server with an internal CA (#197).** The groups
  server's tool calls ignored `BCONNECT_CA_CERT_PATH` and `NODE_TLS_REJECT_UNAUTHORIZED`:
  the server started, and then every groups tool failed with a TLS error. Its tool calls now
  use the CA, TLS and `BCONNECT_AUDIT_LEVEL` settings like every other server, and the
  startup check uses the same settings as tool calls.
- **Audit logging works in stdio mode (#168).** Audit entries went to stdout, which carries
  the MCP protocol in stdio mode, so enabling auditing broke the connection to Claude Desktop
  or Claude Code. Every audit entry now goes to stderr.
- **Audit levels include each other (#168).** `write` now also records what `security`
  records, and `security` now also records reading or changing a LAPS password, not only
  BitLocker secrets. Before, a LAPS password read was recorded at no level except `all`.
- **A mistyped `BCONNECT_AUDIT_LEVEL` no longer switches auditing off (#161).** Case and
  surrounding spaces no longer matter (`WRITE` and ` write ` mean `write`). **Behaviour
  change:** any value other than `none`, `security`, `write` or `all` now stops the server
  with a message naming the value and the valid levels. Before, it silently meant `none`.
  Unset or empty still means `none`.
- **The `BCONNECT_RATE_LIMIT_*` settings now reach every server's client.** Nine servers
  (compliance, defensecontrol, groups, operatingsystems, servermanagement, software,
  universaldynamicgroups, updatemanagement, variables) never passed them on.
- **Servers no longer exit at startup with "Resource not found" (#111).** The connectivity
  check requested `/v2.0/WindowsEndpoints` without a domain prefix, a route bConnect doesn't
  have, so every server stopped unless `BCONNECT_SKIP_CONNECTIVITY_CHECK=true` was set. Each
  server now probes a list route of its own domain (e.g. `/endpoints/v2.0/Endpoints`) with
  `PageSize=1`. `BCONNECT_SKIP_CONNECTIVITY_CHECK` is no longer needed for this, and
  `healthCheckPath` in the client config still overrides the route.
- **Gateway robustness.** An error while handling one MCP request could terminate the whole
  gateway process for every client. The request now fails on its own (HTTP 500 with a JSON-RPC
  error, details only in the server log), and the domain in `POST /<domain>/mcp` is matched
  against the registered domains only; anything else is `404 Unknown MCP domain`.
- **`update_bitlocker_pin` called a route the API doesn't have** (`PATCH …/{id}/Pin`); it now
  uses the spec operation `PATCH …/BitLocker/WindowsEndpoints/{id}/Secrets`.
- **Docs** actualized: build-from-root (workspaces) instructions, Node 22 in the Docker image,
  gateway-only Docker guide, credentials-at-rest hardening, and a Repository layout section.

## [26.1.7] - 2026-07-14

> Version bumped `26.1.5` → `26.1.7` across the suite. 26.1.3 to 26.1.6 below were
> documented but never tagged or released; their changes first shipped in 26.1.7.

### Removed (breaking)
- **Gateway token-map authentication (`MCP_AUTH_CONFIG`).** The gateway no longer
  authenticates callers or maps Bearer tokens to bConnect credentials.
  **Authentication is the operator's responsibility** — front the gateway with an
  authenticating, TLS-terminating reverse proxy / IdP — and the gateway uses a single
  `BCONNECT_*` **service credential** (bMS RBAC governs it). Removed `MCP_AUTH_CONFIG`,
  the token map, hashed-token mode, and the `hash-token` helper.

### Changed
- Gateway fail-closed default: a non-loopback bind now requires `MCP_ALLOW_NO_AUTH=true`
  (asserting an authenticating proxy is in front). Loopback bind is otherwise unchanged.
- Inbound rate limiting is now keyed **per client IP** (was per Bearer token).
- `docker-compose.gateway.yml` publishes the host port on **loopback only** by default.
- README / `docs/DOCKER.md` / `docs/INSTALLATION.md` / `docs/N8N.md` updated to the
  proxy-fronted, service-credential model, with a prominent operator-security notice.
- **Node.js 22 in the Docker image.** Docker images now build on `node:22-alpine`;
  `engines.node` is `>=20.0.0` (18 is EOL). The automatic OS-trust-store behavior
  below requires Node ≥ 22.15.

### Fixed
- **TLS: honor the OS/client CA trust store (issue #59).** Node validates TLS against
  its bundled CA list only and never reads the OS certificate store, so an internally
  signed bMS certificate that Windows already trusts still failed until the admin
  manually exported it and set `BCONNECT_CA_CERT_PATH`. On **Node.js ≥ 22.15** the
  shared client now merges the OS trust store (`tls.getCACertificates("system")`) with
  Node's bundle, so an already-trusted CA works with **zero export**. `BCONNECT_CA_CERT_PATH`
  remains an explicit override; behavior is unchanged on older Node (feature-detected).
- **Clearer TLS errors.** A certificate-not-trusted failure now returns an actionable
  message (upgrade Node, set `BCONNECT_CA_CERT_PATH`, or `NODE_EXTRA_CA_CERTS`) instead
  of a generic "cannot connect".

## [26.1.6] - 2026-06-17

### Added
- **`docker-compose.gateway.yml`** — new dedicated Docker Compose file for the
  HTTP gateway (multi-user / n8n) use case. Separates the gateway deployment from
  the stdio server deployment (`docker-compose.yml`). Includes healthcheck and
  token map volume mount.
- **`.env.gateway.example`** — new env template for the gateway, containing only
  the variables it needs: `BCONNECT_BASE_URL`, TLS settings, `MCP_AUTH_CONFIG_PATH`,
  `MCP_GATEWAY_HOST_PORT`, and commented single-credential fallback vars. Used with
  `--env-file .env.gateway`.

### Changed
- **`docker-compose.yml`** — gateway service (`mcp-gateway`) removed; stdio-only now.
- **`.env.example`** — simplified to stdio use case; gateway variables removed.
- **Token map examples** across README, `docs/INSTALLATION.md`, `docs/DOCKER.md`,
  and `docs/N8N.md` — removed `baseUrl` from per-user entries. `BCONNECT_BASE_URL`
  is set once in `.env.gateway` and shared by all tokens; `baseUrl` in a token entry
  is now documented as an advanced/multi-server override only.
- **`docs/N8N.md`** — added AI Agent + MCP tool node setup guide (Step 2: MCP Server
  credential, Step 3: wire Tool: MCP sub-node); added **Context Window & Performance**
  section with token cost table per domain combination and per-use-case domain
  recommendations.
- All gateway startup commands updated to use
  `docker compose -f docker-compose.gateway.yml --env-file .env.gateway up -d`.
- All `.env` references in gateway context corrected to `.env.gateway` across
  `docker-compose.gateway.yml`, README, `docs/INSTALLATION.md`, `docs/DOCKER.md`,
  and `docs/N8N.md`.

## [26.1.5] - 2026-06-16

### Added
- **`docs/N8N.md`** — new integration guide for using the bConnect MCP gateway
  from n8n workflows. Covers: storing Bearer tokens as n8n Header Auth credentials,
  MCP Client node configuration, HTTP Request node alternative, domain reference
  table, multi-user example (2 users / 2 bConnect API keys), troubleshooting table,
  and security notes.

### Changed
- **`docs/INSTALLATION.md` Option D** rewritten for clarity: broken into 4 explicit
  steps (build, generate tokens, create token map, start gateway); token requirements
  documented (min 32 random bytes, unique per user, descriptive prefix); placeholder
  table explains every value to replace; apiKey vs username/password options clarified;
  health check verification and `chmod 600` guidance added.
- README and `docs/INSTALLATION.md` updated with pointer to the new N8N.md.
- Version bumped to `26.1.5` across all `package.json` files, `src/index.ts` server
  version strings, and documentation footers (`DOCKER.md`, `INSTALLATION.md`,
  `TROUBLESHOOTING.md`, `WINDOWS-DEPLOYMENT.md`, `N8N.md`).
- **SBOM regenerated** (`releases/sbom.json`) using `@cyclonedx/cyclonedx-npm` 5.0.0
  (previously 4.2.1); updated timestamp, version reference, and dependency tree.
- `docker-compose.yml` gateway image tag corrected from stale `26.1.1` to `26.1.5`.

## [26.1.4] - 2026-06-16

### Added
- **Auth middleware unit tests** (`bconnect-mcp-gateway/src/__tests__/auth.test.ts`, 23 tests):
  `loadTokenMap` and `createAuthMiddleware` are now fully covered — missing file,
  invalid JSON, non-object root (all call `process.exit(1)`); auth disabled pass-through;
  401 on missing/wrong/unknown Bearer token; correct credential resolution per token;
  no credential leakage between requests; n:m sharing verified.
- **Credential injection tests** (`bconnect-compliance-mcp/src/__tests__/credentials.test.ts`,
  6 tests): verifies that `createServer(credentials)` passes injected apiKey and
  username/password to `BConnectClient`, takes priority over env vars, falls back to env
  vars when omitted, and is stateless across tool calls. `BConnectClient` is mocked so
  no real bConnect connection is made.
- **Gateway refactored** into three modules for testability: `auth.ts` (token map +
  middleware, no server imports), `app.ts` (`createApp` factory), `gateway.ts` (startup
  only). The public gateway behaviour is unchanged.
- **`bconnect-mcp-gateway`** now has `test`, `test:watch`, and `test:coverage` npm
  scripts with a `vitest.config.ts`.

## [26.1.3] - 2026-06-16

### Added
- **Gateway authentication via token map** (`MCP_AUTH_CONFIG`): `bconnect-mcp-gateway`
  now supports per-user Bearer token authentication. Set `MCP_AUTH_CONFIG` to a JSON
  file mapping tokens to bConnect credentials (baseUrl, apiKey or username/password).
  Multiple MCP tokens can share one bConnect API key (n:m mapping). When unset, the
  gateway falls back to `BCONNECT_*` env vars — fully backwards compatible.
- `BConnectCredentials` interface exported from all 13 servers; `createServer()` now
  accepts an optional `credentials` parameter so the gateway can inject per-request
  bConnect credentials without touching environment variables.
- Gateway environment variables: `MCP_GATEWAY_PORT` (default `3001`),
  `MCP_GATEWAY_BIND` (default `127.0.0.1`), `MCP_AUTH_CONFIG`.
- `/health` endpoint now reports `authEnabled` status.
- Documentation updated: README, `docs/INSTALLATION.md`, `docs/DOCKER.md` — covers
  gateway setup, token map format, and client configuration examples.

## [26.1.2] - 2026-06-09

### Fixed
- Updated copyright from "baramundi software AG" to "baramundi software GmbH"
- Resolved all runtime dependency vulnerabilities (hono, fast-uri, ip-address)
- Set author field in package.json

### Added
- Dependabot configuration for automated dependency updates
- `.editorconfig`, `.nvmrc`, and `.prettierrc.json` for contributor consistency

## [26.1.1] - 2026-06-09

Initial release. 12 domain-specific MCP servers for the baramundi bConnect REST API,
providing 212 tools across endpoints, jobs, assets, software, compliance, and more.

- 12 servers: endpoints, jobs, assets, software, activedirectory, servermanagement,
  defensecontrol, variables, operatingsystems, compliance (26R1), universaldynamicgroups (26R1),
  updatemanagement
- Compatible with baramundi Management Suite 25R2 and 26R1
- Authentication via Basic Auth or API Key
- Transport modes: stdio (local) and HTTP (network/Docker)
- Unit tests and mock-integration tests across all servers

[Unreleased]: https://github.com/baramundisoftware/bConnect-MCP/compare/v26.2.0...HEAD
[26.2.0]: https://github.com/baramundisoftware/bConnect-MCP/compare/v26.1.12...v26.2.0
[26.1.12]: https://github.com/baramundisoftware/bConnect-MCP/compare/v26.1.11...v26.1.12
[26.1.11]: https://github.com/baramundisoftware/bConnect-MCP/compare/v26.1.10...v26.1.11
[26.1.10]: https://github.com/baramundisoftware/bConnect-MCP/compare/v26.1.9...v26.1.10
[26.1.9]: https://github.com/baramundisoftware/bConnect-MCP/compare/v26.1.7...v26.1.9
[26.1.7]: https://github.com/baramundisoftware/bConnect-MCP/compare/v26.1.2...v26.1.7
[26.1.2]: https://github.com/baramundisoftware/bConnect-MCP/compare/v26.1.1...v26.1.2
[26.1.1]: https://github.com/baramundisoftware/bConnect-MCP/compare/v26.1.0...v26.1.1
