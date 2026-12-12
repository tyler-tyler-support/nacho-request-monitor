import { render } from '@testing-library/react';
import { ChartContainer } from './chart';

// jsdom has no layout engine, so this guards the classes that prevent a regression of #39:
// with `width: auto`, `aspect-video` + `min-h-*` makes Chrome derive the width from the clamped
// height (300px * 16/9 = 533px), overflowing narrow grid columns such as the 800px extension
// popup. An explicit full width stops that derivation.
describe('ChartContainer', () => {
  it('can shrink below the width implied by its aspect ratio', () => {
    const { container } = render(
      <ChartContainer config={{}} className="min-h-[300px]">
        <div />
      </ChartContainer>
    );
    const root = container.querySelector('[data-chart]') as HTMLElement;
    expect(root).toHaveClass('aspect-video');
    expect(root).toHaveClass('w-full');
    expect(root).toHaveClass('min-w-0');
  });

  it('lets callers override sizing classes', () => {
    const { container } = render(
      <ChartContainer config={{}} className="h-40 aspect-auto">
        <div />
      </ChartContainer>
    );
    const root = container.querySelector('[data-chart]') as HTMLElement;
    expect(root).toHaveClass('aspect-auto');
    expect(root).not.toHaveClass('aspect-video');
    expect(root).toHaveClass('w-full');
  });
});
