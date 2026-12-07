import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as core from '@actions/core';
import { getExecOutput } from '@actions/exec';

export const DAEMONITOR_VERSION = '1.4.1';

export interface DaemonitorReleaseAsset {
    url: string;
    sha256: string;
}

export const DAEMONITOR_RELEASES: Record<string, DaemonitorReleaseAsset> = {
    'linux-x64': {
        url: `https://github.com/cdsap/daemonitor/releases/download/v${DAEMONITOR_VERSION}/daemonitor-cli-${DAEMONITOR_VERSION}-linux-x64.zip`,
        sha256: '3fa38b7abfd644ff212f08cdbd59f3e09eb882b49f2fbeff8637e45622f3a31b',
    },
    'darwin-arm64': {
        url: `https://github.com/cdsap/daemonitor/releases/download/v${DAEMONITOR_VERSION}/daemonitor-cli-${DAEMONITOR_VERSION}-macos-arm64.zip`,
        sha256: '0cac27a8ad517436a56bb1ef9a59ad19917dc6e7f48d45e42a5a14af2297c165',
    },
    'darwin-x64': {
        url: `https://github.com/cdsap/daemonitor/releases/download/v${DAEMONITOR_VERSION}/daemonitor-cli-${DAEMONITOR_VERSION}-macos-x64.zip`,
        sha256: '0d124c64f901096bca95cae3e76eee2f903d89331c12b9b7f3e0d87bfb2b7094',
    },
};

export interface InstallDaemonitorOptions {
    platform?: NodeJS.Platform;
    arch?: string;
    cacheRoot?: string;
    fetcher?: typeof fetch;
    extractor?: (archivePath: string, destinationDir: string) => Promise<void>;
}

function isSupportedVersion(version: string): boolean {
    const match = /^1\.(\d+)\.(\d+)$/.exec(version.trim());
    return Boolean(match && (Number(match[1]) > 3 || (Number(match[1]) === 3 && Number(match[2]) >= 3)));
}

async function verifyInstalledBinDir(binDir: string): Promise<string> {
    for (const name of ['daemonitor-cli', 'daemonitor-cored']) {
        const filePath = path.join(binDir, name);
        fs.accessSync(filePath, fs.constants.X_OK);
    }
    const output = await getExecOutput(path.join(binDir, 'daemonitor-cli'), ['--version'], { silent: true });
    const version = output.stdout.trim();
    if (!isSupportedVersion(version)) {
        throw new Error(`Daemonitor CLI 1.3.3 or later within 1.x is required (found "${version || 'unknown'}").`);
    }
    return version;
}

async function extractZip(archivePath: string, destinationDir: string): Promise<void> {
    try {
        await getExecOutput('unzip', ['-qo', archivePath, '-d', destinationDir], { silent: true });
        return;
    } catch {
        // Minimal Docker containers may omit unzip; fall back to Python's stdlib zipfile.
    }
    await getExecOutput('python3', ['-m', 'zipfile', '-e', archivePath, destinationDir], { silent: true });
}

async function downloadRelease(url: string, fetcher: typeof fetch): Promise<Buffer> {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const response = await fetcher(url, { signal: AbortSignal.timeout(30000) });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status} downloading ${url}`);
            }
            return Buffer.from(await response.arrayBuffer());
        } catch (error) {
            lastError = error;
            if (attempt === 0) await new Promise(resolve => setTimeout(resolve, 500));
        }
    }
    throw new Error(
        `Daemonitor download failed. Ensure network access to GitHub Releases or set daemonitor_bin_dir. ${lastError instanceof Error ? lastError.message : lastError}`
    );
}

function locateExtractedBinDir(extractDir: string): string {
    const candidates: string[] = [extractDir, path.join(extractDir, 'bin')];
    for (const entry of fs.readdirSync(extractDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const child = path.join(extractDir, entry.name);
        candidates.push(child, path.join(child, 'bin'));
    }
    const found = candidates.find(dir =>
        fs.existsSync(path.join(dir, 'daemonitor-cli')) && fs.existsSync(path.join(dir, 'daemonitor-cored'))
    );
    if (found) return found;
    const missing = ['daemonitor-cli', 'daemonitor-cored'].filter(name =>
        !candidates.some(dir => fs.existsSync(path.join(dir, name)))
    );
    throw new Error(`Daemonitor archive is missing ${missing.join(', ') || 'expected binaries'}`);
}

export async function installDaemonitor(options: InstallDaemonitorOptions = {}): Promise<string> {
    const platform = options.platform ?? process.platform;
    const arch = options.arch ?? process.arch;
    const key = `${platform}-${arch}`;
    const release = DAEMONITOR_RELEASES[key];
    if (!release) {
        throw new Error(`No prebuilt Daemonitor release is available for ${key}. Set daemonitor_bin_dir or collector: shell.`);
    }

    const cacheRoot = options.cacheRoot ?? process.env.RUNNER_TOOL_CACHE ?? os.tmpdir();
    const installRoot = path.join(cacheRoot, 'bpw-daemonitor', DAEMONITOR_VERSION, key);
    const cachedBinDir = path.join(installRoot, 'bin');

    if (fs.existsSync(cachedBinDir)) {
        try {
            const version = await verifyInstalledBinDir(cachedBinDir);
            core.info(`Using cached Daemonitor CLI ${version} from ${cachedBinDir}`);
            return cachedBinDir;
        } catch {
            fs.rmSync(installRoot, { recursive: true, force: true });
        }
    }

    core.info(`Downloading Daemonitor CLI ${DAEMONITOR_VERSION} (${key})`);
    const fetcher = options.fetcher ?? fetch;
    const archiveBytes = await downloadRelease(release.url, fetcher);
    const actualSha256 = crypto.createHash('sha256').update(archiveBytes).digest('hex');
    if (actualSha256 !== release.sha256) {
        throw new Error(`Daemonitor archive SHA-256 mismatch: expected ${release.sha256}, got ${actualSha256}`);
    }

    fs.mkdirSync(path.dirname(installRoot), { recursive: true });
    const stageDir = fs.mkdtempSync(path.join(path.dirname(installRoot), `.bpw-dm-install-${key}-`));
    try {
        const archivePath = path.join(stageDir, 'daemonitor.zip');
        const extractDir = path.join(stageDir, 'extract');
        const normalizedRoot = path.join(stageDir, 'normalized');
        const stagedBinDir = path.join(normalizedRoot, 'bin');
        fs.mkdirSync(extractDir, { recursive: true });
        fs.mkdirSync(stagedBinDir, { recursive: true });
        fs.writeFileSync(archivePath, archiveBytes);
        await (options.extractor ?? extractZip)(archivePath, extractDir);

        const extractedBinDir = locateExtractedBinDir(extractDir);
        for (const name of ['daemonitor-cli', 'daemonitor-cored']) {
            const target = path.join(stagedBinDir, name);
            fs.copyFileSync(path.join(extractedBinDir, name), target);
            fs.chmodSync(target, 0o755);
        }

        const version = await verifyInstalledBinDir(stagedBinDir);
        fs.rmSync(installRoot, { recursive: true, force: true });
        try {
            fs.renameSync(normalizedRoot, installRoot);
        } catch {
            // Concurrent install race or cross-device fallback: copy into place if still absent.
            if (!fs.existsSync(cachedBinDir)) {
                fs.cpSync(normalizedRoot, installRoot, { recursive: true });
            }
        }
        core.info(`Using Daemonitor CLI ${version} from ${cachedBinDir}`);
        return cachedBinDir;
    } finally {
        fs.rmSync(stageDir, { recursive: true, force: true });
    }
}
