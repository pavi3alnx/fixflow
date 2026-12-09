"""FF-15 disposable local stack. Never consumes developer datasource configuration."""
import argparse
import base64
import hmac
import json
import os
from pathlib import Path
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = ROOT / ".ff15-runtime"
LABEL = "com.fixflow.ff15.owner"


def command(args, **kwargs):
    return subprocess.check_output(args, text=True, stderr=subprocess.PIPE, **kwargs).strip()


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def wait_http(url, processes=(), timeout=150, accepted=(200,)):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if any(p.poll() is not None for p in processes):
            raise RuntimeError("A project-owned service exited; inspect private runtime logs")
        try:
            with urllib.request.urlopen(url, timeout=2) as response:
                if response.status in accepted:
                    return
        except urllib.error.HTTPError as error:
            if error.code in accepted:
                return
        except (OSError, urllib.error.URLError):
            pass
        time.sleep(0.3)
    raise RuntimeError("Project-owned service readiness timed out")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["serve", "test"])
    parser.add_argument("playwright_args", nargs="*")
    args, extra = parser.parse_known_args()
    RUNTIME.mkdir(exist_ok=True, mode=0o700)
    # Exclusive lock; never adopt/kill a stale PID or reuse another run's resources.
    lock = RUNTIME / "active.lock"
    try:
        descriptor = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        raise SystemExit("A demo lock already exists. Verify the previous launcher has exited before removing only active.lock.")
    os.close(descriptor)
    owner = secrets.token_hex(16)
    suffix = secrets.token_hex(6)
    database = "ff15_" + suffix
    marker = secrets.token_hex(32)
    containers, processes, logs = [], [], []
    control = None
    state_file = RUNTIME / "state.json"
    state_file.unlink(missing_ok=True)
    npm = "npm.cmd" if os.name == "nt" else "npm"

    def container(image, ports, env=None):
        name = f"ff15-{suffix}-{len(containers)}"
        cmd = ["docker", "run", "-d", "--name", name, "--label", f"{LABEL}={owner}"]
        for port in ports:
            cmd += ["-p", f"127.0.0.1::{port}"]
        # Values travel through the child environment, never command-line arguments.
        for key in env or {}:
            cmd += ["-e", key]
        container_id = command(cmd + [image], env={**os.environ, **(env or {})})
        containers.append(container_id)
        return container_id

    def mapped(container_id, port):
        return int(command(["docker", "port", container_id, f"{port}/tcp"]).split(":")[-1])

    def spawn(name, argv, cwd, env):
        log = open(RUNTIME / f"{name}.log", "w", encoding="utf-8")
        logs.append(log)
        process = subprocess.Popen(argv, cwd=cwd, env=env, stdout=log, stderr=subprocess.STDOUT)
        processes.append(process)
        return process

    def stop(process):
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=10)

    try:
        db_password = secrets.token_urlsafe(36)
        pg = container("postgres:17-alpine", [5432], {"POSTGRES_DB": database,
                       "POSTGRES_USER": database, "POSTGRES_PASSWORD": db_password})
        db_port = mapped(pg, 5432)
        if db_port == 5432:
            raise RuntimeError("Refusing developer database port")
        for _ in range(200):
            try:
                command(["docker", "exec", pg, "pg_isready", "-h", "127.0.0.1", "-U", database, "-d", database])
                break
            except subprocess.CalledProcessError:
                time.sleep(0.3)
        else:
            raise RuntimeError("Disposable PostgreSQL not ready")
        # Both names and marker consist only of generated alphanumeric characters.
        command(["docker", "exec", pg, "psql", "-U", database, "-d", database,
                 "-v", "ON_ERROR_STOP=1", "-c", f"COMMENT ON DATABASE {database} IS '{marker}'"])
        mail = container("axllent/mailpit:v1.31.1", [1025, 8025])
        smtp_port, inbox_port = mapped(mail, 1025), mapped(mail, 8025)
        inbox = f"http://127.0.0.1:{inbox_port}"
        wait_http(inbox + "/api/v1/messages")
        api_port, web_port, ml_port = free_port(), free_port(), free_port()
        if api_port in (8081, 5432):
            raise RuntimeError("Refusing reserved developer ports")
        api, web, ml_url = (f"http://127.0.0.1:{p}" for p in (api_port, web_port, ml_port))
        ml_token = secrets.token_urlsafe(48)
        admin_password = secrets.token_urlsafe(27)
        python = ROOT / "ml-service" / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
        if not python.is_file():
            raise RuntimeError("Install the documented ML virtual environment first")
        ml = spawn("ml", [str(python), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1",
                   "--port", str(ml_port), "--no-access-log"], ROOT / "ml-service",
                   {**os.environ, "ML_SERVICE_TOKEN": ml_token})
        wait_http(ml_url + "/ready", [ml])
        settings = {
            "spring.profiles.active": "ff15-demo", "fixflow.demo.enabled": True,
            "fixflow.demo.marker": marker, "fixflow.demo.admin-password": admin_password,
            "server.address": "127.0.0.1", "server.port": api_port,
            "spring.datasource.url": f"jdbc:postgresql://127.0.0.1:{db_port}/{database}",
            "spring.datasource.username": database, "spring.datasource.password": db_password,
            "fixflow.auth.jwt-secret": base64.b64encode(secrets.token_bytes(48)).decode(),
            "fixflow.auth.otp-secret": base64.b64encode(secrets.token_bytes(48)).decode(),
            "fixflow.auth.university-domains": ["demo.fixflow.invalid"],
            "fixflow.auth.otp-ttl": "45s" if args.mode == "test" else "10m",
            "fixflow.auth.resend-cooldown": "1s" if args.mode == "test" else "60s",
            "fixflow.auth.cors-origins": [web], "fixflow.auth.mail-from": "noreply@demo.fixflow.invalid",
            "spring.mail.host": "127.0.0.1", "spring.mail.port": smtp_port,
            "spring.mail.username": "", "spring.mail.password": "",
            "spring.mail.properties.mail.smtp.auth": False,
            "spring.mail.properties.mail.smtp.starttls.enable": False,
            "spring.mail.properties.mail.smtp.starttls.required": False,
            "fixflow.photos.provider": "local", "fixflow.photos.local-root": str(RUNTIME / suffix / "photos"),
            "fixflow.ml.enabled": True, "fixflow.ml.url": ml_url, "fixflow.ml.token": ml_token,
            "fixflow.ml.timeout-ms": 3000,
        }
        app_dir = RUNTIME / suffix
        app_dir.mkdir(mode=0o700)
        jar = app_dir / "backend.jar"
        shutil.copy2(ROOT / "backend/target/backend-0.0.1-SNAPSHOT.jar", jar)
        # Oracle's PATH javapath shim may spawn a detached JVM on Windows.
        java_settings = subprocess.run(["java", "-XshowSettings:properties", "-version"], capture_output=True, text=True, check=True)
        import re
        java_home = re.search(r"java.home = (.+)", java_settings.stderr).group(1).strip()
        java = str(Path(java_home) / "bin" / ("java.exe" if os.name == "nt" else "java"))
        backend_env = {key:value for key,value in os.environ.items()
                       if not key.startswith("SPRING_") and key not in ("JAVA_TOOL_OPTIONS","JDK_JAVA_OPTIONS","_JAVA_OPTIONS")}
        backend = spawn("backend", [java, "-jar", str(jar)], ROOT / "backend",
                        {**backend_env, "SPRING_APPLICATION_JSON": json.dumps(settings)})
        wait_http(api + "/api/auth/me", [backend], accepted=(401,))
        # Direct node entry avoids orphan npm/cmd children on Windows cleanup.
        frontend = spawn("frontend", ["node", "node_modules/vite/bin/vite.js", "--host", "127.0.0.1",
                         "--port", str(web_port), "--strictPort"], ROOT / "frontend",
                         {**os.environ, "VITE_API_BASE_URL": api,
                          "VITE_UNIVERSITY_EMAIL_DOMAINS": "demo.fixflow.invalid",
                          "VITE_OTP_RESEND_COOLDOWN_SECONDS": "1" if args.mode == "test" else "60"})
        wait_http(web, [frontend])
        control_token = secrets.token_urlsafe(48)

        class Control(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def do_POST(self):
                if self.path != "/ml/stop" or not hmac.compare_digest(
                        self.headers.get("X-FF15-Control", ""), control_token):
                    self.send_response(403)
                else:
                    stop(ml)  # Only this launcher's exact child process; never a caller-supplied PID.
                    self.send_response(204)
                self.end_headers()

        control = ThreadingHTTPServer(("127.0.0.1", 0), Control)
        threading.Thread(target=control.serve_forever, daemon=True).start()
        state = {"api": api, "web": web, "inbox": inbox, "ml": ml_url,
                 "control": f"http://127.0.0.1:{control.server_port}", "controlToken": control_token,
                 "adminEmail": "administrator@demo.fixflow.invalid", "password": admin_password,
                 "database": database, "databasePort": db_port}
        fd = os.open(state_file, os.O_CREAT | os.O_WRONLY | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as file:
            json.dump(state, file)
        print(f"FF15_READY frontend={web} backend={api} inbox={inbox} ml={ml_url} databasePort={db_port} smtpPort={smtp_port}", flush=True)
        print("Generated credentials are in ignored .ff15-runtime/state.json; do not share this file.", flush=True)
        if args.mode == "test":
            browser_env = {**os.environ, "FF15_STATE": str(state_file)}
            browser_env.pop("NO_COLOR", None)
            result = subprocess.run([npm, "exec", "--", "playwright", "test", *args.playwright_args, *extra],
                                    cwd=ROOT / "frontend", env=browser_env)
            return result.returncode
        while True:
            if backend.poll() is not None or frontend.poll() is not None:
                raise RuntimeError("A demo application exited")
            time.sleep(1)
    finally:
        if control:
            control.shutdown()
            control.server_close()
        for process in reversed(processes):
            stop(process)
        for log in logs:
            log.close()
        for container_id in reversed(containers):
            actual = command(["docker", "inspect", "--format", '{{index .Config.Labels "' + LABEL + '"}}', container_id])
            if hmac.compare_digest(actual, owner):
                command(["docker", "rm", "-f", "-v", container_id])
        owned_photos = (RUNTIME / suffix).resolve()
        if owned_photos.parent == RUNTIME.resolve() and owned_photos.name == suffix and owned_photos.exists():
            shutil.rmtree(owned_photos)
        state_file.unlink(missing_ok=True)
        lock.unlink(missing_ok=True)


if __name__ == "__main__":
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(130))
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(130)
    except Exception:
        import traceback
        with open(RUNTIME / "launcher-error.log", "w", encoding="utf-8") as log:
            traceback.print_exc(file=log)
        # Never echo subprocess arguments/environment, which may contain generated credentials.
        print("FF-15 launcher failed; inspect ignored runtime logs. No developer resources were adopted.", file=sys.stderr)
        sys.exit(1)
