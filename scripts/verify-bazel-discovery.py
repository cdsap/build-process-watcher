"""Exercise the PATH probe against real Bazel and Daemonitor processes."""

from contextlib import ExitStack
import json
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import tempfile
import time


PROBE = Path(__file__).with_name("probe-bazel-discovery.mjs").resolve()


def run(args, **options):
    return subprocess.run(args, timeout=90, **options)


def eventually(check):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        if check():
            return
        time.sleep(0.2)
    raise RuntimeError("Timed out waiting for the fixture")


def stop(process):
    if process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)


def snapshots_ready(capture, expected_pids):
    for line in capture.read_text().splitlines():
        try:
            snapshot = json.loads(line)
        except json.JSONDecodeError:
            continue  # The watcher may be writing the final line.
        pids = {p["pid"] for p in snapshot.get("processes") or [] if p["type"] == "BAZEL_SERVER"}
        if expected_pids <= pids:
            return True
    return False


def verify_signal(root, evidence):
    """A delegate exposes the PID and allows a deterministic SIGTERM check."""
    delegate = root / "delegate"
    ready = root / "delegate.pid"
    delegate.write_text(f"#!{sys.executable}\nimport os, signal\nfrom pathlib import Path\nPath({str(ready)!r}).write_text(str(os.getpid()))\nsignal.pause()\n")
    delegate.chmod(0o755)
    shim = root / "signal-bin"
    run(["node", PROBE, "install", shim, delegate, evidence / "signal.log"], check=True)
    process = subprocess.Popen([shim / "bazel", "build"], cwd=root / "A")
    try:
        eventually(lambda: ready.exists() and ready.read_text().isdigit())
        assert int(ready.read_text()) == process.pid, "Bazel delegate must replace the shim"
        process.terminate()
        assert process.wait(timeout=5) == -signal.SIGTERM, "SIGTERM must reach the delegate"
    finally:
        stop(process)


def validate(real_bazel, daemonitor, invocations):
    evidence = invocations.parent / "bpw-bazel-validation"
    evidence.mkdir()
    assert Path(shutil.which("bazel")).resolve() != real_bazel.resolve(), "PATH probe is missing"

    # Keep the Unix socket path short on macOS.
    with tempfile.TemporaryDirectory(prefix="bpw-bazel-", dir="/tmp") as directory, ExitStack() as cleanup:
        root = Path(directory)
        truth = {}
        workspaces = {}
        for name in ("A", "B"):
            workspace = root / name
            workspace.mkdir()
            (workspace / "MODULE.bazel").write_text(f'module(name = "fixture_{name.lower()}")\n')
            (workspace / "BUILD.bazel").write_text('filegroup(name = "small", srcs = ["input.txt"])\n')
            (workspace / "input.txt").write_text(name)
            flags = ["--ignore_all_rc_files", f"--output_user_root={root / 'user-root'}"]
            if name == "B":
                flags.append(f"--output_base={root / 'custom-B'}")
            workspaces[workspace] = flags
            cleanup.callback(run, [real_bazel, *flags, "shutdown"], cwd=workspace)
            run([real_bazel, *flags, "build", "//:small"], cwd=workspace, check=True)
            info = run([real_bazel, *flags, "info", "server_pid"], cwd=workspace, check=True,
                       capture_output=True, text=True)
            truth[str(workspace.resolve())] = int(info.stdout.strip())
        assert len(set(truth.values())) == 2, truth

        socket = root / "core.sock"
        cli = [daemonitor / "daemonitor-cli", "--socket", socket, "--no-autostart"]
        with (evidence / "core.log").open("w") as output:
            core = subprocess.Popen([
                daemonitor / "daemonitor-cored", "-socket", socket, "-db", root / "watch.db",
                "-interval", "5s", "-gradle-user-home", root / "gradle",
            ], stdout=output, stderr=subprocess.STDOUT)
        cleanup.callback(stop, core)
        eventually(lambda: run([*cli, "health"], capture_output=True).returncode == 0)

        # Keep raw snapshots local to the fixture. They can include unrelated process arguments.
        capture = root / "snapshots.jsonl"
        with capture.open("w") as output, (evidence / "watch.log").open("w") as errors:
            watch = subprocess.Popen([*cli, "ps", "--watch", "--format", "jsonl", "--poll-interval", "5s"],
                                     stdout=output, stderr=errors)
        cleanup.callback(stop, watch)
        eventually(lambda: snapshots_ready(capture, set(truth.values())))

        builds = [subprocess.Popen(["bazel", *flags, "build", "//:small"], cwd=workspace)
                  for workspace, flags in workspaces.items()]
        for build in builds:
            cleanup.callback(stop, build)
        assert [build.wait(timeout=90) for build in builds] == [0, 0]
        time.sleep(6)
        stop(watch)
        result = run(["node", PROBE, "match", invocations, capture], check=True, capture_output=True, text=True)
        (evidence / "matches.log").write_text(result.stdout)
        records = [json.loads(line) for line in result.stdout.splitlines()]
        assert len(records) == 2 and {entry["workspace"]: entry["pid"] for entry in records} == truth, records

        workspace, flags = next(iter(workspaces.items()))
        invalid = [*flags, "build", "//:missing"]
        direct = run([real_bazel, *invalid], cwd=workspace, capture_output=True)
        wrapped = run(["bazel", *invalid], cwd=workspace, capture_output=True)
        assert direct.returncode > 0 and wrapped.returncode == direct.returncode
        verify_signal(root, evidence)
        print("Matched both warm servers and preserved Bazel exit status and delegate SIGTERM.")


if __name__ == "__main__":
    validate(*(Path(argument) for argument in sys.argv[1:]))
