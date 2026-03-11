import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe(':export', () => {
	test(':export block does not register classes', () => {
		const css = `:export {
	btn: .button;
}
.button { color: red; }`;
		const result = cssClassPositions(css);
		expect(result.get('button')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test(':export same-line column tracking', () => {
		const css = ':export { foo: .bar; }.real {}';
		const result = cssClassPositions(css);
		expect(result.get('real')).toStrictEqual({
			line: 1,
			column: 23,
		});
	});

	test(':export with escaped } in value', () => {
		const css = ':export { value: foo\\}.fake; }\n.fake {}';
		const result = cssClassPositions(css);
		expect(result.get('fake')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(':export with { on next line', () => {
		const css = `:export
{
  foo: .bar;
}
.bar {}`;
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test(':export with comment before next-line {', () => {
		const css = ':export\n/* keep */\n{ foo: .bar; }\n.bar {}';
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test(':export in Sass indented syntax does not consume file', () => {
		const css = `:export
  btn: button

.real
  color: red`;
		const result = cssClassPositions(css);
		expect(result.get('real')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('Sass :export body skips multiline block comment', () => {
		const css = `:export
  btn: button
  /* block
.fake
comment */
.real {}`;
		const result = cssClassPositions(css);
		expect(result.has('fake')).toBe(false);
		expect(result.get('real')).toStrictEqual({
			line: 6,
			column: 1,
		});
	});

	test('Sass :export body is consumed', () => {
		// :export in Sass indented syntax — the indented body values
		// should not register as class selectors
		const css = `:export
  primaryBtn: .button
.real
  color: red`;
		const result = cssClassPositions(css);
		expect(result.has('button')).toBe(false);
		expect(result.get('real')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('// after identifier in :export is a comment', () => {
		const css = ':export { value: red// } .fake\n}\n.fake {}';
		const result = cssClassPositions(css);
		expect(result.get('fake')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test(':export Allman with { } inside comment', () => {
		// The catch-up loop must use skipTo (not blind advance) to avoid
		// stopping at { inside the comment
		const css = `:export
/* { } */
{ foo: .bar; }
.real {}`;
		const result = cssClassPositions(css);
		expect(result.has('bar')).toBe(false);
		expect(result.get('real')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('escaped :export pseudo name is recognized', () => {
		const css = String.raw`:\65 xport { foo: .bar; }
.bar {}`;
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(':export body skips // inside generic function parens', () => {
		const css = ':export { value: image(http://a//b); }\n.real {}';
		const result = cssClassPositions(css);
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('escaped :export with newline-consuming hex escape tracks position', () => {
		const css = String.raw`:\65
xport { foo: .bar; }.real {}`;
		const result = cssClassPositions(css);
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 21,
		});
	});
});
