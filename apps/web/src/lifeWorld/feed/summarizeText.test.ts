import { describe, expect, it } from "vite-plus/test";
import { summarizeText } from "./summarizeText";

describe("summarizeText", () => {
  it.each([
    [
      "### Check **relay**\n- [Read the report](https://example.com)\n- Review `sendRequest`",
      "Check relay Read the report Review sendRequest",
    ],
    [
      "**TL;DR:** Four pilot teams asked for predictable pricing.\n\nMore details below.",
      "Four pilot teams asked for predictable pricing.",
    ],
    [
      "## Resumen\n- Reinicié el servicio. Quedan dos tareas.",
      "Reinicié el servicio. Quedan dos tareas.",
    ],
    ["```sh\necho should not appear\n```\nThe migration passed.", "The migration passed."],
    [
      "Primero pasó la copia.\n\n| Estado | Prueba |\n| --- | --- |\n| Listo | Copia |\n\nSigue la revisión.",
      "Primero pasó la copia. Sigue la revisión.",
    ],
    ["Options | Price\n--- | ---\nFixed | $49\n\nReview the price.", "Review the price."],
    ["🚦 **Todo listo** &amp; comprobado.", "🚦 Todo listo & comprobado."],
    ["\n\t  ###\n", ""],
    ["", ""],
  ])("cleans %j", (text, expected) => {
    expect(summarizeText(text)).toBe(expected);
  });

  it("keeps the first sentences that fit and clips a long sentence at a word", () => {
    expect(summarizeText("The pilot passed. Two teams signed up. " + "Follow-up ".repeat(50))).toBe(
      "The pilot passed. Two teams signed up.",
    );
    const short = summarizeText(
      "Verify the project settings before running " + "more checks ".repeat(50),
    );
    expect(short).toMatch(/^Verify the project settings before running .*\b…$/);
    expect(short.length).toBeLessThanOrEqual(110);
  });

  it("clips very long unbroken text without splitting an emoji", () => {
    const emoji = "👩🏽‍💻";
    const shortened = summarizeText(emoji.repeat(120));
    expect(shortened).toBe(emoji.repeat(15) + "…");
    expect(summarizeText("z".repeat(500))).toBe("z".repeat(109) + "…");
  });
});
