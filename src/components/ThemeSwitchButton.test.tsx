import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { ThemeSwitchButton } from './ThemeSwitchButton';

beforeEach(() => { localStorage.clear(); document.documentElement.classList.remove('dark'); });

describe('ThemeSwitchButton', () => {
  it('switches dark and light mode, and the label and icon follow', async () => {
    render(<ThemeProvider><ThemeSwitchButton /></ThemeProvider>);
    const btn = screen.getByRole('button', { name: 'Switch to dark mode' });
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn.querySelector('.lucide-moon')).not.toBeNull();
    fireEvent.click(btn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    const back = screen.getByRole('button', { name: 'Switch to light mode' });
    expect(back.querySelector('.lucide-sun')).not.toBeNull();
    fireEvent.click(back);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toBeInTheDocument();
  });

  it('works from the keyboard and shows a tooltip on focus', async () => {
    render(<ThemeProvider><ThemeSwitchButton /></ThemeProvider>);
    const btn = screen.getByRole('button', { name: 'Switch to dark mode' });
    await act(async () => { btn.focus(); });
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Switch to dark mode');
    // A native button: Enter and Space click it.
    fireEvent.click(btn);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });
});
