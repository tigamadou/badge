import { BACKUP_SCHEDULE_INTERVAL_MS, PURGE_INTERVAL_MS, SUBSCRIPTION_SWEEP_INTERVAL_MS } from "./constants";
import type { WorkerConfig } from "./config";
import { purgeOldJobs, recoverStaleJobs } from "./maintenance";
import { processBatch, type BatchSummary } from "./process-batch";
import { runSubscriptionSweep } from "./subscription-sweep";
import { purgeReadNotifications } from "@/lib/notifications/retention";
import {
  claimGeneration,
  recoverStaleGenerations,
  releaseGeneration,
  runGeneration,
} from "@/lib/print-sheets/run-generation";
import { requestScheduledBackup } from "@/lib/backups/backups";
import { claimBackup, recoverStaleBackups, releaseBackup, runBackup } from "@/lib/backups/run-backup";
import { purgeFailedBackups } from "@/lib/backups/retention";

export type WorkerLog = (message: string, meta?: Record<string, unknown>) => void;
export type WorkerDeps = {
  processBatch: typeof processBatch;
  recoverStaleJobs: typeof recoverStaleJobs;
  purgeOldJobs: typeof purgeOldJobs;
  purgeReadNotifications: typeof purgeReadNotifications;
  runSubscriptionSweep: typeof runSubscriptionSweep;
  printSheets: {
    claim: typeof claimGeneration;
    release: typeof releaseGeneration;
    run: typeof runGeneration;
    recover: typeof recoverStaleGenerations;
  };
  backups: {
    claim: typeof claimBackup;
    release: typeof releaseBackup;
    run: typeof runBackup;
    recover: typeof recoverStaleBackups;
    schedule: typeof requestScheduledBackup;
    purgeFailed: typeof purgeFailedBackups;
  };
};

export function createWorkerLoop(opts: {
  workerId: string;
  config: WorkerConfig;
  log?: WorkerLog;
  deps?: Partial<WorkerDeps>;
}) {
  const { workerId, config } = opts;
  const log: WorkerLog = opts.log ?? (() => {});
  const deps: WorkerDeps = {
    processBatch,
    recoverStaleJobs,
    purgeOldJobs,
    purgeReadNotifications,
    runSubscriptionSweep,
    printSheets: {
      claim: claimGeneration,
      release: releaseGeneration,
      run: runGeneration,
      recover: recoverStaleGenerations,
    },
    backups: {
      claim: claimBackup,
      release: releaseBackup,
      run: runBackup,
      recover: recoverStaleBackups,
      schedule: requestScheduledBackup,
      purgeFailed: purgeFailedBackups,
    },
    ...opts.deps,
  };

  let stopping = false;
  let lastPurgeAt: number | null = null;
  let lastSweepAt: number | null = null;
  let current: Promise<unknown> = Promise.resolve();
  let wake: (() => void) | null = null;
  // Generation d'impression en cours dans ce worker : une seule a la fois, jamais attendue.
  let generation: Promise<unknown> | null = null;
  let generationId: string | null = null;
  // Sauvegarde en cours : une seule a la fois, creneau independant de celui des planches, jamais attendue.
  let backup: Promise<unknown> | null = null;
  let backupId: string | null = null;
  let lastScheduleAt: number | null = null;

  // Un journal defaillant ne doit jamais faire echouer une generation ni l'envoi des emails.
  function safeLog(message: string, meta?: Record<string, unknown>): void {
    try {
      log(message, meta);
    } catch {
      // ignore
    }
  }

  // Reprise des orphelines, puis lancement (sans attente) d'une generation si le worker est libre.
  // Une erreur ici ne doit jamais bloquer l'envoi des emails.
  async function dispatchGeneration(now: Date): Promise<void> {
    try {
      const recovered = await deps.printSheets.recover(now);
      if (recovered > 0) safeLog("[worker] recovered stale print generations", { recovered });
      // Arret demande : aucune nouvelle reservation (elle serait a rendre aussitot).
      if (generation || stopping) return;
      const claimed = await deps.printSheets.claim({ workerId, now });
      if (!claimed) return;
      safeLog("[worker] print generation started", { id: claimed.id });
      const promise: Promise<unknown> = deps.printSheets
        .run(claimed.id, workerId)
        .then((outcome) => safeLog("[worker] print generation finished", { id: claimed.id, outcome }))
        .catch((err) =>
          safeLog("[worker] print generation crashed", {
            id: claimed.id,
            error: err instanceof Error ? err.message : String(err),
          }),
        )
        .finally(() => {
          generation = null;
          generationId = null;
        });
      generation = promise;
      generationId = claimed.id;
    } catch (err) {
      safeLog("[worker] print generation dispatch failed", {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // Planification (au plus une fois par minute), reprise des orphelines, puis lancement (sans attente)
  // d'une sauvegarde si le worker est libre. Une erreur ici ne bloque ni les e-mails ni les planches.
  async function dispatchBackup(now: Date): Promise<void> {
    try {
      if (lastScheduleAt === null || now.getTime() - lastScheduleAt >= BACKUP_SCHEDULE_INTERVAL_MS) {
        lastScheduleAt = now.getTime();
        const scheduled = await deps.backups.schedule(now);
        if (scheduled) safeLog("[worker] backup scheduled", { id: scheduled.id });
      }
      const recovered = await deps.backups.recover(now);
      if (recovered > 0) safeLog("[worker] recovered stale backups", { recovered });
      if (backup || stopping) return;
      const claimed = await deps.backups.claim({ workerId, now });
      if (!claimed) return;
      safeLog("[worker] backup started", { id: claimed.id });
      const promise: Promise<unknown> = deps.backups
        .run(claimed.id, workerId)
        .then((outcome) => safeLog("[worker] backup finished", { id: claimed.id, outcome }))
        .catch((err) =>
          safeLog("[worker] backup crashed", {
            id: claimed.id,
            error: err instanceof Error ? err.message : String(err),
          }),
        )
        .finally(() => {
          backup = null;
          backupId = null;
        });
      backup = promise;
      backupId = claimed.id;
    } catch (err) {
      safeLog("[worker] backup dispatch failed", { error: err instanceof Error ? err.message : String(err) });
    }
  }

  // `printSheets: false` (mode --once) : ni reprise ni reservation de generation, qu'un processus
  // qui s'arrete aussitot laisserait a moitie faite ; meme chose pour `backups: false` (une sauvegarde dure
  // des minutes et ne doit jamais etre abandonnee en cours de route).
  async function runOnce(
    now: Date = new Date(),
    opts: { printSheets?: boolean; backups?: boolean } = {},
  ): Promise<BatchSummary> {
    const recovered = await deps.recoverStaleJobs(now);
    if (recovered > 0) log("[worker] recovered stale jobs", { recovered });
    if (lastPurgeAt === null || now.getTime() - lastPurgeAt >= PURGE_INTERVAL_MS) {
      lastPurgeAt = now.getTime();
      const purged = await deps.purgeOldJobs(now);
      if (purged > 0) log("[worker] purged old jobs", { purged });
      const purgedNotifications = await deps.purgeReadNotifications(now);
      if (purgedNotifications > 0) {
        log("[worker] purged read notifications", { purged: purgedNotifications });
      }
      try {
        const purgedBackups = await deps.backups.purgeFailed(now);
        if (purgedBackups > 0) log("[worker] purged failed backups", { purged: purgedBackups });
      } catch (err) {
        safeLog("[worker] backup purge failed", { error: err instanceof Error ? err.message : String(err) });
      }
    }
    if (lastSweepAt === null || now.getTime() - lastSweepAt >= SUBSCRIPTION_SWEEP_INTERVAL_MS) {
      lastSweepAt = now.getTime();
      const sweep = await deps.runSubscriptionSweep(now);
      if (sweep.settled + sweep.reminded + sweep.reconciled + sweep.expired > 0) {
        log("[worker] subscription sweep", { ...sweep });
      }
    }
    if (opts.printSheets !== false) await dispatchGeneration(now);
    if (opts.backups !== false) await dispatchBackup(now);
    return deps.processBatch({ workerId, limit: config.emailConcurrency, now });
  }

  // Attente interruptible par stop().
  function idle(): Promise<void> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        wake = null;
        resolve();
      }, config.pollIntervalMs);
      wake = () => {
        clearTimeout(timer);
        wake = null;
        resolve();
      };
    });
  }

  async function tick(): Promise<void> {
    try {
      const summary = await runOnce();
      if (summary.claimed > 0) log("[worker] batch", { ...summary });
    } catch (err) {
      log("[worker] tick failed", { error: err instanceof Error ? err.message : String(err) });
    }
  }

  async function start(): Promise<void> {
    while (!stopping) {
      current = tick();
      await current;
      if (!stopping) await idle();
    }
  }

  async function stop(): Promise<void> {
    stopping = true;
    wake?.();
    await current;
    // La generation en cours n'est pas attendue : on rend sa reservation pour qu'un autre worker
    // la prenne tout de suite (le run detache ne pourra plus rien ecrire).
    const id = generationId;
    if (id) {
      try {
        const released = await deps.printSheets.release(id, workerId);
        safeLog("[worker] print generation released", { id, released });
      } catch (err) {
        safeLog("[worker] print generation release failed", {
          id,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    const bid = backupId;
    if (bid) {
      try {
        const released = await deps.backups.release(bid, workerId);
        safeLog("[worker] backup released", { id: bid, released });
      } catch (err) {
        safeLog("[worker] backup release failed", {
          id: bid,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  return { runOnce, start, stop };
}
