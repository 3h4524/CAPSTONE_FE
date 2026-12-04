import type { ProductLine, ProductType } from "@/types/batches";

export const productTypeLabels: Record<ProductType, string> = { tshirt: "T-shirt", hoodie: "Hoodie", mug: "Mug", poster: "Poster", tote_bag: "Tote bag", phone_case: "Phone case", cap: "Cap" };

// A batch makes one product line, because each line prints, shows and sells its products its own way: a transparent
// chest graphic, a graphic on one side of a mug, a full-bleed poster, a tall phone case or a wide badge on a cap, each its own Printify product and Etsy listing.
// T-shirts and hoodies share a line, so one design goes on both. Mirrors the backend's ProductLines.
export const productLines = ["apparel", "bags", "drinkware", "wall_art", "phone_cases", "headwear"] as const satisfies readonly ProductLine[];
export const productLineTypes: Record<ProductLine, ProductType[]> = {
  apparel: ["tshirt", "hoodie"],
  bags: ["tote_bag"],
  drinkware: ["mug"],
  wall_art: ["poster"],
  phone_cases: ["phone_case"],
  headwear: ["cap"],
};
export const productLineLabels: Record<ProductLine, string> = { apparel: "Apparel", bags: "Tote bags", drinkware: "Mugs", wall_art: "Wall art", phone_cases: "Phone cases", headwear: "Caps" };
export const productLineOf = (type: string | null | undefined): ProductLine | null =>
  productLines.find((line) => (productLineTypes[line] as string[]).includes((type ?? "").toLowerCase())) ?? null;

// The design aspect ratios closest to each line's print area, the first the one a new run should use. A chest print is
// taller than wide, a mug print is on one side of it, a phone case is tall, a cap's front is wide and short. Any ratio can still run: a design is fitted
// whole inside the print area, so one outside the list prints smaller and leaves space around it.
export const productLineRatios: Record<ProductLine, { ratios: string[] }> = {
  apparel: { ratios: ["3:4", "1:1"] },
  bags: { ratios: ["1:1", "3:4"] },
  drinkware: { ratios: ["1:1", "3:4"] },
  wall_art: { ratios: ["3:4", "4:3", "1:1"] },
  phone_cases: { ratios: ["9:16"] },
  headwear: { ratios: ["16:9", "4:3", "1:1"] },
};
// Every product falls under exactly one of these, so the counters add up to the batch's product count.
export const statuses = ["pending", "queued", "processing", "review", "completed", "failed"] as const;
// The Dashboard's muted earth tones: neutral while waiting, soft hues while moving, sage when done.
export const statusDot: Record<(typeof statuses)[number], string> = { pending: "bg-[#c9bdb0]", queued: "bg-[#9f93c4]", processing: "bg-[#d8899b]", review: "bg-[#e2b05a]", completed: "bg-[#7d9f68]", failed: "bg-[#e66b7b]" };
export const statusLabel = (status: string) => status === "pending" ? "Pending" : status === "queued" ? "Queued" : status === "failed" ? "Failed" : ["approved", "exported", "published", "completed"].includes(status) ? "Completed" : status === "image_review_required" || status === "review" ? "Review" : "Processing";
