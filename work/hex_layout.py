"""Local rendering checks for the one panel layout, using entirely synthetic lessons."""
from hex_faults import *
def run():
    with sync_playwright() as p:
        ctx,w,load,send,pop=setup(p)
        try:
            a,t=open_fixture(ctx,w,load,sample(),autoAnswer=False,examAuto=False)
            a.wait_for_timeout(600)
            dock=a.locator('[data-kefan=panel]')
            assert dock.count()==1
            names=ax(a)
            assert all(x in names for x in ['设置','日志','总览','AI','进度','六边形战士','本页开启连续答题'])
            dock.screenshot(path=root/'hex-fixture.png')
            clicks(a,'设置');a.wait_for_timeout(300)
            dock.screenshot(path=root/'hex-settings.png')
            clicks(a,'AI');a.wait_for_timeout(280)
            assert '手动提问' in ax(a)
            clicks(a,'总览')
            a.set_viewport_size({'width':390,'height':665})
            a.wait_for_timeout(350)
            assert dock.bounding_box()['x']+dock.bounding_box()['width']<=390
            a.emulate_media(color_scheme='dark')
            dock.screenshot(path=root/'hex-compact.png')
            opts=ctx.new_page()
            opts.set_viewport_size({'width':1140,'height':780})
            opts.goto(w.url.rsplit('/',1)[0]+'/options.html')
            opts.wait_for_timeout(350)
            assert opts.evaluate('document.documentElement.scrollWidth<=innerWidth')
            assert 'fake' not in opts.input_value('#key')
            popup=pop(t)
            assert popup.evaluate('document.documentElement.scrollWidth<=innerWidth')
            print('PASS one native panel, settings and AI tabs, small screen, options and toolbar widths')
        finally:ctx.close()
if __name__=='__main__':run()
