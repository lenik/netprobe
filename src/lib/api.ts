import type { ApiHealth, ApiHost, ApiInterface, ApiPort, ApiProxies, ApiRoute, ApiTask } from "./types";

const API_BASE = import.meta.env.VITE_API_BASE ?? "";
const TOKEN = import.meta.env.VITE_API_TOKEN ?? "";

function headers(): HeadersInit {
  const h: Record<string, string> = { Accept: "application/json" };
  if (TOKEN) h["Authorization"] = `Bearer ${TOKEN}`;
  return h;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...headers(), ...(init?.headers as Record<string, string>) },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `HTTP ${res.status} ${path}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<ApiHealth>("/api/v1/health"),
  host: () => request<ApiHost>("/api/v1/host"),
  interfaces: () => request<ApiInterface[]>("/api/v1/interfaces"),
  routes: () => request<ApiRoute[]>("/api/v1/routes"),
  ports: () => request<ApiPort[]>("/api/v1/ports"),
  proxies: () => request<ApiProxies>("/api/v1/proxies"),

  startDiagnostic: (type: string, body?: Record<string, unknown>) =>
    request<ApiTask>("/api/v1/diagnostics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type, ...body }),
    }),

  getTask: (id: string) => request<ApiTask>(`/api/v1/diagnostics/${id}`),
  getTaskResults: (id: string) => request<unknown>(`/api/v1/diagnostics/${id}/results`),
};

export async function pollTask(
  id: string,
  onProgress?: (task: ApiTask) => void,
  intervalMs = 800,
  timeoutMs = 120000,
): Promise<{ task: ApiTask; results: unknown }> {
  const start = Date.now();
  for (;;) {
    const task = await api.getTask(id);
    onProgress?.(task);
    if (task.status === "completed" || task.status === "failed") {
      const results = await api.getTaskResults(id);
      return { task, results };
    }
    if (Date.now() - start > timeoutMs) {
      throw new Error("Diagnostic task timed out");
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}
