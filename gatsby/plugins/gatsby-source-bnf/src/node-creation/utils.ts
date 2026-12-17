import { type NodeInput, type SourceNodesArgs } from "gatsby";
import { type Primitive } from "type-fest";

import { type FeedSimpleRecord } from "../downloader/types";
import { BnfNodeTypes, type BnfNodeType } from "../node-types";

export type BuiltIns = Primitive | Date | RegExp;

/**
 * Add's a numeric `order` property to all objects within arrays, recursively.
 * Used for creating nodes from nested arrays when we want to keep the same order
 * as the feed.
 *
 * Based on type-fest's `ReadonlyDeep`
 *
 * @see https://github.com/sindresorhus/type-fest/blob/main/source/readonly-deep.d.ts#L37
 */
export type OrderedDeep<O> = O extends BuiltIns | BuiltIns[]
	? O
	: O extends (infer U)[]
		? (OrderedDeep<U> & { order: number })[]
		: O extends object
			? { [K in keyof O]: OrderedDeep<O[K]> }
			: O;

export type TypedNodeInput<
	TNodeType extends BnfNodeType,
	TNodeContent,
> = NodeInput &
	TNodeContent & {
		// Internal Gatsby node stuff
		internal: {
			type: TNodeType;
		} & NodeInput["internal"];
	};

/**
 * Helper method to create a BNF-specific Gatsby GraphQL Node, that is, a node with a type starting with `Bnf`.
 *
 * @param nodeContent The content of the node to create, without any of the Gatsby internals
 * @param type The name of the node type, starting with `Bnf` e.g. `BnfDrug`
 * @param sourceNodesArgs The arguments to `sourceNodes` from Gatsby
 * @template TNodeContent The type of the node content
 */
export const createBnfNode = <TNodeContent extends { id?: string }>(
	nodeContent: TNodeContent,
	type: BnfNodeTypes,
	{
		createContentDigest,
		createNodeId,
		actions: { createNode },
	}: SourceNodesArgs
): void => {
	const content = JSON.stringify(nodeContent),
		contentDigest = createContentDigest(content);

	const node: TypedNodeInput<typeof type, TNodeContent> = {
		...nodeContent,
		// Core Schema v7.1.0 deprecates the legacy PHP `id`. Where a record
		// has no `id` (and no `sid` to back-fill from via `backfillLegacyIds`),
		// generate a stable id from its content so node creation never fails.
		id: nodeContent.id || createNodeId(`${type}-${contentDigest}`),
		internal: {
			type,
			content,
			contentDigest,
		},
	};

	createNode(node);
};

/**
 * Core Schema v7.1.0 removes the legacy PHP `id`; records are keyed by `sid`.
 * The downstream node creation and linking read `.id` extensively, so map
 * `sid` → `id` at ingest by recursively copying `sid` onto `id` for any object
 * that has a `sid`. Objects that have neither a `sid` nor an `id` (e.g.
 * about/guidance records, interaction/intro records, medical device types, and
 * sections) get an id generated at node-creation time instead (see
 * `createBnfNode`). The `id == null` guard is belt-and-braces only — a v7.1.0
 * feed never carries a legacy `id`.
 */
export const backfillLegacyIds = (value: unknown): void => {
	if (Array.isArray(value)) {
		value.forEach(backfillLegacyIds);
	} else if (value && typeof value === "object") {
		const obj = value as Record<string, unknown>;
		if (typeof obj.sid === "string" && obj.id == null) {
			obj.id = obj.sid;
		}
		Object.values(obj).forEach(backfillLegacyIds);
	}
};

export interface SimpleRecordNodeInput extends FeedSimpleRecord {
	order: number;
}

/**
 * Create nodes from simple records, for sections like about, guidance etc
 *
 * @param simpleRecords The list of simple records from the feed from which to create nodes
 * @param nodeType The type of node E.g. `BnfAboutSection`
 * @param sourceNodesArgs The arguments passed to Gatsby's `sourceNodes` function
 */
export const createSimpleRecordNodes = (
	simpleRecords: FeedSimpleRecord[],
	nodeType: BnfNodeTypes,
	sourceNodesArgs: SourceNodesArgs
): void => {
	simpleRecords.forEach((simpleRecord, order) => {
		const nodeContent: SimpleRecordNodeInput = {
			order,
			...simpleRecord,
		};

		createBnfNode(nodeContent, nodeType, sourceNodesArgs);
	});
};
