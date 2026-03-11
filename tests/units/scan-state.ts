import { describe, test, expect } from 'manten';
import {
	type ScanState,
	advance,
	skipBlockComment,
	skipLineComment,
	skipQuotedString,
	skipUrlFunction,
	skipTo,
} from '../../src/utils/scan-state.ts';

// Helper: create a fresh state at position 0
const stateAt = (i = 0, line = 1, column = 1): ScanState => ({
	i,
	line,
	column,
});

describe('scan-state', () => {
	describe('advance', () => {
		test('regular char increments column', () => {
			const state = stateAt();
			advance('abc', state);
			expect(state).toStrictEqual({
				i: 1,
				line: 1,
				column: 2,
			});
		});

		test(String.raw`\n increments line and resets column`, () => {
			const state = stateAt(0, 1, 5);
			advance('\nabc', state);
			expect(state).toStrictEqual({
				i: 1,
				line: 2,
				column: 1,
			});
		});

		test(String.raw`\r\n is treated as single newline`, () => {
			const state = stateAt();
			advance('\r\nabc', state);
			expect(state).toStrictEqual({
				i: 2,
				line: 2,
				column: 1,
			});
		});

		test(String.raw`bare \r is a newline`, () => {
			const state = stateAt();
			advance('\rabc', state);
			expect(state).toStrictEqual({
				i: 1,
				line: 2,
				column: 1,
			});
		});

		test(String.raw`\f is a newline`, () => {
			const state = stateAt();
			advance('\fabc', state);
			expect(state).toStrictEqual({
				i: 1,
				line: 2,
				column: 1,
			});
		});
	});

	describe('skipBlockComment', () => {
		test('skips to end of comment', () => {
			const input = '/* comment */rest';
			const state = stateAt();
			skipBlockComment(input, state);
			expect(state.i).toBe(13);
			expect(input[state.i]).toBe('r');
		});

		test('tracks lines inside comment', () => {
			const state = stateAt();
			skipBlockComment('/*\n\n*/rest', state);
			expect(state.line).toBe(3);
		});

		test('handles unterminated comment at EOF', () => {
			const css = '/* unterminated';
			const state = stateAt();
			skipBlockComment(css, state);
			expect(state.i).toBe(css.length);
		});
	});

	describe('skipLineComment', () => {
		test('skips to newline', () => {
			const state = stateAt();
			skipLineComment('// comment\nrest', state);
			expect(state.i).toBe(10); // at \n, not past it
			expect('// comment\nrest'[state.i]).toBe('\n');
		});

		test('skips to EOF if no newline', () => {
			const input = '// comment';
			const state = stateAt();
			skipLineComment(input, state);
			expect(state.i).toBe(input.length);
		});

		test(String.raw`stops at \r`, () => {
			const state = stateAt();
			skipLineComment('// comment\rrest', state);
			expect('// comment\rrest'[state.i]).toBe('\r');
		});

		test(String.raw`stops at \f`, () => {
			const state = stateAt();
			skipLineComment('// comment\frest', state);
			expect('// comment\frest'[state.i]).toBe('\f');
		});
	});

	describe('skipQuotedString', () => {
		test('skips double-quoted string', () => {
			const state = stateAt();
			skipQuotedString('"hello"rest', state);
			expect(state.i).toBe(7);
		});

		test('skips single-quoted string', () => {
			const state = stateAt();
			skipQuotedString("'hello'rest", state);
			expect(state.i).toBe(7);
		});

		test('handles escaped quote', () => {
			const state = stateAt();
			skipQuotedString(String.raw`"esc\"d"rest`, state);
			expect(state.i).toBe(8);
		});

		test('handles unterminated string', () => {
			const input = '"unterminated';
			const state = stateAt();
			skipQuotedString(input, state);
			expect(state.i).toBe(input.length);
		});

		test('tracks lines in multiline string', () => {
			const state = stateAt();
			skipQuotedString('"line\nbreak"rest', state);
			expect(state.line).toBe(2);
		});
	});

	describe('skipUrlFunction', () => {
		test('skips unquoted url()', () => {
			const state = stateAt();
			skipUrlFunction('url(path.png)rest', state);
			expect(state.i).toBe(13);
		});

		test('skips quoted url()', () => {
			const state = stateAt();
			skipUrlFunction('url("path.png")rest', state);
			expect(state.i).toBe(15);
		});

		test('handles escaped )', () => {
			const state = stateAt();
			skipUrlFunction(String.raw`url(a\)b)rest`, state);
			expect(state.i).toBe(9);
		});
	});

	describe('skipTo', () => {
		test('stops at terminator', () => {
			const state = stateAt();
			skipTo('abc;def', state, ';');
			expect(state.i).toBe(3);
			expect('abc;def'[state.i]).toBe(';');
		});

		test('skips strings', () => {
			const state = stateAt();
			skipTo('a";";c', state, ';');
			expect('a";";c'[state.i]).toBe(';');
			// Should stop at the ; after the string, not inside it
			expect(state.i).toBe(4);
		});

		test('skips block comments', () => {
			const state = stateAt();
			skipTo('a/*;*/;c', state, ';');
			expect(state.i).toBe(6);
		});

		test('skips escapes', () => {
			const state = stateAt();
			skipTo(String.raw`a\;;c`, state, ';');
			expect(state.i).toBe(3);
		});

		test(String.raw`treats \r as \n terminator`, () => {
			const state = stateAt();
			skipTo('abc\rdef', state, '\n');
			expect(state.i).toBe(3);
		});

		test(String.raw`treats \f as \n terminator`, () => {
			const state = stateAt();
			skipTo('abc\fdef', state, '\n');
			expect(state.i).toBe(3);
		});

		test('handles multiple terminators', () => {
			const state = stateAt();
			skipTo('abc{def', state, ';{');
			expect(state.i).toBe(3);
		});

		test('skips url()', () => {
			const state = stateAt();
			skipTo('url(a.png);rest', state, ';');
			expect(state.i).toBe(10);
		});

		test('suppressLineComments suppresses // after non-whitespace', () => {
			const state = stateAt();
			// a//b — inside parens, // after non-ws is suppressed
			skipTo('a//b)rest', state, ')', true);
			expect(state.i).toBe(4); // stops at )
		});

		test('suppressLineComments allows // after whitespace', () => {
			const state = stateAt();
			// " //" — whitespace before // means it's a real comment
			skipTo(' // )\nrest', state, ')\n', true);
			// // is recognized as comment, skips to \n, \n is terminator
			expect(state.i).toBe(5);
		});
	});
});
