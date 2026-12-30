import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AqiSemicircleGauge } from '../components/MetricVisuals';
import { AtmosphericSphereFallback } from '../three/AtmosphericSphereFallback';

describe('ATMOS UI Components', () => {
  it('renders AQI gauge with standard label and category without color-only dependency', () => {
    render(
      <AqiSemicircleGauge
        aqiValue={168}
        standard="CPCB_IN"
        standardLabel="Indian CPCB NAQI"
        scaleRangeLabel="0–500"
        categoryLevel="moderate"
        categoryLabel="Moderate"
      />
    );

    expect(screen.getByText('168')).toBeInTheDocument();
    expect(screen.getByText(/Indian CPCB NAQI \(0–500\)/i)).toBeInTheDocument();
    expect(screen.getByText('Moderate')).toBeInTheDocument();
  });

  it('renders static SVG atmospheric fallback cleanly when WebGL is unavailable', () => {
    const { container } = render(
      <AtmosphericSphereFallback conditionGroup="rain" aqiValue={42} isDay />
    );
    expect(container.querySelector('svg')).toBeTruthy();
  });
});
