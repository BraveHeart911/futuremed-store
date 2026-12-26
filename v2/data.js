// Catalog values from the supplied storefront demo. All prices are sample amounts before tax, in SAR.
const sourceItems = [
 [
  1,
  380,
  4,
  "نظارات NOIR FitOver البيضاء – لإزالة الشعر – 755/1064 نانومتر",
  "NOIR FitOver White Goggles – Hair Removal – 755/1064 nm"
 ],
 [
  2,
  420,
  7,
  "نظارات NOIR ShieldFit – لإزالة الشعر – 755/1064 نانومتر",
  "NOIR ShieldFit Goggles – Hair Removal – 755/1064 nm"
 ],
 [
  3,
  380,
  4,
  "نظارات NOIR FitOver السوداء – لإزالة الشعر – 755/1064 نانومتر",
  "NOIR FitOver Black Goggles – Hair Removal – 755/1064 nm"
 ],
 [
  4,
  1450,
  4,
  "حامل النافذة – Gentle Pro",
  "Window Holder – Gentle Pro"
 ],
 [
  5,
  690,
  4,
  "عبوات غاز التبريد Cryogen من Candela – 1000 غرام",
  "Candela Cryogen Coolant Canisters – 1000 gm"
 ],
 [
  6,
  520,
  5,
  "مقياس المسافة Candela – 15 مم",
  "Candela Distance Gauge – 15 mm"
 ],
 [
  7,
  520,
  6,
  "مقياس المسافة Candela – 20 مم",
  "Candela Distance Gauge – 20 mm"
 ],
 [
  8,
  520,
  5,
  "مقياس المسافة Candela – 22 مم",
  "Candela Distance Gauge – 22 mm"
 ],
 [
  9,
  520,
  15,
  "مقياس المسافة Candela – 24 مم",
  "Candela Distance Gauge – 24 mm"
 ],
 [
  10,
  520,
  6,
  "مقياس المسافة Candela – 26 مم",
  "Candela Distance Gauge – 26 mm"
 ],
 [
  11,
  640,
  5,
  "عبوات غاز التبريد Cryogen لجهاز Clarity II – 780 غرام",
  "Clarity II Cryogen Coolant Canisters – 780 gm"
 ],
 [
  12,
  890,
  1,
  "فلتر DI مزدوج – سلسلة Candela Pro",
  "Dual DI Filter – Candela Pro Series"
 ],
 [
  13,
  2350,
  1,
  "نوافذ سافاير 755/1064 نانومتر – سلسلة Candela Pro",
  "755/1064 nm Sapphire Windows – Candela Pro Series"
 ],
 [
  14,
  260,
  1,
  "غطاء قبضة Candela بنظام DCD – GentleMax وLase وYAG Pro",
  "Candela Handpiece Cover DCD – GentleMax, Lase & YAG Pro"
 ],
 [
  15,
  710,
  1,
  "عبوات غاز التبريد iDCD Cryogen – 1000 غرام",
  "iDCD Cryogen Coolant Canisters – 1000 gm"
 ]
];
const categories = [
  ['gas','غاز التبريد','Cryogen gas','cryogen-cooling.webp'],
  ['gauges','مقاييس المسافة','Distance gauges','distance-gauges.webp'],
  ['eyewear','نظارات الحماية','Safety eyewear','laser-safety-eyewear.webp'],
  ['optics','النوافذ والحوامل','Windows & holders','window-holder.webp'],
  ['covers','أغطية القبضات','Handpiece covers','handpiece-accessories.webp'],
  ['filters','فلاتر المياه','Water filters','12-0.png']
];
const labels = {
  5:['gas','Candela','غاز تبريد كانديلا','Candela cryogen','1000 جم','1000 g','كانديلا كاندلا كانديلا كرايوجين غاز كندلا جرام'],
  11:['gas','Lutronic','غاز تبريد كلاريتي II','Clarity II cryogen','780 جم','780 g','كلاريتي 2 كلاريتي تو كلاريتي٢ ليوترونيك لوترونيك لوتـرونيك كرايوجين جرام'],
  15:['gas','iDCD','غاز تبريد iDCD','iDCD cryogen','1000 جم','1000 g','كرايوجين جرام'],
  1:['eyewear','NOIR','نظارة FitOver بيضاء','White FitOver goggles','755 / 1064 نانومتر','755 / 1064 nm','نظارات نوير ابيض فيت اوفر White'],
  2:['eyewear','NOIR','نظارة ShieldFit','ShieldFit goggles','755 / 1064 نانومتر','755 / 1064 nm','نظارات نوير شيلد فيت'],
  3:['eyewear','NOIR','نظارة FitOver سوداء','Black FitOver goggles','755 / 1064 نانومتر','755 / 1064 nm','نظارات نوير اسود فيت اوفر Black'],
  4:['optics','Gentle Pro','حامل النافذة','Window holder','Gentle Pro','Gentle Pro','حامل نافذة جنتل برو ويندو هولدر'],
  13:['optics','Candela Pro','نوافذ سافاير','Sapphire windows','755 / 1064 نانومتر','755 / 1064 nm','نافذة عدسات سفاير كانديلا'],
  14:['covers','Candela','غطاء قبضة DCD','DCD handpiece cover','GentleMax · Lase · YAG Pro','GentleMax · Lase · YAG Pro','هاندبيس كانديلا جنتل'],
  12:['filters','Candela Pro','فلتر مياه DI مزدوج','Dual DI water filter','سلسلة كانديلا برو','Candela Pro Series','ماء كانديلا فلتر'],
};
[15,20,22,24,26].forEach((mm,i)=>labels[6+i]=['gauges','Candela','مقياس مسافة كانديلا','Candela distance gauge',mm+' مم',mm+' mm','كانديلا كاندلا كندلا مقياس قياس مسافه '+mm+'mm '+mm+'مم']);
function photo(id,i=0){return 'media/'+id+'-'+i+(id>11?'.png':'.webp')}
const all = [5,11,15,7,2,4,1,9,12,3,8,14,13,6,10].map(id=>{
  const [,base,images,ar,en]=sourceItems.find(p=>p[0]===id);
  const [category,brand,titleAr,titleEn,specAr,specEn,aliases]=labels[id];
  return {id,base,gross:Math.round(base*115),images,ar,en,category,brand,titleAr,titleEn,specAr,specEn,aliases}
});
const get=id=>all.find(p=>p.id===Number(id));
const shapes={
 bag:'<path d="M4.2 7.5h15.6L21 20a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',
 cart:'<path d="M2 3h3l2.5 12a1.5 1.5 0 0 0 1.5 1h9a1.6 1.6 0 0 0 1.5-1L22 7H6"/><circle cx="9" cy="20" r="1.25"/><circle cx="18" cy="20" r="1.25"/>',
 heart:'<path d="M20.5 5.6A5.7 5.7 0 0 0 12 6a5.7 5.7 0 0 0-8.5-.4C1.3 8 1.5 11.3 4 14l8 7 8-7c2.5-2.7 2.7-6 .5-8.4Z"/>',
 search:'<circle cx="10.8" cy="10.8" r="7.7"/><path d="m17 17 4.5 4.5"/>',
 globe:'<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12h19M12 2.5c-5.3 4.7-5.3 14.3 0 19 5.3-4.7 5.3-14.3 0-19Z"/>',
 person:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
 down:'<path d="m6 9 6 6 6-6"/>',left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
 close:'<path d="m5 5 14 14M5 19 19 5"/>',plus:'<path d="M5 12h14M12 5v14"/>',minus:'<path d="M5 12h14"/>',
 menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
 play:'<path d="m7 4.5 12 7.5-12 7.5Z" fill="currentColor"/>',
 snow:'<path d="M12 1v22M3 6.6l18 10.8M3 17.4 21 6.6M9 3l3 3 3-3M9 21l3-3 3 3M3.3 10.2l4.1-1.1L6.3 5M17.7 19l-1.1-4.1 4.1-1.1M6.3 19l1.1-4.1-4.1-1.1M17.7 5l-1.1 4.1 4.1 1.1"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
 check:'<path d="m4 12 5 5L20 6"/>',bin:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
 glasses:'<path d="M2 11l2-6h3m15 6-2-6h-3M2 11h8v3a4 4 0 0 1-8 0zM14 11h8v3a4 4 0 0 1-8 0zM10 13h4"/>',
 ruler:'<path d="m2 16 14-14 6 6-14 14zM6 12l2 2m2-6 3 3m1-7 2 2"/>',
 print:'<path d="M6 9V3h12v6M6 18H3V9h18v9h-3M6 15h12v6H6zM17 12h1"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 5V3H3v13h2"/>',
 package:'<path d="M12 2 2.5 7v10l9.5 5 9.5-5V7zM2.5 7l9.5 5 9.5-5M12 12v10M7 4.5l10 5"/>',
 tool:'<path d="M21 6a6 6 0 0 1-7.5 7.5L6 21a2.1 2.1 0 0 1-3-3l7.5-7.5A6 6 0 0 1 18 3l-4 4 3 3z"/>',
 zoom:'<circle cx="10" cy="10" r="7.5"/><path d="m16 16 5 5M7 10h6M10 7v6"/>',
 info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5M12 7.5v.3"/>',
 truck:'<path d="M5 18H2V5h13v13H9m6-10h4l3 5v5h-2m-4 0h-1"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>'
};
function icon(name,size=22){return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+shapes[name]+'</svg>'}

