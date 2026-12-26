import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as core from '@actions/core';
import { getExecOutput } from '@actions/exec';
import { daemonitorBinaryNames } from './daemonitor_codec';

export const DAEMONITOR_VERSION = '1.5.0';

export interface DaemonitorReleaseAsset {
    url: string;
    sha256: string;
    /** SHA-256 of each extracted binary. These digests are not stored in the cache. */
    binaries: Record<string, string>;
}

export const DAEMONITOR_RELEASES: Record<string, DaemonitorReleaseAsset> = {
    'linux-x64': {
        url: `https://github.com/cdsap/daemonitor/releases/download/v${DAEMONITOR_VERSION}/daemonitor-cli-${DAEMONITOR_VERSION}-linux-x64.zip`,
        sha256: '0cb15aee410b77b20c8dfea1511029a529e675d062d10e76b24d16697462184d',
        binaries: {
            'daemonitor-cli': '3eeac79861b05782e23e799d1724dc4d568000b2f0548f4dad0a112ad4a77e7d',
            'daemonitor-cored': '9849eb7b34f312030238c0c7f4327faa47e8f880d33e890c3076dc79a14d5c1b',
        },
    },
    'darwin-arm64': {
        url: `https://github.com/cdsap/daemonitor/releases/download/v${DAEMONITOR_VERSION}/daemonitor-cli-${DAEMONITOR_VERSION}-macos-arm64.zip`,
        sha256: '9624f53d57fed18f066f377971bb3a10ee251183bde5ad1503428b699565ad26',
        binaries: {
            'daemonitor-cli': 'e999e79be2ae52ad838520be694e920d9b32b6e007e1774fca65514340302225',
            'daemonitor-cored': '0934ecacf114048a2b683f603a17f9685a48af5899d0a93b199f1f8846d4e86f',
        },
    },
    'darwin-x64': {
        url: `https://github.com/cdsap/daemonitor/releases/download/v${DAEMONITOR_VERSION}/daemonitor-cli-${DAEMONITOR_VERSION}-macos-x64.zip`,
        sha256: 'cb2dab5a9ba40dc022ee64f7cf6fe731a043a9559180a047360221b2122bfd8b',
        binaries: {
            'daemonitor-cli': 'f99e78b23eafe78344bd43a85bc2d1e2e84608a1ec29c174caea63cf8157d64a',
            'daemonitor-cored': '4cacd0e003e217253a7f32e7a4f064673ee47403e8a0afdfe65b02b7e9e744d3',
        },
    },
    'linux-arm64': {
        url: `https://github.com/cdsap/daemonitor/releases/download/v${DAEMONITOR_VERSION}/daemonitor-cli-${DAEMONITOR_VERSION}-linux-arm64.zip`,
        sha256: '58298d582640d365fd9c7eb206edf76d6314d782e49cb7adf6790b048bbd6787',
        binaries: {
            'daemonitor-cli': '686b9bef9ff677c590a7e6cd00ecfc9458a852ecb864e47479c50257da06449b',
            'daemonitor-cored': 'd91f736d80845f2d5445759776980abebe4eb388cb3dd12279f932c520472e64',
        },
    },
    'win32-x64': {
        url: `https://github.com/cdsap/daemonitor/releases/download/v${DAEMONITOR_VERSION}/daemonitor-cli-${DAEMONITOR_VERSION}-windows-x64.zip`,
        sha256: '4ab04242ccea1fd3ae8a5454f91f18efb8ae1ba177996c812fa9458c240b9de5',
        binaries: {
            'daemonitor-cli.exe': '7af04f5eb54a8499a39491d7ec5d07c5fe6bb9ce923d61a20d1967fc95a77388',
            'daemonitor-cored.exe': 'e2f3e9d2487303f1e7994c47c954f1d62e8b0d460a91f198a915565bde417cd7',
        },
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

function fileSha256(filePath: string): string {
    return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

async function verifyInstalledBinDir(binDir: string, platform: NodeJS.Platform, expected: Record<string, string>): Promise<string> {
    const [cliName, ...rest] = daemonitorBinaryNames(platform);
    for (const name of [cliName, ...rest]) {
        const filePath = path.join(binDir, name);
        fs.accessSync(filePath, fs.constants.X_OK);
        const digest = fileSha256(filePath);
        if (digest !== expected[name]) {
            throw new Error(`Daemonitor binary SHA-256 mismatch for ${name}: expected ${expected[name] || 'unset'}, got ${digest}`);
        }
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
            const version = await verifyInstalledBinDir(cachedBinDir, platform, release.binaries);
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

        const version = await verifyInstalledBinDir(stagedBinDir, platform, release.binaries);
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
