import {expect, test} from 'vitest'
import {
	DECLARED_SCOPES,
	actionsFor,
	allowsBlob,
	allowsRepo,
	allowsSpaceRead,
	allowsSpaceWrite,
	allowsSpacesSelf,
	scopeForBlob,
	scopeForSpace,
	scopeForRepo,
	withScopes
} from './scopes'

test('sign-in alone allows no writes', () => {
	expect(allowsRepo('atproto', 'app.bsky.feed.post', 'create')).toBe(false)
})

test('declared collections are authorized one collection and action at a time', () => {
	const scope = scopeForRepo('radio.4000.track', 'create')
	expect(scope).toBe('repo:radio.4000.track?action=create')
	const granted = `atproto ${scope}`
	expect(allowsRepo(granted, 'radio.4000.track', 'create')).toBe(true)
	expect(allowsRepo(granted, 'radio.4000.track', 'delete')).toBe(false)
	expect(allowsRepo(granted, 'radio.4000.profile', 'create')).toBe(false)
})

test('other collections need the action on all collections', () => {
	const scope = scopeForRepo('com.example.recipe', 'create')
	expect(scope).toBe('repo:*?action=create')
	expect(allowsRepo(`atproto ${scope}`, 'com.example.recipe', 'create')).toBe(true)
})

test('every scope asked for is declared', () => {
	for (const scope of [
		scopeForRepo('a.b.c', 'update'),
		scopeForRepo('app.bsky.feed.post', 'delete'),
		scopeForBlob('image/png'),
		scopeForBlob('application/pdf')
	]) {
		expect(DECLARED_SCOPES).toContain(scope)
	}
})

test('step-up keeps what was granted for one collection, not undeclared or broad ones', () => {
	const granted =
		'atproto repo:a.b.c?action=create repo:app.bsky.feed.post?action=create repo:*?action=delete blob:*/* blob:image/*'
	const next = withScopes(granted, [scopeForRepo('a.b.c', 'create')])
	expect(next).toBe(
		'atproto repo:app.bsky.feed.post?action=create blob:image/* repo:*?action=create'
	)
})

test('blob scopes, narrowest first', () => {
	expect(scopeForBlob('image/png')).toBe('blob:image/*')
	expect(scopeForBlob('application/pdf')).toBe('blob:*/*')
	expect(allowsBlob('atproto blob:image/*', 'image/png')).toBe(true)
	expect(allowsBlob('atproto', 'image/png')).toBe(false)
})

test('an edit needs create and update, as putRecord is checked by the PDS', () => {
	expect(actionsFor('update')).toEqual(['create', 'update'])
	expect(actionsFor('create')).toEqual(['create'])
	expect(actionsFor('delete')).toEqual(['delete'])
})

const space = {
	uri: 'at:space/did:plc:alice/com.example.forum/self',
	authority: 'did:plc:alice',
	type: 'com.example.forum',
	key: 'self'
}

test("spaces: your own, everyone's in them, and writing, each its own permission", () => {
	const SPACES_SELF_SCOPE = scopeForSpace('*', 'read_self')
	const SPACES_READ_SCOPE = scopeForSpace(space.type, 'read')
	expect(SPACES_SELF_SCOPE).toBe('space:*?authority=*&action=read_self')
	expect(SPACES_READ_SCOPE).toBe('space:*?authority=*&action=read')
	expect(allowsSpacesSelf('atproto')).toBe(false)
	expect(allowsSpacesSelf(`atproto ${SPACES_SELF_SCOPE}`)).toBe(true)
	expect(allowsSpaceRead(`atproto ${SPACES_SELF_SCOPE}`, space)).toBe(false)
	expect(allowsSpaceRead(`atproto ${SPACES_READ_SCOPE}`, space)).toBe(true)
	expect(allowsSpacesSelf(`atproto ${SPACES_READ_SCOPE}`)).toBe(true)
	const create = `atproto ${scopeForSpace(space.type, 'create')}`
	expect(allowsSpaceWrite(create, space, 'com.example.post', 'create')).toBe(true)
	expect(allowsSpaceWrite(create, space, 'com.example.post', 'delete')).toBe(false)
	for (const scope of [SPACES_SELF_SCOPE, SPACES_READ_SCOPE, scopeForSpace(space.type, 'update')]) {
		expect(DECLARED_SCOPES).toContain(scope)
	}
})

test('writing in every space is broad: not carried into the next request', () => {
	const read = scopeForSpace('*', 'read')
	const granted = `atproto ${read} ${scopeForSpace('*', 'create')}`
	expect(withScopes(granted, [])).toBe(`atproto ${read}`)
})
