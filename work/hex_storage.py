"""Import, save, revoke, and reopen the exact same disposable Chromium profile."""
from boot import *
from zipfile import ZipFile, ZIP_DEFLATED
import io
def sample_zip(n=1,marker=True):
    target=io.BytesIO()
    with ZipFile(target,'w',compression=ZIP_DEFLATED) as z:
        z.writestr('unrelated.storage.json',json.dumps({'data':{'ai_api_key':'wrong'}}))
        for i in range(n):
            z.writestr(str(i)+'.user.js','// ==UserScript==\n// @name         AI六边形 - 虚构测试\n// @namespace    https://scriptcat.org/zh-CN/script-show-page/4748\n// ==/UserScript==\nthrow Error("DO NOT EXECUTE");')
            a='s' if marker else ''
            z.writestr(str(i)+'.storage.json',json.dumps({'data':dict(ai_api_key=a+'sk-test-only',ai_api_url=a+'https://sample.invalid/v1/chat/completions',ai_model=a+'sample-name',extra='do not import')}))
    return target.getvalue()
def run():
    profile=tempfile.TemporaryDirectory(prefix='hex-durable-',dir=root,ignore_cleanup_errors=True)
    with sync_playwright() as p,profile:
        def start():
            ctx=p.chromium.launch_persistent_context(
                profile.name,executable_path=browser,headless=True,args=[f'--disable-extensions-except={ext}',f'--load-extension={ext}',
                '--no-first-run','--mute-audio','--disable-gpu','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND'])
            ctx.set_default_timeout(4500)
            w=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
            w.evaluate("globalThis.audited=[];globalThis.fetch=()=>{audited.push(1);throw Error('no network')};true")
            page=ctx.new_page()
            page.add_init_script("""if(location.protocol==='chrome-extension:'){
              chrome.permissions.request=async()=>!globalThis.deny;
              globalThis.sent=0;globalThis.fetch=()=>{sent++;throw Error('no network')}
            }""")
            page.goto(w.url.rsplit('/',1)[0]+'/options.html');page.wait_for_timeout(420)
            return ctx,w,page
        ctx,w,page=start()
        def submit():
            page.click('#form button[type=submit]')
            page.wait_for_timeout(350)
        def restore(**args):
            page.set_input_files('#backupFile',dict(name='scriptcat-backup.zip',mimeType='application/zip',buffer=sample_zip(**args)))
            page.wait_for_timeout(340)
        def safe():
            return w.evaluate("""async()=>!audited.length&&!/sk-test-only|dummy-bank-private|do not import|alternate-secret/.test(JSON.stringify([await chrome.storage.local.get(),await chrome.storage.session.get()]))""") and page.evaluate("!sent&&!document.body.innerText.includes('sk-test-only')")
        try:
            restore(n=2)
            assert '未能读取' in page.inner_text('#status')
            restore()
            assert '尚未保存' in page.inner_text('#status')
            assert page.input_value('#model')=='sample-name' and page.input_value('#key')==''
            assert not w.evaluate("async()=>!!(await KFVault.get('api'))")
            page.evaluate("globalThis.deny=true")
            submit()
            assert not w.evaluate("async()=>!!(await KFVault.get('api'))")
            page.evaluate("globalThis.deny=false")
            submit()
            assert w.evaluate("async()=>(await KFVault.get('api')).key==='sk-test-only'")
            page.select_option('#connection','api.cx')
            page.wait_for_timeout(280)
            restore(marker=False)
            submit()
            assert w.evaluate("async()=>(await KFVault.get('api.cx')).key==='sk-test-only'")
            page.fill('#model','different-model')
            submit()
            assert w.evaluate("async()=>(await KFVault.get('api.cx')).model==='different-model'")
            page.fill('#endpoint','https://other.invalid/v1')
            submit()
            assert '请填写' in page.inner_text('#status')
            page.fill('#key','alternate-secret');submit()
            assert page.input_value('#key')==''
            page.select_option('#provider','n1t')
            page.fill('#bankKey','dummy-bank-private')
            page.click('#saveBank');page.wait_for_timeout(420)
            assert safe()
            assert w.evaluate("async()=>(await KFVault.get('bank.zhs')).key==='dummy-bank-private'")
        finally:ctx.close()
        ctx,w,page=start()
        try:
            assert '已保存' in page.inner_text('#status') and not page.input_value('#key')
            assert w.evaluate("""async()=>{
              const a=await KFVault.get('api'),b=await KFVault.get('api.cx'),c=await KFVault.get('bank.zhs');
              return a.key==='sk-test-only'&&a.model==='sample-name'&&b.key==='alternate-secret'&&c.key==='dummy-bank-private'
            }""")
            assert safe()
            page.click('#delete');page.wait_for_timeout(300)
            page.select_option('#provider','');page.click('#saveBank');page.wait_for_timeout(330)
            assert w.evaluate("async()=>!(await KFVault.get('api'))&&!(await KFVault.get('bank.zhs'))&&(await KFVault.get('api.cx')).key==='alternate-secret'")
            assert safe()
        finally:ctx.close()
        ctx,w,page=start()
        try:
            assert w.evaluate("async()=>!(await KFVault.get('api'))&&!(await KFVault.get('bank.zhs'))&&(await KFVault.get('api.cx')).key==='alternate-secret'")
            assert safe()
        finally:ctx.close()
    print('PASS ScriptCat tagged and plain, ambiguous ZIP, denied permission, endpoint switch, bank/API persistence, two Chrome restarts, scoped removal, no requests')
if __name__=='__main__':run()
