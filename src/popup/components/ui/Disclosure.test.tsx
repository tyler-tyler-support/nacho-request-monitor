import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Disclosure } from './Disclosure';

describe('Disclosure', () => {
  it('shows the header and hides content while closed', () => {
    render(<Disclosure open={false} onToggle={() => {}} header="Details">Body</Disclosure>);
    expect(screen.getByRole('button', { name: /details/i })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Body')).not.toBeInTheDocument();
  });

  it('shows content and aria-expanded=true while open', () => {
    render(<Disclosure open onToggle={() => {}} header="Details">Body</Disclosure>);
    expect(screen.getByRole('button', { name: /details/i })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Body')).toBeInTheDocument();
  });

  it('calls onToggle when the header is clicked', async () => {
    const onToggle = jest.fn();
    render(<Disclosure open={false} onToggle={onToggle} header="Details">Body</Disclosure>);
    await userEvent.click(screen.getByRole('button', { name: /details/i }));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('renders rich header content left-aligned in a single row', () => {
    render(
      <Disclosure open={false} onToggle={() => {}} header={<><b>Title</b><span>3</span></>}>x</Disclosure>
    );
    const btn = screen.getByRole('button');
    expect(btn).toHaveTextContent('Title3');
    expect(btn.className).toMatch(/flex/);
    expect(btn.className).toMatch(/text-left/);
  });

  it('uses a horizontal (right→down) chevron when the chevron leads, vertical otherwise', () => {
    const { container, rerender } = render(
      <Disclosure open={false} onToggle={() => {}} header="H" chevronStart>x</Disclosure>
    );
    const icon = container.querySelector('forge-open-icon');
    expect(icon).toHaveAttribute('orientation', 'horizontal');
    expect(icon).toHaveAttribute('rotation', 'half'); // right → down (90°), not right → left
    rerender(<Disclosure open={false} onToggle={() => {}} header="H">x</Disclosure>);
    expect(container.querySelector('forge-open-icon')).not.toHaveAttribute('orientation', 'horizontal');
  });
});
