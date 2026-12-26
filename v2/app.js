'use strict';
const $=s=>document.querySelector(s), main=$('#main'),panel=$('#panel');
function read(k,f){try{return JSON.parse(localStorage.getItem('fmc-demo-'+k))??f}catch{return f}}
function save(k,val){try{localStorage.setItem('fmc-demo-'+k,JSON.stringify(val))}catch{}}
let en=read('en',false),cart=read('cart',{}),favs=read('favs',[]),orders=read('orders',[]),tickets=read('tickets',[]);
let slide=0, gallery=0, units=1, toastTimer, lastOrder, term='',chosen='all',group='all',sortBy='default';
const t=(ar,eng)=>en?eng:ar, esc=v=>String(v??'').replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const title=p=>t(p.titleAr,p.titleEn),spec=p=>t(p.specAr,p.specEn), category=c=>categories.find(v=>v[0]===c)?.[en?2:1]||t('كل المنتجات','All products');
const money=n=>'<bdi class="money" dir="ltr">'+(n/100).toLocaleString('en-US',{maximumFractionDigits:2,minimumFractionDigits:n%100?2:0})+' <small>'+t('ر.س','SAR')+'</small></bdi>';
const count=()=>Object.values(cart).reduce((a,b)=>a+b,0);
const route=()=>location.hash.slice(1).split('?')[0]||'home';
const params=()=>new URLSearchParams(location.hash.split('?')[1]||'');
const cLink=c=>'#shop?c='+c, pLink=id=>'#product/'+id;
const demo=()=>t('نسخة تجريبية. الأسعار للعرض والطلبات لا تُرسل.','Preview only. Prices are illustrative and orders are not sent.');
const mark=()=>`<a href="#home" class="logo" aria-label="${t('مستقبل الطب، الرئيسية','Future Med Company home')}"><img src="media/full.png" alt="${t('شركة مستقبل الطب التجارية','Future Med Company')}"></a>`;
const btn=(a,ic,label,s=22,cl='')=>`<button type="button" class="ico ${cl}" data-do="${a}" aria-label="${esc(label)}" title="${esc(label)}">${icon(ic,s)}</button>`;
const langBtn=()=>`<button class="lang" data-do="lang" aria-label="${t('English','العربية')}">${icon('globe',19)} ${t('EN','عربي')}</button>`;
const nav=()=>[['home',t('الرئيسية','Home')],['shop',t('المنتجات','Products')],['maintenance',t('الصيانة','Maintenance')],['about',t('من نحن','About us')],['contact',t('تواصل معنا','Contact us')]];
const safeLines=()=>all.filter(p=>cart[p.id]>0).map(p=>({id:p.id,qty:cart[p.id]}));
const subtotal=lines=>lines.reduce((s,l)=>s+get(l.id).base*100*l.qty,0);
const total=lines=>lines.reduce((s,l)=>s+get(l.id).gross*l.qty,0);
function header(){
 const r=route().split('/')[0];
 $('#head').innerHTML=`<div class="wrap head-inner">
 ${btn('menu','menu',t('القائمة','Menu'),24,'hamburger')}${mark()}
 <nav aria-label="${t('القائمة الرئيسية','Main navigation')}">${nav().map(([url,text])=>{
 const active=r===url||url==='shop'&&r==='product';
 return url==='shop'?`<button data-do="open-cats" aria-expanded="false" aria-controls="navcats" class="${active?'active':''}">${text}${icon('down',16)}</button>`:`<a href="#${url}" ${active?'aria-current="page" class="active"':''}>${text}</a>`}).join('')}</nav>
 <div class="tools">
 ${btn('search','search',t('بحث','Search'),24)}
 <a class="ico saved" href="#favorites" aria-label="${t('المفضلة','Favorites')}">${icon('heart',23)}<i ${favs.length?'':'hidden'}></i></a>
 <button class="ico bag" data-do="cart" aria-label="${t('سلة التسوق','Cart')} (${count()})">${icon('bag',24)}<b>${count()}</b></button>
 <span class="vline"></span>${langBtn()}</div>
 <div id="navcats" hidden><div class="wrap">${categories.map(([c,ar,eng,src])=>`<a href="${cLink(c)}"><img src="media/${src}" alt="">${t(ar,eng)}</a>`).join('')}<a href="#shop">${icon('grid',25)}${category('all')}</a></div></div></div>`;
}
function footer(){
 const col=(title,links)=>`<div><h3>${title}</h3>${links.map(([url,text])=>`<a href="#${url}">${text}</a>`).join('')}</div>`;
 $('#foot').innerHTML=`<div class="wrap"><div class="footrow"><div>${mark()}<p>${t('غاز تبريد ومستلزمات وصيانة أجهزة الليزر للعيادات ومراكز التجميل في المملكة العربية السعودية.','Cryogen, laser supplies and device maintenance for clinics and aesthetic centers across Saudi Arabia.')}</p>${langBtn()}</div>
 ${col(t('المتجر','Store'),[['shop',category('all')],['shop?c=gas',category('gas')],['favorites',t('المفضلة','Favorites')],['orders',t('طلباتي','My orders')]])}
 ${col(t('خدمات العيادات','Clinic services'),[['maintenance',t('طلب صيانة','Service request')],['quote',t('فاتورة مبدئية','Proforma invoice')],['contact',t('الدعم والتواصل','Support')]])}
 ${col(t('مستقبل الطب','Future Med'),[['about',t('من نحن','About us')],['contact',t('الأسئلة الشائعة','FAQs')],['privacy',t('الخصوصية','Privacy')]])}
 </div><div class="legal"><span>© 2026 ${t('شركة مستقبل الطب التجارية','Future Med Company')}</span><span>${demo()}</span></div></div>`;
}
const slides=()=>[
 ['hp','gas','snow','FMC CRYOGEN',t('غاز التبريد','Cryogen gas'),t('لأجهزة الليزر','for laser systems'),t('عبوات كرايوجين بوزن 1000 جرام لأجهزة كانديلا و780 جرام لأجهزة كلاريتي II.','Choose 1000 g cryogen for Candela or 780 g for Clarity II laser systems.')],
 ['eyewear','eyewear','glasses','NOIR LASERSHIELD',t('نظارات الحماية','Protective eyewear'),t('من الليزر','for laser clinics'),t('تصفّح نظارات NOIR بطرازَي FitOver وShieldFit لأطوال موجية 755 و1064 نانومتر.','Explore NOIR FitOver and ShieldFit eyewear for 755 and 1064 nm wavelengths.')],
 ['gauge','gauges','ruler','CANDELA',t('مقاييس المسافة','Distance gauges'),t('لأجهزة كانديلا','for Candela'),t('اختر من خمسة مقاسات من 15 إلى 26 مم، وشاهد كل مقياس من زوايا مختلفة.','Choose from five sizes, from 15 to 26 mm, with multiple views of every gauge.')]
];
function hero(){
 const [file,c,ic,kicker,first,second,sub]=slides()[slide];
 const spot=(id,cl)=>`<a href="${pLink(id)}" class="spot ${cl}" dir="${t('rtl','ltr')}" aria-label="${title(get(id))} ${spec(get(id))}"><i></i><span>${icon('plus',18)}</span><b>${title(get(id))} · ${spec(get(id))}</b></a>`;
 return `<section class="hero slide${slide}" aria-label="${t('منتجات مميزة','Product showcase')}" aria-roledescription="${t('عرض شرائح','carousel')}">
 <div class="art" dir="ltr"><img src="media/${file}.webp" alt="${category(c)}" fetchpriority="high">
 ${slide===0?'<div class="can-fit" aria-hidden="true"><i></i><i></i><i></i></div>':''}
 ${slide===0?spot(11,'s1')+spot(5,'s2'):spot(slide===1?2:7,'s3')}</div>
 <div class="wrap hero-inner"><div class="copy" aria-live="polite">
 <div class="series">${icon(ic,21)} <bdi dir="ltr">${kicker}</bdi></div>
 <h1>${first}<br><span>${second}</span></h1>
 <p>${sub}</p>
 <div class="hero-ctas"><a class="action mint" href="${cLink(c)}">${icon('bag',21)}${t('تسوّق الآن','Shop now')}</a><button data-do="film" class="film"><span>${icon('play',15)}</span>${t('شاهد الفيديو','Watch video')}</button></div>
 </div></div>
 <div class="hero-cont"><div class="switches" dir="ltr">${btn(t('next','prev'),'left',t('التالي','Previous'),21)}${btn(t('prev','next'),'right',t('السابق','Next'),21)}</div>
 <div class="dots">${slides().map((s,i)=>`<button data-do="slide:${i}" aria-label="${category(s[1])}" aria-current="${i===slide}"><span></span></button>`).join('')}</div></div></section>`
}
const heading=(text,label=t('كل المنتجات','All products'),target='#shop')=>`<div class="section-title"><h2>${text}</h2>${label?`<a href="${target}" class="text-link">${icon('grid',18)}${label}</a>`:''}</div>`;
function home(){
 return hero()+`<section class="wrap browse">${heading(t('تسوّق حسب الفئة','Shop by category'))}
 <div class="categories">${categories.map(([c,ar,eng,src])=>`<a class="tile tile-${c}" href="${cLink(c)}"><div><img alt="" src="media/${src}"></div><span>${t(ar,eng)}</span></a>`).join('')}</div></section>
 <section class="wrap chosen">${heading(t('مختارات لعيادتك','Selected for your clinic'),t('عرض المتجر','View store'))}
 <div class="products">${[5,7,2,11].map(id=>card(get(id))).join('')}</div></section>
 <section class="wrap service-promo"><div><div class="series">${icon('tool',20)} FMC SERVICE</div><h2>${t('صيانة أجهزة الليزر','Laser maintenance')}</h2><p>${t('اطلب زيارة فني لجهاز كانديلا جنتل أو لوترونيك سبيكترا في عيادتك.','Request an on-site visit for your Candela Gentle or Lutronic Spectra system.')}</p><a class="action mint" href="#maintenance">${t('طلب صيانة','Request service')}</a></div><img loading="lazy" src="media/technician.webp" alt="${t('صيانة أجهزة الليزر','Laser equipment service')}"></section>
 <div class="wrap benefits">${[['truck',t('توصيل لجميع مناطق المملكة','Delivery across Saudi Arabia')],['print',t('فاتورة مبدئية للعيادة','Proforma invoices for clinics')],['person',t('إتمام الطلب دون حساب','Guest checkout')]].map(([i,s])=>`<div>${icon(i,26)}${s}</div>`).join('')}</div>`;
}
function favoriteBtn(id){
 const saved=favs.includes(id);
 return `<button class="ico fav ${saved?'on':''}" data-do="fav:${id}" aria-label="${t('المفضلة','Favorite')} · ${title(get(id))} ${spec(get(id))}" aria-pressed="${saved}">${icon('heart',21)}</button>`
}
function card(p){
 return `<article class="card">${favoriteBtn(p.id)}
 <a aria-label="${title(p)} · ${spec(p)}" href="${pLink(p.id)}"><div class="pic product${p.id}"><img loading="lazy" src="${photo(p.id)}" alt="${title(p)}"></div>
 <div class="card-data"><small dir="ltr">${p.brand}</small><h3>${title(p)}</h3><span>${spec(p)}</span></div></a>
 <div class="card-foot"><div>${money(p.gross)}<span>${t('شامل الضريبة','VAT included')}</span></div>
 <button class="ico add" data-do="add:${p.id}" aria-label="${t('أضف للسلة','Add to cart')} · ${title(p)} ${spec(p)}">${icon('bag',21)}${icon('plus',12)}</button></div></article>`
}
function switchSlide(i){
 const focused=document.activeElement.closest('.hero [data-do]')?.dataset.do;
 slide=(i+3)%3;
 $('.hero').outerHTML=hero();
 if(focused)document.querySelector('.hero [data-do="'+focused+'"]')?.focus({preventScroll:true});
}


const toDigits=s=>String(s).replace(/[٠-٩]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)));
const normalize=s=>toDigits(s).toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/[ًٌٍَُِْ~ّـ]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const match=(p,q)=>{
 const hay=normalize([p.ar,p.en,p.titleAr,p.titleEn,p.brand,p.specAr,p.specEn,p.aliases,...categories.find(v=>v[0]===p.category).slice(1,3)].join(' '));
 return normalize(q).split(' ').every(w=>hay.includes(w)||w.length>3&&w.startsWith('ال')&&hay.includes(w.slice(2)))
};
const bc=(label,extra='')=>`<div class="crumb"><a href="#home">${t('الرئيسية','Home')}</a>${icon(t('left','right'),15)}${extra}<span>${label}</span></div>`;
const note=()=>`<p class="note">${icon('info',17)}${demo()}</p>`;
const page=(heading,html,sub='')=>`<div class="wrap page">${bc(heading)}<h1>${heading}</h1>${sub?`<p class="sub">${sub}</p>`:''}${html}</div>`;
const option=(value,label,current)=>`<option value="${value}" ${current===value?'selected':''}>${label}</option>`;
const empty=(msg,ic='bag',action='')=>`<div class="empty">${icon(ic,38)}<h3>${msg}</h3>${action||`<a href="#shop" class="action">${t('تصفّح المنتجات','Browse products')}</a>`}</div>`;
const searchbox=(id,q='')=>`<label class="searchbox">${icon('search',21)}<input type="search" id="${id}" value="${esc(q)}" placeholder="${t('ابحث بالاسم أو المقاس','Product, model or size')}" aria-label="${t('بحث','Search')}" autocomplete="off" maxlength="100"></label>`;
function shop(){
 const chips=[['all',category('all')],...categories.map(([k])=>[k,category(k)])];
 return page(t('المنتجات','Products'),`<div class="filters">${searchbox('catalogQ',term)}<div class="selects">
 <label><select id="brand" aria-label="${t('العلامة أو الطراز','Brand or model')}">${['all','Candela','Lutronic','iDCD','NOIR','Gentle Pro'].map(v=>option(v,v==='all'?t('جميع العلامات','All brands'):v==='Lutronic'?'Lutronic Clarity II':v,group)).join('')}</select>${icon('down',16)}</label>
 <label><select id="sort" aria-label="${t('الترتيب','Sort')}">${option('default',t('الترتيب المقترح','Recommended'),sortBy)}${option('asc',t('السعر من الأقل','Lowest price'),sortBy)}${option('desc',t('السعر من الأعلى','Highest price'),sortBy)}</select>${icon('down',16)}</label></div></div>
 <div class="chips">${chips.map(([c,n])=>`<button aria-pressed="${chosen===c}" data-do="cat:${c}">${n}</button>`).join('')}</div><div id="results">${results()}</div>`)
}
function results(){
 const hits=all.filter(p=>(chosen==='all'||chosen===p.category)&&(group==='all'||p.brand.startsWith(group))&&match(p,term));
 if(sortBy!=='default')hits.sort((a,b)=>(a.gross-b.gross)*(sortBy==='asc'?1:-1));
 return `<div class="results-meta"><b aria-live="polite">${t('عدد المنتجات','Products')} (${hits.length})</b>${note()}</div>`+(hits.length?`<div class="products">${hits.map(card).join('')}</div>`:empty(t('لم نجد منتجًا بهذه المواصفات','No matching products'),'search',`<button data-do="reset" class="action">${t('إلغاء الفلاتر','Clear filters')}</button>`))
}
function alignFilter(){
 const strip=$('.chips'),item=strip?.querySelector('[aria-pressed="true"]');
 if(!item||strip.scrollWidth<=strip.clientWidth)return;
 const a=item.getBoundingClientRect(),b=strip.getBoundingClientRect();
 if(a.left<b.left||a.right>b.right)strip.scrollLeft+=a.left-b.left+(a.width-b.width)/2;
}
function refreshShop(){
 const query=new URLSearchParams();
 if(chosen!=='all')query.set('c',chosen);
 if(term)query.set('q',term);
 if(group!=='all')query.set('brand',group);
 if(sortBy!=='default')query.set('sort',sortBy);
 history.replaceState(history.state,'','#shop'+(query.size?'?'+query:''));
 document.querySelectorAll('.chips button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.do==='cat:'+chosen));
 $('#results').innerHTML=results();alignFilter();
}
function stepper(id,qty){
 return `<div class="step" dir="ltr"><button data-do="decr:${id}" ${qty<=1?'disabled':''} aria-label="${t('تقليل الكمية','Decrease quantity')}">${icon('minus',17)}</button><input inputmode="numeric" aria-label="${t('الكمية','Quantity')}" maxlength="3" data-qty="${id}" value="${qty}"><button data-do="incr:${id}" ${qty>=999?'disabled':''} aria-label="${t('زيادة الكمية','Increase quantity')}">${icon('plus',17)}</button></div>`
}
const thumb=(p,n)=>`<button data-do="image:${n}" aria-pressed="${n===gallery}" aria-label="${t('صورة','Photo')} ${n+1}"><img loading="lazy" alt="" src="${photo(p.id,n)}"></button>`;
function photos(p){
 return `<button class="mainphoto" data-do="zoom:${p.id}" aria-label="${t('تكبير الصورة','Enlarge photo')}"><img src="${photo(p.id,gallery)}" alt="${title(p)}">${icon('zoom',24)}</button>${p.images>1?`<div class="thumbs">${Array.from({length:p.images},(_,i)=>thumb(p,i)).join('')}</div>`:''}`
}
function detail(p){
 if(!p)return missing();
 const sizes=all.filter(a=>a.category===p.category).sort((a,b)=>a.id-b.id);
 const compare=sizes.length>1&&p.category!=='optics';
 const related=[...new Set([...sizes.map(a=>a.id),5,2,7,4,11])].filter(id=>id!==p.id).slice(0,4);
 return `<div class="wrap page">${bc(title(p),`<a href="${cLink(p.category)}">${category(p.category)}</a>${icon(t('left','right'),15)}`)}
 <div class="detail"><div id="gallery">${photos(p)}</div><div class="info"><div class="row split"><b dir="ltr" class="brand">${p.brand}</b>${favoriteBtn(p.id)}</div>
 <h1>${title(p)}</h1><p class="sub">${spec(p)}</p>
 <div class="detail-price">${money(p.gross)}<span>${t('شامل ضريبة القيمة المضافة','VAT included')}</span></div>
 <p class="before-tax">${money(p.base*100)} ${t('قبل الضريبة','before VAT')}</p>
 ${compare?`<div class="variants"><b>${p.category==='gauges'?t('المقاس','Size'):p.category==='gas'?t('نوع العبوة','Canister type'):t('الطراز','Model')}</b>
 <div>${sizes.map(a=>`<a href="${pLink(a.id)}" ${p.id===a.id?'aria-current="true"':''}>${a.category==='gauges'?spec(a):a.category==='gas'?`<bdi>${a.id===11?'Clarity II':a.brand}</bdi> · ${spec(a)}`:title(a)}</a>`).join('')}</div></div>`:''}
 <div class="row buyrow"><span id="units">${stepper(0,units)}</span><button data-do="buy:${p.id}" class="action">${icon('bag',21)}${t('أضف إلى السلة','Add to cart')}</button></div>
 ${note()}<details open><summary>${t('مواصفات المنتج','Product details')}</summary><p>${t(p.ar,p.en)}</p><p>${t('طابق مواصفات العبوة أو الملحق مع طراز جهازك قبل الطلب.','Check the canister or accessory specifications against your device model before ordering.')}</p></details>
 <details><summary>${t('التوريد والفواتير','Delivery and invoices')}</summary><p>${t('التوصيل متاح في جميع مناطق المملكة. الملخص لا يشمل رسوم الشحن. يمكنك طباعة فاتورة مبدئية من السلة لاعتمادها في عيادتك.','Delivery is available across Saudi Arabia. Totals exclude shipping. Print a proforma invoice from the cart for clinic approval.')}</p></details>
 </div></div><section class="related">${heading(t('منتجات أخرى','Other products'))}<div class="products">${related.map(i=>card(get(i))).join('')}</div></section></div>`
}
function showPanel(name,body,kind='drawer'){
 panel.className=kind;
 panel.innerHTML=`<div class="modal-head"><h2 id="panelTitle">${name}</h2>${btn('close','close',t('إغلاق','Close'))}</div>${body}`;
 if(!panel.open)panel.showModal();
 panel.scrollTop=0;
}
function closePanel(){if(panel.open){panel.close();panel.replaceChildren()}}
function openMenu(){
 showPanel(t('القائمة','Menu'),`<div class="mobile-menu">${[...nav(),['favorites',t('المفضلة','Favorites')],['orders',t('طلباتي','My orders')],['quote',t('فاتورة مبدئية','Proforma invoice')]].map(([v,n])=>`<a href="#${v}">${n}${icon(t('left','right'),18)}</a>`).join('')}${langBtn()}</div>`)
}
function quickMatches(q){
 const hits=all.filter(p=>match(p,q));
 return `<h3>${q?t('نتائج البحث','Results'):t('منتجات مقترحة','Suggested products')}</h3>${hits.length?hits.slice(0,5).map(p=>`<a class="quick-row" href="${pLink(p.id)}"><img src="${photo(p.id)}" alt=""><div><b>${title(p)}</b><p>${spec(p)}</p></div>${money(p.gross)}</a>`).join(''):`<p>${t('جرّب اسمًا آخر أو ابحث بالمقاس.','Try another name or size.')}</p>`}<a href="#shop${q&&hits.length?'?q='+encodeURIComponent(q):''}" class="text-link">${q&&hits.length?t('عرض كل النتائج','See all results'):category('all')}</a>`
}
function openSearch(){
 showPanel(t('البحث في المتجر','Search the store'),`<form id="qform">${searchbox('quickQ')}</form><div id="suggestions">${quickMatches('')}</div>`,'searchdialog');$('#quickQ').focus()
}
function cartRow({id,qty},edit){
 const p=get(id);
 return `<div class="line"><a href="${pLink(id)}" aria-label="${title(p)}"><img src="${photo(id)}" alt=""></a><div><a href="${pLink(id)}"><b>${title(p)}</b></a><p>${spec(p)} ${edit?'':' × '+qty}</p>${edit?stepper(id,qty):''}</div><div>${money(p.gross*qty)}${edit?btn('remove:'+id,'bin',t('حذف','Remove'),19):''}</div></div>`
}
function summary(lines){
 return `<div class="totalbox"><div><span>${t('المجموع قبل الضريبة','Subtotal')}</span>${money(subtotal(lines))}</div><div><span>${t('ضريبة القيمة المضافة (15٪)','VAT (15%)')}</span>${money(total(lines)-subtotal(lines))}</div>
 <div class="total"><b>${t('الإجمالي','Total')}</b>${money(total(lines))}</div><p>${t('لا يشمل تكلفة الشحن','Shipping not included')}</p></div>`
}
function openCart(msg=''){
 const lines=safeLines();
 const historyLink=orders.length?`<a class="text-link orders-link" href="#orders">${icon('package',18)}${t('إعادة طلب سابق','Reorder from history')}</a>`:'';
 showPanel(t('سلة التسوق','Shopping cart')+' ('+count()+')',lines.length?`<div id="lines">${historyLink}${msg?`<div class="alert">${icon('check',18)}${msg}</div>`:''}${lines.map(l=>cartRow(l,true)).join('')}</div>
 <div class="cart-base">${summary(lines)}${note()}<a href="#checkout" class="action full">${t('إتمام الطلب','Checkout')}</a>
 <a href="#quote" class="action outline full">${icon('print',19)}${t('فاتورة مبدئية','Proforma invoice')}</a>
 <button class="text-link center" data-do="continue">${t('متابعة التسوق','Continue shopping')}</button></div>`:empty(t('سلّتك فارغة','Your cart is empty'))+historyLink)
}
function changeQty(id,val){
 let next=Math.max(1,Math.min(999,parseInt(toDigits(val),10)||1));
 if(!id){units=next;$('#units').innerHTML=stepper(0,units);return}
 if(val===0)delete cart[id];else cart[id]=next;
 save('cart',cart);header();const prev=$('#lines')?.scrollTop||0;openCart();
 if($('#lines'))$('#lines').scrollTop=prev;
 if(['checkout','quote'].includes(route()))updateCheckout();
}
function add(id,qty=1){
 let wished=(cart[id]||0)+qty;
 cart[id]=Math.min(999,wished);save('cart',cart);header();
 openCart(wished>999?t('الحد الأقصى 999 من كل منتج','The limit is 999 units per item'):t('تمت الإضافة إلى السلة','Added to cart'))
}
function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2400)}
function fav(id){
 const saved=favs.includes(id);favs=saved?favs.filter(v=>v!==id):[...favs,id];save('favs',favs);
 header();
 if(route()==='favorites')main.innerHTML=favorites();
 else document.querySelectorAll('[data-do="fav:'+id+'"]').forEach(b=>b.outerHTML=favoriteBtn(id));
 toast(saved?t('تمت الإزالة من المفضلة','Removed from favorites'):t('تم الحفظ في المفضلة','Added to favorites'))
}
function favorites(){return page(t('المفضلة','Favorites'),favs.length?`<div class="products">${favs.map(id=>card(get(id))).join('')}</div>`:empty(t('احفظ المنتجات التي تطلبها باستمرار هنا','Save products you reorder here'),'heart'))}


const field=(name,label,type='text',required=true,hint='')=>`<label class="field">${label}${required?'':` <small>${t('(اختياري)','(optional)')}</small>`}${type==='textarea'?`<textarea rows="3" maxlength="480" name="${name}" placeholder="${hint}" ${required?'required':''}></textarea>`:`<input type="${type}" name="${name}" maxlength="90" placeholder="${hint}" ${required?'required':''} ${type==='tel'?'dir="ltr" inputmode="tel" pattern="[+0-9٠-٩ ]{8,18}"':''}>`}</label>`;
const nameField=()=>field('clinic',t('اسم العيادة','Clinic name'));
const locationField=()=>field('city',t('المدينة','City'));
const mobileField=()=>field('phone',t('رقم الجوال','Mobile number'),'tel',true,'05XXXXXXXX');
const testTip=()=>`<div class="alert">${icon('info',20)}<span>${t('للتجربة فقط. استخدم بيانات افتراضية. لن تُرسل أي معلومات أو تُحصّل أي مبالغ.','Preview only. Use fictional details. No data is sent and no payments are collected.')}</span></div>`;
function invoice(lines,edit=false){
 return `<div class="invoice">${edit?`<div class="row split"><h3>${t('ملخص الطلب','Order summary')}</h3><button class="text-link" data-do="cart">${t('تعديل السلة','Edit cart')}</button></div>`:''}${lines.map(l=>cartRow(l,false)).join('')}${summary(lines)}</div>`
}
function checkout(quote){
 const text=quote?t('فاتورة مبدئية','Proforma invoice'):t('إتمام الطلب','Checkout');
 if(!count())return page(text,empty(t('أضف منتجات إلى السلّة أولًا','Add items to your cart first')));
 return page(text,`<div class="two checkout"><form class="form" id="${quote?'quote':'checkout'}">
 <h2>${t('بيانات العيادة','Clinic details')}</h2>${testTip()}${nameField()}${locationField()}
 ${quote?field('taxid',t('الرقم الضريبي','VAT number'),'text',false):mobileField()+field('address',t('عنوان التوصيل','Delivery address'),'textarea',true,t('الحي، الشارع، رقم المبنى','District, street, building number'))}
 ${field('notes',t('ملاحظات','Notes'),'textarea',false)}
 <button class="action full">${quote?icon('print',19)+t('إنشاء فاتورة تجريبية','Create sample proforma'):t('تأكيد الطلب التجريبي','Confirm sample order')}</button>
 </form><aside id="summary">${invoice(safeLines(),true)}</aside></div>`)
}
function updateCheckout(){
 if($('#summary')&&count())$('#summary').innerHTML=invoice(safeLines(),true);
 else main.innerHTML=checkout(route()==='quote');
}
function done(ref){
 const order=orders.find(v=>v.ref===ref);
 if(!order)return missing();
 return page(order.quote?t('فاتورة مبدئية تجريبية','Sample proforma invoice'):t('ملخص الطلب التجريبي','Sample order summary'),`<div class="receipt"><div class="row split">${mark()}<b dir="ltr">${order.ref}</b></div>
 <div class="receipt-title"><h3>${order.quote?t('فاتورة مبدئية للمعاينة فقط','Proforma invoice for preview only'):t('طلب تجريبي','Sample order')}</h3><time>${esc(order.date)}</time></div>
 ${lastOrder?.ref===ref?`<p>${esc(lastOrder.clinic)} · ${esc(lastOrder.city)}</p><p>${esc(lastOrder.taxid||lastOrder.address||'')}</p><p>${esc(lastOrder.notes)}</p>`:''}
 ${invoice(order.lines)}<p>${t('هذا الملخص تجريبي ولا يُعد فاتورة ضريبية أو إثبات شراء. لم يُرسل طلب إلى الشركة.','This is a preview, not a tax invoice or proof of purchase. No order was sent.')}</p></div>
 <div class="row after-receipt"><button class="action" data-do="print">${icon('print',20)}${t('طباعة الملخص','Print summary')}</button>
 ${order.quote?`<a class="action outline" href="#checkout">${t('إتمام الطلب','Checkout')}</a>`:`<button class="action outline" data-do="repeat:${order.ref}">${t('إعادة الطلب','Reorder')}</button>`}<a href="#orders" class="text-link">${t('طلباتي','My orders')}</a></div>`)
}
function historyPage(){
 return page(t('طلباتي','My orders'),`<div class="history">${orders.length?orders.map(o=>`<div class="row split"><a href="#receipt/${o.ref}"><b>${o.quote?t('فاتورة مبدئية','Proforma'):t('طلب تجريبي','Sample order')} · <bdi>${o.ref}</bdi></b><p>${o.date} · ${money(total(o.lines))}</p></a><button class="action outline" data-do="repeat:${o.ref}">${t('إعادة الطلب','Reorder')}</button></div>`).join(''):empty(t('لا توجد طلبات سابقة','No previous orders'),'package')}
 ${tickets.map(o=>`<div><b>${o.type==='maintenance'?t('طلب صيانة','Service request'):t('استفسار','Inquiry')} · <bdi>${o.ref}</bdi></b><p>${esc(o.model||'')} ${o.date}</p></div>`).join('')}</div>`,t('سجل تجريبي على هذا المتصفح فقط، دون حفظ بيانات التواصل.','Sample records in this browser only. Contact details are not stored.'))
}
const commonFaq=()=>`<details open><summary>${t('كيف أتأكد من اختيار العبوة المناسبة؟','How do I choose the right canister?')}</summary><p>${t('راجع اسم طراز جهازك والوزن المطبوع على العبوة الحالية. ستجد صور الملصق في صفحة المنتج. إذا لم تتطابق البيانات، اطلب المساعدة قبل الشراء.','Check the model of your device and weight on your current canister. Compare these with the product photos. If they differ, ask for help before ordering.')}</p></details>
 <details><summary>${t('هل الأسعار تشمل الضريبة؟','Do prices include VAT?')}</summary><p>${t('الأسعار الظاهرة تشمل الضريبة. تعرض السلة المبلغ الأساسي والضريبة كلًا على حدة، ولا يشمل الإجمالي رسوم الشحن.','Prices include VAT. The cart shows a breakdown before and after tax. Shipping is excluded.')}</p></details>
 <details><summary>${t('هل أقدر أجهز فاتورة مبدئية؟','Can I prepare a proforma invoice?')}</summary><p>${t('أضف المنتجات إلى السلة، ثم اختر «فاتورة مبدئية». أدخل اسم العيادة والمدينة للحصول على نسخة تجريبية قابلة للطباعة.','Add the items to your cart, select Proforma invoice, then enter the clinic name and city for a printable preview.')}</p></details>
 <details><summary>${t('هل يشمل التوصيل مدينتي؟','Do you deliver to my city?')}</summary><p>${t('توصّل مستقبل الطب من الرياض إلى جميع مناطق المملكة. لا تنفّذ هذه النسخة طلبات شحن فعلية.','Future Med delivers from Riyadh across Saudi Arabia. This preview does not create live shipments.')}</p></details>`;
function support(maintenance=false){
 const names=['Candela Gentle','Lutronic Spectra / XT','Lutronic Clarity II'];
 return page(maintenance?t('صيانة أجهزة الليزر','Laser maintenance'):t('تواصل معنا','Contact us'),`<div class="two support"><div>
 ${maintenance?`<h2>${t('اختر جهاز العيادة','Select your device')}</h2><div class="devices">
 ${['candela-gentlelase-pro','lutronic-spectra-xt','lutronic-clarity-ii'].map((src,i)=>`<button data-do="model:${i}" ${i===2?'disabled':''} aria-pressed="${i===0}"><img src="${src}-full.webp" alt=""><bdi dir="ltr">${names[i]}</bdi>${i===2?`<small>${t('غير متاح حاليًا','Unavailable')}</small>`:''}</button>`).join('')}</div>
 <p>${t('اختر الجهاز وحدد نوع المشكلة. اذكر طراز الجهاز بالتفصيل ورمز الخطأ إن وُجد.','Select your device and describe the issue, including the exact model and any error code.')}</p>`:`<h2>${t('الأسئلة الشائعة','Frequently asked questions')}</h2>${commonFaq()}<a href="#maintenance" class="text-link">${icon('tool',19)}${t('طلب صيانة','Request maintenance')}</a>`}
 </div><form class="form" id="${maintenance?'service-form':'contact'}"><h2>${maintenance?t('طلب صيانة','Service request'):t('استفسار جديد','New inquiry')}</h2>${testTip()}
 ${maintenance?`<label class="field">${t('الجهاز','Device')}<select name="model" id="model">${names.slice(0,2).map(m=>option(m,m,names[0])).join('')}</select></label>`:''}
 ${nameField()}${locationField()}${mobileField()}${field('notes',maintenance?t('وصف المشكلة','Issue description'):t('كيف نقدر نساعدك؟','How can we help?'),'textarea')}
 <button class="action full">${t('حفظ الطلب التجريبي','Save sample request')}</button></form></div>`)
}
function about(){
 return page(t('من نحن','About us'),`<div class="two about"><div><h2>${t('شركة مستقبل الطب التجارية','Future Med Company')}</h2><p>${t('من الرياض، نوفّر للعيادات ومراكز التجميل في مختلف مناطق المملكة غاز التبريد ومستلزمات أجهزة الليزر، من نظارات الحماية ومقاييس المسافة إلى النوافذ البصرية وفلاتر المياه.','Based in Riyadh, we supply clinics and aesthetic centers across Saudi Arabia with laser cryogen, protective eyewear, distance gauges, optical windows and water filters.')}</p>
 <p>${t('يقدّم فريقنا الفني خدمات الصيانة لأجهزة كانديلا جنتل ولوترونيك سبيكترا.','Our technical team services Candela Gentle and Lutronic Spectra laser systems.')}</p>
 <div class="row"><a href="#shop" class="action">${category('all')}</a><a href="#maintenance" class="action outline">${t('الصيانة','Maintenance')}</a></div></div>
 <button class="aboutvideo" data-do="film" aria-label="${t('شاهد الفيديو','Watch video')}"><img src="fmc-poster.webp" alt="FMC">${icon('play',50)}</button></div>`)
}
function privacy(){
 return page(t('الخصوصية','Privacy'),`<div class="narrow"><p>${t('تستخدم هذه النسخة التخزين المحلي في متصفحك لحفظ اللغة والسلة والمفضلة وسجل تجريبي مختصر للطلبات. لا تحفظ حقول الاسم أو الهاتف أو العنوان أو الملاحظات ضمن السجل. تبقى بيانات آخر ملخص في ذاكرة الصفحة حتى تحديثها أو إغلاقها.','This preview stores language, cart, favorites and a limited order history in your browser. Names, phone numbers, addresses and notes are excluded from history. The latest summary details remain in memory until reload or close.')}</p>
 <p>${t('لا تُرسل النماذج إلى الشركة ولا تتم معالجة مدفوعات. استخدم بيانات افتراضية. يمكنك مسح بيانات الموقع من إعدادات المتصفح.','Forms are not sent to the company and payments are disabled. Use fictional details. You can clear site data in your browser settings.')}</p></div>`)
}
function missing(){return page(t('الصفحة غير موجودة','Page not found'),empty(t('جرّب البحث في المتجر','Try searching the store'),'search'))}
function render(preserve=false){
 const activeForm=preserve?main.querySelector('form'):null;
 const fields=activeForm?new FormData(activeForm):null;
 closePanel();
 document.documentElement.lang=en?'en':'ar';document.documentElement.dir=en?'ltr':'rtl';
 $('.skip').textContent=t('تخطّ إلى المحتوى','Skip to content');
 header();footer();
 const [r,id]=route().split('/');
 if(!preserve){units=1;gallery=0}
 if(r==='shop'){
   const q=params();chosen=categories.some(c=>c[0]===q.get('c'))?q.get('c'):'all';
   term=(q.get('q')||'').slice(0,100);group=['Candela','Lutronic','NOIR','iDCD','Gentle Pro'].includes(q.get('brand'))?q.get('brand'):'all';sortBy=['asc','desc'].includes(q.get('sort'))?q.get('sort'):'default'
 }
 const pages={home,shop,product:()=>detail(get(id)),favorites,about,contact:()=>support(),maintenance:()=>support(true),orders:historyPage,quote:()=>checkout(true),checkout:()=>checkout(false),receipt:()=>done(id),privacy};
 main.innerHTML=Object.hasOwn(pages,r)?pages[r]():missing();
 if(fields){
   for(const [key,value] of fields){
     const input=main.querySelector('form')?.elements.namedItem(key);
     if(input)input.value=value;
   }
   if($('#model'))selectModel($('#model').selectedIndex)
 }
 document.title=(r==='home'?t('مستقبل الطب','Future Med Company'):main.querySelector('h1')?.textContent)+' | FMC';
 if(!preserve){
   main.focus({preventScroll:true});
   window.scrollTo(0,Number(history.state?.y)||0)
 }
 if(r==='shop')alignFilter();
}
function toggleNav(show){
 const cats=$('#navcats');if(!cats)return;
 cats.hidden=!show;$('[data-do="open-cats"]').setAttribute('aria-expanded',String(show));
}
function navigate(hash){
 closePanel();toggleNav(false);
 if(hash==='#main'){main.focus();return}
 if(location.hash===hash){
   history.replaceState(null,'',hash);render();
 }else{
   history.replaceState({y:window.scrollY},'',location.href);
   location.hash=hash;
 }
}
function handleClick(event){
 const anchor=event.target.closest('a[href^="#"]');
 if(anchor&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey){
   event.preventDefault();navigate(anchor.getAttribute('href'));return
 }
 const button=event.target.closest('[data-do]');
 if(button?.dataset.do!=='open-cats')toggleNav(false);
 if(!button)return;
 const [act,key]=button.dataset.do.split(':'),id=Number(key);
 switch(act){
   case 'open-cats':toggleNav($('#navcats').hidden);break;
   case 'lang':en=!en;save('en',en);render(true);break;
   case 'menu':openMenu();break;
   case 'prev':case 'next':case 'slide':switchSlide(act==='slide'?id:slide+(act==='next'?1:-1));break;
   case 'film':showPanel(t('غاز التبريد من مستقبل الطب','FMC Cryogen'),'<video src="fmc-film.mp4" poster="fmc-poster.webp" playsinline autoplay controls muted></video>','cinema');break;
   case 'close':closePanel();break;
   case 'search':openSearch();break;
   case 'fav':fav(id);break;
   case 'cart':openCart();break;
   case 'continue':closePanel();if(route()!=='shop')navigate('#shop');break;
   case 'add':add(id);break;
   case 'buy':add(id,units);break;
   case 'decr':case 'incr':changeQty(id,(id?cart[id]:units)+(act==='incr'?1:-1));break;
   case 'remove':changeQty(id,0);break;
   case 'image':{
     gallery=id;
     const p=get(route().split('/')[1]);$('.mainphoto img').src=photo(p.id,id);
     document.querySelectorAll('.thumbs button').forEach((b,i)=>b.setAttribute('aria-pressed',i===id));break;
   }
   case 'zoom':showPanel(title(get(id)),`<img class="zoomed" src="${photo(id,gallery)}" alt="${title(get(id))}">`,'cinema light');break;
   case 'cat':chosen=key;refreshShop();break;
   case 'reset':chosen=group='all';term='';sortBy='default';main.innerHTML=shop();refreshShop();break;
   case 'print':window.print();break;
   case 'repeat':{
     const order=orders.find(o=>o.ref===key);
     for(const l of order.lines)cart[l.id]=Math.min(999,(cart[l.id]||0)+l.qty);
     save('cart',cart);header();openCart(t('أُضيفت المنتجات إلى سلتك','Items added to your cart'));break
   }
   case 'model':$('#model').selectedIndex=id;selectModel(id);break;
 }
}
function selectModel(i){document.querySelectorAll('.devices button').forEach((b,j)=>b.setAttribute('aria-pressed',j===i))}
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.id==='quickQ')$('#suggestions').innerHTML=quickMatches(el.value.trim());
 if(el.id==='catalogQ'){term=el.value;refreshShop()}
});
document.addEventListener('change',e=>{
 const el=e.target;
 if(el.id==='brand'){group=el.value;refreshShop()}
 if(el.id==='sort'){sortBy=el.value;refreshShop()}
 if(el.id==='model')selectModel(el.selectedIndex);
 if(el.matches('[data-qty]')){
   const id=Number(el.dataset.qty);
   if(!id){ units=Math.max(1,Math.min(999,parseInt(toDigits(el.value),10)||1));el.value=units;
     el.previousElementSibling.disabled=units<=1;el.nextElementSibling.disabled=units>=999;
   }else changeQty(id,el.value);
 }
});
document.addEventListener('submit',e=>{
 e.preventDefault();
 const form=e.target;
 if(form.id==='qform'){navigate('#shop?q='+encodeURIComponent($('#quickQ').value.trim()));return}
 const data=Object.fromEntries(new FormData(form));
 for(const input of form.querySelectorAll('[required]')){
   if(!input.value.trim()){
     input.value='';input.reportValidity();return;
   }
 }
 const ref='FMC-'+Date.now().toString(36).slice(-7).toUpperCase(),date=new Date().toLocaleDateString('en-GB');
 if(['quote','checkout'].includes(form.id)&&count()){
   const order={ref,date,quote:form.id==='quote',lines:safeLines()};
   lastOrder={...data,ref};orders=[order,...orders].slice(0,30);save('orders',orders);
   if(!order.quote){cart={};save('cart',cart)}
   navigate('#receipt/'+ref)
 }else if(['service-form','contact'].includes(form.id)){
   tickets=[{ref,date,type:form.id==='service-form'?'maintenance':'contact',model:data.model},...tickets].slice(0,30);save('tickets',tickets);form.reset();selectModel(0);
   showPanel(t('تم حفظ الطلب التجريبي','Sample request saved'),`<div class="success"><bdi>${ref}</bdi><p>${t('حُفظ رقم الطلب في متصفحك فقط. لم تُرسل أي بيانات إلى الشركة.','The reference is saved in your browser only. No data was sent to the company.')}</p><a class="action" href="#orders">${t('عرض طلباتي','View my orders')}</a></div>`,'searchdialog')
 }
});
document.addEventListener('click',handleClick);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')toggleNav(false);
 if(e.key==='Enter'&&e.target.matches('[data-qty]'))e.target.blur();
 if(e.target.closest('.hero')&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();switchSlide(slide+(e.key===t('ArrowLeft','ArrowRight')?1:-1));$('.dots [aria-current=true]').focus({preventScroll:true})}
});
let start;
document.addEventListener('touchstart',e=>{start=e.target.closest('.hero')&&e.touches.length===1?e.touches[0]:null},{passive:true});
document.addEventListener('touchend',e=>{
 if(!start)return;
 const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;start=null;
 if(Math.abs(dx)>55&&Math.abs(dy)<Math.abs(dx)*.6)switchSlide(slide+((dx>0)!==en?1:-1))
},{passive:true});
panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closePanel()}});
panel.addEventListener('cancel',()=>closePanel());
if('scrollRestoration' in history)history.scrollRestoration='manual';
window.addEventListener('hashchange',()=>render());
render();

