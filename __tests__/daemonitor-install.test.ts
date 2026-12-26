import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { getExecOutput } from '@actions/exec';
import { DAEMONITOR_RELEASES, DAEMONITOR_VERSION, installDaemonitor } from '../src/lib/daemonitor_install';

jest.mock('@actions/exec', () => ({ getExecOutput: jest.fn() }));
jest.mock('@actions/core', () => ({ info: jest.fn() }));

const execute = getExecOutput as jest.MockedFunction<typeof getExecOutput>;
const result = (stdout = '') => ({ exitCode: 0, stdout, stderr: '' });

describe('automatic Daemonitor installation', () => {
  let cacheRoot: string;
  const originalLinuxSha = DAEMONITOR_RELEASES['linux-x64'].sha256;
  const originalLinuxBins = { ...DAEMONITOR_RELEASES['linux-x64'].binaries };
  const fakeZip = Buffer.from('fake-daemonitor-archive');
  const fakeZipSha = crypto.createHash('sha256').update(fakeZip).digest('hex');
  const fakeBin = '#!/bin/sh\n';
  const fakeBinSha = crypto.createHash('sha256').update(fakeBin).digest('hex');

  const okFetcher = (bytes = fakeZip) =>
    jest.fn(async () => new Response(bytes, { status: 200 })) as unknown as typeof fetch;

  const writeFakeBinaries = (includeCore = true, topDir = '') => async (_archivePath: string, destinationDir: string) => {
    const binDir = topDir ? path.join(destinationDir, topDir, 'bin') : path.join(destinationDir, 'bin');
    fs.mkdirSync(binDir, { recursive: true });
    fs.writeFileSync(path.join(binDir, 'daemonitor-cli'), fakeBin, { mode: 0o644 });
    if (includeCore) {
      fs.writeFileSync(path.join(binDir, 'daemonitor-cored'), fakeBin, { mode: 0o644 });
    }
  };

  beforeEach(() => {
    execute.mockReset();
    cacheRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bpw-dm-cache-'));
    DAEMONITOR_RELEASES['linux-x64'].sha256 = fakeZipSha;
    DAEMONITOR_RELEASES['linux-x64'].binaries = {
      'daemonitor-cli': fakeBinSha,
      'daemonitor-cored': fakeBinSha,
    };
  });

  afterEach(() => {
    DAEMONITOR_RELEASES['linux-x64'].sha256 = originalLinuxSha;
    DAEMONITOR_RELEASES['linux-x64'].binaries = originalLinuxBins;
    fs.rmSync(cacheRoot, { recursive: true, force: true });
  });

  it('downloads, verifies SHA-256, extracts, caches, and reuses the binaries', async () => {
    const fetcher = okFetcher();
    execute.mockResolvedValue(result(`${DAEMONITOR_VERSION}\n`));

    const expectedBinDir = path.join(cacheRoot, 'bpw-daemonitor', DAEMONITOR_VERSION, 'linux-x64', 'bin');
    const first = await installDaemonitor({
      platform: 'linux',
      arch: 'x64',
      cacheRoot,
      fetcher,
      extractor: writeFakeBinaries(true),
    });
    expect(first).toBe(expectedBinDir);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(expect.stringMatching(/bin\/daemonitor-cli$/), ['--version'], { silent: true });

    // Second call reuses the verified cached binaries without hitting the network.
    const second = await installDaemonitor({
      platform: 'linux',
      arch: 'x64',
      cacheRoot,
      fetcher,
      extractor: writeFakeBinaries(true),
    });
    expect(second).toBe(expectedBinDir);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenLastCalledWith(path.join(expectedBinDir, 'daemonitor-cli'), ['--version'], { silent: true });
  });

  it('discards a cached binary whose SHA-256 does not match before running it', async () => {
    const binDir = path.join(cacheRoot, 'bpw-daemonitor', DAEMONITOR_VERSION, 'linux-x64', 'bin');
    fs.mkdirSync(binDir, { recursive: true });
    fs.writeFileSync(path.join(binDir, 'daemonitor-cli'), 'planted-cli', { mode: 0o755 });
    fs.writeFileSync(path.join(binDir, 'daemonitor-cored'), 'planted-core', { mode: 0o755 });
    execute.mockResolvedValue(result(`${DAEMONITOR_VERSION}\n`));
    const fetcher = okFetcher();

    const installed = await installDaemonitor({
      platform: 'linux',
      arch: 'x64',
      cacheRoot,
      fetcher,
      extractor: writeFakeBinaries(true),
    });

    expect(installed).toBe(binDir);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls[0][0]).not.toBe(path.join(binDir, 'daemonitor-cli'));
    expect(fs.readFileSync(path.join(binDir, 'daemonitor-cli'), 'utf8')).toBe(fakeBin);
  });

  it('handles release archives with a top-level version directory', async () => {
    execute.mockResolvedValueOnce(result(`${DAEMONITOR_VERSION}\n`));
    const binDir = await installDaemonitor({
      platform: 'linux',
      arch: 'x64',
      cacheRoot,
      fetcher: okFetcher(),
      extractor: writeFakeBinaries(true, `daemonitor-cli-${DAEMONITOR_VERSION}`),
    });
    expect(binDir).toBe(path.join(cacheRoot, 'bpw-daemonitor', DAEMONITOR_VERSION, 'linux-x64', 'bin'));
    expect(fs.existsSync(path.join(binDir, 'daemonitor-cli'))).toBe(true);
    expect(fs.existsSync(path.join(binDir, 'daemonitor-cored'))).toBe(true);
  });

  it('rejects archives whose SHA-256 checksum does not match', async () => {
    const fetcher = okFetcher(Buffer.from('tampered-archive'));
    await expect(
      installDaemonitor({
        platform: 'linux',
        arch: 'x64',
        cacheRoot,
        fetcher,
        extractor: writeFakeBinaries(true),
      })
    ).rejects.toThrow(/SHA-256 mismatch/);
  });

  it.each(['1.0.7', '1.3.2', '2.0.0', 'dev', ''])('rejects unsupported CLI version %s', async version => {
    execute.mockResolvedValueOnce(result(version));
    await expect(
      installDaemonitor({
        platform: 'linux',
        arch: 'x64',
        cacheRoot,
        fetcher: okFetcher(),
        extractor: writeFakeBinaries(true),
      })
    ).rejects.toThrow(/1\.3\.3/);
  });

  it('fails before starting collection if the archive omits daemonitor-cored', async () => {
    await expect(
      installDaemonitor({
        platform: 'linux',
        arch: 'x64',
        cacheRoot,
        fetcher: okFetcher(),
        extractor: writeFakeBinaries(false),
      })
    ).rejects.toThrow(/daemonitor-cored/);
    expect(execute).not.toHaveBeenCalled();
  });

  it('publishes archives for every Daemonitor 1.5.0 CLI platform', () => {
    expect(Object.keys(DAEMONITOR_RELEASES).sort()).toEqual([
      'darwin-arm64',
      'darwin-x64',
      'linux-arm64',
      'linux-x64',
      'win32-x64',
    ]);
    for (const asset of Object.values(DAEMONITOR_RELEASES)) {
      expect(asset.sha256).toMatch(/^[a-f0-9]{64}$/);
      for (const digest of Object.values(asset.binaries)) {
        expect(digest).toMatch(/^[a-f0-9]{64}$/);
      }
    }
  });

  it('rejects unsupported runner architectures cleanly', async () => {
    await expect(
      installDaemonitor({ platform: 'win32', arch: 'arm64', cacheRoot, fetcher: okFetcher() })
    ).rejects.toThrow(/No prebuilt Daemonitor release/);
  });

  it('reports download failure instead of falling back to shell', async () => {
    const fetcher = jest.fn(async () => new Response('down', { status: 503 })) as unknown as typeof fetch;
    await expect(
      installDaemonitor({
        platform: 'linux',
        arch: 'x64',
        cacheRoot,
        fetcher,
        extractor: writeFakeBinaries(true),
      })
    ).rejects.toThrow(/Daemonitor download failed/);
  });
});
