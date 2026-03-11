// Character classification functions matching the CSS spec exactly.
// Using charCode ranges instead of regex for hot-path performance.

export const isAsciiHexDigit = (charCode: number | undefined): charCode is number => (
	charCode !== undefined
	&& (
		(charCode >= 48 && charCode <= 57) // 0-9
		|| (charCode >= 97 && charCode <= 102) // a-f
		|| (charCode >= 65 && charCode <= 70) // A-F
	)
);

// CSS spec whitespace: tab, newline, form feed, carriage return, space
export const isCssWhitespace = (charCode: number | undefined): charCode is number => (
	charCode !== undefined
	&& (
		charCode === 9 // tab
		|| charCode === 10 // \n
		|| charCode === 12 // \f
		|| charCode === 13 // \r
		|| charCode === 32 // space
	)
);

// What can START a CSS identifier (differs from isIdentifierChar by excluding digits).
// Per spec: letter, _, -, \, or non-ASCII. Digits can't start an identifier.
export const isIdentifierStart = (charCode: number | undefined): charCode is number => (
	charCode !== undefined
	&& (
		(charCode >= 97 && charCode <= 122) // a-z
		|| (charCode >= 65 && charCode <= 90) // A-Z
		|| charCode === 95 // _
		|| charCode === 45 // -
		|| charCode === 92 // \ (escape)
		|| charCode >= 128 // non-ASCII
	)
);

// What can CONTINUE a CSS identifier (includes digits, unlike isIdentifierStart)
export const isIdentifierChar = (charCode: number | undefined): charCode is number => (
	charCode !== undefined
	&& (
		(charCode >= 97 && charCode <= 122) // a-z
		|| (charCode >= 65 && charCode <= 90) // A-Z
		|| (charCode >= 48 && charCode <= 57) // 0-9
		|| charCode === 95 // _
		|| charCode === 45 // -
		|| charCode >= 128 // non-ASCII
	)
);

export const startsWithIgnoreAsciiCase = (
	input: string,
	index: number,
	search: string,
) => {
	for (let j = 0; j < search.length; j += 1) {
		// eslint-disable-next-line unicorn/prefer-code-point -- perf
		const code = input.charCodeAt(index + j);
		// Fast ASCII lowercase: only fold A-Z (0x41-0x5A) to a-z via OR 0x20.
		// Other chars (digits, punctuation) pass through unchanged.
		// eslint-disable-next-line no-bitwise -- perf
		const lower = (code >= 0x41 && code <= 0x5A) ? (code | 0x20) : code;
		if (lower !== search.charCodeAt(j)) { // eslint-disable-line unicorn/prefer-code-point
			return false;
		}
	}
	return true;
};

// \n, \r, \f are all line terminators per CSS spec input preprocessing
export const isNewline = (char: string | undefined) => char === '\n' || char === '\r' || char === '\f';

// Fast guard: only call startsWithIgnoreAsciiCase for url( when first char is u/U
export const isUrlStart = (codePoint: number | undefined) => (
	codePoint === 117 || codePoint === 85
);

// Stateless lookahead: advance a plain index past whitespace and comments.
// Used by peek/lookahead code that doesn't commit to advancing ScanState.
export const peekPastTrivia = (
	css: string,
	start: number,
	skipNewlines = true,
	lineComments: boolean | 'auto' = 'auto',
): number => {
	let i = start;
	while (i < css.length) {
		if (css[i] === ' ' || css[i] === '\t' || (skipNewlines && isNewline(css[i]))) {
			i += 1;
		} else if (css[i] === '/' && css[i + 1] === '*') {
			i += 2;
			while (i < css.length && !(css[i] === '*' && css[i + 1] === '/')) {
				i += 1;
			}
			if (i < css.length) {
				i += 2;
			}
		} else if (lineComments !== false && css[i] === '/' && css[i + 1] === '/') {
			i += 2;
			while (i < css.length && !isNewline(css[i])) {
				i += 1;
			}
		} else {
			break;
		}
	}
	return i;
};

// Stateless line scanner: scan from `start` to end of line, skipping strings,
// comments, url(), and escapes. Returns whether a CSS terminator (; or {) was
// found at brace depth 0, and the index where scanning stopped.
// Used by both tier 2 (current line) and tier 3 (subsequent lines).
export const scanLineForTerminator = (
	css: string,
	start: number,
	semicolonOnly: boolean,
	lineComments: boolean | 'auto' = 'auto',
): { found: boolean;
	end: number; } => {
	let i = start;
	let depth = 0;
	let parenDepth = 0;
	while (i < css.length && !isNewline(css[i])) {
		// Skip strings
		if (css[i] === '"' || css[i] === "'") {
			const quote = css[i];
			i += 1;
			while (i < css.length && css[i] !== quote && !isNewline(css[i])) {
				if (css[i] === '\\') {
					i += 1;
				}
				i += 1;
			}
			if (i < css.length && css[i] === quote) {
				i += 1;
			}
			continue;
		}
		// Skip block comments
		if (css[i] === '/' && css[i + 1] === '*') {
			i += 2;
			while (i < css.length && !(css[i] === '*' && css[i + 1] === '/')) {
				i += 1;
			}
			if (i < css.length) {
				i += 2;
			}
			continue;
		}
		// Line comment — rest of line is not code.
		// false: // is never a comment. true: always (even inside parens).
		// auto: suppress inside parens (URL paths like http://a//b).
		// :// exception always preserved (URL protocols).
		if (lineComments !== false
			&& css[i] === '/' && css[i + 1] === '/'
			&& css[i - 1] !== ':' && css[i - 1] !== '/'
			&& (lineComments === true || parenDepth === 0)) {
			break;
		}
		// Skip URL-bearing functions — may contain ; and // in URLs
		// url(), url-prefix(), domain(), regexp() are @document functions
		let urlSkip = 0;
		if (!isIdentifierChar(css.codePointAt(i - 1))) {
			if (isUrlStart(css.codePointAt(i))) {
				if (startsWithIgnoreAsciiCase(css, i, 'url-prefix(')) {
					urlSkip = 11;
				} else if (startsWithIgnoreAsciiCase(css, i, 'url(')) {
					urlSkip = 4;
				}
			} else if ((css[i] === 'd' || css[i] === 'D') && startsWithIgnoreAsciiCase(css, i, 'domain(')) {
				urlSkip = 7;
			} else if ((css[i] === 'r' || css[i] === 'R') && startsWithIgnoreAsciiCase(css, i, 'regexp(')) {
				urlSkip = 7;
			}
		}
		if (urlSkip > 0) {
			i += urlSkip;
			let urlDepth = 1;
			while (i < css.length && urlDepth > 0) {
				switch (css[i]) {
					case '"':
					case "'": {
						const q = css[i];
						i += 1;
						while (i < css.length && css[i] !== q) {
							if (css[i] === '\\') {
								i += 1;
							}
							i += 1;
						}
						if (i < css.length) {
							i += 1;
						}

						break;
					}
					case '(': {
						urlDepth += 1;
						i += 1;

						break;
					}
					case ')': {
						urlDepth -= 1;
						if (urlDepth > 0) {
							i += 1;
						}

						break;
					}
					case '\\': {
						i += 2;

						break;
					}
					case '/': {
						if (css[i + 1] === '*') {
							i += 2;
							while (i < css.length && !(css[i] === '*' && css[i + 1] === '/')) {
								i += 1;
							}
							if (i < css.length) {
								i += 2;
							}
						} else {
							i += 1;
						}

						break;
					}
					default: {
						i += 1;
					}
				}
			}
			continue;
		}
		// Escaped or trivia-separated URL functions (e.g. \75rl(...), url /*x*/(...))
		// Must run before \\ handler — readCssIdentifier reads without side effects
		if (!isIdentifierChar(css.codePointAt(i - 1))
			&& (isUrlStart(css.codePointAt(i)) || css[i] === '\\' || css[i] === 'd' || css[i] === 'D' || css[i] === 'r' || css[i] === 'R')) {
			const urlId = readCssIdentifier(css, i);
			if (urlId.end > i) {
				const decoded = urlId.name.toLowerCase();
				if (
					(decoded === 'url' || decoded === 'url-prefix' || decoded === 'domain' || decoded === 'regexp')
					&& css[peekPastTrivia(css, urlId.end, true, lineComments)] === '('
				) {
					// Skip past identifier + trivia + ( + url content to )
					i = peekPastTrivia(css, urlId.end, true, lineComments) + 1;
					let urlDepth = 1;
					while (i < css.length && urlDepth > 0) {
						switch (css[i]) {
							case '"':
							case "'": {
								const q = css[i];
								i += 1;
								while (i < css.length && css[i] !== q) {
									if (css[i] === '\\') { i += 1; }
									i += 1;
								}
								if (i < css.length) { i += 1; }
								break;
							}
							case '(': { urlDepth += 1; i += 1; break; }
							case ')': { urlDepth -= 1; if (urlDepth > 0) { i += 1; } break; }
							case '\\': { i += 2; break; }
							case '/': {
								if (css[i + 1] === '*') {
									i += 2;
									while (i < css.length && !(css[i] === '*' && css[i + 1] === '/')) {
										i += 1;
									}
									if (i < css.length) {
										i += 2;
									}
								} else {
									i += 1;
								}
								break;
							}
							default: { i += 1; }
						}
					}
					continue;
				}
			}
		}
		// Skip escaped characters
		if (css[i] === '\\') {
			i += 2;
			continue;
		}
		if (css[i] === '(') {
			parenDepth += 1;
		} else if (css[i] === ')' && parenDepth > 0) {
			parenDepth -= 1;
		}
		// Check terminators at depth 0
		if (css[i] === '{') {
			if (!semicolonOnly && depth === 0) {
				return {
					found: true,
					end: i,
				};
			}
			depth += 1;
		} else if (css[i] === '}') {
			if (depth > 0) {
				depth -= 1;
			}
		} else if (css[i] === ';' && depth === 0) {
			return {
				found: true,
				end: i,
			};
		}
		i += 1;
	}
	return {
		found: false,
		end: i,
	};
};

// Forward scan to determine if a .identifier sequence is a Less mixin statement
// (terminated by ; or } at depth 0) rather than a CSS selector (terminated by {).
// Handles nested parens, strings, and comments.
export const isLessMixinStatement = (
	css: string,
	start: number,
	lineComments: boolean | 'auto' = 'auto',
	lessNamespaces = false,
): boolean => {
	// .mixin() { } is a definition — ( is the first token after the identifier.
	// .button when (...) { } is a selector — when keyword precedes (.
	const canBeMixinDef = css[peekPastTrivia(css, start, true, lineComments)] === '(';
	let fwd = start;
	let depth = 0;
	let sawParens = false;
	while (fwd < css.length) {
		const char = css[fwd];
		// Skip strings
		if (char === '"' || char === "'") {
			fwd += 1;
			while (fwd < css.length && css[fwd] !== char && !isNewline(css[fwd])) {
				if (css[fwd] === '\\') {
					fwd += 1;
				}
				fwd += 1;
			}
			if (fwd < css.length) {
				fwd += 1;
			}
			continue;
		}
		// Skip block comments
		if (char === '/' && css[fwd + 1] === '*') {
			fwd += 2;
			while (fwd < css.length && !(css[fwd] === '*' && css[fwd + 1] === '/')) {
				fwd += 1;
			}
			if (fwd < css.length) {
				fwd += 2;
			}
			continue;
		}
		// Skip url(...) before // check — URLs contain :// which is not a comment
		if (isUrlStart(css.codePointAt(fwd)) && startsWithIgnoreAsciiCase(css, fwd, 'url(')) {
			fwd += 4;
			let urlDepth = 1;
			while (fwd < css.length && urlDepth > 0) {
				switch (css[fwd]) {
					case '"':
					case "'": {
						const q = css[fwd];
						fwd += 1;
						while (fwd < css.length && css[fwd] !== q) {
							if (css[fwd] === '\\') {
								fwd += 1;
							}
							fwd += 1;
						}
						if (fwd < css.length) {
							fwd += 1;
						}

						break;
					}
					case '(': {
						urlDepth += 1;
						fwd += 1;

						break;
					}
					case ')': {
						urlDepth -= 1;
						if (urlDepth > 0) {
							fwd += 1;
						}

						break;
					}
					case '\\': {
						fwd += 2;

						break;
					}
					default: {
						fwd += 1;
					}
				}
			}
			continue;
		}
		// Skip line comments — behavior depends on lineComments option
		if (lineComments !== false
			&& char === '/' && css[fwd + 1] === '/'
			&& css[fwd - 1] !== ':' && css[fwd - 1] !== '/') {
			fwd += 2;
			while (fwd < css.length && !isNewline(css[fwd])) {
				fwd += 1;
			}
			continue;
		}
		if (char === '\\') {
			fwd += 2;
			continue;
		}
		if (char === '(') {
			depth += 1;
		} else if (char === ')') {
			if (depth > 0) {
				depth -= 1;
				if (depth === 0) {
					sawParens = true;
				}
			}
		} else if (depth === 0) {
			if (char === '{') {
				// .mixin() { } is a mixin definition, not a selector
				return canBeMixinDef && sawParens;
			}
			if (char === ';' || char === '}') {
				return true; // Mixin statement
			}
			// Newline at depth 0: usually means end of statement.
			// Exceptions: ( is a Less mixin parameter list (.mixin\n()),
			// 'when' is a Less mixin guard (.mixin()\nwhen (...) {}),
			// { after () is a mixin definition (.mixin()\n{ }),
			// . > + ~ are Less namespace chain tokens — only in .less files.
			if (isNewline(char)) {
				const peekIndex = peekPastTrivia(css, fwd + 1, true, lineComments);
				const peekChar = css[peekIndex];
				if (
					peekChar === '('
					|| (sawParens && peekChar === '{')
					|| (startsWithIgnoreAsciiCase(css, peekIndex, 'when')
						&& !isIdentifierChar(css.codePointAt(peekIndex + 4)))
					|| (lessNamespaces && (peekChar === '.' || peekChar === '>' || peekChar === '+' || peekChar === '~'))
				) {
					fwd += 1;
					continue;
				}
				return false;
			}
		}
		fwd += 1;
	}
	return false;
};

// --- CSS escape decoding and identifier reading ---
// Implements https://drafts.csswg.org/css-syntax-3/#consume-escaped-code-point

// CSS spec: null, out of range, and surrogate code points → U+FFFD
const decodeCssCodePoint = (codePoint: number) => {
	if (
		codePoint === 0
		|| codePoint > 0x10_FF_FF
		|| (codePoint >= 0xD8_00 && codePoint <= 0xDF_FF)
	) {
		return '\uFFFD';
	}
	return String.fromCodePoint(codePoint);
};

export type EscapeResult = {
	value: string;
	next: number;
};

export const readCssEscape = (
	css: string,
	start: number,
): EscapeResult => {
	let i = start + 1; // skip the backslash
	const escapedCodePoint = css.codePointAt(i);
	if (escapedCodePoint === undefined) {
		return {
			value: '\uFFFD',
			next: i,
		}; // \ at EOF → U+FFFD per spec
	}

	// Hex escape: \XX (1-6 hex digits, optional trailing whitespace)
	if (isAsciiHexDigit(escapedCodePoint)) {
		let hex = '';
		let digits = 0;

		while (digits < 6 && isAsciiHexDigit(css.codePointAt(i))) {
			hex += css[i];
			i += 1;
			digits += 1;
		}

		// CSS spec consumes one trailing whitespace after hex escape.
		// \r\n counts as one whitespace per CSS input preprocessing.
		if (isCssWhitespace(css.codePointAt(i))) {
			if (css[i] === '\r' && css[i + 1] === '\n') {
				i += 1;
			}
			i += 1;
		}

		return {
			value: decodeCssCodePoint(Number.parseInt(hex, 16)),
			next: i,
		};
	}

	// Non-hex escape: \X → literal character (e.g. \: → :)
	return {
		value: decodeCssCodePoint(escapedCodePoint),
		// Astral characters (> 0xFFFF) take 2 UTF-16 code units
		next: i + (escapedCodePoint > 0xFF_FF ? 2 : 1),
	};
};

export type IdentifierMatch = {
	name: string;
	end: number;
	// Number of newlines consumed inside hex escape trailing whitespace.
	// The caller must add this to state.line and recalculate state.column.
	consumedNewlines: number;
	// Index immediately AFTER the last newline consumed (for column math).
	// Column = identifier.end - lastNewlineEndIndex
	lastNewlineEndIndex: number;
};

export const readCssIdentifier = (
	css: string,
	start: number,
): IdentifierMatch => {
	// Fast path: scan plain ASCII identifier chars with charCodeAt (no escapes, no astral).
	// Most identifiers are [a-zA-Z0-9_-] — this avoids codePointAt and per-char branching.
	let i = start;
	while (i < css.length) {
		// eslint-disable-next-line unicorn/prefer-code-point -- perf: charCodeAt for ASCII fast path
		const ch = css.charCodeAt(i);
		// a-z, A-Z, 0-9, _, -
		if ((ch >= 97 && ch <= 122) || (ch >= 65 && ch <= 90) || (ch >= 48 && ch <= 57)
			|| ch === 95 || ch === 45) {
			i += 1;
			continue;
		}
		// Non-ASCII (>= 128) or escape (\) or non-identifier — exit fast path
		break;
	}

	// If we consumed everything without hitting \ or non-ASCII, we're done
	// eslint-disable-next-line unicorn/prefer-code-point -- perf
	if (i > start && (i >= css.length || (css.charCodeAt(i) !== 92 && css.charCodeAt(i) < 128))) {
		return {
			name: css.slice(start, i),
			end: i,
			consumedNewlines: 0,
			lastNewlineEndIndex: 0,
		};
	}

	// Slow path: handle escapes, non-ASCII, and astral characters
	let name = css.slice(start, i);
	let consumedNewlines = 0;
	let lastNewlineEndIndex = 0;

	while (i < css.length) {
		if (css[i] === '\\') {
			const escapeStart = i;
			const escape = readCssEscape(css, i);
			name += escape.value;
			for (let j = escapeStart; j < escape.next; j += 1) {
				if (css[j] === '\n' || css[j] === '\r' || css[j] === '\f') {
					consumedNewlines += 1;
					if (css[j] === '\r' && css[j + 1] === '\n') {
						j += 1;
					}
					lastNewlineEndIndex = j + 1;
				}
			}
			i = escape.next;
			continue;
		}

		const charCode = css.codePointAt(i);
		if (!isIdentifierChar(charCode)) {
			break;
		}

		name += String.fromCodePoint(charCode);
		i += charCode > 0xFF_FF ? 2 : 1;
	}

	return {
		name,
		end: i,
		consumedNewlines,
		lastNewlineEndIndex,
	};
};
