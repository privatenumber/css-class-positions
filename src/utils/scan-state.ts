// Mutable scan state and skip helpers for the character-by-character scanner.
// Columns are 1-based UTF-16 code unit offsets (matches VS Code, source maps, LSP).

import {
	isCssWhitespace, isNewline, isUrlStart, isIdentifierChar,
	startsWithIgnoreAsciiCase, peekPastTrivia, readCssIdentifier,
} from './css-chars.ts';

export type ScanState = {
	i: number;
	line: number;
	column: number;
};

// Advance one character, handling \r\n as a single newline
export const advance = (css: string, state: ScanState) => {
	if (css[state.i] === '\n' || css[state.i] === '\r' || css[state.i] === '\f') {
		if (css[state.i] === '\r' && css[state.i + 1] === '\n') {
			state.i += 1; // consume \r\n as one
		}
		state.line += 1;
		state.column = 1;
	} else {
		state.column += 1;
	}
	state.i += 1;
};

export const skipBlockComment = (css: string, state: ScanState) => {
	state.i += 2; // skip /*
	state.column += 2;
	while (state.i < css.length && !(css[state.i] === '*' && css[state.i + 1] === '/')) {
		advance(css, state);
	}
	// Guard: unterminated comment at EOF — don't advance past end
	if (state.i < css.length) {
		state.i += 2; // skip */
		state.column += 2;
	}
};

// Line comments (// to EOL) — not standard CSS but used in SCSS/Less/Sass/Stylus.
// Doesn't track column because the next char is always \n which resets it.
export const skipLineComment = (css: string, state: ScanState) => {
	state.i += 2; // skip //
	while (state.i < css.length && !isNewline(css[state.i])) {
		state.i += 1;
	}
};

export const skipQuotedString = (css: string, state: ScanState) => {
	const quote = css[state.i];
	state.i += 1;
	state.column += 1;

	while (state.i < css.length) {
		if (css[state.i] === quote) {
			state.i += 1;
			state.column += 1;
			break;
		}

		if (css[state.i] === '\\') {
			state.i += 1; // skip escape char
			state.column += 1;
			if (state.i >= css.length) {
				break;
			}
		}

		advance(css, state);
	}
};

// Skip content inside a URL function to the closing ).
// Handles quoted strings and escape sequences.
export const skipUrlContent = (css: string, state: ScanState) => {
	// Fast path: most URLs are simple (no quotes, escapes, parens, comments, newlines).
	// Scan ahead for ) without per-character advance() overhead.
	let fast = state.i;
	while (fast < css.length) {
		// eslint-disable-next-line unicorn/prefer-code-point -- perf: charCodeAt is faster for ASCII
		const ch = css.charCodeAt(fast);
		if (ch === 41) { // )
			state.column += fast - state.i + 1;
			state.i = fast + 1;
			return;
		}
		// Fall back to careful path on special chars or newlines

		if (
			ch === 34 || ch === 39 || ch === 92 || ch === 40
			|| ch === 10 || ch === 13 || ch === 12
			// eslint-disable-next-line unicorn/prefer-code-point -- perf
			|| (ch === 47 && css.charCodeAt(fast + 1) === 42)
		) {
			break;
		}
		fast += 1;
	}
	// Careful path: handles strings, escapes, nested parens, comments, newlines
	let depth = 1;
	while (state.i < css.length && depth > 0) {
		if (css[state.i] === '"' || css[state.i] === '\'') {
			skipQuotedString(css, state);
			continue;
		}
		if (css[state.i] === '/' && css[state.i + 1] === '*') {
			skipBlockComment(css, state);
			continue;
		}

		switch (css[state.i]) {
			case '\\': {
				state.i += 1;
				state.column += 1;
				if (state.i >= css.length) {
					return;
				}
				break;
			}
			case '(': {
				depth += 1;
				break;
			}
			case ')': {
				depth -= 1;
				if (depth === 0) {
					state.i += 1;
					state.column += 1;
					return;
				}
				break;
			}
			default:
		}

		advance(css, state);
	}
};

// Skip a Less variable value to ; at brace depth 0.
// Tracks both brace depth (for detached rulesets) and paren depth
// (for function args containing ; like data URIs).
export const skipLessVariableValue = (
	css: string,
	state: ScanState,
	lineComments: boolean | 'auto',
) => {
	let braceDepth = 0;
	let variableParenDepth = 0;
	while (state.i < css.length) {
		const terms = variableParenDepth > 0 ? '()' : ';{}()';
		skipTo(css, state, terms, variableParenDepth > 0, lineComments);
		switch (css[state.i]) {
			case '(': {
				variableParenDepth += 1;
				advance(css, state);
				break;
			}
			case ')': {
				if (variableParenDepth > 0) {
					variableParenDepth -= 1;
				}
				advance(css, state);
				break;
			}
			case '{': {
				braceDepth += 1;
				advance(css, state);
				break;
			}
			case '}': {
				if (braceDepth > 0) {
					braceDepth -= 1;
				}
				advance(css, state);
				break;
			}
			case ';': {
				if (braceDepth === 0) {
					return;
				}
				advance(css, state);
				break;
			}
			default: {
				return; // EOF
			}
		}
	}
};

// Skip url(...) content — handles both quoted and unquoted URLs.
// Must run before the // check because URLs contain :// which is not a comment.
export const skipUrlFunction = (css: string, state: ScanState) => {
	state.i += 4; // skip "url("
	state.column += 4;
	skipUrlContent(css, state);
};

// Generic "skip to terminator" that handles all CSS sub-structures.
// terminators is a string of single characters to stop at (e.g. ';\n' or ';{').
// \r and \f are treated as \n when \n is in terminators.
//
// suppressLineComments: only used inside paren-depth tracking where
// URL paths like a//b can appear (e.g. url-prefix(http://a//b))
export const skipTo = (
	css: string,
	state: ScanState,
	terminators: string,
	suppressLineComments = false,
	lineComments: boolean | 'auto' = 'auto',
) => {
	const hasNewline = terminators.includes('\n');
	let internalParenDepth = 0;
	while (state.i < css.length
		&& !terminators.includes(css[state.i]!)
		&& !(hasNewline && (css[state.i] === '\r' || css[state.i] === '\f'))) {
		// Track paren depth for auto-mode // suppression inside function args
		if (css[state.i] === '(') {
			internalParenDepth += 1;
		} else if (css[state.i] === ')' && internalParenDepth > 0) {
			internalParenDepth -= 1;
		}
		// URL function detection must run before the \\ escape handler,
		// otherwise \75rl( gets broken by the 2-char escape skip.
		if (isUrlStart(css.codePointAt(state.i)) && !isIdentifierChar(css.codePointAt(state.i - 1))) {
			if (startsWithIgnoreAsciiCase(css, state.i, 'url(')
				&& !startsWithIgnoreAsciiCase(css, state.i, 'url-prefix(')) {
				skipUrlFunction(css, state);
				continue;
			}
			if (startsWithIgnoreAsciiCase(css, state.i, 'url-prefix(')) {
				state.i += 11;
				state.column += 11;
				skipUrlContent(css, state);
				continue;
			}
		}
		if (!isIdentifierChar(css.codePointAt(state.i - 1))
			&& (css[state.i] === 'd' || css[state.i] === 'D') && startsWithIgnoreAsciiCase(css, state.i, 'domain(')) {
			state.i += 7;
			state.column += 7;
			skipUrlContent(css, state);
			continue;
		}
		if (!isIdentifierChar(css.codePointAt(state.i - 1))
			&& (css[state.i] === 'r' || css[state.i] === 'R') && startsWithIgnoreAsciiCase(css, state.i, 'regexp(')) {
			state.i += 7;
			state.column += 7;
			skipUrlContent(css, state);
			continue;
		}
		// Escaped or trivia-separated URL functions (e.g. \75rl(...), u\72l(...), url /*x*/(...))
		// Must run before \\ handler — readCssIdentifier is side-effect-free
		if (!isIdentifierChar(css.codePointAt(state.i - 1))
			&& (isUrlStart(css.codePointAt(state.i)) || css[state.i] === '\\' || css[state.i] === 'd' || css[state.i] === 'D' || css[state.i] === 'r' || css[state.i] === 'R')) {
			const urlId = readCssIdentifier(css, state.i);
			if (urlId.end > state.i) {
				const decoded = urlId.name.toLowerCase();
				if (
					(decoded === 'url' || decoded === 'url-prefix' || decoded === 'domain' || decoded === 'regexp')
					&& css[peekPastTrivia(css, urlId.end, true, lineComments)] === '('
				) {
					while (state.i < css.length && css[state.i] !== '(') {
						if (css[state.i] === '/' && css[state.i + 1] === '*') {
							skipBlockComment(css, state);
							continue;
						}
						advance(css, state);
					}
					if (state.i < css.length) {
						advance(css, state); // past (
					}
					skipUrlContent(css, state);
					continue;
				}
			}
		}
		// Escaped characters are never terminators
		if (css[state.i] === '\\') {
			state.i += 1;
			state.column += 1;
			if (state.i < css.length) {
				advance(css, state);
			}
			continue;
		}
		if (css[state.i] === '/' && css[state.i + 1] === '*') {
			skipBlockComment(css, state);
			continue;
		}
		// Line comment handling depends on lineComments option
		if (lineComments !== false
			&& css[state.i] === '/' && css[state.i + 1] === '/'
			&& css[state.i - 1] !== ':' && css[state.i - 1] !== '/'
			&& (lineComments === true
				|| !((suppressLineComments || internalParenDepth > 0)
					&& !isCssWhitespace(css.codePointAt(state.i - 1))))) {
			skipLineComment(css, state);
			continue;
		}
		if (css[state.i] === '"' || css[state.i] === "'") {
			skipQuotedString(css, state);
			continue;
		}
		advance(css, state);
	}
};
