# NetProbe Web Dashboard

React + TypeScript dashboard for the NetProbe Agent REST API. UI is based on the Figma design scaffold with live data from the C backend.

## Prerequisites

Start the agent first:

```bash
# from repo root
./build/netprobe serve --host 127.0.0.1 --port 1078
```

## Development

```bash
pnpm install
pnpm run dev
```

Vite proxies `/api/*` to `http://127.0.0.1:1078`.

Optional env:

```bash
VITE_API_BASE=http://192.168.1.10:1078 pnpm run dev
VITE_API_TOKEN=secret   # when agent listens on 0.0.0.0
```

## Production build

```bash
pnpm run build
pnpm run preview
```

## Pages

- **Dashboard** — summary cards, topology, findings
- **Topology** — interactive network diagram
- **Interfaces** — `getifaddrs` data from agent
- **Gateway** — per-gateway probe results
- **DNS** — resolver matrix with verdicts
- **Ports** — listening sockets from `/proc/net`
- **Proxy / Tunnel** — env vars and process detection
- **Reachability** — multi-protocol target matrix
- **Tasks** — async diagnostic job history

Diagnostic buttons call `POST /api/v1/diagnostics` and poll until complete.
