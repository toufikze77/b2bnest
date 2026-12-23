// The one dark / light mode switch, used in the public Header and the signed-in top bar (AppShell), so the two cannot
// drift. A crescent moon in light mode, a sun in dark mode; the label says what a click does.
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';

const themeSwitchLabel = (theme: string) => (theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');

export function ThemeSwitchButton({ className }: { className?: string }) {
  const { theme, toggleTheme } = useTheme();
  const label = themeSwitchLabel(theme);
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button type="button" variant="ghost" size="icon" onClick={toggleTheme} aria-label={label} className={cn('h-10 w-10', className)}>
            {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
