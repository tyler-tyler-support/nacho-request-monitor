import { render, screen } from '@testing-library/react';
import { MonitoringStatus } from './MonitoringStatus';

describe('MonitoringStatus', () => {
  it('shows the monitored hostname when a domain is selected', () => {
    render(<MonitoringStatus domain="demo.data.socrata.com" loaded />);
    expect(screen.getByText(/monitoring:/i)).toBeInTheDocument();
    expect(screen.getByText('demo.data.socrata.com')).toBeInTheDocument();
  });

  it('shows Loading... only while the first domain lookup is in flight', () => {
    render(<MonitoringStatus domain={null} loaded={false} />);
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('shows an empty state, not Loading..., once the lookup finished with no domain (#41)', () => {
    render(<MonitoringStatus domain={null} loaded />);
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
    expect(screen.getByText(/no socrata site detected/i)).toBeInTheDocument();
    expect(screen.getByText(/open one to start/i)).toBeInTheDocument();
    // short enough to stay on one line next to the stats in the 800px popup
    expect(screen.getByText(/no socrata site detected/i).parentElement?.textContent?.length).toBeLessThan(50);
  });

  it('treats an empty-string domain like no domain', () => {
    render(<MonitoringStatus domain="" loaded />);
    expect(screen.getByText(/no socrata site detected/i)).toBeInTheDocument();
  });
});
