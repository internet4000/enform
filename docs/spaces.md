# Spaces

A space keeps records that only its members can read: atproto's permissioned data
([proposal 0016](https://github.com/bluesky-social/proposals/blob/main/0016-permissioned-data/README.md),
live since December 2026, still marked beta). enform reads and writes them as specified,
with no server of its own (`src/lib/atproto/space.ts`, `src/routes/spaces`).

## What a space is

- An address: `at:space/{authority}/{type}/{key}`. The **authority** is a DID, whose
  space it is: its policy decides who reads and writes. The **type** is an NSID whose
  lexicon (`"type": "space"`) lists the collections it holds. The **key** names one
  space of that type.
- No one keeps the whole space. Each member writes their own records to a space repo
  on their own PDS; the authority's PDS is the space's host, and knows who has written.
- Nothing about a space is public: who is in it isn't listed anywhere, unless its
  policy publishes it.

## What enform does

As the account you act as (a profile on this device has none), from your page's
"Your spaces", or a space's address:

- **Your spaces**: `com.atproto.space.listSpaces` on your PDS lists those you are the
  authority of, or have written in. A space shared with you where you haven't written
  yet isn't listed: it opens from its address.
- **Your records in a space**: `listRecords` on your PDS, with your session.
- **Its members' records**: your PDS vouches for you, for that space only
  (`getDelegationToken`); the authority's PDS answers with a credential
  (`authorizeSpaceSync`), bound to a P-256 key made in the browser for it, in memory
  only, for minutes. The authority lists who has written (`listWriters`); each member's
  records come from their own PDS, the credential signed for it (RFC 9421, with
  `@atproto/space`). Someone the authority doesn't let in is told so, and shown nothing.
- **Writing**: your own records only, in your own space repo
  (`createRecord`, `deleteRecord`), with forms from the lexicons of the collections the
  space's type lists.

Always clear: which app (the type's domain), whose space (the authority, by name), and
who you act as.

## Permissions

Asked for when needed, each its own step-up, as for repos (docs/principles.md):

- `read_self`: which spaces you are in, and your records in them;
- `read`: the members' records, in the spaces you are a member of;
- `create`, `update`, `delete`: your records in them, one action at a time, not carried
  on to the next request.

The authorization server accepts only scopes the client metadata declares, as exact
strings, and which spaces there will be isn't known then. So a space type listed in
`src/lib/config/permissions.json` (`spaces`) is asked for alone
(`space:<type>?authority=*&…`); any other with every type's (`space:*?authority=*&…`).
Servers show that one as sensitive, covering every space, and ask you to trust the app
with it: enform says so before asking.

## Not yet

- Making a space, and choosing its members (`createSpace`, `memberspace.putMembers`).
- Editing a record in a space (`putRecord`), blobs in spaces.
- Being told of changes: notifications need an HTTPS endpoint, a server. enform reads
  again instead.
- Client attestation, which some spaces require of apps: it needs a key an app keeps,
  which a page in a browser can't keep secret.
- Space types known by enform's directory, asked for alone.
