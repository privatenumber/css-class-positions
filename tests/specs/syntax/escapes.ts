import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('CSS escapes', () => {
	test('simple backslash escape', () => {
		const css = String.raw`.foo\:bar { color: red; }`;
		const result = cssClassPositions(css);
		expect(result.get('foo:bar')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('hex escape (1 digit)', () => {
		const css = String.raw`.\31 23 { color: red; }`;
		const result = cssClassPositions(css);
		expect(result.get('123')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('hex escape (2 digits)', () => {
		const css = String.raw`.\2d button { color: red; }`;
		const result = cssClassPositions(css);
		expect(result.get('-button')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('hex escape (4 digits)', () => {
		const css = String.raw`.\00e9 { color: red; }`;
		const result = cssClassPositions(css);
		expect(result.get('\u00E9')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('escaped class does not create false word boundary', () => {
		const css = String.raw`.foo\:bar { color: red; }
.foo { color: blue; }`;
		const result = cssClassPositions(css);
		expect(result.get('foo:bar')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('multiple escaped characters', () => {
		const css = String.raw`.foo\:bar\:baz { color: red; }`;
		const result = cssClassPositions(css);
		expect(result.get('foo:bar:baz')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('escaped dot', () => {
		const css = String.raw`.foo\.bar { color: red; }`;
		const result = cssClassPositions(css);
		expect(result.get('foo.bar')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('escaped space (hex)', () => {
		// \20 is a space character
		const css = String.raw`.foo\20 bar { color: red; }`;
		const result = cssClassPositions(css);
		expect(result.get('foo bar')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('non-ASCII identifier boundary', () => {
		const css = String.raw`.café { color: brown; }
.caf { color: black; }`;
		const result = cssClassPositions(css);
		expect(result.get('café')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('caf')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(String.raw`hex escape with \r\n whitespace`, () => {
		const css = '.\\41\r\nBC {}';
		const result = cssClassPositions(css);
		expect(result.get('ABC')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('hex escape consuming newline increments line counter', () => {
		// \31 followed by \n — the \n is consumed as escape whitespace
		// but it's still a source line break that should increment state.line
		const css = String.raw`.foo\31
bar {}
.real {}`;
		const result = cssClassPositions(css);
		expect(result.get('foo1bar')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('real')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test(String.raw`hex escape with \r\n has correct column after`, () => {
		// \41\r\n consumes both \r and \n — column of next content must be correct
		const css = `${String.raw`.\41`}\r\nBC {} .real {}`;
		const result = cssClassPositions(css);
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 7,
		});
	});

	test('backslash at EOF produces U+FFFD per spec', () => {
		// CSS spec: EOF during escape → U+FFFD replacement character
		const result = cssClassPositions('.foo\\');
		expect(result.get('foo\uFFFD')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('surrogate pair boundary', () => {
		// Emoji codepoint > 0xFFFF
		const result = cssClassPositions('.test { color: red; }');
		expect(result.get('test')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});
});
