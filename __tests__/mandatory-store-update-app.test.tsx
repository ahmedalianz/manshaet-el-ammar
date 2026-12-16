import { expect, it, jest } from '@jest/globals';
import { Linking } from 'react-native';
import { MandatoryStoreUpdateApp } from '../src/features/updates/MandatoryStoreUpdateApp';
import { fireEvent, render, screen } from './helpers/render';
jest.mock('../src/features/updates/AppUpdatesWatcher', () => ({
  AppUpdatesWatcher: () => null,
}));
it('offers only Update, blocks Android Back, and keeps the gate after opening Play', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<MandatoryStoreUpdateApp />);
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(screen.queryByText('لاحقًا')).toBeNull();
  const modal = screen.getByTestId('mandatory-store-update-modal');
  await fireEvent(modal, 'requestClose');
  await fireEvent.press(screen.getByLabelText('حدّث الآن'));
  expect(open).toHaveBeenCalledWith(
    expect.stringContaining('com.ahmedalianz.manshaetelammar'),
  );
  expect(screen.getByLabelText('حدّث الآن')).toBeTruthy();
  open.mockRestore();
});
