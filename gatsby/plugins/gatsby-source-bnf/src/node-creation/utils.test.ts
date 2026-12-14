import { type SourceNodesArgs } from "gatsby";

import {
	type FeedSimpleRecord,
	type FeedRecordSection,
} from "../downloader/types";
import { BnfNode } from "../node-types";

import {
	backfillLegacyIds,
	createBnfNode,
	createSimpleRecordNodes,
} from "./utils";

describe("utils", () => {
	const createContentDigest = jest.fn((o: unknown) => `Digest-${o}`),
		createNodeId = jest.fn((seed: string) => `nodeid-${seed}`),
		createNode = jest.fn();

	const sourceNodesArgs: SourceNodesArgs = {
		createContentDigest,
		createNodeId,
		actions: {
			createNode,
		},
	} as unknown as SourceNodesArgs;

	describe("createBnfNode", () => {
		it("should call gatsby's createNode action", () => {
			createBnfNode({ id: "123" }, BnfNode.Drug, sourceNodesArgs);

			expect(createNode).toHaveBeenCalledTimes(1);
		});

		it("should create node id from given id field", () => {
			createBnfNode({ id: "123" }, BnfNode.Drug, sourceNodesArgs);

			expect(createNode).toHaveBeenCalledWith(
				expect.objectContaining({ id: "123" })
			);
		});

		it("should save given object's fields as node fields", () => {
			const nodeContent = { id: "abc", a: "1", b: 2 };

			createBnfNode(nodeContent, BnfNode.Drug, sourceNodesArgs);

			expect(createNode).toHaveBeenCalledWith(
				expect.objectContaining(nodeContent)
			);
		});

		it("should stringify given object as Gatsby internal content property", () => {
			createBnfNode({ id: "99" }, BnfNode.Drug, sourceNodesArgs);

			expect(createNode).toHaveBeenCalledWith(
				expect.objectContaining({
					internal: expect.objectContaining({ content: `{"id":"99"}` }),
				})
			);
		});

		it("should create internal Gatsby digest from stringified node content", () => {
			createBnfNode({ id: "99" }, BnfNode.Drug, sourceNodesArgs);

			expect(createNode).toHaveBeenCalledWith(
				expect.objectContaining({
					internal: expect.objectContaining({
						contentDigest: `Digest-{"id":"99"}`,
					}),
				})
			);
		});

		it("should use given node type in Gatsby's internal type property", () => {
			createBnfNode({ id: "99" }, BnfNode.Drug, sourceNodesArgs);

			expect(createNode).toHaveBeenCalledWith(
				expect.objectContaining({
					internal: expect.objectContaining({
						type: BnfNode.Drug,
					}),
				})
			);
		});

		it("should generate a stable id from content when none is given (Core v7.1.0 records without a legacy id)", () => {
			const recordWithoutId = { id: undefined, title: "No id here" };
			createBnfNode(recordWithoutId, BnfNode.AboutSection, sourceNodesArgs);

			expect(createNode).toHaveBeenCalledWith(
				expect.objectContaining({
					id: `nodeid-${BnfNode.AboutSection}-Digest-{"title":"No id here"}`,
				})
			);
		});
	});

	describe("backfillLegacyIds", () => {
		it("should copy sid to id when id is absent", () => {
			const feed = { sid: "_123", title: "A drug" };
			backfillLegacyIds(feed);
			expect(feed).toHaveProperty("id", "_123");
		});

		it("should not overwrite an existing id", () => {
			const feed = { id: "PHP1", sid: "_123" };
			backfillLegacyIds(feed);
			expect(feed.id).toBe("PHP1");
		});

		it("should leave objects with neither id nor sid untouched", () => {
			const feed = { title: "About page" };
			backfillLegacyIds(feed);
			expect(feed).not.toHaveProperty("id");
		});

		it("should recurse into nested arrays and objects", () => {
			const feed = {
				drugs: [{ sid: "_1" }, { sid: "_2", constituents: [{ sid: "_3" }] }],
			};
			backfillLegacyIds(feed);
			expect(feed.drugs[0]).toHaveProperty("id", "_1");
			expect(feed.drugs[1]).toHaveProperty("id", "_2");
			expect(feed.drugs[1].constituents?.[0]).toHaveProperty("id", "_3");
		});
	});

	describe("createSimpleRecordNodes", () => {
		const mockRecordSection: FeedRecordSection = {
			title: "Significant changes",
			content: `<p>Significant changes made since the release of data</p>`,
		};

		const mockAboutSimpleRecord: FeedSimpleRecord = {
			id: "_900000098",
			title: "Changes",
			sections: [mockRecordSection, mockRecordSection],
		};

		it("should create 1 node for each about record", () => {
			createSimpleRecordNodes(
				[mockAboutSimpleRecord, mockAboutSimpleRecord],
				BnfNode.AboutSection,
				sourceNodesArgs
			);

			expect(createNode).toHaveBeenCalledTimes(2);
		});

		it("should create about node with correct fields", () => {
			createSimpleRecordNodes(
				[mockAboutSimpleRecord],
				BnfNode.AboutSection,
				sourceNodesArgs
			);

			expect(createNode).toHaveBeenCalledWith({
				order: 0,
				id: "_900000098",
				title: "Changes",
				reviewDate: undefined,
				sections: [mockRecordSection, mockRecordSection],
				internal: {
					type: BnfNode.AboutSection,
					content: expect.any(String),
					contentDigest: expect.any(String),
				},
			});
		});
	});
});
