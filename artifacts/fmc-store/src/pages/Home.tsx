import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useListProducts, getListProductsQueryKey } from "@workspace/api-client-react";
import { formatSAR } from "@/lib/format";
import { Settings, ShieldAlert, Droplets, Zap, Activity, Wind, Wrench, ThermometerSun } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { getPrimaryImageUrl } from "@/pages/Shop";

const CATEGORIES = [
  { name: "Laser Machine Spare Parts", icon: Settings, id: 1 },
  { name: "Laser Consumables", icon: Zap, id: 2 },
  { name: "DCD Gas Products", icon: Wind, id: 3 },
  { name: "Handpieces & Accessories", icon: Activity, id: 4 },
  { name: "Filters & Tubes", icon: Droplets, id: 5 },
  { name: "Cooling System Parts", icon: ThermometerSun, id: 6 },
  { name: "Maintenance Kits", icon: Wrench, id: 7 },
  { name: "Safety Accessories", icon: ShieldAlert, id: 8 },
];

export default function Home() {
  const { data: products, isLoading } = useListProducts({ featured: true, limit: 4 });

  return (
    <div className="flex flex-col min-h-screen">
      {/* Hero Section */}
      <section className="relative bg-secondary/30 pt-20 pb-32 overflow-hidden">
        <div className="absolute inset-0 z-0 opacity-10">
          <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d="M0,50 L20,50 L30,20 L50,80 L60,50 L100,50" stroke="hsl(var(--primary))" strokeWidth="0.5" fill="none" />
          </svg>
        </div>
        <div className="container mx-auto px-4 relative z-10 text-center flex flex-col items-center">
          <img src="/fmc-logo.jpg" alt="FMC Logo Mark" className="w-24 h-24 object-contain rounded-full shadow-md mb-8" />
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight text-foreground mb-4">
            Future Med Company
          </h1>
          <p className="text-xl md:text-2xl text-muted-foreground mb-8 max-w-2xl">
            Reliable Spare Parts, Consumables & DCD Gas Solutions for Laser Machines
          </p>
          <div className="flex flex-col sm:flex-row gap-4">
            <Link href="/shop">
              <Button size="lg" className="w-full sm:w-auto text-lg px-8">Shop Products</Button>
            </Link>
            <Link href="/quote">
              <Button size="lg" variant="outline" className="w-full sm:w-auto text-lg px-8">Request a Quote</Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Categories Section */}
      <section className="py-20 bg-background">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold mb-4">Shop by Category</h2>
            <p className="text-muted-foreground">Premium medical equipment and supplies</p>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <Link key={cat.name} href={`/shop?categoryId=${cat.id}`}>
                  <Card className="hover:border-primary/50 transition-colors cursor-pointer group h-full">
                    <CardContent className="p-6 flex flex-col items-center text-center gap-4">
                      <div className="p-4 rounded-full bg-primary/10 group-hover:bg-primary/20 transition-colors">
                        <Icon className="w-8 h-8 text-primary" />
                      </div>
                      <h3 className="font-medium text-sm md:text-base leading-tight">{cat.name}</h3>
                    </CardContent>
                  </Card>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Featured Products */}
      <section className="py-20 bg-secondary/10">
        <div className="container mx-auto px-4">
          <div className="flex justify-between items-end mb-12">
            <div>
              <h2 className="text-3xl font-bold mb-2">Featured Products</h2>
              <p className="text-muted-foreground">Our most requested items</p>
            </div>
            <Link href="/shop">
              <Button variant="ghost">View All Products</Button>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <Card key={i}>
                  <CardContent className="p-4">
                    <Skeleton className="w-full aspect-square mb-4 rounded-md" />
                    <Skeleton className="h-4 w-2/3 mb-2" />
                    <Skeleton className="h-4 w-1/3 mb-4" />
                    <Skeleton className="h-10 w-full" />
                  </CardContent>
                </Card>
              ))
            ) : (
              products?.map((product) => {
                const imageUrl = getPrimaryImageUrl(product);
                return (
                  <Link key={product.id} href={`/products/${product.id}`}>
                    <Card className="h-full flex flex-col hover:border-primary/50 transition-colors group cursor-pointer">
                      <CardContent className="p-4 flex-1 flex flex-col">
                        <div className="aspect-square bg-white rounded-md mb-4 flex items-center justify-center overflow-hidden border">
                          {imageUrl ? (
                            <img src={imageUrl} alt={product.name} className="object-contain w-full h-full p-4 group-hover:scale-105 transition-transform duration-300" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-secondary/50 text-muted-foreground text-sm">
                              No Image
                            </div>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground mb-1 font-mono">{product.sku}</div>
                        <h3 className="font-medium text-sm md:text-base line-clamp-2 mb-2 flex-1">{product.name}</h3>
                        <div className="font-bold text-lg text-primary">{formatSAR(product.price)}</div>
                      </CardContent>
                    </Card>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
}