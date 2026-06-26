import { useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useGetCart, getGetCartQueryKey, useCreateOrder } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getSessionId } from "@/lib/session";
import { formatSAR } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ArrowLeft, CreditCard, ShieldCheck } from "lucide-react";

const checkoutSchema = z.object({
  customerName: z.string().min(2, "Name is required"),
  customerEmail: z.string().email("Valid email is required"),
  customerPhone: z.string().min(8, "Valid phone is required"),
  shippingAddress: z.string().min(10, "Full shipping address is required"),
  notes: z.string().optional(),
});

type CheckoutFormValues = z.infer<typeof checkoutSchema>;

// Extend Window interface for Moyasar
declare global {
  interface Window {
    Moyasar: any;
  }
}

export default function Checkout() {
  const [, setLocation] = useLocation();
  const sessionId = getSessionId();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const [showPayment, setShowPayment] = useState(false);
  const [formData, setFormData] = useState<CheckoutFormValues | null>(null);

  const { data: cart, isLoading: isCartLoading } = useGetCart({ sessionId }, { 
    query: { enabled: !!sessionId, queryKey: getGetCartQueryKey({ sessionId }) } 
  });

  const { mutate: createOrder, isPending: isCreatingOrder } = useCreateOrder();

  const form = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      customerName: "",
      customerEmail: "",
      customerPhone: "",
      shippingAddress: "",
      notes: "",
    },
  });

  useEffect(() => {
    // Redirect if cart is empty
    if (!isCartLoading && (!cart || cart.items.length === 0)) {
      setLocation("/cart");
    }
  }, [cart, isCartLoading, setLocation]);

  useEffect(() => {
    if (!showPayment || !cart || !formData) return;

    // Load Moyasar SDK
    const script = document.createElement("script");
    script.src = "https://cdn.moyasar.com/mpf/1.14.0/moyasar.js";
    script.async = true;

    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://cdn.moyasar.com/mpf/1.14.0/moyasar.css";

    script.onload = () => {
      if (window.Moyasar) {
        window.Moyasar.init({
          element: '.moyasar-form-wrap',
          amount: Math.round(cart.total * 100),
          currency: 'SAR',
          description: 'FMC Order',
          publishable_api_key: import.meta.env.VITE_MOYASAR_PUBLISHABLE_KEY || 'pk_test_placeholder',
          callback_url: `${window.location.origin}/orders/callback`,
          methods: ['creditcard'],
          on_completed: function(payment: any) {
            handleOrderCreation(payment.id);
          }
        });
      }
    };

    document.head.appendChild(link);
    document.body.appendChild(script);

    return () => {
      if (document.head.contains(link)) document.head.removeChild(link);
      if (document.body.contains(script)) document.body.removeChild(script);
    };
  }, [showPayment, cart, formData]);

  const handleOrderCreation = (paymentId?: string) => {
    if (!formData || !cart) return;

    createOrder({
      data: {
        sessionId,
        ...formData,
        moyasarPaymentId: paymentId || null,
      }
    }, {
      onSuccess: (order) => {
        queryClient.invalidateQueries({ queryKey: getGetCartQueryKey({ sessionId }) });
        toast({ title: "Order Placed", description: `Order #${order.orderNumber} has been successfully placed.` });
        setLocation(`/orders/${order.id}`);
      },
      onError: () => {
        toast({ title: "Checkout Failed", description: "There was an error creating your order. Please try again.", variant: "destructive" });
        setShowPayment(false);
      }
    });
  };

  // For mockup purposes: simulate successful payment without Moyasar actual transaction
  const handleSimulatePayment = () => {
    handleOrderCreation(`mock_pay_${Date.now()}`);
  };

  const onSubmit = (values: CheckoutFormValues) => {
    setFormData(values);
    setShowPayment(true);
  };

  if (isCartLoading || !cart) return null;

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <Link href="/cart" className="inline-flex items-center text-sm text-muted-foreground hover:text-primary mb-8 transition-colors">
        <ArrowLeft className="w-4 h-4 mr-2" /> Back to Cart
      </Link>

      <div className="grid md:grid-cols-3 gap-8 lg:gap-12">
        <div className="md:col-span-2">
          {!showPayment ? (
            <div>
              <h1 className="text-3xl font-bold mb-8">Checkout Information</h1>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                  <div className="bg-card border rounded-xl p-6">
                    <h2 className="text-xl font-semibold mb-4">Contact Information</h2>
                    <div className="grid sm:grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="customerName"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Full Name</FormLabel>
                            <FormControl>
                              <Input placeholder="Enter your full name" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="customerEmail"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Email Address</FormLabel>
                            <FormControl>
                              <Input type="email" placeholder="Email for order updates" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="customerPhone"
                        render={({ field }) => (
                          <FormItem className="sm:col-span-2">
                            <FormLabel>Phone Number</FormLabel>
                            <FormControl>
                              <Input placeholder="e.g. +966 50 000 0000" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                  </div>

                  <div className="bg-card border rounded-xl p-6">
                    <h2 className="text-xl font-semibold mb-4">Shipping Information</h2>
                    <FormField
                      control={form.control}
                      name="shippingAddress"
                      render={({ field }) => (
                        <FormItem className="mb-4">
                          <FormLabel>Full Shipping Address</FormLabel>
                          <FormControl>
                            <Textarea 
                              placeholder="Include street, building number, district, city, and zip code" 
                              className="min-h-[100px]"
                              {...field} 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="notes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Order Notes (Optional)</FormLabel>
                          <FormControl>
                            <Input placeholder="Any special instructions for delivery" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <Button type="submit" size="lg" className="w-full h-12 text-base">
                    Continue to Payment
                  </Button>
                </form>
              </Form>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-8">
                <h1 className="text-3xl font-bold">Secure Payment</h1>
                <Button variant="ghost" onClick={() => setShowPayment(false)}>Edit Details</Button>
              </div>

              <div className="bg-card border rounded-xl p-6 mb-6">
                <div className="flex items-center gap-2 mb-6 text-green-700">
                  <ShieldCheck className="w-5 h-5" />
                  <span className="font-medium">Secure Encrypted Transaction</span>
                </div>
                
                {/* Moyasar integration container */}
                <div className="moyasar-form-wrap min-h-[300px] border border-dashed border-border/50 rounded-lg bg-secondary/10 flex items-center justify-center relative">
                   <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-10">
                      <CreditCard className="w-12 h-12 text-muted-foreground mb-4 opacity-50" />
                      <p className="text-muted-foreground mb-4">Moyasar Payment Gateway</p>
                      <Button onClick={handleSimulatePayment} className="mt-4" variant="default">
                         [Mockup] Complete Order
                      </Button>
                   </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="md:col-span-1">
          <Card className="sticky top-24 bg-secondary/20">
            <CardContent className="p-6">
              <h2 className="text-xl font-bold mb-4">Order Summary</h2>
              
              <div className="space-y-4 mb-6">
                {cart.items.map((item) => (
                  <div key={item.id} className="flex justify-between gap-4 text-sm">
                    <div className="flex gap-3">
                      <div className="w-12 h-12 bg-white rounded border flex items-center justify-center shrink-0">
                        {item.productImageUrl ? (
                          <img src={item.productImageUrl} alt={item.productName} className="w-full h-full object-contain p-1" />
                        ) : (
                          <div className="text-[8px] text-muted-foreground">No img</div>
                        )}
                      </div>
                      <div>
                        <div className="font-medium line-clamp-1">{item.productName}</div>
                        <div className="text-muted-foreground text-xs mt-1">Qty: {item.quantity}</div>
                      </div>
                    </div>
                    <div className="font-medium whitespace-nowrap">{formatSAR(item.subtotal)}</div>
                  </div>
                ))}
              </div>
              
              <div className="space-y-3 mb-2 text-sm border-t pt-4">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-medium">{formatSAR(cart.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Shipping</span>
                  <span className="font-medium text-primary">Free</span>
                </div>
                <div className="border-t pt-3 mt-3 flex justify-between items-end">
                  <span className="font-bold text-base">Total Due</span>
                  <span className="font-bold text-2xl text-primary">{formatSAR(cart.total)}</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}