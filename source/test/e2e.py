from playwright.sync_api import sync_playwright
import re,json
P='a'*32
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);errs=[]
    def user(acct,url='http://localhost:8123/'):
        c=b.new_context(viewport={'width':1200,'height':900});c.route(re.compile('fonts\\.g'),lambda r:r.abort());g=c.new_page();g.add_init_script(f"window.__acct='{acct}'");g.on('pageerror',lambda e:errs.append(acct+' '+str(e)));g.goto(url);return g
    def sign(g,n):
        for i in range(n): g.click(f'text=Open HashPack to sign step {i+1}',timeout=20000)
    def done(g,t=None): g.wait_for_selector('#res',timeout=25000);x=g.inner_text('#res');print('  ',x.replace('\n',' | ')[:150]);g.click('#dlg [data-f=x]');g.wait_for_timeout(700)
    t=user('0.0.1001','http://localhost:8123/#teacher');t.fill('#pid',P);t.click('[data-a=pid]');t.click('[data-a=tconnect]');t.click('[data-f=go]');t.click('[data-a=deploy]')
    sign(t,5);t.wait_for_selector('#res');print(t.inner_text('#res'));t.click('#res a.b');t.wait_for_selector('.box b');url=t.inner_text('.box b')
    print('student link',url)
    a=user('0.0.1002',url)
    def conn(g): g.click('#wbtn');g.click('[data-f=go]');g.wait_for_selector('text=Connected as');
    conn(a);a.goto(url+'#create');a.fill('#mkn','Test <b>Owls</b>');a.fill('#mks','TOWL');a.fill('#mkr','5');a.fill('#mkp','3');a.click('#mk .b:not(.o)');sign(a,3);done(a)
    t.reload();t.wait_for_selector('text=waiting for you',timeout=15000);t.wait_for_selector('[data-a=ok]:not([disabled])');t.click('[data-a=ok]');sign(t,1);done(t)
    def go(g,h): g.goto(url+h);g.reload();g.wait_for_selector('#main h1');g.wait_for_function("!document.body.innerText.includes('Reading the testnet')");g.wait_for_timeout(2500)
    def lst(s,p,al=False):
        go(a,f'#nft-0-{s}');a.click('[data-a=list]');a.fill('#pr',str(p));
        if al: a.check('[value=all]')
        a.click('#af .b:not(.o)')
    lst(1,12.5);a.evaluate('window.__reject=1');a.click('text=Open HashPack to sign step 1');a.wait_for_selector('.bad[role=alert]');print('reject:',a.inner_text('.bad[role=alert]'));a.click('text=Try again');a.click('text=Open HashPack to sign step 2',timeout=20000);done(a)
    lst(2,40,True);sign(a,2);done(a)
    s=user('0.0.1003',url);conn(s);go(s,'#market');s.screenshot(path='/tmp/live_market.png');go(s,'#nft-0-1');s.click('[data-a=buy]');s.wait_for_selector('.steps');s.screenshot(path='/tmp/live_buy.png');sign(s,2);done(s)
    go(s,'#nft-0-2');s.click('[data-a=offer]');s.fill('#pr','30');s.click('#af .b:not(.o)');sign(s,1);done(s)
    go(a,'#nft-0-2');a.click('[data-a=accept]');sign(a,1);done(a)
    for n in (3,4): go(a,f'#nft-0-{n}');a.click('[data-a=deposit]');sign(a,1);done(a)
    go(s,'#mint-0');s.click('[data-a=draw]');sign(s,1);done(s)
    lst(5,9);sign(a,1);done(a);go(a,'#nft-0-5');a.click('[data-a=unlist]');sign(a,1);done(a)
    go(a,'#mine');a.click('[data-a=revoke]');sign(a,1);done(a)
    go(s,'#nft-0-1');s.click('[data-a=list]');s.fill('#pr','20');s.click('#af .b:not(.o)');sign(s,2);done(s);go(s,'#mine');print(s.inner_text('main')[:1500]);s.click('[data-a=revoke][data-s="1"]',timeout=4000);sign(s,1);done(s)
    go(s,'#nft-0-1');print('revoked listing warns:', 'no permission' in s.inner_text('main'))
    go(a,'#nft-0-6');a.click('[data-a=offer]') if a.query_selector('[data-a=offer]') else None
    go(s,'#nft-0-6');s.click('[data-a=offer]');s.fill('#pr','2');s.click('#af .b:not(.o)');sign(s,1);done(s);go(s,'#mine');s.click('[data-a=cancelOffer]');sign(s,1);done(s)
    go(s,'#learn');print([x.split('\n')[-2 if False else 1] for x in s.locator('.chk .on').all_inner_texts()]);
    go(t,'#teacher');t.click('[data-a=roster]');t.wait_for_selector('text=Bought');print(t.locator('table').last.inner_text())
    print('xss?',s.locator('main b:text("Owls")').count());print(json.dumps(s.evaluate("fetch('/sizes').then(r=>r.json())")));print('page errors',errs)
