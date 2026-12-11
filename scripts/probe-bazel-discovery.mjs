import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function workspaceFor(directory) {
    for (;;) {
        const markers = ['MODULE.bazel', 'REPO.bazel', 'WORKSPACE.bazel', 'WORKSPACE'];
        if (markers.some(marker => fs.existsSync(path.join(directory, marker)))) return directory;
        const parent = path.dirname(directory);
        if (parent === directory) return null;
        directory = parent;
    }
}

function record(log, args) {
    const cwd = fs.realpathSync(process.cwd());
    const commandIndex = args.findIndex(arg => !arg.startsWith('-'));
    // The probe supports Bazel's equals-form startup options.
    if (!['build', 'test', 'run', 'coverage'].includes(args[commandIndex])) return;
    const startup = args.slice(0, commandIndex);
    if (startup.some(arg => arg === '--batch' || arg === '--batch=true')) return;
    const outputBase = startup.findLast(arg => arg.startsWith('--output_base='));
    const value = outputBase?.slice('--output_base='.length);
    fs.appendFileSync(log, JSON.stringify({
        startedAtMs: Date.now(),
        workspace: workspaceFor(cwd),
        outputBase: value ? canonicalPath(path.resolve(cwd, value)) : null,
    }) + '\n', { mode: 0o600 });
}

function canonicalPath(value) {
    try {
        return fs.realpathSync(value);
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        const parent = path.dirname(value);
        return parent === value ? value : path.join(canonicalPath(parent), path.basename(value));
    }
}

function match(invocation, snapshots) {
    // Allow one missed poll around a short invocation at the normal five-second interval.
    const nearby = snapshots.filter(snapshot => Math.abs(snapshot.sampled_at_ms - invocation.startedAtMs) <= 10000);
    const before = nearby.findLast(snapshot => snapshot.sampled_at_ms <= invocation.startedAtMs);
    const after = nearby.find(snapshot => snapshot.sampled_at_ms > invocation.startedAtMs);
    const candidates = new Map();
    for (const snapshot of [before, after].filter(Boolean)) {
        for (const process of snapshot.processes ?? []) {
            if (process.type !== 'BAZEL_SERVER') continue;
            const workspaceMatches = invocation.workspace && process.project_path &&
                canonicalPath(process.project_path) === invocation.workspace;
            const outputMatches = invocation.outputBase && process.bazel_output_base &&
                canonicalPath(process.bazel_output_base) === invocation.outputBase;
            if (invocation.outputBase ? !outputMatches : !workspaceMatches) continue;
            if (invocation.outputBase && invocation.workspace && process.project_path && !workspaceMatches) continue;
            candidates.set(`${process.pid}:${process.start_time_ms}`, process);
        }
    }
    const matched = candidates.size === 1 ? candidates.values().next().value : null;
    return {
        ...invocation,
        status: matched ? 'matched' : candidates.size ? 'ambiguous' : 'unmatched',
        pid: matched?.pid ?? null,
    };
}

function readJsonl(filename) {
    return fs.readFileSync(filename, 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line));
}

function quote(value) {
    return "'" + value.replaceAll("'", "'\\''") + "'";
}

function install(directory, realBazel, log) {
    const executable = fs.realpathSync(realBazel);
    fs.accessSync(executable, fs.constants.X_OK);
    fs.mkdirSync(directory, { recursive: true });
    const command = [process.execPath, fileURLToPath(import.meta.url), 'record', path.resolve(log)];
    fs.writeFileSync(path.join(directory, 'bazel'), [
        '#!/bin/sh',
        // Preserve the original client PID, exit status and signals across the exec.
        `${command.map(quote).join(' ')} "$@"`,
        `exec ${quote(executable)} "$@"`,
        '',
    ].join('\n'), { flag: 'wx', mode: 0o755 });
}

const [mode, ...args] = process.argv.slice(2);
if (mode === 'install' && args.length === 3) {
    install(...args);
} else if (mode === 'record' && args.length >= 1) {
    record(args[0], args.slice(1));
} else if (mode === 'match' && args.length === 2) {
    const snapshots = readJsonl(args[1])
        .filter(snapshot => snapshot.sampled_at_ms > 0)
        .sort((left, right) => left.sampled_at_ms - right.sampled_at_ms);
    for (const invocation of readJsonl(args[0])) {
        console.log(JSON.stringify(match(invocation, snapshots)));
    }
} else {
    console.error('Usage: probe-bazel-discovery.mjs install SHIM_DIR REAL_BAZEL INVOCATIONS_JSONL');
    console.error('       probe-bazel-discovery.mjs match INVOCATIONS_JSONL DAEMONITOR_JSONL');
    process.exitCode = 2;
}
