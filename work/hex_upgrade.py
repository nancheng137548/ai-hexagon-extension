"""Exercise the local update path with Chrome actually reloading a temporary unpacked extension."""
from boot import *
import hashlib,shutil
from zipfile import ZipFile
from playwright.sync_api import expect

def run():
    for previous,name,digest in [
        ('0.8.3','KeFan-v0.8.3.zip','063fecc31ec589d761d50e9396a65f0a7deeca3d64106cefd768af9459f1e494'),
        ('7.51.74','AI六边形-v7.51.74.zip','cbcbdc8e48ed469a665d3aa28f46cdf5d36ad4a8e16673bbea3d01c357bcc3bd')]:
        revert=root/'rollback'/name
        archive=revert if revert.is_file() else root.parent/'outputs'/name
        assert hashlib.sha256(archive.read_bytes()).hexdigest()==digest
        upgrade(previous,archive)

def upgrade(previous,archive):
    target=json.loads((ext/'manifest.json').read_text('utf8'))['version']
    with sync_playwright() as p, tempfile.TemporaryDirectory(dir=root,prefix='hex-upgrade-',ignore_cleanup_errors=True) as d:
        folder=Path(d)
        with ZipFile(archive) as zip:
            assert all(n.startswith('KeFan/') and '..' not in n for n in zip.namelist())
            zip.extractall(folder)
        old=folder/'KeFan'
        ctx=p.chromium.launch_persistent_context(folder/'profile',executable_path=browser,headless=True,
            args=[f'--disable-extensions-except={old}',f'--load-extension={old}','--no-first-run','--mute-audio',
            '--disable-gpu','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND'])
        ctx.set_default_timeout(5200)
        try:
            w=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker')
            url=w.url.rsplit('/',1)[0]
            assert w.evaluate("chrome.runtime.getManifest().version")==previous
            w.evaluate("""async()=>{
              const entry={url:'https://example.invalid/v1/chat/completions',model:'test',key:'sample-secret'};
              await chrome.storage.session.set({api:entry,'api.cx':{...entry,key:'sample-two'},'bank.zhs':{provider:'n1t',url:'https://unit.invalid/path',key:'b-sample'}});
              await chrome.storage.local.set({'host.api':{url:entry.url,model:entry.model},'preset.zhs':{...KF.defaults,minutes:27},'time.fake':{day:KF.day(),value:78}});
            }""")
            a=ctx.new_page()
            ctx.route('https://onlineexamh5new.zhihuishu.com/**', lambda r:r.fulfill(body='<textarea id="draft"></textarea>',content_type='text/html'))
            a.goto('https://onlineexamh5new.zhihuishu.com/stuExamWeb.html')
            a.fill('#draft','unsaved local example')
            a.evaluate('window.beforeUpgrade=123')
            # The old settings may already be cached by Chrome.
            oldpage=ctx.new_page()
            oldpage.goto(url+'/options.html')
            oldpage.wait_for_timeout(320)
            if previous=='0.8.3':
                assert not oldpage.locator('#preserve').count()
                oldpage.close()
                shutil.copytree(ext,old,dirs_exist_ok=True)
                page=ctx.new_page()
                page.goto(url+'/options.html')
            else:
                page=oldpage
            page.locator('#preserve').wait_for()
            page.click('#preserve')
            page.locator('#feedback').filter(has_text='核对 3 条连接').wait_for()
            if previous!='0.8.3':
                shutil.copytree(ext,old,dirs_exist_ok=True)
            assert w.evaluate("async()=>!!(await chrome.storage.session.get('api')).api")
            assert not w.evaluate("async()=>JSON.stringify(await chrome.storage.local.get(null)).includes('sample-secret')")
            # Test the same Extensions UI that an unpacked installation uses. In a blank
            # temporary Chromium profile developer mode starts off. With it off even an
            # unchanged 0.8.3 gets disabled ("unsupportedDeveloperExtension") on reload.
            manager=ctx.new_page()
            manager.goto('chrome://extensions/')
            switch=manager.locator('extensions-toolbar #devMode')
            if switch.get_attribute('aria-pressed')!='true' and not switch.evaluate('e=>!!e.checked'):
                switch.click()
            entry=manager.locator('extensions-item').filter(has_text='课帆' if previous=='0.8.3' else 'AI六边形')
            entry.locator('#dev-reload-button').click()
            updated=manager.locator('extensions-item').filter(has_text='AI六边形')
            updated.wait_for(timeout=6500)
            expect(updated).to_contain_text(target,timeout=6500)
            assert updated.evaluate("e=>e.data.state==='ENABLED'")
            check=ctx.new_page()
            check.goto(url+'/options.html')
            check.locator('#status').filter(has_text='已保存').wait_for(timeout=6000)
            version=check.evaluate("chrome.runtime.getManifest().version")
            assert version==target,version
            assert check.evaluate("""async()=>{
              const all=await chrome.storage.local.get(null);
              return !(await chrome.storage.session.get('api')).api&&
                (await KFVault.get('api')).key==='sample-secret'&&
                (await KFVault.get('api.cx')).key==='sample-two'&&
                (await KFVault.get('bank.zhs')).key==='b-sample'&&
                all['preset.zhs'].minutes===27&&all['time.fake'].value===78;
            }""")
            assert a.evaluate("window.beforeUpgrade===123") and a.input_value('#draft')=='unsaved local example'
            print(f'PASS {previous} -> {target}, preserved API, independent slot and bank before actual extension reload; same ID, settings, timer and untouched draft')
        finally:ctx.close()
if __name__=='__main__':run()
