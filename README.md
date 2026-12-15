# GitHub Code Search Regex Generator

A static, dependency-free browser tool that converts source-code snippets into regular expressions for GitHub Code Search.

## Features

- Whitespace-tolerant matching, including tabs and line breaks.
- Case-insensitive matching by default; optional case-sensitive matching using GitHub's `(?-i)` inline flag.
- C/C++-aware tokenization for identifiers, numbers, strings, comments, and operators.
- Prevents whitespace removal from accidentally merging adjacent tokens (for example, `+ +` into `++`).
- Optional GitHub search qualifiers for repository, language, file extension, and file path.
- File-extension filtering uses GitHub's documented `path:` glob syntax (for example, `path:*.cpp`) and accepts extensions with or without a leading dot.
- Copy the regex or the complete search query, or open the query directly on GitHub.
- All processing runs locally in the browser. The code you paste is not sent to this site.

## Use locally

Open `index.html` in a modern browser. No build step, package manager, server, or API key is required.

## Publish with GitHub Pages

1. Create a new GitHub repository, for example `github-code-search-regex-generator`.
2. Upload `index.html`, `styles.css`, `app.js`, and `README.md` to the repository's root directory.
3. Open the repository's **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select the `main` branch and `/ (root)` folder, then save.
6. After GitHub Pages finishes publishing, the site will be available at the Pages URL shown in that settings panel. For a project repository, the URL is typically `https://OWNER.github.io/REPOSITORY/`.

## Notes and limitations

- The generator matches source text, not language semantics or syntax trees. Matches can occur in comments or string literals, and a match does not prove code provenance.
- The lexer is intentionally lightweight. It handles common C/C++ tokens and literals, but is not a full compiler lexer or parser. For unusual language extensions or raw-literal edge cases, inspect the generated expression before relying on it.
- GitHub Code Search supports RE2-style regular expressions and does not support look-around assertions. The generator does not use look-around.
- File extensions are filtered with the documented `path:` glob qualifier (for example, `path:*.txt`), which is distinct from GitHub's language filter. The optional language and extension filters can be combined.
- GitHub may require you to be signed in to search code, and search results are subject to GitHub's indexing and access limitations.

## Official documentation

- [Understanding GitHub Code Search syntax](https://docs.github.com/en/search-github/github-code-search/understanding-github-code-search-syntax)
- [RE2 syntax reference](https://github.com/google/re2/wiki/Syntax)

## Credits and attribution

This project was created collaboratively with assistance from **OpenAI ChatGPT (GPT-6)**. ChatGPT helped with the project design, implementation, documentation, and validation. The repository owner provided the requirements, reviewed the result, and is responsible for maintaining and publishing the project.

This is an independent community project. It is not affiliated with, sponsored by, or endorsed by OpenAI or GitHub.
