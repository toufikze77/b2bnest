import React, { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { Mail, Send } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

/** Subject options, in this order. The chosen label is what gets sent, or the typed text for "Other". */
const SUBJECT_OPTIONS = [
  'Account and sign-in',
  'Billing and plans',
  'Technical problem',
  'Feature request',
  'Security concern',
  'Other',
] as const;
const OTHER = 'Other';
const SUBJECT_MAX = 200; // the same limit the send-contact-email function applies

const contactSchema = z
  .object({
    name: z.string().min(2, 'Name must be at least 2 characters'),
    email: z.string().email('Please enter a valid email address'),
    subjectChoice: z.string().refine((v) => (SUBJECT_OPTIONS as readonly string[]).includes(v), 'Please choose a subject'),
    subjectOther: z.string().optional(),
    message: z.string().min(10, 'Message must be at least 10 characters'),
  })
  .superRefine((data, ctx) => {
    if (data.subjectChoice !== OTHER) return;
    const other = (data.subjectOther ?? '').trim();
    if (!other) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['subjectOther'], message: 'Please tell us the subject' });
    else if (other.length > SUBJECT_MAX) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['subjectOther'], message: `Subject must be ${SUBJECT_MAX} characters or fewer` });
  });

type ContactFormData = z.infer<typeof contactSchema>;
const EMPTY: ContactFormData = { name: '', email: '', subjectChoice: '', subjectOther: '', message: '' };

const ContactForm = () => {
  const { toast } = useToast();
  // The send-contact-email function only accepts signed-in callers (it refuses anonymous requests).
  const { user } = useAuth();
  const {
    register,
    control,
    handleSubmit,
    setFocus,
    watch,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<ContactFormData>({
    resolver: zodResolver(contactSchema),
    defaultValues: EMPTY,
  });
  const isOther = watch('subjectChoice') === OTHER;

  // Choosing "Other" moves focus to the new text box.
  useEffect(() => {
    if (isOther) setFocus('subjectOther');
  }, [isOther, setFocus]);

  const onSubmit = async ({ subjectChoice, subjectOther, ...rest }: ContactFormData) => {
    try {
      // The function call is unchanged: subject is one string.
      const subject = subjectChoice === OTHER ? (subjectOther ?? '').trim() : subjectChoice;
      const { error } = await supabase.functions.invoke('send-contact-email', {
        body: { ...rest, subject },
      });

      if (error) {
        throw error;
      }

      toast({
        title: 'Message sent successfully!',
        description: 'We\'ll get back to you as soon as possible.',
      });
      
      reset(EMPTY);
    } catch (error) {
      console.error('Error sending contact form:', error);
      toast({
        title: 'Error sending message',
        description: 'Please try again later or contact us directly.',
        variant: 'destructive',
      });
    }
  };

  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader className="text-center">
        <div className="mx-auto bg-blue-100 p-3 rounded-full w-16 h-16 flex items-center justify-center mb-4">
          <Mail className="h-8 w-8 text-blue-600" />
        </div>
        <CardTitle className="text-2xl">Get in Touch</CardTitle>
        <CardDescription>
          We'd love to hear from you. Send us a message and we'll reply as soon as we can.
        </CardDescription>
        {!user && (
          <p role="note" className="mt-3 rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground">
            You need to be signed in to send a message from this form. If you can't sign in, email{' '}
            <a href="mailto:support@b2bnest.online" className="font-medium text-primary underline underline-offset-2">support@b2bnest.online</a>.
          </p>
        )}
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name">Name *</Label>
              <Input
                id="name"
                {...register('name')}
                placeholder="Your full name"
                className={errors.name ? 'border-red-500' : ''}
              />
              {errors.name && (
                <p className="text-sm text-red-600">{errors.name.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email *</Label>
              <Input
                id="email"
                type="email"
                {...register('email')}
                placeholder="your.email@example.com"
                className={errors.email ? 'border-red-500' : ''}
              />
              {errors.email && (
                <p className="text-sm text-red-600">{errors.email.message}</p>
              )}
            </div>
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="subject">Subject *</Label>
            <Controller
              control={control}
              name="subjectChoice"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger
                    id="subject"
                    ref={field.ref}
                    onBlur={field.onBlur}
                    aria-invalid={errors.subjectChoice ? true : undefined}
                    aria-describedby={errors.subjectChoice ? 'subject-error' : undefined}
                    className={errors.subjectChoice ? 'border-red-500' : ''}
                  >
                    <SelectValue placeholder="What is this about?" />
                  </SelectTrigger>
                  <SelectContent
                    // Let the "Other" text box keep focus instead of returning it to this list.
                    onCloseAutoFocus={(e) => { if (isOther) e.preventDefault(); }}
                  >
                    {SUBJECT_OPTIONS.map((label) => (
                      <SelectItem key={label} value={label}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.subjectChoice && (
              <p id="subject-error" className="text-sm text-red-600">{errors.subjectChoice.message}</p>
            )}
          </div>

          {isOther && (
            <div className="space-y-2">
              <Label htmlFor="subject-other">Tell us the subject *</Label>
              <Input
                id="subject-other"
                {...register('subjectOther')}
                autoComplete="off"
                maxLength={SUBJECT_MAX}
                aria-invalid={errors.subjectOther ? true : undefined}
                aria-describedby={errors.subjectOther ? 'subject-other-error' : undefined}
                className={errors.subjectOther ? 'border-red-500' : ''}
              />
              {errors.subjectOther && (
                <p id="subject-other-error" className="text-sm text-red-600">{errors.subjectOther.message}</p>
              )}
            </div>
          )}
          
          <div className="space-y-2">
            <Label htmlFor="message">Message *</Label>
            <Textarea
              id="message"
              {...register('message')}
              placeholder="Tell us more about your inquiry..."
              rows={6}
              className={errors.message ? 'border-red-500' : ''}
            />
            {errors.message && (
              <p className="text-sm text-red-600">{errors.message.message}</p>
            )}
          </div>
          
          <Button 
            type="submit" 
            className="w-full" 
            disabled={isSubmitting || !user}
          >
            {isSubmitting ? (
              <>Sending...</>
            ) : (
              <>
                <Send className="h-4 w-4 mr-2" />
                Send Message
              </>
            )}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
};

export default ContactForm;