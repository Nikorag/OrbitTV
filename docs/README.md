# Orbit documentation site

Jekyll site (just-the-docs theme) published with GitHub Pages from the `docs/` folder.

## Preview locally

```sh
cd docs
bundle install
bundle exec jekyll serve   # http://localhost:4000/OrbitTV/
```

## Publish

In the repository: **Settings, Pages, Build and deployment, Source: Deploy from a branch**, branch `main`, folder `/docs`.
The site appears at https://nikorag.github.io/OrbitTV/.

## Editing

Pages are the Markdown files in this folder; `nav_order` in each front matter sets the sidebar order. Screenshots live in `assets/`.
