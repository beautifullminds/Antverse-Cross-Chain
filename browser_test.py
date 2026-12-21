from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch()
 t=b.new_page()
 t.on('pageerror',lambda e:print('ERROR',e))
 t.on('requestfailed',lambda r:print(r.url[:90],r.failure))
 t.on('console',lambda m: print(m.text[:180]) if m.type=='error' else None)
 t.goto('http://127.0.0.1:8787')
 t.get_by_text('LOCAL TEST • Simulated balances',exact=True).wait_for()
 t.set_default_timeout(16000)
 def click(label):
  t.get_by_role('button',name=label,exact=True).first.click()
  t.wait_for_function("!document.querySelector('#panel').inert")
  print(label,t.inner_text('#feedback')[:90],flush=True)
 def check(word):
  assert word in t.inner_text('#feedback'),t.inner_text('#feedback')
 click('Circle');click('Check services');assert 'wallets' in t.inner_text('#access')
 click('NFT Studio');t.fill('#title','Test Orbit');click('Use generated artwork');click('Mint NFT');check('Minted')
 click('Market')
 for j in [1,2]:
  click('Pay and mint');check('Purchased')
 click('Nesting');t.fill('#parent','1');t.fill('#child','2');click('Approve both and nest');check('Confirmed')
 click('Parent #1 · Child #2');click('Release pair by parent ID');check('Confirmed')
 click('Farm');t.fill('#stakeN','0.00001');click('Stake LP');check('Confirmed')
 t.fill('#stakeN','0.00001');click('Withdraw LP');check('Confirmed')
 click('Limit');t.fill('#size','10');t.fill('#floor','0.001');click('Review limit order');check('placed')
 click('Trigger fill');check('Confirmed')
 click('Swap');click('Claim rebate');check('Confirmed')
 click('Activity');t.wait_for_selector('meter');print(t.inner_text('#history')[:300])
