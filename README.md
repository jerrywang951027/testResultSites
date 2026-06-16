# testResultSites

A static [GitHub Pages](https://pages.github.com/) site that lists HTML test reports
stored under [`reports/`](reports/).

## How it works

- Drop any `*.html` report into the `reports/` folder.
- Run the generator to (re)build the root `index.html`:

  ```bash
  npm run build:index
  ```

- `index.html` lists every report (newest first) with a live search filter.
  Each report is also reachable directly at its own URL:

  ```
  https://jerrywang951027.github.io/testResultSites/reports/<filename>.html
  ```

The generator (`scripts/build-index.mjs`) reads each report's `<title>` and parses
the timestamp from filenames of the form `<name>_YYYYMMDDTHHMMSSZ.html`.

## Publishing

GitHub Pages is configured to **deploy from the `main` branch (root folder)**.
After adding reports, regenerate the index, then commit and push:

```bash
npm run build:index
git add -A
git commit -m "Add report"
git push
```

GitHub rebuilds the site automatically on every push to `main`.
