#!/usr/bin/env node
// Usage: CHROME=<chromium binary> node scripts/life-world-demo-pdf.mjs (CHROME is optional).
import * as NodeFSP from "node:fs/promises";
import * as NodeURL from "node:url";
import { chromium } from "playwright";

const output = NodeURL.fileURLToPath(new URL("../public/life-world/demo/", import.meta.url));
const executablePath = process.env.CHROME;

const decisions = [
  {
    file: "one-pager-pricing-decision.pdf",
    initiative: "Cobuilders billing",
    title: "Choose pilot pricing",
    deck: "Set one billing rule for a four-week pilot with five teams.",
    problem: "The first invoices go out Friday. Teams need a price they can plan for before then.",
    facts: [
      ["4 of 5", "teams asked for a predictable monthly bill"],
      ["25 seats", "across the five teams in the pilot"],
    ],
    heading: "Pricing options",
    columns: ["Option", "Bill predictability", "Weekly admin"],
    options: [
      ["A", "Per-seat billing", "Medium", "30 min"],
      ["B", "Flat pilot fee", "High", "10 min"],
      ["C", "Usage-based billing", "Low", "60 min"],
    ],
    choice: "B",
    recommendation:
      "Use a flat $49 fee per team for four weeks. Review usage before setting the renewal price.",
    ask: "Approve option B so I can send the pilot quote before Friday.",
    note: "Pilot interviews and weekly billing estimates · Example data",
  },
  {
    file: "one-pager-blocked-migration.pdf",
    initiative: "Box fleet",
    title: "Unblock the inventory migration",
    deck: "Confirm who owns two records before the nightly job resumes.",
    problem:
      "The dry run found two machines without an owner. The migration pauses on both records.",
    facts: [
      ["12 of 14", "machine records passed the dry run"],
      ["2 missing", "owners for spare-mini and staging-01"],
    ],
    heading: "Ways to resume",
    columns: ["Option", "Missing owners", "Next run"],
    options: [
      ["A", "Assign both owners", "None", "Tonight"],
      ["B", "Move 12 records", "Two left behind", "Tonight"],
      ["C", "Hold the migration", "Both pending", "Next window"],
    ],
    choice: "A",
    recommendation: "Assign both owners and run the full migration in the nightly window.",
    ask: "Confirm the owner of spare-mini and staging-01.",
    note: "Latest dry run · Example data",
  },
];

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function document(decision) {
  const facts = decision.facts
    .map(
      ([value, label]) =>
        `<div><strong>${escapeHtml(value)}</strong><p>${escapeHtml(label)}</p></div>`,
    )
    .join("");
  const head = decision.columns
    .map((column) => `<th scope="col">${escapeHtml(column)}</th>`)
    .join("");
  const rows = decision.options
    .map(([id, label, first, second]) => {
      const selected = id === decision.choice;
      return `<tr class="${selected ? "selected" : ""}">
        <th scope="row"><span class="choice">${id}</span>${escapeHtml(label)}</th>
        <td>${escapeHtml(first)}</td><td>${escapeHtml(second)}</td>
      </tr>`;
    })
    .join("");
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><title>${escapeHtml(decision.title)}</title>
<style>
  @page { size: Letter; margin: 0; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 16px/1.4 Arial, sans-serif; color: #172333; background: #fff; }
  main { margin: 37px auto 0; width: 736px; }
  header { background: #142132; color: #fff; padding: 28px 30px 25px; border-top: 5px solid #37bda8; }
  .eyebrow { display: flex; justify-content: space-between; align-items: center; color: #b6e6dd; }
  .kicker, .badge, .choice, footer { font-family: monospace; letter-spacing: .08em; }
  .kicker, .badge { font-size: 13px; font-weight: bold; text-transform: uppercase; }
  .badge { padding: 4px 10px; border: 1px solid #6edcc9; }
  h1 { font-size: 43px; line-height: 1.05; margin: 18px 0 11px; letter-spacing: -.035em; }
  p { margin: 0; }
  header p { color: #dce8ef; font-size: 18px; }
  section { margin-top: 22px; }
  h2 { margin: 0 0 7px; font-size: 20px; letter-spacing: -.015em; }
  .facts { display: grid; grid-template-columns: 1fr 1fr; gap: 13px; }
  .facts div { padding: 11px 16px; border: 1px solid #afbec6; background: #f1f7f7; }
  .facts strong { display: block; font: 700 25px/1.2 monospace; color: #126458; }
  .facts p { margin-top: 3px; color: #253846; }
  table { width: 100%; border-collapse: collapse; text-align: left; }
  th, td { padding: 9px 11px; border-bottom: 1px solid #a9b6c0; }
  thead th { color: #33475a; font-size: 14px; background: #f1f4f6; }
  .choice { display: inline-block; min-width: 26px; padding: 2px 6px; margin-right: 9px; text-align: center; background: #eef2f5; }
  .selected { background: #e6f6f0; }
  .selected .choice { background: #126458; color: #fff; }
  .ask { padding: 14px 17px; border: 1px solid #8ab4a9; border-left: 4px solid #126458; background: #f2f8f5; }
  .ask p { font-weight: bold; }
  footer { border-top: 1px solid #a9b6c0; margin-top: 22px; padding-top: 8px; color: #435465; font-size: 12px; }
</style>
<main>
  <header>
    <div class="eyebrow"><span class="kicker">${escapeHtml(decision.initiative)}</span><span class="badge">DEMO</span></div>
    <h1>${escapeHtml(decision.title)}</h1>
    <p>${escapeHtml(decision.deck)}</p>
  </header>
  <section><h2>Problem</h2><p>${escapeHtml(decision.problem)}</p></section>
  <section><h2>What we know</h2><div class="facts">${facts}</div></section>
  <section><h2>${escapeHtml(decision.heading)}</h2>
    <table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>
  </section>
  <section><h2>Recommendation · Option ${decision.choice}</h2><p>${escapeHtml(decision.recommendation)}</p></section>
  <section class="ask"><h2>What I need from Augusto</h2><p>${escapeHtml(decision.ask)}</p></section>
  <footer>${escapeHtml(decision.note)}</footer>
</main>
</html>`;
}

await NodeFSP.mkdir(output, { recursive: true });
const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage();
  for (const decision of decisions) {
    await page.setContent(document(decision));
    await page.pdf({
      path: output + decision.file,
      preferCSSPageSize: true,
      printBackground: true,
      tagged: true,
    });
  }
} finally {
  await browser.close();
}
