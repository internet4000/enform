/**
 * Which permissions a session holds and which to ask for, using atproto's own scope
 * library (https://atproto.com/specs/permission).
 *
 * An authorization server accepts only scopes the client metadata declares, as exact
 * strings. So collections listed in config/permissions.json are authorized one
 * collection and action at a time, any other collection with `repo:*` for that action;
 * the same for space types.
 */
import {ScopePermissions} from '@atproto/oauth-scopes'
import type {NsidString, SpaceRefString} from '@atproto/syntax'
import type {Space} from '#lib/atproto/space'
import permissions from '#lib/config/permissions.json' with {type: 'json'}

export type RepoAction = 'create' | 'update' | 'delete'

export const BASE_SCOPE = 'atproto'

const ACTIONS: RepoAction[] = ['create', 'update', 'delete']

export const repoScope = (collection: string, action: RepoAction) =>
	`repo:${collection}?action=${action}`

export const blobScope = (accept: string) => `blob:${accept}`

export type SpaceAction = 'read_self' | 'read' | RepoAction

/** Space types asked for alone (none yet: an empty list types as never[]) */
const SPACE_TYPES: string[] = permissions.spaces

const SPACE_ACTIONS: SpaceAction[] = ['read_self', 'read', ...ACTIONS]

/**
 * Spaces (docs/spaces.md), of a type in any space it's in, or of every type (`*`):
 * seeing which you are in and your own records in them (`read_self`), reading the
 * others' records in those you are a member of (`read`), writing your own (any
 * collection the type lists, one action at a time). Types listed in
 * config/permissions.json are asked for alone; any other, with every type's.
 */
export const spaceScope = (type: string, action: SpaceAction) =>
	action === 'read' || action === 'read_self'
		? `space:${type}?authority=*&action=${action}`
		: `space:${type}?authority=*&collection=*&action=${action}`

/** Every scope enform may ask for, as its client metadata declares them */
export const DECLARED_SCOPES: string[] = [
	BASE_SCOPE,
	...ACTIONS.map((action) => repoScope('*', action)),
	...permissions.collections.flatMap((collection) =>
		ACTIONS.map((action) => repoScope(collection, action))
	),
	...permissions.blobs.map(blobScope),
	...['*', ...SPACE_TYPES].flatMap((type) =>
		SPACE_ACTIONS.map((action) => spaceScope(type, action))
	)
]

/**
 * The permissions a write needs, as the PDS checks them: an update is sent with
 * putRecord, which can also create the record, so it needs both create and update
 */
export function actionsFor(action: RepoAction): RepoAction[] {
	return action === 'update' ? ['create', 'update'] : [action]
}

export function allowsRepo(granted: string | undefined, collection: string, action: RepoAction) {
	return new ScopePermissions(granted).allowsRepo({collection, action})
}

export function allowsBlob(granted: string | undefined, mime: string) {
	return new ScopePermissions(granted).allowsBlob({mime})
}

const spaceTarget = (space: Space) => space.uri as SpaceRefString

/** Whether a space type can be authorized alone */
export function isDeclaredSpace(type: string): boolean {
	return SPACE_TYPES.includes(type)
}

/** The declared scope that allows this in a space of this type: its own, else every type's */
export function scopeForSpace(type: string, action: SpaceAction): string {
	return spaceScope(isDeclaredSpace(type) ? type : '*', action)
}

/** Whether the session lists your spaces and reads your own records in them */
export function allowsSpacesSelf(granted: string | undefined) {
	return new ScopePermissions(granted).allowsSpace(
		{spaceType: '*', authority: '*', skey: '*'},
		{action: 'read_self'}
	)
}

/** Whether the session reads everyone's records in this space */
export function allowsSpaceRead(granted: string | undefined, space: Space) {
	return new ScopePermissions(granted).allowsSpace(spaceTarget(space), {action: 'read'})
}

export function allowsSpaceWrite(
	granted: string | undefined,
	space: Space,
	collection: string,
	action: RepoAction
) {
	return new ScopePermissions(granted).allowsSpace(spaceTarget(space), {
		action,
		collection: collection as NsidString
	})
}

/** Whether writing to this collection can be authorized for it alone */
export function isDeclared(collection: string): boolean {
	return permissions.collections.includes(collection)
}

/** The declared scope that allows this write: the collection's own, else all collections' */
export function scopeForRepo(collection: string, action: RepoAction): string {
	return repoScope(isDeclared(collection) ? collection : '*', action)
}

/** The narrowest declared blob scope that allows this MIME type */
export function scopeForBlob(mime: string): string {
	const accept =
		permissions.blobs.find(
			(pattern) => pattern !== '*/*' && allowsBlob(blobScope(pattern), mime)
		) ?? '*/*'
	return blobScope(accept)
}

/** A permission over every collection or every file type, given for one action only */
export const isBroad = (scope: string) =>
	scope.startsWith('repo:*') ||
	scope === blobScope('*/*') ||
	ACTIONS.some((action) => scope === spaceScope('*', action))

/**
 * The scope to request so that `needed` is allowed too. A new authorization replaces
 * the session's scope, so it's what was granted so far plus what's new, limited to
 * declared scopes (anything else would be refused). Broad ones (every collection, every
 * file type) were given for the action that needed them: not carried on, so they end
 * at the next request.
 */
export function withScopes(granted: string | undefined, needed: string[]): string {
	const held = (granted ?? '')
		.split(' ')
		.filter((scope) => DECLARED_SCOPES.includes(scope) && !isBroad(scope))
	return [...new Set([BASE_SCOPE, ...held, ...needed])].join(' ')
}
