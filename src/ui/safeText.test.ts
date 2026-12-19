// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { safeText } from './safeText';

it('replaces existing markup with a literal text node', () => {
  const target = document.createElement('div');
  target.append(document.createElement('strong'));
  const input = '<img src=x onerror="alert(1)"> & <script>alert(2)</script>';
  safeText(target, input);
  expect(target.textContent).toBe(input);
  expect(target.childElementCount).toBe(0);
  safeText(target, '');
  expect(target.childNodes).toHaveLength(0);
});
