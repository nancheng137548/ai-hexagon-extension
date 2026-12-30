"""Run selected local fixtures on a development snapshot. Never open an external page."""
import os, re, runpy,sys,time,traceback,shutil, tempfile
from pathlib import Path
from zipfile import ZipFile
import boot
root=boot.root
def check(suites):
    failures=[]
    for name in suites:
        if not re.fullmatch('[a-z0-9_]+',name) or name in ('boot','bank_samples06','setup','apply','bundle','show','prep','dev_checks','check_release'):
            raise ValueError(name)
        print("START",name,flush=True)
        began=time.monotonic()
        try:
            runpy.run_path(str(root/(name+'.py')),run_name='__main__')
        except Exception:
            failures.append(name)
            traceback.print_exc()
            print('FAILED',name,flush=True)
        else:print('DONE',name,round(time.monotonic()-began,3),'s',flush=True)
    if failures:raise AssertionError(failures)
    print('PASSED',len(suites),'suites',flush=True)
if __name__=='__main__':
    args=sys.argv[1:]
    if '--stable' in args:
        args.remove('--stable')
        boot.ext=root/'stable070'
        check(args)
    else:
        with tempfile.TemporaryDirectory(prefix='kefan-snapshot-',dir=root) as work:
            assert Path(work).resolve().parent==root
            boot.ext=Path(work)/'KeFan'
            shutil.copytree(root/'keFan',boot.ext)
            check(args)
