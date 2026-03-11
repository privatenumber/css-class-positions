import { describe, test, expect } from 'manten';
import { cssClassPositions } from '../../../src/index.ts';

describe('line endings', () => {
	test(String.raw`bare \r line ending advances line`, () => {
		const result = cssClassPositions('.button\r.header {}');
		expect(result.get('button')).toStrictEqual({
			line: 1,
			column: 1,
		});
		expect(result.get('header')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test(String.raw`// comment stops at \r`, () => {
		const result = cssClassPositions('// comment\r.real {}');
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('form feed terminates line comment', () => {
		const result = cssClassPositions('// comment\f.real {}');
		expect(result.get('real')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('form feed advances line number', () => {
		const result = cssClassPositions('.button {}\f.header {}');
		expect(result.get('header')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});

	test('form feed terminates @apply', () => {
		const result = cssClassPositions('@apply .foo\f.bar {}');
		expect(result.get('bar')).toStrictEqual({
			line: 2,
			column: 1,
		});
	});
});
