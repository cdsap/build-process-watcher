import * as fs from 'fs';
import * as path from 'path';

export interface DaemonitorConfig {
    stateDir: string;
    binDir: string;
    logFile: string;
    runId: string;
    interval: number;
    backendUrl: string;
    exportToBigquery: boolean;
    predictionMode: string;
    predictionTarget: string;
    predictionThrottleS: number;
    freshnessDiagnostics: boolean;
    sourceCommit?: string;
}

const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
const PROGRESS_CHECKPOINT_INTERVAL = 20;

export const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8'));

export function writeJsonAtomic(file: string, value: unknown): void {
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 2), { mode: 0o600 });
    fs.renameSync(`${file}.tmp`, file);
}

export function daemonitorArtifacts(config: DaemonitorConfig): string[] {
    return ['collector.json', 'raw.jsonl', 'metadata.jsonl', 'outbox.jsonl', 'progress.json', 'done.json', 'monitor.log']
        .map(p => path.join(config.stateDir, p));
}

export class BackendTransport {
    private token = '';
    constructor(private config: DaemonitorConfig) {}

    private async authenticate(): Promise<void> {
        const url = new URL(`${this.config.backendUrl.replace(/\/$/, '')}/auth/run/${encodeURIComponent(this.config.runId)}`);
        if (this.config.exportToBigquery) url.searchParams.set('export_to_bigquery', 'true');
        if (this.config.predictionMode !== 'disabled') url.searchParams.set('prediction_mode', this.config.predictionMode);
        if (this.config.predictionTarget !== 'memory') url.searchParams.set('prediction_target', this.config.predictionTarget);
        url.searchParams.set('prediction_throttle_s', String(this.config.predictionThrottleS));
        const response = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(5000) });
        if (!response.ok) throw new Error(`Run authentication HTTP ${response.status}`);
        const auth = (await response.json()) as { token?: string };
        if (!auth.token) throw new Error('Run authentication returned no token');
        this.token = auth.token;
    }

    async send(payload: unknown): Promise<void> {
        for (let attempt = 0; attempt < 2; attempt++) {
            if (!this.token) await this.authenticate();
            const response = await fetch(`${this.config.backendUrl.replace(/\/$/, '')}/ingest`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(5000),
            });
            if (response.ok) return;
            if (response.status === 401 && attempt === 0) {
                this.token = '';
                continue;
            }
            throw new Error(`Metric ingest HTTP ${response.status}`);
        }
    }
}

function outboxLine(file: string, offset: number): { payload: unknown; next: number } | undefined {
    if (!fs.existsSync(file) || fs.statSync(file).size <= offset) return;
    const fd = fs.openSync(file, 'r');
    try {
        const chunks: Buffer[] = [];
        let position = offset;
        while (true) {
            const buffer = Buffer.alloc(65536);
            const size = fs.readSync(fd, buffer, 0, buffer.length, position);
            if (!size) return; // A partial final line is never acknowledged.
            const newline = buffer.subarray(0, size).indexOf(10);
            chunks.push(buffer.subarray(0, newline < 0 ? size : newline));
            if (newline >= 0) {
                return { payload: JSON.parse(Buffer.concat(chunks).toString('utf8')), next: position + newline + 1 };
            }
            position += size;
        }
    } finally {
        fs.closeSync(fd);
    }
}

export async function flushOutbox(
    config: DaemonitorConfig,
    timeoutMs = 15000,
    transport = new BackendTransport(config),
    retryDelayMs = 250
): Promise<boolean> {
    if (!config.backendUrl) return true;
    const progress = path.join(config.stateDir, 'progress.json');
    const file = path.join(config.stateDir, 'outbox.jsonl');
    const previous = fs.existsSync(progress) ? readJson<{ offset: number; last_error?: string }>(progress) : { offset: 0 };
    let offset = previous.offset;
    let persistedOffset = previous.offset;
    let persistedError = previous.last_error;
    let sentSinceCheckpoint = 0;
    const deadline = Date.now() + timeoutMs;
    let consecutiveFailures = 0;

    const persistSuccess = () => {
        if (offset !== persistedOffset || persistedError !== undefined) {
            writeJsonAtomic(progress, { offset });
            persistedOffset = offset;
            persistedError = undefined;
            sentSinceCheckpoint = 0;
        }
    };

    try {
        while (Date.now() < deadline) {
            const item = outboxLine(file, offset);
            if (!item) {
                persistSuccess();
                return !fs.existsSync(file) || fs.statSync(file).size === offset;
            }
            try {
                await transport.send(item.payload);
                consecutiveFailures = 0;
            } catch (error) {
                const message = error instanceof Error ? error.message : 'Metric upload failed';
                consecutiveFailures += 1;
                const permanentClientError = /HTTP 4(?!01|29)\d\d/.test(message);
                const backoff = retryDelayMs * Math.pow(2, consecutiveFailures - 1);
                if (!permanentClientError && consecutiveFailures < 3 && Date.now() + backoff < deadline) {
                    await pause(backoff);
                    continue;
                }
                if (persistedOffset !== offset || persistedError !== message) {
                    console.error(`Daemonitor upload failed at outbox byte ${offset}: ${message}`);
                }
                writeJsonAtomic(progress, { offset, last_error: message });
                persistedOffset = offset;
                persistedError = message;
                return false;
            }
            offset = item.next;
            sentSinceCheckpoint += 1;
            if (sentSinceCheckpoint >= PROGRESS_CHECKPOINT_INTERVAL) {
                persistSuccess();
            }
        }
        persistSuccess();
        return !fs.existsSync(file) || fs.statSync(file).size === offset;
    } finally {
        if (offset !== persistedOffset) {
            writeJsonAtomic(progress, persistedError ? { offset, last_error: persistedError } : { offset });
        }
    }
}
