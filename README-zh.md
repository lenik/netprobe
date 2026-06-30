# NetProbe Agent

NetProbe 是一个面向 Linux 的轻量级网络诊断代理，提供 REST API、CLI 与 Web 仪表盘。

## 功能

- REST API，默认监听 `127.0.0.1:1078`
- CLI，适合通过 SSH 做快速诊断
- 网络信息采集：接口、路由、DNS 解析器、监听端口、代理/隧道发现
- 探测能力：TCP、UDP DNS、HTTP/HTTPS（libcurl）、ICMP（需权限）、DoH（Cloudflare）
- 基于 pthread 的异步诊断任务与内存任务存储
- Web 仪表盘（Vite + React + TypeScript）

## 构建依赖

```bash
sudo apt install meson ninja-build gcc pkg-config \
  libcjson-dev libcivetweb-dev libcurl4-openssl-dev check
```

## 构建

```bash
meson setup build
ninja -C build
```

## 运行

启动 REST 服务：

```bash
./build/netprobe serve --host 127.0.0.1 --port 1078
```

远程监听（需要令牌）：

```bash
export NETPROBE_TOKEN=secret
./build/netprobe serve --host 0.0.0.0 --port 1078 --token secret
```

CLI 快速检查：

```bash
./build/netprobe check
./build/netprobe check --json
./build/netprobe dns google.com github.com
./build/netprobe ports
./build/netprobe gateway
```

## REST API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/v1/health` | 代理健康状态 |
| GET | `/api/v1/host` | 主机信息 |
| GET | `/api/v1/interfaces` | 网络接口 |
| GET | `/api/v1/routes` | 路由表 |
| GET | `/api/v1/ports` | 监听端口 |
| GET | `/api/v1/proxies` | 代理/隧道发现 |
| POST | `/api/v1/diagnostics` | 启动诊断任务（`{"type":"quick\|full\|dns\|gateway\|reachability"}`） |
| GET | `/api/v1/diagnostics/:id` | 任务状态 |
| GET | `/api/v1/diagnostics/:id/results` | 任务结果 |

在 `0.0.0.0` 或非回环地址上监听时，请使用 `Authorization: Bearer <token>` 或 `X-Netprobe-Token: <token>`。

## Web 仪表盘

```bash
# 终端 1 — 后端
./build/netprobe serve --host 127.0.0.1 --port 1078

# 终端 2 — 前端
cd web && pnpm install && pnpm run dev
```

浏览器打开 Vite 地址（默认 `http://localhost:5173`）。详见 [web/README.md](web/README.md)。

## 测试

```bash
meson test -C build
```

## 变更记录

见 [CHANGELOG.md](CHANGELOG.md)。

## 仓库结构

- `src/` — C 后端与 `libnetprobe` 库
- `web/` — React 前端
- `tests/` — Check 单元测试
- `debian/` — Debian 打包
- `meson.build` — 构建定义

## 许可证

Copyright (C) 2026 Lenik <netprobe@bodz.net>

采用 **AGPL-3.0-or-later** 许可。  
本项目明确反对 AI 剥削与 AI 霸权，反对无脑 MIT 式许可证和政治愚蠢的 BSD 式许可证。  
完整文本及项目补充条款见 `LICENSE`。
