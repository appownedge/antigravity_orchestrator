# Control Tower Backend

Thin Node.js API for reading and serving Knowledge Vault data to the frontend.

## Installation

```bash
npm install
```

## Run

```bash
npm start
```

Or with auto-reload:
```bash
npm run dev
```

## Security Setup (Required)

Set at least one API token before using protected endpoints:

```bash
CONTROL_TOWER_READ_TOKEN=replace-me-read
CONTROL_TOWER_WRITE_TOKEN=replace-me-write
CONTROL_TOWER_CONTROL_TOKEN=replace-me-control
```

Optional safety settings:

```bash
# Comma-separated list of workspace root folders the API is allowed to touch.
WORKSPACE_ROOT_ALLOWLIST=~/ownedge_v3,~/Ownedge_Ops_Hub,~/ownedge_ceo,~/ownedge_website_v3,~/aberdeen_directors_hub

# Only for local development if needed.
CONTROL_TOWER_AUTH_DISABLED=false
```

Write endpoints now require a short-lived approval token:
1. Call `POST /api/approvals/request` with `vaultId` and `action`
2. Send the returned token in header `x-control-tower-approval`

## API Endpoints

### `GET /api/graph`
Returns the complete graph (nodes + edges) from the Knowledge Vault.

**Response:**
```json
{
  "nodes": [
    {
      "id": "ws-OwnEdge_V3",
      "type": "workspace",
      "data": { ... }
    }
  ],
  "edges": [
    {
      "id": "edge-ws-OwnEdge_V3-FEAT-001",
      "source": "ws-OwnEdge_V3",
      "target": "feat-FEAT-001",
      "type": "has-feature"
    }
  ]
}
```

### `GET /api/node/:type/:id`
Returns detailed markdown content for a specific node.

**Parameters:**
- `type`: `workspace` | `feature` | `ideation` | `contract`
- `id`: Node ID (e.g., `ownedge_v3`, `FEAT-001`, `ai_protocol_v2`)

**Response:**
```json
{
  "metadata": { ... },
  "content": "# Markdown content...",
  "inlineMetadata": { "Status": "Active" }
}
```

### `GET /api/health`
Health check endpoint.

### `POST /api/approvals/request`
Creates a one-time approval token for protected write actions.
