import hashlib, io, json, subprocess, tarfile, unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
class Package(unittest.TestCase):
    def test_package(self):
        repo=json.loads((ROOT/'repo.json').read_text())
        m=repo['packages'][0]['manifest']
        ipk=ROOT/'dist'/m['ipkUrl'].rsplit('/',1)[-1]
        self.assertEqual(hashlib.sha256(ipk.read_bytes()).hexdigest(),m['ipkHash']['sha256'])
        self.assertEqual(subprocess.check_output(['ar','t',ipk]).decode().split(),['debian-binary','control.tar.gz','data.tar.gz'])
        def tar(member):
            return tarfile.open(fileobj=io.BytesIO(subprocess.check_output(['ar','p',ipk,member])),mode='r:gz')
        with tar('control.tar.gz') as t:
            self.assertIn('Package: '+m['id'],t.extractfile('control').read().decode())
        with tar('data.tar.gz') as t:
            root='usr/palm/applications/'+m['id']+'/'
            info=json.load(t.extractfile(root+'appinfo.json'))
            self.assertEqual(info['version'],m['version'])
            for p in [info['main'],info['icon'],info['largeIcon'],'app.js','core.js','style.css']:
                self.assertEqual(t.extractfile(root+p).read(),(ROOT/'app'/p).read_bytes())
            pkg=json.load(t.extractfile('usr/palm/packages/'+m['id']+'/packageinfo.json'))
            self.assertEqual(pkg['app'],m['id'])
if __name__=='__main__':unittest.main()
