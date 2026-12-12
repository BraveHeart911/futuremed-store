import { Switch, Route, Redirect, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";

import { PublicLayout } from "@/components/layout/PublicLayout";
import { AdminGate } from "@/components/admin/AdminGate";

import Home from "@/pages/Home";
import About from "@/pages/About";
import Contact from "@/pages/Contact";
import Shop from "@/pages/Shop";
import ProductDetail from "@/pages/ProductDetail";
import Cart from "@/pages/Cart";
import Checkout from "@/pages/Checkout";
import OrderConfirmation from "@/pages/OrderConfirmation";
import Quote from "@/pages/Quote";
import Categories from "@/pages/Categories";
import Favorites from "@/pages/Favorites";
import AdminStorePreview from "@/pages/admin/StorePreview";
import Offers from "@/pages/Offers";
import Maintenance from "@/pages/Maintenance";
import InvoiceRequest from "@/pages/InvoiceRequest";
import { PublicTasks, Account, Referrals, Privacy } from "@/pages/InfoStates";
import NotFound from "@/pages/not-found";

import AdminDashboard from "@/pages/admin/Dashboard";
import AdminProducts from "@/pages/admin/Products";
import AdminOrders from "@/pages/admin/Orders";
import AdminQuotes from "@/pages/admin/Quotes";
import AdminOffers from "@/pages/admin/Offers";
import AdminTasks from "@/pages/admin/Tasks";
import { AdminMaintenance, AdminAudit, AdminErp } from "@/pages/admin/Operations";
import { AdminInvoices, AdminInventory, AdminWarranty } from "@/pages/admin/Records";
import { AdminCatalogReview, AdminCompatibility, AdminCustomers, AdminPromotions, AdminReferrals, AdminAnalytics } from "@/pages/admin/Commerce";

import { I18nProvider } from "@/lib/i18n";
import { memoryLocation } from "wouter/memory-location";
import { DemoBanner } from "@/demo/DemoBanner";

// The clickable demo runs as a static page in a sandboxed frame, so it routes in memory instead of the address bar.
const DEMO = import.meta.env.VITE_DEMO === "1";
const demoLocation = DEMO ? memoryLocation({ path: "/" }) : null;

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, retry: false } },
});

const admin: [string, () => React.ReactNode][] = [
  ["/admin", () => <AdminDashboard />],
  ["/admin/products", () => <AdminProducts />],
  ["/admin/orders", () => <AdminOrders />],
  ["/admin/quotes", () => <AdminQuotes />],
  ["/admin/offers", () => <AdminOffers />],
  ["/admin/tasks", () => <AdminTasks />],
  ["/admin/maintenance", () => <AdminMaintenance />],
  ["/admin/audit", () => <AdminAudit />],
  ["/admin/erp", () => <AdminErp />],
  ["/admin/invoices", () => <AdminInvoices />],
  ["/admin/inventory", () => <AdminInventory />],
  ["/admin/warranty", () => <AdminWarranty />],
  ["/admin/catalog-review", () => <AdminCatalogReview />],
  ["/admin/compatibility", () => <AdminCompatibility />],
  ["/admin/customers", () => <AdminCustomers />],
  ["/admin/promotions", () => <AdminPromotions />],
  ["/admin/referrals", () => <AdminReferrals />],
  ["/admin/analytics", () => <AdminAnalytics />],
];

const pub: [string, () => React.ReactNode][] = [
  ["/", () => <Home />],
  ["/shop", () => <Shop />],
  ["/categories", () => <Categories />],
  ["/favorites", () => <Favorites />],
  ["/offers", () => <Offers />],
  ["/products/:id", () => <ProductDetail />],
  ["/about", () => <About />],
  ["/contact", () => <Contact />],
  ["/cart", () => <Cart />],
  ["/checkout", () => <Checkout />],
  ["/orders/:id", () => <OrderConfirmation />],
  ["/quote", () => <Redirect to="/shop" />],
  ["/maintenance", () => <Maintenance />],
  ["/invoice-request", () => <InvoiceRequest />],
  ["/tasks", () => <PublicTasks />],
  ["/account", () => <Account />],
  ["/referrals", () => <Referrals />],
  ["/privacy", () => <Privacy />],
];

function Router() {
  return (
    <Switch>
      <Route path="/admin/login"><AdminGate><Redirect to="/admin/products" /></AdminGate></Route>
      <Route path="/admin/store-preview/*?"><AdminGate storefront><AdminStorePreview /></AdminGate></Route>
      {admin.map(([path, el]) => (
        <Route key={path} path={path}><AdminGate>{el()}</AdminGate></Route>
      ))}
      {/* Any other /admin/* path stays behind the gate too */}
      <Route path="/admin/*"><AdminGate><NotFound /></AdminGate></Route>
      {pub.map(([path, el]) => (
        <Route key={path} path={path}><PublicLayout>{el()}</PublicLayout></Route>
      ))}
      <Route><PublicLayout><NotFound /></PublicLayout></Route>
    </Switch>
  );
}

function App() {
  return (
    <I18nProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          {demoLocation ? (
            <WouterRouter hook={demoLocation.hook} searchHook={demoLocation.searchHook}>
              <DemoBanner />
              <Router />
            </WouterRouter>
          ) : (
            <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
              <Router />
            </WouterRouter>
          )}
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </I18nProvider>
  );
}

export default App;
