/** UI status chips (Figma design tokens) */
export type Status = "OK" | "Warning" | "Degraded" | "Failed" | "Unknown";
export type DNSVerdict = "Clean" | "Inconsistent" | "Possibly Polluted" | "Blocked" | "Unknown";
export type ProbeResult = "ok" | "fail" | "warn" | "skip" | null;
export type Page =
  | "dashboard"
  | "topology"
  | "interfaces"
  | "gateway"
  | "dns"
  | "ports"
  | "proxy"
  | "reachability"
  | "tasks";

export interface InterfaceView {
  id: string;
  name: string;
  label: string;
  up: boolean;
  mac: string;
  mtu: number;
  ipv4: string;
  ipv6: string;
  gateway: string;
  dns: string[];
  isDefault: boolean;
  status: Status;
}

export interface GatewayTestView {
  iface: string;
  gateway: string;
  tests: {
    name: string;
    status: Status;
    latency: number | null;
    note: string;
  }[];
}

export interface DNSRowView {
  domain: string;
  sys: string;
  gw: string;
  cf111: string;
  g888: string;
  dohCf: string;
  dohG: string;
  verdict: DNSVerdict;
  latency: number | null;
}

export interface PortView {
  proto: "TCP" | "UDP";
  addr: string;
  port: number;
  state: string;
  pid: number | null;
  process: string;
  service: string;
  reachability: Status;
  isPublic: boolean;
  isProxy: boolean;
  isSuspicious: boolean;
}

export interface ProxyAppView {
  name: string;
  running: boolean;
  pid: number | null;
  port: number;
  type: "proxy" | "tunnel" | "vpn";
  proto: string;
}

export interface ReachRowView {
  target: string;
  dns: ProbeResult;
  icmp: ProbeResult;
  tcp80: ProbeResult;
  tcp443: ProbeResult;
  http: ProbeResult;
  https: ProbeResult;
  proxy: ProbeResult;
  verdict: Status;
}

export interface TaskView {
  id: string;
  profile: string;
  status: "Completed" | "Running" | "Failed" | "Pending";
  progress: number;
  startedAt: string;
  duration: string;
  summary: string;
  findings: number;
  warnings: number;
  raw?: unknown;
}

export interface TopoNodeView {
  id: string;
  label: string;
  sublabel?: string;
  status: Status;
  group: string;
  x: number;
  y: number;
  shape: "circle" | "rect";
}

export interface DashboardSummary {
  hostStatus: { value: string; status: Status; sub: string };
  defaultIface: { value: string; status: Status; sub: string };
  defaultGateway: { value: string; status: Status; sub: string };
  dnsHealth: { value: string; status: Status; sub: string };
  proxyDetected: { value: string; status: Status; sub: string };
  domesticReach: { value: string; status: Status; sub: string };
  globalReach: { value: string; status: Status; sub: string };
  openPorts: { value: string; status: Status; sub: string };
}

export interface AgentInfo {
  hostname: string;
  ip: string;
  version: string;
  healthy: boolean;
  timestamp: string;
}

/** Raw API shapes */
export interface ApiHealth {
  status: string;
  version: string;
  timestamp: string;
}

export interface ApiHost {
  hostname: string;
  os?: string;
  kernel?: string;
  arch?: string;
  version?: string;
}

export interface ApiInterface {
  name: string;
  up: boolean;
  loopback?: boolean;
  mtu?: number;
  mac?: string;
  ipv4?: string[];
  ipv6?: string[];
}

export interface ApiRoute {
  interface: string;
  destination: string;
  gateway: string;
  metric: number;
  default: boolean;
}

export interface ApiPort {
  protocol: string;
  address: string;
  port: number;
  state?: string;
  pid?: number;
  process?: string;
  service?: string;
}

export interface ApiProxies {
  detected: boolean;
  env: { type: string; name: string; value: string }[];
  local_ports: { type: string; port: number; status: string }[];
  processes: { type: string; pid: number; name: string }[];
}

export interface ApiProbe {
  name?: string;
  status: string;
  latency_ms?: number;
  detail?: string;
}

export interface ApiTask {
  id: string;
  type: string;
  status: string;
  progress: number;
  created_at?: string;
  updated_at?: string;
  summary?: Record<string, string>;
}
