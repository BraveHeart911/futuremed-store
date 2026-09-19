import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';

type Language = 'ar' | 'en';

type Dictionary = Record<string, string>;

export const translations: Record<Language, Dictionary> = {
  en: {
    // Navigation
    'nav.home': 'Home',
    'nav.shop': 'Shop',
    'nav.about': 'About Us',
    'nav.contact': 'Contact',
    'nav.quote': 'Quote',
    
    // Admin Navigation
    'admin.dashboard': 'Dashboard',
    'admin.products': 'Products',
    'admin.orders': 'Orders',
    'admin.offers': 'Offers',
    'admin.tasks': 'Tasks',
    'admin.quotes': 'Quotes',
    'admin.exit': 'Exit Admin',
    
    // Hero
    'hero.title': 'Medical Equipment & Supplies',
    'hero.subtitle': 'Future Med Company provides medical equipment and supplies for clinics and healthcare professionals, with a focus on aesthetic laser consumables, spare parts, handpieces, accessories, and cooling systems.',
    'hero.cta.shop': 'Shop Now',
    
    // Shop & Details
    'shop.title': 'Our Products',
    'shop.categories': 'Categories',
    'shop.all': 'All Products',
    'product.price': 'Price',
    'product.add_to_cart': 'Add to Cart',
    'product.buy_now': 'Buy Now',
    'product.quantity': 'Quantity',
    'product.out_of_stock': 'Out of Stock',
    'product.features': 'Features',
    'product.description': 'Description',

    // Cart
    'cart.title': 'Shopping Cart',
    'cart.empty': 'Your cart is empty',
    'cart.checkout': 'Proceed to Checkout',
    'cart.subtotal': 'Subtotal',
    'cart.total': 'Total',
    
    // Checkout
    'checkout.title': 'Checkout',
    'checkout.details': 'Billing Details',
    'checkout.name': 'Full Name',
    'checkout.email': 'Email Address',
    'checkout.phone': 'Phone Number',
    'checkout.address': 'Shipping Address',
    'checkout.notes': 'Order Notes (Optional)',
    'checkout.payment_notice': 'Online payment UNAVAILABLE. Your order will be placed as pending, and our team will contact you for payment verification.',
    'checkout.submit': 'Place Order',
    'checkout.pending_disclaimer': 'By placing this order, you are submitting an unpaid request.',

    // Orders & Confirmation
    'order.confirmation': 'Order Confirmation',
    'order.pending': 'Pending',
    'order.unpaid': 'Unpaid',
    'order.status': 'Status',
    'order.request_invoice': 'Request Proforma Invoice',
    'order.download_invoice': 'Download Invoice',
    'order.number': 'Order Number',
    'order.date': 'Date',

    // Generic
    'common.save': 'Save',
    'common.cancel': 'Cancel',
    'common.edit': 'Edit',
    'common.delete': 'Delete',
    'common.create': 'Create',
    'common.search': 'Search...',
    'common.loading': 'Loading...',
    'common.error': 'An error occurred',
  },
  ar: {
    // Navigation
    'nav.home': 'الرئيسية',
    'nav.shop': 'المتجر',
    'nav.about': 'من نحن',
    'nav.contact': 'اتصل بنا',
    'nav.quote': 'طلب تسعيرة',
    
    // Admin Navigation
    'admin.dashboard': 'لوحة القيادة',
    'admin.products': 'المنتجات',
    'admin.orders': 'الطلبات',
    'admin.offers': 'العروض',
    'admin.tasks': 'المهام',
    'admin.quotes': 'التسعيرات',
    'admin.exit': 'الخروج من الإدارة',

    // Hero
    'hero.title': 'أجهزة ومستلزمات طبية',
    'hero.subtitle': 'توفّر شركة فيوتشر ميد (Future Med Company) الأجهزة والمستلزمات الطبية للعيادات والمتخصصين في الرعاية الصحية، مع التركيز على مستهلكات أجهزة الليزر التجميلي وقطع الغيار والقبضات والملحقات وأنظمة التبريد.',
    'hero.cta.shop': 'تسوق الآن',
    
    // Shop & Details
    'shop.title': 'منتجاتنا',
    'shop.categories': 'الفئات',
    'shop.all': 'كل المنتجات',
    'product.price': 'السعر',
    'product.add_to_cart': 'أضف إلى السلة',
    'product.buy_now': 'اشتري الآن',
    'product.quantity': 'الكمية',
    'product.out_of_stock': 'نفذت الكمية',
    'product.features': 'الميزات',
    'product.description': 'الوصف',

    // Cart
    'cart.title': 'سلة التسوق',
    'cart.empty': 'سلة التسوق فارغة',
    'cart.checkout': 'التقدم للدفع',
    'cart.subtotal': 'المجموع الفرعي',
    'cart.total': 'المجموع الإجمالي',

    // Checkout
    'checkout.title': 'الدفع',
    'checkout.details': 'تفاصيل الفاتورة',
    'checkout.name': 'الاسم الكامل',
    'checkout.email': 'البريد الإلكتروني',
    'checkout.phone': 'رقم الهاتف',
    'checkout.address': 'عنوان الشحن',
    'checkout.notes': 'ملاحظات الطلب (اختياري)',
    'checkout.payment_notice': 'الدفع عبر الإنترنت غير متاح حاليًا. سيتم تقديم طلبك كطلب قيد الانتظار، وسيتواصل فريقنا معك للتحقق من الدفع.',
    'checkout.submit': 'تأكيد الطلب',
    'checkout.pending_disclaimer': 'بتقديم هذا الطلب، أنت تقدم طلبًا غير مدفوع.',

    // Orders & Confirmation
    'order.confirmation': 'تأكيد الطلب',
    'order.pending': 'قيد الانتظار',
    'order.unpaid': 'غير مدفوع',
    'order.status': 'الحالة',
    'order.request_invoice': 'طلب فاتورة مبدئية',
    'order.download_invoice': 'تحميل الفاتورة',
    'order.number': 'رقم الطلب',
    'order.date': 'التاريخ',

    // Generic
    'common.save': 'حفظ',
    'common.cancel': 'إلغاء',
    'common.edit': 'تعديل',
    'common.delete': 'حذف',
    'common.create': 'إنشاء',
    'common.search': 'بحث...',
    'common.loading': 'جاري التحميل...',
    'common.error': 'حدث خطأ',
  }
};

type I18nContextType = {
  lang: Language;
  dir: 'rtl' | 'ltr';
  setLang: (lang: Language) => void;
  t: (key: keyof typeof translations['en'], params?: Record<string, string | number>) => string;
};

const I18nContext = createContext<I18nContextType | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>('ar');

  useEffect(() => {
    const saved = localStorage.getItem('fmc_lang') as Language;
    if (saved && (saved === 'ar' || saved === 'en')) {
      setLangState(saved);
    } else {
      setLangState('ar'); // Default to Arabic
    }
  }, []);

  const setLang = (newLang: Language) => {
    setLangState(newLang);
    localStorage.setItem('fmc_lang', newLang);
  };

  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const t = useMemo(() => {
    return (key: keyof typeof translations['en'], params?: Record<string, string | number>) => {
      let str = translations[lang][key] || translations['en'][key] || key;
      if (params) {
        Object.entries(params).forEach(([k, v]) => {
          str = str.replace(new RegExp(`{${k}}`, 'g'), String(v));
        });
      }
      return str;
    };
  }, [lang]);

  return (
    <I18nContext.Provider value={{ lang, dir, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used within an I18nProvider');
  return ctx;
}
