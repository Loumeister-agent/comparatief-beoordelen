"""Serveert de build op 127.0.0.1, met hetzelfde basispad als GitHub Pages: serve.py MAP POORT"""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

BASE = "/comparatief-beoordelen/"


class App(SimpleHTTPRequestHandler):
    def send_head(self):
        path = urlsplit(self.path).path
        if path in ("/", BASE[:-1]):
            self.send_response(302)
            self.send_header("Location", BASE)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return None
        if not path.startswith(BASE):
            return self.send_error(404)
        self.path = path[len(BASE) - 1:]
        if not Path(self.translate_path(self.path)).is_file():
            if "." in path.rsplit("/", 1)[-1]:
                return self.send_error(404)
            self.path = "/index.html"  # een route van de app, zoals /results/3
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")  # na een update meteen de nieuwe versie
        super().end_headers()

    def log_request(self, *args):
        pass


if __name__ == "__main__":
    folder, port = sys.argv[1], int(sys.argv[2])
    ThreadingHTTPServer(("127.0.0.1", port), lambda *a: App(*a, directory=folder)).serve_forever()
