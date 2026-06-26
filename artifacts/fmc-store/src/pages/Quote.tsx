import { useState } from "react";
import { useSearch, Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useCreateQuote } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, FileText, ArrowRight } from "lucide-react";

const quoteSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Valid email is required"),
  phone: z.string().min(8, "Valid phone is required"),
  company: z.string().optional(),
  message: z.string().min(10, "Please provide more details about your requirement"),
  productIds: z.string().optional(),
});

type QuoteFormValues = z.infer<typeof quoteSchema>;

export default function Quote() {
  const searchString = useSearch();
  const params = new URLSearchParams(searchString);
  const productParam = params.get("product");
  
  const [submitted, setSubmitted] = useState(false);
  const { mutate: createQuote, isPending } = useCreateQuote();

  const form = useForm<QuoteFormValues>({
    resolver: zodResolver(quoteSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      company: "",
      message: productParam ? `I would like to request a quote for product ID: ${productParam}. Please provide pricing and availability details.` : "",
      productIds: productParam || "",
    },
  });

  const onSubmit = (values: QuoteFormValues) => {
    createQuote({ data: values }, {
      onSuccess: () => {
        setSubmitted(true);
      }
    });
  };

  if (submitted) {
    return (
      <div className="container mx-auto px-4 py-24 text-center max-w-lg">
        <div className="bg-primary/10 w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-12 h-12 text-primary" />
        </div>
        <h1 className="text-3xl font-bold mb-4">Quote Request Received</h1>
        <p className="text-muted-foreground mb-8 text-lg">
          Thank you for reaching out. Our sales team will review your request and get back to you within 24 business hours with a detailed quotation.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link href="/shop">
            <Button className="w-full sm:w-auto">Browse More Products</Button>
          </Link>
          <Link href="/">
            <Button variant="outline" className="w-full sm:w-auto">Return to Home</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-16 max-w-4xl">
      <div className="text-center mb-12">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-secondary text-primary mb-6">
          <FileText className="w-8 h-8" />
        </div>
        <h1 className="text-4xl font-bold mb-4">Request a Quote</h1>
        <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
          Need a bulk order, specialized equipment, or pricing for unlisted items? Fill out the form below and our B2B team will provide a custom quotation.
        </p>
      </div>

      <Card className="border-primary/10 shadow-lg">
        <CardContent className="p-6 md:p-10">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <h3 className="font-semibold text-lg border-b pb-2">Contact Details</h3>
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Full Name *</FormLabel>
                        <FormControl>
                          <Input placeholder="John Doe" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  <FormField
                    control={form.control}
                    name="company"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Company / Clinic Name</FormLabel>
                        <FormControl>
                          <Input placeholder="Medical Center LLC" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email Address *</FormLabel>
                        <FormControl>
                          <Input type="email" placeholder="john@example.com" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="phone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Phone Number *</FormLabel>
                        <FormControl>
                          <Input type="tel" placeholder="+966 5X XXX XXXX" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="space-y-6">
                  <h3 className="font-semibold text-lg border-b pb-2">Requirements</h3>
                  <FormField
                    control={form.control}
                    name="message"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Details *</FormLabel>
                        <FormControl>
                          <Textarea 
                            placeholder="Please describe the products, quantities, and any specific requirements you have..." 
                            className="min-h-[250px] resize-none"
                            {...field} 
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  
                  {productParam && (
                    <div className="bg-secondary/50 p-4 rounded-lg text-sm flex items-start gap-3">
                      <FileText className="w-5 h-5 text-primary shrink-0" />
                      <p className="text-muted-foreground">
                        Your quote request automatically references Product ID: <span className="font-bold text-foreground">{productParam}</span>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <div className="pt-6 mt-6 border-t flex justify-end">
                <Button type="submit" size="lg" className="w-full md:w-auto h-12 px-8 text-base" disabled={isPending}>
                  {isPending ? "Submitting..." : "Submit Quote Request"} <ArrowRight className="w-5 h-5 ml-2" />
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}