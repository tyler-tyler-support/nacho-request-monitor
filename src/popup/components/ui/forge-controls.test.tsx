import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IconButton } from './IconButton';
import { TextField } from './TextField';
import { SelectField } from './SelectField';
import { Switch } from './Switch';
import { Card } from './Card';
import { Dialog } from './Dialog';
import { Tabs } from './Tabs';

describe('IconButton', () => {
  it('is a labelled forge-icon-button host (no nested native button) and fires onClick', async () => {
    const onClick = jest.fn();
    const { container } = render(<IconButton label="Refresh" onClick={onClick}><svg /></IconButton>);
    expect(container.querySelector('forge-icon-button')).not.toBeNull();
    expect(container.querySelector('forge-icon-button button')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(onClick).toHaveBeenCalled();
  });

  it('does not fire onClick while disabled', async () => {
    const onClick = jest.fn();
    const { container } = render(<IconButton label="Refresh" disabled onClick={onClick}><svg /></IconButton>);
    expect(container.querySelector('forge-icon-button')!.hasAttribute('disabled')).toBe(true);
    await userEvent.click(screen.getByLabelText('Refresh'));
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe('TextField', () => {
  it('wraps a native input in forge-text-field, keeps value/onChange, links the label', async () => {
    const onChange = jest.fn();
    const { container } = render(<TextField label="URL" value="a" onChange={onChange} placeholder="p" />);
    expect(container.querySelector('forge-text-field')).not.toBeNull();
    const input = screen.getByLabelText('URL') as HTMLInputElement;
    expect(input.value).toBe('a');
    await userEvent.type(input, 'b');
    expect(onChange).toHaveBeenCalled();
  });
  it('works without a label', () => {
    render(<TextField aria-label="Name" defaultValue="x" />);
    expect(screen.getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
  });
});

describe('SelectField', () => {
  it('wraps a native select in forge-field and reports changes', async () => {
    const onChange = jest.fn();
    const { container } = render(
      <SelectField aria-label="Group" value="a" onChange={onChange}>
        <option value="a">A</option>
        <option value="b">B</option>
      </SelectField>
    );
    expect(container.querySelector('forge-field')).not.toBeNull();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Group' }), 'b');
    expect(onChange).toHaveBeenCalled();
  });
});

describe('Switch', () => {
  it('sets checked and reports forge change events', () => {
    const onCheckedChange = jest.fn();
    const { container } = render(<Switch aria-label="Enable" checked={false} onCheckedChange={onCheckedChange} />);
    const el = container.querySelector('forge-switch') as HTMLElement & { on?: boolean };
    expect(el).not.toBeNull();
    expect(el.getAttribute('aria-label')).toBe('Enable');
    el.on = true;
    fireEvent(el, new Event('change'));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });
});

describe('Card', () => {
  it('renders children in forge-card', () => {
    const { container } = render(<Card>hello</Card>);
    expect(container.querySelector('forge-card')).toHaveTextContent('hello');
  });
});

describe('Dialog', () => {
  it('reflects open, renders label/children, and calls onClose on forge close', () => {
    const onClose = jest.fn();
    const { container } = render(<Dialog open label="New theme" onClose={onClose}>body</Dialog>);
    const el = container.querySelector('forge-dialog') as HTMLElement & { open?: boolean };
    expect(el.hasAttribute('open')).toBe(true);
    expect(el.getAttribute('label')).toBe('New theme');
    expect(el).toHaveTextContent('body');
    fireEvent(el, new Event('forge-dialog-close'));
    expect(onClose).toHaveBeenCalled();
  });
  it('renders nothing visible when closed', () => {
    const { container } = render(<Dialog open={false} label="x" onClose={jest.fn()}>body</Dialog>);
    expect(container.querySelector('forge-dialog')!.hasAttribute('open')).toBe(false);
  });
});

describe('Tabs', () => {
  it('renders tabs, marks the selected one and calls onValueChange on click', async () => {
    const onValueChange = jest.fn();
    const { container } = render(
      <Tabs
        value="errors"
        onValueChange={onValueChange}
        items={[{ value: 'errors', label: 'Errors' }, { value: 'success', label: 'Success' }]}
      />
    );
    expect(container.querySelector('forge-tab-bar')).not.toBeNull();
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByText('Success'));
    expect(onValueChange).toHaveBeenCalledWith('success');
  });
});
