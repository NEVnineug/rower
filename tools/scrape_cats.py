import re, json, html, urllib.request, time, sys
from concurrent.futures import ThreadPoolExecutor
BASE='https://rower.in.ua'
CATS=['velosipedy-bu','girski-velosypedy','dityachi-velosypedy','dorozhni-velosypedy','velo-na-planetartsi','skladni-velosypedy','elektro-velosipedi','velosipedi-bmx','veloaksesuari','fet-bajk','velozapchastini','trikolisni-velosypedy','trenazheri-stepper','zimovi-tovari','velosipedi-na-20-kolesakh','velosipedi-na-24-kolesakh','velosipedi-na-26-kolesakh','velosipedi-na-27-5-kolesakh','velosipedi-na-28-kolesakh','velosipedi-na-29-kolesakh','neshchodavno-prodani','aktsiji-na-velosipedi']
def get(u):
    for a in range(4):
        try:
            r=urllib.request.urlopen(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'}),timeout=60)
            return r.read().decode('utf-8','ignore')
        except Exception as e:
            time.sleep(2)
    return ''
out={}
desc={}
for c in CATS:
    start=0; items=[]
    while True:
        s=get(f'{BASE}/{c}?limit=100&start={start}')
        m=re.search(r'Результат[^<]*з (\d+)',s)
        total=int(m.group(1)) if m else 0
        if start==0:
            # category h1 / description
            d=re.search(r'<div class="category_description">(.*?)</div>',s,re.S)
            h=re.search(r'<h1>(.*?)</h1>',s,re.S)
            desc[c]={'h1':html.unescape(re.sub('<[^>]+>','',h.group(1))).strip() if h else '', 'desc':d.group(1).strip() if d else ''}
        # product blocks
        for m2 in re.finditer(r'<a [^>]*href="(/%s/[^"]+)"[^>]*>\s*<img src="([^"]+)"'%re.escape(c),s):
            pass
        found=re.findall(r'<h2><a href="([^"]+)"[^>]*>(.*?)</a></h2>',s,re.S)
        prices=re.findall(r'<span class="PricesalesPrice"\s*>([^<]*)</span>',s)
        imgs=re.findall(r'<a title="[^"]*" href="([^"]+)">\s*<img src="([^"]+)"',s)
        blocks=re.split(r'<div class="product floatleft',s)[1:]
        for b in blocks:
            a=re.search(r'<h2><a href="([^"]+)"[^>]*>(.*?)</a></h2>',b,re.S)
            if not a: continue
            im=re.search(r'<img src="([^"]+)"',b)
            pr=re.search(r'<span class="PricesalesPrice"\s*>([^<]*)</span>',b)
            items.append({'url':a.group(1),'name':html.unescape(re.sub('<[^>]+>','',a.group(2))).strip(),'thumb':im.group(1) if im else '','price':pr.group(1).strip() if pr else ''})
        start+=100
        if start>=total: break
    out[c]=items
    print(c,len(items),total,file=sys.stderr)
json.dump({'cats':out,'desc':desc},open(sys.argv[1],'w'),ensure_ascii=False,indent=1)
