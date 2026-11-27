import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { reportSave } from '@/lib/storageHealth';
import { StorageFullNotice } from './StorageFullNotice';

afterEach(() => reportSave(true));

it('shows the notice only while saving fails', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  render(<StorageFullNotice />);
  expect(screen.queryByText(/not being saved/i)).toBeNull();
  act(() => reportSave(false));
  expect(screen.getByText('Changes in this demo are not being saved (browser storage is full).')).toBeTruthy();
  act(() => reportSave(true));
  expect(screen.queryByText(/not being saved/i)).toBeNull();
});
