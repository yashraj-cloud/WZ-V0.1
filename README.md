# WorkerZero

**A self-hosted tool gateway for AI agents.** Register an HTTP tool, set a policy, and let WorkerZero execute only the requests that pass.

Developer preview. MIT licensed. No paid AI API is required for the included demo.

## What it does

- Executes registered HTTP POST tools with upstream credentials held by the gateway.
- Blocks unregistered or forbidden tools; validates flat primitive arguments.
- Redacts configured string fields, enforces per-agent/tool call limits, and locks runaway agents.
- Holds sensitive actions for an authenticated administrator's approval.
- Persists approvals, locks, usage, execution outcomes, and sanitized audit records in SQLite.
- Supplies a local dashboard plus dependency-free Python and small TypeScript clients.

## Quick start: local demo

Requires Node.js 22 and npm. The native SQLite dependency needs a supported prebuilt binary or a native build toolchain.

```sh
git clone https://github.com/yashraj-cloud/WZ-V0.1.git
cd WZ-V0.1
npm ci
npm run setup
npm run build
npm run demo
```

Open **http://127.0.0.1:3000**. Copy `adminToken` from the generated `data/credentials.json` into the console. Do not share or commit that file.

In another terminal:

```sh
npm run demo:agent
```

The agent reads a ticket, attempts a forbidden export, submits a report for approval, and repeatedly reads tickets until its rate limit locks it. Approve the report in **Approvals** to continue the script. Configured customer-email input is replaced before storage and execution.

The native demo is for local development: it does **not** isolate the agent's network. The upstream still requires a separate credential. Use the Docker topology to test network isolation.

## Docker demo

```sh
docker compose up -d --build --wait gateway
docker compose exec gateway cat data/credentials.json
docker compose run --rm agent
```

The credentials command prints local secrets for the operator; never paste its output into an issue. Sign in with only the administrator token.

The agent has neither the upstream network nor upstream credentials, and cannot read the administrator volume. Verify the boundary:

```sh
docker compose run --rm agent node --import tsx scripts/container.ts boundary
docker compose down
```

Do not use `down -v` unless you intend to erase demo state. Docker validation status is recorded in [release checks](docs/RELEASE_CHECKS.md).

## Connect your own tool

Edit `config/tools.json`, then restart the gateway. Each tool declares a fixed URL, allowed agent names, field types, redaction fields, result-field allowlist, call limits, and optional approval requirement. Upstream bearer credentials come from the named environment variable.

Create an agent in **Agents**, include its name in the tool's `agents` list, and keep its token separate from administrator credentials.

```typescript
import { WorkerZero } from './sdk/typescript.js';
const wz = new WorkerZero('http://127.0.0.1:3000', process.env.WZ_AGENT_TOKEN!);
const execution = await wz.execute('read_ticket', { ticketId: 'T-101' });
console.log(execution.state, execution.result);
```

Clients must inspect `state`. A blocked, pending, denied, or unknown result is not permission to run the tool directly. Reuse the same idempotency key when inspecting a submission whose response was lost; never create a new key to retry an uncertain side effect automatically.

[API specification](docs/openapi.json) · [Configuration and operations](docs/OPERATIONS.md) · [Threat model](docs/THREAT_MODEL.md)

## Architecture

```mermaid
flowchart LR
  Agent -->|Agent token + registered tool| Gateway
  Gateway --> Policy[Validate, authorize, redact, reserve]
  Policy --> SQLite[(SQLite state + audit)]
  Policy -->|Sensitive action| Approval[Administrator approval]
  Approval -->|Recheck policy| Execute
  Policy -->|Allowed| Execute
  Execute -->|Gateway-held credential| Tool[Protected HTTP tool]
  Console[Local React console] -->|Administrator token| Gateway
```

Dashboard updates use authenticated same-origin polling. The old `/intercept` endpoint remains authenticated and advisory-only. Unauthenticated prototype endpoints are removed.

## Development

```sh
npm test
npm run lint
npm run build
npm run test:browser
```

For browser tests first run `npx playwright install chromium`.
For a production bundle use `npm run setup`, set the tool credential environment variables, then `npm start`. See `.env.example`.

This preview is single-process, single-workspace, and has no arbitrary code execution, model-spending guarantee, enterprise compliance claim, or universal secret detector. Read the threat model before connecting real systems.

## Project status and attribution

The original prototype's Git history and MIT license are preserved. This release was developed with substantial AI assistance; see [development record](docs/DEVELOPMENT.md). No adoption figures, performance guarantees, or admission outcomes are claimed.

Contributions: [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).
