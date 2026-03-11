import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('SCSS', () => {
	test('basic selector', () => {
		const scss = `.button {
	color: red;
}`;
		const result = cssClassPositions(scss);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('nesting with &', () => {
		const scss = `.button {
	color: red;
	&.active {
		color: blue;
	}
}`;
		const result = cssClassPositions(scss);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('active')).toStrictEqual({
			line: 3,
			column: 3,
		});
	});

	test('deep nesting', () => {
		const scss = `.card {
	&.featured {
		&.large {
			font-size: 2em;
		}
	}
}`;
		const result = cssClassPositions(scss);
		expect(result.get('card')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('featured')).toStrictEqual({
			line: 2,
			column: 3,
		});
		expect(result.get('large')).toStrictEqual({
			line: 3,
			column: 4,
		});
	});

	test('variables before selectors', () => {
		const scss = `$color: red;
$size: 16px;

.button {
	color: $color;
	font-size: $size;
}`;
		const result = cssClassPositions(scss);
		expect(result.get('button')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('skips @extend references', () => {
		const scss = `.primary {
	@extend .button;
	color: red;
}

.button {
	padding: 8px;
}`;
		const result = cssClassPositions(scss);
		expect(result.get('primary')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('button')).toStrictEqual({
			line: 6,
			column: 1,
		});
	});

	test('skips @extend with multiple classes', () => {
		const scss = `.card {
	@extend .box, .shadow;
	color: red;
}

.box { display: block; }
.shadow { box-shadow: 0 0 4px; }`;
		const result = cssClassPositions(scss);
		expect(result.get('card')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('box')).toStrictEqual({
			line: 6,
			column: 1,
		});
		expect(result.get('shadow')).toStrictEqual({
			line: 7,
			column: 1,
		});
	});

	test('skips @extend with ; inside attribute string', () => {
		const scss = `.foo {
	@extend [data-val=";"] .bar;
}
.bar {}`;
		const result = cssClassPositions(scss);
		expect(result.get('bar')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('skips line comments', () => {
		const scss = `// .button is defined below
.button { color: red; }`;
		const result = cssClassPositions(scss);
		expect(result.get('button')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('line comment between selectors', () => {
		const scss = `.button { color: red; }
// .header is next
.header { color: blue; }`;
		const result = cssClassPositions(scss);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('header')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('variables and comments before selector', () => {
		const scss = `@use 'colors';
$padding: 16px;

.container {
	padding: $padding;
	// .button is used inside
	&.expanded {
		padding: $padding * 2;
	}
}

.button {
	color: red;
}`;
		const result = cssClassPositions(scss);
		expect(result.get('container')).toStrictEqual({
			line: 4,
			column: 1,
		});
		expect(result.get('expanded')).toStrictEqual({
			line: 7,
			column: 3,
		});
		expect(result.get('button')).toStrictEqual({
			line: 12,
			column: 1,
		});
	});

	test('interpolation in selector is skipped', () => {
		const scss = `.icon-#{$name} { color: red; }
.button { color: blue; }`;
		const result = cssClassPositions(scss);
		expect(result.has('icon-')).toBe(false);
		expect(result.get('button')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('interpolation does not shadow real class', () => {
		const scss = `.icon-#{$name} { color: red; }
.icon-home { color: blue; }`;
		const result = cssClassPositions(scss);
		expect(result.has('icon-')).toBe(false);
		expect(result.get('icon-home')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('interpolation at start of selector is skipped', () => {
		const scss = `.#{$name} { color: red; }
.button { color: blue; }`;
		const result = cssClassPositions(scss);
		expect(result.size).toBe(1);
		expect(result.get('button')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('skips multi-line @extend', () => {
		const scss = `.card {
	@extend .box,
		.shadow;
}

.real { color: red; }`;
		const result = cssClassPositions(scss);
		expect(result.get('card')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.has('box')).toBe(false);
		expect(result.has('shadow')).toBe(false);
		expect(result.get('real')).toStrictEqual({
			line: 6,
			column: 1,
		});
	});

	test('skips multi-line @extend with comment after comma', () => {
		const scss = `.card {
	@extend .foo, /* keep going */
		.bar;
}

.foo {}
.bar {}`;
		const result = cssClassPositions(scss);
		expect(result.get('card')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('foo')).toStrictEqual({
			line: 6,
			column: 1,
		});
		expect(result.get('bar')).toStrictEqual({
			line: 7,
			column: 1,
		});
	});

	test('skips @extend with // comment after comma', () => {
		const scss = `.card {
	@extend .foo, // comment
		.bar;
}

.foo {}
.bar {}`;
		const result = cssClassPositions(scss);
		expect(result.get('foo')).toStrictEqual({
			line: 6,
			column: 1,
		});
		expect(result.get('bar')).toStrictEqual({
			line: 7,
			column: 1,
		});
	});

	test('skips @extend with comma on next line', () => {
		const scss = `.card {
	@extend .foo
		, .bar;
}

.foo {}
.bar {}`;
		const result = cssClassPositions(scss);
		expect(result.get('foo')).toStrictEqual({
			line: 6,
			column: 1,
		});
		expect(result.get('bar')).toStrictEqual({
			line: 7,
			column: 1,
		});
	});

	test('skips @extend with block comment before continuation', () => {
		const scss = `.card {
	@extend .foo,
		/* keep going */
		.bar;
}

.foo {}
.bar {}`;
		const result = cssClassPositions(scss);
		expect(result.get('foo')).toStrictEqual({
			line: 7,
			column: 1,
		});
		expect(result.get('bar')).toStrictEqual({
			line: 8,
			column: 1,
		});
	});

	test('skips @extend with comment before comma on next line', () => {
		const scss = `.card {
	@extend .foo
		/* keep going */
		, .bar;
}

.foo {}
.bar {}`;
		const result = cssClassPositions(scss);
		expect(result.get('foo')).toStrictEqual({
			line: 7,
			column: 1,
		});
		expect(result.get('bar')).toStrictEqual({
			line: 8,
			column: 1,
		});
	});

	test('skips @extend with line comment before continuation', () => {
		const scss = `.card {
	@extend .foo,
		// keep going
		.bar;
}

.foo {}
.bar {}`;
		const result = cssClassPositions(scss);
		expect(result.get('foo')).toStrictEqual({
			line: 7,
			column: 1,
		});
		expect(result.get('bar')).toStrictEqual({
			line: 8,
			column: 1,
		});
	});

	test('placeholder selector is not a class', () => {
		const scss = `%placeholder { color: red; }
.button { color: blue; }`;
		const result = cssClassPositions(scss);
		expect(result.has('placeholder')).toBe(false);
		expect(result.get('button')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});
});
