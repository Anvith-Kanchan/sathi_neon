jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    supportsOnDeviceRecognition: jest.fn(() => true),
    isRecognitionAvailable: jest.fn(() => true),
    getSupportedLocales: jest.fn(async () => ({ installedLocales: ['en-US'], supportedLocales: ['en-US'] })),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
    requestMicrophonePermissionsAsync: jest.fn(async () => ({ granted: true })),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
    androidTriggerOfflineModelDownload: jest.fn(async () => ({ status: 'opened_dialog' })),
  },
}));

import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { PartnerReplyPanel } from '../../src/components/PartnerReplyPanel';

const mockSpeechModule = (
  jest.requireMock('expo-speech-recognition') as {
    ExpoSpeechRecognitionModule: Record<string, jest.Mock>;
  }
).ExpoSpeechRecognitionModule;

describe('native partner response', () => {
  beforeEach(() => jest.clearAllMocks());

  it('keeps typed replies available without requesting microphone permission', async () => {
    const onDisplay = jest.fn();
    const view = await render(<PartnerReplyPanel onDisplay={onDisplay} />);
    await fireEvent.changeText(view.getByLabelText('Type or dictate a partner reply'), 'Thank you');
    await fireEvent.press(view.getByText('Display reply'));
    expect(onDisplay).toHaveBeenCalledWith('Thank you');
    expect(mockSpeechModule.requestMicrophonePermissionsAsync).not.toHaveBeenCalled();
  });

  it('requests microphone permission only when dictation is explicitly selected', async () => {
    const view = await render(<PartnerReplyPanel onDisplay={jest.fn()} />);
    await waitFor(() => expect(
      view.getByText(/on-device speech recognition is available|on-device English dictation is available/i),
    ).toBeTruthy());

    expect(mockSpeechModule.requestMicrophonePermissionsAsync).not.toHaveBeenCalled();
    await fireEvent.press(view.getByText('Dictate (optional)'));
    await waitFor(() => expect(mockSpeechModule.requestMicrophonePermissionsAsync).toHaveBeenCalledTimes(1));
    expect(mockSpeechModule.start).toHaveBeenCalledWith(expect.objectContaining({
      requiresOnDeviceRecognition: true,
      continuous: false,
      recordingOptions: { persist: false },
    }));
  });
});
