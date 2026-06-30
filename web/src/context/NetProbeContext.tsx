import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, pollTask } from "../lib/api";
import {
  buildDashboardSummary,
  buildFindings,
  buildTopology,
  mapDnsResults,
  mapGatewayResults,
  mapInterfaces,
  mapPorts,
  mapProxyApps,
  mapReachability,
  mapTask,
} from "../lib/mappers";
import type {
  AgentInfo,
  ApiHost,
  ApiProxies,
  DashboardSummary,
  DNSRowView,
  GatewayTestView,
  InterfaceView,
  PortView,
  ProxyAppView,
  ReachRowView,
  TaskView,
  TopoNodeView,
} from "../lib/types";

type DiagnosticType = "quick" | "full" | "dns" | "gateway" | "reachability";

interface NetProbeState {
  loading: boolean;
  error: string | null;
  agent: AgentInfo;
  interfaces: InterfaceView[];
  gateways: GatewayTestView[];
  dnsRows: DNSRowView[];
  ports: PortView[];
  proxyApps: ProxyAppView[];
  reachRows: ReachRowView[];
  tasks: TaskView[];
  dashboard: DashboardSummary;
  topology: { nodes: TopoNodeView[]; edges: [string, string][] };
  findings: { level: string; title: string; body: string }[];
  proxies: ApiProxies | null;
  checkData: unknown;
  resolvers: string[];
  running: boolean;
  lastScan: string | null;
  refresh: () => Promise<void>;
  runDiagnostic: (type: DiagnosticType) => Promise<void>;
  exportAll: () => void;
}

const NetProbeContext = createContext<NetProbeState | null>(null);

const TASKS_KEY = "netprobe.tasks";

function loadStoredTasks(): TaskView[] {
  try {
    const raw = sessionStorage.getItem(TASKS_KEY);
    return raw ? (JSON.parse(raw) as TaskView[]) : [];
  } catch {
    return [];
  }
}

function saveTasks(tasks: TaskView[]) {
  sessionStorage.setItem(TASKS_KEY, JSON.stringify(tasks.slice(0, 20)));
}

export function NetProbeProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [lastScan, setLastScan] = useState<string | null>(null);

  const [health, setHealth] = useState<{ version: string; timestamp: string; status: string } | null>(null);
  const [host, setHost] = useState<ApiHost | null>(null);
  const [interfaces, setInterfaces] = useState<InterfaceView[]>([]);
  const [gateways, setGateways] = useState<GatewayTestView[]>([]);
  const [dnsRows, setDnsRows] = useState<DNSRowView[]>([]);
  const [ports, setPorts] = useState<PortView[]>([]);
  const [proxyApps, setProxyApps] = useState<ProxyAppView[]>([]);
  const [reachRows, setReachRows] = useState<ReachRowView[]>([]);
  const [tasks, setTasks] = useState<TaskView[]>(loadStoredTasks);
  const [proxies, setProxies] = useState<ApiProxies | null>(null);
  const [checkData, setCheckData] = useState<unknown>(null);
  const [resolvers, setResolvers] = useState<string[]>([]);

  const mounted = useRef(true);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      const [hl, ho, ifs, routes, pts, px] = await Promise.all([
        api.health(),
        api.host(),
        api.interfaces(),
        api.routes(),
        api.ports(),
        api.proxies(),
      ]);
      if (!mounted.current) return;

      const resolverList = resolvers.length ? resolvers : ["127.0.0.53"];

      setHealth(hl);
      setHost(ho);
      setInterfaces(mapInterfaces(ifs, routes, resolverList));
      setPorts(mapPorts(pts));
      setProxies(px);
      setProxyApps(mapProxyApps(px, pts));
      setLastScan(hl.timestamp);
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "Failed to connect to agent");
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, [resolvers]);

  const runDiagnostic = useCallback(async (type: DiagnosticType) => {
    setRunning(true);
    setError(null);
    try {
      const started = await api.startDiagnostic(type);
      const pending: TaskView = mapTask(started);
      setTasks((prev) => {
        const next = [pending, ...prev.filter((t) => t.id !== pending.id)];
        saveTasks(next);
        return next;
      });

      const { task, results } = await pollTask(started.id, (t) => {
        const view = mapTask(t);
        setTasks((prev) => prev.map((x) => (x.id === view.id ? { ...view, raw: x.raw } : x)));
      });

      const completed = mapTask(task, results);
      setTasks((prev) => {
        const next = [completed, ...prev.filter((t) => t.id !== completed.id)];
        saveTasks(next);
        return next;
      });

      if (type === "quick" || type === "full") {
        setCheckData(results);
        const r = results as { resolvers?: string[]; routes?: unknown[]; gateway_diag?: unknown; dns?: unknown; reachability?: unknown };
        if (r.resolvers) setResolvers(r.resolvers);
        if (r.gateway_diag) setGateways(mapGatewayResults(r.gateway_diag));
        if (type === "full") {
          if (r.dns) setDnsRows(mapDnsResults(r.dns, r.resolvers?.[0] ?? "127.0.0.53"));
          if (r.reachability) setReachRows(mapReachability(r.reachability));
        }
        const ifs = await api.interfaces();
        const routes = await api.routes();
        setInterfaces(mapInterfaces(ifs, routes, r.resolvers ?? resolvers));
      } else if (type === "dns") {
        setDnsRows(mapDnsResults(results, resolvers[0] ?? "127.0.0.53"));
      } else if (type === "gateway") {
        setGateways(mapGatewayResults(results));
      } else if (type === "reachability") {
        setReachRows(mapReachability(results));
      }

      setLastScan(new Date().toISOString());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Diagnostic failed");
    } finally {
      setRunning(false);
    }
  }, [resolvers]);

  useEffect(() => {
    mounted.current = true;
    refresh();
    return () => {
      mounted.current = false;
    };
  }, [refresh]);

  const agent: AgentInfo = useMemo(
    () => ({
      hostname: host?.hostname ?? "—",
      ip: interfaces.find((i) => i.isDefault)?.ipv4?.split("/")[0] ?? "—",
      version: health?.version ?? host?.version ?? "—",
      healthy: health?.status === "ok",
      timestamp: health?.timestamp ?? "",
    }),
    [host, health, interfaces],
  );

  const dashboard = useMemo(
    () => buildDashboardSummary(host, interfaces, gateways, dnsRows, ports, proxies, reachRows),
    [host, interfaces, gateways, dnsRows, ports, proxies, reachRows],
  );

  const topology = useMemo(
    () => buildTopology(host, interfaces, gateways, resolvers, reachRows, ports, proxyApps),
    [host, interfaces, gateways, resolvers, reachRows, ports, proxyApps],
  );

  const findings = useMemo(() => buildFindings(dnsRows, ports), [dnsRows, ports]);

  const exportAll = useCallback(() => {
    const blob = new Blob(
      [
        JSON.stringify(
          { agent, interfaces, gateways, dnsRows, ports, proxyApps, reachRows, tasks, checkData },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `netprobe-export-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [agent, interfaces, gateways, dnsRows, ports, proxyApps, reachRows, tasks, checkData]);

  const value: NetProbeState = {
    loading,
    error,
    agent,
    interfaces,
    gateways,
    dnsRows,
    ports,
    proxyApps,
    reachRows,
    tasks,
    dashboard,
    topology,
    findings,
    proxies,
    checkData,
    resolvers,
    running,
    lastScan,
    refresh,
    runDiagnostic,
    exportAll,
  };

  return <NetProbeContext.Provider value={value}>{children}</NetProbeContext.Provider>;
}

export function useNetProbe(): NetProbeState {
  const ctx = useContext(NetProbeContext);
  if (!ctx) throw new Error("useNetProbe must be used within NetProbeProvider");
  return ctx;
}
