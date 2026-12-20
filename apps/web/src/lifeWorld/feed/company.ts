import type { ProviderInstanceEntry } from "~/providerInstances";
import { formatModelSlugName } from "@t3tools/shared/model";
import { getTriggerDisplayModelName } from "~/components/chat/providerIconUtils";
import type { Company, WorldAgentModel } from "../model";

type Provider = Pick<ProviderInstanceEntry, "driverKind" | "displayName" | "models">;
export type WorldProviders = ReadonlyMap<string, ReadonlyMap<string, Provider>>;

function harnessCompany(driver?: string): Company {
  switch (driver) {
    case "claudeAgent":
      return "anthropic";
    case "codex":
      return "openai";
    case "grok":
      return "xai";
    default:
      return "unknown";
  }
}

export function modelCompany(slug: string, subProvider?: string, driver?: string): Company {
  const name = slug.split("/").at(-1) ?? slug;
  if (/^(claude-|fable|opus|sonnet|haiku)/i.test(name)) return "anthropic";
  if (/^(gpt-|o[134](?:\b|_)|codex)/i.test(name)) return "openai";
  if (/^grok-/i.test(name)) return "xai";
  if (/^gemini-/i.test(name)) return "google";
  if (/^(anthropic|claude)/i.test(subProvider ?? "")) return "anthropic";
  if (/^(openai|codex)/i.test(subProvider ?? "")) return "openai";
  if (/^(x\.?ai|grok)/i.test(subProvider ?? "")) return "xai";
  if (/^(google|gemini)/i.test(subProvider ?? "")) return "google";
  return harnessCompany(driver);
}

export function agentModel(slug: string, provider?: Provider): WorldAgentModel {
  const model = provider?.models.find((entry) => entry.slug === slug);
  const company = modelCompany(slug, model?.subProvider, provider?.driverKind);
  const name =
    (model && getTriggerDisplayModelName(model, provider?.driverKind)) || formatModelSlugName(slug);
  const label = name
    .replace(/^.*\//, "")
    .replace(/^Claude\s+/i, "")
    .replace(/^(GPT-[\d.]+)-/i, "$1 ")
    .replace(/\s*\([^)]*\)$/, "")
    .trim();
  return {
    slug: slug || null,
    label: label.length > 24 ? label.slice(0, 23) + "…" : label || "–",
    company,
    harness:
      provider && (company === "unknown" || harnessCompany(provider.driverKind) !== company)
        ? provider.displayName
        : null,
  };
}
