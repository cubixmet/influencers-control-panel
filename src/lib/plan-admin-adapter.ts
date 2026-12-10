/**
 * Subscription Plan Types & Adapter Contract
 */

import type { Plan } from "@/data/types";

export interface PlanInput {
  name: string;
  audience: "Influencer" | "Business";
  price: number;
  features: string[];
  status?: Plan["status"];
}
