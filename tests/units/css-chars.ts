import { describe, test, expect } from 'manten';
import {
	isAsciiHexDigit,
	isCssWhitespace,
	isIdentifierStart,
	isIdentifierChar,
	isNewline,
	isUrlStart,
	startsWithIgnoreAsciiCase,
	peekPastTrivia,
	isLessMixinStatement,
} from '../../src/utils/css-chars.ts';

describe('css-chars', () => {
	describe('isAsciiHexDigit', () => {
		test('accepts 0-9', () => {
			for (let i = 48; i <= 57; i += 1) {
				expect(isAsciiHexDigit(i)).toBe(true);
			}
		});

		test('accepts a-f', () => {
			for (let i = 97; i <= 102; i += 1) {
				expect(isAsciiHexDigit(i)).toBe(true);
			}
		});

		test('accepts A-F', () => {
			for (let i = 65; i <= 70; i += 1) {
				expect(isAsciiHexDigit(i)).toBe(true);
			}
		});

		test('rejects g, G, and boundary chars', () => {
			expect(isAsciiHexDigit(103)).toBe(false); // g
			expect(isAsciiHexDigit(71)).toBe(false); // G
			expect(isAsciiHexDigit(47)).toBe(false); // /
			expect(isAsciiHexDigit(58)).toBe(false); // :
		});

		test('rejects undefined', () => {
			expect(isAsciiHexDigit(undefined)).toBe(false);
		});
	});

	describe('isCssWhitespace', () => {
		test('accepts CSS whitespace chars', () => {
			expect(isCssWhitespace(9)).toBe(true); // tab
			expect(isCssWhitespace(10)).toBe(true); // \n
			expect(isCssWhitespace(12)).toBe(true); // \f
			expect(isCssWhitespace(13)).toBe(true); // \r
			expect(isCssWhitespace(32)).toBe(true); // space
		});

		test('rejects non-whitespace', () => {
			expect(isCssWhitespace(0)).toBe(false);
			expect(isCssWhitespace(11)).toBe(false); // vertical tab (not CSS ws)
			expect(isCssWhitespace(31)).toBe(false);
			expect(isCssWhitespace(33)).toBe(false);
		});

		test('rejects undefined', () => {
			expect(isCssWhitespace(undefined)).toBe(false);
		});
	});

	describe('isIdentifierStart', () => {
		test('accepts letters', () => {
			expect(isIdentifierStart(97)).toBe(true); // a
			expect(isIdentifierStart(122)).toBe(true); // z
			expect(isIdentifierStart(65)).toBe(true); // A
			expect(isIdentifierStart(90)).toBe(true); // Z
		});

		test(String.raw`accepts _ - \ and non-ASCII`, () => {
			expect(isIdentifierStart(95)).toBe(true); // _
			expect(isIdentifierStart(45)).toBe(true); // -
			expect(isIdentifierStart(92)).toBe(true); // backslash
			expect(isIdentifierStart(128)).toBe(true); // non-ASCII
			expect(isIdentifierStart(0xFF_FF)).toBe(true);
		});

		test('rejects digits', () => {
			expect(isIdentifierStart(48)).toBe(false); // 0
			expect(isIdentifierStart(57)).toBe(false); // 9
		});

		test('rejects punctuation', () => {
			expect(isIdentifierStart(46)).toBe(false); // .
			expect(isIdentifierStart(58)).toBe(false); // :
			expect(isIdentifierStart(123)).toBe(false); // {
		});
	});

	describe('isIdentifierChar', () => {
		test('accepts everything isIdentifierStart does plus digits', () => {
			expect(isIdentifierChar(97)).toBe(true); // a
			expect(isIdentifierChar(48)).toBe(true); // 0
			expect(isIdentifierChar(57)).toBe(true); // 9
			expect(isIdentifierChar(95)).toBe(true); // _
			expect(isIdentifierChar(45)).toBe(true); // -
			expect(isIdentifierChar(128)).toBe(true);
		});

		test('rejects non-identifier chars', () => {
			expect(isIdentifierChar(46)).toBe(false); // .
			expect(isIdentifierChar(58)).toBe(false); // :
			expect(isIdentifierChar(32)).toBe(false); // space
		});
	});

	describe('isNewline', () => {
		test(String.raw`accepts \n \r \f`, () => {
			expect(isNewline('\n')).toBe(true);
			expect(isNewline('\r')).toBe(true);
			expect(isNewline('\f')).toBe(true);
		});

		test('rejects other chars', () => {
			expect(isNewline(' ')).toBe(false);
			expect(isNewline('\t')).toBe(false);
			expect(isNewline('a')).toBe(false);
			expect(isNewline(undefined)).toBe(false);
		});
	});

	describe('isUrlStart', () => {
		test('accepts u and U', () => {
			expect(isUrlStart(117)).toBe(true); // u
			expect(isUrlStart(85)).toBe(true); // U
		});

		test('rejects other chars', () => {
			expect(isUrlStart(114)).toBe(false); // r
			expect(isUrlStart(108)).toBe(false); // l
			expect(isUrlStart(undefined)).toBe(false);
		});
	});

	describe('startsWithIgnoreAsciiCase', () => {
		test('matches exact case', () => {
			expect(startsWithIgnoreAsciiCase('url(foo)', 0, 'url(')).toBe(true);
		});

		test('matches different case', () => {
			expect(startsWithIgnoreAsciiCase('URL(foo)', 0, 'url(')).toBe(true);
			expect(startsWithIgnoreAsciiCase('Url(foo)', 0, 'url(')).toBe(true);
		});

		test('matches at offset', () => {
			expect(startsWithIgnoreAsciiCase('xxurl(', 2, 'url(')).toBe(true);
		});

		test('rejects mismatch', () => {
			expect(startsWithIgnoreAsciiCase('uri(foo)', 0, 'url(')).toBe(false);
		});

		test('handles out of bounds gracefully', () => {
			expect(startsWithIgnoreAsciiCase('ur', 0, 'url(')).toBe(false);
		});
	});

	describe('peekPastTrivia', () => {
		test('skips spaces and tabs', () => {
			expect(peekPastTrivia('  \t x', 0)).toBe(4);
		});

		test('skips newlines by default', () => {
			expect(peekPastTrivia('  \n\n  x', 0)).toBe(6);
		});

		test('does not skip newlines when disabled', () => {
			expect(peekPastTrivia('  \nx', 0, false)).toBe(2);
		});

		test('skips block comments', () => {
			expect(peekPastTrivia('/* comment */x', 0)).toBe(13);
		});

		test('skips line comments', () => {
			expect(peekPastTrivia('// comment\nx', 0)).toBe(11);
		});

		test('skips mixed trivia', () => {
			expect(peekPastTrivia('  /* c */\n  // c\n  x', 0)).toBe(19);
		});

		test('returns start if no trivia', () => {
			expect(peekPastTrivia('abc', 0)).toBe(0);
		});

		test('returns length at EOF', () => {
			expect(peekPastTrivia('  /* c */', 0)).toBe(9);
		});
	});

	describe('isLessMixinStatement', () => {
		test('.mixin; is a mixin statement', () => {
			expect(isLessMixinStatement(';', 0)).toBe(true);
		});

		test('.mixin() is a mixin statement (parens then ;)', () => {
			expect(isLessMixinStatement('(); }', 0)).toBe(true);
		});

		test('.name { is a selector (not mixin)', () => {
			expect(isLessMixinStatement(' { color: red; }', 0)).toBe(false);
		});

		test('.ns.mixin(); is a mixin statement', () => {
			// After .ns, we see .mixin(); — parens then ;
			expect(isLessMixinStatement('.mixin();', 0)).toBe(true);
		});

		test('.compound .child { is a selector', () => {
			expect(isLessMixinStatement(' .child { }', 0)).toBe(false);
		});

		test('handles nested parens', () => {
			// .mixin(func(arg)); — nested parens before ;
			expect(isLessMixinStatement('(func(arg));', 0)).toBe(true);
		});

		test('handles strings with ; inside', () => {
			// .mixin(";") { } — parens first means mixin definition, not selector
			expect(isLessMixinStatement('(";") { }', 0)).toBe(true);
		});

		test('returns false at EOF', () => {
			expect(isLessMixinStatement('', 0)).toBe(false);
		});

		test('escaped semicolon is not a terminator', () => {
			// .foo \; { } — escaped ; should not terminate, { wins
			expect(isLessMixinStatement(String.raw` \; { }`, 0)).toBe(false);
		});
	});
});
