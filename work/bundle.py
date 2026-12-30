from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
import shutil,re,subprocess,json
root=Path(__file__).resolve().parent
src=root/'keFan'
out=root.parent/'outputs'
folder=out/'KeFan'
out.mkdir(exist_ok=True)
folder.mkdir(exist_ok=True)
manifest=json.loads((src/'manifest.json').read_text(encoding='utf8'))
files={'manifest.json',manifest['action']['default_popup'],manifest['options_page'],manifest['background']['service_worker'],*manifest['icons'].values(),'使用说明.md','LICENSE.txt'}
for script in manifest['content_scripts']:files.update(script['js'])
for html in src.glob('*.html'):files.update(re.findall('(?:href|src)="([^"]+)"',html.read_text(encoding='utf8')))
files.update(['ai.js','answers.js','bank.js','bridge.js','inquiry.js','sea.jpg'])
assert files=={f.relative_to(src).as_posix() for f in src.rglob('*') if f.is_file() and f.name!='mark.svg'},files
archive=out/('AI六边形-v'+manifest['version']+'.zip')
assert manifest['version']=='7.51.75'
assert manifest['name']=='AI六边形 · 学习助手'
assert not any(s in entry['js'] for entry in manifest['content_scripts'] for s in ['vault.js','restore.js','options.js'])
assert set(manifest['permissions'])=={'storage','alarms'}
assert not any(f.suffix in ('.zip','.user.js') or f.name.endswith('.storage.json') for f in src.rglob('*'))
assert {p.relative_to(folder).as_posix() for p in folder.rglob('*') if p.is_file()}<=files

with ZipFile(archive,'w',ZIP_DEFLATED) as zip:
 for n in sorted(files):
    f=src/n
    if f.suffix=='.js':subprocess.run(['node','--check',str(f)],check=True)
    if f.suffix not in ('.png','.jpg'):
        data=f.read_text(encoding='utf8')
        if n.endswith('.js'):
            for excluded in ['reportOnline', 'uploadQuestionBankCandidate', 'GM_cookie', 'GM_xmlhttpRequest', 'unsafeWindow', 'uploadAnswerToPlat', 'JSONParseHook']:
                assert excluded not in data,(n,excluded)
        # Reject embedded numeric IDs without putting any real course numbers in the source.
        # The extension uses long constants for the image limit, timeouts and overlay z-index.
        constants={'3500000','120000','86400000','2147483646'}
        assert set(re.findall(r'(?<![\w#.])\d{6,}(?!\w)',data))<=constants,n
        assert not re.search(r'mock\.invalid|AI六边形 -|lyck6\.cn|tiku\.6469|[A-Za-z]:[\\/]Users[\\/]|sk-[a-zA-Z0-9_-]{15,}',data),n
    dest=folder/n
    dest.parent.mkdir(exist_ok=True)
    shutil.copyfile(f,dest)
    zip.write(dest,'KeFan/'+n)
with ZipFile(archive) as zip:
 assert zip.testzip() is None
 assert all((folder/x).read_bytes()==zip.read('KeFan/'+x)==(src/x).read_bytes() for x in files)
print(archive,archive.stat().st_size,'bytes',len(files),'files OK')

