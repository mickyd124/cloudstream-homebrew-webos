import importlib.util, json, tempfile, threading, unittest
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from http.server import ThreadingHTTPServer
spec=importlib.util.spec_from_file_location("serve",Path(__file__).resolve().parents[1]/"companion"/"serve.py")
serve=importlib.util.module_from_spec(spec);spec.loader.exec_module(serve)
class Companion(unittest.TestCase):
    def test_catalog_range(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);(root/"demo.mp4").write_bytes(b"0123456789");(root/"demo.vtt").write_text("WEBVTT");(root/"secret.txt").write_text("private")
            server=ThreadingHTTPServer(("127.0.0.1",0),serve.handler_for(root.resolve(),"test-token"))
            thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
            url=f"http://127.0.0.1:{server.server_port}/test-token/"
            try:
                catalog=json.load(urlopen(url+"catalog.json"))
                self.assertEqual(len(catalog["items"]),1)
                self.assertEqual(catalog["items"][0]["url"],"video/demo.mp4")
                self.assertEqual(len(catalog["items"][0]["subtitles"]),1)
                with urlopen(Request(url+"video/demo.mp4",headers={"Range":"bytes=2-5"})) as res:
                    self.assertEqual(res.status,206);self.assertEqual(res.read(),b"2345");self.assertEqual(res.headers["Content-Range"],"bytes 2-5/10")
                for suffix in ["video/secret.txt","video/../../secret.txt"]:
                    with self.assertRaises(HTTPError):urlopen(url+suffix)
                with self.assertRaises(HTTPError):urlopen(url.replace("test-token","wrong")+"catalog.json")
            finally:server.shutdown();server.server_close();thread.join()
if __name__=="__main__":unittest.main()
