from pathlib import Path
import os,tempfile,json,sys,time,atexit,base64
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent
ext=root/'keFan'
browser=next((root/'pw').glob('**/chrome.exe'))
def launch(p):
    profile=tempfile.TemporaryDirectory(prefix='kefan-test-',dir=root,ignore_cleanup_errors=True)
    assert Path(profile.name).resolve().parent==root and Path(profile.name).name.startswith('kefan-test-')
    atexit.register(profile.cleanup)
    ctx=p.chromium.launch_persistent_context(profile.name,executable_path=browser,headless=True,args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}','--no-first-run','--mute-audio','--disable-gpu','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--autoplay-policy=no-user-gesture-required'],viewport={'width':1220,'height':850})
    worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker',timeout=9000)
    return ctx,worker
if __name__=='__main__':
    with sync_playwright() as p:
        ctx,w=launch(p)
        print(w.url,w.evaluate('chrome.runtime.getManifest().version'))
        print(w.evaluate('chrome.storage.session.get()'))
        ctx.close()
