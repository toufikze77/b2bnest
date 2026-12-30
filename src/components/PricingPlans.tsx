import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Zap, Crown, Building2, Sparkles, Users, TrendingUp, Shield } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/hooks/useAuth';
import { useSubscription } from '@/hooks/useSubscription';
import { toast } from '@/components/ui/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { PLANS, type Plan, limitText, aiCreditsText, SEAT_LIMITS_NOTE, USD_PRICING_ENABLED } from '@/lib/plans';
import { TOPUP_FAQ_ANSWER, TOPUP_FAQ_QUESTION } from '@/lib/aiTopups';
import { useBillingStatus, poundsText } from '@/hooks/useBillingStatus';
import { BILLING_LINK_ERROR, functionErrorText, isBillingLinkError } from '@/lib/billingErrors';
import GbpBillingNote from '@/components/billing/GbpBillingNote';
import {
  CURRENCY_FAQ_ANSWER, billedInText, formatPlanPrice, initialCurrency, isPriceCurrency, moneyText, planPrice, storeCurrency, TAX_NOTE, type PriceCurrency, CURRENCY_LABEL, OFFERED_CURRENCIES, isOfferedCurrency,
} from '@/lib/pricingCurrency';

/** Phase 19: the same answer as the Help FAQ "Which plans include workflows?" (shortened). */
export const WORKFLOWS_FAQ_ANSWER = "Business and Scale include Workflow Studio. Solo doesn't. Every new account can use workflows during the 14-day trial.";
export const CURRENCY_FAQ_QUESTION = 'Which currency can I pay in?';
export const TRIAL_FAQ_ANSWER = 'Every new account gets a 14-day free trial of all features. No card is needed. After 14 days you choose a plan to continue.';

/** `paywall`: only the billing toggle and the three plans (used on the "trial has ended" screen). */
const PricingPlans = ({ variant = 'page' }: { variant?: 'page' | 'paywall' }) => {
  const [isAnnual, setIsAnnual] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<string | null>(null);
  const { user } = useAuth();
  const { subscribed, subscription_tier, access } = useSubscription();
  const trialDaysLeft = user && access?.state === 'trial' ? access.daysLeft : null;
  const currentPlanId = subscribed ? String(subscription_tier || '').toLowerCase() : null;
  const isCurrent = (planId: string) => currentPlanId === planId;
  // An existing subscriber on an earlier price sees what they really pay on their own plan's card.
  const { status: billing } = useBillingStatus(subscribed);

  // US dollar prices (docs/phase11b). While USD_PRICING_ENABLED is off: pounds only, no switch, and the checkout request
  // is exactly what it was. Once on: a £/$ switch defaulting from the browser, remembered in localStorage.
  const [chosenCurrency, setChosenCurrency] = useState<PriceCurrency>(() => (USD_PRICING_ENABLED ? initialCurrency() : 'gbp'));
  // Set when checkout answers that this account is already billed in a currency (Stripe bills a customer in one only).
  const [lockedCurrency, setLockedCurrency] = useState<PriceCurrency | null>(null);
  const subscriberCurrency = subscribed && isPriceCurrency(billing?.currency) ? billing!.currency as PriceCurrency : null;
  const currency: PriceCurrency = !USD_PRICING_ENABLED ? 'gbp' : subscriberCurrency ?? lockedCurrency ?? (isOfferedCurrency(chosenCurrency) ? chosenCurrency : 'gbp');
  // A subscriber sees their own currency; an account with a locked currency is told which one. Neither sees the switch.
  const showCurrencySwitch = USD_PRICING_ENABLED && !subscribed && !lockedCurrency;
  const fixedCurrency = USD_PRICING_ENABLED ? subscriberCurrency ?? lockedCurrency : null;
  const chooseCurrency = (c: PriceCurrency) => { setChosenCurrency(c); storeCurrency(c); };

  const PLAN_STYLE: Record<Plan['id'], { icon: typeof Zap; color: string }> = {
    starter: { icon: Zap, color: 'from-blue-500 to-cyan-500' },
    professional: { icon: Crown, color: 'from-purple-500 to-pink-500' },
    enterprise: { icon: Building2, color: 'from-emerald-500 to-teal-500' },
  };
  const plans = PLANS.map((plan) => ({ ...plan, ...PLAN_STYLE[plan.id] }));

  const changeLock = useRef(false);
  const readError = async (error: unknown) => {
    const ctx = (error as { context?: { json: () => Promise<{ error?: string; message?: string }> } }).context;
    return ctx ? await ctx.json().catch(() => null) : null;
  };
  const handlePlanChange = async (planId: string, planName: string) => {
    if (changeLock.current) return;
    changeLock.current = true;
    setCheckoutPlan(planId);
    try {
      const { data: preview, error: previewError } = await supabase.functions.invoke('change-subscription-plan', { body: { mode: 'preview', planId, isAnnual } });
      if (previewError) {
        const body = await readError(previewError);
        throw new Error(body?.error === 'no_subscription' ? 'No active subscription was found. Open Settings → Billing, or contact support.' : functionErrorText(body, "We couldn't check this change. Your plan hasn't changed. Please try again later."));
      }
      // In the subscription's own currency (pounds keep exactly the format they always had).
      const money = (minor: number) => moneyText(Math.abs(minor), preview.currency);
      const per = preview.newInterval === 'year' ? 'year' : 'month';
      const due = Number(preview.amountDueNow) || 0;
      const dateText = (d?: string | null) => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'the end of your billing period';
      // Moving off an earlier price: say plainly that it ends and can't come back.
      const legacyLines = preview.legacyPriceEnds ? [
        '',
        `You're on an earlier price (${money(Number(preview.currentPrice) || 0)} per ${preview.currentInterval === 'year' ? 'year' : 'month'}). Changing plan or billing period moves you to today's price (${money(preview.newPrice)} per ${per}). Your earlier price can't be restored afterwards.`,
      ] : [];
      const message = [...(preview.scheduled ? [
        `Switch from ${preview.currentPlan ?? 'your current plan'} to ${preview.newPlan} (${money(preview.newPrice)} per ${per})?`,
        '',
        `This change starts on ${dateText(preview.effectiveDate)}, at the end of the period you've already paid for.`,
        `You keep ${preview.currentPlan ?? 'your current plan'} until then. Nothing is charged now, and there's no automatic refund or credit for unused time.`,
        'You can keep your current plan instead from Settings → Billing before that date.',
      ] : [
        `Switch from ${preview.currentPlan ?? 'your current plan'} to ${preview.newPlan} (${money(preview.newPrice)} per ${per})?`,
        '',
        'Your existing subscription is updated — no second subscription is created.',
        due > 0
          ? `You'll be charged ${money(due)} now for the rest of this billing period (the new price minus unused time on your current plan).`
          : 'Nothing extra is charged now.',
        preview.intervalChanges ? `Your billing period changes to ${per}ly, starting today.` : '',
        preview.cancelsPendingDowngrade ? 'Your pending downgrade will be cancelled.' : '',
        'If the payment fails, your current plan stays as it is.',
      ]), ...legacyLines].filter((l) => l !== undefined).join('\n');
      if (!window.confirm(message)) return;
      const requestId = crypto.randomUUID();
      const { data, error } = await supabase.functions.invoke('change-subscription-plan', { body: { planId, isAnnual, requestId } });
      if (error) {
        const body = await readError(error);
        throw new Error(functionErrorText(body, "Your plan hasn't changed. Please try again later."));
      }
      if (data?.scheduled) {
        toast({ title: 'Plan change scheduled', description: `You'll move to ${data?.newPlan ?? planName} on ${dateText(data?.effectiveDate)}. You keep your current plan until then.` });
        return;
      }
      await supabase.functions.invoke('check-subscription').catch(() => undefined);
      toast({ title: 'Plan changed', description: `You're now on ${data?.plan ?? planName}.` });
      window.location.reload();
    } catch (err: unknown) {
      toast({ title: 'Plan not changed', description: err instanceof Error ? err.message : 'Your plan hasn\'t changed. Please try again later.', variant: 'destructive' });
    } finally {
      changeLock.current = false;
      setCheckoutPlan(null);
    }
  };

  const handlePlanSelect = async (planId: string) => {
    if (!user) {
      toast({
        title: "Sign In Required",
        description: "Please sign in to subscribe to a plan.",
        variant: "destructive"
      });
      window.location.href = '/auth';
      return;
    }

    setCheckoutPlan(planId);
    try {
      // While USD pricing is off the request is exactly as before (the server would refuse USD anyway).
      const body = USD_PRICING_ENABLED ? { planId, isAnnual, currency } : { planId, isAnnual };
      const { data, error } = await supabase.functions.invoke('create-subscription-checkout', { body });

      if (error) {
        const context = (error as { context?: { text: () => Promise<string> } }).context;
        const details = context ? await context.text().catch(() => '') : '';
        if (isBillingLinkError(details)) {
          toast({ title: 'Billing account not linked', description: BILLING_LINK_ERROR, variant: 'destructive' });
          return;
        }
        if (details.includes('plan_not_available')) {
          toast({ title: 'Plan not available yet', description: "This plan can't be bought yet. Nothing has been charged. Please try again later.", variant: 'destructive' });
          return;
        }
        if (details.includes('already_subscribed')) {
          toast({
            title: 'You already have a subscription',
            description: 'Open Settings → Billing to change or cancel your current plan.',
            variant: 'destructive',
          });
          return;
        }
        // Phase 26: the function's own words, never the client's "non-2xx" text.
        let parsed: { error?: string; message?: string; currency?: string; currencyLocked?: boolean } | null = null;
        try { parsed = details ? JSON.parse(details) : null; } catch { parsed = null; }
        if (USD_PRICING_ENABLED && parsed?.currencyLocked && isPriceCurrency(parsed.currency)) setLockedCurrency(parsed.currency);
        throw new Error(functionErrorText(parsed, 'Checkout could not start. Nothing has been charged. Please try again later.'));
      }

      // The account is already billed in another currency: say so and show its prices before going to checkout.
      if (USD_PRICING_ENABLED && data?.currencyLocked && isPriceCurrency(data.currency) && data.currency !== currency) {
        setLockedCurrency(data.currency);
        toast({ title: billedInText(data.currency), description: 'Prices are now shown in that currency. Choose your plan again to continue.' });
        return;
      }
      if (data?.url) {
        window.location.href = data.url;
        return;
      }
      throw new Error('Could not start checkout');
    } catch (err: unknown) {
      toast({
        title: 'Checkout unavailable',
        description: err instanceof Error ? err.message : 'Please try again later.',
        variant: 'destructive',
      });
    } finally {
      setCheckoutPlan(null);
    }
  };


  const getCurrentPlanBadge = (planId: string) =>
    isCurrent(planId) ? <Badge className="absolute -top-1 -right-2">Your current plan</Badge> : null;

  return (
    <>
      <div className={variant === 'paywall' ? 'px-0 py-2' : 'py-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-br from-slate-50 to-blue-50'}>
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className={variant === 'paywall' ? 'text-center mb-8' : 'text-center mb-16'}>
          {variant === 'page' && (<>
          <div className="flex items-center justify-center gap-2 mb-4">
            <Sparkles className="h-8 w-8 text-blue-600" />
            <h2 className="text-4xl font-bold text-gray-900">
              Simple, Transparent Pricing
            </h2>
          </div>
          <p className="text-xl text-gray-600 max-w-3xl mx-auto mb-8">
 Choose the plan that fits your growth stage.
          </p>
          {trialDaysLeft !== null && (
            <p className="mx-auto mb-6 w-fit rounded-full bg-blue-100 px-4 py-1 text-sm font-medium text-blue-900">
              Free trial: {trialDaysLeft} {trialDaysLeft === 1 ? 'day' : 'days'} left
            </p>
          )}
          </>)}

          {/* Annual/Monthly Toggle */}
          <div className="flex items-center justify-center gap-4 mb-8">
            <span className={`text-lg font-medium ${!isAnnual ? 'text-gray-900' : 'text-gray-500'}`}>
              Monthly
            </span>
            <Switch
              checked={isAnnual}
              onCheckedChange={setIsAnnual}
              aria-label="Annual billing"
              className="data-[state=checked]:bg-blue-600"
            />
            <span className={`text-lg font-medium ${isAnnual ? 'text-gray-900' : 'text-gray-500'}`}>
              Annual
            </span>
          </div>
          {USD_PRICING_ENABLED && showCurrencySwitch && (
            <div role="radiogroup" aria-label="Currency" className="-mt-4 mb-6 inline-flex rounded-full border border-gray-200 bg-white p-1 text-sm">
              {OFFERED_CURRENCIES.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={currency === c} onClick={() => chooseCurrency(c)}
                  className={`rounded-full px-4 py-1 font-medium ${currency === c ? 'bg-blue-600 text-white' : 'text-gray-600 hover:text-gray-900'}`}>
                  {CURRENCY_LABEL[c]}
                </button>
              ))}
            </div>
          )}
          {fixedCurrency && <p className="-mt-4 mb-6 text-center text-sm text-gray-700" data-testid="billed-in">{billedInText(fixedCurrency)}</p>}
          {(!USD_PRICING_ENABLED || currency === 'gbp') && <GbpBillingNote className="-mt-4 mb-8 text-center" />}
        </div>

        {/* Pricing Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 relative">
          {plans.map((plan) => {
            const PlanIcon = plan.icon;
            const price = planPrice(plan, currency, isAnnual);
            
            return (
              <Card 
                key={plan.id} 
                className={`relative overflow-hidden transition-all duration-300 hover:shadow-2xl hover:scale-105 ${
                  plan.popular 
                    ? 'border-2 border-blue-500 shadow-xl' 
                    : 'border border-gray-200 hover:border-blue-300'
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-2 left-1/2 transform -translate-x-1/2 z-10">
                    <Badge className="bg-gradient-to-r from-blue-600 to-purple-600 text-white px-6 py-1 text-sm font-semibold">
                      <Sparkles className="h-3 w-3 mr-1" />
                      Most Popular
                    </Badge>
                  </div>
                )}

                {getCurrentPlanBadge(plan.id)}

                <div className={`h-2 bg-gradient-to-r ${plan.color}`} />
                
                <CardHeader className="text-center pb-6">
                  <div className={`mx-auto w-16 h-16 bg-gradient-to-r ${plan.color} rounded-full flex items-center justify-center mb-4`}>
                    <PlanIcon className="h-8 w-8 text-white" />
                  </div>
                  <CardTitle className="text-2xl font-bold text-gray-900">
                    {plan.name}
                  </CardTitle>
                  <CardDescription className="text-gray-600">
                    {plan.description}
                  </CardDescription>
                  
                  {/* Pricing */}
                   <div className="mt-6">
                     <div className="flex items-center justify-center gap-2">
                       <span className="text-4xl font-bold text-gray-900">
                         {USD_PRICING_ENABLED ? formatPlanPrice(price, currency) : <>£{price}</>}
                       </span>
                         <span className="text-sm text-gray-500">{isAnnual ? '/year' : '/month'}</span>
                      </div>
                      <p className="text-sm text-gray-500 mt-2">
                        {limitText(plan)}
                        <span className="block">{aiCreditsText(plan)}</span>
                        {isAnnual && <span className="block text-xs">Billed annually (2 months free)</span>}
                      </p>
                      {isCurrent(plan.id) && billing?.currentLegacy && billing.currentPrice != null && (
                        <p className="mt-2 rounded-md bg-blue-50 px-2 py-1 text-xs text-blue-900">
                          You pay {billing.currency && billing.currency !== 'gbp' ? moneyText(billing.currentPrice, billing.currency) : poundsText(billing.currentPrice)} per {billing.currentInterval ?? 'month'}, an earlier price you keep while you stay on this plan.
                        </p>
                      )}
                   </div>
                </CardHeader>

                <CardContent className="pt-0">
                  <Button 
                    onClick={() => (subscribed ? handlePlanChange(plan.id, plan.name) : handlePlanSelect(plan.id))}
                    disabled={checkoutPlan !== null || isCurrent(plan.id)}
                    aria-disabled={isCurrent(plan.id)}
                    className={`w-full mb-6 ${
                      plan.popular 
                        ? 'bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700' 
                        : plan.id === 'enterprise'
                        ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700'
                        : 'bg-gray-900 hover:bg-gray-800'
                    } text-white font-semibold py-3`}
                  >
                    {isCurrent(plan.id) ? 'Your current plan' : checkoutPlan === plan.id ? (subscribed ? 'Checking…' : 'Redirecting to checkout…') : subscribed ? `Switch to ${plan.name}` : plan.cta}
                  </Button>

                  <ul className="space-y-3">
                    {plan.features.map((feature, index) => (
                      <li key={index} className="flex items-start gap-3">
                        <Check className="h-5 w-5 text-green-500 flex-shrink-0 mt-0.5" />
                        <span className="text-sm text-gray-700">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {USD_PRICING_ENABLED && <p className="mt-8 text-center text-sm text-gray-600" data-testid="tax-note">{TAX_NOTE}</p>}
        <p className="mt-8 text-center text-sm text-gray-600">{SEAT_LIMITS_NOTE}</p>

        {variant === 'page' && (<>
        {/* FAQ Section */}
        <div className="mt-20 text-center">
          <h3 className="text-2xl font-bold text-gray-900 mb-8">
            Frequently Asked Questions
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            <div className="text-left">
              <h4 className="font-semibold text-gray-900 mb-2">{TOPUP_FAQ_QUESTION}</h4>
              <p className="text-gray-600">{TOPUP_FAQ_ANSWER}</p>
            </div>
            <div className="text-left">
              <h4 className="font-semibold text-gray-900 mb-2">
                Can I change plans anytime?
              </h4>
              <p className="text-gray-600">
                Yes. Choose "Switch to" on another plan — your existing subscription is changed, never duplicated. Upgrades start now and you pay the difference for the rest of the period. Downgrades start at the end of your paid period, with no charge now and no automatic refund or credit for unused time (your statutory rights are unaffected). To cancel, keep your current plan or update your card, use Settings → Billing.
              </p>
            </div>
            <div className="text-left">
              <h4 className="font-semibold text-gray-900 mb-2">
                Is there a free trial?
              </h4>
              <p className="text-gray-600">
                {TRIAL_FAQ_ANSWER}
              </p>
            </div>
            <div className="text-left">
              <h4 className="font-semibold text-gray-900 mb-2">{CURRENCY_FAQ_QUESTION}</h4>
              <p className="text-gray-600">{CURRENCY_FAQ_ANSWER}</p>
            </div>
            <div className="text-left">
              <h4 className="font-semibold text-gray-900 mb-2">
                Which plans include workflows?
              </h4>
              <p className="text-gray-600">
                {WORKFLOWS_FAQ_ANSWER}
              </p>
            </div>
            <div className="text-left">
              <h4 className="font-semibold text-gray-900 mb-2">
              What payment methods do you accept?
            </h4>
            <p className="text-gray-600">
              Subscriptions are billed securely by Stripe and accept all major credit and debit cards.
            </p>
            </div>
          </div>
        </div>

        {/* CTA Section */}
        <div className="mt-16 text-center">
          <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-2xl p-8 text-white">
            <h3 className="text-2xl font-bold mb-4">
              Ready to Scale Your Business?
            </h3>
            <p className="text-lg mb-6 opacity-90">
              Try every feature free for 14 days.
            </p>
            {!user ? (
              <Button asChild className="bg-white text-blue-600 hover:bg-gray-100 font-semibold px-8 py-3">
                <Link to="/auth?mode=signup">Start Your Free Trial</Link>
              </Button>
            ) : trialDaysLeft !== null ? (
              <p className="text-lg font-semibold">Free trial: {trialDaysLeft} {trialDaysLeft === 1 ? 'day' : 'days'} left. Choose a plan above to keep going after it ends.</p>
            ) : null}
          </div>
        </div>
        </>)}
      </div>

      </div>
    </>
  );
};

export default PricingPlans;