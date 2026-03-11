import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('Stylus', () => {
	test('basic selectors', () => {
		const styl = `.button
  color red

.header
  color blue`;
		const result = cssClassPositions(styl);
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
		const styl = `.button
  color red

  &.active
    color blue

.sibling
  color green`;
		const result = cssClassPositions(styl);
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
		const styl = `.button.primary
  color red`;
		const result = cssClassPositions(styl);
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
		const styl = `// .button is below
.button
  color red`;
		const result = cssClassPositions(styl);
		expect(result.get('button')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('block comment', () => {
		const styl = `/*
 * .button defined below
 */
.button
  color red`;
		const result = cssClassPositions(styl);
		expect(result.get('button')).toStrictEqual({
			line: 4,
			column: 1,
		});
	});

	test('{var} interpolation is skipped', () => {
		// Stylus uses {var} not #{var} for interpolation
		const styl = '.prefix-{var} {}\n.prefix-home {}';
		const result = cssClassPositions(styl);
		expect(result.has('prefix-')).toBe(false);
		expect(result.get('prefix-home')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('@extends (with s) skips referenced class', () => {
		const styl = `.card
  @extends .foo
.foo
  color: red`;
		const result = cssClassPositions(styl);
		expect(result.get('foo')).toStrictEqual({
			line: 3,
			column: 1,
		});
	});
});
