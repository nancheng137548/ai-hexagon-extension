"""The floating panel must not obscure a visible site editor on narrow windows."""
from live_fixture import *
from tasks04 import ax
def run():
 with sync_playwright() as p:
    ctx,w,load,send,pop=setup(p)
    ctx.set_default_timeout(4000)
    try:
        a,t=load(QA)
        a.set_viewport_size({'width':1131,'height':602})
        dock=a.locator('[data-kefan=panel]')
        a.wait_for_timeout(400)
        base=dock.bounding_box()
        assert base['height']>300
        a.evaluate("""()=>{const modal=document.createElement('div');
          modal.id='writing';modal.setAttribute('role','dialog');
          modal.style.cssText='position:fixed;inset:15% 15%;background:white;z-index:10000';
          modal.innerHTML='<textarea style="width:100%;height:80%">existing draft</textarea>';document.body.append(modal)}""")
        a.wait_for_timeout(280)
        box=dock.bounding_box();dialog=a.locator('#writing').bounding_box()
        assert box['height']<60 and box['y']+box['height']<=dialog['y'],(base,box,dialog)
        a.evaluate("document.querySelector('#writing').hidden=true");a.wait_for_timeout(400)
        after=dock.bounding_box()
        assert after['height']>300 and abs(after['x']-base['x'])<3 and abs(after['y']-base['y'])<3,(after,base)
        a.evaluate("document.querySelector('#writing').hidden=false");a.wait_for_timeout(250)
        a.mouse.click(box['x']+20,box['y']+15)
        a.wait_for_timeout(1750)
        assert dock.bounding_box()['height']>300
        assert a.locator('#writing textarea').input_value()=='existing draft'
        print('PASS compact editor clearance, automatic restoration and manual override')
        header=dock.bounding_box()
        a.mouse.move(header['x']+21,header['y']+16)
        a.mouse.down()
        a.mouse.move(93,37,steps=9)
        a.mouse.up()
        moved=dock.bounding_box()
        assert abs(moved['x']-72)<3 and abs(moved['y']-21)<3,(header,moved)
        a.evaluate("document.querySelector('#writing').remove()");a.wait_for_timeout(250)
        kept=dock.bounding_box()
        assert abs(kept['x']-moved['x'])<2 and abs(kept['y']-moved['y'])<2 and kept['height']>300,(kept,moved)
        print('PASS dragging the panel takes precedence when the editor closes')
        a.set_viewport_size({'width':390,'height':665});a.wait_for_timeout(300)
        box=dock.bounding_box()
        assert box['x']>=0 and box['x']+box['width']<=390 and box['y']+box['height']<=665,(box,)
        print('PASS compact-width panel bounds')
        a.set_viewport_size({'width':1680,'height':960})
        a.evaluate("""()=>{const modal=document.createElement('div');modal.setAttribute('role','dialog');
          modal.style.cssText='position:fixed;top:200px;left:600px;width:600px;height:400px;background:white';
          modal.innerHTML='<textarea>text</textarea>';document.body.append(modal)}""")
        a.wait_for_timeout(1600)
        assert dock.bounding_box()['height']>300
        print('PASS wide-screen editor stays clear without forced fold')
    finally:ctx.close()
if __name__=='__main__':run()
