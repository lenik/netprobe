# Changelog

All notable changes to NetProbe are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- `netprobe` CLI with subcommands: `serve`, `check`, `dns`, `ports`, `gateway`
- `libnetprobe` shared library: interfaces, routes, ports, proxies, probes, diagnostics
- REST API on CivetWeb (default `127.0.0.1:1078`)
- Async diagnostic tasks with pthread worker pool
- DNS diagnostics (system/gateway/public/DoH) with verdicts
- Gateway and reachability diagnostic suites
- Web dashboard (Vite + React + TypeScript) wired to live API
- Bash completion and man page for `netprobe`

### Changed

- Replaced template `agent` cat utility with NetProbe Agent
- Build dependencies: libcjson, libcivetweb, libcurl, pthreads

## [1.0.0] - 2026-06-30

### Added

- Initial project scaffold and Debian packaging metadata

[Unreleased]: https://github.com/lenik/netprobe/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/lenik/netprobe/releases/tag/v1.0.0
