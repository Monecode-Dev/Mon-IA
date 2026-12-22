import { MON_LOCAL_URL } from "./monLocal";

export interface MonTerminalStatus {
  ok: boolean;
  supported?: boolean;
  platform?: string;
  shell?: string;
  workspace: string | null;
  activeJobs: number;
  maxActiveJobs: number;
  maxJobMinutes: number;
}

export interface MonTerminalJob {
  jobId: string;
  command: string;
  cwd: string;
  output: string;
  truncated: boolean;
  status: "running" | "completed" | "failed" | "error" | "stopped" | "timeout" | "stopping";
  exitCode: number | null;
  startedAt: number;
  finishedAt: number | null;
}

type Result<T> = { ok: boolean; error?: string; canceled?: boolean } & Partial<T>;

async function localRequest<T>(path: string, init?: RequestInit, timeoutMs = 15000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${MON_LOCAL_URL}${path}`, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      signal: init?.signal ?? controller.signal,
      cache: "no-store",
    });
    const payload = await response.json().catch(() => ({})) as Result<T>;
    if (!response.ok || payload.ok === false) {
      throw new Error(payload.error || `MonLocal respondió ${response.status}.`);
    }
    return payload as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw new Error("La solicitud a MonLocal agotó el tiempo de espera.");
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

export const getMonTerminalStatus = () => localRequest<MonTerminalStatus>("/terminal/status", undefined, 2500);
export const chooseMonTerminalWorkspace = () => localRequest<{ ok: boolean; canceled?: boolean; workspace: string | null }>("/terminal/choose-workspace", { method: "POST", body: "{}" }, 120000);
export const runMonTerminalCommand = (command: string) => localRequest<MonTerminalJob>("/terminal/run", { method: "POST", body: JSON.stringify({ command }) }, 120000);
export const getMonTerminalJob = (jobId: string) => localRequest<MonTerminalJob>(`/terminal/jobs/${encodeURIComponent(jobId)}`, undefined, 5000);
export const stopMonTerminalJob = (jobId: string) => localRequest<{ stopped: boolean }>("/terminal/stop", { method: "POST", body: JSON.stringify({ jobId }) }, 5000);
