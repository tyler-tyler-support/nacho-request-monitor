import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button } from './Button';
import { Badge } from './Badge';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './Table';

describe('Forge-backed Button', () => {
  it('renders a native button inside a forge-button and fires onClick', async () => {
    const onClick = jest.fn();
    const { container } = render(<Button onClick={onClick}>Save</Button>);
    const host = container.querySelector('forge-button');
    expect(host).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['default', 'filled', 'primary'],
    ['outline', 'outlined', 'primary'],
    ['secondary', 'tonal', 'secondary'],
    ['ghost', 'text', 'primary'],
    ['link', 'link', 'primary'],
    ['destructive', 'filled', 'error'],
  ] as const)('maps variant %s to forge variant %s / theme %s', (variant, forgeVariant, theme) => {
    const { container } = render(<Button variant={variant}>x</Button>);
    const host = container.querySelector('forge-button')!;
    expect(host.getAttribute('variant')).toBe(forgeVariant);
    expect(host.getAttribute('theme')).toBe(theme);
  });

  it('uses dense for sm size and marks the host disabled', () => {
    const { container } = render(<Button size="sm" disabled>x</Button>);
    const host = container.querySelector('forge-button')!;
    expect(host.hasAttribute('dense')).toBe(true);
    expect(host.hasAttribute('disabled')).toBe(true);
  });

  it('does not fire onClick while disabled', async () => {
    const onClick = jest.fn();
    render(<Button disabled onClick={onClick}>Save</Button>);
    await userEvent.click(screen.getByText('Save'));
    expect(onClick).not.toHaveBeenCalled();
  });

  // Forge v3 makes the host the button; a nested native <button> gave two tab stops and
  // an axe nested-interactive violation (#75).
  it('is the only interactive element: no nested native button', () => {
    const { container } = render(<Button>Save</Button>);
    expect(container.querySelector('forge-button button')).toBeNull();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});

describe('Forge-backed Badge', () => {
  it('renders a forge-badge with the text', () => {
    const { container } = render(<Badge variant="success">200</Badge>);
    const el = container.querySelector('forge-badge')!;
    expect(el).toHaveTextContent('200');
    expect(el.getAttribute('theme')).toBe('success');
  });

  it.each([
    ['error', 'danger'],
    ['warning', 'warning'],
    ['secondary', 'secondary'],
    ['default', 'default'],
  ] as const)('maps %s to forge theme %s', (variant, theme) => {
    const { container } = render(<Badge variant={variant}>x</Badge>);
    expect(container.querySelector('forge-badge')!.getAttribute('theme')).toBe(theme);
  });
});

describe('Forge-styled Table', () => {
  it('renders a native table with Forge table classes and keeps semantics', async () => {
    const onSort = jest.fn();
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead onClick={onSort}>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>200</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );
    const table = screen.getByRole('table');
    expect(table).toHaveClass('forge-table');
    expect(screen.getByRole('columnheader', { name: 'Status' })).toHaveClass('forge-table-head__cell');
    expect(screen.getByRole('cell', { name: '200' })).toHaveClass('forge-table-cell');
    await userEvent.click(screen.getByRole('columnheader', { name: 'Status' }));
    expect(onSort).toHaveBeenCalled();
  });
});
