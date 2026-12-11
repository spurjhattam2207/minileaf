# Minileaf: a local LaTeX editor and compiler for Mac, Linux and Windows

**Minileaf is a lightweight, Overleaf-style LaTeX editor that runs entirely on your own machine.** Write LaTeX in the browser, hit **Recompile**, and see the PDF next to your source. No account, no cloud, no upload limits, and your documents never leave your computer.

If you have been searching for an *offline Overleaf alternative*, a *local LaTeX editor for macOS*, or a simple way to *compile LaTeX on a Mac* without learning a heavyweight IDE, this is for you.

<!-- Add a screenshot here: docs/screenshot.png -->

## Why Minileaf

- **Runs offline.** Everything is served from `localhost`; the editor is bundled, so there are no CDN calls.
- **Overleaf-like workflow.** Project dashboard, file tree, document outline, editor and live PDF preview in one window.
- **Uses your own TeX install.** Compiles with `latexmk` (MacTeX / BasicTeX / TeX Live), or falls back to [Tectonic](https://tectonic-typesetting.github.io/) if that is all you have.
- **Plain files on disk.** Every project is an ordinary folder, so it works with Git, Dropbox, iCloud or any backup tool.
- **Tiny.** One Node.js server file and one HTML file. One dependency (CodeMirror 5).

## Features

| | |
|---|---|
| **Projects** | Create projects from Article, Report, Beamer (slides) or Blank templates; list, open and delete them from the dashboard. |
| **File tree** | Create, rename and delete files and folders; upload images and other assets; image preview. |
| **Document outline** | Live `\part`, `\chapter`, `\section`, `\subsection` tree for the open file; click to jump, current section highlighted. |
| **Editor** | LaTeX syntax highlighting, line numbers, bracket matching and auto-close, line wrapping, autosave. |
| **PDF preview** | Side-by-side preview using the browser's built-in PDF viewer; one-click PDF download. |
| **Build logs** | A **Logs** button with error and warning counts; click an error line to jump to the file and line. |
| **Shortcuts** | `Cmd/Ctrl + Enter` compile, `Cmd/Ctrl + S` save. |
| **Layout** | Drag the dividers to resize the sidebar, editor and preview. |

## Install on macOS

You need Node.js and a TeX distribution. With [Homebrew](https://brew.sh):

```bash
# 1. Node.js (v18 or newer)
brew install node

# 2. A TeX distribution: pick one
brew install --cask basictex     # small (~100 MB), add packages with tlmgr
brew install --cask mactex-no-gui # full MacTeX (~5 GB), everything included
brew install tectonic            # alternative engine, downloads packages on demand

# 3. Minileaf
git clone https://github.com/spurjhattam2207/minileaf.git
cd minileaf
npm install
npm start
```

Open **http://localhost:3000**. On first run after installing BasicTeX or MacTeX, restart your terminal so `/Library/TeX/texbin` is on your `PATH` (Minileaf also looks there itself).

Missing a LaTeX package with BasicTeX? Install it with `sudo tlmgr install <package>`.

## Install on Linux and Windows

Install Node.js 18+ and TeX Live (Linux) or MiKTeX / TeX Live (Windows) with `latexmk` available, then run the same `git clone`, `npm install`, `npm start` steps. Minileaf is developed and tested on macOS; the Linux path should work as is, and Windows is untested.

## Usage

1. Click **New project**, choose a name and template.
2. Edit `main.tex`. Changes autosave.
3. Press **Recompile** (or `Cmd/Ctrl + Enter`). The PDF appears on the right.
4. If the build fails, the **Logs** panel opens; click an error to jump to it.

Projects are stored in `projects/<project-name>/`. Build output goes to a hidden `.build/` folder inside each project and is never shown in the file tree.

### Configuration

| Setting | How |
|---|---|
| Port | `PORT=4000 npm start` |
| Engine | Automatic: `latexmk` if found, otherwise `tectonic` |

## How it works

A dependency-free Node.js HTTP server exposes a small JSON API for projects and files, runs `latexmk -pdf -interaction=nonstopmode -file-line-error` in the project directory (90 second timeout), and serves the resulting PDF. The front end is a single HTML file with vanilla JavaScript and CodeMirror 5.

## Limitations

- Single user, no authentication. The server binds to `127.0.0.1` only; do not expose it to a network.
- Only the root `.tex` file (`main.tex`, or the first root file containing `\documentclass`) is compiled. `\input` and `\include` from it work.
- The PDF preview uses the browser's native viewer, so it may return to page 1 after a recompile.
- No real-time collaboration, version history, spell check or Git integration inside the app.

## FAQ

**Is this an Overleaf alternative that works offline?**
Yes. Minileaf runs on `localhost` with your own TeX installation, so it works without an internet connection.

**What is the best way to compile LaTeX on a Mac?**
Install BasicTeX or MacTeX with Homebrew and use any editor that calls `latexmk`. Minileaf wraps that in a browser UI with a PDF preview and error navigation.

**Does it support BibTeX and biber?**
`latexmk` handles bibliography runs automatically when your TeX install provides the tools. This has not been tested thoroughly here.

**Where are my files?**
In the `projects/` folder next to `server.js`, as normal folders and files.

## Contributing

Issues and pull requests are welcome. The whole app is `server.js` and `public/index.html`, so it is easy to read and change.

## License

[MIT](LICENSE): free for anyone to use, modify and share.

---

*Keywords: local LaTeX editor, offline Overleaf alternative, LaTeX compiler for Mac, macOS LaTeX editor, self-hosted Overleaf, latexmk web UI, Tectonic, MacTeX, BasicTeX, PDF preview.*
