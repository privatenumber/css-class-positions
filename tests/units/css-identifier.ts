import { describe, test, expect } from 'manten';
import { readCssEscape, readCssIdentifier } from '../../src/utils/css-chars.ts';

describe('css-identifier', () => {
	describe('readCssEscape', () => {
		test('simple character escape', () => {
			const result = readCssEscape(String.raw`\:`, 0);
			expect(result.value).toBe(':');
			expect(result.next).toBe(2);
		});

		test('hex escape 1 digit with trailing space', () => {
			// \31 → "1", space consumed
			const result = readCssEscape(String.raw`\31 rest`, 0);
			expect(result.value).toBe('1');
			expect(result.next).toBe(4); // past "31 "
		});

		test('hex escape 2 digits', () => {
			const result = readCssEscape(String.raw`\2d rest`, 0);
			expect(result.value).toBe('-');
			expect(result.next).toBe(4);
		});

		test('hex escape 4 digits', () => {
			const result = readCssEscape(String.raw`\00e9 rest`, 0);
			expect(result.value).toBe('\u00E9'); // é
			expect(result.next).toBe(6);
		});

		test('hex escape 6 digits (max)', () => {
			const result = readCssEscape(String.raw`\000041rest`, 0);
			expect(result.value).toBe('A');
			expect(result.next).toBe(7); // 6 hex digits, no trailing ws
		});

		test(String.raw`hex escape with \r\n trailing whitespace`, () => {
			const result = readCssEscape('\\41\r\nBC', 0);
			expect(result.value).toBe('A');
			expect(result.next).toBe(5); // past \r\n
		});

		test('backslash at EOF returns U+FFFD', () => {
			const result = readCssEscape('\\', 0);
			expect(result.value).toBe('\uFFFD');
			expect(result.next).toBe(1);
		});

		test('surrogate code point returns U+FFFD', () => {
			const result = readCssEscape(String.raw`\D800 `, 0);
			expect(result.value).toBe('\uFFFD');
		});

		test('zero code point returns U+FFFD', () => {
			const result = readCssEscape(String.raw`\0 `, 0);
			expect(result.value).toBe('\uFFFD');
		});

		test('escape at offset', () => {
			const result = readCssEscape(String.raw`abc\:def`, 3);
			expect(result.value).toBe(':');
			expect(result.next).toBe(5);
		});
	});

	describe('readCssIdentifier', () => {
		test('plain identifier', () => {
			const result = readCssIdentifier('foo-bar rest', 0);
			expect(result.name).toBe('foo-bar');
			expect(result.end).toBe(7);
		});

		test('identifier with simple escape', () => {
			const result = readCssIdentifier(String.raw`foo\:bar rest`, 0);
			expect(result.name).toBe('foo:bar');
		});

		test('identifier with hex escape', () => {
			// \31 23 → "123"
			const result = readCssIdentifier(String.raw`\31 23 rest`, 0);
			expect(result.name).toBe('123');
		});

		test('stops at non-identifier char', () => {
			const result = readCssIdentifier('foo.bar', 0);
			expect(result.name).toBe('foo');
			expect(result.end).toBe(3);
		});

		test('empty when starting at non-identifier', () => {
			const result = readCssIdentifier(';rest', 0);
			expect(result.name).toBe('');
			expect(result.end).toBe(0);
		});

		test('non-ASCII characters', () => {
			const result = readCssIdentifier('café rest', 0);
			expect(result.name).toBe('café');
		});

		test('reads from offset', () => {
			const result = readCssIdentifier('.button rest', 1);
			expect(result.name).toBe('button');
			expect(result.end).toBe(7);
		});

		test('multiple escapes', () => {
			const result = readCssIdentifier(String.raw`a\:b\:c rest`, 0);
			expect(result.name).toBe('a:b:c');
		});

		test('plain identifier has zero consumedNewlines', () => {
			const result = readCssIdentifier('foo-bar rest', 0);
			expect(result.consumedNewlines).toBe(0);
		});

		test('hex escape consuming newline reports consumedNewlines', () => {
			// \31 followed by \n — escape consumes the newline
			const result = readCssIdentifier('\\31\nbar rest', 0);
			expect(result.name).toBe('1bar');
			expect(result.consumedNewlines).toBe(1);
			expect(result.lastNewlineEndIndex).toBe(4); // index AFTER \n
		});

		test(String.raw`hex escape consuming \r\n reports one newline`, () => {
			const result = readCssIdentifier('\\41\r\nBC rest', 0);
			expect(result.name).toBe('ABC');
			expect(result.consumedNewlines).toBe(1);
		});

		test(String.raw`\r\n lastNewlineEndIndex is after \n`, () => {
			// \41\r\n — the end index should be past BOTH \r and \n
			const result = readCssIdentifier('\\41\r\nBC rest', 0);
			// \(0) 4(1) 1(2) \r(3) \n(4) B(5) — endIndex should be 5
			expect(result.lastNewlineEndIndex).toBe(5);
		});

		test(String.raw`\f lastNewlineEndIndex is after \f`, () => {
			const result = readCssIdentifier('\\41\fBC rest', 0);
			expect(result.consumedNewlines).toBe(1);
			// \(0) 4(1) 1(2) \f(3) B(4) — endIndex should be 4
			expect(result.lastNewlineEndIndex).toBe(4);
		});

		test('multiple escapes with newlines count all', () => {
			// Two escapes each consuming a newline
			const result = readCssIdentifier('\\31\n\\32\nrest', 0);
			expect(result.name).toBe('12rest');
			expect(result.consumedNewlines).toBe(2);
		});

		test('escaped dot in identifier', () => {
			const result = readCssIdentifier(String.raw`foo\.bar rest`, 0);
			expect(result.name).toBe('foo.bar');
		});

		test('ASCII prefix falls back to escaped slow path', () => {
			const result = readCssIdentifier(String.raw`foo\41bar rest`, 0);
			expect(result.name).toBe('foo䆺r');
			expect(result.end).toBe(9);
		});

		test('ASCII prefix falls back to non-ASCII slow path', () => {
			const result = readCssIdentifier('fooébar rest', 0);
			expect(result.name).toBe('fooébar');
			expect(result.end).toBe(7);
		});

		test(String.raw`ASCII prefix falls back when escape consumes \n`, () => {
			const result = readCssIdentifier('foo\\41\nbar rest', 0);
			expect(result.name).toBe('fooAbar');
			expect(result.consumedNewlines).toBe(1);
			expect(result.lastNewlineEndIndex).toBe(7);
		});
	});
});
