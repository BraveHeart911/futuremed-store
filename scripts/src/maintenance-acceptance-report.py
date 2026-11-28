"""Build a self-contained evidence report from the completed isolated acceptance run."""
from pathlib import Path
from PIL import Image
from io import BytesIO
import base64
import html
import json
import zipfile

root = Path("generated-artifacts/strict-maintenance-video")
maintenance = json.loads((root / "browser/report.json").read_text())
hero = json.loads((root / "browser/hero-report.json").read_text())
integrity = json.loads((root / "data-integrity-report.json").read_text())
video = json.loads((root / "video-verification.json").read_text())
migration_path = root / "maintenance-migration-verification.json"
migration = json.loads(migration_path.read_text()) if migration_path.exists() else None
maintenance_status = (
    "<strong>فُعّل حفظ طلبات Development بعد موافقة المالك الصريحة.</strong> "
    "طُبّق تحديث الصيانة فقط؛ أعاد API القيمة submissionEnabled=true، وتطابقت بصمات الجداول المحمية قبل التطبيق وبعده."
    if migration else
    "<strong>حفظ طلبات Development معطّل حاليًا</strong> حتى يوافق المالك على تحديث جداول الصيانة. لم تُطبّق أي هجرة على قاعدة Development."
)
esc = lambda s: html.escape(str(s))

def figure(path, title):
    p = root / path
    if not p.exists():
        return ""
    image = Image.open(p).convert("RGB")
    image.thumbnail((1440, 1800))
    b = BytesIO()
    image.save(b, "JPEG", quality=82, optimize=True)
    data = base64.b64encode(b.getvalue()).decode()
    return f'<figure><figcaption>{esc(title)}</figcaption><img alt="{esc(title)}" src="data:image/jpeg;base64,{data}" loading="lazy"></figure>'

rows = "".join(f'<tr><td>{esc(k)}</td><td>{v["before_count"]}</td><td>{v["after_count"]}</td><td class="pass">{"PASS" if v["whole_row_hash_unchanged"] else "FAIL"}</td></tr>'
    for k, v in integrity["protected_tables"].items())
checks = "".join(f'<tr><td dir="auto">{esc(s["check"])}</td><td class="pass">{esc(s["result"])}</td></tr>'
    for s in maintenance["steps"])
hero_checks = "".join(f'<tr><td>{esc(k)}</td><td class="{"pass" if v == "PASS" else "warn"}">{esc(v)}</td></tr>'
    for k, v in hero["verdicts"].items())

pictures = [
    ("maintenance-development-enabled.jpg", "معاينة Development بعد تطبيق تحديث الصيانة المعتمد؛ اختيار الشركة والطراز قبل ظهور النموذج"),
    ("development-hero-desktop.jpg", "معاينة Development الفعلية — التخطيط المعتمد لم يتغير، والعبوة ذات الغطاء الأحمر مضافة"),
    ("browser/01c-candela-gentlelase-selected.png", "CANDELA — اختيار الشركة والطراز؛ بيئة الاختبار المعزولة"),
    ("browser/01d-switch-brand-clears-model.png", "LUTRONIC — تغيير الشركة يلغي اختيار الطراز السابق"),
    ("browser/03b-two-photos-thumbnails.png", "وصف العطل ومعاينات المرفقات — قبل تصحيح CSS البسيط لعرض الصورة دون قص"),
    ("browser/05-phone-390-en-form-with-attachments.png", "هاتف — الإنجليزية، بيانات العطل والمرفقات"),
    ("browser/06-ipad-768-ar-form-with-photo.png", "iPad — العربية والمرفقات"),
    ("browser/04d-status-updated-persisted-after-reload.png", "إدارة الطلبات المعزولة — الصور والحالة محفوظة بعد إعادة التحميل"),
    ("browser/hero-phone-390-ar-viewport.png", "الفيديو على الهاتف — العربية والإطار الكامل"),
    ("browser/hero-ipad-768-en-viewport.png", "الفيديو على iPad — الإنجليزية والإطار الكامل"),
    ("browser/hero-cycle-t5_6.png", "غير مكتمل: الفني ما زال ظاهرًا في مشهد GentleLase Pro"),
    ("browser/hero-cycle-t12.png", "غير مكتمل: الفني ما زال ظاهرًا في مشهد Spectra XT"),
    ("video-contact-sheet.jpg", "صور متتابعة من الفيديو النهائي الجزئي — 15.125 ثانية"),
]
gallery = "".join(figure(p, title) for p, title in pictures)
preview = "https://1954caea-b2a2-437f-929b-2ae8fb85106b-00-2hwe2vskav9cb.worf.replit.dev"
document = f"""<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Futuremed — تقرير الصيانة والفيديو</title>
<style>
*{{box-sizing:border-box}}body{{margin:0;background:#f6f7f3;color:#17251b;font:16px/1.8 system-ui,sans-serif}}
main{{max-width:1120px;margin:auto;padding:24px}}header{{background:#17291d;color:white;padding:32px;border-radius:16px}}
h1{{font-size:30px;line-height:1.5;margin:0 0 12px}}h2{{margin-top:36px}}h3{{margin-bottom:8px}}
.box,figure{{background:white;border:1px solid #dce4d9;border-radius:12px;padding:20px;margin:16px 0}}
.warning{{background:#fff5dd;border:1px solid #e2bd5d}}.pass{{color:#176032;font-weight:700}}.warn{{color:#90520a;font-weight:700}}
table{{width:100%;border-collapse:collapse;font-size:14px}}td,th{{padding:10px;border-bottom:1px solid #dce4d9;text-align:start;vertical-align:top;overflow-wrap:anywhere}}
.scroll{{overflow:auto}}figure img{{display:block;max-width:100%;height:auto;margin:auto}}figcaption{{font-weight:700;margin-bottom:12px}}
code{{overflow-wrap:anywhere}}a{{color:#185f35}}.muted{{color:#536454}}details{{margin:16px 0}}pre{{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}}
@media(max-width:600px){{main{{padding:12px}}header,.box,figure{{padding:14px}}h1{{font-size:23px}}td,th{{padding:7px}}}}
</style><main><header><h1>Futuremed — تقرير تحديث الصيانة والفيديو</h1>
<p>Development فقط · 28 نوفمبر 2026 · تنفيذ جزئي مع اختبارات فعلية وحدود موضّحة</p></header>
<section class="box warning"><h2 style="margin-top:0">الحالة الحالية — ليست موافقة قبول نهائية</h2>
<ul><li>نموذج الصيانة الجديد وشعارا الشركتين والموديلات التسعة جاهزة؛ نجح الحفظ وإدارة الصور في قاعدة معزولة.</li>
<li>{maintenance_status}</li>
<li>الفيديو جزئي: حُذف مشهد العلاج وأضيفت صورة العبوة الأصلية. <strong>إزالة الفنيين غير منجزة</strong> في مشهدي الصيانة.</li></ul></section>
<h2>ما تم تنفيذه</h2><div class="box"><ul>
<li>الشركة ثم الموديل ثم وصف العطل، مع إبقاء الشركة والطراز ظاهرين في النموذج. استُخدم الشعاران المرفقان دون توليد أو استبدال.</li>
<li>الأسماء التسعة كما طُلبت، بما فيها الاسم المؤكَّد <bdi>GentleMAX Pro Pluse</bdi>. بقيت Clarity II ظاهرة وقادمة قريبًا ومعطلة في الواجهة والخادم.</li>
<li>الاسم والجوال فقط للتواصل؛ لا بريد أو OTP أو تسجيل حساب. الوصف أو الصور أو كلاهما مقبول.</li>
<li>حتى 3 صور JPG/PNG/WebP؛ 4 MiB للصورة و8 MiB إجمالًا. اختيار ملف، زر كاميرا، معاينة، إزالة واستبدال.</li>
<li>تخزين الصور الخاصة في PostgreSQL دون خدمة مدفوعة، مع مسار قراءة للمشرفين فقط وعدم التخزين المؤقت. أُثبت الحفظ بملفات متطابقة البصمات في الاختبار المعزول.</li>
<li>النموذج يعرض النجاح بعد تأكيد الخادم ورقم الطلب فقط، ويحتفظ بالمدخلات والمرفقات عند الفشل.</li>
<li>إدارة الطلبات تعرض الشركة والطراز والاسم والجوال والوصف والصور والتاريخ والحالة، مع استمرار الحالة بعد إعادة التحميل.</li>
<li>الفيديو: 1920×1080، 24 إطارًا/ثانية، 363 إطارًا، 15.125 ثانية، دون صوت؛ نسخة هاتف 1280×720 ونسخة WebM وملصق.</li>
<li>لم يُعدّل تخطيط الواجهة المعتمد أو المتجر أو معرض المنتجات أو GLB أو القيم التجارية.</li></ul></div>
<h2>الاختبارات والنتائج</h2><div class="box">
<p><strong class="pass">PASS</strong> فحص الأنواع للمشروع كاملًا · <strong class="pass">45/45</strong> اختبار وحدة · <strong class="pass">32/32</strong> اختبار تكامل معزول.</p>
<p>المتصفح: العربية والإنجليزية بعروض 320 و390 و768 و1024 و1410. لم يظهر تمرير أفقي، وعناصر نموذج الصيانة بارتفاع 44px أو أكثر.</p>
<p>حُفظت 3 طلبات و3 صور في قاعدة الاختبار فقط، وبقي عدد الطلبات التجارية صفرًا. لم تستخدم اختبارات الكتابة حسابات المالك أو بياناته.</p>
<div class="scroll"><table><thead><tr><th>اختبارات المتصفح الفعلية للصيانة</th><th>النتيجة</th></tr></thead><tbody>{checks}</tbody></table></div>
<h3>الفيديو — اختبارات المتصفح الفعلية</h3><div class="scroll"><table><tbody>{hero_checks}</tbody></table></div>
<p class="muted">الدورة كاملة شُغلت في المتصفح، واختُبر الإيقاف والاستئناف والتوقف خارج الشاشة وصورة تقليل الحركة. حد الحلقة قطع صريح، وليس انتقالًا بصريًا سلسًا.</p></div>
<h2>ما لم يُنجز وحدود التحقق</h2><div class="box warning"><ul>
<li><strong>BLOCKED:</strong> لا تزال الشخصيات البشرية في مشهدي الصيانة. مرجع GentleLase المرفق من زاوية مختلفة ومنخفض الدقة، ولا يُظهر أجزاء الجهاز التي يحجبها الفني في لقطة الورشة المفتوحة. لا تتوفر لقطة ورشة نظيفة، ولم تُخترع أجزاء مخفية أو أجهزة بديلة.</li>
<li>صورة العبوة الأصلية ذات الغطاء الأحمر استُخدمت في نسخة مشتقة فقط؛ لم تُعدّل صورة المنتج الأصلية. بُقيت جميع المنتجات الأخرى كما هي؛ تطابقت 121 لقطة دون فقد في المنطقة الأصلية التي تحتويها.</li>
<li>لم تُعتمد مطابقة هوية الأجهزة الأصلية اعتمادًا مستقلًا. لم تُغيَّر لقطتا الأجهزة: تطابقت إطاراتهما الـ121 مع مدخلاتهما الأصلية.</li>
<li>الكاميرا المادية لهاتف حقيقي لم تُختبر. فُحص فتح اختيار الملف وخصائص الالتقاط وإرفاق صورة عبر مسار الكاميرا.</li>
<li>WebM فُحص بنيويًا؛ المتصفح استخدم نسخ MP4 في هذه الجولة.</li>
<li>عُدّلت معاينة الصور بعد اختبار المتصفح من قص مربع إلى object-contain؛ تعديل CSS راجعه الكود دون إعادة جولة المتصفح. رابط Home صغير نسبيًا ولم يُغيّر ضمن هذا النطاق.</li></ul></div>
<h2>تقرير سلامة البيانات</h2><div class="box">
<p><strong>خط الأساس الفعلي قبل التعديل:</strong> 13 منتجًا (12 منشورًا و1 مسودة)، 6 فئات، 67 صورة، 9 متغيرات، 22 ربطًا، حسابا Super Admin، وصفر طلبات تجارية. هذه ليست أعداد السياق القديم 15/69/24؛ وُجدت الحالة الحالية قبل بدء التعديل وحُفظت كما هي.</p>
<div class="scroll"><table><thead><tr><th>الجدول</th><th>قبل</th><th>بعد</th><th>تطابق بصمة الصفوف كاملة</th></tr></thead><tbody>{rows}</tbody></table></div>
<p>تطابقت 32 من 35 بصمة جدول. تغيّرت جداول التشغيل فقط: الجلسات (176 سجلًا في الحالتين)، التحليلات (198 إلى 202 وقت القياس)، والتدقيق (6519 إلى 6533). لم يُدَّعَ أن قاعدة البيانات كلها لم تتغير رغم نشاط التشغيل.</p>
<p>أُنشئ فرع محلي <code dir="ltr">claude/strict-maintenance-video-20261128</code> ومرجع رجوع <code dir="ltr">rollback/pre-strict-maintenance-video-20261128</code>. تطابق مرجع الرجوع مع الكود السابق للتعديل، واستُعيدت نسخة قاعدة البيانات في خادم مؤقت وتطابقت بصمات جميع الجداول.</p>
<p>بصمة SHA-256 للفيديو الأصلي:<br><code dir="ltr">35381744c3ddc9d14ee67dcd5480486670fc62f422618d306a035b6fb8413fa0</code></p>
<p>بقي الأصل وجميع نسخ التسليم السابقة وصورة العبوة الأصلية متطابقة البصمات. النسخ الجديدة مشتقة ومنفصلة. لم يحدث نشر أو دفع إلى GitHub أو دمج في main أو وصول إلى Production أو نشر منتجات أو إنشاء طلب تجاري حقيقي أو تفعيل دفع/OTP/ERP/إحالات.</p></div>
<h2>تحديث قاعدة الصيانة — {"طُبّق بعد الموافقة" if migration else "ينتظر الموافقة"}</h2><div class="box">
<p>إضافة الشركة والطراز، جعل حقلي البريد التاريخي والوصف قابلين لعدم الإدخال، وإنشاء جدول خاص لمرفقات الصيانة. تُحفظ بيانات البريد التاريخية إن وُجدت دون طلبها أو إعادتها في التدفق الجديد. لا حذف أو تعديل لمنتجات أو أسعار أو حسابات أو طلبات تجارية.</p>
<p>{"اختُبر التحديث أولًا في قاعدة معزولة، ثم وافق المالك على تطبيقه في Development. أضيف الحقلان وجدول الصور الخاص وأُلغيت إلزامية البريد والوصف. نجح تفعيل الحفظ وتطابقت بصمات 11 جدولًا محميًا قبل التطبيق وبعده. بقيت طلبات الصيانة والصور والطلبات التجارية صفرًا؛ لم يُنشأ طلب حقيقي لاختبار الحفظ." if migration else "اختُبر التحديث في قاعدة مؤقتة فقط. يتوقف API بأمان عند عدم وجوده؛ لذلك يظهر التنبيه ويظل الإرسال معطّلًا في Development حاليًا."}</p></div>
<h2>معاينة Development</h2><div class="box"><a href="{preview}/maintenance">فتح نموذج الصيانة</a> · <a href="{preview}/">فتح الواجهة والفيديو الجزئي</a></div>
<h2>الأدلة المصورة</h2>{gallery}
<details><summary>بصمات ملفات الفيديو الأصلية والنسخ المشتقة</summary><pre dir="ltr">{esc(json.dumps(video,indent=2))}</pre></details>
<p class="muted">هذا التقرير ذاتي المحتوى. الصور مصغرة للعرض؛ الحزمة المصاحبة تتضمن أدلة المتصفح والتقارير الخام دون بيانات اعتماد.</p>
</main></html>"""
(root / "acceptance-report.html").write_text(document)
archive = root / "Futuremed_Maintenance_Video_Evidence.zip"
with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for name in ["acceptance-report.html", "data-integrity-report.json", "video-verification.json", "maintenance-scene-verification.json", "video-contact-sheet.jpg"]:
        z.write(root / name, name)
    if migration:
        z.write(migration_path, migration_path.name)
        z.write(root / "maintenance-development-enabled.jpg", "maintenance-development-enabled.jpg")
    for p in sorted((root / "browser").glob("*")):
        if p.is_file() and p.suffix in [".png", ".jpg", ".json"]:
            z.write(p, "browser/" + p.name)
print(f"Report: {(root / 'acceptance-report.html').stat().st_size} bytes")
print(f"Evidence: {archive.stat().st_size} bytes")
