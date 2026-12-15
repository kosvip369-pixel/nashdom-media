"""Build the static site. Run from any directory with Python 3.10+."""
import argparse
import datetime as dt
from html import escape as esc
import json
from pathlib import Path
import re
import textwrap
from zipfile import ZipFile, ZIP_DEFLATED

SOURCE = Path(__file__).resolve().parent
ROOT = SOURCE.parent
BRAND = 'Наш дом. Медиа'
DEFAULT = 'https://kosvip369-pixel.github.io/nashdom-media/'
cli = argparse.ArgumentParser(description='Сборка сайта «Наш дом. Медиа»')
cli.add_argument('--base', default=DEFAULT, help='Полный адрес сайта с https://')
cli.add_argument('--out', type=Path, default=ROOT)
cli.add_argument('--zip', type=Path)
cli.add_argument('--offline', action='store_true', help='Локальные ссылки с index.html для просмотра с диска')
args = cli.parse_args()
BASE = args.base.rstrip('/')+'/'
if not re.fullmatch(r'https://[a-zA-Z0-9.-]+/(?:[A-Za-z0-9_-]+/)*',BASE):
    cli.error('Проверьте адрес сайта. Для кириллических доменов используйте Punycode.')
OUT = args.out.resolve()
if args.offline and OUT==ROOT:
    cli.error('Для локальной копии укажите отдельную папку --out')
ARROW = '<svg class="ic" aria-hidden="true" viewBox="0 0 24 24"><use href="#i-arrow"/></svg>'
def source(name):
    return (SOURCE/name).read_text('utf-8').strip().replace('{{ARROW}}',ARROW)
def block(name):
    return source(name+'.html')
def js(name):
    return source(name+'.js')
def dump(obj):
    return json.dumps(obj,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')

assets = ['site.css','pages.css','onest-OFL.txt','cormorantgaramond-OFL.txt',
          'onest-latin.woff2','onest-cyrillic.woff2','cormorantgaramond-latin.woff2','cormorantgaramond-cyrillic.woff2',
          'preview.jpg','promo-v8.mp4','promo-v8-poster.jpg','coverage.svg','steel.svg','favicon.svg',
          'residents.webp','how-heroine-v8.webp','hall.webp','udomlya-panorama.jpg','coffee.webp','flowers.webp','optics.webp']
# Pre-encoded responsive assets are kept alongside the originals for a dependency-free build.
variants={'udomlya-panorama.jpg':[640,960,1920], 'flowers.webp':[480,800],'coffee.webp':[480,800],
          'optics.webp':[480,800],'residents.webp':[480],'how-heroine-v8.webp':[480],'hall.webp':[640]}
for f,widths in variants.items():
    assets.extend([f'{Path(f).stem}-{w}.webp' for w in widths])
def responsive(tag,path,match):
    src=re.search(r' src="([^"]+)"',tag)[1]
    if src not in variants: return tag
    prefix='../'*path.count('/')
    choices=[f'{prefix}{Path(src).stem}-{w}.webp {w}w' for w in variants[src]]
    if src.endswith('.webp'):
        full={'residents.webp':928,'how-heroine-v8.webp':870,'hall.webp':1376}.get(src,1254)
        choices.append(f'{prefix}{src} {full}w')
    sizes='(max-width: 760px) 90vw, (max-width: 1650px) 45vw, 740px'
    if 'class="cover"' in match:
        sizes='(max-width: 760px) 90vw, (max-width: 980px) 44vw, (max-width: 1650px) 29vw, 472px'
    elif src.endswith('.jpg') and not path.startswith('stati/'): sizes='100vw'
    return tag[:-1]+' srcset="'+', '.join(choices)+'" sizes="'+sizes+'">'
menu = {'razmeshchenie/':'Размещение','adresa/':'Адреса','ceny/':'Цены','boty/':'Боты','dlya-uk/':'Для УК','stati/':'Статьи'}
labels = {**menu, 'kontakty/':'Контакты'}
order = ['vybor-zony','format-obyavleniya','ocenka-reklamy']
def link(path, txt, attrs=''):
    return f'<a href="/{path}"{attrs}>{txt}</a>'
def button(path, txt, kind='primary'):
    return link(path,txt+' '+ARROW,f' class="btn {kind}"')
def date_text(d):
    months='января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split()
    return f'{d.day} {months[d.month-1]} {d.year}'
def stamp(d):
    return f'<time datetime="{d.isoformat()}">{date_text(d)}</time>'

# Supported editorial Markdown is deliberately small. Raw HTML is escaped.
def inline(t):
    t=re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',esc(t))
    return re.sub(r'\[([^\]]+)\]\((/(?!/)[\w/-]*|https://[^\s)]+)\)',r'<a href="\2">\1</a>',t)
def markdown(body):
    parts= re.split(r'\n\s*\n',body.strip())
    out=[]
    for part in parts:
        if part.startswith('## '):
            out.append('<h2>'+inline(part[3:])+'</h2>')
        elif part.startswith('- '):
            out.append('<ul>'+''.join('<li>'+inline(t.removeprefix('- '))+'</li>' for t in part.splitlines())+'</ul>')
        else:
            out.append('<p>'+inline(' '.join(part.splitlines()))+'</p>')
    if not out[0].startswith('<p>') or len(out)<2:
        raise ValueError('Нужны вступление и текст статьи')
    return out[0],'\n'.join(out[1:])

articles=[]
for f in sorted((SOURCE/'articles').glob('*.md')):
    if f.name.startswith('_'): continue
    assert re.fullmatch('[a-z0-9]+(?:-[a-z0-9]+)*',f.stem),f
    meta,body=f.read_text('utf-8-sig').strip().split('\n',1)
    item=json.loads(meta)
    if item.get('draft'): continue
    assert {'title','category','image','seo','description','date','alt'}<=item.keys(), f
    assert re.fullmatch('[a-zA-Z0-9_-]+[.](jpg|webp|png)',item['image']),f
    if item['image'] not in assets: assets.append(item['image'])
    lead,copy=markdown(body)
    item.update(slug=f.stem,path='stati/'+f.stem+'/',day=dt.date.fromisoformat(item['date']),lead=lead,body=copy)
    articles.append(item)
articles.sort(key=lambda i:(-i['day'].toordinal(),order.index(i['slug']) if i['slug'] in order else -1,i['slug']))
def teasers(items):
    def teaser(i):
        return link(i['path'],f"""<span class="cover"><img src="{i['image']}" alt="{esc(i['alt'])}" loading="lazy"></span>
          <span class="tag">{esc(i['category'])} <span>·</span> {stamp(i['day'])}</span>
          <h3>{esc(i['title'])} {ARROW}</h3>
          <p>{esc(i['description'])}</p>""",' class="teaser"')
    return '<div class="teasers">'+''.join(map(teaser,items))+'</div>'
def related(items, title):
    return f"""<section class="section wrap journal"><div class="section-head">
        <h2>{title}</h2>{button('stati/','Все статьи','light')}</div>{teasers(items)}</section>"""
def band(title, dest='kontakty/', caption='Обсудить проект'):
    return f'<section class="band dark"><div class="wrap"><h2>{title}</h2>{button(dest,caption)}</div></section>'
def titleblock(template,title):
    return re.sub('<h2>.*?</h2>',f'<h1>{title}</h1>',block(template),count=1)
def section_link(path,title):
    return link(path,title+' '+ARROW,' class="text-btn"')

pages={}
def add(path,title,description,content,image='preview.jpg',dialogs='',kind='WebPage',item=None):
    pages[path]=dict(title=title+' | '+BRAND,description=description,content=content,
                     image=image,dialogs=dialogs,kind=kind,item=item)
panorama = re.search(r'<figure.*?</figure>',block('map'),re.S)[0]
add('','Реклама в лифтах Удомли — 207 стендов',
    'Размещение рекламы в лифтах Удомли от 1 960 ₽ за зону в месяц. Сеть из 207 лифтов в 67 домах. Макет, печать и фотоотчёт включены.',
    block('hero')+block('home').replace('{{PANORAMA}}',panorama)
    +related(articles[:3],'Журнал <em>рекламодателя</em>')+band('Обсудим <em>рекламу?</em>'),
    dialogs=block('video'))
how=titleblock('how','Размещение <em>рекламы</em>').replace('Как это работает','Стенды в лифтах Удомли')
add('razmeshchenie/','Как разместить рекламу в лифтах Удомли',
    'Что передать для макета и когда выйдет реклама. Порядок согласования, печати и проверки по фотографиям. Новые выпуски 1-го и 15-го числа.',
    how+block('service-notes')+block('faq').replace('<span id="nextDate"></span>','')
    +band('Выберите <em>формат</em>','ceny/','Рассчитать стоимость'), 'how-heroine-v8.webp',block('video'))
price=titleblock('price','Цены на рекламу <em>в лифтах</em>').replace('Форматы и цены','Удомля · Калькулятор')
price=price.replace('<h3 id="quoteTitle">Ваш расчёт</h3>', '<h2 id="quoteTitle">Ваш расчёт</h2>')
price=price.replace('<h3 id="formatName">A4 · одна ячейка</h3>', '<h2 id="formatName">A4 · одна ячейка</h2>')
add('ceny/','Цены на рекламу в лифтах Удомли и калькулятор',
    'Прайс за лифт, зону и весь город. Сравните семь форматов A1–A7, выберите срок от месяца до года и получите расчёт со скидками.',
    price+f"""<div class="wrap helper">{section_link('adresa/','Проверить адреса по зонам')}
       {section_link('stati/format-obyavleniya/','Какой формат выбрать')}</div>""")
area = titleblock('map','Адреса и зоны <em>Удомли</em>').replace('loading="lazy"','fetchpriority="high"')
area=area.replace('Выберите один район или несколько. Стоимость обновится в калькуляторе.', 'В четырёх зонах 67 домов и 207 лифтов. Выберите зоны для расчёта или найдите дом по адресу.')
add('adresa/','Адреса рекламных стендов в лифтах Удомли',
    'Проверьте улицу и номер дома. На схеме и в списке 67 домов Удомли, число лифтов и зоны Попова, Космонавтов, Курчатова и Энтузиастов.',
    area+f"""<section class="section wrap directory" id="addresses"><div>
       <div class="eyebrow">Поиск по улице</div><h2>Найдите <em>дом</em></h2>
       <p>При выборе адреса откроется расчёт на всю зону. Для размещения по отдельным адресам нужно от 20 стендов. Доплата к базовой ставке составит 30%.</p>
       {section_link('stati/vybor-zony/','Как выбрать зону рекламы')}</div>
       <div>{block('houses')}</div></section>""",'udomlya-panorama.jpg',block('scheme'))
add('boty/','Реклама с QR-кодом и чат-ботом в Удомле',
    'Как принимать заказы со стенда через Telegram и MAX. Посмотрите три примера диалога, условия подключения и стоимость бота NeuraLead.',
    titleblock('bots','От QR-кода <em>до заказа</em>')+block('bot-notes'),'optics.webp')
add('dlya-uk/','Стенды в лифтах для УК и ТСЖ Удомли',
    'Как разместить контакты диспетчерской и объявления для жителей на стенде в лифте. Бесплатная ячейка для дома, согласование и обслуживание.',
    titleblock('uk','Стенды <em>для жителей</em>')+block('uk-notes'),'hall.webp')
add('kontakty/','Контакты рекламной сети в Удомле',
    'Телефон Ильи Досмедова в Удомле +7 995 500-71-80. Подготовьте заявку на рекламу в лифтах, подключение бота или сотрудничество с управляющей компанией.',
    titleblock('contact','Обсудим <em>размещение?</em>'),dialogs=block('draft'),kind='ContactPage')
add('stati/','Статьи о рекламе в лифтах для бизнеса Удомли',
    'Практические материалы для рекламодателей Удомли. Как выбрать дома, подготовить макет и оценить результат размещения по заказам.',
    f"""<section class="wrap section magazine"><div class="eyebrow">Статьи о рекламе в лифтах</div>
    <h1>Журнал <em>рекламодателя</em></h1>{teasers(articles).replace('<h3>','<h2>').replace('</h3>','</h2>')}</section>"""
    +band('Сколько стоит <em>размещение?</em>','ceny/','Сравнить цены'),'flowers.webp',kind='CollectionPage')
for i in articles:
    other=[other for other in articles if other!=i][:3]
    article=f"""<article class="wrap article"><div class="article-intro">
      <div><div class="eyebrow">{esc(i['category'])}</div><h1>{esc(i['title'])}</h1>
      <div class="byline">{BRAND} · {stamp(i['day'])}</div>{i['lead']}</div>
      <img src="{i['image']}" alt="{esc(i['alt'])}" fetchpriority="high">
    </div><div class="reading">{i['body']}</div></article>"""
    add(i['path'],i['seo'],i['description'],article+related(other,'Читайте <em>также</em>')
        +band('Реклама <em>в Удомле</em>','ceny/','Рассчитать стоимость'),i['image'],item=i)
ORG={'@type':'Organization','@id':BASE+'#org','name':BRAND,'url':BASE,'telephone':'+79955007180','image':BASE+'coffee.webp'}
CITY={'@type':'City','name':'Удомля','containedInPlace':{'@type':'AdministrativeArea','name':'Тверская область'}}
def structured(path,page,crumbs):
    url=BASE+path
    entity={'@type':page['kind'],'@id':url+'#page','url':url,'name':page['title'],
            'description':page['description'],'inLanguage':'ru-RU','publisher':{'@id':ORG['@id']}}
    graph=[ORG,entity]
    if path:
        entity['breadcrumb']={'@id':url+'#crumbs'}
        graph.append({'@type':'BreadcrumbList','@id':url+'#crumbs','itemListElement':[
            {'@type':'ListItem','position':k,'item':BASE+p,'name':t} for k,(p,t) in enumerate(crumbs,1)]})
    if path in ('','ceny/','razmeshchenie/','boty/'):
        bot=path=='boty/'
        service={'@type':'Service','@id':BASE+('boty/' if bot else '')+'#service','provider':{'@id':ORG['@id']},
                 'name':('Чат-бот для заказов по QR-коду' if bot else 'Реклама на стендах в лифтах Удомли'),'areaServed':CITY}
        if path=='ceny/':
            service['offers']={'@type':'Offer','name':'Модуль A7 в зоне «Энтузиастов» на один месяц',
                               'price':1960,'priceCurrency':'RUB','url':url}
        entity['mainEntity']={'@id':service['@id']}
        graph.append(service)
    if path=='stati/':
        entity['mainEntity']={'@type':'ItemList','itemListElement':[
            {'@type':'ListItem','position':k,'name':i['title'],'url':BASE+i['path']} for k,i in enumerate(articles,1)]}
    i=page['item']
    if i:
        entity['mainEntity']={'@id':url+'#article'}
        graph.append({'@type':'Article','@id':url+'#article','headline':i['title'],'description':i['description'],
                      'mainEntityOfPage':{'@id':entity['@id']},'image':[BASE+i['image']],
                      'datePublished':i['date'],'author':{'@id':ORG['@id']},'publisher':{'@id':ORG['@id']},
                      'articleSection':i['category'],'inLanguage':'ru-RU'})
    return dump({'@context':'https://schema.org','@graph':graph})
def relative(html,path):
    prefix='../'*path.count('/')
    def href(match):
        page,sep,frag=match[1].partition('#')
        if page not in pages: raise ValueError(f'Нет страницы {page} в ссылке из /{path}')
        address=prefix+page+('index.html' if args.offline else '')
        return 'href="'+(address or './')+sep+frag+'"'
    html=re.sub(r'href="/([^"]*)"',href,html)
    return re.sub(r'(src|poster|href)="([\w.-]+\.(?:jpg|svg|webp|png|woff2|css|mp4|js)(?:\?v=\d+)?)"',rf'\1="{prefix}\2"',html)
def render(path,page):
    item=page['item']
    title,description=esc(page['title']),esc(page['description'])
    trail=[('','Главная')]
    if item: trail.append(('stati/','Статьи'))
    if path: trail.append((path,item['title'] if item else labels[path]))
    crumbs=''
    if path:
        crumbs='<div class="wrap crumbs" role="navigation" aria-label="Путь к странице">'+'<span aria-hidden="true">/</span>'.join(
          link(p,esc(t)) if p!=path else f'<span aria-current="page">{esc(t)}</span>' for p,t in trail)+'</div>'
    nav=''
    for p,t in menu.items():
        attr = ' class="active" aria-current="page"' if path==p else ' class="active"' if path.startswith(p) else ''
        nav+=link(p,t,attr)
    footer_nav=''.join(link(p,t) for p,t in labels.items())
    header=block('header').replace('{{MENU}}',nav)
    social='article' if item else 'website'
    url=BASE+path
    robots='noindex,nofollow' if args.offline else 'index,follow,max-image-preview:large'
    html=f"""<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{description}">
<link rel="canonical" href="{url}">
<meta name="theme-color" content="#FAF8F3">
<meta name="robots" content="{robots}">
<meta property="og:type" content="{social}">
<meta property="og:locale" content="ru_RU">
<meta property="og:site_name" content="{BRAND}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{description}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{BASE+page['image']}">
<meta property="og:image:alt" content="{esc(item['alt']) if item else title}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="preload" href="onest-cyrillic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="onest-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="cormorantgaramond-cyrillic.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="site.css?v=1215">
<link rel="stylesheet" href="pages.css">
<script type="application/ld+json">{structured(path,page,trail)}</script>
<script defer src="site.js"></script>
</head>
<body id="home" class="{'inside' if path else 'front'}">
{header}
<main id="main" tabindex="-1">
{crumbs}
{page['content']}
</main>
<div class="footer-links dark"><div class="wrap">{footer_nav}</div></div>
{block('footer')}
{page['dialogs']}
</body></html>"""
    html=re.sub('<img [^>]+>',lambda m:responsive(m[0],path,html[max(0,m.start()-22):m.start()]),html)
    return relative(html.replace('{{HOME}}','/' if path else '#home'),path)
def guarded(test,script):
    return 'if (one("'+test+'")) {\n'+textwrap.indent(script,'  ')+'\n}'
def scripts():
    data={'areas':[{'lifts':int(n),'name':t} for n,t in re.findall('data-lifts="([0-9]+)".*?<strong>(.*?)</strong>',block('map'))],
          'terms':{int(m):int(d) for m,d in re.findall('data-months="([0-9]+)" data-discount="([0-9]+)"',block('price'))},
          'rates':[int(r) for r in re.findall('data-rate="([0-9]+)"',block('price'))]}
    assert len(data['rates'])==7 and len(data['areas'])==4 and len(data['terms'])==4
    quote=js('quote').replace('{{PRICES}}',dump(data)).replace('{{CALCULATOR}}',textwrap.indent(js('calculator'),'    ').lstrip())
    legacy={'#how':'razmeshchenie/','#clients':'stati/','#why':'razmeshchenie/','#map':'adresa/','#price':'ceny/','#contact':'kontakty/','#leads':'boty/','#uk':'dlya-uk/'}
    if args.offline: legacy={k:v+'index.html' for k,v in legacy.items()}
    redirect='const old = '+dump(legacy)+';\nif(old[location.hash]) location.replace(old[location.hash]);'
    quote+='\n'+guarded('#request',js('form'))
    return '\n\n'.join([js('base'),guarded('.gallery',redirect+'\n'+js('gallery')),js('dialogs'),
                        "if(one('.gallery') && location.hash==='#video') show('video');",js('formula'),
                        guarded('#price,#map,#topic',quote),guarded('#address',js('filter')),js('interactive')])
def missing():
    prefix=BASE[BASE.index('/',8):]
    return f"""<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>Страница не найдена | {BRAND}</title><link rel="stylesheet" href="{prefix}site.css"></head>
<body><main class="wrap section"><div class="eyebrow">Ошибка 404 · {BRAND}</div>
<h1>Страница <em>не найдена</em></h1><p class="lead" style="margin:2em 0">Возможно, ссылка устарела. Начните с главной или проверьте цены на размещение.</p>
<a class="btn primary" href="{prefix}">На главную</a> <a class="btn light" href="{prefix}ceny/">Цены</a></main></body></html>"""

generated={path+'index.html':render(path,p) for path,p in pages.items()}
generated['site.js']=scripts()
if not args.offline:
    generated['404.html']=missing()
    generated['sitemap.xml']='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+''.join(
        f'  <url><loc>{BASE+path}</loc></url>\n' for path in pages)+'</urlset>'
    if BASE.count('/')==3:
        generated['robots.txt']='User-agent: *\nAllow: /\nSitemap: '+BASE+'sitemap.xml'
for name in assets:
    assert (ROOT/name).is_file(),name
for name,data in generated.items():
    target=OUT/name
    target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text(data+'\n',encoding='utf-8',newline='\n')
if OUT!=ROOT:
    for name in assets: (OUT/name).write_bytes((ROOT/name).read_bytes())
if args.zip:
    args.zip.parent.mkdir(parents=True,exist_ok=True)
    with ZipFile(args.zip,'w',ZIP_DEFLATED) as z:
        for name in [*generated,*assets]: z.write(OUT/name,name)
print('Страниц:',len(pages),'Статей:',len(articles),'Сборка:',OUT)
