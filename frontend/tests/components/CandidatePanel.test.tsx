import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CandidatePanel } from '../../src/components/CandidatePanel';
import type { RecognitionDecision } from '../../src/types/asl';

describe('CandidatePanel', () => {
  it('requires explicit confirmation click before adding recognized sign', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onDismiss = vi.fn();

    const decision: RecognitionDecision = {
      id: 'd1',
      timestampMs: 1000,
      status: 'CONFIDENT',
      candidates: [
        { classIndex: 5, gloss: 'HELP', englishLabel: 'Help', probability: 0.94 },
        { classIndex: 6, gloss: 'WATER', englishLabel: 'Water', probability: 0.03 },
        { classIndex: 1, gloss: 'THANKYOU', englishLabel: 'Thank you', probability: 0.02 },
      ],
      top1Prob: 0.94,
      margin: 0.91,
      normEntropy: 0.12,
      trackingQuality: 0.9,
      inferenceMs: 4.1,
      source: 'sample-replay',
      reason: 'Passed checks',
    };

    render(
      <CandidatePanel
        decision={decision}
        isSigning={false}
        onConfirm={onConfirm}
        onDismiss={onDismiss}
      />,
    );

    expect(onConfirm).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /Confirm & Add to Transcript/i }));
    expect(onConfirm).toHaveBeenCalledWith('HELP', 'Help', 0.94, false);
  });
});
