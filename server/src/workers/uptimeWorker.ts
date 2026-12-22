import type { Types } from 'mongoose';
import { AuditLog } from '../models/AuditLog.js';
import { Monitor, type IMonitor, type MonitorStatus } from '../models/Monitor.js';
import { Ticket, computeSlaDueAt } from '../models/Ticket.js';

const PING_TIMEOUT_MS = 5_000;
const WORKER_INTERVAL_MS = 5 * 60 * 1000;

async function fetchWithTimeout(url: string, method: 'HEAD' | 'GET'): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PING_TIMEOUT_MS);
  try {
    return await fetch(url, { method, signal: controller.signal, redirect: 'follow' });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Pings a monitor URL, persists latency/status, and raises an urgent ticket on up -> down transitions.
 */
export async function pingMonitor(monitor: IMonitor, actorId?: Types.ObjectId): Promise<IMonitor> {
  const previousStatus: MonitorStatus = monitor.status;
  const startedAt = Date.now();

  let nextStatus: MonitorStatus = 'down';
  let lastError: string | undefined;

  try {
    let response = await fetchWithTimeout(monitor.url, 'HEAD');
    if (response.status === 405) {
      response = await fetchWithTimeout(monitor.url, 'GET');
    }

    if (response.status >= 200 && response.status < 400) {
      nextStatus = 'up';
    } else {
      lastError = `HTTP ${response.status} ${response.statusText}`.trim();
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      lastError = `Request timed out after ${PING_TIMEOUT_MS}ms`;
    } else {
      lastError = err instanceof Error ? err.message : 'Network error';
    }
  }

  const responseMs = Math.max(1, Date.now() - startedAt);
  monitor.status = nextStatus;
  monitor.lastCheckedAt = new Date();
  monitor.lastResponseMs = responseMs;
  monitor.lastError = nextStatus === 'up' ? undefined : lastError;
  await monitor.save();

  if (previousStatus === 'up' && nextStatus === 'down') {
    const subject = `[DOWN] ${monitor.name} is unreachable`;
    await Promise.all([
      Ticket.create({
        tenantId: monitor.tenantId,
        customerName: 'Uptime Monitor',
        customerEmail: 'monitor@sprintflow.local',
        subject,
        description: `Monitor "${monitor.name}" (${monitor.url}) transitioned from UP to DOWN. Error: ${lastError ?? 'Unreachable'}`,
        priority: 'urgent',
        slaDueAt: computeSlaDueAt('urgent'),
      }),
      AuditLog.create({
        tenantId: monitor.tenantId,
        actorId,
        action: 'monitor.down',
        target: monitor.name,
      }),
    ]);
  }

  return monitor;
}

/**
 * Starts the periodic background uptime worker (every 5 minutes).
 */
export function startUptimeWorker(): NodeJS.Timeout {
  let running = false;

  return setInterval(async () => {
    if (running) return;
    running = true;
    try {
      const monitors = await Monitor.find();
      await Promise.allSettled(monitors.map((monitor) => pingMonitor(monitor)));
    } catch (err) {
      console.error('Uptime worker tick failed:', err);
    } finally {
      running = false;
    }
  }, WORKER_INTERVAL_MS);
}
