#!/bin/bash
# gera a versão 4:5 a partir do motion-b-eleven
set -e; V=/home/user/video-bebe; rm -rf $V/motion-b-feed; mkdir -p $V/motion-b-feed; cd $V/motion-b-eleven; cp -r index.html assets hyperframes.json package.json $V/motion-b-feed/; cd $V/motion-b-feed; echo '{"id":"motion-b-feed","name":"motion-b-feed"}' > meta.json
python3 - <<'PY'
s=open('index.html').read()
s=s.replace('<meta name="viewport" content="width=1080, height=1920" />','<meta name="viewport" content="width=1080, height=1350" />')
s=s.replace('html, body { width: 1080px; height: 1920px;','html, body { width: 1080px; height: 1350px;')
s=s.replace('data-width="1080" data-height="1920">','data-width="1080" data-height="1350">\n<div id="stage" style="position:absolute;left:0;top:-200px;width:1080px;height:1920px;overflow:hidden">')
s=s.replace('#caps { position: absolute; left: 0; right: 0; top: 1445px;','#caps { position: absolute; left: 0; right: 0; top: 1452px;')
i=s.index('<script>\n  window.__timelines'); j=s.rindex('</div>',0,i)
s=s[:j]+'</div>\n</div>'+s[j+6:]
open('index.html','w').write(s)
PY
