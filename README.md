# jonahoffman.github.io

Personal site. Plain Jekyll in `docs/`, no theme; GitHub Pages builds it from `main` / `docs`.

## Words (edit freely)
- `docs/index.md`: home page. The tagline and projects intro are in the front matter; the bio is the body.
- `docs/now.md`: the /now page. Bump `updated:` when you edit it.
- `docs/_data/experience.yml`, `docs/_data/profile.yml`: work history, education, skills. These feed the home page, /resume/ and /llms.txt.
- `docs/_posts/`: project write-ups. `summary:` is the one-liner shown in lists.
- `docs/_config.yml`: name, contact links, and the site description used by search and llms.txt.
- `docs/_data/photos.yml`: optional photo captions.

## Design
`docs/_layouts/`, `docs/_includes/head.html`, `docs/assets/style.css`, `docs/assets/photography.css`, `docs/llms.txt`.

## Photos
Drop images into `docs/photography/photos/` (about 2400px on the long edge). They appear automatically.

## Preview
```
docker run --rm -p 4000:4000 -v "$PWD/docs":/srv/site -v jo-site-gems:/usr/local/bundle -w /srv/site ruby:3.3 \
  bash -c "bundle install --quiet && bundle exec jekyll serve --host 0.0.0.0 --force_polling"
```
Then open http://localhost:4000.
