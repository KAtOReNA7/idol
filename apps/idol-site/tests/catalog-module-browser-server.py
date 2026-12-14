"""Loopback-only fixture for the Codex browser. No API or media proxy."""
import argparse
import json
import pathlib
import re
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

parser = argparse.ArgumentParser()
parser.add_argument('--directory', required=True)
parser.add_argument('--port', type=int, default=4173)
args = parser.parse_args()
root = pathlib.Path(args.directory).resolve()
modules = {}
lock = threading.Lock()
policy = ("default-src 'none'; script-src 'self' 'unsafe-inline'; "
          "style-src 'self' 'unsafe-inline'; connect-src 'self'; "
          "img-src 'self' data:; font-src 'self'; frame-src 'self'; "
          "frame-ancestors 'self'; base-uri 'none'; form-action 'none'")
types = {'.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html'}
assets = {
    '/fonts/hearts2hearts/Inter-Latin-Variable.woff2': 'font/woff2',
    '/artist/ive/love-dive/starship-april.webp': 'image/webp',
    '/artist/illit/redesign-20261025/real-me-41.jpg': 'image/jpeg',
}


class Handler(BaseHTTPRequestHandler):
    def reply(self, content, mime, status=200):
        self.send_response(status)
        self.send_header('Content-Type', mime + ('; charset=utf-8' if mime.startswith('text/') else ''))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Security-Policy', policy)
        self.send_header('Content-Length', str(len(content)))
        self.end_headers()
        try:
            self.wfile.write(content)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path == '/fixture-transport':
            run = parse_qs(url.query).get('run', [''])[0]
            with lock:
                body = json.dumps(modules.get(run, [])).encode()
            return self.reply(body, 'application/json')
        if url.path in assets or url.path in ['/', '/index.html', '/viewer-390.html', '/viewer-1280.html']:
            relative = url.path[1:] or 'index.html'
        else:
            match = re.fullmatch(
                r'/cases/([a-z-]+)/([a-f0-9-]{36})/((?:chunks/)?[A-Za-z0-9_.-]+\.(?:js|css))?',
                url.path)
            if not match:
                return self.send_error(404)
            scenario, run, filename = match.groups()
            relative = filename or 'index.html'
            if relative.startswith('chunks/catalog-group-views-') and relative.endswith('.js'):
                with lock:
                    history = modules.setdefault(run, [])
                    attempt = len(history) + 1
                    history.append({'scenario': scenario, 'path': url.path, 'attempt': attempt})
                if scenario == 'import-error' and attempt == 1:
                    return self.reply(b'Synthetic module failure', 'text/plain', 503)
                if scenario in ['direct-groups', 'direct-detail', 'mixed-ids', 'back-pending']:
                    time.sleep(1.5)
                if scenario == 'timeout' and attempt == 1:
                    time.sleep(31)
        file = (root / relative).resolve()
        if not file.is_relative_to(root) or not file.is_file():
            return self.send_error(404)
        self.reply(file.read_bytes(), assets.get(url.path) or types[file.suffix])


ThreadingHTTPServer(('127.0.0.1', args.port), Handler).serve_forever()
