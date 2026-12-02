# Static dev server with caching disabled (so edits show up on reload).
# Dev-only: PUT /__save/<name>.png stores a file in game/icons (used to export the generated icon).
import http.server, functools, sys, os, re
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(self, *a): pass
    def do_PUT(self):
        m = re.fullmatch(r'/__save/([a-z0-9\-]+\.png)', self.path)
        if not m: self.send_error(404); return
        n = int(self.headers.get('Content-Length', 0)); data = self.rfile.read(n)
        with open(os.path.join(root, 'icons', m.group(1)), 'wb') as f: f.write(data)
        self.send_response(204); self.end_headers()
port, root = int(sys.argv[1]), sys.argv[2]
http.server.ThreadingHTTPServer(('0.0.0.0', port), functools.partial(H, directory=root)).serve_forever()
