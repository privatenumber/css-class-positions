import { describe } from 'manten';

describe('css-class-positions', () => {
	// Unit tests
	import('./units/css-chars.ts');
	import('./units/css-identifier.ts');
	import('./units/scan-state.ts');

	import('./specs/syntax/index.ts');
	import('./specs/features/index.ts');
});
