import { useState } from "react";
import {
  LayoutDashboard, Wifi, Globe, ShieldCheck, Server,
  Activity, Terminal, Database, ChevronRight, X,
  Copy, Download, RefreshCw, Play, Square,
  AlertCircle, CheckCircle2, XCircle, HelpCircle,
  AlertTriangle, Clock, Network, Filter, Search,
  Radio, Lock, Info, Monitor, Cpu, GitMerge,
  ChevronDown, ChevronUp, Layers
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
type Status = "OK" | "Warning" | "Degraded" | "Failed" | "Unknown";
type DNSVerdict = "Clean" | "Inconsistent" | "Possibly Polluted" | "Blocked" | "Unknown";
type ProbeResult = "ok" | "fail" | "warn" | "skip" | null;
type Page = "dashboard" | "topology" | "interfaces" | "gateway" | "dns" | "ports" | "proxy" | "reachability" | "tasks";

// ─── Status helpers ────────────────────────────────────────────────────────────
const STATUS_STYLE: Record<Status, string> = {
  OK:       "bg-green-50 text-green-700 border border-green-100",
  Warning:  "bg-amber-50 text-amber-700 border border-amber-100",
  Degraded: "bg-orange-50 text-orange-700 border border-orange-100",
  Failed:   "bg-red-50 text-red-700 border border-red-100",
  Unknown:  "bg-gray-100 text-gray-500 border border-gray-200",
};
const STATUS_DOT: Record<Status, string> = {
  OK: "bg-green-500", Warning: "bg-amber-500", Degraded: "bg-orange-500", Failed: "bg-red-500", Unknown: "bg-gray-400",
};
const VERDICT_STYLE: Record<DNSVerdict, string> = {
  Clean:               "bg-green-50 text-green-700",
  Inconsistent:        "bg-amber-50 text-amber-700",
  "Possibly Polluted": "bg-orange-50 text-orange-700",
  Blocked:             "bg-red-50 text-red-700",
  Unknown:             "bg-gray-100 text-gray-500",
};

// ─── Sample data ──────────────────────────────────────────────────────────────
const INTERFACES = [
  { id: "en0", name: "en0", label: "Wi-Fi", up: true, mac: "a4:83:e7:2c:f1:08", mtu: 1500, ipv4: "192.168.1.105/24", ipv6: "fe80::a683:e7ff:fe2c:f108/64", gateway: "192.168.1.1", dns: ["192.168.1.1", "8.8.8.8"], isDefault: true, status: "OK" as Status },
  { id: "en1", name: "en1", label: "Thunderbolt Ethernet", up: false, mac: "36:4e:9a:11:7b:c0", mtu: 1500, ipv4: "—", ipv6: "—", gateway: "—", dns: [], isDefault: false, status: "Unknown" as Status },
  { id: "utun0", name: "utun0", label: "VPN Tunnel", up: true, mac: "—", mtu: 1500, ipv4: "10.9.0.1/24", ipv6: "—", gateway: "—", dns: [], isDefault: false, status: "OK" as Status },
  { id: "lo0", name: "lo0", label: "Loopback", up: true, mac: "—", mtu: 16384, ipv4: "127.0.0.1/8", ipv6: "::1/128", gateway: "—", dns: [], isDefault: false, status: "OK" as Status },
];

const GATEWAY_TESTS = [
  { iface: "en0", gateway: "192.168.1.1", tests: [
    { name: "ICMP", status: "OK" as Status, latency: 2, note: "" },
    { name: "DNS",  status: "OK" as Status, latency: 8, note: "" },
    { name: "SSH",  status: "Degraded" as Status, latency: null, note: "Connection refused — normal on home routers" },
    { name: "HTTP", status: "Degraded" as Status, latency: null, note: "Connection refused — normal on home routers" },
    { name: "HTTPS",status: "Degraded" as Status, latency: null, note: "Connection refused — normal on home routers" },
  ]},
];

const DNS_DOMAINS = ["baidu.com","www.baidu.com","bing.com","google.com","www.google.com","youtube.com","www.youtube.com","163.com","aliyun.com","aws.amazon.com","github.com"];
type DNSRow = { domain: string; sys: string; gw: string; cf111: string; g888: string; dohCf: string; dohG: string; verdict: DNSVerdict; latency: number | null };
const DNS_ROWS: DNSRow[] = [
  { domain:"baidu.com",       sys:"39.156.66.10",  gw:"39.156.66.10",  cf111:"39.156.66.10",  g888:"39.156.66.10",  dohCf:"39.156.66.10",  dohG:"39.156.66.10",  verdict:"Clean",              latency:8  },
  { domain:"www.baidu.com",   sys:"220.181.38.150",gw:"220.181.38.150",cf111:"220.181.38.150", g888:"220.181.38.150",dohCf:"220.181.38.150", dohG:"220.181.38.150", verdict:"Clean",              latency:9  },
  { domain:"bing.com",        sys:"204.79.197.200", gw:"204.79.197.200",cf111:"204.79.197.200", g888:"204.79.197.200",dohCf:"204.79.197.200", dohG:"204.79.197.200", verdict:"Clean",              latency:22 },
  { domain:"google.com",      sys:"203.208.40.1",  gw:"203.208.40.1",  cf111:"142.250.80.46",  g888:"142.250.80.46", dohCf:"142.250.80.46",  dohG:"142.250.80.46",  verdict:"Possibly Polluted",  latency:18 },
  { domain:"www.google.com",  sys:"203.208.40.1",  gw:"203.208.40.1",  cf111:"142.250.80.110", g888:"142.250.80.110",dohCf:"142.250.80.110", dohG:"142.250.80.110", verdict:"Possibly Polluted",  latency:20 },
  { domain:"youtube.com",     sys:"NXDOMAIN",      gw:"NXDOMAIN",      cf111:"142.250.185.78", g888:"142.250.185.78",dohCf:"142.250.185.78", dohG:"142.250.185.78", verdict:"Blocked",            latency:null },
  { domain:"www.youtube.com", sys:"NXDOMAIN",      gw:"NXDOMAIN",      cf111:"142.250.185.78", g888:"142.250.185.78",dohCf:"142.250.185.78", dohG:"142.250.185.78", verdict:"Blocked",            latency:null },
  { domain:"163.com",         sys:"123.58.180.8",  gw:"123.58.180.8",  cf111:"123.58.180.8",   g888:"123.58.180.8",  dohCf:"123.58.180.8",   dohG:"123.58.180.8",   verdict:"Clean",              latency:6  },
  { domain:"aliyun.com",      sys:"106.11.248.147",gw:"106.11.248.147",cf111:"106.11.248.147", g888:"106.11.248.147",dohCf:"106.11.248.147", dohG:"106.11.248.147", verdict:"Clean",              latency:5  },
  { domain:"aws.amazon.com",  sys:"54.239.28.85",  gw:"54.239.28.85",  cf111:"54.239.28.85",   g888:"54.239.28.85",  dohCf:"54.239.28.85",   dohG:"54.239.28.85",   verdict:"Clean",              latency:45 },
  { domain:"github.com",      sys:"20.205.243.166",gw:"20.205.243.166",cf111:"140.82.113.4",   g888:"140.82.113.4",  dohCf:"140.82.113.4",   dohG:"140.82.113.4",   verdict:"Inconsistent",       latency:33 },
];

type Port = { proto: "TCP"|"UDP"; addr: string; port: number; state: "LISTEN"; pid: number; process: string; service: string; reachability: Status; isPublic: boolean; isProxy: boolean; isSuspicious: boolean };
const PORTS: Port[] = [
  { proto:"TCP", addr:"0.0.0.0",   port:22,   state:"LISTEN", pid:1234, process:"sshd",          service:"SSH",           reachability:"OK",      isPublic:true,  isProxy:false, isSuspicious:false },
  { proto:"TCP", addr:"127.0.0.1", port:80,   state:"LISTEN", pid:2345, process:"nginx",          service:"HTTP",          reachability:"OK",      isPublic:false, isProxy:false, isSuspicious:false },
  { proto:"TCP", addr:"0.0.0.0",   port:443,  state:"LISTEN", pid:2345, process:"nginx",          service:"HTTPS",         reachability:"OK",      isPublic:true,  isProxy:false, isSuspicious:false },
  { proto:"TCP", addr:"127.0.0.1", port:1078, state:"LISTEN", pid:5678, process:"netprobe",       service:"NetProbe Agent",reachability:"OK",      isPublic:false, isProxy:false, isSuspicious:false },
  { proto:"TCP", addr:"127.0.0.1", port:1080, state:"LISTEN", pid:6789, process:"ss-local",       service:"Shadowsocks",   reachability:"OK",      isPublic:false, isProxy:true,  isSuspicious:false },
  { proto:"TCP", addr:"127.0.0.1", port:3000, state:"LISTEN", pid:7890, process:"node",           service:"Node.js Dev",   reachability:"OK",      isPublic:false, isProxy:false, isSuspicious:false },
  { proto:"TCP", addr:"127.0.0.1", port:5432, state:"LISTEN", pid:8901, process:"postgres",       service:"PostgreSQL",    reachability:"OK",      isPublic:false, isProxy:false, isSuspicious:false },
  { proto:"TCP", addr:"0.0.0.0",   port:8080, state:"LISTEN", pid:9012, process:"java",           service:"HTTP Alt",      reachability:"Warning", isPublic:true,  isProxy:false, isSuspicious:true  },
  { proto:"UDP", addr:"127.0.0.1", port:53,   state:"LISTEN", pid:1012, process:"dnsmasq",        service:"DNS",           reachability:"OK",      isPublic:false, isProxy:false, isSuspicious:false },
  { proto:"UDP", addr:"0.0.0.0",   port:5353, state:"LISTEN", pid:2012, process:"mdnsresponder",  service:"mDNS",          reachability:"OK",      isPublic:true,  isProxy:false, isSuspicious:false },
  { proto:"TCP", addr:"0.0.0.0",   port:9999, state:"LISTEN", pid:3012, process:"unknown",        service:"Unknown",       reachability:"Unknown", isPublic:true,  isProxy:false, isSuspicious:true  },
];

const PROXY_APPS = [
  { name:"Shadowsocks", running:true,  pid:6789, port:1080, type:"proxy",  proto:"SOCKS5" },
  { name:"Clash",       running:false, pid:null, port:7890, type:"proxy",  proto:"HTTP/SOCKS5" },
  { name:"v2ray",       running:false, pid:null, port:1081, type:"proxy",  proto:"VMess" },
  { name:"xray",        running:false, pid:null, port:1082, type:"proxy",  proto:"VLESS" },
  { name:"sing-box",    running:false, pid:null, port:1083, type:"proxy",  proto:"Mixed" },
  { name:"ngrok",       running:false, pid:null, port:4040, type:"tunnel", proto:"HTTP Tunnel" },
  { name:"frp",         running:false, pid:null, port:7000, type:"tunnel", proto:"TCP/UDP" },
  { name:"cloudflared", running:false, pid:null, port:8080, type:"tunnel", proto:"QUIC" },
  { name:"tailscale",   running:false, pid:null, port:41641, type:"vpn",   proto:"WireGuard" },
  { name:"zerotier",    running:false, pid:null, port:9993, type:"vpn",    proto:"ZeroTier" },
];

type ReachRow = { target: string; dns: ProbeResult; icmp: ProbeResult; tcp80: ProbeResult; tcp443: ProbeResult; http: ProbeResult; https: ProbeResult; proxy: ProbeResult; verdict: Status };
const REACH_ROWS: ReachRow[] = [
  { target:"baidu.com",       dns:"ok",   icmp:"ok",   tcp80:"ok",   tcp443:"ok",   http:"ok",   https:"ok",   proxy:"ok",   verdict:"OK"      },
  { target:"bing.com",        dns:"ok",   icmp:"ok",   tcp80:"ok",   tcp443:"ok",   http:"ok",   https:"ok",   proxy:"ok",   verdict:"OK"      },
  { target:"163.com",         dns:"ok",   icmp:"ok",   tcp80:"ok",   tcp443:"ok",   http:"ok",   https:"ok",   proxy:"ok",   verdict:"OK"      },
  { target:"google.com",      dns:"warn", icmp:"fail",  tcp80:"fail", tcp443:"fail", http:"fail", https:"fail", proxy:"ok",   verdict:"Failed"  },
  { target:"youtube.com",     dns:"fail", icmp:"fail",  tcp80:"fail", tcp443:"fail", http:"fail", https:"fail", proxy:"ok",   verdict:"Failed"  },
  { target:"yahoo.com",       dns:"ok",   icmp:"warn",  tcp80:"ok",   tcp443:"ok",   http:"ok",   https:"ok",   proxy:"ok",   verdict:"Warning" },
  { target:"aliyun.com",      dns:"ok",   icmp:"ok",   tcp80:"ok",   tcp443:"ok",   http:"ok",   https:"ok",   proxy:"ok",   verdict:"OK"      },
  { target:"aws.amazon.com",  dns:"ok",   icmp:"ok",   tcp80:"ok",   tcp443:"ok",   http:"ok",   https:"ok",   proxy:"ok",   verdict:"OK"      },
  { target:"github.com",      dns:"warn", icmp:"ok",   tcp80:"ok",   tcp443:"ok",   http:"ok",   https:"ok",   proxy:"ok",   verdict:"Warning" },
  { target:"cloudflare.com",  dns:"ok",   icmp:"ok",   tcp80:"ok",   tcp443:"ok",   http:"ok",   https:"ok",   proxy:"ok",   verdict:"OK"      },
  { target:"openai.com",      dns:"ok",   icmp:"fail",  tcp80:"fail", tcp443:"ok",   http:"fail", https:"ok",   proxy:"ok",   verdict:"Warning" },
];

const TASKS = [
  { id:"TSK-003", profile:"DNS Check",   status:"Completed", progress:100, startedAt:"2 min ago",  duration:"8s",  summary:"DNS pollution detected on system DNS (google.com, youtube.com). Recommend using encrypted DNS.",  findings:3, warnings:2 },
  { id:"TSK-002", profile:"Full Check",  status:"Running",   progress:67,  startedAt:"45 sec ago", duration:"45s", summary:"In progress — testing all interfaces, gateway, DNS resolvers, and reachability targets.",           findings:0, warnings:0 },
  { id:"TSK-001", profile:"Quick Check", status:"Completed", progress:100, startedAt:"8 min ago",  duration:"12s", summary:"Host healthy. Default interface en0 active. 2 warnings: DNS inconsistency, port 9999 unknown.",    findings:5, warnings:2 },
];

// ─── Utility components ───────────────────────────────────────────────────────
function StatusChip({ status, size = "sm" }: { status: Status; size?: "xs" | "sm" }) {
  const dot = STATUS_DOT[status];
  const style = STATUS_STYLE[status];
  const sz = size === "xs" ? "text-xs px-1.5 py-0.5 gap-1" : "text-xs px-2 py-0.5 gap-1.5";
  return (
    <span className={`inline-flex items-center rounded-full font-medium ${style} ${sz}`}>
      <span className={`rounded-full ${dot} ${size === "xs" ? "w-1 h-1" : "w-1.5 h-1.5"}`} />
      {status}
    </span>
  );
}

function DNSChip({ verdict }: { verdict: DNSVerdict }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${VERDICT_STYLE[verdict]}`}>
      {verdict}
    </span>
  );
}

function UpDownChip({ up }: { up: boolean }) {
  return up
    ? <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-50 text-green-700 border border-green-100"><span className="w-1.5 h-1.5 rounded-full bg-green-500" />UP</span>
    : <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-500 border border-gray-200"><span className="w-1.5 h-1.5 rounded-full bg-gray-400" />DOWN</span>;
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`bg-card rounded-xl border border-border shadow-sm ${className}`}>{children}</div>;
}

function Btn({ children, variant = "default", size = "sm", onClick, className = "", disabled }: {
  children: React.ReactNode; variant?: "default"|"primary"|"ghost"|"danger"; size?: "xs"|"sm"|"md";
  onClick?: () => void; className?: string; disabled?: boolean;
}) {
  const base = "inline-flex items-center gap-1.5 font-medium rounded-lg transition-colors cursor-pointer select-none";
  const sizes = { xs: "px-2 py-1 text-xs", sm: "px-3 py-1.5 text-xs", md: "px-4 py-2 text-sm" };
  const variants = {
    default:  "bg-white border border-border text-foreground hover:bg-gray-50",
    primary:  "bg-blue-500 border border-blue-500 text-white hover:bg-blue-600",
    ghost:    "bg-transparent border border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
    danger:   "bg-red-50 border border-red-200 text-red-600 hover:bg-red-100",
  };
  return (
    <button disabled={disabled} className={`${base} ${sizes[size]} ${variants[variant]} ${disabled ? "opacity-40 cursor-not-allowed" : ""} ${className}`} onClick={onClick}>
      {children}
    </button>
  );
}

function ProbeCell({ r }: { r: ProbeResult }) {
  if (r === null || r === "skip") return <span className="text-gray-300 text-sm">—</span>;
  if (r === "ok")   return <CheckCircle2 size={14} className="text-green-500 mx-auto" />;
  if (r === "fail") return <XCircle size={14} className="text-red-500 mx-auto" />;
  return <AlertTriangle size={14} className="text-amber-500 mx-auto" />;
}

function Latency({ ms }: { ms: number | null }) {
  if (ms === null) return <span className="text-gray-300 font-mono text-xs">—</span>;
  const color = ms < 50 ? "text-green-600" : ms < 200 ? "text-amber-600" : "text-red-600";
  return <span className={`font-mono text-xs ${color}`}>{ms}ms</span>;
}

function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
    </div>
  );
}

// ─── Topology Diagram ─────────────────────────────────────────────────────────
type TopoNode = { id: string; label: string; sublabel?: string; status: Status; group: string; x: number; y: number; shape: "circle"|"rect" };

const TOPO_NODES: TopoNode[] = [
  // Center
  { id:"localhost", label:"localhost", sublabel:"192.168.1.105", status:"OK", group:"host", x:440, y:220, shape:"circle" },
  // Interfaces
  { id:"en0",  label:"en0",  sublabel:"Wi-Fi",              status:"OK",      group:"iface", x:110, y:130, shape:"rect" },
  { id:"en1",  label:"en1",  sublabel:"Ethernet",           status:"Unknown", group:"iface", x:110, y:185, shape:"rect" },
  { id:"utun0",label:"utun0",sublabel:"VPN",                status:"OK",      group:"iface", x:110, y:240, shape:"rect" },
  { id:"lo0",  label:"lo0",  sublabel:"Loopback",           status:"OK",      group:"iface", x:110, y:295, shape:"rect" },
  // Gateway / DNS
  { id:"gw",   label:"192.168.1.1", sublabel:"Gateway",    status:"OK",      group:"gw",    x:500, y:80,  shape:"rect" },
  { id:"dns1", label:"192.168.1.1", sublabel:"DNS",        status:"OK",      group:"dns",   x:620, y:80,  shape:"rect" },
  { id:"dns2", label:"8.8.8.8",     sublabel:"DNS",        status:"OK",      group:"dns",   x:730, y:80,  shape:"rect" },
  // Internet targets
  { id:"baidu",  label:"baidu.com",      status:"OK",      group:"inet", x:800, y:155, shape:"rect" },
  { id:"bing",   label:"bing.com",       status:"OK",      group:"inet", x:800, y:200, shape:"rect" },
  { id:"google", label:"google.com",     status:"Failed",  group:"inet", x:800, y:245, shape:"rect" },
  { id:"youtube",label:"youtube.com",    status:"Failed",  group:"inet", x:800, y:290, shape:"rect" },
  { id:"github", label:"github.com",     status:"Warning", group:"inet", x:800, y:335, shape:"rect" },
  { id:"aws",    label:"aws.amazon.com", status:"OK",      group:"inet", x:800, y:380, shape:"rect" },
  // Proxy/Tunnel
  { id:"ss",  label:"Shadowsocks", sublabel:"SOCKS5 :1080", status:"OK",      group:"proxy", x:130, y:390, shape:"rect" },
  { id:"clash",label:"Clash",      sublabel:"Not running",  status:"Unknown", group:"proxy", x:250, y:390, shape:"rect" },
  { id:"frp", label:"frp",         sublabel:"Not running",  status:"Unknown", group:"proxy", x:355, y:390, shape:"rect" },
  // Ports
  { id:"p22",  label:":22",   sublabel:"sshd",    status:"OK",      group:"port", x:460, y:390, shape:"rect" },
  { id:"p1078",label:":1078", sublabel:"netprobe",status:"OK",      group:"port", x:545, y:390, shape:"rect" },
  { id:"p1080",label:":1080", sublabel:"ss-local",status:"OK",      group:"port", x:630, y:390, shape:"rect" },
  { id:"p8080",label:":8080", sublabel:"java",    status:"Warning", group:"port", x:715, y:390, shape:"rect" },
];

const TOPO_EDGES: [string,string][] = [
  ["localhost","en0"],["localhost","en1"],["localhost","utun0"],["localhost","lo0"],
  ["localhost","gw"],["gw","dns1"],["gw","dns2"],
  ["gw","baidu"],["gw","bing"],["gw","google"],["gw","youtube"],["gw","github"],["gw","aws"],
  ["localhost","ss"],["localhost","clash"],["localhost","frp"],
  ["localhost","p22"],["localhost","p1078"],["localhost","p1080"],["localhost","p8080"],
];

const STATUS_STROKE: Record<Status, string> = {
  OK:"#34C759", Warning:"#FF9500", Degraded:"#FF6B00", Failed:"#FF3B30", Unknown:"#C7C7CC",
};
const STATUS_FILL: Record<Status, string> = {
  OK:"#F0FDF4", Warning:"#FFFBEB", Degraded:"#FFF7ED", Failed:"#FEF2F2", Unknown:"#F5F5F5",
};

function TopologyDiagram({ compact = false, onNodeClick }: { compact?: boolean; onNodeClick?: (n: TopoNode) => void }) {
  const [hovered, setHovered] = useState<string | null>(null);
  const W = compact ? 680 : 880;
  const H = compact ? 330 : 430;
  const scale = W / 880;
  const nodeMap = Object.fromEntries(TOPO_NODES.map(n => [n.id, n]));

  function nx(x: number) { return x * scale; }
  function ny(y: number) { return y * (H / 430); }

  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ fontFamily: "'Inter', sans-serif" }}>
      {/* Group labels */}
      <text x={nx(20)} y={ny(40)} fontSize={9} fill="#8E8E93" fontWeight={500} letterSpacing={1}>INTERFACES</text>
      <text x={nx(472)} y={ny(40)} fontSize={9} fill="#8E8E93" fontWeight={500} letterSpacing={1}>GATEWAY / DNS</text>
      <text x={nx(760)} y={ny(40)} fontSize={9} fill="#8E8E93" fontWeight={500} letterSpacing={1}>INTERNET</text>
      <text x={nx(100)} y={ny(365)} fontSize={9} fill="#8E8E93" fontWeight={500} letterSpacing={1}>PROXY / TUNNEL</text>
      <text x={nx(445)} y={ny(365)} fontSize={9} fill="#8E8E93" fontWeight={500} letterSpacing={1}>LISTENING PORTS</text>

      {/* Edges */}
      {TOPO_EDGES.map(([a, b]) => {
        const na = nodeMap[a]; const nb = nodeMap[b];
        if (!na || !nb) return null;
        const ax = nx(na.x + (na.shape === "rect" ? 55 : 0));
        const ay = ny(na.y + (na.shape === "rect" ? 14 : 0));
        const bx = nx(nb.x + (nb.shape === "rect" ? 55 : 0));
        const by = ny(nb.y + (nb.shape === "rect" ? 14 : 0));
        const mx = (ax + bx) / 2; const my = (ay + by) / 2;
        const highlight = hovered === a || hovered === b;
        return (
          <path key={`${a}-${b}`} d={`M${ax},${ay} Q${mx},${ay} ${bx},${by}`}
            fill="none" stroke={highlight ? "#007AFF" : "#D1D1D6"} strokeWidth={highlight ? 1.5 : 1}
            strokeDasharray={highlight ? "none" : "4,3"} opacity={highlight ? 0.8 : 0.5} />
        );
      })}

      {/* Nodes */}
      {TOPO_NODES.map(node => {
        const x = nx(node.x); const y = ny(node.y);
        const stroke = STATUS_STROKE[node.status];
        const fill = STATUS_FILL[node.status];
        const isHov = hovered === node.id;
        const isHost = node.id === "localhost";

        if (isHost) {
          return (
            <g key={node.id} className="cursor-pointer" onMouseEnter={() => setHovered(node.id)} onMouseLeave={() => setHovered(null)} onClick={() => onNodeClick?.(node)}>
              <circle cx={x} cy={y} r={nx(38)} fill={fill} stroke={stroke} strokeWidth={isHov ? 2.5 : 2} />
              <circle cx={x} cy={y} r={nx(38)} fill="none" stroke={stroke} strokeWidth={1} opacity={0.3} strokeDasharray="4,3" transform={`scale(1.25)`} style={{ transformOrigin: `${x}px ${y}px` }} />
              <text x={x} y={y + 3} textAnchor="middle" fontSize={nx(10)} fontWeight={600} fill="#1C1C1E">localhost</text>
              <text x={x} y={y + 15} textAnchor="middle" fontSize={nx(8)} fill="#8E8E93" fontFamily="'JetBrains Mono', monospace">192.168.1.105</text>
              <circle cx={x + nx(26)} cy={y - ny(26)} r={nx(6)} fill={STATUS_STROKE[node.status]} />
            </g>
          );
        }

        const rw = nx(node.label.length > 10 ? 72 : 62); const rh = ny(28);
        return (
          <g key={node.id} className="cursor-pointer" onMouseEnter={() => setHovered(node.id)} onMouseLeave={() => setHovered(null)} onClick={() => onNodeClick?.(node)}>
            <rect x={x - rw / 2} y={y - rh / 2} width={rw} height={rh} rx={nx(6)} fill={fill} stroke={stroke} strokeWidth={isHov ? 2 : 1.5} />
            <text x={x} y={y} textAnchor="middle" fontSize={nx(8.5)} fontWeight={600} fill="#1C1C1E" dominantBaseline="middle">{node.label}</text>
            {node.sublabel && (
              <text x={x} y={y + ny(11)} textAnchor="middle" fontSize={nx(7)} fill="#8E8E93" fontFamily="'JetBrains Mono', monospace">{node.sublabel}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ─── Dashboard Page ───────────────────────────────────────────────────────────
const FINDINGS = [
  { level: "Failed"  as Status, title: "YouTube DNS Blocked",       body: "System DNS returns NXDOMAIN for youtube.com. Use DoH or encrypted DNS resolver." },
  { level: "Degraded"as Status, title: "Google DNS Pollution",      body: "google.com resolves to 203.208.40.x via system DNS instead of 142.250.x — likely polluted." },
  { level: "Warning" as Status, title: "DNS Inconsistency",         body: "github.com resolves to different IPs via system DNS vs. 1.1.1.1/8.8.8.8." },
  { level: "Warning" as Status, title: "Port 9999 Unknown Process", body: "TCP 0.0.0.0:9999 is bound by an unknown process. Investigate or block at firewall." },
  { level: "OK"      as Status, title: "Domestic Reachability",     body: "baidu.com, 163.com, aliyun.com all reachable with normal latency." },
];

function DashboardPage() {
  const sumCards = [
    { label:"Host Status",            value:"Healthy",         status:"OK"      as Status, sub:"macbook-pro.local" },
    { label:"Default Interface",      value:"en0 (Wi-Fi)",     status:"OK"      as Status, sub:"192.168.1.105/24" },
    { label:"Default Gateway",        value:"192.168.1.1",     status:"OK"      as Status, sub:"ICMP 2ms · DNS 8ms" },
    { label:"DNS Health",             value:"Polluted",        status:"Degraded"as Status, sub:"System DNS compromised" },
    { label:"Proxy Detected",         value:"Shadowsocks",     status:"OK"      as Status, sub:":1080 · ss-local" },
    { label:"Domestic Reachability",  value:"OK (3/3)",        status:"OK"      as Status, sub:"baidu · 163 · aliyun" },
    { label:"Global Reachability",    value:"Degraded (4/8)",  status:"Degraded"as Status, sub:"google · youtube blocked" },
    { label:"Open Ports",             value:"11 Listening",    status:"Warning" as Status, sub:"1 suspicious · :9999" },
  ];

  return (
    <div className="flex flex-col gap-4 h-full">
      {/* Action bar */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock size={12} />
          <span>Last scan: <span className="font-mono">2025-07-15 14:32:07</span></span>
          <span className="text-border">·</span>
          <span className="text-green-600 font-medium">Agent running</span>
          <span className="text-border">·</span>
          <span>Port <span className="font-mono">1078</span></span>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Btn variant="primary"><Play size={12} />Run Quick Check</Btn>
          <Btn><Play size={12} />Run Full Check</Btn>
          <Btn><Activity size={12} />Run DNS Check</Btn>
          <Btn><Radio size={12} />Run Gateway Check</Btn>
          <Btn><Download size={12} />Export JSON</Btn>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-4 gap-3">
        {sumCards.map(c => (
          <Card key={c.label} className="px-4 py-3">
            <div className="flex items-start justify-between mb-1.5">
              <span className="text-xs text-muted-foreground font-medium">{c.label}</span>
              <StatusChip status={c.status} size="xs" />
            </div>
            <p className="text-sm font-semibold text-foreground leading-tight">{c.value}</p>
            <p className="text-xs text-muted-foreground font-mono mt-0.5 truncate">{c.sub}</p>
          </Card>
        ))}
      </div>

      {/* Main area: topology + findings */}
      <div className="flex gap-4 flex-1 min-h-0">
        <Card className="flex-1 min-w-0 p-3 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-foreground">Network Topology</span>
            <span className="text-xs text-muted-foreground">Click node for details</span>
          </div>
          <div className="flex-1 flex items-center">
            <TopologyDiagram compact />
          </div>
        </Card>

        <Card className="w-72 flex-shrink-0 flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <h3 className="text-xs font-semibold text-foreground">Findings &amp; Recommendations</h3>
            <p className="text-xs text-muted-foreground mt-0.5">5 findings · 2 critical</p>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-border">
            {FINDINGS.map((f, i) => (
              <div key={i} className="px-4 py-3">
                <div className="flex items-start gap-2">
                  <span className={`mt-0.5 flex-shrink-0 w-1.5 h-1.5 rounded-full ${STATUS_DOT[f.level]}`} />
                  <div>
                    <p className="text-xs font-semibold text-foreground leading-snug">{f.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{f.body}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ─── Topology Page ────────────────────────────────────────────────────────────
function TopologyPage() {
  const [selected, setSelected] = useState<TopoNode | null>(null);
  return (
    <div className="flex gap-4 h-full">
      <Card className="flex-1 min-w-0 p-4 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-sm font-semibold text-foreground">Network Topology</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Click any node to inspect details</p>
          </div>
          <div className="flex gap-2">
            {(["OK","Warning","Failed","Unknown"] as Status[]).map(s => (
              <span key={s} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs ${STATUS_STYLE[s]}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${STATUS_DOT[s]}`} />
                {s}
              </span>
            ))}
          </div>
        </div>
        <div className="flex-1">
          <TopologyDiagram onNodeClick={n => setSelected(n)} />
        </div>
      </Card>

      {/* Detail panel */}
      <Card className="w-72 flex-shrink-0 flex flex-col overflow-hidden">
        {selected ? (
          <>
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <div>
                <p className="text-xs font-mono font-semibold text-foreground">{selected.label}</p>
                <p className="text-xs text-muted-foreground capitalize">{selected.group}</p>
              </div>
              <button className="p-1 rounded hover:bg-accent" onClick={() => setSelected(null)}><X size={14} /></button>
            </div>
            <div className="p-4 flex flex-col gap-3 overflow-y-auto flex-1">
              <StatusChip status={selected.status} />
              {selected.sublabel && (
                <div className="bg-muted rounded-lg px-3 py-2">
                  <p className="text-xs text-muted-foreground font-mono">{selected.sublabel}</p>
                </div>
              )}
              <div className="space-y-2 text-xs">
                <div className="flex justify-between"><span className="text-muted-foreground">Node ID</span><span className="font-mono">{selected.id}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Group</span><span className="capitalize">{selected.group}</span></div>
                <div className="flex justify-between"><span className="text-muted-foreground">Shape</span><span>{selected.shape}</span></div>
              </div>
              {selected.group === "iface" && (
                <div className="space-y-1.5">
                  {INTERFACES.filter(i => i.id === selected.id).map(ifc => (
                    <div key={ifc.id} className="space-y-1.5 text-xs">
                      <div className="flex justify-between"><span className="text-muted-foreground">Status</span><UpDownChip up={ifc.up} /></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">IPv4</span><span className="font-mono">{ifc.ipv4}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">MAC</span><span className="font-mono">{ifc.mac}</span></div>
                      <div className="flex justify-between"><span className="text-muted-foreground">MTU</span><span className="font-mono">{ifc.mtu}</span></div>
                    </div>
                  ))}
                </div>
              )}
              {selected.group === "inet" && (
                <div className="space-y-1.5 text-xs">
                  {REACH_ROWS.filter(r => r.target === selected.label).map(r => (
                    <div key={r.target} className="grid grid-cols-3 gap-1">
                      {(["dns","icmp","tcp80","tcp443","http","https"] as const).map(k => (
                        <div key={k} className="flex items-center gap-1">
                          <ProbeCell r={r[k]} />
                          <span className="text-muted-foreground uppercase">{k}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center h-full text-center p-6 gap-2">
            <Info size={24} className="text-muted-foreground opacity-40" />
            <p className="text-xs text-muted-foreground">Click a node in the diagram to view its details here.</p>
          </div>
        )}
      </Card>
    </div>
  );
}

// ─── Interfaces Page ──────────────────────────────────────────────────────────
function InterfacesPage() {
  return (
    <div className="space-y-4">
      <SectionHeader title="Network Interfaces" subtitle="All detected network interfaces on this host" />
      <div className="grid grid-cols-2 gap-4">
        {INTERFACES.map(ifc => (
          <Card key={ifc.id} className="overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                  {ifc.id === "lo0" ? <Cpu size={16} className="text-blue-500" /> : ifc.id === "utun0" ? <Lock size={16} className="text-blue-500" /> : <Wifi size={16} className="text-blue-500" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-foreground">{ifc.name}</span>
                    {ifc.isDefault && <span className="text-xs px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded font-medium border border-blue-100">default</span>}
                  </div>
                  <p className="text-xs text-muted-foreground">{ifc.label}</p>
                </div>
              </div>
              <UpDownChip up={ifc.up} />
            </div>
            <div className="px-4 py-3 grid grid-cols-2 gap-x-6 gap-y-2 text-xs">
              {[
                { label:"IPv4",     value:ifc.ipv4 },
                { label:"IPv6",     value:ifc.ipv6.length > 20 ? ifc.ipv6.slice(0,20)+"…" : ifc.ipv6 },
                { label:"MAC",      value:ifc.mac },
                { label:"MTU",      value:String(ifc.mtu) },
                { label:"Gateway",  value:ifc.gateway },
                { label:"DNS",      value:ifc.dns.join(", ") || "—" },
              ].map(r => (
                <div key={r.label}>
                  <span className="text-muted-foreground">{r.label}</span>
                  <p className="font-mono text-foreground truncate mt-0.5">{r.value || "—"}</p>
                </div>
              ))}
            </div>
            <div className="px-4 py-2.5 border-t border-border bg-muted/30 flex items-center gap-2 flex-wrap">
              <Btn size="xs"><Radio size={10} />Test Gateway</Btn>
              <Btn size="xs"><Database size={10} />Test DNS</Btn>
              <Btn size="xs"><Globe size={10} />Test Internet</Btn>
              <Btn size="xs" variant="ghost"><Copy size={10} />Copy Info</Btn>
              <Btn size="xs" variant="ghost"><Download size={10} />Export JSON</Btn>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ─── Gateway Page ──────────────────────────────────────────────────────────────
function GatewayPage() {
  return (
    <div className="space-y-4">
      <SectionHeader title="Gateway Diagnostics" subtitle="Service availability tests per interface gateway" />
      <Card className="px-4 py-3 flex items-start gap-2 bg-blue-50/60 border-blue-100">
        <Info size={14} className="text-blue-500 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-blue-700">SSH, HTTP, and HTTPS services are typically closed on home routers — this is expected and not a problem. Only ICMP and DNS are required for normal gateway operation.</p>
      </Card>
      {GATEWAY_TESTS.map(gt => (
        <Card key={gt.iface}>
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <div>
              <span className="font-mono text-sm font-semibold text-foreground">{gt.gateway}</span>
              <span className="ml-2 text-xs text-muted-foreground">via {gt.iface}</span>
            </div>
            <div className="flex gap-2">
              <Btn size="xs"><RefreshCw size={10} />Re-test</Btn>
              <Btn size="xs" variant="ghost"><Download size={10} />Export</Btn>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left px-4 py-2 text-muted-foreground font-medium">Service</th>
                  <th className="text-left px-4 py-2 text-muted-foreground font-medium">Status</th>
                  <th className="text-left px-4 py-2 text-muted-foreground font-medium">Latency</th>
                  <th className="text-left px-4 py-2 text-muted-foreground font-medium">Note</th>
                </tr>
              </thead>
              <tbody>
                {gt.tests.map(t => (
                  <tr key={t.name} className="border-b border-border last:border-0 hover:bg-muted/20">
                    <td className="px-4 py-2.5 font-mono font-medium">{t.name}</td>
                    <td className="px-4 py-2.5"><StatusChip status={t.status} size="xs" /></td>
                    <td className="px-4 py-2.5"><Latency ms={t.latency} /></td>
                    <td className="px-4 py-2.5 text-muted-foreground">{t.note || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </div>
  );
}

// ─── DNS Page ─────────────────────────────────────────────────────────────────
function DNSPage() {
  const cols = [
    { key:"sys",   label:"System DNS",    sub:"192.168.1.1" },
    { key:"gw",    label:"Gateway DNS",   sub:"192.168.1.1" },
    { key:"cf111", label:"1.1.1.1",       sub:"Cloudflare" },
    { key:"g888",  label:"8.8.8.8",       sub:"Google" },
    { key:"dohCf", label:"DoH CF",        sub:"dns.cloudflare.com" },
    { key:"dohG",  label:"DoH Google",    sub:"dns.google" },
  ];

  return (
    <div className="space-y-4">
      <SectionHeader title="DNS Diagnostics" subtitle="Resolution results across multiple resolvers with verdict analysis" />
      <div className="flex gap-2 flex-wrap">
        <Btn size="xs" variant="primary"><Play size={10} />Run DNS Check</Btn>
        <Btn size="xs"><RefreshCw size={10} />Refresh</Btn>
        <Btn size="xs" variant="ghost"><Download size={10} />Export JSON</Btn>
      </div>
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-muted/40 border-b border-border">
                <th className="text-left px-3 py-2.5 text-muted-foreground font-medium sticky left-0 bg-muted/40 min-w-[130px]">Domain</th>
                {cols.map(c => (
                  <th key={c.key} className="text-center px-2 py-2.5 text-muted-foreground font-medium min-w-[110px]">
                    <div className="font-mono">{c.label}</div>
                    <div className="font-normal text-muted-foreground/60">{c.sub}</div>
                  </th>
                ))}
                <th className="text-center px-3 py-2.5 text-muted-foreground font-medium min-w-[130px]">Verdict</th>
                <th className="text-center px-3 py-2.5 text-muted-foreground font-medium">Latency</th>
              </tr>
            </thead>
            <tbody>
              {DNS_ROWS.map((row, i) => (
                <tr key={row.domain} className={`border-b border-border hover:bg-muted/20 ${i % 2 === 0 ? "" : "bg-muted/10"}`}>
                  <td className="px-3 py-2.5 font-mono font-medium text-foreground sticky left-0 bg-card">{row.domain}</td>
                  {cols.map(c => {
                    const val = row[c.key as keyof DNSRow] as string;
                    const isNX = val === "NXDOMAIN";
                    return (
                      <td key={c.key} className="px-2 py-2.5 text-center">
                        <span className={`font-mono text-xs ${isNX ? "text-red-500" : "text-muted-foreground"}`}>
                          {val.length > 14 ? val.slice(0,14)+"…" : val}
                        </span>
                      </td>
                    );
                  })}
                  <td className="px-3 py-2.5 text-center"><DNSChip verdict={row.verdict} /></td>
                  <td className="px-3 py-2.5 text-center"><Latency ms={row.latency} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card className="px-4 py-3 flex items-start gap-2">
        <AlertTriangle size={14} className="text-amber-500 flex-shrink-0 mt-0.5" />
        <div className="text-xs text-foreground">
          <span className="font-semibold">Recommendation:</span>{" "}
          System DNS and gateway DNS appear to pollute responses for google.com, youtube.com. Consider configuring an encrypted DNS-over-HTTPS resolver (Cloudflare 1.1.1.1 or Google 8.8.8.8 DoH) at the OS level.
        </div>
      </Card>
    </div>
  );
}

// ─── Ports Page ──────────────────────────────────────────────────────────────
function PortsPage() {
  const [protoFilter, setProtoFilter] = useState<"all"|"TCP"|"UDP">("all");
  const [showPublic, setShowPublic] = useState(false);
  const [showProxy, setShowProxy]   = useState(false);
  const [showSusp, setShowSusp]     = useState(false);
  const [search, setSearch]         = useState("");

  const filtered = PORTS.filter(p => {
    if (protoFilter !== "all" && p.proto !== protoFilter) return false;
    if (showPublic && !p.isPublic) return false;
    if (showProxy  && !p.isProxy)  return false;
    if (showSusp   && !p.isSuspicious) return false;
    if (search && !String(p.port).includes(search) && !p.process.toLowerCase().includes(search.toLowerCase()) && !p.service.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="space-y-4">
      <SectionHeader title="Listening Ports" subtitle="All active TCP/UDP listeners on this host" />
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center border border-border rounded-lg overflow-hidden bg-card">
          {(["all","TCP","UDP"] as const).map(p => (
            <button key={p} onClick={() => setProtoFilter(p)} className={`px-3 py-1.5 text-xs font-medium transition-colors ${protoFilter === p ? "bg-blue-500 text-white" : "text-muted-foreground hover:text-foreground"}`}>
              {p === "all" ? "All" : p}
            </button>
          ))}
        </div>
        <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${showPublic ? "bg-blue-50 text-blue-700 border-blue-200" : "bg-card text-muted-foreground border-border"}`}>
          <input type="checkbox" className="hidden" checked={showPublic} onChange={e => setShowPublic(e.target.checked)} />
          <Globe size={10} />Public bind
        </label>
        <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${showProxy ? "bg-blue-50 text-blue-700 border-blue-200" : "bg-card text-muted-foreground border-border"}`}>
          <input type="checkbox" className="hidden" checked={showProxy} onChange={e => setShowProxy(e.target.checked)} />
          <ShieldCheck size={10} />Proxy ports
        </label>
        <label className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${showSusp ? "bg-red-50 text-red-600 border-red-200" : "bg-card text-muted-foreground border-border"}`}>
          <input type="checkbox" className="hidden" checked={showSusp} onChange={e => setShowSusp(e.target.checked)} />
          <AlertCircle size={10} />Suspicious
        </label>
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-card text-xs text-muted-foreground">
          <Search size={10} />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search port / process…" className="bg-transparent outline-none w-36 placeholder:text-muted-foreground/50" />
        </div>
        <span className="text-xs text-muted-foreground ml-auto">{filtered.length} results</span>
      </div>
      <Card className="overflow-hidden">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-muted/40 border-b border-border">
              {["Proto","Address","Port","State","PID","Process","Service","Reachability","Flags"].map(h => (
                <th key={h} className="text-left px-3 py-2.5 text-muted-foreground font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((p, i) => (
              <tr key={`${p.proto}-${p.port}`} className={`border-b border-border last:border-0 hover:bg-muted/20 ${i % 2 === 1 ? "bg-muted/10" : ""} ${p.isSuspicious ? "bg-red-50/30" : ""}`}>
                <td className="px-3 py-2.5 font-mono font-semibold text-blue-600">{p.proto}</td>
                <td className="px-3 py-2.5 font-mono text-muted-foreground">{p.addr}</td>
                <td className="px-3 py-2.5 font-mono font-semibold">{p.port}</td>
                <td className="px-3 py-2.5"><span className="px-1.5 py-0.5 rounded text-xs bg-green-50 text-green-700 font-mono">{p.state}</span></td>
                <td className="px-3 py-2.5 font-mono text-muted-foreground">{p.pid}</td>
                <td className="px-3 py-2.5 font-mono">{p.process}</td>
                <td className="px-3 py-2.5 text-muted-foreground">{p.service}</td>
                <td className="px-3 py-2.5"><StatusChip status={p.reachability} size="xs" /></td>
                <td className="px-3 py-2.5">
                  <div className="flex gap-1 flex-wrap">
                    {p.isPublic    && <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 text-xs">public</span>}
                    {p.isProxy     && <span className="px-1.5 py-0.5 rounded bg-purple-50 text-purple-600 text-xs">proxy</span>}
                    {p.isSuspicious && <span className="px-1.5 py-0.5 rounded bg-red-50 text-red-600 text-xs">suspicious</span>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

// ─── Proxy Page ───────────────────────────────────────────────────────────────
function ProxyPage() {
  return (
    <div className="space-y-4">
      <SectionHeader title="Proxy / Tunnel Detection" subtitle="Environment proxies, system proxies, and detected proxy/tunnel applications" />

      <div className="grid grid-cols-2 gap-4">
        <Card className="p-4">
          <h3 className="text-xs font-semibold text-foreground mb-3 flex items-center gap-1.5"><Terminal size={12} className="text-muted-foreground" />Environment Proxy</h3>
          <div className="space-y-2 text-xs">
            {[["HTTP_PROXY","(not set)"],["HTTPS_PROXY","(not set)"],["ALL_PROXY","(not set)"],["NO_PROXY","(not set)"]].map(([k,v]) => (
              <div key={k} className="flex justify-between items-center py-1.5 border-b border-border last:border-0">
                <span className="font-mono text-muted-foreground">{k}</span>
                <span className={`font-mono ${v === "(not set)" ? "text-muted-foreground/50" : "text-foreground"}`}>{v}</span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="text-xs font-semibold text-foreground mb-3 flex items-center gap-1.5"><Monitor size={12} className="text-muted-foreground" />System Proxy (macOS)</h3>
          <div className="space-y-2 text-xs">
            {[["HTTP Proxy","Disabled"],["HTTPS Proxy","Disabled"],["SOCKS Proxy","Disabled"],["PAC URL","(not set)"]].map(([k,v]) => (
              <div key={k} className="flex justify-between items-center py-1.5 border-b border-border last:border-0">
                <span className="text-muted-foreground">{k}</span>
                <span className={`font-mono ${v === "Disabled" || v === "(not set)" ? "text-muted-foreground/50" : "text-foreground"}`}>{v}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <h3 className="text-xs font-semibold text-foreground">Detected Proxy &amp; Tunnel Applications</h3>
          <Btn size="xs"><RefreshCw size={10} />Re-scan</Btn>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-muted/40 border-b border-border">
                {["Application","Type","Protocol","Status","Port","PID","Actions"].map(h => (
                  <th key={h} className="text-left px-3 py-2.5 text-muted-foreground font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PROXY_APPS.map((a, i) => (
                <tr key={a.name} className={`border-b border-border last:border-0 hover:bg-muted/20 ${i % 2 === 1 ? "bg-muted/10" : ""}`}>
                  <td className="px-3 py-2.5 font-semibold">{a.name}</td>
                  <td className="px-3 py-2.5">
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${a.type === "proxy" ? "bg-purple-50 text-purple-700" : a.type === "tunnel" ? "bg-amber-50 text-amber-700" : "bg-blue-50 text-blue-700"}`}>{a.type}</span>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-muted-foreground">{a.proto}</td>
                  <td className="px-3 py-2.5">
                    {a.running
                      ? <span className="inline-flex items-center gap-1 text-green-700 font-medium"><span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />Running</span>
                      : <span className="text-muted-foreground/60">Not detected</span>}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-muted-foreground">:{a.port}</td>
                  <td className="px-3 py-2.5 font-mono text-muted-foreground">{a.pid ?? "—"}</td>
                  <td className="px-3 py-2.5">
                    {a.running ? (
                      <div className="flex gap-1">
                        <Btn size="xs"><Activity size={10} />Test Direct</Btn>
                        <Btn size="xs" variant="ghost">via HTTP</Btn>
                        <Btn size="xs" variant="ghost">via SOCKS</Btn>
                      </div>
                    ) : (
                      <span className="text-muted-foreground/40 text-xs">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="flex gap-3">
        <Btn><Activity size={12} />Test Direct</Btn>
        <Btn><ShieldCheck size={12} />Test via HTTP Proxy</Btn>
        <Btn><ShieldCheck size={12} />Test via SOCKS Proxy</Btn>
        <Btn variant="primary"><GitMerge size={12} />Compare Direct vs Proxy</Btn>
      </div>
    </div>
  );
}

// ─── Reachability Page ────────────────────────────────────────────────────────
function ReachabilityPage() {
  const domestic = REACH_ROWS.filter(r => ["baidu.com","163.com","aliyun.com"].includes(r.target));
  const global   = REACH_ROWS.filter(r => !["baidu.com","163.com","aliyun.com"].includes(r.target));
  const domOK    = domestic.filter(r => r.verdict === "OK").length;
  const globOK   = global.filter(r => r.verdict === "OK").length;

  const cols: { key: keyof ReachRow; label: string }[] = [
    { key:"dns",   label:"DNS"   },
    { key:"icmp",  label:"ICMP"  },
    { key:"tcp80", label:"TCP 80"},
    { key:"tcp443",label:"TCP 443"},
    { key:"http",  label:"HTTP"  },
    { key:"https", label:"HTTPS" },
    { key:"proxy", label:"Proxy" },
  ];

  return (
    <div className="space-y-4">
      <SectionHeader title="Reachability Matrix" subtitle="Multi-protocol reachability probes for domestic and global targets" />

      <div className="grid grid-cols-2 gap-4">
        <Card className="px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Domestic Reachability</p>
              <p className="text-lg font-semibold text-foreground mt-0.5">{domOK}/{domestic.length} Targets OK</p>
            </div>
            <StatusChip status={domOK === domestic.length ? "OK" : "Warning"} />
          </div>
          <p className="text-xs text-muted-foreground mt-1 font-mono">baidu.com · 163.com · aliyun.com</p>
        </Card>
        <Card className="px-4 py-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground font-medium">Global Reachability</p>
              <p className="text-lg font-semibold text-foreground mt-0.5">{globOK}/{global.length} Targets OK</p>
            </div>
            <StatusChip status={globOK === global.length ? "OK" : globOK > global.length / 2 ? "Warning" : "Degraded"} />
          </div>
          <p className="text-xs text-muted-foreground mt-1 font-mono">bing · google · youtube · github · …</p>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-muted/40 border-b border-border">
                <th className="text-left px-4 py-2.5 text-muted-foreground font-medium">Target</th>
                {cols.map(c => <th key={c.key} className="text-center px-3 py-2.5 text-muted-foreground font-medium">{c.label}</th>)}
                <th className="text-center px-4 py-2.5 text-muted-foreground font-medium">Verdict</th>
              </tr>
            </thead>
            <tbody>
              {REACH_ROWS.map((r, i) => (
                <tr key={r.target} className={`border-b border-border last:border-0 hover:bg-muted/20 ${i % 2 === 1 ? "bg-muted/10" : ""}`}>
                  <td className="px-4 py-2.5 font-mono font-medium text-foreground">{r.target}</td>
                  {cols.map(c => (
                    <td key={c.key} className="px-3 py-2.5 text-center">
                      <ProbeCell r={r[c.key] as ProbeResult} />
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-center"><StatusChip status={r.verdict} size="xs" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

// ─── Tasks Page ───────────────────────────────────────────────────────────────
const TASK_JSON = `{
  "task_id": "TSK-003",
  "profile": "DNS Check",
  "status": "completed",
  "started_at": "2025-07-15T14:30:05Z",
  "duration_ms": 8142,
  "findings": [
    {
      "severity": "critical",
      "type": "dns_pollution",
      "domain": "google.com",
      "system_ip": "203.208.40.1",
      "expected_ip": "142.250.80.46"
    },
    {
      "severity": "critical",
      "type": "dns_blocked",
      "domain": "youtube.com",
      "system_response": "NXDOMAIN"
    }
  ]
}`;

const TIMELINE = [
  { t:"14:30:05.001", event:"Task started", ok:true },
  { t:"14:30:05.210", event:"Probing system DNS (192.168.1.1)", ok:true },
  { t:"14:30:05.830", event:"Probing gateway DNS (192.168.1.1)", ok:true },
  { t:"14:30:06.112", event:"Probing 1.1.1.1 (Cloudflare)", ok:true },
  { t:"14:30:06.290", event:"Probing 8.8.8.8 (Google)", ok:true },
  { t:"14:30:07.044", event:"Probing DoH Cloudflare", ok:true },
  { t:"14:30:07.630", event:"Probing DoH Google", ok:true },
  { t:"14:30:07.901", event:"Comparing results — pollution detected", ok:false },
  { t:"14:30:08.143", event:"Generating recommendations", ok:true },
  { t:"14:30:08.147", event:"Task completed", ok:true },
];

function TasksPage() {
  const [selected, setSelected] = useState<typeof TASKS[0] | null>(null);
  const [rawExpanded, setRawExpanded] = useState(false);

  return (
    <div className="flex gap-4 h-full">
      <div className="flex-1 min-w-0 space-y-4">
        <SectionHeader title="Diagnostic Tasks" subtitle="History of diagnostic runs with results and recommendations" />
        <div className="flex gap-2">
          <Btn variant="primary" size="sm"><Play size={12} />New Quick Check</Btn>
          <Btn size="sm"><Play size={12} />New Full Check</Btn>
          <Btn size="sm"><Activity size={12} />DNS Check</Btn>
          <Btn size="sm"><Radio size={12} />Gateway Check</Btn>
        </div>
        <Card className="overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-muted/40 border-b border-border">
                {["Task ID","Profile","Status","Progress","Started","Duration","Summary","Actions"].map(h => (
                  <th key={h} className="text-left px-3 py-2.5 text-muted-foreground font-medium">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {TASKS.map(t => (
                <tr key={t.id} className={`border-b border-border last:border-0 hover:bg-muted/20 cursor-pointer ${selected?.id === t.id ? "bg-blue-50/40" : ""}`} onClick={() => setSelected(t)}>
                  <td className="px-3 py-3 font-mono font-semibold text-blue-600">{t.id}</td>
                  <td className="px-3 py-3 font-medium">{t.profile}</td>
                  <td className="px-3 py-3">
                    {t.status === "Running"
                      ? <span className="inline-flex items-center gap-1 text-blue-600 font-medium"><span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />Running</span>
                      : t.status === "Completed"
                      ? <span className="inline-flex items-center gap-1 text-green-700 font-medium"><CheckCircle2 size={12} className="text-green-500" />Completed</span>
                      : <span className="inline-flex items-center gap-1 text-red-600 font-medium"><XCircle size={12} />Failed</span>}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-20 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${t.status === "Running" ? "bg-blue-400 animate-pulse" : "bg-green-400"}`} style={{ width: `${t.progress}%` }} />
                      </div>
                      <span className="font-mono text-muted-foreground">{t.progress}%</span>
                    </div>
                  </td>
                  <td className="px-3 py-3 text-muted-foreground">{t.startedAt}</td>
                  <td className="px-3 py-3 font-mono text-muted-foreground">{t.duration}</td>
                  <td className="px-3 py-3 text-muted-foreground max-w-xs truncate">{t.summary}</td>
                  <td className="px-3 py-3">
                    <div className="flex gap-1">
                      {t.status === "Running" && <Btn size="xs" variant="danger"><Square size={10} />Cancel</Btn>}
                      <Btn size="xs"><RefreshCw size={10} />Re-run</Btn>
                      <Btn size="xs" variant="ghost"><Download size={10} /></Btn>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      {/* Task Detail Drawer */}
      {selected && (
        <Card className="w-80 flex-shrink-0 flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-border flex items-center justify-between">
            <div>
              <span className="font-mono text-sm font-semibold text-foreground">{selected.id}</span>
              <p className="text-xs text-muted-foreground">{selected.profile}</p>
            </div>
            <button className="p-1 rounded hover:bg-accent" onClick={() => setSelected(null)}><X size={14} /></button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {/* Summary */}
            <div className="px-4 py-3 border-b border-border">
              <p className="text-xs font-semibold text-foreground mb-1">Summary</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{selected.summary}</p>
              <div className="flex gap-3 mt-2 text-xs">
                <span className="text-muted-foreground">Findings: <span className="font-semibold text-foreground">{selected.findings}</span></span>
                <span className="text-muted-foreground">Warnings: <span className="font-semibold text-amber-600">{selected.warnings}</span></span>
              </div>
            </div>

            {/* Timeline */}
            <div className="px-4 py-3 border-b border-border">
              <p className="text-xs font-semibold text-foreground mb-2">Result Timeline</p>
              <div className="space-y-1.5">
                {TIMELINE.map((ev, i) => (
                  <div key={i} className="flex items-start gap-2">
                    {ev.ok ? <CheckCircle2 size={12} className="text-green-500 flex-shrink-0 mt-0.5" /> : <AlertTriangle size={12} className="text-amber-500 flex-shrink-0 mt-0.5" />}
                    <div className="flex-1 min-w-0">
                      <span className="font-mono text-xs text-muted-foreground">{ev.t}</span>
                      <p className="text-xs text-foreground leading-snug">{ev.event}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Raw JSON */}
            <div className="px-4 py-3">
              <button className="w-full flex items-center justify-between text-xs font-semibold text-foreground mb-2" onClick={() => setRawExpanded(v => !v)}>
                Raw JSON
                {rawExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
              {rawExpanded && (
                <pre className="text-xs font-mono bg-gray-950 text-green-400 rounded-lg p-3 overflow-x-auto leading-relaxed text-[10px]">{TASK_JSON}</pre>
              )}
            </div>
          </div>

          <div className="px-4 py-3 border-t border-border flex gap-2">
            <Btn size="xs" variant="primary"><RefreshCw size={10} />Re-run</Btn>
            <Btn size="xs"><Download size={10} />Export JSON</Btn>
          </div>
        </Card>
      )}
    </div>
  );
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────
const NAV: { id: Page; label: string; icon: React.ReactNode }[] = [
  { id:"dashboard",    label:"Dashboard",     icon:<LayoutDashboard size={15} /> },
  { id:"topology",     label:"Topology",      icon:<Network size={15} /> },
  { id:"interfaces",   label:"Interfaces",    icon:<Wifi size={15} /> },
  { id:"gateway",      label:"Gateway",       icon:<Radio size={15} /> },
  { id:"dns",          label:"DNS",           icon:<Database size={15} /> },
  { id:"ports",        label:"Ports",         icon:<Server size={15} /> },
  { id:"proxy",        label:"Proxy / Tunnel",icon:<ShieldCheck size={15} /> },
  { id:"reachability", label:"Reachability",  icon:<Globe size={15} /> },
  { id:"tasks",        label:"Tasks",         icon:<Activity size={15} /> },
];

function Sidebar({ active, onNav }: { active: Page; onNav: (p: Page) => void }) {
  return (
    <aside className="w-52 flex-shrink-0 bg-card border-r border-border flex flex-col h-full">
      <div className="px-4 py-4 border-b border-border">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-blue-500 flex items-center justify-center">
            <Layers size={14} className="text-white" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground leading-tight">NetProbe</p>
            <p className="text-xs text-muted-foreground leading-tight">Agent v1.2.0</p>
          </div>
        </div>
        <div className="mt-2.5 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
          <span className="text-xs text-green-600 font-medium">Agent running</span>
          <span className="text-xs text-muted-foreground ml-auto font-mono">:1078</span>
        </div>
      </div>
      <nav className="flex-1 px-2 py-3 overflow-y-auto">
        <div className="space-y-0.5">
          {NAV.map(item => (
            <button key={item.id} onClick={() => onNav(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                active === item.id
                  ? "bg-blue-50 text-blue-600 font-semibold"
                  : "text-muted-foreground hover:text-foreground hover:bg-accent"
              }`}>
              {item.icon}
              <span className="text-xs font-medium truncate">{item.label}</span>
              {active === item.id && <ChevronRight size={12} className="ml-auto opacity-60" />}
            </button>
          ))}
        </div>
      </nav>
      <div className="px-4 py-3 border-t border-border">
        <div className="text-xs text-muted-foreground space-y-0.5">
          <p className="font-mono">macbook-pro.local</p>
          <p className="font-mono text-muted-foreground/60">192.168.1.105</p>
        </div>
      </div>
    </aside>
  );
}

// ─── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [page, setPage] = useState<Page>("dashboard");

  const PAGE_TITLES: Record<Page, string> = {
    dashboard:    "Dashboard",
    topology:     "Network Topology",
    interfaces:   "Network Interfaces",
    gateway:      "Gateway Diagnostics",
    dns:          "DNS Diagnostics",
    ports:        "Listening Ports",
    proxy:        "Proxy / Tunnel",
    reachability: "Reachability Matrix",
    tasks:        "Diagnostic Tasks",
  };

  return (
    <div className="flex h-screen bg-background overflow-hidden" style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}>
      <Sidebar active={page} onNav={setPage} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        <header className="flex-shrink-0 bg-card border-b border-border px-5 py-3 flex items-center gap-3">
          <h1 className="text-sm font-semibold text-foreground">{PAGE_TITLES[page]}</h1>
          <span className="text-border">·</span>
          <span className="text-xs text-muted-foreground">macbook-pro.local</span>
          <div className="ml-auto flex items-center gap-2">
            <Btn variant="ghost" size="xs"><RefreshCw size={11} />Refresh</Btn>
            <Btn size="xs"><HelpCircle size={11} />Help</Btn>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-5">
          {page === "dashboard"    && <DashboardPage />}
          {page === "topology"     && <TopologyPage />}
          {page === "interfaces"   && <InterfacesPage />}
          {page === "gateway"      && <GatewayPage />}
          {page === "dns"          && <DNSPage />}
          {page === "ports"        && <PortsPage />}
          {page === "proxy"        && <ProxyPage />}
          {page === "reachability" && <ReachabilityPage />}
          {page === "tasks"        && <TasksPage />}
        </main>
      </div>
    </div>
  );
}
