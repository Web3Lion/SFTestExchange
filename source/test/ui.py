from playwright.sync_api import sync_playwright
import re
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);errs=[]
    def pg(w,h,dark=False,f='build/practice.html',q=''):
        c=b.new_context(viewport={'width':w,'height':h},color_scheme='dark' if dark else 'light');c.route(re.compile('^https?://(?!localhost)'),lambda r:r.abort());g=c.new_page();g.on('pageerror',lambda e:errs.append(str(e)));g.goto('file:///home/claude/cx/'+f+q);g.wait_for_timeout(400);return g
    g=pg(1240,900);g.screenshot(path='/tmp/p1.png')
    g.click('#wbtn');g.click('[data-f=go]');g.wait_for_timeout(300)
    def go(h): g.evaluate(f"location.hash='{h}'");g.wait_for_timeout(300)
    def sign():
        while g.query_selector('[data-f=go]'): g.click('[data-f=go]');g.click('[data-f=yes]');g.wait_for_timeout(1200)
        x=g.inner_text('#dlg');print(x.replace('\n',' | ')[-220:])
    go('c-0');g.screenshot(path='/tmp/p2.png');g.click('main .grid .card >> nth=0');g.wait_for_timeout(300);g.click('[data-a=buy]');g.screenshot(path='/tmp/p3.png');sign();g.click('#dlg [data-f=x]')
    go('mint-0');g.screenshot(path='/tmp/p4.png',full_page=False);g.click('[data-a=draw]');sign();g.screenshot(path='/tmp/p5.png');g.click('#dlg [data-f=x]')
    go('mine');g.click('main .grid .card >> nth=0');g.wait_for_timeout(200);g.click('[data-a=list]');g.fill('#pr','9');g.screenshot(path='/tmp/p6.png');g.click('#af .b:not(.o)');sign();g.click('#dlg [data-f=x]')
    go('create');g.fill('#mkn','Moon Bots');g.fill('#mks','MOON');g.screenshot(path='/tmp/p7.png');g.click('#mk .b');sign();g.click('#dlg [data-f=x]')
    go('teacher');g.check('#tv');g.click('[data-ok="1"] >> nth=0');sign();g.click('#dlg [data-f=x]')
    go('market');g.wait_for_timeout(500);print('acts:',g.evaluate("JSON.parse(localStorage['tbx-practice']).S.acts.slice(0,5).map(a=>a.kind+' '+a.from+'>'+a.to)"), 'bal',g.inner_text('#wbtn'))
    go('learn');g.screenshot(path='/tmp/p8.png')
    for i,h in enumerate(['market','c-1','mint-1','learn','teacher']):
        m=pg(390,844,True,'dist/index.html' if h=='teacher' else 'build/practice.html','#'+h);print(h,'overflow',m.evaluate('document.documentElement.scrollWidth'));m.screenshot(path=f'/tmp/m{i}.png')
    z=pg(1240,900,False,'dist/index.html','?x=0.0.5001&p='+'a'*32);z.wait_for_timeout(9000);print('offline live:',z.inner_text('main'));z.click('#wbtn');z.wait_for_timeout(1500);print(z.inner_text('#dlg'))
    d=pg(1240,1000,False,'dist/index.html','#teacher');d.screenshot(path='/tmp/p9.png')
    print(errs)
