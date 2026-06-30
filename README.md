# NetProbe Agent

NetProbe is a lightweight Linux network diagnostic agent with a REST API and CLI.

## Features

- REST API on TCP port **1078** (default host `127.0.0.1`)
- CLI for quick diagnostics over SSH
- Network collection: interfaces, routes, DNS resolvers, listening ports, proxy discovery
- Probes: TCP, UDP DNS, HTTP/HTTPS (libcurl), ICMP (when permitted), DoH (Cloudflare)
- Async diagnostics with a pthread worker pool and in-memory task store

## Build dependencies

```bash
sudo apt install meson ninja-build gcc pkg-config \
  libcjson-dev libcivetweb-dev libcurl4-openssl-dev check
```

## Build

```bash
meson setup build
ninja -C build
```

## Run

Start the REST server:

```bash
./build/netprobe serve --host 127.0.0.1 --port 1078
```

Remote listen (requires token):

```bash
export NETPROBE_TOKEN=secret
./build/netprobe serve --host 0.0.0.0 --port 1078 --token secret
```

CLI quick checks:

```bash
./build/netprobe check
./build/netprobe check --json
./build/netprobe dns google.com github.com
./build/netprobe ports
./build/netprobe gateway
```

## REST API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/health` | Agent health |
| GET | `/api/v1/host` | Host information |
| GET | `/api/v1/interfaces` | Network interfaces |
| GET | `/api/v1/routes` | Routing table |
| GET | `/api/v1/ports` | Listening ports |
| GET | `/api/v1/proxies` | Proxy/tunnel discovery |
| POST | `/api/v1/diagnostics` | Start diagnostic task (`{"type":"quick\|full\|dns\|gateway\|reachability"}`) |
| GET | `/api/v1/diagnostics/:id` | Task status |
| GET | `/api/v1/diagnostics/:id/results` | Task results |

When listening on `0.0.0.0` or a non-loopback address, pass `Authorization: Bearer <token>` or `X-Netprobe-Token: <token>`.

## Frontend (web dashboard)

```bash
# Terminal 1 — agent
./build/netprobe serve --host 127.0.0.1 --port 1078

# Terminal 2 — UI
cd web && pnpm install && pnpm run dev
```

Open the Vite URL (default `http://localhost:5173`). See [web/README.md](web/README.md) for details.

## Tests

```bash
meson test -C build
```

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

Copyright (C) 2026 Lenik <netprobe@bodz.net>

Licensed under **AGPL-3.0-or-later**.
