import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('Sass (indented syntax)', () => {
	test('basic selectors', () => {
		const sass = `.button
  color: red

.header
  color: blue`;
		const result = cssClassPositions(sass);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('header')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('nesting with &', () => {
		const sass = `.button
  color: red

  &.active
    color: blue

.sibling
  color: green`;
		const result = cssClassPositions(sass);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('active')).toStrictEqual({
			line: 4,
			column: 4,
		});
		expect(result.get('sibling')).toStrictEqual({
			line: 7,
			column: 1,
		});
	});

	test('compound selector', () => {
		const sass = `.button.primary
  color: red`;
		const result = cssClassPositions(sass);
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('primary')).toStrictEqual({
			line: 1,
			column: 8,
		});
	});

	test('line comment', () => {
		const sass = `// .button is below
.button
  color: red`;
		const result = cssClassPositions(sass);
		expect(result.get('button')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('@extend does not consume next selector', () => {
		const sass = `.card
  @extend .foo
.bar
  color: red`;
		const result = cssClassPositions(sass);
		expect(result.get('card')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('bar')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('@apply does not consume next selector', () => {
		const sass = `.card
  @apply .foo
.bar
  color: red`;
		const result = cssClassPositions(sass);
		expect(result.get('card')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('bar')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});

	test('@apply multiline indented args are not selectors', () => {
		// deeper-indented lines are @apply args, not selectors
		const sass = `.card
  @apply
    .foo
    .bar
.baz
  color: red`;
		const result = cssClassPositions(sass);
		expect(result.has('foo')).toBe(false);
		expect(result.has('bar')).toBe(false);
		expect(result.get('baz')).toStrictEqual({
			line: 5,
			column: 1,
		});
	});

	test('@apply does not consume sibling selector', () => {
		const sass = `.card
  @apply .foo
  .child
    color: red

.child
  color: blue`;
		const result = cssClassPositions(sass);
		expect(result.get('child')).toStrictEqual({
			line: 3,
			column: 3,
		});
	});

	test('@apply does not consume &.active', () => {
		const sass = `.card
  @apply .foo
  &.active
    color: red

.active
  color: blue`;
		const result = cssClassPositions(sass);
		expect(result.get('active')).toStrictEqual({
			line: 3,
			column: 4,
		});
	});

	test('@layer does not consume next selector', () => {
		const sass = `@layer components.cards
.card
  color: red`;
		const result = cssClassPositions(sass);
		expect(result.has('cards')).toBe(false);
		expect(result.get('card')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('@supports does not consume element.class body', () => {
		const sass = `@supports selector(.foo)
  button.bar
    color: red
.bar
  color: blue`;
		const result = cssClassPositions(sass);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 9,
		});
	});

	test('@supports does not consume url-prefixed selector', () => {
		const sass = `@supports selector(.foo)
  url.bar
    color: red
.bar
  color: blue`;
		const result = cssClassPositions(sass);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 6,
		});
	});

	test('@supports does not consume selector-prefixed element', () => {
		const sass = `@supports selector(.foo)
  selector.bar
    color: red`;
		const result = cssClassPositions(sass);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 11,
		});
	});

	test('@supports does not consume and-prefixed selector', () => {
		const sass = `@supports selector(.foo)
  and-widget.bar
    color: red
.bar
  color: blue`;
		const result = cssClassPositions(sass);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 13,
		});
	});

	test('@supports does not consume not-prefixed selector', () => {
		const sass = `@supports selector(.foo)
  not-found.bar
    color: red
.bar
  color: blue`;
		const result = cssClassPositions(sass);
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 12,
		});
	});

	test('@supports does not consume next selector', () => {
		const sass = `@supports selector(.foo)
  .real
    color: red
.foo
  color: blue`;
		const result = cssClassPositions(sass);
		expect(result.get('foo')).toStrictEqual({
			line: 4,
			column: 1,
		});
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 3,
		});
	});

	test('@scope does not consume next selector', () => {
		const sass = `@scope (.wrapper)
  .real
    color: red
.wrapper
  color: blue`;
		const result = cssClassPositions(sass);
		expect(result.get('wrapper')).toStrictEqual({
			line: 4,
			column: 1,
		});
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 3,
		});
	});

	test('selector is not dropped when declaration uses semicolon', () => {
		const sass = '.card\n  color: red;';
		const result = cssClassPositions(sass);
		expect(result.get('card')).toStrictEqual({
			line: 1,
			column: 1,
		});
	});

	test('multiple nesting levels', () => {
		const sass = `.card
  color: black

  &.featured
    color: gold

    &.large
      font-size: 2em`;
		const result = cssClassPositions(sass);
		expect(result.get('card')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('featured')).toStrictEqual({
			line: 4,
			column: 4,
		});
		expect(result.get('large')).toStrictEqual({
			line: 7,
			column: 6,
		});
	});
});
