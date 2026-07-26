/** Branded ID types so the compiler enforces performer-identity-as-entity (spec §4.1)
 *  and prevents mixing up the various string identifiers. */

declare const brand: unique symbol;
export type Brand<T, B extends string> = T & { readonly [brand]: B };

export type PerformerId = Brand<string, 'PerformerId'>;
export type ActId = Brand<string, 'ActId'>;
export type DocumentId = Brand<string, 'DocumentId'>;

export const asPerformerId = (s: string): PerformerId => s as PerformerId;
export const asActId = (s: string): ActId => s as ActId;
export const asDocumentId = (s: string): DocumentId => s as DocumentId;

/** Random unique id (crypto.randomUUID is available in browsers, Node 20 and jsdom). */
const newId = (): string => crypto.randomUUID();

export const newPerformerId = (): PerformerId => asPerformerId(newId());
export const newActId = (): ActId => asActId(newId());
export const newDocumentId = (): DocumentId => asDocumentId(newId());
