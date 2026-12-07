import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { ClearSignCamera } from '../../src/components/ClearSignCamera';

jest.mock('react-native-vision-camera', () => {
  const React = require('react');
  const ReactNative = require('react-native');
  return {
    Camera: (props: Record<string, unknown>) => React.createElement(ReactNative.View, { testID: 'native-camera', ...props }),
    VisionCameraProxy: {
      initFrameProcessorPlugin: jest.fn(() => ({ call: jest.fn(() => ({ pose: [], hands: [] })) })),
    },
    useCameraDevice: (position: string) => ({ id: position, position }),
    useCameraPermission: () => ({ hasPermission: true, requestPermission: jest.fn(async () => true) }),
    useFrameProcessor: (callback: Function) => callback,
  };
});

jest.mock('react-native-worklets-core', () => ({
  useRunOnJS: (callback: Function) => callback,
}));

jest.mock('expo-router', () => {
  const React = require('react');
  return { useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]) };
});

describe('native ClearSign camera lifecycle', () => {
  it('requests start explicitly and supports pause, resume and stop', async () => {
    const onFrame = jest.fn();
    const onReset = jest.fn();
    const onError = jest.fn();
    const onActiveChange = jest.fn();
    const onPausedChange = jest.fn();

    const view = await render(
      <ClearSignCamera
        showLandmarks
        onFrame={onFrame}
        onReset={onReset}
        onError={onError}
        onActiveChange={onActiveChange}
        onPausedChange={onPausedChange}
      />,
    );

    expect(view.queryByTestId('native-camera')).toBeNull();
    await fireEvent.press(view.getByRole('button', { name: 'Start live camera translation' }));
    await waitFor(() => expect(view.getByTestId('native-camera')).toBeTruthy());
    expect(onActiveChange).toHaveBeenLastCalledWith(true);

    await fireEvent.press(view.getByRole('button', { name: 'Pause camera tracking' }));
    await waitFor(() => expect(view.queryByTestId('native-camera')).toBeNull());
    expect(view.getByText('Tracking paused')).toBeTruthy();
    expect(onPausedChange).toHaveBeenLastCalledWith(true);
    expect(onActiveChange).toHaveBeenLastCalledWith(false);
    expect(onReset).toHaveBeenLastCalledWith('tracking paused');

    await fireEvent.press(view.getByRole('button', { name: 'Resume camera tracking' }));
    await waitFor(() => expect(view.getByTestId('native-camera')).toBeTruthy());
    expect(onPausedChange).toHaveBeenLastCalledWith(false);
    expect(onActiveChange).toHaveBeenLastCalledWith(true);
    expect(onReset).toHaveBeenLastCalledWith('tracking resumed');

    await fireEvent.press(view.getByRole('button', { name: 'Stop camera and tracking' }));
    await waitFor(() => expect(view.queryByTestId('native-camera')).toBeNull());
    expect(onActiveChange).toHaveBeenLastCalledWith(false);
    expect(onPausedChange).toHaveBeenLastCalledWith(false);
  });

  it('switches between front and rear camera without mixing capture sessions', async () => {
    const onReset = jest.fn();
    const view = await render(
      <ClearSignCamera showLandmarks onFrame={jest.fn()} onReset={onReset} onError={jest.fn()} />,
    );
    await fireEvent.press(view.getByRole('button', { name: 'Start live camera translation' }));
    await waitFor(() => expect(view.getByTestId('native-camera')).toBeTruthy());
    await fireEvent.press(view.getByRole('button', { name: 'Switch to rear camera' }));
    await waitFor(() => expect(onReset).toHaveBeenCalledWith('new camera session'));
    expect(view.getByRole('button', { name: 'Switch to front camera' })).toBeTruthy();
  });
});
