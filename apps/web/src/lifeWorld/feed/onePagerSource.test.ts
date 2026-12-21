import { ChatAttachmentId, MessageId } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";
import { makeStreamingTimelineFixture } from "~/test-fixtures";
import { collectThreadOnePagers, findOnePagers } from "./findOnePagers";
import { resolveOnePager } from "./onePagerSource";

const at = "2026-12-20T12:00:00.000Z";
const ref = { environmentId: "remote", threadId: "t" };

describe("findOnePagers", () => {
  it("keeps links, quoted spaces, home paths and bare paths with trailing punctuation", () => {
    expect(
      findOnePagers(
        'Read /tmp/one.pdf, then [pricing](/tmp/new plan.PDF), `~/reports/result.pdf` and "/tmp/last plan.pdf". See https://example.com/final%20report.pdf?download=1.',
        at,
      ),
    ).toEqual([
      { href: "/tmp/one.pdf", name: "one.pdf", at },
      { href: "/tmp/new plan.PDF", name: "new plan.PDF", at },
      { href: "~/reports/result.pdf", name: "result.pdf", at },
      { href: "/tmp/last plan.pdf", name: "last plan.pdf", at },
      { href: "https://example.com/final%20report.pdf?download=1", name: "final report.pdf", at },
    ]);
  });

  it("dedupes filenames written as paths and file URLs while keeping distinct destinations", () => {
    expect(
      findOnePagers(
        "`/tmp/Final Draft.pdf` [same](file:///tmp/Final%20Draft.pdf) [another](target.pdf) https://example.com/Final%20Draft.pdf#page=2",
        at,
      ).map(({ name }) => name),
    ).toEqual(["Final Draft.pdf", "target.pdf", "Final Draft.pdf"]);
  });

  it("ignores PDF words, explicit non-PDF extensions, Windows paths and unknown protocols", () => {
    expect(
      findOnePagers(
        "This pdf draft named pdf. C:\\tmp\\draft.pdf or D:/tmp/report.pdf or /tmp/archive.pdf.bak. See [link](javascript:evil.pdf) or [share](file://remote/share/file.pdf).",
        at,
      ),
    ).toEqual([]);
  });

  it("finds paths inside prose with apostrophes", () => {
    expect(findOnePagers("Here's `/tmp/brief.pdf`, and it's ready.", at)).toEqual([
      { href: "/tmp/brief.pdf", name: "brief.pdf", at },
    ]);
  });
});

it("orders the open thread's PDFs across its messages, attachments and file tool items", () => {
  const fixture = makeStreamingTimelineFixture("Review /tmp/older.pdf");
  const oldMessage = fixture.visibleTurnItems.at(-1)!;
  const fileChange = {
    position: oldMessage.position + 1,
    visibility: "local" as const,
    sourceThreadId: fixture.threadId,
    sourceItemId: oldMessage.sourceItemId,
    item: {
      ...fixture.base("write-pdf", fixture.runId, 8),
      type: "file_change" as const,
      fileName: "out/newer.pdf",
    },
  };
  const attachment = {
    ...oldMessage,
    position: fileChange.position + 1,
    item: {
      ...fixture.base("delivered-pdf", fixture.runId, 9),
      type: "assistant_message" as const,
      messageId: MessageId.make("delivered-pdf-message"),
      text: "I attached the final version.",
      streaming: false,
      attachments: [
        {
          type: "file",
          id: ChatAttachmentId.make("asset"),
          mimeType: "application/pdf",
          name: "Final.pdf",
          sizeBytes: 500,
        },
      ],
    },
  };
  const projection = {
    messages: [],
    visibleTurnItems: [...fixture.visibleTurnItems, fileChange, attachment],
  };
  expect(collectThreadOnePagers(projection, 8).map(({ name }) => name)).toEqual([
    "Final.pdf",
    "newer.pdf",
    "older.pdf",
  ]);
  expect(collectThreadOnePagers(projection, 1)).toMatchObject([
    { attachment: { id: "asset", sizeBytes: 500 } },
  ]);
});

describe("resolveOnePager", () => {
  const resolve = (href: string, root?: string) =>
    resolveOnePager({ href, name: "plan.pdf", at }, ref, { workspaceRoot: root });

  it("routes absolute and home paths through the thread host, including paths outside the worktree", () => {
    expect(resolve("file:///tmp/Final%20Plan.pdf")).toEqual({
      kind: "workspace-file",
      ...ref,
      path: "/tmp/Final Plan.pdf",
    });
    expect(resolve("~/Final%20Plan.pdf", "/other/worktree")).toEqual({
      kind: "workspace-file",
      ...ref,
      path: "~/Final Plan.pdf",
    });
  });

  it("requires a known workspace for a relative target", () => {
    expect(resolve("./docs/plan.pdf", "/work/tree")).toEqual({
      kind: "workspace-file",
      ...ref,
      path: "/work/tree/docs/plan.pdf",
    });
    expect(resolve("docs/plan.pdf")).toEqual({ kind: "unavailable", reason: "outside-workspace" });
  });

  it("uses native attachment preview metadata and allows normal web URLs", () => {
    expect(
      resolveOnePager(
        { href: "attachment:a", name: "plan.pdf", at, attachment: { id: "a", sizeBytes: 5 } },
        ref,
      ),
    ).toEqual({
      kind: "attachment",
      environmentId: "remote",
      attachmentId: "a",
      sizeBytes: 5,
    });
    expect(resolve("https://example.com/plan.pdf?signature=test")).toEqual({
      kind: "url",
      url: "https://example.com/plan.pdf?signature=test",
    });
    expect(resolve("https://user:pass@example.com/plan.pdf")).toEqual({
      kind: "unavailable",
      reason: "unsupported",
    });
  });

  it("resolves a relative asset grant on the thread's prepared environment", () => {
    const href = "/api/assets/example.example/Pilot%20Plan.pdf";
    expect(findOnePagers(href, at)).toEqual([{ href, name: "Pilot Plan.pdf", at }]);
    expect(
      resolveOnePager({ href, name: "Pilot Plan.pdf", at }, ref, {
        httpBaseUrl: "https://remote.example.com/",
      }),
    ).toEqual({ kind: "url", url: `https://remote.example.com${href}` });
    expect(resolve(href)).toEqual({ kind: "unavailable", reason: "unsupported" });
  });

  it("restricts demo sources and ignores network paths", () => {
    const demo = { environmentId: "demo", threadId: "demo-t" };
    expect(
      resolveOnePager(
        { href: "/life-world/demo/one-pager-pricing-decision.pdf", name: "plan.pdf", at },
        demo,
      ),
    ).toEqual({
      kind: "demo",
      url: "/life-world/demo/one-pager-pricing-decision.pdf",
    });
    for (const href of [
      "https://example.com/plan.pdf",
      "//example.com/plan.pdf",
      "/life-world/demo/../plan.pdf",
    ]) {
      expect(resolveOnePager({ href, name: "plan.pdf", at }, demo)).toEqual({
        kind: "unavailable",
        reason: "unsupported",
      });
    }
    expect(resolve("file://external/plan.pdf")).toEqual({
      kind: "unavailable",
      reason: "unsupported",
    });
  });
});
