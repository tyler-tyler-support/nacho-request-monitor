import { useEffect, useState } from 'react';

// Helper to convert any color format to hex
const colorToHex = (color: string): string => {
  if (!color) return '#000000';

  // If already hex, return as-is
  if (color.startsWith('#')) return color;

  // Create a temporary element to compute the color
  const temp = document.createElement('div');
  temp.style.color = color;
  document.body.appendChild(temp);
  const computed = getComputedStyle(temp).color;
  document.body.removeChild(temp);

  // Parse rgb/rgba format
  const match = computed.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (match) {
    const r = parseInt(match[1]).toString(16).padStart(2, '0');
    const g = parseInt(match[2]).toString(16).padStart(2, '0');
    const b = parseInt(match[3]).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }

  return '#000000';
};

const getThemeColorsFromDOM = () => {
  const root = document.documentElement;
  const styles = getComputedStyle(root);

  return {
    primary: colorToHex(styles.getPropertyValue('--primary').trim()),
    chart1: colorToHex(styles.getPropertyValue('--chart-1').trim() || styles.getPropertyValue('--primary').trim()),
    chart2: colorToHex(styles.getPropertyValue('--chart-2').trim()),
    chart3: colorToHex(styles.getPropertyValue('--chart-3').trim()),
    chart4: colorToHex(styles.getPropertyValue('--chart-4').trim()),
    chart5: colorToHex(styles.getPropertyValue('--chart-5').trim()),
  };
};

export const useThemeColors = () => {
  const [colors, setColors] = useState(() => getThemeColorsFromDOM());

  useEffect(() => {
    // Update immediately on mount
    const newColors = getThemeColorsFromDOM();
    setColors(newColors);

    // Listen for theme changes
    const observer = new MutationObserver(() => {
      const updatedColors = getThemeColorsFromDOM();
      setColors(updatedColors);
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['style'],
    });

    // Also poll periodically in case mutations are missed
    const interval = setInterval(() => {
      const updatedColors = getThemeColorsFromDOM();
      setColors(updatedColors);
    }, 1000);

    return () => {
      observer.disconnect();
      clearInterval(interval);
    };
  }, []);

  return colors;
};
