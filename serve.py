"""Small web server for the games (used by PLAY.bat).

Same as `python -m http.server`, but it tells the browser not to cache files,
so a new version of a game always loads. The pose model is the only exception
(it is large and never changes).

Usage: python serve.py [port] [--lan]
"""
import argparse
import http.server
import os
from functools import partial

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "web")


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".wasm": "application/wasm",
        ".task": "application/octet-stream",
    }

    def end_headers(self):
        if self.path.endswith(".task"):
            self.send_header("Cache-Control", "max-age=604800")
        else:
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass  # keep the window quiet


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Serve TinyMotion locally.")
    parser.add_argument("port", type=int, nargs="?", default=8000)
    parser.add_argument("--lan", action="store_true", help="Listen on all IPv4 interfaces for a trusted network preview.")
    args = parser.parse_args()
    host = "0.0.0.0" if args.lan else "127.0.0.1"
    server = http.server.ThreadingHTTPServer((host, args.port), partial(Handler, directory=ROOT))
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
