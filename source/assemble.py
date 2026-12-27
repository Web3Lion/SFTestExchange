import os
r=lambda p:open(p,encoding='utf8').read()
head=r('src/head.html'); app='<script>\n{\n'+r('src/art.js')+r('src/demo.js')+r('src/app.js')+'}\n</script></body></html>\n'
cfg='''<script>
// Teacher settings. Leave blank to start in practice mode, or paste both values here after setup.
window.TINYBAR = { projectId: "", contractId: "" };
</script>
'''
os.makedirs('dist',exist_ok=True);os.makedirs('build',exist_ok=True)
w=lambda p,s:open(p,'w',encoding='utf8').write(s)
w('dist/index.html',head+cfg+'<script>'+r('build/wallet.js')+'</script>\n'+app)
w('build/practice.html',head+app)
if os.path.exists('build/wallet.test.js'): w('build/test.html',head+cfg+'<script>'+r('build/wallet.test.js')+'</script>\n'+app)
