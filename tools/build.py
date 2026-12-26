#!/usr/bin/env python3
"""Build a reproducible webOS IPK and Homebrew repository index, using only Python."""
import gzip
import hashlib
import io
import json
import re
import struct
import tarfile
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "app"
OUT = ROOT / "dist"
BASE = "https://raw.githubusercontent.com/mickyd124/cloudstream-homebrew-webos/main"
REPO = "https://github.com/mickyd124/cloudstream-homebrew-webos"

def json_bytes(data):
    return (json.dumps(data, indent=2, ensure_ascii=False) + "\n").encode()

def icon(size):
    """Draw an original play/cloud icon as RGBA PNG; no external assets."""
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xffffffff)
    lines = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            # Supersample geometry for smooth edges.
            colors = []
            for ox in (0.25, 0.75):
                for oy in (0.25, 0.75):
                    a, b = (x + ox) / size, (y + oy) / size
                    dx, dy = max(0, abs(a-.5)-.33), max(0, abs(b-.5)-.33)
                    outside = dx*dx + dy*dy > .17**2
                    c = (14, 35+int(24*b), 57+int(25*a), 0 if outside else 255)
                    cloud = ((a-.30)**2+(b-.57)**2<.145**2 or
                             (a-.48)**2+(b-.45)**2<.20**2 or
                             (a-.69)**2+(b-.56)**2<.15**2 or
                             .30<a<.71 and .55<b<.70)
                    if cloud and not outside:
                        c = (126, 229, 245, 255)
                    # Play triangle.
                    if .46 <= a <= .65 and abs(b-.55) <= (.65-a)*.67 and not outside:
                        c = (12, 42, 63, 255)
                    colors.append(c)
            row.extend(sum(c[i] for c in colors)//4 for i in range(4))
        lines.append(b"\0"+row)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">2I5B",size,size,8,6,0,0,0)) + chunk(b"IDAT",zlib.compress(b"".join(lines),9)) + chunk(b"IEND",b"")

def tar_gz(entries):
    raw=io.BytesIO()
    with tarfile.open(fileobj=raw,mode="w",format=tarfile.USTAR_FORMAT) as tar:
        dirs=set()
        for path, content in sorted(entries.items()):
            parts=path.split("/")
            for i in range(1,len(parts)):
                d="/".join(parts[:i])
                if d not in dirs:
                    ti=tarfile.TarInfo(d);ti.type=tarfile.DIRTYPE;ti.mode=0o755;tar.addfile(ti);dirs.add(d)
            ti=tarfile.TarInfo(path);ti.mode=0o644;ti.size=len(content)
            tar.addfile(ti,io.BytesIO(content))
    return gzip.compress(raw.getvalue(),compresslevel=9,mtime=0)

def ar(members):
    result=bytearray(b"!<arch>\n")
    for name,data in members:
        hdr=f"{name+'/':<16}{0:<12}{0:<6}{0:<6}{'100644':<8}{len(data):<10}`\n".encode("ascii")
        assert len(hdr)==60
        result.extend(hdr);result.extend(data)
        if len(data)%2:result.extend(b"\n")
    return bytes(result)

def main():
    info=json.loads((APP/"appinfo.json").read_text())
    app_id=info["id"];version=info["version"]
    assert re.fullmatch(r"[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+",app_id)
    assert re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)",version)
    for name,size in [("icon.png",80),("icon160.png",160)]:
        (APP/name).write_bytes(icon(size))
    OUT.mkdir(exist_ok=True)
    files={f"usr/palm/applications/{app_id}/{f.relative_to(APP).as_posix()}":f.read_bytes() for f in APP.rglob("*") if f.is_file()}
    files[f"usr/palm/packages/{app_id}/packageinfo.json"]=json_bytes({"id":app_id,"version":version,"app":app_id,"services":[]})
    control=(f"Package: {app_id}\nVersion: {version}\nSection: misc\nPriority: optional\nArchitecture: all\nMaintainer: mickyd124\nDescription: CloudStream TV media client\nwebOS-Package-Format-Version: 2\n").encode()
    ipk=ar([("debian-binary",b"2.0\n"),("control.tar.gz",tar_gz({"control":control})),("data.tar.gz",tar_gz(files))])
    filename=f"{app_id}_{version}_all.ipk"
    (OUT/filename).write_bytes(ipk)
    manifest={"id":app_id,"version":version,"type":"web","title":info["title"],
              "appDescription":"Independent webOS media client for your authorized HLS, video, M3U and JSON sources.",
              "iconUri":BASE+"/app/icon160.png","sourceUrl":REPO,"rootRequired":False,
              "ipkUrl":BASE+"/dist/"+filename,"ipkHash":{"sha256":hashlib.sha256(ipk).hexdigest()}}
    (OUT/f"{app_id}.manifest.json").write_bytes(json_bytes(manifest))
    repo={"paging":{"page":1,"count":1,"maxPage":1,"itemsTotal":1},"packages":[
        {"id":app_id,"title":info["title"],"version":version,"iconUri":manifest["iconUri"],"manifest":manifest}]}
    (ROOT/"repo.json").write_bytes(json_bytes(repo))
    print(filename, len(ipk), manifest["ipkHash"]["sha256"])

if __name__=="__main__":
    main()
