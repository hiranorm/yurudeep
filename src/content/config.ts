import { defineCollection, z } from "astro:content";

const postsCollection = defineCollection({
	schema: z.object({
		title: z.string(),
		published: z.date(),
		updated: z.date().optional(),
		draft: z.boolean().optional().default(false),
		description: z.string().optional().default(""),
		image: z.string().optional().default(""),
		tags: z.array(z.string()).optional().default([]),
		category: z.string().optional().nullable().default(""),
		lang: z.string().optional().default(""),

		/* For internal use */
		prevTitle: z.string().default(""),
		prevSlug: z.string().default(""),
		nextTitle: z.string().default(""),
		nextSlug: z.string().default(""),
	}),
});
const specCollection = defineCollection({
	schema: z.object({}),
});
const tobariCollection = defineCollection({
	schema: z.object({
		title: z.string(),
		description: z.string().optional().default(""),
	}),
});
const soutenCollection = defineCollection({
	schema: z.object({
		title: z.string(),
		description: z.string().optional().default(""),
	}),
});
const emaCollection = defineCollection({
	schema: z.object({
		title: z.string(),
		description: z.string().optional().default(""),
	}),
});
const tanzakuCollection = defineCollection({
	schema: z.object({
		title: z.string(),
		description: z.string().optional().default(""),
	}),
});
const chigusaCollection = defineCollection({
	schema: z.object({
		title: z.string(),
		description: z.string().optional().default(""),
	}),
});
const sekimoriCollection = defineCollection({
	schema: z.object({
		title: z.string(),
		description: z.string().optional().default(""),
	}),
});
const sajiCollection = defineCollection({
	schema: z.object({
		title: z.string(),
		description: z.string().optional().default(""),
	}),
});
const dojoCollection = defineCollection({
	schema: z.object({
		title: z.string(),
		order: z.number(),
		difficulty: z.enum(["low", "medium", "high"]),
		category: z.enum([
			"left",
			"left-thumb",
			"right",
			"right-thumb",
			"both",
			"both-thumb",
			"all",
			"free",
		]),
		description: z.string().optional().default(""),
	}),
});
export const collections = {
	posts: postsCollection,
	spec: specCollection,
	tobari: tobariCollection,
	souten: soutenCollection,
	ema: emaCollection,
	tanzaku: tanzakuCollection,
	chigusa: chigusaCollection,
	sekimori: sekimoriCollection,
	saji: sajiCollection,
	dojo: dojoCollection,
};
