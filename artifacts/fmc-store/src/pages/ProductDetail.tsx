import { useParams, Link, useLocation } from "wouter";
import { useGetProduct, getGetProductQueryKey, useAddToCart, getGetCartQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { formatSAR } from "@/lib/format";
import { getSessionId } from "@/lib/session";
import { useToast } from "@/hooks/use-toast";
import { ShoppingCart, Package, Info, Check, ArrowLeft } from "lucide-react";

export default function ProductDetail() {
  const { id } = useParams();
  const productId = parseInt(id || "0");
  const [, setLocation] = useLocation();
  
  const { data: product, isLoading, isError } = useGetProduct(productId, { 
    query: { enabled: !!productId, queryKey: getGetProductQueryKey(productId) } 
  });
  
  const { mutate: addToCart, isPending: isAdding } = useAddToCart();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const sessionId = getSessionId();

  if (isError) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <h2 className="text-2xl font-bold mb-4">Product Not Found</h2>
        <p className="text-muted-foreground mb-8">The product you are looking for does not exist or has been removed.</p>
        <Link href="/shop">
          <Button>Return to Shop</Button>
        </Link>
      </div>
    );
  }

  const handleAddToCart = () => {
    if (!product) return;
    
    addToCart({ data: { sessionId, productId: product.id, quantity: 1 } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });
        toast({ title: "Added to cart", description: `${product.name} has been added to your cart.` });
      },
      onError: () => {
        toast({ title: "Error", description: "Failed to add item to cart.", variant: "destructive" });
      }
    });
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <Link href="/shop" className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-8 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Shop
      </Link>

      <div className="grid md:grid-cols-2 gap-12">
        {/* Product Image */}
        <div className="bg-white rounded-2xl p-8 border flex items-center justify-center min-h-[400px] relative">
          {isLoading ? (
            <Skeleton className="w-full h-full absolute inset-0" />
          ) : product?.imageUrl ? (
            <img src={product.imageUrl} alt={product.name} className="max-w-full max-h-[500px] object-contain" />
          ) : (
            <div className="text-muted-foreground flex flex-col items-center">
              <Package className="w-16 h-16 mb-4 opacity-20" />
              <span>No image available</span>
            </div>
          )}
        </div>

        {/* Product Details */}
        <div className="flex flex-col">
          {isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-8 w-24 mb-2" />
              <Skeleton className="h-10 w-3/4 mb-4" />
              <Skeleton className="h-6 w-32 mb-8" />
              <Skeleton className="h-12 w-48 mb-8" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : product ? (
            <>
              <div className="mb-6">
                <div className="flex items-center gap-3 mb-3">
                  <Badge variant="secondary" className="font-normal text-xs">{product.categoryName}</Badge>
                  <span className="text-xs text-muted-foreground font-mono">SKU: {product.sku}</span>
                </div>
                <h1 className="text-3xl md:text-4xl font-bold text-foreground mb-4 leading-tight">{product.name}</h1>
                <div className="flex items-end gap-4 mb-6">
                  <div className="text-3xl font-bold text-primary">{formatSAR(product.price)}</div>
                  {product.compareAtPrice && (
                    <div className="text-xl text-muted-foreground line-through mb-1">{formatSAR(product.compareAtPrice)}</div>
                  )}
                </div>
                
                <div className="flex items-center gap-2 mb-8">
                  {product.inStock ? (
                    <Badge className="bg-green-100 text-green-800 hover:bg-green-100 px-3 py-1">
                      <Check className="w-3 h-3 mr-1" /> In Stock
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="px-3 py-1">Out of Stock</Badge>
                  )}
                  {product.stockQty && product.stockQty > 0 && product.stockQty < 10 && (
                    <span className="text-sm text-amber-600 font-medium">Only {product.stockQty} left</span>
                  )}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 mb-10">
                <Button 
                  size="lg" 
                  className="flex-1 text-base h-14" 
                  onClick={handleAddToCart}
                  disabled={isAdding || !product.inStock}
                >
                  <ShoppingCart className="w-5 h-5 mr-2" />
                  Add to Cart
                </Button>
                <Link href={`/quote?product=${product.id}`}>
                  <Button size="lg" variant="outline" className="flex-1 text-base h-14 w-full">
                    Request a Quote
                  </Button>
                </Link>
              </div>

              <div className="border-t pt-8">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                  <Info className="w-5 h-5 text-primary" /> Product Description
                </h3>
                <div className="prose prose-sm max-w-none text-muted-foreground">
                  {product.description ? (
                    <p className="whitespace-pre-line">{product.description}</p>
                  ) : (
                    <p>No detailed description available for this product.</p>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}