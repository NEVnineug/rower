import re, json, html, urllib.request, time, sys
from concurrent.futures import ThreadPoolExecutor
BASE='https://rower.in.ua'
idx=json.load(open(sys.argv[1]))
def get(u):
    for a in range(4):
        try:
            r=urllib.request.urlopen(urllib.request.Request(BASE+u,headers={'User-Agent':'Mozilla/5.0'}),timeout=60)
            return r.read().decode('utf-8','ignore')
        except Exception as e:
            time.sleep(2)
    return ''
def clean(x): return html.unescape(re.sub(r'<[^>]+>','',x)).strip()
def parse(slug):
    p=idx[slug]
    s=get(p['url'])
    r={'slug':slug}
    if not s or 'productdetails-view' not in s:
        r['error']=True; return r
    h=re.search(r'<h1 itemprop="name">(.*?)</h1>',s,re.S); r['name']=clean(h.group(1)) if h else p['name']
    sd=re.search(r'<div class="product-short-description">(.*?)</div>',s,re.S); r['short']=re.sub(r'\s+',' ',clean(sd.group(1))) if sd else ''
    imgs=re.findall(r'href="(?:https://rower\.in\.ua)?(/images/stories/virtuemart/product/[^"]+)"',s)
    seen=[]; [seen.append(i) for i in imgs if i not in seen and '/resized/' not in i]
    r['images']=seen
    pr=re.search(r'<span class="PricesalesPrice"\s*>([^<]*)</span>',s); r['price']=pr.group(1).strip() if pr else ''
    oc=re.search(r'<span class="price-crossed"\s*>(.*?)</span>',s,re.S); r['old']=clean(oc.group(1)) if oc else ''
    av=re.search(r'<p id="nayavnist">(.*?)</p>',s,re.S); r['avail']=clean(av.group(1)) if av else ''
    d=re.search(r'<div class="product-description" itemprop="description">\s*<span class="title">Опис</span>(.*?)</div>\s*(?:<div class="product-related|<!--|</div>)',s,re.S)
    r['desc_html']=d.group(1).strip() if d else ''
    md=re.search(r'<meta name="description" content="([^"]*)"',s); r['meta']=html.unescape(md.group(1)) if md else ''
    t=re.search(r'<title>(.*?)</title>',s,re.S); r['title']=clean(t.group(1)) if t else ''
    return r
res={}
with ThreadPoolExecutor(6) as ex:
    for i,r in enumerate(ex.map(parse,list(idx))):
        res[r['slug']]=r
        if i%50==0: print(i,file=sys.stderr)
json.dump(res,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
print('errors',sum(1 for r in res.values() if r.get('error')),file=sys.stderr)
