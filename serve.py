# -*- coding: utf-8 -*-
"""Awesome Security Papers 本地静态服务（预压缩 JSON 支持）。地址 http://127.0.0.1:4176"""
import http.server
import os

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), "site"))


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def guess_type(self, path):
        if path.endswith(".json.gz"):
            return "application/json"
        return super().guess_type(path)

    def end_headers(self):
        if self.path.split("?", 1)[0].endswith(".json.gz"):
            self.send_header("Content-Encoding", "gzip")
            self.send_header("Vary", "Accept-Encoding")
            self.send_header("Cache-Control", "public, max-age=0, must-revalidate")
        else:
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    http.server.ThreadingHTTPServer(("127.0.0.1", 4176), NoCacheHandler).serve_forever()
