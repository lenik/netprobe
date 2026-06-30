import type {
  ApiHost,
  ApiInterface,
  ApiPort,
  ApiProxies,
  ApiProbe,
  ApiRoute,
  ApiTask,
  DashboardSummary,
  DNSRowView,
  DNSVerdict,
  GatewayTestView,
  InterfaceView,
  PortView,
  ProbeResult,
  ProxyAppView,
  ReachRowView,
  Status,
  TaskView,
  TopoNodeView,
} from "./types";

const PROXY_PORTS = new Set([1080, 1086, 1087, 10808, 7890, 7891, 7892, 8080, 8118, 8123, 8888, 9090]);
const PROXY_APPS: { name: string; type: ProxyAppView["type"]; proto: string; port: number }[] = [
  { name: "Shadowsocks", type: "proxy", proto: "SOCKS5", port: 1080 },
  { name: "Clash", type: "proxy", proto: "HTTP/SOCKS5", port: 7890 },
  { name: "v2ray", type: "proxy", proto: "VMess", port: 1081 },
  { name: "xray", type: "proxy", proto: "VLESS", port: 1082 },
  { name: "sing-box", type: "proxy", proto: "Mixed", port: 1083 },
  { name: "ngrok", type: "tunnel", proto: "HTTP Tunnel", port: 4040 },
  { name: "frp", type: "tunnel", proto: "TCP/UDP", port: 7000 },
  { name: "cloudflared", type: "tunnel", proto: "QUIC", port: 8080 },
  { name: "tailscale", type: "vpn", proto: "WireGuard", port: 41641 },
  { name: "zerotier", type: "vpn", proto: "ZeroTier", port: 9993 },
];

export function mapBackendStatus(s?: string): Status {
  if (!s) return "Unknown";
  const v = s.toLowerCase();
  if (v === "ok" || v === "completed" || v === "clean") return "OK";
  if (v === "warning" || v === "inconsistent" || v === "permission_denied" || v === "degraded") return "Warning";
  if (v === "possibly_polluted" || v === "not_supported") return "Degraded";
  if (["failed", "timeout", "refused", "closed", "unreachable", "dns_error", "tls_error", "http_error", "blocked"].includes(v))
    return "Failed";
  return "Unknown";
}

export function mapProbeStatus(s?: string): ProbeResult {
  if (!s) return null;
  const v = s.toLowerCase();
  if (v === "ok") return "ok";
  if (v === "permission_denied" || v === "not_supported") return "warn";
  if (v === "unknown") return "skip";
  return "fail";
}

export function mapDnsVerdict(v?: string): DNSVerdict {
  if (!v) return "Unknown";
  const map: Record<string, DNSVerdict> = {
    clean: "Clean",
    inconsistent: "Inconsistent",
    possibly_polluted: "Possibly Polluted",
    blocked: "Blocked",
    unknown: "Unknown",
  };
  return map[v.toLowerCase()] ?? "Unknown";
}

function fmtAddrs(addrs?: string[]): string {
  if (!addrs?.length) return "—";
  return addrs[0];
}

function ifaceLabel(name: string): string {
  if (name === "lo") return "Loopback";
  if (name.startsWith("wl") || name.startsWith("wlan")) return "Wi-Fi";
  if (name.startsWith("eth") || name.startsWith("en")) return "Ethernet";
  if (name.startsWith("utun") || name.startsWith("tun")) return "VPN Tunnel";
  return "Network";
}

export function mapInterfaces(
  ifaces: ApiInterface[],
  routes: ApiRoute[],
  resolvers: string[],
): InterfaceView[] {
  const defaultRoute = routes.find((r) => r.default);
  const defaultIface = defaultRoute?.interface ?? ifaces.find((i) => i.up && !i.loopback)?.name;

  return ifaces.map((i) => ({
    id: i.name,
    name: i.name,
    label: ifaceLabel(i.name),
    up: !!i.up,
    mac: i.mac ?? "—",
    mtu: i.mtu ?? 0,
    ipv4: fmtAddrs(i.ipv4),
    ipv6: fmtAddrs(i.ipv6),
    gateway: routes.find((r) => r.interface === i.name && r.default)?.gateway ?? "—",
    dns: resolvers,
    isDefault: i.name === defaultIface,
    status: i.up ? "OK" : "Unknown",
  }));
}

export function mapGatewayResults(data: unknown): GatewayTestView[] {
  const obj = data as { gateways?: { gateway: string; interface?: string; probes?: ApiProbe[] }[] };
  if (!obj?.gateways) return [];
  return obj.gateways.map((g) => ({
    iface: g.interface ?? "—",
    gateway: g.gateway,
    tests: (g.probes ?? []).map((p) => ({
      name: probeLabel(p.name ?? ""),
      status: mapBackendStatus(p.status),
      latency: p.latency_ms ?? null,
      note: p.detail ?? gatewayNote(p.name ?? "", p.status),
    })),
  }));
}

function probeLabel(name: string): string {
  const m: Record<string, string> = {
    icmp: "ICMP",
    dns_udp_53: "DNS",
    tcp_22: "SSH",
    tcp_80: "HTTP",
    tcp_443: "HTTPS",
  };
  return m[name] ?? name.toUpperCase();
}

function gatewayNote(name: string, status: string): string {
  if (status === "refused" && ["tcp_22", "tcp_80", "tcp_443"].includes(name)) {
    return "Connection refused — normal on home routers";
  }
  if (status === "permission_denied" && name === "icmp") {
    return "CAP_NET_RAW or root required";
  }
  return "";
}

export function mapDnsResults(data: unknown, systemResolver: string): DNSRowView[] {
  const obj = data as {
    matrix?: {
      domain: string;
      system_dns?: { status: string; latency_ms?: number; addresses?: string[] };
      gateway_dns?: { status: string; addresses?: string[] };
      resolver_1.1.1.1?: { status: string; addresses?: string[] };
      resolver_8.8.8.8?: { status: string; addresses?: string[] };
      doh_cloudflare?: { status: string };
      verdict?: string;
      latency_ms?: number;
    }[];
  };
  if (!obj?.matrix) return [];

  return obj.matrix.map((row) => ({
    domain: row.domain,
    sys: formatDnsCell(row.system_dns, systemResolver),
    gw: formatDnsCell(row.gateway_dns),
    cf111: formatDnsCell(row["resolver_1.1.1.1"]),
    g888: formatDnsCell(row["resolver_8.8.8.8"]),
    dohCf: row.doh_cloudflare?.status === "ok" ? "DoH OK" : mapBackendStatus(row.doh_cloudflare?.status) === "Failed" ? "NXDOMAIN" : "—",
    dohG: "—",
    verdict: mapDnsVerdict(row.verdict),
    latency: row.latency_ms ?? row.system_dns?.latency_ms ?? null,
  }));
}

function formatDnsCell(cell?: { status: string; addresses?: string[] }, _resolver?: string): string {
  if (!cell) return "—";
  if (cell.status === "dns_error" || cell.status === "timeout" || cell.status === "failed") return "NXDOMAIN";
  if (cell.addresses?.length) return cell.addresses.join(", ");
  return cell.status === "ok" ? "—" : cell.status;
}

export function mapPorts(ports: ApiPort[]): PortView[] {
  return ports
    .filter((p) => p.state === "LISTEN" || p.state === "" || !p.state)
    .map((p) => {
      const proto = p.protocol.toUpperCase().includes("UDP") ? "UDP" : "TCP";
      const isPublic = p.address === "0.0.0.0" || p.address === "::";
      const isProxy = PROXY_PORTS.has(p.port) || /ss-local|clash|v2ray|xray|sing-box/i.test(p.process ?? "");
      const isSuspicious = isPublic && !p.process && p.port > 1024;
      return {
        proto: proto as "TCP" | "UDP",
        addr: p.address || "0.0.0.0",
        port: p.port,
        state: p.state || "LISTEN",
        pid: p.pid ?? null,
        process: p.process ?? "—",
        service: p.service ?? guessService(p.port),
        reachability: "OK",
        isPublic,
        isProxy,
        isSuspicious,
      };
    })
    .sort((a, b) => a.port - b.port);
}

function guessService(port: number): string {
  const m: Record<number, string> = { 22: "SSH", 53: "DNS", 80: "HTTP", 443: "HTTPS", 1078: "NetProbe Agent", 1080: "Shadowsocks" };
  return m[port] ?? "Unknown";
}

export function mapProxyApps(proxies: ApiProxies, ports: ApiPort[]): ProxyAppView[] {
  const running = new Map<string, { pid: number; port: number }>();
  for (const p of proxies.processes ?? []) {
    running.set(p.name.toLowerCase(), { pid: p.pid, port: 0 });
  }
  for (const lp of proxies.local_ports ?? []) {
    for (const [name, def] of PROXY_APPS.map((a) => [a.name, a] as const)) {
      if (lp.port === def.port) {
        const r = running.get(name.toLowerCase()) ?? { pid: 0, port: lp.port };
        running.set(name.toLowerCase(), { ...r, port: lp.port });
      }
    }
  }
  for (const p of ports) {
    if (p.process) {
      const key = p.process.replace(/\n/g, "").toLowerCase();
      running.set(key, { pid: p.pid ?? 0, port: p.port });
    }
  }

  return PROXY_APPS.map((a) => {
    const proc = proxies.processes?.find((x) => x.name.toLowerCase().includes(a.name.toLowerCase()));
    const portEntry = ports.find((p) => p.port === a.port && p.state === "LISTEN");
    const isRunning = !!proc || !!portEntry;
    return {
      name: a.name,
      running: isRunning,
      pid: proc?.pid ?? portEntry?.pid ?? null,
      port: portEntry?.port ?? a.port,
      type: a.type,
      proto: a.proto,
    };
  });
}

export function mapReachability(data: unknown): ReachRowView[] {
  const obj = data as {
    matrix?: {
      target: string;
      dns?: ApiProbe;
      icmp?: ApiProbe;
      tcp_80?: ApiProbe;
      tcp_443?: ApiProbe;
      http?: ApiProbe;
      https?: ApiProbe;
    }[];
  };
  if (!obj?.matrix) return [];

  return obj.matrix.map((row) => {
    const probes = {
      dns: mapProbeStatus(row.dns?.status),
      icmp: mapProbeStatus(row.icmp?.status),
      tcp80: mapProbeStatus(row.tcp_80?.status),
      tcp443: mapProbeStatus(row.tcp_443?.status),
      http: mapProbeStatus(row.http?.status),
      https: mapProbeStatus(row.https?.status),
    };
    const fails = Object.values(probes).filter((v) => v === "fail").length;
    const warns = Object.values(probes).filter((v) => v === "warn").length;
    let verdict: Status = "OK";
    if (fails >= 3) verdict = "Failed";
    else if (fails > 0 || warns > 0) verdict = "Warning";

    return {
      target: row.target,
      dns: probes.dns,
      icmp: probes.icmp,
      tcp80: probes.tcp80,
      tcp443: probes.tcp443,
      http: probes.http,
      https: probes.https,
      proxy: null,
      verdict,
    };
  });
}

export function mapTask(task: ApiTask, results?: unknown): TaskView {
  const profileMap: Record<string, string> = {
    quick: "Quick Check",
    full: "Full Check",
    dns: "DNS Check",
    gateway: "Gateway Check",
    reachability: "Reachability Check",
  };
  const statusMap: Record<string, TaskView["status"]> = {
    completed: "Completed",
    running: "Running",
    failed: "Failed",
    pending: "Pending",
  };
  const summary = task.summary ? Object.values(task.summary).join(". ") : summarizeResults(results);
  return {
    id: task.id,
    profile: profileMap[task.type] ?? task.type,
    status: statusMap[task.status] ?? "Pending",
    progress: task.progress ?? 0,
    startedAt: formatRelative(task.created_at),
    duration: "—",
    summary: summary || "—",
    findings: countFindings(results),
    warnings: countWarnings(results),
    raw: results,
  };
}

function summarizeResults(results: unknown): string {
  const r = results as { summary?: Record<string, string> };
  if (!r?.summary) return "";
  return Object.entries(r.summary)
    .map(([k, v]) => `${k}: ${v}`)
    .join("; ");
}

function countFindings(results: unknown): number {
  const r = results as { matrix?: unknown[]; gateways?: unknown[] };
  return (r?.matrix?.length ?? 0) + (r?.gateways?.length ?? 0);
}

function countWarnings(results: unknown): number {
  const r = results as { matrix?: { verdict?: string }[] };
  return r?.matrix?.filter((m) => m.verdict && m.verdict !== "clean").length ?? 0;
}

function formatRelative(iso?: string): string {
  if (!iso) return "just now";
  const d = new Date(iso);
  const sec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)} min ago`;
  return d.toLocaleString();
}

export function buildDashboardSummary(
  host: ApiHost | null,
  ifaces: InterfaceView[],
  gateways: GatewayTestView[],
  dnsRows: DNSRowView[],
  ports: PortView[],
  proxies: ApiProxies | null,
  reachRows: ReachRowView[],
): DashboardSummary {
  const defIface = ifaces.find((i) => i.isDefault) ?? ifaces.find((i) => i.up && !i.name.startsWith("lo"));
  const defGw = gateways[0];
  const polluted = dnsRows.filter((d) => d.verdict !== "Clean" && d.verdict !== "Unknown").length;
  const domestic = reachRows.filter((r) => ["baidu.com", "163.com", "aliyun.com"].some((d) => r.target.includes(d.split(".")[0])));
  const global = reachRows.filter((r) => !domestic.includes(r));
  const domOk = domestic.filter((r) => r.verdict === "OK").length;
  const globOk = global.filter((r) => r.verdict === "OK").length;
  const listenPorts = ports.filter((p) => p.state === "LISTEN");
  const suspicious = listenPorts.filter((p) => p.isSuspicious).length;
  const proxyProc = proxies?.processes?.[0];

  return {
    hostStatus: { value: "Healthy", status: "OK", sub: host?.hostname ?? "unknown" },
    defaultIface: {
      value: defIface ? `${defIface.name} (${defIface.label})` : "—",
      status: defIface?.up ? "OK" : "Unknown",
      sub: defIface?.ipv4 ?? "—",
    },
    defaultGateway: {
      value: defGw?.gateway ?? "—",
      status: defGw ? "OK" : "Unknown",
      sub: defGw ? `via ${defGw.iface}` : "—",
    },
    dnsHealth: {
      value: polluted > 0 ? "Issues detected" : dnsRows.length ? "OK" : "Unknown",
      status: polluted > 2 ? "Degraded" : polluted > 0 ? "Warning" : dnsRows.length ? "OK" : "Unknown",
      sub: polluted > 0 ? `${polluted} domain(s) with issues` : "No issues detected",
    },
    proxyDetected: {
      value: proxies?.detected ? proxyProc?.name ?? "Detected" : "None",
      status: proxies?.detected ? "OK" : "Unknown",
      sub: proxies?.detected ? `:${proxyProc ? "active" : "env/config"}` : "No proxy detected",
    },
    domesticReach: {
      value: domestic.length ? `${domOk}/${domestic.length} OK` : "—",
      status: domOk === domestic.length && domestic.length > 0 ? "OK" : domestic.length ? "Warning" : "Unknown",
      sub: "baidu · 163 · aliyun",
    },
    globalReach: {
      value: global.length ? `${globOk}/${global.length} OK` : "—",
      status: globOk === global.length && global.length > 0 ? "OK" : globOk > 0 ? "Warning" : global.length ? "Degraded" : "Unknown",
      sub: "google · youtube · github · …",
    },
    openPorts: {
      value: `${listenPorts.length} Listening`,
      status: suspicious > 0 ? "Warning" : "OK",
      sub: suspicious > 0 ? `${suspicious} suspicious` : "No suspicious ports",
    },
  };
}

export function buildTopology(
  host: ApiHost | null,
  ifaces: InterfaceView[],
  gateways: GatewayTestView[],
  dnsResolvers: string[],
  reachRows: ReachRowView[],
  ports: PortView[],
  proxyApps: ProxyAppView[],
): { nodes: TopoNodeView[]; edges: [string, string][] } {
  const hostIp = ifaces.find((i) => i.isDefault)?.ipv4?.split("/")[0] ?? "127.0.0.1";
  const nodes: TopoNodeView[] = [
    { id: "localhost", label: host?.hostname ?? "localhost", sublabel: hostIp, status: "OK", group: "host", x: 440, y: 220, shape: "circle" },
  ];
  const edges: [string, string][] = [];

  ifaces.slice(0, 4).forEach((iface, i) => {
    nodes.push({
      id: iface.id,
      label: iface.name,
      sublabel: iface.label,
      status: iface.status,
      group: "iface",
      x: 110,
      y: 130 + i * 55,
      shape: "rect",
    });
    edges.push(["localhost", iface.id]);
  });

  const gw = gateways[0];
  if (gw) {
    nodes.push({ id: "gw", label: gw.gateway, sublabel: "Gateway", status: "OK", group: "gw", x: 500, y: 80, shape: "rect" });
    edges.push(["localhost", "gw"]);
    dnsResolvers.slice(0, 2).forEach((dns, i) => {
      const id = `dns${i}`;
      nodes.push({ id, label: dns, sublabel: "DNS", status: "OK", group: "dns", x: 620 + i * 110, y: 80, shape: "rect" });
      edges.push(["gw", id]);
    });
  }

  reachRows.slice(0, 6).forEach((r, i) => {
    const id = `inet${i}`;
    nodes.push({ id, label: r.target, status: r.verdict, group: "inet", x: 800, y: 155 + i * 45, shape: "rect" });
    if (gw) edges.push(["gw", id]);
  });

  proxyApps.filter((p) => p.running).slice(0, 3).forEach((p, i) => {
    const id = `proxy${i}`;
    nodes.push({ id, label: p.name, sublabel: `:${p.port}`, status: "OK", group: "proxy", x: 130 + i * 120, y: 390, shape: "rect" });
    edges.push(["localhost", id]);
  });

  ports.filter((p) => p.state === "LISTEN").slice(0, 4).forEach((p, i) => {
    const id = `port${p.port}`;
    nodes.push({
      id,
      label: `:${p.port}`,
      sublabel: p.process,
      status: p.isSuspicious ? "Warning" : "OK",
      group: "port",
      x: 460 + i * 85,
      y: 390,
      shape: "rect",
    });
    edges.push(["localhost", id]);
  });

  return { nodes, edges };
}

export function buildFindings(dnsRows: DNSRowView[], ports: PortView[]): { level: Status; title: string; body: string }[] {
  const findings: { level: Status; title: string; body: string }[] = [];
  for (const row of dnsRows) {
    if (row.verdict === "Blocked") {
      findings.push({ level: "Failed", title: `${row.domain} DNS Blocked`, body: `System DNS failed for ${row.domain}. Consider encrypted DNS.` });
    } else if (row.verdict === "Possibly Polluted") {
      findings.push({ level: "Degraded", title: `${row.domain} DNS Pollution`, body: `System DNS results differ from public resolvers for ${row.domain}.` });
    } else if (row.verdict === "Inconsistent") {
      findings.push({ level: "Warning", title: `${row.domain} DNS Inconsistency`, body: `Resolver results differ for ${row.domain}.` });
    }
  }
  for (const p of ports.filter((x) => x.isSuspicious)) {
    findings.push({
      level: "Warning",
      title: `Port ${p.port} Unknown Process`,
      body: `${p.proto} ${p.addr}:${p.port} bound by ${p.process}. Investigate or block at firewall.`,
    });
  }
  if (!findings.length) {
    findings.push({ level: "OK", title: "No critical issues", body: "Latest diagnostics show no major network problems." });
  }
  return findings.slice(0, 8);
}

export function exportJson(data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `netprobe-export-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
