import { createContext, useContext, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "wouter";
import { Lock, ShieldAlert, RefreshCw, Loader2, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { useI18n } from "@/lib/i18n";
import { useL, logoSrc } from "@/lib/l";
import {
  ADMIN_SESSION_KEY, AdminAuthError, adminLogin, adminLogout, fetchAdminSession, isAdminQueryKey, storeCsrf, CSRF_KEY,
  type AdminSession,
} from "@/lib/admin-auth";

const AdminAuthContext = createContext<{ logout: () => Promise<void>; loggingOut: boolean } | null>(null);
export function useAdminAuth() {
  return useContext(AdminAuthContext);
}

function Shell({ children }: { children: React.ReactNode }) {
  const { lang, setLang } = useI18n();
  return (
    <div className="min-h-[100dvh] fm-grid-bg bg-background flex flex-col">
      <header className="flex items-center justify-between px-5 py-4">
        <Link href="/" className="flex items-center gap-2" data-testid="link-admin-store">
          <img src={logoSrc} alt="Future Med Company" className="h-10 w-auto" />
        </Link>
        <button
          onClick={() => setLang(lang === "ar" ? "en" : "ar")}
          className="text-sm font-medium text-primary rounded-full border px-3 py-1.5 hover:bg-secondary"
          data-testid="button-admin-lang"
        >
          {lang === "ar" ? "English" : "العربية"}
        </button>
      </header>
      <div className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md rounded-2xl border bg-card shadow-lg p-6 sm:p-8 fm-rise">{children}</div>
      </div>
    </div>
  );
}

function LoginForm({ onDone }: { onDone: (s: AdminSession) => void }) {
  const L = useL();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError(L("أدخل البريد الإلكتروني وكلمة المرور.", "Enter your email and password."));
      return;
    }
    setPending(true);
    try {
      const s = await adminLogin(email.trim(), password);
      setPassword("");
      onDone(s);
    } catch (err) {
      const status = err instanceof AdminAuthError ? err.status : 0;
      setError(
        status === 401
          ? L("بيانات الدخول غير صحيحة.", "Incorrect credentials.")
          : status === 429
            ? L("محاولات دخول كثيرة. انتظر قليلًا ثم حاول مجددًا.", "Too many sign-in attempts. Wait a little, then try again.")
          : status === 503
            ? L("دخول الإدارة غير مهيأ بعد على الخادم.", "Admin sign-in is not configured on the server yet.")
            : L("تعذر الاتصال بالخادم. حاول مرة أخرى.", "Could not reach the server. Try again."),
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-primary text-primary-foreground"><Lock className="h-5 w-5" /></span>
        <div>
          <p className="fm-eyebrow text-muted-foreground">FMC ADMIN</p>
          <h1 className="font-display text-xl font-bold">{L("تسجيل دخول الإدارة", "Admin sign in")}</h1>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{L("هذه المنطقة مخصصة لفريق Futuremed المخوّل فقط. لا يوجد تسجيل حسابات جديدة.", "Restricted to authorised Futuremed staff. There is no public sign-up.")}</p>
      <div className="space-y-2">
        <Label htmlFor="admin-email">{L("البريد الإلكتروني", "Email")}</Label>
        <Input id="admin-email" type="email" dir="ltr" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="input-admin-email" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="admin-password">{L("كلمة المرور", "Password")}</Label>
        <Input id="admin-password" type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} data-testid="input-admin-password" />
      </div>
      {error && <p role="alert" className="text-sm text-destructive" data-testid="text-admin-login-error">{error}</p>}
      <Button type="submit" className="w-full h-11" disabled={pending} data-testid="button-admin-login">
        {pending && <Loader2 className="h-4 w-4 me-2 animate-spin" />}
        {L("دخول", "Sign in")}
      </Button>
    </form>
  );
}

/** Wraps every /admin route. Nothing from AdminLayout or the page renders (or fetches) until the session is authenticated. */
export function AdminGate({ children, storefront = false }: { children: React.ReactNode; storefront?: boolean }) {
  const L = useL();
  const qc = useQueryClient();
  const [loggingOut, setLoggingOut] = useState(false);
  const session = useQuery({ queryKey: ADMIN_SESSION_KEY, queryFn: fetchAdminSession, staleTime: storefront ? 0 : 60_000, refetchInterval: storefront ? 10000 : false, refetchOnWindowFocus: true, retry: false });

  useEffect(() => {
    if (session.data?.authenticated) storeCsrf(session.data.csrfToken);
    else if (session.data && !session.data.authenticated) sessionStorage.removeItem(CSRF_KEY);
  }, [session.data]);

  const clearAdmin = () => qc.removeQueries({ predicate: (q) => isAdminQueryKey(q.queryKey) });

  const onLogin = (s: AdminSession) => {
    storeCsrf(s.csrfToken);
    clearAdmin();
    qc.setQueryData(ADMIN_SESSION_KEY, s);
  };

  const logout = async () => {
    setLoggingOut(true);
    try {
      await adminLogout();
    } finally {
      clearAdmin();
      qc.setQueryData(ADMIN_SESSION_KEY, { authenticated: false, setupRequired: false });
      setLoggingOut(false);
      void qc.invalidateQueries({ queryKey: ADMIN_SESSION_KEY });
    }
  };

  if (session.isLoading) {
    return (
      <Shell>
        <div className="space-y-4" data-testid="status-admin-session-loading">
          <Skeleton className="h-11 w-11 rounded-xl" />
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </Shell>
    );
  }

  if (session.isError || !session.data) {
    return (
      <Shell>
        <div className="space-y-4 text-center" data-testid="status-admin-session-error">
          <ShieldAlert className="mx-auto h-10 w-10 text-destructive" />
          <h1 className="font-display text-xl font-bold">{L("تعذر التحقق من جلسة الإدارة", "Could not verify the admin session")}</h1>
          <p className="text-sm text-muted-foreground">{L("لن يتم عرض أي بيانات إدارية حتى يتم التحقق.", "No admin data is shown until the session is verified.")}</p>
          <Button onClick={() => session.refetch()} variant="outline" data-testid="button-admin-session-retry">
            <RefreshCw className="h-4 w-4 me-2" />{L("إعادة المحاولة", "Retry")}
          </Button>
        </div>
      </Shell>
    );
  }

  if (session.data.setupRequired && !session.data.authenticated) {
    return (
      <Shell>
        <div className="space-y-4" data-testid="status-admin-setup-required">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-accent-foreground"><ShieldAlert className="h-5 w-5" /></span>
          <h1 className="font-display text-xl font-bold">{L("إعداد دخول الإدارة مطلوب", "Admin sign-in setup required")}</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {L(
              "لم يتم تهيئة حساب الإدارة على الخادم بعد. لا توجد بيانات دخول افتراضية. يجب على مالك النظام تعيين بيانات الدخول بشكل آمن في إعدادات الخادم ثم إعادة المحاولة.",
              "No admin account is configured on the server yet. There are no default credentials. The system owner must set credentials securely in the server configuration, then retry.",
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => session.refetch()} data-testid="button-admin-setup-retry"><RefreshCw className="h-4 w-4 me-2" />{L("إعادة التحقق", "Check again")}</Button>
            <Button asChild variant="ghost"><Link href="/" data-testid="link-admin-setup-home">{L("العودة للمتجر", "Back to store")}<ArrowUpRight className="h-4 w-4 ms-1" /></Link></Button>
          </div>
        </div>
      </Shell>
    );
  }

  if (!session.data.authenticated) {
    return (
      <Shell>
        <LoginForm onDone={onLogin} />
      </Shell>
    );
  }

  return (
    <AdminAuthContext.Provider value={{ logout, loggingOut }}>
      {storefront ? children : <AdminLayout>{children}</AdminLayout>}
    </AdminAuthContext.Provider>
  );
}
