/**
 * A local atproto network for end-to-end tests (Node 24+, not Bun: the PDS uses
 * better-sqlite3). @atproto/dev-env runs a PLC directory (in memory) and a PDS (SQLite
 * in a temp directory, OAuth with its sign-in pages over http://localhost), plus a
 * DNS-over-HTTPS answerer for `_atproto` and `_lexicon` TXT lookups. It then creates
 * the accounts in e2e/network.json, publishes the lexicons in e2e/lexicons/ and makes
 * the spaces in e2e/network.json (with a note from each member), writes
 * the endpoints and the app's e2e config to e2e/.network/, and runs until stopped.
 *
 * LOG_ENABLED=true shows the PDS's logs.
 */
import config from './network.json' with {type: 'json'}
import {startDns} from './network/dns.mjs'
import {schemas} from './network/lexicons.mjs'
import {E2E_APP_CONFIG, ENDPOINTS, writeAppConfig, writeEndpoints} from './network/app-config.mjs'

process.env.LOG_ENABLED ??= 'false'
// After LOG_ENABLED, which the PDS's logger reads when it loads
const {TestNetworkNoAppView} = await import('@atproto/dev-env')

const {ports} = config

const network = await TestNetworkNoAppView.create({
	plc: {port: ports.plc},
	pds: {port: ports.pds}
})
const agent = network.pds.getAgent()

/** @type {Record<string, string>} handle → DID */
const dids = {}
for (const account of config.accounts) {
	const {data} = await agent.createAccount(account)
	dids[account.handle] = data.did
}

/** @type {Record<string, string>} lexicon authority → its publisher's DID */
const authorities = {}
for (const {authority, publisher} of config.lexicons) {
	const account = config.accounts.find((a) => a.handle === publisher)
	await agent.login({identifier: account.handle, password: account.password})
	for (const schema of await schemas(authority)) {
		await agent.com.atproto.repo.createRecord({
			repo: agent.assertDid,
			collection: 'com.atproto.lexicon.schema',
			rkey: schema.id,
			record: {$type: 'com.atproto.lexicon.schema', ...schema}
		})
	}
	authorities[authority] = dids[publisher]
}

/** A procedure on the local PDS, as the account last logged in */
async function call(nsid, input) {
	const res = await fetch(new URL(`/xrpc/${nsid}`, network.pds.url), {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			authorization: `Bearer ${agent.session.accessJwt}`
		},
		body: JSON.stringify(input)
	})
	const body = await res.json().catch(() => ({}))
	if (!res.ok) throw new Error(`${nsid}: ${res.status} ${JSON.stringify(body)}`)
	return body
}

/** @type {Record<string, string>} space name → its address */
const spaces = {}
for (const {name, authority, type, members, notes} of config.spaces) {
	const owner = config.accounts.find((a) => a.handle === authority)
	await agent.login({identifier: owner.handle, password: owner.password})
	const {space} = await call('com.atproto.space.createSpace', {
		spaceType: type,
		skey: name,
		policy: {$type: 'com.atproto.memberspace.policy'}
	})
	await call('com.atproto.memberspace.putMembers', {
		space,
		members: members.map((handle) => ({did: dids[handle], read: true, write: true}))
	})
	for (const {by, text} of notes) {
		const writer = config.accounts.find((a) => a.handle === by)
		await agent.login({identifier: writer.handle, password: writer.password})
		await call('com.atproto.space.createRecord', {
			space,
			repo: dids[by],
			collection: 'test.enform.note',
			record: {$type: 'test.enform.note', text, createdAt: new Date().toISOString()}
		})
	}
	spaces[name] = space
}

const endpoints = {
	plc: network.plc.url,
	pds: network.pds.url,
	dns: `http://localhost:${ports.dns}/dns-query`,
	dids,
	authorities,
	spaces
}
await writeAppConfig(endpoints)
await writeEndpoints(endpoints)
// Last, so that it answering means the network is ready
const dns = await startDns({port: ports.dns, pds: network.pds.url, lexicons: authorities})

console.log(JSON.stringify(endpoints, null, 2))
console.log(`Endpoints: ${ENDPOINTS}\nApp config: ${E2E_APP_CONFIG}`)

async function stop() {
	dns.close()
	await network.close()
	process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
