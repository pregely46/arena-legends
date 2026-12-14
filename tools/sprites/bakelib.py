"""Utilidades del generador de sprites: servidor local, Chrome sin cabeza, llamadas a la página bake.html."""
import base64, http.server, io, json, os, socketserver, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ARGS = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl", "--no-sandbox"]

class _Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()

class Baker:
    def __init__(self):
        self.httpd = socketserver.TCPServer(('127.0.0.1', 0), _Q); self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()
        self.pw = sync_playwright().start()
        self.browser = self.pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=ARGS)
        self.page = self.browser.new_page(viewport={"width": 800, "height": 800})
        self.errors = []
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.on("console", lambda m: self.errors.append(m.text) if m.type == "error" else None)
        self.page.goto(f"http://127.0.0.1:{self.port}/tools/sprites/bake.html")
        self.page.wait_for_function("window.bakeReady===true", timeout=60000)
    def url(self, rel): return f"http://127.0.0.1:{self.port}/{rel}"
    def call(self, fn, *args, timeout=600000):
        self.page.set_default_timeout(timeout)
        return self.page.evaluate("([fn,args])=>window[fn](...args)", [fn, list(args)])
    def close(self):
        self.browser.close(); self.pw.stop(); self.httpd.shutdown()
