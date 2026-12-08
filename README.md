# WorkerZero

**WorkerZero** is a runtime security gateway for AI agents. It intercepts agent tool calls, evaluates them against configurable policies, logs audit events, supports human approval workflows, and provides a real-time monitoring dashboard.

> Repository description: **AI agents managing platform**

## Features

- **Policy interception** through `POST /intercept`
- **ALLOW, REDACT, BLOCK, and PENDING** decisions
- **PII and secret redaction** for emails, phone numbers, SSNs, API keys, and secret values
- **Circuit breaker protection** for locked or runaway agents
- **Per-agent usage and budget tracking**
- **Human approval flow** for sensitive tool operations
- **SQLite audit trail** persisted in `workerzero.db`
- **Real-time updates** through WebSockets
- **Live React dashboard** with audit logs, agent status, activity charts, policies, and approvals
- **Compliance report export** for the current dashboard state
- **Python and JavaScript integration examples**

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Recharts, Motion, Lucide
- **Backend:** Node.js, Express, TypeScript
- **Database:** SQLite via `better-sqlite3`
- **Real-time:** `ws` WebSocket server
- **AI integration:** Google Gemini SDK via `@google/genai`

## Project Structure

```text
.
├── src/
│   ├── components/       # Dashboard and integration UI components
│   ├── App.tsx           # Application routes and real-time state
│   ├── index.css         # Global styles
│   ├── main.tsx          # React entry point
│   └── types.ts          # Shared frontend types
├── ConnectPage.tsx       # Agent connection and SDK examples
├── server.ts             # Express API, policy engine, SQLite, and WebSocket server
├── index.html            # Vite HTML entry point
├── package.json          # Dependencies and scripts
├── vite.config.ts        # Vite and Tailwind configuration
├── tsconfig.json         # TypeScript configuration
├── .env.example          # Example environment variables
└── metadata.json         # Project metadata
```

## Prerequisites

- Node.js 18 or newer
- npm
- A supported build environment for native SQLite dependencies

## Installation

1. Clone the repository:

```bash
git clone https://github.com/yashraj-cloud/WZ-V0.1.git
cd WZ-V0.1
```

2. Install dependencies:

```bash
npm install
```

3. Create a local environment file:

```bash
cp .env.example .env
```

4. Add your configuration values:

```dotenv
GEMINI_API_KEY="your-gemini-api-key"
APP_URL="http://localhost:3000"
```

`GEMINI_API_KEY` is used for Gemini API features. `APP_URL` may be used for hosted links and callbacks.

## Running Locally

Start the full-stack development server:

```bash
npm run dev
```

The application will be available at:

- **Dashboard:** http://localhost:3000/
- **Integration page:** http://localhost:3000/integrate
- **Intercept API:** http://localhost:3000/intercept
- **WebSocket stream:** ws://localhost:3000/ws

## Production Build

Build the React frontend and bundled server:

```bash
npm run build
```

Start the production server:

```bash
npm start
```

The production server serves the Vite build and bundled Express application on port `3000`.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Runs Express and Vite middleware in development mode |
| `npm run build` | Builds the frontend and packages `server.ts` |
| `npm start` | Runs the built production server |
| `npm run preview` | Runs the Vite preview server |
| `npm run lint` | Performs a TypeScript type check |
| `npm run clean` | Removes build and server output directories |

## Policy Engine

A tool call is evaluated through this processing order:

1. **Circuit breaker:** blocks calls from locked agents.
2. **Blocked tools:** blocks known destructive or dangerous tool names.
3. **Human approval:** requires approval for external or publishing actions.
4. **PII/secret detection:** redacts sensitive values and returns `REDACT`.
5. **Runaway loop protection:** locks an agent after more than 20 calls per minute for the same tool.
6. **Budget protection:** locks an agent when tokens exceed `5000` or cost exceeds `$5.00`.
7. **Policy pass:** allows the tool call.

### Decision Types

| Decision | Meaning |
| --- | --- |
| `ALLOW` | The tool call may execute. |
| `REDACT` | Sensitive arguments are replaced with `[TYPE_REDACTED]`. |
| `BLOCK` | The tool call is denied and the audit event is recorded. |
| `PENDING` | A human must approve or deny the tool call. |

## API Reference

### Check a Tool Call

```http
POST /intercept
Content-Type: application/json
```

```json
{
  "agentId": "my-agent",
  "toolName": "search_documents",
  "toolArgs": {
    "query": "quarterly report"
  },
  "tokenDelta": 150,
  "usdDelta": 0.0015
}
```

Example response:

```json
{
  "id": "event-id",
  "timestamp": "2026-12-08T12:00:00.000Z",
  "agentId": "my-agent",
  "toolName": "search_documents",
  "decision": "ALLOW",
  "reason": "POLICY_PASS",
  "severity": "INFO",
  "message": "Policy pass: Tool execution permitted.",
  "traceHash": "sha256-trace-hash"
}
```

### Audit Events

```http
GET /audit
GET /audit?agentId=my-agent
GET /audit?decision=BLOCK
GET /audit?severity=CRITICAL
GET /audit?limit=100
```

Returns the newest audit events. The default limit is `100`.

### Audit Statistics

```http
GET /audit/stats
```

### Agent State

```http
GET /agents
POST /agent/:agentId/reset
POST /agent/:agentId/lock
```

### Human Approvals

```http
GET /approvals
GET /approvals/:id
GET /approvals/:id/status
POST /approvals/:id/approve
POST /approvals/:id/deny
```

Approval tools include `export_data`, `send_email`, `send_report`, `publish`, and `notify_external`.

### Health Check

```http
GET /health
GET /api/health
```

## Integration Example

Call WorkerZero before executing an agent tool:

```typescript
async function workerzeroCheck(
  toolName: string,
  toolArgs: unknown,
  agentId = "my-agent",
) {
  const response = await fetch("http://localhost:3000/intercept", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      agentId,
      toolName,
      toolArgs,
      tokenDelta: 150,
      usdDelta: 0.0015,
    }),
  });

  const result = await response.json();

  if (result.decision === "BLOCK") {
    throw new Error(`WorkerZero blocked: ${result.message}`);
  }

  if (result.decision === "REDACT") {
    return JSON.parse(result.sanitizedArgs);
  }

  if (result.decision === "PENDING") {
    throw new Error(`Waiting for human approval: ${result.approvalId}`);
  }

  return toolArgs;
}
```

For complete Python, JavaScript, and Node.js snippets, open the **CONNECT AGENT** page in the running application.

## Real-Time WebSocket Events

Connect to `/ws` to receive live events such as:

- `CONNECTED`
- `EVENT`
- `PENDING_APPROVAL`
- `APPROVAL_RESOLVED`
- `AGENT_LOCKED`
- `AGENT_RESET`

## Database

WorkerZero stores audit events in a SQLite database named `workerzero.db`. SQLite WAL and shared-memory files may be created alongside it.

Agent runtime state and pending approvals are currently maintained in memory. Restarting the server resets those values; persisted audit events remain in SQLite.

## Security Notes

- The redaction feature replaces detected sensitive values in tool arguments but does not guarantee protection against every possible secret format.
- The SQLite database and audit log may contain the original tool arguments; secure access and retention controls should be configured for production use.
- CORS is currently enabled for all origins.
- Runtime agent state is in memory and is reset on server restart.
- Keep API keys out of source control and use an `.env` file or platform secrets.

## License

No license has been specified for this repository. Add an appropriate license before distributing the project or enabling public reuse.
