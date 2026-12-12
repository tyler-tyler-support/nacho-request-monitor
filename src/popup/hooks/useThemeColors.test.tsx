import { renderHook, act, waitFor } from '@testing-library/react';
import { useThemeColors } from './useThemeColors';

const setVars = (vars: Record<string, string>) => {
  for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
};

afterEach(() => document.documentElement.removeAttribute('style'));

describe('useThemeColors', () => {
  it('reads the theme colors from the CSS variables on <html> as hex', () => {
    setVars({ '--primary': '#112233', '--chart-2': '#445566', '--chart-3': '#778899', '--chart-4': '#aabbcc', '--chart-5': '#ddeeff' });
    const { result } = renderHook(() => useThemeColors());
    expect(result.current).toMatchObject({ primary: '#112233', chart1: '#112233', chart2: '#445566', chart5: '#ddeeff' });
  });

  it('converts non-hex CSS colors to hex through the browser', () => {
    setVars({ '--primary': 'rgb(255, 0, 128)' });
    const { result } = renderHook(() => useThemeColors());
    expect(result.current.primary).toBe('#ff0080');
  });

  it('falls back to black for missing variables', () => {
    const { result } = renderHook(() => useThemeColors());
    expect(result.current.primary).toBe('#000000');
    expect(result.current.chart3).toBe('#000000');
  });

  it('updates when the theme changes at runtime', async () => {
    setVars({ '--primary': '#111111' });
    const { result } = renderHook(() => useThemeColors());
    expect(result.current.primary).toBe('#111111');
    await act(async () => setVars({ '--primary': '#222222' }));
    await waitFor(() => expect(result.current.primary).toBe('#222222'));
  });
});
