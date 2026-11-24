import { Link } from "wouter";
import { ClipboardList, UserRound, Gift, Lock, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { useL } from "@/lib/l";

function StateCard({ icon: Icon, title, body, children, testId }: { icon: typeof Lock; title: string; body: string; children?: React.ReactNode; testId: string }) {
  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-10">
      <div className="rounded-3xl border bg-card p-6 sm:p-8 fm-rise" data-testid={testId}>
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><Icon className="h-6 w-6" /></span>
        <h2 className="font-display text-xl font-bold mt-5">{title}</h2>
        <p className="mt-2 text-muted-foreground leading-relaxed">{body}</p>
        {children && <div className="mt-6 flex flex-wrap gap-2">{children}</div>}
      </div>
    </div>
  );
}

const btn = "inline-flex h-11 items-center rounded-full px-5 text-sm font-semibold";

export function PublicTasks() {
  const L = useL();
  return (
    <div>
      <PageHeader eyebrow="TASKS" title={L("المهام التشغيلية", "Operational tasks")} lead={L("مهام الطلبات والمدفوعات والفواتير والمخزون والتوصيل يديرها فريق Futuremed داخليًا.", "Order, payment, invoice, inventory and delivery tasks are managed internally by the Futuremed team.")} />
      <StateCard icon={ClipboardList} testId="status-tasks-internal" title={L("هذه القائمة خاصة بالفريق", "This list is staff-only")} body={L("لا تُعرض بيانات المهام للعامة. إذا كنت من فريق العمل، سجّل الدخول إلى لوحة الإدارة. لمتابعة طلبك كعميل استخدم صفحة طلب الفاتورة أو تواصل معنا.", "Task data is never shown publicly. Staff can sign in to the admin panel. Customers can follow their order via the invoice page or contact us.")}>
        <Link href="/admin/tasks" className={`${btn} bg-primary text-primary-foreground`} data-testid="link-admin-login"><Lock className="h-4 w-4 me-2" />{L("دخول الإدارة", "Admin sign in")}</Link>
        <Link href="/invoice-request" className={`${btn} border`} data-testid="link-tasks-invoice">{L("طلب فاتورة", "Invoice request")}</Link>
      </StateCard>
    </div>
  );
}

export function Account() {
  const L = useL();
  return (
    <div>
      <PageHeader eyebrow="ACCOUNT" title={L("حسابي", "My account")} />
      <StateCard icon={UserRound} testId="status-account-setup" title={L("حسابات العملاء قيد الإعداد", "Customer accounts are being set up")} body={L("تسجيل حسابات العيادات يتطلب إعداد التحقق من الهوية أولًا، ولم يُفعّل بعد. يمكنك حاليًا الشراء كضيف ومتابعة طلباتك من هذا المتصفح.", "Clinic accounts require identity verification to be configured first, which is not enabled yet. For now you can order as a guest and follow orders from this browser.")}>
        <Link href="/shop" className={`${btn} bg-primary text-primary-foreground`} data-testid="link-account-shop">{L("تسوق كضيف", "Shop as guest")}</Link>
        <Link href="/invoice-request" className={`${btn} border`} data-testid="link-account-orders">{L("طلباتي على هذا الجهاز", "Orders on this device")}</Link>
      </StateCard>
    </div>
  );
}

export function Referrals() {
  const L = useL();
  return (
    <div>
      <PageHeader eyebrow="REFERRALS" title={L("برنامج الإحالات", "Referral programme")} />
      <StateCard icon={Gift} testId="status-referrals-setup" title={L("غير متاح قبل التحقق من الحساب", "Unavailable until account verification")} body={L("يعتمد برنامج الإحالات على حسابات عملاء موثّقة. سيُفتح بعد تفعيل التحقق، ولا توجد أرصدة أو مكافآت حاليًا.", "Referrals depend on verified customer accounts. The programme opens once verification is enabled; there are no balances or rewards yet.")}>
        <span className={`${btn} border text-muted-foreground`}><ShieldCheck className="h-4 w-4 me-2" />{L("يتطلب إعداد التحقق", "Verification setup required")}</span>
        <Link href="/contact" className={`${btn} bg-primary text-primary-foreground`} data-testid="link-referrals-contact">{L("تواصل معنا", "Contact us")}</Link>
      </StateCard>
    </div>
  );
}
