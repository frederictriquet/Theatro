// Types partagés IA — [SPEC-8]
export type AiResult =
	| { format: 'text'; content: string }
	| { format: 'list'; items: { content: string }[] }
	| { format: 'script_blocks'; blocks: { type: string; character?: string; content: string }[] };
