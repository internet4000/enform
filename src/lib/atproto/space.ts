/**
 * Spaces: records only their members can read (permissioned data, atproto proposal
 * 0016). A space is named by its authority (a DID), its type (an NSID) and its key;
 * each member keeps their own records for it in a space repo on their own PDS. There
 * is no server of ours: the authority's PDS is the space's host, and each member's
 * PDS answers for their records (docs/spaces.md).
 *
 * - Your own records in a space: from your PDS, with your session.
 * - Everyone else's: your PDS vouches for you (a delegation token, for this space
 *   only), the authority answers with a credential, bound to a key made here; each
 *   read sends it, signed with that key, to the PDS of whose records are read.
 */
import type {OAuthSession} from '@atproto/oauth-client-browser'
import {P256Keypair} from '@atproto/crypto'
import {createSpaceSigHeaders} from '@atproto/space'
import {SpaceRef, type DidString} from '@atproto/syntax'
import app from '#lib/config/app.json' with {type: 'json'}
import {resolveIdentity} from './identity'
import {XrpcError, type XrpcParams} from './xrpc'

export type Space = {
	/** Its address: at:space/{authority}/{type}/{key} */
	uri: string
	/** Whose space it is: the DID that decides who may read and write in it */
	authority: string
	/** What it holds: an NSID, whose lexicon lists its collections */
	type: string
	key: string
}

export type SpaceRecord = {
	/** Whose record it is: the member whose space repo holds it */
	repo: string
	collection: string
	rkey: string
	cid: string
	value: Record<string, unknown>
}

/** A space from its address, or undefined if it isn't one */
export function parseSpace(uri: string): Space | undefined {
	try {
		const ref = SpaceRef.parse(uri.trim())
		return {uri: ref.toString(), authority: ref.spaceDid, type: ref.spaceType, key: ref.skey}
	} catch {
		return undefined
	}
}

const query = (nsid: string, params: XrpcParams): `/${string}` => {
	const search = new URLSearchParams()
	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined) search.set(key, String(value))
	}
	return `/xrpc/${nsid}?${search}`
}

async function answer<T>(res: Response, nsid: string): Promise<T> {
	const body = await res.json().catch(() => undefined)
	if (!res.ok) {
		throw new XrpcError(res.status, body?.error, body?.message ?? `${nsid} failed (${res.status})`)
	}
	return body as T
}

/** A query to your own PDS, as yourself */
async function mine<T>(session: OAuthSession, nsid: string, params: XrpcParams): Promise<T> {
	return answer<T>(await session.fetchHandler(query(nsid, params)), nsid)
}

/** A procedure on your own PDS, as yourself */
async function send<T>(session: OAuthSession, nsid: string, input: object): Promise<T> {
	const res = await session.fetchHandler(`/xrpc/${nsid}`, {
		method: 'POST',
		headers: {'content-type': 'application/json'},
		body: JSON.stringify(input)
	})
	return answer<T>(res, nsid)
}

/** The spaces you are the authority of, or have written in, as your PDS lists them */
export async function listMySpaces(session: OAuthSession): Promise<Space[]> {
	const spaces: Space[] = []
	let cursor: string | undefined
	do {
		const page = await mine<{spaces: {space: string}[]; cursor?: string}>(
			session,
			'com.atproto.space.listSpaces',
			{limit: 100, cursor}
		)
		for (const {space} of page.spaces) {
			const parsed = parseSpace(space)
			if (parsed) spaces.push(parsed)
		}
		cursor = page.cursor
	} while (cursor && spaces.length < 1000)
	return spaces
}

type WireRecord = {collection: string; rkey: string; cid: string; value?: Record<string, unknown>}

const fromWire = (repo: string, records: WireRecord[]): SpaceRecord[] =>
	records.map(({collection, rkey, cid, value}) => ({
		repo,
		collection,
		rkey,
		cid,
		value: value ?? {}
	}))

/** Your own records in a space, from your PDS */
export async function listMyRecords(session: OAuthSession, space: Space): Promise<SpaceRecord[]> {
	const {records} = await mine<{records: WireRecord[]}>(session, 'com.atproto.space.listRecords', {
		space: space.uri,
		repo: session.did,
		limit: app.reads.pageSize
	})
	return fromWire(session.did, records)
}

type Credential = {token: string; keypair: P256Keypair; expires: number}

/** Credentials held, by space and account: in memory only, for minutes */
const credentials = new Map<string, Promise<Credential>>()

/** A credential's life, a little short of the authority's 10 minutes */
const CREDENTIAL_MS = 9 * 60 * 1000

/** Where an account's PDS is: a space's host, when it's the authority's */
const pdsOf = async (did: string) => (await resolveIdentity(did)).pds

/**
 * A credential to read the space, from its authority: asked with a delegation token
 * from your PDS (it vouches for who you are, for this space only), bound to a key
 * made in this browser for it, never sent anywhere
 */
async function credentialFor(session: OAuthSession, space: Space): Promise<Credential> {
	const key = `${session.did} ${space.uri}`
	const held = credentials.get(key)
	if (held) {
		const credential = await held.catch(() => undefined)
		if (credential && credential.expires > Date.now()) return credential
	}
	const asked = (async () => {
		const {token: delegationToken} = await mine<{token: string}>(
			session,
			'com.atproto.space.getDelegationToken',
			{space: space.uri}
		)
		const keypair = await P256Keypair.create()
		const res = await fetch(
			new URL('/xrpc/com.atproto.space.authorizeSpaceSync', await pdsOf(space.authority)),
			{
				method: 'POST',
				headers: {'content-type': 'application/json'},
				body: JSON.stringify({space: space.uri, credentialKey: keypair.did(), delegationToken}),
				signal: AbortSignal.timeout(app.reads.timeoutMs)
			}
		)
		const {credential} = await answer<{credential: string}>(
			res,
			'com.atproto.space.authorizeSpaceSync'
		)
		return {token: credential, keypair, expires: Date.now() + CREDENTIAL_MS}
	})()
	credentials.set(key, asked)
	asked.catch(() => credentials.delete(key))
	return asked
}

/** A read with a credential, signed for the account whose PDS answers it */
async function withCredential<T>(
	credential: Credential,
	audience: string,
	nsid: string,
	params: XrpcParams
): Promise<T> {
	const {headers} = await createSpaceSigHeaders({
		authorization: `Atproto-Space-Credential ${credential.token}`,
		audience: audience as DidString,
		keypair: credential.keypair
	})
	const res = await fetch(new URL(query(nsid, params), await pdsOf(audience)), {
		headers,
		signal: AbortSignal.timeout(app.reads.timeoutMs)
	})
	return answer<T>(res, nsid)
}

/** Who has written in the space, as its authority knows them */
export async function listWriters(session: OAuthSession, space: Space): Promise<string[]> {
	const credential = await credentialFor(session, space)
	const writers: string[] = []
	let cursor: string | undefined
	do {
		const page = await withCredential<{repos: {repo: string; $type?: string}[]; cursor?: string}>(
			credential,
			space.authority,
			'com.atproto.space.listWriters',
			{space: space.uri, limit: 1000, cursor}
		)
		for (const entry of page.repos) {
			if (!entry.$type?.endsWith('#repoRemoved')) writers.push(entry.repo)
		}
		cursor = page.repos.length ? page.cursor : undefined
	} while (cursor && writers.length < 10000)
	return [...new Set(writers)]
}

/** A member's records in the space, from their own PDS */
export async function listWriterRecords(
	session: OAuthSession,
	space: Space,
	writer: string
): Promise<SpaceRecord[]> {
	if (writer === session.did) return listMyRecords(session, space)
	const credential = await credentialFor(session, space)
	const {records} = await withCredential<{records: WireRecord[]}>(
		credential,
		writer,
		'com.atproto.space.listRecords',
		{space: space.uri, repo: writer, limit: app.reads.pageSize}
	)
	return fromWire(writer, records)
}

export type SpaceWrite = {uri: string; cid: string}

/** A new record in your own space repo (made there on the first one) */
export function createSpaceRecord(
	session: OAuthSession,
	space: Space,
	collection: string,
	record: Record<string, unknown>
): Promise<SpaceWrite> {
	return send(session, 'com.atproto.space.createRecord', {
		space: space.uri,
		repo: session.did,
		collection,
		record: {$type: collection, ...record}
	})
}

export function putSpaceRecord(
	session: OAuthSession,
	space: Space,
	collection: string,
	rkey: string,
	record: Record<string, unknown>
): Promise<SpaceWrite> {
	return send(session, 'com.atproto.space.putRecord', {
		space: space.uri,
		repo: session.did,
		collection,
		rkey,
		record: {$type: collection, ...record}
	})
}

export async function deleteSpaceRecord(
	session: OAuthSession,
	space: Space,
	collection: string,
	rkey: string
): Promise<void> {
	await send(session, 'com.atproto.space.deleteRecord', {
		space: space.uri,
		repo: session.did,
		collection,
		rkey
	})
}
