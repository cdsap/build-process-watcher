import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as core from '@actions/core';
import { getExecOutput } from '@actions/exec';
import { daemonitorBinaryNames } from './daemonitor_codec';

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
    'linux-arm64': {
        url: `https://github.com/cdsap/daemonitor/releases/download/v${DAEMONITOR_VERSION}/daemonitor-cli-${DAEMONITOR_VERSION}-linux-arm64.zip`,
        sha256: '8830ed902d8bdd766342ff7af8573d43eab1b3c31ef9fd4323417ff7d13be85e',
    },
    'win32-x64': {
        url: `https://github.com/cdsap/daemonitor/releases/download/v${DAEMONITOR_VERSION}/daemonitor-cli-${DAEMONITOR_VERSION}-windows-x64.zip`,
        sha256: '904957ca77ba2e2ef87517e60fe160fddd762a7fd549228fc213428a72bf28dc',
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

async function verifyInstalledBinDir(binDir: string, platform: NodeJS.Platform): Promise<string> {
    const [cliName] = daemonitorBinaryNames(platform);
    for (const name of daemonitorBinaryNames(platform)) {
        const filePath = path.join(binDir, name);
        fs.accessSync(filePath, fs.constants.X_OK);
    }
    const output = await getExecOutput(path.join(binDir, cliName), ['--version'], { silent: true });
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
        // Windows release zips use backslashes, which unzip rejects. Python normalizes them.
    }
    const extractor = [
        path.join(__dirname, '..', 'scripts', 'extract-daemonitor-zip.py'),
        path.join(__dirname, '..', '..', 'scripts', 'extract-daemonitor-zip.py'),
    ].find(candidate => fs.existsSync(candidate));
    if (!extractor) throw new Error('Daemonitor zip extractor is missing from the Action checkout');
    await getExecOutput('python3', [extractor, archivePath, destinationDir], { silent: true });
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

function locateExtractedBinDir(extractDir: string, names: readonly [string, string]): string {
    const candidates: string[] = [extractDir, path.join(extractDir, 'bin')];
    for (const entry of fs.readdirSync(extractDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const child = path.join(extractDir, entry.name);
        candidates.push(child, path.join(child, 'bin'));
    }
    const found = candidates.find(dir => names.every(name => fs.existsSync(path.join(dir, name))));
    if (found) return found;
    const missing = names.filter(name => !candidates.some(dir => fs.existsSync(path.join(dir, name))));
    throw new Error(`Daemonitor archive is missing ${missing.join(', ') || 'expected binaries'}`);
}

export async function installDaemonitor(options: InstallDaemonitorOptions = {}): Promise<string> {
    const platform = options.platform ?? process.platform;
    const arch = options.arch ?? process.arch;
    const key = `${platform}-${arch}`;
    const release = DAEMONITOR_RELEASES[key];
    if (!release) {
        throw new Error(`No prebuilt Daemonitor release is available for ${key}. Set daemonitor_bin_dir to a matching CLI and Core pair.`);
    }

    const cacheRoot = options.cacheRoot ?? process.env.RUNNER_TOOL_CACHE ?? os.tmpdir();
    const installRoot = path.join(cacheRoot, 'bpw-daemonitor', DAEMONITOR_VERSION, key);
    const cachedBinDir = path.join(installRoot, 'bin');

    if (fs.existsSync(cachedBinDir)) {
        try {
            const version = await verifyInstalledBinDir(cachedBinDir, platform);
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

        const binaryNames = daemonitorBinaryNames(platform);
        const extractedBinDir = locateExtractedBinDir(extractDir, binaryNames);
        for (const name of binaryNames) {
            const target = path.join(stagedBinDir, name);
            fs.copyFileSync(path.join(extractedBinDir, name), target);
            fs.chmodSync(target, 0o755);
        }

        const version = await verifyInstalledBinDir(stagedBinDir, platform);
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
