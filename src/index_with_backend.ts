import { execFileSync } from 'child_process';
import { resolveCollector, startDaemonitor } from './lib/daemonitor';
import { installDaemonitor } from './lib/daemonitor_install';
import * as core from '@actions/core';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import {
  DEFAULT_LOG_FILE_NAME,
  resolveActionRuntimeStatePaths,
  resolveActionLogFileTarget,
} from './action_config';
import {
  resolveMonitoringFeatureFlags,
} from './monitoring_features';

async function run() {
  try {
    const collector = resolveCollector(core.getInput('collector'), core.getInput('daemonitor_bin_dir'));
    const requestedBackendUrl = process.env.BACKEND_URL || '';
    const requestedFrontendUrl = process.env.FRONTEND_URL || '';
    const remoteMonitoringRequested = core.getInput('remote_monitoring') === 'true';
    const runId = core.getInput('run_id') || `run-${Date.now()}`;
    const debugMode = core.getInput('debug') === 'true';
    const logFileInput = core.getInput('log_file') || DEFAULT_LOG_FILE_NAME;
    const workspaceDir = process.env.GITHUB_WORKSPACE;
    const runnerTempRoot = process.env.RUNNER_TEMP || os.tmpdir();
    const runtimeStatePaths = resolveActionRuntimeStatePaths({ runnerTempRoot, runId });
    const defaultLogPath = path.join(runtimeStatePaths.runnerTempDir, DEFAULT_LOG_FILE_NAME);
    const defaultLogPathExists =
      logFileInput === DEFAULT_LOG_FILE_NAME && fs.existsSync(defaultLogPath);
    const {
      runnerTempDir,
      logFilePath,
      defaultLogFile,
      collisionFallbackUsed,
    } = resolveActionLogFileTarget({
      runId,
      logFileInput,
      workspaceDir,
      runnerTempRoot,
      defaultLogPathExists,
    });
    fs.mkdirSync(runnerTempDir, { recursive: true });
    if (debugMode && collisionFallbackUsed) {
      core.info(`🧭 Log file already exists, using: ${logFilePath}`);
    }
    const interval = core.getInput('interval') || '5';
    const disableSummaryOutput = core.getInput('disable_summary_output') === 'true';
    const exportToBigqueryRequested = core.getInput('export_to_bigquery') === 'true';
    const freshnessDiagnosticsRequested = core.getInput('freshness_diagnostics') === 'true';

    const {
      enableBackend,
      backendUrl,
      frontendUrl,
      exportToBigquery,
      predictionMode,
      predictionTarget,
      predictionThrottleS,
      freshnessDiagnostics,
    } = resolveMonitoringFeatureFlags({
      remoteMonitoringRequested,
      exportToBigqueryRequested,
      freshnessDiagnosticsRequested,
      predictionMode: core.getInput('prediction_mode'),
      predictionTarget: core.getInput('prediction_target'),
      predictionThrottleS: core.getInput('prediction_throttle_s'),
      backendUrl: requestedBackendUrl,
      frontendUrl: requestedFrontendUrl,
      runId,
    });
    const useBackend = enableBackend && !!backendUrl;

    if (enableBackend && !requestedBackendUrl && debugMode) {
      core.info(`🔧 Backend enabled but no URL provided, using default URL: ${backendUrl}`);
    }

    if (exportToBigqueryRequested && !useBackend && debugMode) {
      core.info(`ℹ️  export_to_bigquery is ignored without remote_monitoring and a backend URL`);
    }

    // Show mode and essential info
    const mode = enableBackend ? 'Remote Monitoring' : 'Local Monitoring';
    core.info(`🚀 Build Process Watcher - ${mode} Mode`);
    
    if (debugMode) {
      core.info(`📋 Run ID: ${runId}`);
      core.info(`🌐 Backend URL: ${backendUrl || 'Not provided'}`);
      core.info(`⚙️  Remote Monitoring: ${enableBackend}`);
      core.info(`🐛 Debug Mode: ${debugMode}`);
      if (frontendUrl) {
        core.info(`🌐 Frontend URL: ${frontendUrl}`);
      }
    }

    // Export variables for the cleanup step
    core.exportVariable('ENABLE_BACKEND', enableBackend.toString());
    core.exportVariable('RUN_ID', runId);
    core.exportVariable('LOG_FILE', logFilePath);
    core.exportVariable('BPW_LOG_FILE_DEFAULT', defaultLogFile.toString());
    core.exportVariable('DISABLE_SUMMARY_OUTPUT', disableSummaryOutput.toString());
    core.exportVariable('EXPORT_TO_BIGQUERY', exportToBigquery ? 'true' : 'false');
    core.exportVariable('PREDICTION_MODE', predictionMode);
    core.exportVariable('PREDICTION_TARGET', predictionTarget);
    core.exportVariable('PREDICTION_THROTTLE_S', String(predictionThrottleS));
    core.exportVariable('FRESHNESS_DIAGNOSTICS', freshnessDiagnostics ? 'true' : 'false');
    
    // Also write RUN_ID to a file as a backup for the post step
    // This ensures the post step can always find the RUN_ID even if env vars aren't available
    try {
      const runIdFile = runtimeStatePaths.runIdFile;
      fs.writeFileSync(runIdFile, runId, 'utf8');
      if (debugMode) {
        core.info(`💾 Saved RUN_ID to file: ${runIdFile}`);
      }
    } catch (error) {
      // Non-critical - env var export should be sufficient
      if (debugMode) {
        core.warning(`⚠️  Failed to write RUN_ID to file: ${error}`);
      }
    }
    if (frontendUrl || backendUrl) {
      try {
        if (backendUrl) {
          fs.writeFileSync(runtimeStatePaths.backendUrlFile, backendUrl, 'utf8');
        }
        if (frontendUrl) {
          const baseFrontendUrl = frontendUrl.replace(/\/runs\/.*$/, '');
          fs.writeFileSync(runtimeStatePaths.frontendUrlFile, baseFrontendUrl, 'utf8');
        }
      } catch (error) {
        if (debugMode) {
          core.warning(`⚠️  Failed to write backend/frontend URL files: ${error}`);
        }
      }
    }

    // Set output for use in other steps
    core.setOutput('run_id', runId);
    core.setOutput('backend_url', backendUrl || '');
    core.setOutput('remote_monitoring', enableBackend.toString());
    core.setOutput('frontend_url', frontendUrl);
    core.setOutput('export_to_bigquery', exportToBigquery.toString());
    core.setOutput('prediction_mode', predictionMode);
    core.setOutput('prediction_target', predictionTarget);
    core.setOutput('prediction_throttle_s', String(predictionThrottleS));
    core.setOutput('freshness_diagnostics', freshnessDiagnostics.toString());

    core.setOutput('collector', collector.kind);

    const sourceCommit = core.getInput('daemonitor_source_commit') || undefined;
    if (sourceCommit && !collector.binDir) throw new Error('daemonitor_source_commit requires daemonitor_bin_dir from a source build');
    const binDir = collector.binDir || await installDaemonitor();
    const stateDir = await startDaemonitor({
      binDir, logFile: logFilePath, runId, interval: Number(interval),
      backendUrl: useBackend ? backendUrl : '', exportToBigquery, predictionMode, predictionTarget, predictionThrottleS, freshnessDiagnostics,
      sourceCommit,
    }, path.join(__dirname, 'daemonitor.js'));
    core.saveState('collector', collector.kind);
    core.exportVariable('BPW_COLLECTOR', collector.kind);
    core.saveState('daemonitor_state_dir', stateDir);
    core.exportVariable('BPW_DAEMONITOR_STATE_DIR', stateDir);
    if (process.platform !== 'win32') {
      const bazel = (process.env.PATH || '').split(path.delimiter).filter(Boolean)
        .map(dir => path.resolve(dir, 'bazel')).find(file => {
          try {
            fs.accessSync(file, fs.constants.X_OK);
            return fs.statSync(file).isFile();
          } catch { return false; }
        });
      if (bazel) {
        const shimDir = path.join(stateDir, 'bazel-bin');
        try {
          execFileSync(process.execPath, [
            path.join(__dirname, '..', 'scripts', 'probe-bazel-discovery.mjs'),
            'install', shimDir, bazel, path.join(stateDir, 'bazel-invocations.jsonl'),
          ]);
          core.addPath(shimDir);
        } catch (error) {
          core.warning(`Bazel invocation discovery could not start: ${String(error)}`);
        }
      }
    }
    core.info(`Daemonitor collection started for ${runId}`);
    if (enableBackend && frontendUrl) core.info(`Dashboard: ${frontendUrl}`);

  } catch (error) {
    if (error instanceof Error) {
      core.setFailed(error.message);
    } else {
      core.setFailed('Unknown error occurred');
    }
  }
}

run();
