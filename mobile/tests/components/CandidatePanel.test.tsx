import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { CandidatePanel } from '../../src/components/CandidatePanel';
import type { RecognitionDecision } from '../../../frontend/src/types/asl';

const decision = (status: RecognitionDecision['status']): RecognitionDecision => ({
  id: 'test-decision',
  timestampMs: 1,
  status,
  candidates: [
    { classIndex: 0, gloss: 'HELLO', englishLabel: 'Hello', probability: 0.82 },
    { classIndex: 1, gloss: 'THANKYOU', englishLabel: 'Thank you', probability: 0.12 },
    { classIndex: 2, gloss: 'PLEASE', englishLabel: 'Please', probability: 0.06 },
  ],
  top1Prob: 0.82,
  margin: 0.70,
  normEntropy: 0.28,
  trackingQuality: 0.9,
  inferenceMs: 2,
  source: 'live-webcam',
  reason: 'The prediction did not pass the uncertainty checks.',
});

describe('native candidate review', () => {
  it('does not append an unconfirmed candidate just because it is shown', async () => {
    const confirm = jest.fn();
    const view = await render(<CandidatePanel decision={decision('CONFIDENT')} onConfirm={confirm} onDismiss={jest.fn()} />);
    expect(view.getByText('Hello')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
  });

  it('requires a deliberate tap before confirming the top candidate', async () => {
    const confirm = jest.fn();
    const view = await render(<CandidatePanel decision={decision('CONFIDENT')} onConfirm={confirm} onDismiss={jest.fn()} />);
    await fireEvent.press(view.getByText('Confirm Hello'));
    expect(confirm).toHaveBeenCalledWith('HELLO', 'Hello', 0.82, false);
  });

  it('shows abstention and still allows explicit selection of an alternative', async () => {
    const confirm = jest.fn();
    const view = await render(<CandidatePanel decision={decision('UNCERTAIN')} onConfirm={confirm} onDismiss={jest.fn()} />);
    expect(view.getByText('ABSTAINED')).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
    await fireEvent.press(view.getByLabelText('Select Thank you as a manual correction'));
    expect(confirm).toHaveBeenCalledWith('THANKYOU', 'Thank you', 0.12, true);
  });
});
