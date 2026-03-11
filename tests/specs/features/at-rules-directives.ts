import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('@apply', () => {
	test('class with @apply (Tailwind)', () => {
		const css = `.card {
	@apply .flex .items-center;
}

.flex {
	display: flex;
}`;
		const result = cssClassPositions(css);
		expect(result.get('card')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('flex')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('tier 2 // blindness does not swallow .bar', () => {
		const css = `.card
  @apply .foo
  .bar // ;
.baz`;
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 3,
			column: 3,
		});
	});

	test('tier 3 url() with quoted ) does not leak terminator', () => {
		const css = `.card
  @apply .foo
  .bar
    background: url(");")`;
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 3,
			column: 3,
		});
	});

	test('tier 2 escaped ; is not a terminator', () => {
		const css = String.raw`.card
  @apply .foo
  .\;bar
    color: red`;
		const result = cssClassPositions(css);
		expect(result.get(';bar')).toStrictEqual({
			line: 3,
			column: 3,
		});
	});

	test('tier 3 // blindness does not swallow nested block', () => {
		const css = `.card
  @apply .foo
  .bar
    content: "" // ;`;
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 3,
			column: 3,
		});
	});

	test('tier 3 does not match ; inside url() data URI', () => {
		const css = `.card
  @apply .foo
  .bar
    background: url(data:image/png;base64,xxx)`;
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 3,
			column: 3,
		});
	});

	test('@apply stops at newline', () => {
		const css = `.card {
  @apply .foo;
}

.foo {}`;
		const result = cssClassPositions(css);
		expect(result.get('card')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('foo')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('@apply multiline skips continuation', () => {
		const css = '.card {\n  @apply .foo\n    .bar;\n}\n.bar {}';
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('@apply with comment before whitespace', () => {
		const css = `.card {
  @apply/* keep going */ .foo;
}
.foo {}`;
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});
});

describe('@extend', () => {
	test(String.raw`@extend with \r\n does not double-count lines`, () => {
		const result = cssClassPositions('.card {\r\n\t@extend .foo,\r\n\t\t.bar;\r\n}\r\n.real {}');
		expect(result.get('real')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('@extend with comment before whitespace', () => {
		const css = `.card {
  @extend/* keep going */ .foo;
}
.foo {}`;
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});
});

describe('@custom-selector', () => {
	test('multiline @custom-selector with classes on continuation', () => {
		const css = `@custom-selector :--x
  .a,
  .b;
.b {}`;
		const result = cssClassPositions(css);
		expect(result.get('b')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('@custom-selector keyword alone on first line', () => {
		const css = '@custom-selector\n:--btn .foo;\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('@custom-selector multiline with CRLF', () => {
		const css = '@custom-selector :--btn\r\n  .foo;\r\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('@custom-selector comma continuation without indentation', () => {
		const css = `@custom-selector :--x .a,
.b;

.b {}`;
		const result = cssClassPositions(css);
		expect(result.get('b')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('@custom-selector multiline does not shadow real class', () => {
		const css = `@custom-selector :--btn
  .foo;
.foo {}`;
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('@custom-selector in semicolonless syntax', () => {
		const css = '@custom-selector :--btn .foo\n.bar\n  color: red';
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('@custom-selector does not shadow real class', () => {
		const css = '@custom-selector :--btn .button;\n.button { color: red; }';
		const result = cssClassPositions(css);
		expect(result.get('button')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});
});

describe('@custom-variant', () => {
	test('multiline @custom-variant with classes on continuation', () => {
		const css = `@custom-variant dark
  &:where(.dark),
  .theme-dark &;
.theme-dark {}
.dark {}`;
		const result = cssClassPositions(css);
		expect(result.get('theme-dark')).toStrictEqual({
			line: 4,
			column: 1,
		});
		expect(result.get('dark')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('@custom-variant keyword alone on first line', () => {
		const css = '@custom-variant\ndark (&:where(.dark));\n.dark {}';
		const result = cssClassPositions(css);
		expect(result.get('dark')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('@custom-variant multiline does not shadow real class', () => {
		const css = `@custom-variant dark
  (&:where(.dark));
.dark {}`;
		const result = cssClassPositions(css);
		expect(result.get('dark')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('@custom-variant in semicolonless syntax', () => {
		const css = '@custom-variant dark (&:where(.dark))\n.dark\n  color: white';
		const result = cssClassPositions(css);
		expect(result.get('dark')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('@custom-variant does not shadow real class', () => {
		const css = `@custom-variant dark (&:where(.dark, .dark *));
.dark { color: white; }`;
		const result = cssClassPositions(css);
		expect(result.get('dark')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});
});

describe('@variant', () => {
	test('@variant header does not shadow real class', () => {
		const css = '@variant dark (&:where(.dark));\n.dark {}';
		const result = cssClassPositions(css);
		expect(result.get('dark')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('@variant block form finds class inside body', () => {
		const css = '@variant dark { .real {} }\n.real {}';
		const result = cssClassPositions(css);
		expect(result.get('real')).toStrictEqual({
			line: 1,
			column: 17,
		});
	});
});
