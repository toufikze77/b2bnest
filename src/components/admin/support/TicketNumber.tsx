// docs/admin-tickets: a platform ticket number (BN-000123), in monospace, with a copy button.
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export default function TicketNumber({ value, className }: { value: string; className?: string }) {
  const { toast } = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast({ title: `Copied ${value}` });
    } catch {
      toast({ title: 'Could not copy', description: `Select ${value} and copy it by hand.`, variant: 'destructive' });
    }
  };
  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <span className="whitespace-nowrap font-mono text-sm" data-testid="ticket-number">{value}</span>
      <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={copy} aria-label={`Copy ticket number ${value}`}>
        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
      </Button>
    </span>
  );
}
