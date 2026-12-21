import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { CheckCircle, Loader2, FileText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from '@/hooks/use-toast';
import TemplatePurchaseStatus from '@/components/checkout/TemplatePurchaseStatus';

const PaymentSuccess = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [paymentStatus, setPaymentStatus] = useState<'processing' | 'success'>('processing');
  const [invoiceCreated, setInvoiceCreated] = useState(false);
  const sessionId = searchParams.get('session_id');
  const createInvoice = searchParams.get('create_invoice');
  // docs/security-1: a one-off template purchase (create-payment adds template_id to the return address).
  const templateId = searchParams.get('template_id');

  useEffect(() => {
    const processPayment = async () => {
      // Create invoice if this is a subscription payment
      if (sessionId && createInvoice === 'true') {
        try {
          const { data, error } = await supabase.functions.invoke('create-subscription-invoice', {
            body: { sessionId }
          });

          if (error) {
            console.error('Error creating invoice:', error);
            toast({
              title: "Invoice Creation Failed",
              description: "Payment successful but invoice creation failed. Please contact support.",
              variant: "destructive"
            });
          } else {
            setInvoiceCreated(true);
            toast({
              title: "Added to Expenses",
              description: "This payment has been added to your Expenses. Your official B2BNEST invoice is emailed by Stripe and available under Manage billing.",
            });
          }
        } catch (error) {
          console.error('Error creating invoice:', error);
        }
      }

      // Wait a bit before showing success
      setTimeout(() => {
        setPaymentStatus('success');
      }, 2000);
    };

    processPayment();
  }, [sessionId, createInvoice]);

  const handleReturnHome = () => {
    navigate('/');
  };

  const handleReturnToPricing = () => {
    navigate('/pricing');
  };

  const handleViewDashboard = () => {
    navigate('/business-tools?tool=business-finance-assistant&tab=expenses');
  };

  if (paymentStatus === 'processing') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle className="flex items-center justify-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin" />
              Processing Payment
            </CardTitle>
          </CardHeader>
          <CardContent className="text-center">
            <p className="text-muted-foreground">
              Please wait while we process your Stripe payment...
            </p>
            {sessionId && (
              <p className="text-sm text-muted-foreground mt-2">
                Session ID: {sessionId}
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="flex items-center justify-center gap-2">
            <CheckCircle className="h-5 w-5 text-green-500" />
            Payment Successful!
          </CardTitle>
        </CardHeader>
        <CardContent className="text-center space-y-4">
          <div>
            <p className="text-muted-foreground">
              Your payment has been processed successfully. You should receive a confirmation email shortly.
              {invoiceCreated && (
                <span className="block mt-2 text-primary font-medium">
                  This payment has been added to your Expenses. Your official B2BNEST invoice is available under Manage billing.
                </span>
              )}
            </p>
            {sessionId && templateId && (
              <div className="mt-3"><TemplatePurchaseStatus sessionId={sessionId} templateId={templateId} /></div>
            )}
            {sessionId && (
              <p className="text-sm text-muted-foreground mt-2">
                Transaction ID: {sessionId}
              </p>
            )}
          </div>
          
          <div className="space-y-2">
            {invoiceCreated && (
              <Button onClick={handleViewDashboard} className="w-full" variant="default">
                <FileText className="h-4 w-4 mr-2" />
                View in Expenses
              </Button>
            )}
            <Button onClick={handleReturnHome} className="w-full" variant={invoiceCreated ? "outline" : "default"}>
              Return to Home
            </Button>
            <Button onClick={handleReturnToPricing} variant="outline" className="w-full">
              View Plans
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default PaymentSuccess;