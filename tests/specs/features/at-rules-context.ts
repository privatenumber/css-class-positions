import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('@scope', () => {
	test('@scope multi-line header', () => {
		const css = '@scope\n  (.wrapper) { .real {} }\n.wrapper {}';
		const result = cssClassPositions(css);
		expect(result.get('wrapper')).toStrictEqual({
			line: 3,
			column: 1,
		});
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 16,
		});
	});

	test('@scope multi-line parenthesized boundary', () => {
		const css = `@scope (
  .wrapper .foo
) {
  .real {}
}
.foo {}`;
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 6,
			column: 1,
		});
		expect(result.has('wrapper')).toBe(false);
		expect(result.get('real')).toStrictEqual({
			line: 4,
			column: 3,
		});
	});

	test('@scope header with comment containing {', () => {
		const css = '@scope /* { */ (.wrapper) { .inner {} } .wrapper {}';
		const result = cssClassPositions(css);
		expect(result.get('wrapper')).toStrictEqual({
			line: 1,
			column: 41,
		});
		expect(result.get('inner')).toStrictEqual({
			line: 1,
			column: 29,
		});
	});

	test('@scope boundary does not shadow definition', () => {
		const css = `@scope (.wrapper) {
	.child { color: red; }
}
.wrapper { display: flex; }`;
		const result = cssClassPositions(css);
		expect(result.get('wrapper')).toStrictEqual({
			line: 4,
			column: 1,
		});
		expect(result.get('child')).toStrictEqual({
			line: 2,
			column: 2,
		});
	});

	test('@scope with to boundary does not register classes', () => {
		const css = `@scope (.card) to (.footer) {
	.content { color: red; }
}
.card { display: flex; }
.footer { margin-top: 1rem; }`;
		const result = cssClassPositions(css);
		expect(result.get('card')).toStrictEqual({
			line: 4,
			column: 1,
		});
		expect(result.get('footer')).toStrictEqual({
			line: 5,
			column: 1,
		});
		expect(result.get('content')).toStrictEqual({
			line: 2,
			column: 2,
		});
	});

	test('@scope // ) inside paren does not close depth', () => {
		const css = '@scope (\n  // )\n  .wrapper\n) { .real {} }\n.wrapper {}';
		const result = cssClassPositions(css);
		expect(result.get('wrapper')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});
});

describe('@container', () => {
	test('@container with named container on next line', () => {
		const css = `@container
  sidebar style(--variant: .bar) {
  .real {}
}
.bar {}`;
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('@container with { on separate line', () => {
		const css = '@container\n  sidebar style(--variant: .bar)\n{\n  .real {}\n}\n.bar {}';
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 6,
			column: 1,
		});
	});

	test('@container name and style() on separate lines', () => {
		const css = '@container\n  sidebar\n  style(--variant: .bar) { .real {} }\n.bar {}';
		const result = cssClassPositions(css);
		expect(result.get('bar')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('@container multiline with style(', () => {
		const css = `@container
style(--theme: .card) {
}

.card {}`;
		const result = cssClassPositions(css);
		expect(result.get('card')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('@container style() does not register class from query', () => {
		const css = `@container style(--variant: .bar) {
  .real {}
}`;
		const result = cssClassPositions(css);
		expect(result.has('bar')).toBe(false);
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 3,
		});
	});
});

describe('@nest', () => {
	test('@nest multiline header', () => {
		const css = '@nest\n  .wrapper & { color: red; }\n.wrapper {}';
		const result = cssClassPositions(css);
		expect(result.get('wrapper')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('multiline @nest selector list', () => {
		const css = `@nest
  .wrapper &,
  .panel & { color: red; }
.wrapper {}
.panel {}`;
		const result = cssClassPositions(css);
		expect(result.get('wrapper')).toStrictEqual({
			line: 4,
			column: 1,
		});
		expect(result.get('panel')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('@nest header does not shadow definition', () => {
		const css = `.card {
  @nest .wrapper & { color: red; }
}
.wrapper {}`;
		const result = cssClassPositions(css);
		expect(result.get('wrapper')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});
});

describe('@when', () => {
	test('@when condition does not shadow real class', () => {
		const css = '@when supports(selector(.foo)) { .real {} }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});
});

describe('@else', () => {
	test('@else condition does not shadow real class', () => {
		const css = '@else supports(selector(.foo)) { .real {} }\n.foo {}';
		const result = cssClassPositions(css);
		expect(result.get('foo')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('@else without condition passes through to body', () => {
		const css = '@else { .real {} }';
		const result = cssClassPositions(css);
		expect(result.get('real')).toStrictEqual({
			line: 1,
			column: 9,
		});
	});
});
