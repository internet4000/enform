/**
 * `$app/paths` in the embed: enform's paths become links to an enform instance: the one
 * the element names; else the one it was built with (its ORIGIN and BASE_PATH, as the
 * app's); else the folder it was loaded from, as an instance serves it next to its app
 */
declare const __ENFORM__: string

let base = __ENFORM__ || new URL('./', import.meta.url).href

/** The enform instance the embed links to */
export function linkTo(instance: string) {
	base = instance.endsWith('/') ? instance : `${instance}/`
}

/** A page of the instance: its address after `#`, as enform's own links (hash routing) */
export function resolve(path: string): string {
	return new URL(`#/${path.replace(/^\//, '')}`, base).href
}
