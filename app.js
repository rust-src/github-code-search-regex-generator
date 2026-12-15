(() => {
  "use strict";

  const sourceEl = document.getElementById("source-code");
  const caseEl = document.getElementById("case-sensitive");
  const whitespaceEl = document.getElementById("flex-whitespace");
  const outputEl = document.getElementById("regex-output");
  const statusEl = document.getElementById("output-status");
  const tokenCountEl = document.getElementById("token-count");
  const queryPreviewEl = document.getElementById("query-preview");
  const copyStatusEl = document.getElementById("copy-status");

  const EXAMPLE = "if ( pDriver && iDriverInitialHealth != pDriver->GetHealth() )";

  // Longest operators must be checked first so, for example, "!=" remains one token.
  const OPERATORS = [
    "%:%:", "<=>", ">>=", "<<=", "->*", "...", "##", "::", ".*", "->",
    "++", "--", "<<", ">>", "<=", ">=", "==", "!=", "&&", "||",
    "*=", "/=", "%=", "+=", "-=", "&=", "^=", "|=", "<:", ":>",
    "<%", "%>", "%:", "<", ">", "=", "!", "~", "+", "-", "*", "/",
    "%", "&", "|", "^", "?", ":", ";", ",", ".", "(", ")", "[", "]",
    "{", "}", "#"
  ];

  const isIdentifierStart = (ch) => /[A-Za-z_$]/.test(ch || "");
  const isIdentifierPart = (ch) => /[A-Za-z0-9_$]/.test(ch || "");
  const isDigit = (ch) => /[0-9]/.test(ch || "");
  const isWhitespace = (ch) => /\s/.test(ch || "");

  function scanQuoted(source, quoteIndex) {
    const quote = source[quoteIndex];
    let i = quoteIndex + 1;
    while (i < source.length) {
      if (source[i] === "\\") {
        i += 2;
        continue;
      }
      if (source[i] === quote) return i + 1;
      i += 1;
    }
    return source.length;
  }

  function scanRawString(source, start) {
    const openParen = source.indexOf("(", start);
    if (openParen === -1 || openParen - start > 18) return null;
    const delimiter = source.slice(start + 2, openParen);
    if (/[()\\\s]/.test(delimiter)) return null;
    const terminator = `)${delimiter}"`;
    const close = source.indexOf(terminator, openParen + 1);
    return close === -1 ? source.length : close + terminator.length;
  }

  function readQuotedOrPrefixedLiteral(source, index) {
    const remainder = source.slice(index);
    const rawPrefix = /^(?:u8|u|U|L)?R"/.exec(remainder);
    if (rawPrefix) {
      let end = scanRawString(source, index + rawPrefix[0].length - 2);
      if (end !== null) {
        while (end < source.length && isIdentifierPart(source[end])) end++;
        return { end, type: "literal" };
      }
    }

    const normalPrefix = /^(?:u8|u|U|L)?(["'])/.exec(remainder);
    if (normalPrefix) {
      const quoteIndex = index + normalPrefix[0].length - 1;
      let end = scanQuoted(source, quoteIndex);
      // Include a C++ user-defined literal suffix, when present.
      while (end < source.length && isIdentifierPart(source[end])) end++;
      return { end, type: "literal" };
    }
    return null;
  }

  function readNumber(source, index) {
    const rest = source.slice(index);
    // JavaScript has no free-spacing regex flag; keep this matcher compact.
    const compact = /^(?:0[xX][0-9A-Fa-f']+[uUlLzZ]*|0[bB][01']+[uUlLzZ]*|(?:[0-9][0-9']*(?:\.[0-9']*)?|\.[0-9][0-9']*)(?:[eEpP][+-]?[0-9']+)?[a-zA-Z]*)/.exec(rest);
    return compact ? compact[0] : source[index];
  }

  function tokenize(source) {
    const tokens = [];
    let i = 0;
    let pendingWhitespace = "";

    while (i < source.length) {
      if (isWhitespace(source[i])) {
        const start = i;
        while (i < source.length && isWhitespace(source[i])) i++;
        pendingWhitespace = source.slice(start, i);
        continue;
      }

      const start = i;
      let text;
      let type;

      // Keep comments as literal tokens instead of silently searching across them.
      if (source.startsWith("//", i)) {
        i += 2;
        while (i < source.length && source[i] !== "\n" && source[i] !== "\r") i++;
        text = source.slice(start, i);
        type = "literal";
      } else if (source.startsWith("/*", i)) {
        const close = source.indexOf("*/", i + 2);
        i = close === -1 ? source.length : close + 2;
        text = source.slice(start, i);
        type = "literal";
      } else {
        const literal = readQuotedOrPrefixedLiteral(source, i);
        if (literal) {
          i = literal.end;
          text = source.slice(start, i);
          type = literal.type;
        } else if (isIdentifierStart(source[i])) {
          i++;
          while (i < source.length && isIdentifierPart(source[i])) i++;
          text = source.slice(start, i);
          type = "word";
        } else if (isDigit(source[i]) || (source[i] === "." && isDigit(source[i + 1]))) {
          text = readNumber(source, i);
          i += text.length;
          type = "word";
        } else {
          const operator = OPERATORS.find((candidate) => source.startsWith(candidate, i));
          if (operator) {
            text = operator;
            i += operator.length;
          } else {
            text = source[i];
            i += 1;
          }
          type = "punctuation";
        }
      }

      tokens.push({ text, type, gapBefore: pendingWhitespace });
      pendingWhitespace = "";
    }

    return tokens;
  }

  function wouldMerge(left, right) {
    // If concatenating two adjacent tokens lexes differently, a separator is required.
    const combined = tokenize(left.text + right.text);
    return combined.length !== 2 || combined[0].text !== left.text || combined[1].text !== right.text;
  }

  function needsSeparator(tokens, rightIndex) {
    const left = tokens[rightIndex - 1];
    const right = tokens[rightIndex];
    if (wouldMerge(left, right)) return true;

    // Also catch multi-character punctuators such as "...", which can form
    // across three source tokens and would be missed by pairwise checks alone.
    if (left.type !== "punctuation" || right.type !== "punctuation") return false;
    let runStart = rightIndex - 1;
    let runEnd = rightIndex + 1;
    while (runStart > 0 && tokens[runStart - 1].type === "punctuation") runStart--;
    while (runEnd < tokens.length && tokens[runEnd].type === "punctuation") runEnd++;

    const run = tokens.slice(runStart, runEnd);
    const boundaryOffset = run
      .slice(0, rightIndex - runStart)
      .reduce((total, token) => total + token.text.length, 0);
    const fusedTokens = tokenize(run.map((token) => token.text).join(""));
    let offset = 0;
    for (const token of fusedTokens) {
      const tokenEnd = offset + token.text.length;
      if (offset < boundaryOffset && tokenEnd > boundaryOffset) return true;
      offset = tokenEnd;
    }
    return false;
  }

  function escapeRegexLiteral(text) {
    // GitHub's regexes are slash-delimited, so escape slash in addition to RE2 metacharacters.
    return text.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
  }

  function escapeExactWhitespace(text) {
    return text
      .replace(/\\/g, "\\\\")
      .replace(/\n/g, "\\n")
      .replace(/\r/g, "\\r")
      .replace(/\t/g, "\\t");
  }

  function renderToken(token) {
    const escaped = escapeRegexLiteral(token.text);
    if (token.type === "word" && !token.text.includes("$")) return `\\b${escaped}\\b`;
    return escaped;
  }

  function generatePattern(source, options) {
    const tokens = tokenize(source);
    if (tokens.length === 0) return { tokens, regex: "" };

    let body = "";
    tokens.forEach((token, index) => {
      if (index > 0) {
        const previous = tokens[index - 1];
        if (options.flexWhitespace) {
          body += needsSeparator(tokens, index) ? "\\s+" : "\\s*";
        } else {
          body += escapeExactWhitespace(token.gapBefore);
        }
      }
      body += renderToken(token);
    });

    const flags = options.caseSensitive ? "(?-i)" : "";
    return { tokens, regex: `/${flags}${body}/` };
  }

  function collectQuery(regex) {
    const parts = [regex];
    const repo = document.getElementById("repository").value.trim();
    const language = document.getElementById("language").value;
    const extensionInput = document.getElementById("file-extension").value.trim();
    const path = document.getElementById("path-filter").value.trim();

    if (repo) {
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
        throw new Error("Repository must use the format owner/repository.");
      }
      parts.push(`repo:${repo}`);
    }
    if (language) parts.push(`language:${language}`);
    if (extensionInput) {
      // GitHub Code Search documents path globs for extension filtering (for example, path:*.txt).
      // Accept either "cpp" or ".cpp" and support compound extensions such as "html.erb".
      const extension = extensionInput.replace(/^\./, "");
      if (!/^[A-Za-z0-9_+-]+(?:\.[A-Za-z0-9_+-]+)*$/.test(extension)) {
        throw new Error("File extension must contain only letters, numbers, underscores, hyphens, plus signs, or dots (for example, cpp or html.erb).");
      }
      parts.push(`path:*.${extension}`);
    }
    if (path) {
      // A quoted path fragment avoids query parsing problems with spaces and punctuation.
      const quotedPath = path.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      parts.push(`path:"${quotedPath}"`);
    }
    return parts.join(" ");
  }

  function update() {
    const source = sourceEl.value;
    const hasNonWhitespace = source.trim().length > 0;
    const { tokens, regex } = generatePattern(source, {
      caseSensitive: caseEl.checked,
      flexWhitespace: whitespaceEl.checked
    });

    tokenCountEl.textContent = `${tokens.length} token${tokens.length === 1 ? "" : "s"}`;
    outputEl.textContent = regex;
    copyStatusEl.textContent = "";

    if (!hasNonWhitespace) {
      statusEl.textContent = "Waiting for input";
      statusEl.classList.remove("status-error");
      queryPreviewEl.textContent = "Paste a source-code snippet to build a search query.";
      return;
    }

    try {
      const query = collectQuery(regex);
      queryPreviewEl.textContent = query;
      statusEl.textContent = "Ready";
      statusEl.classList.remove("status-error");
    } catch (error) {
      queryPreviewEl.textContent = error.message;
      statusEl.textContent = "Check filters";
      statusEl.classList.add("status-error");
    }
  }

  function getCurrentQuery() {
    const source = sourceEl.value;
    if (!source.trim()) throw new Error("Paste some source code first.");
    const { regex } = generatePattern(source, {
      caseSensitive: caseEl.checked,
      flexWhitespace: whitespaceEl.checked
    });
    return collectQuery(regex);
  }

  async function copyText(value, successMessage) {
    if (!value) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
      } else {
        const temporary = document.createElement("textarea");
        temporary.value = value;
        temporary.setAttribute("readonly", "");
        temporary.style.position = "fixed";
        temporary.style.opacity = "0";
        document.body.appendChild(temporary);
        temporary.select();
        const copied = document.execCommand("copy");
        temporary.remove();
        if (!copied) throw new Error("Copy command was not available.");
      }
      copyStatusEl.textContent = successMessage;
    } catch (error) {
      copyStatusEl.textContent = "Clipboard access failed. Select and copy the text manually.";
    }
  }

  sourceEl.addEventListener("input", update);
  caseEl.addEventListener("change", update);
  whitespaceEl.addEventListener("change", update);
  ["repository", "language", "file-extension", "path-filter"].forEach((id) => {
    document.getElementById(id).addEventListener("input", update);
    document.getElementById(id).addEventListener("change", update);
  });

  document.getElementById("load-example").addEventListener("click", () => {
    sourceEl.value = EXAMPLE;
    update();
    sourceEl.focus();
  });
  document.getElementById("clear-code").addEventListener("click", () => {
    sourceEl.value = "";
    update();
    sourceEl.focus();
  });
  document.getElementById("copy-regex").addEventListener("click", () => {
    const output = outputEl.textContent;
    if (output) copyText(output, "Regex copied.");
  });
  document.getElementById("copy-query").addEventListener("click", () => {
    try {
      copyText(getCurrentQuery(), "Full search query copied.");
    } catch (error) {
      copyStatusEl.textContent = error.message;
    }
  });
  document.getElementById("search-github").addEventListener("click", () => {
    try {
      const query = getCurrentQuery();
      const url = `https://github.com/search?type=code&q=${encodeURIComponent(query)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      copyStatusEl.textContent = error.message;
    }
  });

  update();
})();
