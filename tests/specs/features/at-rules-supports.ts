import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('@supports', () => {
	test('@supports with font-tech() on next line', () => {
		const css = `@supports
  font-tech(color-COLRv1) and selector(.foo) {
  .real {}
}
.foo {}`;
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('@supports keyword alone on first line', () => {
		const css = `@supports
  selector(.foo) {
  .real {}
}
.foo {}`;
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 5,
			column: 1,
		});
		expect(result.get('real')).toStrictEqual({
			line: 3,
			column: 3,
		});
	});

	test('@supports multi-line condition', () => {
		const css = '@supports (display: grid)\n  and selector(.foo) { .real {} }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 3,
			column: 1,
		});
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 24,
		});
	});

	test('@supports multi-line parenthesized selector', () => {
		const css = `@supports selector(
  .foo
) {
  .real {}
}
.foo {}`;
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 6,
			column: 1,
		});
		expect(result.get('real')).toStrictEqual({
			line: 4,
			column: 3,
		});
	});

	test('@supports header with string containing {', () => {
		const css = '@supports selector([data-test="{"]) { .inner {} } .real {}';
		const result = cssClassPositions(css);
		expect(result.get('inner')).toStrictEqual({
			line: 1,
			column: 39,
		});
		expect(result.get('real')).toStrictEqual({
			line: 1,
			column: 51,
		});
	});

	test('@supports selector() does not shadow definition', () => {
		const css = `@supports selector(.foo) {
	.bar { color: red; }
}
.foo { color: blue; }`;
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 4,
			column: 1,
		});
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 2,
		});
	});

	test('@supports complex condition does not register classes', () => {
		const css = `@supports selector(.a) and (not selector(.b)) {
	.c { color: red; }
}
.a { color: blue; }
.b { color: green; }`;
		const result = cssClassPositions(css);
		expect(result.get('a')).toStrictEqual({
			line: 4,
			column: 1,
		});
		expect(result.get('b')).toStrictEqual({
			line: 5,
			column: 1,
		});
		expect(result.get('c')).toStrictEqual({
			line: 2,
			column: 2,
		});
	});

	test('@supports with { on separate line', () => {
		const css = '@supports\n  font-tech(color-COLRv1) and selector(.foo)\n{\n  .real {}\n}\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 6,
			column: 1,
		});
	});

	test('@supports // ) inside paren does not close depth', () => {
		const css = '@supports selector(\n  // )\n  .foo\n) { .real {} }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('@supports (// ) — auto mode suppresses // after (', () => {
		const css = '@supports (// )\n  .foo\n) { .real {} }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 3,
		});
	});

	test('@supports (// ) — true mode treats // as comment', () => {
		const css = '@supports (// )\n  .foo\n) { .real {} }\n.foo {}';
		const result = cssClassPositions(css, { lineComments: true });
		expect(result.get('foo')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('@supports 3-line header with selector()', () => {
		const css = '@supports\n  selector(.foo)\n  and (display: grid) { .real {} }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('@supports multi-line with CRLF', () => {
		const css = '@supports (display: grid)\r\n  and selector(.foo) { .real {} }\r\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('@supports with comment-only continuation line', () => {
		const css = '@supports (display: grid)\n  /* keep going */\n  and selector(.foo) { .real {} }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});
});
