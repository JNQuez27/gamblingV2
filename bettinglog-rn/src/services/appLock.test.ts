import { checkNewSecret } from './appLock';

jest.mock('expo-secure-store', () => ({}));
jest.mock('expo-crypto', () => ({}));

test('PIN must be 4-6 digits', () => {
  expect(checkNewSecret('pin', '1234')).toBeNull();
  expect(checkNewSecret('pin', '123456')).toBeNull();
  expect(checkNewSecret('pin', '123')).not.toBeNull();
  expect(checkNewSecret('pin', '12a4')).not.toBeNull();
});

test('pattern needs 4+ dots', () => {
  expect(checkNewSecret('pattern', '0-1-2-5')).toBeNull();
  expect(checkNewSecret('pattern', '0-1-2')).not.toBeNull();
});

test('password needs 6+ chars with letters and numbers', () => {
  expect(checkNewSecret('password', 'abc123')).toBeNull();
  expect(checkNewSecret('password', 'abcdef')).not.toBeNull();
  expect(checkNewSecret('password', '123456')).not.toBeNull();
  expect(checkNewSecret('password', 'a1')).not.toBeNull();
});
