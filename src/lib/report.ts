import * as fs from 'fs';
import { parseLogSample, parseLogSamples, MetricMeasurements, MetricRecord } from './log_samples';

const SAMPLE_FIELDS = [
    'Timestamp', 'ElapsedTime', 'PID', 'Name', 'RSS', 'HeapUsed', 'HeapCap',
    'GCTime', 'GCTimeSeconds', 'JITCompiledMethods', 'JITFailedCompilations',
    'JITInvalidatedCompilations', 'JITCompilationTimeMs', 'ClassesLoaded',
    'ClassesUnloaded', 'ClassLoadTimeMs'
] as const;

/**
 * Parse timestamp string (HH:MM:SS or seconds number) to seconds.
 */
export function parseTimestampSeconds(timestamp: string): number {
    if (timestamp.includes(':')) {
        const parts = timestamp.split(':').map(part => parseInt(part, 10));
        if (parts.length === 3 && parts.every(Number.isFinite)) {
            return (parts[0] * 3600) + (parts[1] * 60) + parts[2];
        }
    }
    const numeric = parseFloat(timestamp);
    return Number.isFinite(numeric) ? numeric : 0;
}

/**
 * Parse process info (including vm_flags) from text.
 * Format: PID\tName\tVM_FLAGS_JSON per line.
 */
export function parseProcessInfo(content: string): Record<string, { name: string; vm_flags: string[] }> {
    const processInfo: Record<string, { name: string; vm_flags: string[] }> = {};
    for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        const tabIdx = trimmed.indexOf('\t');
        if (tabIdx === -1) continue;
        const pid = trimmed.slice(0, tabIdx).trim();
        const rest = trimmed.slice(tabIdx + 1);
        const secondTabIdx = rest.indexOf('\t');
        if (secondTabIdx === -1) continue;
        const name = rest.slice(0, secondTabIdx).trim();
        const vmFlagsJson = rest.slice(secondTabIdx + 1).trim();
        let vm_flags: string[] = [];
        try {
            vm_flags = JSON.parse(vmFlagsJson);
            if (!Array.isArray(vm_flags)) vm_flags = [];
        } catch {
            // ignore parse errors
        }
        if (pid && name) {
            processInfo[pid] = { name, vm_flags };
        }
    }
    return processInfo;
}

/**
 * Derive the sidecar .process_info path for any log filename (whether or not it ends in .log).
 */
export function resolveProcessInfoPath(logFile: string): string {
    return logFile.endsWith('.log') ? `${logFile.slice(0, -4)}.process_info` : `${logFile}.process_info`;
}

/**
 * Load process info (including vm_flags) from .process_info file.
 */
export function loadProcessInfoFromFile(logFile: string): Record<string, { name: string; vm_flags: string[] }> {
    const processInfoPath = resolveProcessInfoPath(logFile);
    if (!fs.existsSync(processInfoPath)) return {};
    try {
        return parseProcessInfo(fs.readFileSync(processInfoPath, 'utf8'));
    } catch {
        // ignore read errors
    }
    return {};
}

export type ReportSample = {
    MetricMeasurements?: MetricMeasurements;
    Timestamp: number;
    ElapsedTime: number;
    PID: string;
    Name: string;
    RSS: number;
    HeapUsed: number;
    HeapCap: number;
    GCTime: number | null;
    GCTimeSeconds: number | null;
    JITCompiledMethods: number | null;
    JITFailedCompilations: number | null;
    JITInvalidatedCompilations: number | null;
    JITCompilationTimeMs: number | null;
    ClassesLoaded: number | null;
    ClassesUnloaded: number | null;
    ClassLoadTimeMs: number | null;
};

/** Convert a supported log row to report metrics without file access. */
export function parseReportSample(line: string, hasGcData: boolean): ReportSample | null {
    const row = parseLogSample(line);
    if (!row) return null;

    const elapsedSeconds = parseTimestampSeconds(row.timestamp);
    const gcSecondsValue = hasGcData ? row.gcTimeSeconds : null;

    return {
        Timestamp: Math.max(0, elapsedSeconds * 1000),
        ElapsedTime: Math.max(0, elapsedSeconds),
        PID: row.pid,
        Name: row.name,
        RSS: Number.isNaN(row.rssMb) ? 0 : row.rssMb,
        HeapUsed: Number.isNaN(row.heapUsedMb) ? 0 : row.heapUsedMb,
        HeapCap: Number.isNaN(row.heapCapMb) ? 0 : row.heapCapMb,
        GCTime: gcSecondsValue !== null ? gcSecondsValue * 1000 : null,
        GCTimeSeconds: gcSecondsValue,
        JITCompiledMethods: row.jitCompiledMethods,
        JITFailedCompilations: row.jitFailedCompilations,
        JITInvalidatedCompilations: row.jitInvalidatedCompilations,
        JITCompilationTimeMs: row.jitCompilationTimeSeconds !== null ? row.jitCompilationTimeSeconds * 1000 : null,
        ClassesLoaded: row.classesLoaded,
        ClassesUnloaded: row.classesUnloaded,
        ClassLoadTimeMs: row.classLoadTimeSeconds !== null ? row.classLoadTimeSeconds * 1000 : null
    };
}

/**
 * Build JSON report payload without file access, merging supplied process metadata when available.
 */
export function buildReportPayload(
    logContent: string,
    processInfo: Record<string, { name: string; vm_flags: string[] }>,
    hasGcData: boolean,
    metricRecords?: MetricRecord[]
) {
    const samples: ReportSample[] = [];
    const mergedProcessInfo: Record<string, { name: string; vm_flags: string[] }> = {};

    const byLine = new Map<string, MetricMeasurements[]>();
    const key = (line: string) => line.split('|').map(cell => cell.trim()).join('|');
    for (const record of metricRecords ?? []) {
        const values = byLine.get(key(record.data)) ?? [];
        values.push(record.metric_measurements);
        byLine.set(key(record.data), values);
    }
    logContent.split('\n').slice(2).forEach(line => {
        const sample = parseReportSample(line, hasGcData);
        if (!sample) return;
        if (metricRecords) sample.MetricMeasurements = byLine.get(key(line))?.shift() ?? {};
        samples.push(sample);

        if (!mergedProcessInfo[sample.PID]) {
            const fromFile = processInfo[sample.PID];
            mergedProcessInfo[sample.PID] = {
                name: sample.Name,
                vm_flags: fromFile?.vm_flags ?? []
            };
        }
    });

    const fields = metricRecords ? [...SAMPLE_FIELDS, 'MetricMeasurements' as const] : SAMPLE_FIELDS;
    return {
        sample_fields: fields,
        samples: samples.map(sample => fields.map(field => sample[field])),
        process_info: mergedProcessInfo,
        finished: true
    };
}

// Preserve the existing builder export for callers.
export { buildReportPayload as buildJsonReport };

/**
 * Generate JSON report from log file, merging vm_flags from process_info when available.
 */
export function generateJsonReport(logFile: string, outputFile: string, hasGcData: boolean): void {
    const processInfo = loadProcessInfoFromFile(logFile);
    const timingsFile = logFile + '.measurements.jsonl';
    const records: MetricRecord[] | undefined = fs.existsSync(timingsFile) ? [] : undefined;
    if (records) {
        for (const line of fs.readFileSync(timingsFile, 'utf8').split('\n').filter(Boolean)) {
            try {
                const record = JSON.parse(line) as MetricRecord;
                if (typeof record.data === 'string' && record.metric_measurements && typeof record.metric_measurements === 'object') records.push(record);
            } catch { console.warn('Ignoring an incomplete metric measurement record'); }
        }
    }
    const payload = buildReportPayload(fs.readFileSync(logFile, 'utf8'), processInfo, hasGcData, records);
    const bazelFile = logFile + '.bazel.jsonl';
    const observations = fs.existsSync(bazelFile)
        ? fs.readFileSync(bazelFile, 'utf8').split('\n').slice(0, -1).filter(Boolean).map(line => JSON.parse(line))
        : [];
    const xcodeFile = logFile + '.xcode.jsonl';
    const xcodeObservations = fs.existsSync(xcodeFile)
        ? fs.readFileSync(xcodeFile, 'utf8').split('\n').slice(0, -1).filter(Boolean).map(line => JSON.parse(line))
        : [];
    fs.writeFileSync(outputFile, JSON.stringify({
        ...payload,
        ...(observations.length ? { bazel_observations: observations } : {}),
        ...(xcodeObservations.length ? { xcode_observations: xcodeObservations } : {}),
    }, null, 2));
}

export function generateCsvReport(logFile: string, outputFile: string, hasGcData: boolean): void {
    const header = ['elapsed_time', 'pid', 'name', 'heap_used_mb', 'heap_capacity_mb', 'rss_mb', 'gc_time_s', 'jit_compiled_methods', 'jit_failed_compilations', 'jit_invalidated_compilations', 'jit_compilation_time_s', 'classes_loaded', 'classes_unloaded', 'class_load_time_s'];
    const rows = [header.join(',')];

    parseLogSamples(fs.readFileSync(logFile, 'utf8')).forEach(row => {
        const baseRow = [
            row.timestamp,
            row.pid,
            row.name,
            row.raw.heapUsedMb,
            row.raw.heapCapMb,
            row.raw.rssMb
        ];
        baseRow.push(row.columnCount < 7 || !hasGcData
            ? ''
            : (row.raw.gcTime ?? '').replace('s', '').replace('N/A', ''));
        baseRow.push(...Array.from({ length: 7 }, (_, index) =>
            (row.raw.optionalMetrics[index] ?? '').replace('N/A', '')));
        rows.push(baseRow.join(','));
    });

    fs.writeFileSync(outputFile, rows.join('\n'));
}

