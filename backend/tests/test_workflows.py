"""O vigia precisa dizer o que falhou, inclusive quando o curl nem consegue conectar."""

import subprocess
from pathlib import Path

import yaml

WORKFLOW = Path(__file__).resolve().parents[2] / ".github" / "workflows" / "vigia.yml"


def test_watchdog_reports_every_check_when_the_site_is_unreachable(tmp_path):
    steps = yaml.safe_load(WORKFLOW.read_text(encoding="utf-8"))["jobs"]["vigia"]["steps"]
    curl = tmp_path / "curl"
    curl.write_text("#!/bin/sh\nprintf 000\nexit 28\n")
    curl.chmod(0o755)
    env = {"PATH": f"{tmp_path}:/usr/bin:/bin", "SITE": "https://s.test",
           "BACKEND": "https://b.test", "TEST_ALERT": "false"}
    # como o GitHub roda um passo sem "shell": bash -e
    done = subprocess.run(
        ["bash", "-e", "-c", steps[0]["run"]], env=env, capture_output=True, text=True
    )
    assert done.returncode == 1
    assert "A API não respondeu" in done.stdout
    assert "https://s.test/api/v1/auth/login respondeu 000" in done.stdout
