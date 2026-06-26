import { Link, useLocation } from "wouter";
import { ShoppingCart, Menu, X } from "lucide-react";
import { useState } from "react";
import { useGetCart, getGetCartQueryKey } from "@workspace/api-client-react";
import { getSessionId } from "@/lib/session";
import { Button } from "@/components/ui/button";

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const sessionId = getSessionId();

  const { data: cart } = useGetCart({ sessionId }, {
    query: {
      enabled: !!sessionId,
      queryKey: getGetCartQueryKey({ sessionId })
    }
  });

  const cartItemsCount = cart?.itemCount || 0;

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/shop", label: "Shop" },
    { href: "/about", label: "About" },
    { href: "/contact", label: "Contact" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background font-sans">
      <header className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <img src="/fmc-logo.jpg" alt="FMC Logo" className="h-10 w-auto" />
            <span className="font-bold text-lg text-primary tracking-tight hidden sm:block">Future Med Company</span>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-6">
            {navLinks.map((link) => (
              <Link 
                key={link.href} 
                href={link.href}
                className={`text-sm font-medium transition-colors hover:text-primary ${location === link.href ? "text-primary" : "text-muted-foreground"}`}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-4">
            <Link href="/cart" className="relative p-2 text-muted-foreground hover:text-primary transition-colors">
              <ShoppingCart className="h-5 w-5" />
              {cartItemsCount > 0 && (
                <span className="absolute top-0 right-0 -mt-1 -mr-1 flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                  {cartItemsCount}
                </span>
              )}
            </Link>
            <div className="hidden sm:block">
              <Link href="/quote">
                <Button variant="default" size="sm">Request a Quote</Button>
              </Link>
            </div>
            
            <button 
              className="md:hidden p-2 text-muted-foreground"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b bg-background p-4 flex flex-col gap-4">
          {navLinks.map((link) => (
            <Link 
              key={link.href} 
              href={link.href}
              className={`text-sm font-medium p-2 rounded-md ${location === link.href ? "bg-secondary text-primary" : "text-muted-foreground"}`}
              onClick={() => setMobileMenuOpen(false)}
            >
              {link.label}
            </Link>
          ))}
          <Link href="/quote" onClick={() => setMobileMenuOpen(false)}>
            <Button variant="default" className="w-full mt-2">Request a Quote</Button>
          </Link>
        </div>
      )}

      <main className="flex-1">
        {children}
      </main>

      <footer className="bg-secondary py-12 border-t">
        <div className="container mx-auto px-4 grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 flex flex-col gap-4">
            <div className="flex items-center gap-3">
              <img src="/fmc-logo.jpg" alt="FMC Logo" className="h-10 w-auto grayscale opacity-80" />
              <div>
                <div className="font-bold text-lg text-secondary-foreground">Future Med Company</div>
                <div className="text-sm font-medium text-muted-foreground">شركة مستقبل الطب التجارية</div>
              </div>
            </div>
            <p className="text-sm text-muted-foreground max-w-sm mt-2">
              Specialized supplier of laser machine spare parts, consumables, and DCD gas products for medical clinics and hospitals.
            </p>
          </div>
          
          <div>
            <h3 className="font-semibold mb-4 text-secondary-foreground">Quick Links</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li><Link href="/shop" className="hover:text-primary">Products</Link></li>
              <li><Link href="/about" className="hover:text-primary">About Us</Link></li>
              <li><Link href="/contact" className="hover:text-primary">Contact</Link></li>
              <li><Link href="/quote" className="hover:text-primary">Request Quote</Link></li>
            </ul>
          </div>
          
          <div>
            <h3 className="font-semibold mb-4 text-secondary-foreground">Contact</h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>info@futuremed.sa</li>
              <li>+966XXXXXXXXX</li>
              <li>Riyadh, Saudi Arabia</li>
            </ul>
          </div>
        </div>
        
        <div className="container mx-auto px-4 mt-12 pt-8 border-t border-border/50 text-center text-xs text-muted-foreground">
          © 2026 Future Med Company. All rights reserved.
        </div>
      </footer>
    </div>
  );
}