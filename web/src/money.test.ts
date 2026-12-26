import { describe, expect, it } from 'vitest';
import { moneyToText, textToMoney } from './money';

describe('money', () => {
  it('reads amounts exactly', () => {
    expect(textToMoney('50', 'GBP')).toBe(5000);
    expect(textToMoney('0.1', 'GBP')).toBe(10);
    expect(textToMoney('19.99', 'USD')).toBe(1999);
    expect(textToMoney(' 1,250.50 ', 'USD')).toBe(125050);
    expect(textToMoney('0', 'USD')).toBe(0);
  });

  it('follows the currency', () => {
    expect(textToMoney('500', 'JPY')).toBe(500);
    expect(textToMoney('500.5', 'JPY')).toBeNull();
    expect(textToMoney('1.234', 'KWD')).toBe(1234);
  });

  it('refuses anything unclear', () => {
    for (const text of ['', '-5', '1,25', '12.345', 'abc', '1e5', '5 pounds', '99999999999999999']) {
      expect(textToMoney(text, 'GBP'), text).toBeNull();
    }
  });

  it('writes what it can read back', () => {
    for (const minor of [0, 1, 99, 100, 123456789]) {
      expect(textToMoney(moneyToText(minor, 'GBP'), 'GBP')).toBe(minor);
    }
  });
});
