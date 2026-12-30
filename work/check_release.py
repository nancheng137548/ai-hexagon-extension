"""Run offline smoke and regression tests against the packaged extension."""
import json
from pathlib import Path
import traceback
import runpy
import sys
import time
from zipfile import ZipFile
import boot

root=Path(__file__).resolve().parent
boot.ext=(root.parent/'outputs'/'KeFan').resolve()
version=json.loads((boot.ext/'manifest.json').read_text(encoding='utf8'))['version']
with ZipFile(boot.ext.parent/f'AI六边形-v{version}.zip') as z:
    assert z.testzip() is None
    files={p.relative_to(boot.ext).as_posix() for p in boot.ext.rglob('*') if p.is_file()}
    assert set(z.namelist())=={'KeFan/'+name for name in files}
    for name in files:
        assert z.read('KeFan/'+name)==(boot.ext/name).read_bytes()==(root/'keFan'/name).read_bytes()
print('Verified',version,len(files),'files',flush=True)
tests=['live_fixture','answers_test','multi_spa','preview3','regression31','overlap31','races31','timer3','tasks04','answers05','activity05','guards06','integration06','advanced06','flow06','inquiry07','guard_inputs08','safety08','timer_guards08','clips08','pause08','preferences08','layout08']
tests.extend(['platform08','rain_progress08','combined081','remote_time082','retake083'])
tests.extend(['hex_faults','hex_rounds','hex_storage','hex_upgrade','hex_layout','zhs_extract'])
selected=sys.argv[1:] or tests
# A source checkout does not ship archived versions. Explicit requests still require both.
if not sys.argv[1:] and not any((d/name).is_file() for d in (root/'rollback',boot.ext.parent)
                              for name in ('KeFan-v0.8.3.zip','AI六边形-v7.51.74.zip')):
    selected=[name for name in tests if name!='hex_upgrade']
    print('SKIP hex_upgrade (requires both local release archives)',flush=True)
assert all(name in tests for name in selected)
failures=[]
for name in selected:
    start=time.monotonic()
    print('START',name,flush=True)
    try:
        runpy.run_path(str(root/(name+'.py')), run_name='__main__')
    except Exception:
        failures.append(name)
        traceback.print_exc()
        print('FAILED',name,flush=True)
        continue
    print('DONE',name,round(time.monotonic()-start,2),'s',flush=True)
assert not failures,failures
print('PASSED',len(selected),'suites',version,flush=True)
