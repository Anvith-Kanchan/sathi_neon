import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { PartnerReplyPanel } from '../../src/components/PartnerReplyPanel';

const mockSpeechModule = {
  supportsOnDeviceRecognition: jest.fn(() => true),
  isRecognitionAvailable: jest.fn(() => true),
  getSupportedLocales: jest.fn(async () => ({ installedLocales: ['en-US'], supportedLocales: ['en-US'] })),
  addListener: jest.fn(() => ({ remove: jest.fn() })),
  requestMicrophonePermissionsAsync: jest.fn(async () => ({ granted: true })),
  start: jest.fn(),
  stop: jest.fn(),
  abort: jest.fn(),
  androidTriggerOfflineModelDownload: jest.fn(async () => ({ status: 'opened_dialog' })),
};
jest.mock('expo-speech-recognition', () => ({ ExpoSpeechRecognitionModule: mockSpeechModule }));

describe('native partner response', () => {
  beforeEach(() => jest.clearAllMocks());

  it('keeps typed replies available without requesting microphone permission', () => {
    const onDisplay = jest.fn();
    render(<PartnerReplyPanel onDisplay={onDisplay} />);
    fireEvent.changeText(screen.getByLabelText('Type or dictate a partner reply'), 'Thank you');
    fireEvent.press(screen.getByText('Display reply'));
    expect(onDisplay).toHaveBeenCalledWith('Thank you');
    expect(mockSpeechModule.requestMicrophonePermissionsAsync).not.toHaveBeenCalled();
  });

  it('requests microphone permission only when dictation is explicitly selected', async () => {
    render(<PartnerReplyPanel onDisplay={jest.fn()} />);
    expect(mockSpeechModule.requestMicrophonePermissionsAsync).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText('Dictate (optional)'));
    await waitFor(() => expect(mockSpeechModule.requestMicrophonePermissionsAsync).toHaveBeenCalledTimes(1));
    expect(mockSpeechModule.start).toHaveBeenCalledWith(expect.objectContaining({
      requiresOnDeviceRecognition: true,
      continuous: false,
      recordingOptions: { persist: false },
    }));
  });
});
