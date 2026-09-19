import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { MapPin, Phone, Mail, Clock } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useToast } from "@/hooks/use-toast";

export default function Contact() {
  const { lang, t } = useI18n();
  const { toast } = useToast();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast({
      title: lang === 'ar' ? 'تم إرسال الرسالة' : 'Message Sent',
      description: lang === 'ar' ? 'سنتواصل معك في أقرب وقت ممكن.' : 'We will get back to you as soon as possible.',
    });
  };

  return (
    <div className="container mx-auto px-4 py-16 max-w-6xl">
      <div className="text-center mb-16">
        <h1 className="text-4xl font-bold mb-4 text-foreground">{t('nav.contact')}</h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
          {lang === 'ar'
            ? 'فريقنا المتخصص مستعد لمساعدتك في الاستفسارات والدعم الفني وطلبات المنتجات.'
            : 'Our dedicated team is ready to assist you with inquiries, technical support, and product orders.'}
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-8">
        <div className="md:col-span-1 space-y-6">
          <Card>
            <CardContent className="p-6 flex items-start gap-4">
              <Phone className="w-6 h-6 text-primary mt-1 shrink-0" />
              <div>
                <h3 className="font-semibold mb-1">{lang === 'ar' ? 'الهاتف وواتساب' : 'Phone & WhatsApp'}</h3>
                <p className="text-muted-foreground text-sm" dir="ltr">+966 50 000 0000</p>
                <p className="text-muted-foreground text-sm" dir="ltr">+966 11 000 0000</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 flex items-start gap-4">
              <Mail className="w-6 h-6 text-primary mt-1 shrink-0" />
              <div>
                <h3 className="font-semibold mb-1">{lang === 'ar' ? 'البريد الإلكتروني' : 'Email'}</h3>
                <p className="text-muted-foreground text-sm">info@futuremed.sa</p>
                <p className="text-muted-foreground text-sm">sales@futuremed.sa</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 flex items-start gap-4">
              <MapPin className="w-6 h-6 text-primary mt-1 shrink-0" />
              <div>
                <h3 className="font-semibold mb-1">{lang === 'ar' ? 'المقر الرئيسي' : 'Headquarters'}</h3>
                <p className="text-muted-foreground text-sm">
                  {lang === 'ar' ? 'حي العليا' : 'Al Olaya District'}<br />
                  {lang === 'ar' ? 'الرياض، 12211' : 'Riyadh, 12211'}<br />
                  {lang === 'ar' ? 'المملكة العربية السعودية' : 'Kingdom of Saudi Arabia'}
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 flex items-start gap-4">
              <Clock className="w-6 h-6 text-primary mt-1 shrink-0" />
              <div>
                <h3 className="font-semibold mb-1">{lang === 'ar' ? 'ساعات العمل' : 'Business Hours'}</h3>
                <p className="text-muted-foreground text-sm">
                  {lang === 'ar' ? 'الأحد - الخميس' : 'Sunday - Thursday'}<br />
                  {lang === 'ar' ? '8:00 صباحاً - 5:00 مساءً' : '8:00 AM - 5:00 PM AST'}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="md:col-span-2">
          <Card>
            <CardContent className="p-8">
              <h2 className="text-2xl font-bold mb-6">{lang === 'ar' ? 'أرسل لنا رسالة' : 'Send us a message'}</h2>
              <form className="space-y-6" onSubmit={handleSubmit}>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">{lang === 'ar' ? 'الاسم الكامل' : 'Full Name'}</Label>
                    <Input id="name" placeholder={lang === 'ar' ? 'أدخل اسمك الكامل' : 'Enter your full name'} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">{lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address'}</Label>
                    <Input id="email" type="email" placeholder={lang === 'ar' ? 'أدخل بريدك الإلكتروني' : 'Enter your email address'} required dir="ltr" className={lang === 'ar' ? 'text-end' : ''} />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="phone">{lang === 'ar' ? 'رقم الهاتف' : 'Phone Number'}</Label>
                    <Input id="phone" type="tel" placeholder={lang === 'ar' ? 'أدخل رقم الهاتف' : 'Enter your phone number'} required dir="ltr" className={lang === 'ar' ? 'text-end' : ''} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="company">{lang === 'ar' ? 'الشركة / العيادة (اختياري)' : 'Company / Clinic (Optional)'}</Label>
                    <Input id="company" placeholder={lang === 'ar' ? 'أدخل اسم الشركة' : 'Enter your company name'} />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="subject">{lang === 'ar' ? 'الموضوع' : 'Subject'}</Label>
                  <Input id="subject" placeholder={lang === 'ar' ? 'بخصوص ماذا تتواصل معنا؟' : 'What is this regarding?'} required />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="message">{lang === 'ar' ? 'الرسالة' : 'Message'}</Label>
                  <Textarea
                    id="message"
                    placeholder={lang === 'ar' ? 'كيف يمكننا مساعدتك؟' : 'How can we help you?'}
                    className="min-h-[150px]"
                    required
                  />
                </div>

                <Button type="submit" size="lg" className="w-full sm:w-auto">
                  {lang === 'ar' ? 'إرسال الرسالة' : 'Send Message'}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}