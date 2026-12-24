"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Send } from "lucide-react";
import { saveIssue, sendNow, sendTest } from "@/app/(app)/newsletter/actions";
import { INPUT, Notice, TextField } from "@/components/forms/fields";
import { FormSheet } from "@/components/forms/form-sheet";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { INITIAL_STATE, type ActionState } from "@/lib/action-state";
import { renderIssue, type Issue } from "@/lib/newsletter/render";

const EXAMPLE = `# Spring is hard on driveways

Pollen, rain and red clay leave a film that gets slippery. Here is what helps:

- Rinse walkways once a week
- Keep gutters clear so water does not run down the siding

**Want us to handle it?** Call us and we will take a look.

[button: Call (800) 451-7213](tel:+18004517213)`;

/** Write on the left, see the real email on the right. Sending always saves first, so what was previewed is what goes out. */
export function IssueEditor({ id, initial, subscribers, ready }: { id: string | null; initial: Issue; subscribers: number; ready: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [issueId, setIssueId] = useState(id);
  const [issue, setIssue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [state, setState] = useState<ActionState>(INITIAL_STATE);
  const [busy, setBusy] = useState<"save" | "test" | "send" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [, start] = useTransition();
  const dirty = issue.subject !== saved.subject || issue.preview !== saved.preview || issue.body !== saved.body;
  const html = useMemo(() => renderIssue(issue, "#").html, [issue]);
  const set = (key: keyof Issue) => (e: { target: { value: string } }) => setIssue((i) => ({ ...i, [key]: e.target.value }));

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const run = (what: "save" | "test" | "send", work: () => Promise<void>) => {
    setBusy(what);
    setState(INITIAL_STATE);
    start(async () => {
      try {
        await work();
      } catch {
        setState({ error: "Something went wrong. Check your connection and try again." });
      }
      setBusy(null);
    });
  };

  async function save(): Promise<boolean> {
    const now = issue;
    const r = await saveIssue(issueId, now);
    if (!r.ok || !r.id) {
      setState(r);
      return false;
    }
    setSaved(now);
    if (issueId === null) {
      setIssueId(r.id);
      window.history.replaceState(null, "", `/newsletter?edit=${r.id}`);
    }
    return true;
  }

  const people = `${subscribers} subscriber${subscribers === 1 ? "" : "s"}`;
  const blocked = !ready ? "Newsletter email is not set up yet" : subscribers === 0 ? "Nobody has confirmed their email yet" : undefined;

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Card>
        <CardBody className="space-y-4">
          <TextField id="issue-subject" label="Subject" value={issue.subject} onChange={set("subject")} maxLength={200} required />
          <TextField id="issue-preview" label="Preview text (optional)" hint="The grey line people see next to the subject in their inbox." value={issue.preview} onChange={set("preview")} maxLength={200} />
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="issue-body" className="text-sm font-medium text-ink-900">
                Newsletter
              </label>
              {!issue.body.trim() && (
                <Button variant="ghost" size="sm" onClick={() => setIssue((i) => ({ ...i, body: EXAMPLE }))}>
                  Start from an example
                </Button>
              )}
            </div>
            <textarea id="issue-body" aria-describedby="issue-body-hint" value={issue.body} onChange={set("body")} rows={18} maxLength={50_000} className={`${INPUT} h-auto py-2 leading-relaxed`} />
            <div id="issue-body-hint" className="space-y-1 text-xs text-ink-600">
              <p>Leave an empty line between paragraphs. You can also use:</p>
              <ul className="space-y-0.5">
                <li><code># Heading</code> and <code>## Smaller heading</code></li>
                <li><code>- List item</code></li>
                <li><code>**bold**</code> and <code>[link text](https://...)</code></li>
                <li><code>[button: Call us](tel:+18004517213)</code> alone on a line</li>
              </ul>
              <p>Your address and an unsubscribe link are added at the bottom automatically.</p>
            </div>
          </div>
          <div aria-live="polite">
            <Notice state={state} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" loading={busy === "save"} disabled={busy !== null || (!dirty && issueId !== null)} onClick={() => run("save", async () => void ((await save()) && toast("Draft saved")))}>
              {!dirty && issueId !== null ? "Saved" : "Save draft"}
            </Button>
            <Button
              variant="secondary"
              loading={busy === "test"}
              disabled={busy !== null || !ready}
              disabledReason={ready ? undefined : blocked}
              onClick={() => run("test", async () => { const r = await sendTest(issue); if (r.ok) toast(r.message ?? "Test sent"); else setState(r); })}
            >
              Send me a test
            </Button>
            <Button loading={busy === "send"} disabled={busy !== null || Boolean(blocked) || !issue.body.trim()} disabledReason={blocked ?? (issue.body.trim() ? undefined : "Write something first")} onClick={() => run("send", async () => void ((await save()) && setConfirming(true)))}>
              <Send className="size-4" aria-hidden="true" />
              Send to {people}
            </Button>
            <ButtonLink variant="ghost" href="/newsletter">
              Back
            </ButtonLink>
          </div>
        </CardBody>
      </Card>

      <Card className="xl:sticky xl:top-20">
        <CardHeader title="Preview" description="This is the email your subscribers will get." />
        <CardBody>
          {/* sandbox without scripts: whatever is typed, the preview cannot run anything. */}
          <iframe title="Newsletter preview" srcDoc={html} sandbox="" className="h-[620px] w-full rounded-xl border border-line bg-white" />
        </CardBody>
      </Card>

      {issueId && (
        <FormSheet
          controlled={{ open: confirming, onClose: () => setConfirming(false) }}
          title={`Send to ${people}?`}
          submitLabel="Send now"
          trigger={null}
          action={async (prev, formData) => {
            const r = await sendNow(prev, formData);
            if (r.ok) router.push("/newsletter");
            return r;
          }}
        >
          <input type="hidden" name="id" value={issueId} />
          <p className="font-semibold text-ink-900">{saved.subject}</p>
          <p className="text-sm text-ink-600">Everyone who confirmed their email gets it. This cannot be undone, so send yourself a test first if you have not.</p>
        </FormSheet>
      )}
    </div>
  );
}
