#!/usr/bin/env python3
"""Optional read-only LAN media catalog for your own video folder."""
import argparse
import json
import mimetypes
import re
import secrets
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

ALLOWED={".mp4",".m4v",".mkv",".webm",".mov",".ts",".mpg",".mpeg",".avi",".vtt"}
VIDEO=ALLOWED-{".vtt"}

def handler_for(root, token):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):
            # Avoid exposing the access token in routine request logs.
            pass

        def fail(self, status):
            self.send_response(status)
            self.send_header("Content-Length", "0")
            self.end_headers()

        def send_headers(self, status, length, content_type, extra=None):
            self.send_response(status)
            self.send_header("Content-Type",content_type)
            self.send_header("Content-Length",str(length))
            self.send_header("Access-Control-Allow-Origin","*")
            self.send_header("Access-Control-Expose-Headers","Content-Range, Accept-Ranges")
            self.send_header("Cache-Control","no-store")
            self.send_header("X-Content-Type-Options","nosniff")
            for k,v in (extra or {}).items(): self.send_header(k,str(v))
            self.end_headers()

        def catalog(self, head):
            items=[]
            for path in sorted(root.rglob("*")):
                if len(items)>=400: break
                try:
                    if not path.is_file() or path.suffix.lower() not in VIDEO or not path.resolve().is_relative_to(root): continue
                    relative=path.relative_to(root).as_posix()
                    item={"title":path.stem,"url":"video/"+quote(relative,safe="/"),"category":"Local media"}
                    sub=path.with_suffix(".vtt")
                    if sub.is_file() and sub.resolve().is_relative_to(root):
                        item["subtitles"]=[{"url":"video/"+quote(sub.relative_to(root).as_posix(),safe="/"),"label":"Subtitles","lang":"en"}]
                    items.append(item)
                except OSError: continue
            data=json.dumps({"schema":"cloudstream-webos/v1","title":"Local media","items":items},ensure_ascii=False).encode()
            if len(data)>1_000_000: return self.fail(413)
            self.send_headers(200,len(data),"application/json; charset=utf-8")
            if not head:self.wfile.write(data)

        def file(self, relative, head):
            try:
                p=(root/unquote(relative)).resolve()
                if not p.is_relative_to(root) or not p.is_file() or p.suffix.lower() not in ALLOWED: return self.fail(404)
                f=p.open("rb")
            except (OSError,ValueError): return self.fail(404)
            with f:
                size=p.stat().st_size
                start,end,status=0,size-1,200
                r=self.headers_in_range()
                extra={"Accept-Ranges":"bytes"}
                if r:
                    match=re.fullmatch(r"bytes=(\d*)-(\d*)",r)
                    if not match or not (match[1] or match[2]) or size==0:
                        self.send_headers(416,0,"text/plain",{"Content-Range":f"bytes */{size}"});return
                    if match[1]:
                        start=int(match[1]);end=min(size-1,int(match[2])) if match[2] else size-1
                    else:
                        count=int(match[2]);start=max(0,size-count);end=size-1
                    if start>=size or end<start:
                        self.send_headers(416,0,"text/plain",{"Content-Range":f"bytes */{size}"});return
                    status=206;extra["Content-Range"]=f"bytes {start}-{end}/{size}"
                length=max(0,end-start+1)
                mime={".mkv":"video/x-matroska",".m4v":"video/mp4",".vtt":"text/vtt",".ts":"video/mp2t"}.get(p.suffix.lower()) or mimetypes.guess_type(p.name)[0] or "application/octet-stream"
                self.send_headers(status,length,mime,extra)
                if head:return
                f.seek(start);remaining=length
                try:
                    while remaining:
                        chunk=f.read(min(64*1024,remaining))
                        if not chunk:break
                        self.wfile.write(chunk);remaining-=len(chunk)
                except (BrokenPipeError,ConnectionResetError):pass

        def headers_in_range(self):
            return self.__dict__.get("request_range","")

        # BaseHTTPRequestHandler initializes self.headers to the parsed request;
        # send_headers is intentionally a separate method to avoid that attribute.
        def route(self, head=False):
            self.request_range=self.headers.get("Range","")
            path=urlsplit(self.path).path
            prefix="/"+token+"/"
            if not path.startswith(prefix):return self.fail(404)
            tail=path[len(prefix):]
            if tail=="catalog.json":return self.catalog(head)
            if tail.startswith("video/"):return self.file(tail[6:],head)
            return self.fail(404)

        def do_GET(self):self.route()
        def do_HEAD(self):self.route(True)
        def do_OPTIONS(self):
            if not urlsplit(self.path).path.startswith("/"+token+"/"):return self.fail(404)
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin","*")
            self.send_header("Access-Control-Allow-Methods","GET, HEAD, OPTIONS")
            self.send_header("Access-Control-Allow-Headers","Range")
            self.send_header("Content-Length","0")
            self.end_headers()
    return Handler

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("folder",type=Path,help="Folder containing only media you want to share.")
    ap.add_argument("--bind",default="127.0.0.1",help="Use your LAN IP or 0.0.0.0 for TV access.")
    ap.add_argument("--port",type=int,default=8787)
    args=ap.parse_args();root=args.folder.resolve()
    if not root.is_dir():ap.error("folder must be an existing directory")
    token=secrets.token_urlsafe(24)
    host=args.bind if args.bind!="0.0.0.0" else "<COMPUTER-LAN-IP>"
    server=ThreadingHTTPServer((args.bind,args.port),handler_for(root,token))
    print("Add this catalog URL in CloudStream TV → Sources:")
    print(f"http://{host}:{server.server_port}/{token}/catalog.json",flush=True)
    print("Keep the URL private. Serve only on a trusted local network. Ctrl+C to stop.",flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=="__main__":main()
