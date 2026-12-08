import type { z } from "zod";

export type Duration = number | `${number}${"s" | "m" | "h" | "d"}`;

export type JobContext = {
  /** 1-based attempt number. */
  attempt: number;
  /** Total attempts allowed (retries + 1). */
  maxAttempts: number;
  jobId?: string;
};

export type JobOptions<P> = {
  /** Unique, stable name. Used to find the handler in the worker. */
  name: string;
  /** Optional zod schema; the payload is validated on dispatch and before handling. */
  schema?: z.ZodType<P>;
  /** How many times to retry after the first failure (default 3). */
  retries?: number;
  /** Seconds between retries (exponential when using redis/qstash). Default 10. */
  backoff?: number;
  /** Named queue (redis driver). Default "default". */
  queue?: string;
  handle: (payload: P, ctx: JobContext) => Promise<void> | void;
  /** Called once after the final attempt fails. */
  failed?: (payload: P, error: Error) => Promise<void> | void;
};

export type DispatchOptions = {
  /** Run later: seconds or "10m", "2h", "1d". */
  delay?: Duration;
};

export type Envelope = { name: string; payload: unknown };

export interface QueueDriver {
  push(job: AnyJob, payload: unknown, options: DispatchOptions): Promise<{ id?: string }>;
}

export interface AnyJob {
  name: string;
  options: JobOptions<any>; // eslint-disable-line @typescript-eslint/no-explicit-any
}
