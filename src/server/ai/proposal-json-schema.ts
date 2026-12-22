import { toJsonSchema } from "@valibot/to-json-schema";

import { FlatProposal, Proposal } from "#contract/proposal.ts";

export const proposalJsonSchema = toJsonSchema(Proposal, {
	target: "draft-07",
	typeMode: "output",
	ignoreActions: ["check"],
});
export const flatProposalJsonSchema = toJsonSchema(FlatProposal, {
	target: "draft-07",
});
