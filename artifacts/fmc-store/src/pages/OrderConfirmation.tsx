import { useParams, Link } from "wouter";
import { useGetOrder, getGetOrderQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatSAR } from "@/lib/format";
import { CheckCircle2, Printer, MapPin, Phone, Mail, Package } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export default function OrderConfirmation() {
  const { id } = useParams();
  const orderId = parseInt(id || "0");
  
  const { data: order, isLoading, isError } = useGetOrder(orderId, { 
    query: { enabled: !!orderId, queryKey: getGetOrderQueryKey(orderId) } 
  });

  const handlePrint = () => {
    window.print();
  };

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-4xl">
        <Skeleton className="h-12 w-64 mx-auto mb-8" />
        <Skeleton className="h-64 w-full mb-8" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <div className="container mx-auto px-4 py-16 text-center">
        <h2 className="text-2xl font-bold mb-4">Order Not Found</h2>
        <p className="text-muted-foreground mb-8">We couldn't find the order details you're looking for.</p>
        <Link href="/">
          <Button>Return to Home</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-12 max-w-4xl">
      <div className="text-center mb-12 print:hidden">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-green-100 text-green-600 mb-4">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-bold mb-2">Order Confirmed!</h1>
        <p className="text-muted-foreground text-lg mb-6">
          Thank you for your order. We've received your request and will begin processing it shortly.
        </p>
        <Button onClick={handlePrint} variant="outline" className="gap-2">
          <Printer className="w-4 h-4" /> Print Invoice
        </Button>
      </div>

      <div className="bg-white p-8 rounded-xl border shadow-sm print:shadow-none print:border-none">
        {/* Invoice Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start gap-6 border-b pb-8 mb-8">
          <div className="flex items-center gap-4">
            <img src="/fmc-logo.jpg" alt="FMC Logo" className="h-16 w-auto" />
            <div>
              <div className="font-bold text-xl text-primary">Future Med Company</div>
              <div className="text-sm font-medium text-muted-foreground">شركة مستقبل الطب التجارية</div>
            </div>
          </div>
          <div className="text-left sm:text-right">
            <div className="text-2xl font-mono font-bold text-foreground mb-1">{order.orderNumber}</div>
            <div className="text-sm text-muted-foreground mb-3">
              Date: {new Date(order.createdAt).toLocaleDateString()}
            </div>
            <div className="flex flex-wrap gap-2 sm:justify-end">
              <Badge variant="outline" className="capitalize px-3 py-1 bg-secondary/50">
                Order: {order.status}
              </Badge>
              <Badge 
                className={`capitalize px-3 py-1 ${order.paymentStatus === 'paid' ? 'bg-green-100 text-green-800' : ''}`}
                variant={order.paymentStatus === 'paid' ? 'default' : 'secondary'}
              >
                Payment: {order.paymentStatus}
              </Badge>
            </div>
          </div>
        </div>

        {/* Customer Details */}
        <div className="grid md:grid-cols-2 gap-8 mb-8">
          <div>
            <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4">Billed To</h3>
            <div className="font-medium text-lg mb-2">{order.customerName}</div>
            <div className="space-y-1 text-sm text-muted-foreground">
              <div className="flex items-center gap-2"><Mail className="w-4 h-4" /> {order.customerEmail}</div>
              <div className="flex items-center gap-2"><Phone className="w-4 h-4" /> {order.customerPhone}</div>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4">Shipped To</h3>
            <div className="flex items-start gap-2 text-sm text-foreground">
              <MapPin className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
              <p className="whitespace-pre-line">{order.shippingAddress}</p>
            </div>
            {order.notes && (
              <div className="mt-4 p-3 bg-secondary/30 rounded-lg border text-sm">
                <span className="font-semibold text-xs uppercase text-muted-foreground block mb-1">Notes:</span>
                {order.notes}
              </div>
            )}
          </div>
        </div>

        {/* Order Items */}
        <div>
          <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4">Order Summary</h3>
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-secondary/50 text-muted-foreground text-left">
                <tr>
                  <th className="p-4 font-medium">Item</th>
                  <th className="p-4 font-medium text-center">Qty</th>
                  <th className="p-4 font-medium text-right">Price</th>
                  <th className="p-4 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="p-4">
                      <div className="font-medium text-foreground">{item.productName}</div>
                      <div className="text-xs text-muted-foreground font-mono mt-1">{item.productSku}</div>
                    </td>
                    <td className="p-4 text-center">{item.quantity}</td>
                    <td className="p-4 text-right text-muted-foreground">{formatSAR(item.price)}</td>
                    <td className="p-4 text-right font-medium">{formatSAR(item.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Total */}
        <div className="flex justify-end mt-8">
          <div className="w-full sm:w-1/2 md:w-1/3 space-y-3 border-t pt-4">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-medium">{formatSAR(order.total)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Shipping</span>
              <span className="font-medium">Free</span>
            </div>
            <div className="border-t pt-3 mt-3 flex justify-between items-end">
              <span className="font-bold text-lg">Total</span>
              <span className="font-bold text-2xl text-primary">{formatSAR(order.total)}</span>
            </div>
          </div>
        </div>
        
        {order.moyasarPaymentId && (
          <div className="mt-8 text-xs text-center text-muted-foreground">
            Payment Reference: {order.moyasarPaymentId}
          </div>
        )}
      </div>
      
      <div className="mt-8 text-center print:hidden">
        <Link href="/shop">
          <Button>Continue Shopping</Button>
        </Link>
      </div>
    </div>
  );
}