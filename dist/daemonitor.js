/******/ (() => { // webpackBootstrap
/******/ 	"use strict";
/******/ 	var __webpack_modules__ = ({

/***/ 777:
/***/ (function(__unused_webpack_module, exports, __nccwpck_require__) {


var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", ({ value: true }));
const fs = __importStar(__nccwpck_require__(896));
const daemonitor_1 = __nccwpck_require__(457);
const config = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
(0, daemonitor_1.runDaemonitor)(config).catch(error => { console.error(error); process.exitCode = 1; });


/***/ }),

/***/ 457:
/***/ ((__unused_webpack_module, exports, __nccwpck_require__) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.stopDaemonitor = exports.startDaemonitor = exports.runDaemonitor = exports.nativeRequest = exports.flushOutbox = exports.daemonitorArtifacts = exports.BackendTransport = exports.vmFlags = exports.resolveCollector = exports.metricRequests = exports.encodeSnapshot = exports.DAEMONITOR_HEADER = void 0;
var daemonitor_codec_1 = __nccwpck_require__(804);
Object.defineProperty(exports, "DAEMONITOR_HEADER", ({ enumerable: true, get: function () { return daemonitor_codec_1.DAEMONITOR_HEADER; } }));
Object.defineProperty(exports, "encodeSnapshot", ({ enumerable: true, get: function () { return daemonitor_codec_1.encodeSnapshot; } }));
Object.defineProperty(exports, "metricRequests", ({ enumerable: true, get: function () { return daemonitor_codec_1.metricRequests; } }));
Object.defineProperty(exports, "resolveCollector", ({ enumerable: true, get: function () { return daemonitor_codec_1.resolveCollector; } }));
Object.defineProperty(exports, "vmFlags", ({ enumerable: true, get: function () { return daemonitor_codec_1.vmFlags; } }));
var daemonitor_outbox_1 = __nccwpck_require__(225);
Object.defineProperty(exports, "BackendTransport", ({ enumerable: true, get: function () { return daemonitor_outbox_1.BackendTransport; } }));
Object.defineProperty(exports, "daemonitorArtifacts", ({ enumerable: true, get: function () { return daemonitor_outbox_1.daemonitorArtifacts; } }));
Object.defineProperty(exports, "flushOutbox", ({ enumerable: true, get: function () { return daemonitor_outbox_1.flushOutbox; } }));
var daemonitor_runner_1 = __nccwpck_require__(434);
Object.defineProperty(exports, "nativeRequest", ({ enumerable: true, get: function () { return daemonitor_runner_1.nativeRequest; } }));
Object.defineProperty(exports, "runDaemonitor", ({ enumerable: true, get: function () { return daemonitor_runner_1.runDaemonitor; } }));
Object.defineProperty(exports, "startDaemonitor", ({ enumerable: true, get: function () { return daemonitor_runner_1.startDaemonitor; } }));
Object.defineProperty(exports, "stopDaemonitor", ({ enumerable: true, get: function () { return daemonitor_runner_1.stopDaemonitor; } }));


/***/ }),

/***/ 804:
/***/ (function(__unused_webpack_module, exports, __nccwpck_require__) {


var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.isNonNegativeNumber = exports.NATIVE_PROCESS_NAMES = exports.DAEMONITOR_HEADER = void 0;
exports.daemonitorSupports = daemonitorSupports;
exports.daemonitorBinaryNames = daemonitorBinaryNames;
exports.resolveCollector = resolveCollector;
exports.xcodeObservations = xcodeObservations;
exports.bazelObservations = bazelObservations;
exports.encodeSnapshot = encodeSnapshot;
exports.metricRequests = metricRequests;
exports.vmFlags = vmFlags;
const fs = __importStar(__nccwpck_require__(896));
const path = __importStar(__nccwpck_require__(928));
exports.DAEMONITOR_HEADER = 'Elapsed_Time | PID | Name | Heap_Used_MB | Heap_Capacity_MB | RSS_MB | GC_Time_S | JIT_Compiled | JIT_Failed | JIT_Invalid | JIT_Time_S | Classes_Loaded | Classes_Unloaded | Class_Time_S';
exports.NATIVE_PROCESS_NAMES = {
    GRADLE_DAEMON: 'GradleDaemon',
    KOTLIN_DAEMON: 'KotlinCompileDaemon',
    GRADLE_WORKER: 'GradleWorkerMain',
    TEST_WORKER: 'GradleWorkerMain',
    UNKNOWN_GRADLE_WORKER: 'GradleWorkerMain',
};
const isNonNegativeNumber = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
exports.isNonNegativeNumber = isNonNegativeNumber;
const isMetricTimestamp = (value) => (0, exports.isNonNegativeNumber)(value) && Number.isSafeInteger(value) && value > 0;
function daemonitorSupports(platform, arch) {
    return ((platform === 'linux' && (arch === 'x64' || arch === 'arm64')) ||
        (platform === 'darwin' && (arch === 'x64' || arch === 'arm64')) ||
        (platform === 'win32' && arch === 'x64'));
}
function daemonitorBinaryNames(platform = process.platform) {
    return platform === 'win32'
        ? ['daemonitor-cli.exe', 'daemonitor-cored.exe']
        : ['daemonitor-cli', 'daemonitor-cored'];
}
function resolveCollector(value, binDir, platform = process.platform, arch = process.arch) {
    if (value === 'shell') {
        throw new Error('The shell collector has been removed. Build Process Watcher collects with Daemonitor.');
    }
    if (value && value !== 'daemonitor')
        throw new Error('collector must be daemonitor');
    if (!daemonitorSupports(platform, arch)) {
        throw new Error(`Daemonitor does not support ${platform}-${arch}. Supported runners are Linux x64, Linux arm64, macOS x64, macOS arm64, and Windows x64.`);
    }
    if (!binDir)
        return { kind: 'daemonitor' };
    const absolute = path.resolve(binDir);
    for (const file of daemonitorBinaryNames(platform)) {
        fs.accessSync(path.join(absolute, file), fs.constants.X_OK);
    }
    return { kind: 'daemonitor', binDir: absolute };
}
const XCODE_PROCESS_KINDS = {
    XCODE_BUILD: 'build',
    XCODE_BUILD_SERVICE: 'build_service',
    XCODE_COMPILER: 'compiler',
    XCODE_TOOL: 'tool',
};
function xcodeObservations(processes, startedAt, seen) {
    var _a, _b, _c;
    const observations = [];
    for (const process of processes) {
        const kind = XCODE_PROCESS_KINDS[process.type];
        if (!kind)
            continue;
        const { pid, start_time_ms: start, sampled_at_ms: at } = process;
        if (![pid, start, at].every(value => Number.isSafeInteger(value) && value > 0) ||
            at < Math.max(start, startedAt))
            continue;
        const rss = (0, exports.isNonNegativeNumber)(process.resident_bytes) ? process.resident_bytes / 1048576 : process.rss_memory_mb;
        if (!(0, exports.isNonNegativeNumber)(rss))
            continue;
        const prior = seen.get(pid);
        if (prior && (prior.start !== start || prior.at >= at))
            continue;
        seen.set(pid, { start, at });
        const hasOwner = Number.isSafeInteger(process.owner_pid) &&
            ((_a = process.owner_pid) !== null && _a !== void 0 ? _a : 0) > 0 &&
            process.owner_pid !== pid &&
            Number.isSafeInteger(process.owner_start_time_ms) &&
            ((_b = process.owner_start_time_ms) !== null && _b !== void 0 ? _b : 0) > 0 &&
            ((_c = process.owner_start_time_ms) !== null && _c !== void 0 ? _c : 0) <= start;
        observations.push({
            Timestamp: at,
            ElapsedTime: Math.floor((at - startedAt) / 1000),
            PID: String(pid),
            RSS: rss,
            ...((0, exports.isNonNegativeNumber)(process.physical_footprint_bytes)
                ? { PhysicalFootprintMB: process.physical_footprint_bytes / 1048576 }
                : {}),
            ProcessStartTimeMs: start,
            Kind: kind,
            ...(hasOwner ? { OwnerPID: String(process.owner_pid), OwnerStartTimeMs: process.owner_start_time_ms } : {}),
        });
    }
    return observations;
}
function bazelObservations(processes, invocations, startedAt, seen) {
    var _a;
    const servers = processes.filter(process => process.type === 'BAZEL_SERVER');
    const matched = new Map();
    for (const invocation of invocations) {
        const candidates = servers.filter(server => invocation.workspace && server.project_path === invocation.workspace &&
            (!invocation.outputBase || invocation.outputBase === server.bazel_output_base));
        if (candidates.length !== 1)
            continue;
        const server = candidates[0];
        if (![server.pid, server.start_time_ms, server.sampled_at_ms].every(value => Number.isSafeInteger(value) && value > 0) ||
            server.sampled_at_ms < Math.max(server.start_time_ms, startedAt, invocation.startedAtMs))
            continue;
        const prior = matched.get(server.pid);
        matched.set(server.pid, {
            start: server.start_time_ms,
            invokedAt: Math.min(invocation.startedAtMs, (_a = prior === null || prior === void 0 ? void 0 : prior.invokedAt) !== null && _a !== void 0 ? _a : Infinity),
        });
    }
    const observations = [];
    for (const process of processes) {
        const isAction = process.type === 'BAZEL_ACTION';
        const ownerPID = isAction ? process.owner_pid : process.pid;
        const ownerStart = isAction ? process.owner_start_time_ms : process.start_time_ms;
        if ((process.type !== 'BAZEL_SERVER' && !isAction) || ownerPID === undefined)
            continue;
        const owner = matched.get(ownerPID);
        if (!owner || owner.start !== ownerStart)
            continue;
        const { pid, start_time_ms: start, sampled_at_ms: at } = process;
        if (![pid, start, at].every(value => Number.isSafeInteger(value) && value > 0) ||
            at < Math.max(start, startedAt, owner.invokedAt) ||
            (isAction && (pid === ownerPID || start < Math.max(owner.start, owner.invokedAt))))
            continue;
        // Native action snapshots use null bytes and a compatibility zero when RSS is unavailable.
        if (isAction && !(0, exports.isNonNegativeNumber)(process.resident_bytes))
            continue;
        const rss = (0, exports.isNonNegativeNumber)(process.resident_bytes) ? process.resident_bytes / 1048576 : process.rss_memory_mb;
        if (!(0, exports.isNonNegativeNumber)(rss))
            continue;
        const prior = seen.get(pid);
        if (prior && (prior.start !== start || prior.at >= at))
            continue;
        seen.set(pid, { start, at });
        observations.push({
            Timestamp: at,
            ElapsedTime: Math.floor((at - startedAt) / 1000),
            PID: String(pid),
            RSS: rss,
            ProcessStartTimeMs: start,
            ...(isAction ? { Kind: 'action', OwnerPID: String(ownerPID), OwnerStartTimeMs: owner.start } : {}),
        });
    }
    return observations;
}
function encodeSnapshot(snapshot, startedAtMs, seen) {
    var _a, _b, _c, _d, _e, _f, _g;
    const lines = [];
    const measurements = [];
    let incomplete = 0;
    if (snapshot.processes === null)
        return { lines, incomplete, measurements };
    if (!Array.isArray(snapshot.processes))
        throw new Error('Invalid Daemonitor snapshot');
    for (const p of snapshot.processes) {
        const name = exports.NATIVE_PROCESS_NAMES[p.type];
        if (!name)
            continue;
        if (![p.pid, p.start_time_ms, p.sampled_at_ms].every(v => Number.isSafeInteger(v) && v > 0)) {
            throw new Error('Invalid Daemonitor process identity');
        }
        if (p.sampled_at_ms < startedAtMs)
            continue;
        const previous = seen.get(p.pid);
        if (previous && previous.start !== p.start_time_ms) {
            console.warn(`Daemonitor skipped reused PID ${p.pid} (start_time_ms changed from ${previous.start} to ${p.start_time_ms})`);
            incomplete++;
            continue;
        }
        if (previous && p.sampled_at_ms <= previous.at)
            continue;
        seen.set(p.pid, { start: p.start_time_ms, at: p.sampled_at_ms });
        const rss = (0, exports.isNonNegativeNumber)(p.resident_bytes) ? p.resident_bytes / 1048576 : p.rss_memory_mb;
        // The current backend requires numeric heap. Keep pending/unavailable rows in raw capture only.
        if (!p.heap_available || ![p.heap_used_mb, p.heap_committed_mb, rss].every(exports.isNonNegativeNumber)) {
            incomplete++;
            continue;
        }
        const seconds = Math.floor((p.sampled_at_ms - startedAtMs) / 1000);
        const elapsed = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
            .map(v => String(v).padStart(2, '0'))
            .join(':');
        const mem = (v) => ((0, exports.isNonNegativeNumber)(v) ? `${v.toFixed(1)}MB` : 'N/A');
        const opt = (v) => ((0, exports.isNonNegativeNumber)(v) ? String(v) : 'N/A');
        const gcSeconds = (0, exports.isNonNegativeNumber)(p.young_gc_time_seconds) && (0, exports.isNonNegativeNumber)(p.full_gc_time_seconds)
            ? p.young_gc_time_seconds + p.full_gc_time_seconds
            : (0, exports.isNonNegativeNumber)(p.total_gc_time_seconds)
                ? p.total_gc_time_seconds
                : null;
        const gc = gcSeconds !== null ? `${gcSeconds.toFixed(3)}s` : 'N/A';
        lines.push([
            elapsed,
            p.pid,
            name,
            mem(p.heap_used_mb),
            mem(p.heap_committed_mb),
            mem(rss),
            gc,
            opt((_a = p.jit) === null || _a === void 0 ? void 0 : _a.compiled_count),
            opt((_b = p.jit) === null || _b === void 0 ? void 0 : _b.failed_count),
            opt((_c = p.jit) === null || _c === void 0 ? void 0 : _c.invalid_count),
            opt((_d = p.jit) === null || _d === void 0 ? void 0 : _d.compilation_time_seconds),
            opt((_e = p.classes) === null || _e === void 0 ? void 0 : _e.loaded),
            opt((_f = p.classes) === null || _f === void 0 ? void 0 : _f.unloaded_total),
            opt((_g = p.classes) === null || _g === void 0 ? void 0 : _g.time_seconds),
        ].join(' | '));
        const times = p.jvm_sampled_at_ms;
        measurements.push({
            process_start_time_ms: p.start_time_ms,
            ...(isMetricTimestamp(times === null || times === void 0 ? void 0 : times.jit) ? { jit_sampled_at_ms: times.jit } : {}),
            ...(isMetricTimestamp(times === null || times === void 0 ? void 0 : times.classes) ? { classes_sampled_at_ms: times.classes } : {}),
        });
    }
    return { lines, incomplete, measurements };
}
function metricRequests(runId, lines, freshness, measurements) {
    if (!lines.length)
        return [];
    if (measurements && measurements.length !== lines.length) {
        throw new Error('Metric measurement count must match sample count');
    }
    if (!freshness && !measurements)
        return [{ run_id: runId, data: lines.join('\n') }];
    // The backend accepts freshness and measurement metadata for one sample per request.
    return lines.map((data, index) => {
        var _a;
        const sequence = ((_a = freshness === null || freshness === void 0 ? void 0 : freshness.sequence) !== null && _a !== void 0 ? _a : 0) + index + 1;
        return {
            run_id: runId,
            data,
            ...(measurements ? { metric_measurements: measurements[index] } : {}),
            ...(freshness
                ? {
                    freshness: {
                        sample_id: `${freshness.startedAtMs}-${sequence}`,
                        sequence,
                        collected_at_unix_ms: freshness.collectedAtMs,
                    },
                }
                : {}),
        };
    });
}
function vmFlags(metadata) {
    if (metadata.availability !== 'available')
        return [];
    return Object.entries(metadata.flags).flatMap(([name, flag]) => {
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name))
            return [];
        if (flag.type === 'bool' && ['true', 'false'].includes(flag.value)) {
            return [`-XX:${flag.value === 'true' ? '+' : '-'}${name}`];
        }
        if (flag.type !== 'bool' &&
            flag.type !== 'ccstr' &&
            /^[+-]?[0-9]+(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/.test(flag.value)) {
            return [`-XX:${name}=${flag.value}`];
        }
        return [];
    });
}


/***/ }),

/***/ 225:
/***/ (function(__unused_webpack_module, exports, __nccwpck_require__) {


var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.BackendTransport = exports.readJson = void 0;
exports.writeJsonAtomic = writeJsonAtomic;
exports.daemonitorArtifacts = daemonitorArtifacts;
exports.flushOutbox = flushOutbox;
const fs = __importStar(__nccwpck_require__(896));
const path = __importStar(__nccwpck_require__(928));
const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const PROGRESS_CHECKPOINT_INTERVAL = 20;
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
exports.readJson = readJson;
function writeJsonAtomic(file, value) {
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(value, null, 2), { mode: 0o600 });
    fs.renameSync(`${file}.tmp`, file);
}
function daemonitorArtifacts(config) {
    return ['collector.json', 'raw.jsonl', 'metadata.jsonl', 'outbox.jsonl', 'progress.json', 'done.json', 'monitor.log']
        .map(p => path.join(config.stateDir, p));
}
class BackendTransport {
    constructor(config) {
        this.config = config;
        this.token = '';
    }
    async authenticate() {
        const url = new URL(`${this.config.backendUrl.replace(/\/$/, '')}/auth/run/${encodeURIComponent(this.config.runId)}`);
        if (this.config.exportToBigquery)
            url.searchParams.set('export_to_bigquery', 'true');
        if (this.config.predictionMode !== 'disabled')
            url.searchParams.set('prediction_mode', this.config.predictionMode);
        if (this.config.predictionTarget !== 'memory')
            url.searchParams.set('prediction_target', this.config.predictionTarget);
        url.searchParams.set('prediction_throttle_s', String(this.config.predictionThrottleS));
        const response = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(5000) });
        if (!response.ok)
            throw new Error(`Run authentication HTTP ${response.status}`);
        const auth = (await response.json());
        if (!auth.token)
            throw new Error('Run authentication returned no token');
        this.token = auth.token;
    }
    async send(payload) {
        for (let attempt = 0; attempt < 2; attempt++) {
            if (!this.token)
                await this.authenticate();
            const response = await fetch(`${this.config.backendUrl.replace(/\/$/, '')}/ingest`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.token}` },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(5000),
            });
            if (response.ok)
                return;
            if (response.status === 401 && attempt === 0) {
                this.token = '';
                continue;
            }
            throw new Error(`Metric ingest HTTP ${response.status}`);
        }
    }
}
exports.BackendTransport = BackendTransport;
function outboxLine(file, offset) {
    if (!fs.existsSync(file) || fs.statSync(file).size <= offset)
        return;
    const fd = fs.openSync(file, 'r');
    try {
        const chunks = [];
        let position = offset;
        while (true) {
            const buffer = Buffer.alloc(65536);
            const size = fs.readSync(fd, buffer, 0, buffer.length, position);
            if (!size)
                return; // A partial final line is never acknowledged.
            const newline = buffer.subarray(0, size).indexOf(10);
            chunks.push(buffer.subarray(0, newline < 0 ? size : newline));
            if (newline >= 0) {
                return { payload: JSON.parse(Buffer.concat(chunks).toString('utf8')), next: position + newline + 1 };
            }
            position += size;
        }
    }
    finally {
        fs.closeSync(fd);
    }
}
async function flushOutbox(config, timeoutMs = 15000, transport = new BackendTransport(config), retryDelayMs = 250) {
    if (!config.backendUrl)
        return true;
    const progress = path.join(config.stateDir, 'progress.json');
    const file = path.join(config.stateDir, 'outbox.jsonl');
    const previous = fs.existsSync(progress) ? (0, exports.readJson)(progress) : { offset: 0 };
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
            }
            catch (error) {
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
    }
    finally {
        if (offset !== persistedOffset) {
            writeJsonAtomic(progress, persistedError ? { offset, last_error: persistedError } : { offset });
        }
    }
}


/***/ }),

/***/ 434:
/***/ (function(__unused_webpack_module, exports, __nccwpck_require__) {


var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.nativeRequest = nativeRequest;
exports.startDaemonitor = startDaemonitor;
exports.stopDaemonitor = stopDaemonitor;
exports.runDaemonitor = runDaemonitor;
const fs = __importStar(__nccwpck_require__(896));
const http = __importStar(__nccwpck_require__(611));
const os = __importStar(__nccwpck_require__(857));
const path = __importStar(__nccwpck_require__(928));
const crypto_1 = __nccwpck_require__(982);
const child_process_1 = __nccwpck_require__(317);
const readline_1 = __nccwpck_require__(785);
const daemonitor_codec_1 = __nccwpck_require__(804);
const daemonitor_outbox_1 = __nccwpck_require__(225);
const report_1 = __nccwpck_require__(267);
const pause = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const MAX_FLAG_FETCH_ATTEMPTS = 5;
function nativeRequest(socketPath, route, signal) {
    return new Promise((resolve, reject) => {
        if (signal === null || signal === void 0 ? void 0 : signal.aborted) {
            reject(new Error('Daemonitor request aborted'));
            return;
        }
        const request = http.get({ socketPath, path: route, timeout: 5000 }, response => {
            let body = '';
            response.on('data', data => {
                body += data;
                if (body.length > 2 * 1024 * 1024)
                    request.destroy(new Error('Daemonitor response too large'));
            });
            response.on('error', reject);
            response.on('end', () => {
                try {
                    if (response.statusCode !== 200)
                        throw new Error(`Daemonitor HTTP ${response.statusCode}`);
                    resolve(JSON.parse(body));
                }
                catch (error) {
                    reject(error);
                }
            });
        });
        const onAbort = () => request.destroy(new Error('Daemonitor request aborted'));
        signal === null || signal === void 0 ? void 0 : signal.addEventListener('abort', onAbort, { once: true });
        request.on('close', () => signal === null || signal === void 0 ? void 0 : signal.removeEventListener('abort', onAbort));
        request.on('timeout', () => request.destroy(new Error('Daemonitor request timed out')));
        request.on('error', reject);
    });
}
async function startDaemonitor(config, entry) {
    var _a, _b;
    if (!(0, daemonitor_codec_1.isNonNegativeNumber)(config.interval) || config.interval <= 0)
        throw new Error('interval must be positive');
    const binaryHashes = Object.fromEntries((0, daemonitor_codec_1.daemonitorBinaryNames)().map(name => [
        name,
        (0, crypto_1.createHash)('sha256').update(fs.readFileSync(path.join(config.binDir, name))).digest('hex'),
    ]));
    if (config.sourceCommit) {
        const info = (0, daemonitor_outbox_1.readJson)(path.join(config.binDir, 'build-info.json'));
        if (!/^[a-f0-9]{40}$/.test(config.sourceCommit) ||
            info.source_commit !== config.sourceCommit ||
            !Object.entries(binaryHashes).every(([name, hash]) => info.binary_sha256[name] === hash)) {
            throw new Error('Daemonitor source commit / binary hashes do not match build-info.json');
        }
    }
    const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bpw-dm-'));
    fs.chmodSync(stateDir, 0o700);
    const full = { ...config, logFile: path.resolve(config.logFile), stateDir };
    (0, daemonitor_outbox_1.writeJsonAtomic)(path.join(stateDir, 'config.json'), full);
    (0, daemonitor_outbox_1.writeJsonAtomic)(path.join(stateDir, 'collector.json'), {
        collector: 'daemonitor',
        sourceCommit: (_a = config.sourceCommit) !== null && _a !== void 0 ? _a : null,
        binaryHashes,
        heap: 'complete used/committed heap including survivor spaces',
        gc: 'young plus full seconds (fallback to total_gc_time_seconds)',
        jvmProbeBudget: '5s',
    });
    const log = fs.openSync(path.join(stateDir, 'monitor.log'), 'a', 0o600);
    const child = (0, child_process_1.spawn)(process.execPath, [entry, path.join(stateDir, 'config.json')], {
        detached: true,
        stdio: ['ignore', log, log],
    });
    fs.closeSync(log);
    let spawnError;
    child.on('error', error => {
        spawnError = error;
    });
    (0, daemonitor_outbox_1.writeJsonAtomic)(path.join(stateDir, 'worker.json'), { pid: child.pid });
    const startupTimeoutMs = Math.max(15000, config.interval * 1000 + 10000);
    const deadline = Date.now() + startupTimeoutMs;
    while (Date.now() < deadline) {
        if (spawnError || child.exitCode !== null || fs.existsSync(path.join(stateDir, 'done.json')))
            break;
        if (fs.existsSync(path.join(stateDir, 'ready.json'))) {
            child.unref();
            return stateDir;
        }
        await pause(100);
    }
    fs.writeFileSync(path.join(stateDir, 'stop'), '');
    child.unref();
    await stopDaemonitor(stateDir);
    throw new Error(`Daemonitor did not start: ${(_b = spawnError === null || spawnError === void 0 ? void 0 : spawnError.message) !== null && _b !== void 0 ? _b : fs.readFileSync(path.join(stateDir, 'monitor.log'), 'utf8').slice(-1500)}`);
}
async function stopDaemonitor(stateDir) {
    const config = (0, daemonitor_outbox_1.readJson)(path.join(stateDir, 'config.json'));
    fs.writeFileSync(path.join(stateDir, 'stop'), '');
    const deadline = Date.now() + 25000;
    const done = path.join(stateDir, 'done.json');
    while (!fs.existsSync(done) && Date.now() < deadline) {
        const worker = (0, daemonitor_outbox_1.readJson)(path.join(stateDir, 'worker.json'));
        try {
            if (!worker.pid)
                break;
            process.kill(worker.pid, 0);
        }
        catch {
            break;
        }
        await pause(100);
    }
    if (!fs.existsSync(done)) {
        const { pid } = (0, daemonitor_outbox_1.readJson)(path.join(stateDir, 'worker.json'));
        if (pid && process.platform === 'win32') {
            killRecordedProcess(pid);
            if (fs.existsSync(path.join(stateDir, 'ready.json'))) {
                const ready = (0, daemonitor_outbox_1.readJson)(path.join(stateDir, 'ready.json'));
                killRecordedProcess(ready.corePid);
            }
        }
        else if (pid) {
            // The unique config argument prevents signalling a different process after PID reuse.
            try {
                const command = (0, child_process_1.execFileSync)('ps', ['-o', 'command=', '-p', String(pid)], { encoding: 'utf8' });
                if (command.includes(path.join(stateDir, 'config.json')))
                    process.kill(-pid, 'SIGKILL');
            }
            catch {
                /* An already exited worker needs no signal. */
            }
            if (fs.existsSync(path.join(stateDir, 'ready.json'))) {
                const ready = (0, daemonitor_outbox_1.readJson)(path.join(stateDir, 'ready.json'));
                try {
                    if (ready.corePid) {
                        const command = (0, child_process_1.execFileSync)('ps', ['-o', 'command=', '-p', String(ready.corePid)], { encoding: 'utf8' });
                        const group = (0, child_process_1.execFileSync)('ps', ['-o', 'pgid=', '-p', String(ready.corePid)], { encoding: 'utf8' }).trim();
                        if (command.includes(path.join(stateDir, 'core.sock')) && group === String(pid)) {
                            process.kill(-pid, 'SIGKILL');
                        }
                    }
                }
                catch {
                    /* An orphaned core may have already exited. */
                }
            }
        }
    }
    const complete = await (0, daemonitor_outbox_1.flushOutbox)(config);
    const status = fs.existsSync(done) ? (0, daemonitor_outbox_1.readJson)(done) : { error: 'Collector did not shut down cleanly' };
    return { config, complete, error: status.error };
}
async function terminate(child) {
    if (!(child === null || child === void 0 ? void 0 : child.pid) || child.exitCode !== null || child.signalCode !== null)
        return;
    const exited = new Promise(resolve => child.once('exit', () => resolve()));
    child.kill('SIGTERM');
    const timer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null)
            child.kill('SIGKILL');
    }, 3000);
    await exited;
    clearTimeout(timer);
}
function coreEndpoint(stateDir) {
    if (process.platform === 'win32') {
        const name = path.basename(stateDir).replace(/[^a-zA-Z0-9_-]/g, '') || 'bpw';
        return `\\\\.\\pipe\\bpw-${name}`;
    }
    return path.join(stateDir, 'core.sock');
}
function killRecordedProcess(pid) {
    if (!pid || process.platform !== 'win32')
        return;
    try {
        process.kill(pid);
    }
    catch {
        /* An already exited process needs no signal. */
    }
}
async function runDaemonitor(config) {
    var _a;
    const socket = coreEndpoint(config.stateDir);
    const [cliName, coreName] = (0, daemonitor_codec_1.daemonitorBinaryNames)();
    const database = path.join(config.stateDir, 'watcher.db');
    const processInfoFile = (0, report_1.resolveProcessInfoPath)(config.logFile);
    let stopped = false;
    const flagAbort = new AbortController();
    const flagTasks = [];
    let failure;
    let coreProcess;
    let watcher;
    let uploading;
    let incomplete = 0;
    let samples = 0;
    let sequence = 0;
    const flagState = new Map();
    const bazelSeen = new Map();
    const xcodeSeen = new Map();
    const invocationFile = path.join(config.stateDir, 'bazel-invocations.jsonl');
    const readInvocations = () => fs.existsSync(invocationFile)
        ? fs.readFileSync(invocationFile, 'utf8').split('\n').slice(0, -1).filter(Boolean).map(line => JSON.parse(line))
        : [];
    let latestSnapshot = 0;
    const seen = new Map();
    const transport = new daemonitor_outbox_1.BackendTransport(config);
    const spool = (payload) => {
        if (config.backendUrl) {
            fs.appendFileSync(path.join(config.stateDir, 'outbox.jsonl'), JSON.stringify(payload) + '\n');
        }
    };
    const pump = () => {
        if (!uploading && config.backendUrl) {
            uploading = (0, daemonitor_outbox_1.flushOutbox)(config, 5000, transport).finally(() => {
                uploading = undefined;
            });
        }
    };
    const stopFile = path.join(config.stateDir, 'stop');
    const shutdownRequested = () => stopped || flagAbort.signal.aborted || fs.existsSync(stopFile);
    process.on('SIGTERM', () => {
        stopped = true;
        flagAbort.abort();
    });
    process.on('SIGINT', () => {
        stopped = true;
        flagAbort.abort();
    });
    fs.mkdirSync(path.dirname(config.logFile), { recursive: true });
    fs.writeFileSync(config.logFile, `Session started: ${new Date().toISOString()}\n${daemonitor_codec_1.DAEMONITOR_HEADER}\n`);
    fs.writeFileSync(processInfoFile, '');
    fs.writeFileSync(config.logFile + '.measurements.jsonl', '');
    fs.writeFileSync(config.logFile + '.bazel.jsonl', '');
    if (process.platform === 'darwin') {
        fs.writeFileSync(config.logFile + '.xcode.jsonl', '');
    }
    const startedAt = Date.now();
    const storeBazelSnapshot = (snapshot) => {
        var _a;
        if (typeof snapshot.sampled_at_ms === 'number')
            latestSnapshot = Math.max(latestSnapshot, snapshot.sampled_at_ms);
        for (const observation of (0, daemonitor_codec_1.bazelObservations)((_a = snapshot.processes) !== null && _a !== void 0 ? _a : [], readInvocations(), startedAt, bazelSeen)) {
            fs.appendFileSync(config.logFile + '.bazel.jsonl', JSON.stringify(observation) + '\n');
            spool({ run_id: config.runId, bazel_observation: observation });
            samples++;
        }
    };
    const storeXcodeSnapshot = (snapshot) => {
        var _a;
        if (process.platform !== 'darwin')
            return;
        for (const observation of (0, daemonitor_codec_1.xcodeObservations)((_a = snapshot.processes) !== null && _a !== void 0 ? _a : [], startedAt, xcodeSeen)) {
            fs.appendFileSync(config.logFile + '.xcode.jsonl', JSON.stringify(observation) + '\n');
            spool({ run_id: config.runId, xcode_observation: observation });
            samples++;
        }
    };
    try {
        coreProcess = (0, child_process_1.spawn)(path.join(config.binDir, coreName), [
            '-socket',
            socket,
            '-db',
            database,
            '-interval',
            `${config.interval}s`,
            '-jvm-probe-budget',
            '5s',
            '-gradle-user-home',
            process.env.GRADLE_USER_HOME || path.join(os.homedir(), '.gradle'),
        ], { stdio: ['ignore', 'inherit', 'inherit'] });
        coreProcess.on('error', error => {
            failure = error.message;
            stopped = true;
        });
        let healthy = false;
        const deadline = Date.now() + 10000;
        while (!stopped && Date.now() < deadline) {
            try {
                const h = await nativeRequest(socket, '/v1/health');
                if (h.pid !== coreProcess.pid || h.db_path !== database) {
                    throw new Error('Unexpected Daemonitor core ownership');
                }
                healthy = true;
                break;
            }
            catch {
                if (coreProcess.exitCode !== null)
                    break;
                await pause(100);
            }
        }
        if (!healthy)
            throw new Error('Daemonitor core health check failed');
        watcher = (0, child_process_1.spawn)(path.join(config.binDir, cliName), ['ps', '--watch', '--format', 'jsonl', '--poll-interval', `${config.interval}s`, '--socket', socket, '--no-autostart'], { stdio: ['ignore', 'pipe', 'inherit'] });
        watcher.on('error', error => {
            failure = error.message;
            stopped = true;
        });
        // Give the watcher a brief moment to catch immediate exec/flag failures before marking ready.
        await pause(100);
        if (stopped || watcher.exitCode !== null || coreProcess.exitCode !== null) {
            throw new Error(failure || 'Daemonitor watcher failed to start');
        }
        (0, daemonitor_outbox_1.writeJsonAtomic)(path.join(config.stateDir, 'ready.json'), {
            pid: process.pid,
            corePid: coreProcess.pid,
            startedAt,
        });
        const lines = (0, readline_1.createInterface)({ input: watcher.stdout });
        const reader = (async () => {
            var _a, _b, _c, _d;
            for await (const line of lines) {
                const snapshot = JSON.parse(line);
                storeBazelSnapshot(snapshot);
                storeXcodeSnapshot(snapshot);
                snapshot.processes = (_b = (_a = snapshot.processes) === null || _a === void 0 ? void 0 : _a.filter(p => daemonitor_codec_1.NATIVE_PROCESS_NAMES[p.type])) !== null && _b !== void 0 ? _b : [];
                const raw = {
                    sampled_at_ms: snapshot.sampled_at_ms,
                    processes: snapshot.processes.map(p => {
                        const { command_line, working_directory, project_path, ...metrics } = p;
                        return metrics;
                    }),
                };
                fs.appendFileSync(path.join(config.stateDir, 'raw.jsonl'), JSON.stringify(raw) + '\n');
                const encoded = (0, daemonitor_codec_1.encodeSnapshot)(snapshot, startedAt, seen);
                incomplete += encoded.incomplete;
                samples += encoded.lines.length;
                if (encoded.lines.length) {
                    fs.appendFileSync(config.logFile, encoded.lines.join('\n') + '\n');
                    const requests = (0, daemonitor_codec_1.metricRequests)(config.runId, encoded.lines, config.freshnessDiagnostics ? { startedAtMs: startedAt, collectedAtMs: Date.now(), sequence } : undefined, encoded.measurements);
                    for (const request of requests) {
                        fs.appendFileSync(config.logFile + '.measurements.jsonl', JSON.stringify({ data: request.data, metric_measurements: request.metric_measurements }) + '\n');
                        spool(request);
                    }
                    sequence += requests.length;
                }
                for (const p of (_c = snapshot.processes) !== null && _c !== void 0 ? _c : []) {
                    if (shutdownRequested())
                        break;
                    const known = seen.get(p.pid);
                    if (known && known.start !== p.start_time_ms)
                        continue;
                    const identity = `${p.pid}:${p.start_time_ms}`;
                    const state = (_d = flagState.get(identity)) !== null && _d !== void 0 ? _d : { nextAt: 0, attempts: 0 };
                    if (!p.heap_available || state.attempts >= MAX_FLAG_FETCH_ATTEMPTS || Date.now() < state.nextAt)
                        continue;
                    const nextAttempt = state.attempts + 1;
                    const previousAvailability = state.lastAvailability;
                    flagState.set(identity, { nextAt: Date.now() + 10000, attempts: nextAttempt, lastAvailability: previousAvailability });
                    flagTasks.push((async () => {
                        try {
                            const flags = await nativeRequest(socket, `/v1/processes/jvm-flags?pid=${p.pid}&start_time_ms=${p.start_time_ms}`, flagAbort.signal);
                            if (shutdownRequested())
                                return;
                            if (flags.availability !== previousAvailability || nextAttempt === MAX_FLAG_FETCH_ATTEMPTS) {
                                fs.appendFileSync(path.join(config.stateDir, 'metadata.jsonl'), JSON.stringify(flags) + '\n');
                            }
                            if (flags.availability !== 'available') {
                                flagState.set(identity, { nextAt: Date.now() + 10000, attempts: nextAttempt, lastAvailability: flags.availability });
                                return;
                            }
                            flagState.set(identity, { nextAt: Infinity, attempts: MAX_FLAG_FETCH_ATTEMPTS, lastAvailability: 'available' });
                            const values = (0, daemonitor_codec_1.vmFlags)(flags);
                            fs.appendFileSync(processInfoFile, `${p.pid}\t${daemonitor_codec_1.NATIVE_PROCESS_NAMES[p.type]}\t${JSON.stringify(values)}\n`);
                            spool({
                                run_id: config.runId,
                                data: '',
                                process_info: { pid: String(p.pid), name: daemonitor_codec_1.NATIVE_PROCESS_NAMES[p.type], vm_flags: values },
                            });
                            pump();
                        }
                        catch (error) {
                            if (flagAbort.signal.aborted)
                                return;
                            console.error(`VM flags unavailable: ${String(error)}`);
                        }
                    })());
                }
                pump();
            }
            if (shutdownRequested())
                flagAbort.abort();
            await Promise.allSettled(flagTasks);
        })().catch(error => {
            failure = String(error);
            stopped = true;
        });
        while (!shutdownRequested()) {
            if (watcher.exitCode !== null || coreProcess.exitCode !== null) {
                failure = 'Daemonitor exited during collection';
                break;
            }
            pump();
            await pause(250);
        }
        // An incremental Bazel build may finish before the next collector poll.
        const requestedSample = fs.existsSync(stopFile) && ((_a = readInvocations().at(-1)) === null || _a === void 0 ? void 0 : _a.startedAtMs);
        const finalPollDeadline = Date.now() + Math.min(6500, config.interval * 1000 + 1000);
        while (!stopped && requestedSample && latestSnapshot < requestedSample &&
            watcher.exitCode === null && coreProcess.exitCode === null && Date.now() < finalPollDeadline) {
            // The CLI watcher may poll just before the core publishes its next snapshot.
            try {
                storeBazelSnapshot(await nativeRequest(socket, '/v1/processes'));
            }
            catch (error) {
                console.warn(`Could not read final Bazel snapshot: ${String(error)}`);
                break;
            }
            if (latestSnapshot < requestedSample)
                await pause(250);
        }
        stopped = true;
        flagAbort.abort();
        await terminate(watcher);
        await reader;
    }
    catch (error) {
        failure = String(error);
    }
    finally {
        await terminate(watcher);
        await terminate(coreProcess);
        if (uploading)
            await uploading;
        const uploaded = await (0, daemonitor_outbox_1.flushOutbox)(config, 10000, transport);
        (0, daemonitor_outbox_1.writeJsonAtomic)(path.join(config.stateDir, 'done.json'), {
            collector: 'daemonitor',
            samples,
            incomplete,
            uploaded,
            error: failure,
            finishedAt: Date.now(),
        });
        console.log(JSON.stringify({ samples, incomplete, uploaded, error: failure }));
    }
}


/***/ }),

/***/ 691:
/***/ ((__unused_webpack_module, exports) => {


Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.parseLogSample = parseLogSample;
exports.parseLogSamples = parseLogSamples;
exports.parseOptionalMetric = parseOptionalMetric;
function parseLogSample(line) {
    const trimmed = line.trim();
    if (!trimmed)
        return null;
    const parts = trimmed.split('|').map(part => part.trim());
    if (parts.length !== 6 && parts.length !== 7 && parts.length !== 14) {
        return null;
    }
    const columnCount = parts.length;
    const [timestamp, pid, name, heapUsed, heapCap, rss, gcTime, ...optionalMetrics] = parts;
    const [jitCompiled, jitFailed, jitInvalid, jitTime, classesLoaded, classesUnloaded, classTime,] = optionalMetrics;
    const gcTimeSeconds = columnCount >= 7 ? parseGcTimeSeconds(gcTime) : null;
    const jitCompiledMethods = parseOptionalMetric(jitCompiled);
    const loadedClasses = parseOptionalMetric(classesLoaded);
    return {
        timestamp,
        pid,
        name,
        heapUsedMb: parseFloat(heapUsed.replace('MB', '')),
        heapCapMb: parseFloat(heapCap.replace('MB', '')),
        rssMb: parseFloat(rss.replace('MB', '')),
        columnCount,
        gcTimeSeconds,
        jitCompiledMethods,
        jitFailedCompilations: parseOptionalMetric(jitFailed),
        jitInvalidatedCompilations: parseOptionalMetric(jitInvalid),
        jitCompilationTimeSeconds: parseOptionalMetric(jitTime),
        classesLoaded: loadedClasses,
        classesUnloaded: parseOptionalMetric(classesUnloaded),
        classLoadTimeSeconds: parseOptionalMetric(classTime),
        // Preserve chart availability: JIT/classes require their primary counter.
        hasGcData: gcTimeSeconds !== null,
        hasJitData: jitCompiledMethods !== null,
        hasClassData: loadedClasses !== null,
        raw: {
            heapUsedMb: heapUsed,
            heapCapMb: heapCap,
            rssMb: rss,
            gcTime: columnCount >= 7 ? gcTime : undefined,
            optionalMetrics: columnCount === 14 ? optionalMetrics : [],
        },
    };
}
function parseLogSamples(logText) {
    const samples = [];
    for (const line of logText.split('\n').slice(2)) {
        const sample = parseLogSample(line);
        if (sample)
            samples.push(sample);
    }
    return samples;
}
function parseGcTimeSeconds(value) {
    if (!value)
        return null;
    const parsed = parseFloat(value.replace('s', ''));
    return Number.isNaN(parsed) ? null : parsed;
}
function parseOptionalMetric(value) {
    if (!value || value === 'N/A')
        return null;
    const parsed = Number(value.replace(/s$/, ''));
    return Number.isFinite(parsed) ? parsed : null;
}


/***/ }),

/***/ 267:
/***/ (function(__unused_webpack_module, exports, __nccwpck_require__) {


var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", ({ value: true }));
exports.parseTimestampSeconds = parseTimestampSeconds;
exports.parseProcessInfo = parseProcessInfo;
exports.resolveProcessInfoPath = resolveProcessInfoPath;
exports.loadProcessInfoFromFile = loadProcessInfoFromFile;
exports.parseReportSample = parseReportSample;
exports.buildReportPayload = buildReportPayload;
exports.buildJsonReport = buildReportPayload;
exports.generateJsonReport = generateJsonReport;
exports.generateCsvReport = generateCsvReport;
const fs = __importStar(__nccwpck_require__(896));
const log_samples_1 = __nccwpck_require__(691);
const SAMPLE_FIELDS = [
    'Timestamp', 'ElapsedTime', 'PID', 'Name', 'RSS', 'HeapUsed', 'HeapCap',
    'GCTime', 'GCTimeSeconds', 'JITCompiledMethods', 'JITFailedCompilations',
    'JITInvalidatedCompilations', 'JITCompilationTimeMs', 'ClassesLoaded',
    'ClassesUnloaded', 'ClassLoadTimeMs'
];
/**
 * Parse timestamp string (HH:MM:SS or seconds number) to seconds.
 */
function parseTimestampSeconds(timestamp) {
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
function parseProcessInfo(content) {
    const processInfo = {};
    for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed)
            continue;
        const tabIdx = trimmed.indexOf('\t');
        if (tabIdx === -1)
            continue;
        const pid = trimmed.slice(0, tabIdx).trim();
        const rest = trimmed.slice(tabIdx + 1);
        const secondTabIdx = rest.indexOf('\t');
        if (secondTabIdx === -1)
            continue;
        const name = rest.slice(0, secondTabIdx).trim();
        const vmFlagsJson = rest.slice(secondTabIdx + 1).trim();
        let vm_flags = [];
        try {
            vm_flags = JSON.parse(vmFlagsJson);
            if (!Array.isArray(vm_flags))
                vm_flags = [];
        }
        catch {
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
function resolveProcessInfoPath(logFile) {
    return logFile.endsWith('.log') ? `${logFile.slice(0, -4)}.process_info` : `${logFile}.process_info`;
}
/**
 * Load process info (including vm_flags) from .process_info file.
 */
function loadProcessInfoFromFile(logFile) {
    const processInfoPath = resolveProcessInfoPath(logFile);
    if (!fs.existsSync(processInfoPath))
        return {};
    try {
        return parseProcessInfo(fs.readFileSync(processInfoPath, 'utf8'));
    }
    catch {
        // ignore read errors
    }
    return {};
}
/** Convert a supported log row to report metrics without file access. */
function parseReportSample(line, hasGcData) {
    const row = (0, log_samples_1.parseLogSample)(line);
    if (!row)
        return null;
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
function buildReportPayload(logContent, processInfo, hasGcData, metricRecords) {
    var _a;
    const samples = [];
    const mergedProcessInfo = {};
    const byLine = new Map();
    const key = (line) => line.split('|').map(cell => cell.trim()).join('|');
    for (const record of metricRecords !== null && metricRecords !== void 0 ? metricRecords : []) {
        const values = (_a = byLine.get(key(record.data))) !== null && _a !== void 0 ? _a : [];
        values.push(record.metric_measurements);
        byLine.set(key(record.data), values);
    }
    logContent.split('\n').slice(2).forEach(line => {
        var _a, _b, _c;
        const sample = parseReportSample(line, hasGcData);
        if (!sample)
            return;
        if (metricRecords)
            sample.MetricMeasurements = (_b = (_a = byLine.get(key(line))) === null || _a === void 0 ? void 0 : _a.shift()) !== null && _b !== void 0 ? _b : {};
        samples.push(sample);
        if (!mergedProcessInfo[sample.PID]) {
            const fromFile = processInfo[sample.PID];
            mergedProcessInfo[sample.PID] = {
                name: sample.Name,
                vm_flags: (_c = fromFile === null || fromFile === void 0 ? void 0 : fromFile.vm_flags) !== null && _c !== void 0 ? _c : []
            };
        }
    });
    const fields = metricRecords ? [...SAMPLE_FIELDS, 'MetricMeasurements'] : SAMPLE_FIELDS;
    return {
        sample_fields: fields,
        samples: samples.map(sample => fields.map(field => sample[field])),
        process_info: mergedProcessInfo,
        finished: true
    };
}
/**
 * Generate JSON report from log file, merging vm_flags from process_info when available.
 */
function generateJsonReport(logFile, outputFile, hasGcData) {
    const processInfo = loadProcessInfoFromFile(logFile);
    const timingsFile = logFile + '.measurements.jsonl';
    const records = fs.existsSync(timingsFile) ? [] : undefined;
    if (records) {
        for (const line of fs.readFileSync(timingsFile, 'utf8').split('\n').filter(Boolean)) {
            try {
                const record = JSON.parse(line);
                if (typeof record.data === 'string' && record.metric_measurements && typeof record.metric_measurements === 'object')
                    records.push(record);
            }
            catch {
                console.warn('Ignoring an incomplete metric measurement record');
            }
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
function generateCsvReport(logFile, outputFile, hasGcData) {
    const header = ['elapsed_time', 'pid', 'name', 'heap_used_mb', 'heap_capacity_mb', 'rss_mb', 'gc_time_s', 'jit_compiled_methods', 'jit_failed_compilations', 'jit_invalidated_compilations', 'jit_compilation_time_s', 'classes_loaded', 'classes_unloaded', 'class_load_time_s'];
    const rows = [header.join(',')];
    (0, log_samples_1.parseLogSamples)(fs.readFileSync(logFile, 'utf8')).forEach(row => {
        var _a;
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
            : ((_a = row.raw.gcTime) !== null && _a !== void 0 ? _a : '').replace('s', '').replace('N/A', ''));
        baseRow.push(...Array.from({ length: 7 }, (_, index) => { var _a; return ((_a = row.raw.optionalMetrics[index]) !== null && _a !== void 0 ? _a : '').replace('N/A', ''); }));
        rows.push(baseRow.join(','));
    });
    fs.writeFileSync(outputFile, rows.join('\n'));
}


/***/ }),

/***/ 317:
/***/ ((module) => {

module.exports = require("child_process");

/***/ }),

/***/ 982:
/***/ ((module) => {

module.exports = require("crypto");

/***/ }),

/***/ 896:
/***/ ((module) => {

module.exports = require("fs");

/***/ }),

/***/ 611:
/***/ ((module) => {

module.exports = require("http");

/***/ }),

/***/ 857:
/***/ ((module) => {

module.exports = require("os");

/***/ }),

/***/ 928:
/***/ ((module) => {

module.exports = require("path");

/***/ }),

/***/ 785:
/***/ ((module) => {

module.exports = require("readline");

/***/ })

/******/ 	});
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/
/******/ 	// The require function
/******/ 	function __nccwpck_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/
/******/ 		// Execute the module function
/******/ 		var threw = true;
/******/ 		try {
/******/ 			__webpack_modules__[moduleId].call(module.exports, module, module.exports, __nccwpck_require__);
/******/ 			threw = false;
/******/ 		} finally {
/******/ 			if(threw) delete __webpack_module_cache__[moduleId];
/******/ 		}
/******/
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/
/************************************************************************/
/******/ 	/* webpack/runtime/compat */
/******/
/******/ 	if (typeof __nccwpck_require__ !== 'undefined') __nccwpck_require__.ab = __dirname + "/";
/******/
/************************************************************************/
/******/
/******/ 	// startup
/******/ 	// Load entry module and return exports
/******/ 	// This entry module is referenced by other modules so it can't be inlined
/******/ 	var __webpack_exports__ = __nccwpck_require__(777);
/******/ 	module.exports = __webpack_exports__;
/******/
/******/ })()
;