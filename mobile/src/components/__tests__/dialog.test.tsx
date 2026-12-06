import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {}) },
}));

import { DialogHost, __resetDialogs, appAlert, choose, confirm } from '../Dialog';

const texts = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAll(n => typeof n.props.children === 'string').map(n => n.props.children as string);
const press = (r: ReactTestRenderer.ReactTestRenderer, label: string) =>
  act(() => r.root.find(n => n.props.accessibilityRole === 'button' && n.props.accessibilityLabel === label).props.onPress());

afterEach(() => act(() => __resetDialogs()));

test('shows queued dialogs one after another and runs the button callback', async () => {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    r = ReactTestRenderer.create(<DialogHost />);
  });
  const onPress = jest.fn();
  await act(async () => {
    appAlert('Pierwszy', 'treść', [{ text: 'Dalej', onPress }]);
    appAlert('Drugi');
  });
  expect(texts(r)).toContain('Pierwszy');
  expect(texts(r)).not.toContain('Drugi');
  await press(r, 'Dalej');
  expect(onPress).toHaveBeenCalled();
  expect(texts(r)).toContain('Drugi');
  await press(r, 'OK');
  expect(r.toJSON()).toBeNull();
});

test('confirm and choose resolve with the picked answer', async () => {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await act(async () => {
    r = ReactTestRenderer.create(<DialogHost />);
  });
  let c!: Promise<boolean>;
  await act(async () => {
    c = confirm({ title: 'Usunąć?', confirmText: 'Usuń', destructive: true });
  });
  await press(r, 'Usuń');
  await expect(c).resolves.toBe(true);

  let ch!: Promise<string | null>;
  await act(async () => {
    ch = choose({ title: 'Powód', options: ['A', 'B'] });
  });
  await press(r, 'Anuluj');
  await expect(ch).resolves.toBeNull();
});
