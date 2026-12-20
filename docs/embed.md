# Embed

`<enform-embed>` shows a profile on any web page. In an app (`app="…"`), their home
there: the app, whose profile it is (picture, name, handle, words), a shelf per type
their repo has there (its first records, read or play them all), and the reader.
Without `app`, all their apps, as icons, each opening its home in place. It is enform's own view,
read-only: each record links to its page in enform, where its owner can edit it.

    <script type="module" src="https://cdn.jsdelivr.net/npm/@internet4000/enform@0"></script>
    <enform-embed actor="hwww.org" app="4000.radio"></enform-embed>

In enform, it is ready to copy: on a profile's screen in an app, its menu (⋯) › Embed
this profile (in that app); on a person's page, Embed this profile, at its end (all
their apps). It loads the embed's current version from npm and names the instance it
was copied from (`enform`), so its links come back there.

- `actor`: whose profile, a handle or a DID.
- `app` (optional): the app, by its domain (`4000.radio`, `tangled.org`, `bsky.app`);
  without it, all of theirs.
- `enform` (optional): the enform instance its links go to. By default, the one it was
  built with (its `ORIGIN` and `BASE_PATH`, docs/self-host.md; on npm, the
  internet4000/enform repository's GitHub Pages), else the folder it was loaded from.
  enform's code names no address of its own.

## Where to load it from

- **npm**, `@internet4000/enform` (`packages/enform`): from a CDN as above, which serves
  any npm package (pin a version, `@0.1.0`, so the page changes only when you choose),
  or installed and imported (`import '@internet4000/enform'`).
- **A copy next to your page**: `enform-embed.js`, built with the app (`bun run build`,
  in `dist/`) and served by every instance. Your page then depends on nobody.

On a Tangled site, for example: a repo with an `index.html` loading it, pushed, is
served at `https://<you>.tngl.io/<repo>/`.

## Publish

From GitHub Actions (`.github/workflows/npm.yml`), with npm's trusted publishing: no
token, and each version records where it was built (provenance). A version is published
by pushing its tag:

    # packages/enform/package.json: "version": "0.1.1", committed
    git tag enform-v0.1.1
    git push origin enform-v0.1.1

The workflow runs the end-to-end suite (`.github/workflows/e2e.yml`), checks that the
tag matches the package's version, runs `bun run verify`,
builds the embed and publishes it.

Set up once, by hand: npm lets a package trust a workflow only once it exists.

1. Publish its first version yourself: `npm login`, then `npm publish` in
   `packages/enform` (it builds the embed first).
2. On npmjs.com, the package's Settings › Trusted publishing: GitHub Actions,
   repository `internet4000/enform`, workflow `npm.yml`.
3. Optionally, in the same settings, require trusted publishing and disallow tokens.

## What it does

- Reads the repo from its own PDS, in the visitor's browser: no server, no account,
  nothing written. As enform does, it resolves handles and lexicons through the
  services in `src/lib/config/app.json` (DNS over HTTPS, a handle resolver) and asks
  for link previews (`services.linkCards`).
- Its styles are enform's, in the element's shadow root: the page's styles don't reach
  it, and its own don't leak out. It follows the visitor's light or dark mode.
- Media play in the reader, as in enform: on a page with a Content Security Policy,
  allow the players' scripts and frames (`csp` in `src/lib/config/app.json`).

## How it is built

`vite.embed.config.ts` compiles `src/embed/` with enform's components, without
SvelteKit: `src/embed/paths.ts` turns enform's paths into links to the instance,
`src/embed/session.ts` stands for a session with no one signed in, and the reader starts
as a bar. One ES module, its media players in it.
