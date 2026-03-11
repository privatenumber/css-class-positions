import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('attribute selectors', () => {
	test('attribute selector unquoted dot value', () => {
		const css = '[data-type=.foo] { color: red; }\n.real { color: blue; }';
		const result = cssClassPositions(css);
		expect(result.has('foo')).toBe(false);
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('attribute selector with operator and dot value', () => {
		const css = '.wrapper[data-ext=.css] { color: red; }';
		const result = cssClassPositions(css);
		expect(result.get('wrapper')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.has('css')).toBe(false);
	});

	test('attribute selector ~= with dot value', () => {
		const css = '[class~=.bar] .real { color: red; }';
		const result = cssClassPositions(css);
		expect(result.has('bar')).toBe(false);
		expect(result.get('real')).toStrictEqual({
			line: 1,
			column: 15,
		});
	});

	test('attribute selector with comment containing ]', () => {
		const css = '[data /* ] .fake */ = foo] .real {}';
		const result = cssClassPositions(css);
		expect(result.has('fake')).toBe(false);
		expect(result.get('real')).toStrictEqual({
			line: 1,
			column: 28,
		});
	});

	test('attribute selector with // comment containing ]', () => {
		const css = '[data=.foo // ] .fake\n] .real {}\n.fake {}';
		const result = cssClassPositions(css);
		expect(result.has('foo')).toBe(false);
		expect(result.get('fake')).toStrictEqual({
			line: 3,
			column: 1,
		});
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 3,
		});
	});

	test('// after identifier in attribute selector is a comment', () => {
		// [data=foo// ] .fake — the // starts a comment, ] and .fake are commented out
		const css = '[data=foo// ] .fake\n] .real {}\n.fake {}';
		const result = cssClassPositions(css);
		expect(result.get('fake')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});
});
