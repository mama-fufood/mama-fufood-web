#!/usr/bin/env python3
"""本機預覽網站，並接上本機的後端與測試用的 Google 用戶端。

    python3 tools/serve_local.py            # http://localhost:8003

和 `python3 -m http.server 8003` 一樣提供這個資料夾的檔案，只在送出時換掉三個地方，
磁碟上的檔案一個字都不改，所以不會不小心提交本機的設定：

- js/config.js 的 googleClientId：換成 router-backend/.env 的 MAMA_FUFOOD__GOOGLE_CLIENT_ID
  （本機測試用的 OAuth 用戶端，來源只登記 http://localhost:8003）。
- js/config.js 的 apiBase：換成本機後端（預設 http://localhost:5010/mama-fufood）。
- index.html、admin.html、cloud.html 內容安全政策的 connect-src：加上本機後端，瀏覽器才不會擋下請求。

只接受本機的連線（127.0.0.1）。只用 Python 內建的模組。
"""

from __future__ import annotations

import argparse
import functools
import re
import sys
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

SITE = Path(__file__).resolve().parent.parent
DEFAULT_ENV = SITE.parent / "router-backend" / ".env"
CLIENT_ID_KEY = "MAMA_FUFOOD__GOOGLE_CLIENT_ID"
PAGES_WITH_BACKEND = {"/", "/index.html", "/admin.html", "/cloud.html"}


def read_env_value(env_file: Path, key: str) -> str:
    """從 .env 讀一個值（KEY=VALUE，忽略註解與前後的引號）。只回傳要的那一個。"""
    if not env_file.is_file():
        sys.exit(f"找不到 {env_file}。先照 README 的「接上本機的後端」建立它，填好 {key}。")
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        name, value = line.split("=", 1)
        if name.strip().removeprefix("export ").strip() == key:
            value = value.strip().strip('"').strip("'")
            if value:
                return value
    sys.exit(f"{env_file} 裡沒有 {key}（測試用 OAuth 用戶端的 ID）。")


def local_config(text: str, client_id: str, api_base: str) -> str:
    out, n1 = re.subn(r'(googleClientId:\s*)"[^"]*"', lambda m: f'{m.group(1)}"{client_id}"', text)
    out, n2 = re.subn(r'(apiBase:\s*)"[^"]*"', lambda m: f'{m.group(1)}"{api_base}"', out)
    if n1 != 1 or n2 != 1:
        raise ValueError("js/config.js 找不到 googleClientId 或 apiBase，這支工具要跟著改")
    return out


def local_csp(html: str, backend_origin: str) -> str:
    out, n = re.subn(r"connect-src 'self'", f"connect-src 'self' {backend_origin}", html, count=1)
    if n != 1:
        raise ValueError("內容安全政策找不到 connect-src 'self'，這支工具要跟著改")
    return out


class Handler(SimpleHTTPRequestHandler):
    client_id = ""
    api_base = ""
    backend_origin = ""

    def do_GET(self) -> None:  # noqa: N802 (http.server 的命名)
        path = urlsplit(self.path).path
        try:
            if path == "/js/config.js":
                body = local_config((SITE / "js/config.js").read_text(encoding="utf-8"), self.client_id, self.api_base)
                return self._send(body, "text/javascript; charset=utf-8")
            if path in PAGES_WITH_BACKEND:
                page = "index.html" if path == "/" else path.lstrip("/")
                body = local_csp((SITE / page).read_text(encoding="utf-8"), self.backend_origin)
                return self._send(body, "text/html; charset=utf-8")
        except ValueError as e:
            return self.send_error(HTTPStatus.INTERNAL_SERVER_ERROR, str(e))
        super().do_GET()

    def end_headers(self) -> None:
        # 換掉的內容和磁碟上的不一樣：不讓瀏覽器快取，換回 http.server 時才不會拿到舊的設定。
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send(self, body: str, content_type: str) -> None:
        data = body.encode("utf-8")
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def main() -> None:
    p = argparse.ArgumentParser(description="本機預覽網站，接上本機後端與測試用的 Google 用戶端")
    p.add_argument("--port", type=int, default=8003, help="預設 8003，要和測試用戶端登記的來源一樣")
    p.add_argument("--backend", default="http://localhost:5010", help="本機後端的網址（不含 /mama-fufood）")
    p.add_argument("--env", type=Path, default=DEFAULT_ENV, help=f"讀 {CLIENT_ID_KEY} 的 .env，預設 {DEFAULT_ENV}")
    args = p.parse_args()

    backend = args.backend.rstrip("/")
    parts = urlsplit(backend)
    if parts.scheme not in ("http", "https") or not parts.netloc:
        sys.exit("--backend 要是完整的網址，例如 http://localhost:5010")
    Handler.client_id = read_env_value(args.env, CLIENT_ID_KEY)
    Handler.api_base = f"{backend}/mama-fufood"
    Handler.backend_origin = f"{parts.scheme}://{parts.netloc}"

    server = ThreadingHTTPServer(("127.0.0.1", args.port), functools.partial(Handler, directory=str(SITE)))
    print(f"http://localhost:{args.port}  （後端 {Handler.api_base}，Google 用戶端讀自 {args.env}）")
    print("按 Control + C 停止。")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
