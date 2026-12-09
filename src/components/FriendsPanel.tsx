import { Button, Checkbox, InlineAlert, Input, Paragraph, SectionHeading, SegmentedControl } from "@retrojb/ui";
import { useMemo, useState, type FormEvent } from "react";
import { formatCode, isGroupCode, normaliseCode, LIMITS } from "../../shared/group";
import { CATEGORY_BY_KEY } from "../data";
import { useAllLocations } from "../data/useLocations";
import { friendsOf, group, useGroup, type CompareStatus, type ViewMode } from "../store/group";
import { useTracker } from "../store/tracker";
import { useFoundView } from "../store/view";
import { COMPARE_COLOURS } from "../map/markerStyles";

const NAME_KEY = "gta6-tracker:name";

/** A `?join=CODE` invite link fills in the code once, then the URL is tidied. */
const takeInviteCode = (): string => {
  const params = new URLSearchParams(location.search);
  const code = params.get("join");
  if (code === null) return "";
  params.delete("join");
  const rest = params.toString();
  history.replaceState(null, "", `${location.pathname}${rest ? `?${rest}` : ""}${location.hash}`);
  return formatCode(normaliseCode(code));
};

const readName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
};

const timeAgo = (iso: string | null): string => {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86_400)} d ago`;
};

const MODES: { value: ViewMode; label: string }[] = [
  { value: "mine", label: "Mine" },
  { value: "group", label: "Group" },
  { value: "compare", label: "Compare" },
];

const LAYERS: { status: CompareStatus; label: string }[] = [
  { status: "both", label: "Found by you and friends" },
  { status: "mine", label: "Only you" },
  { status: "theirs", label: "Only friends" },
  { status: "none", label: "Nobody yet" },
];

const Swatch = ({ colour, dim }: { readonly colour: string; readonly dim?: boolean }) => (
  <span
    aria-hidden="true"
    className="inline-block size-3 shrink-0 rounded-full border border-neutral-9"
    style={{ background: colour, opacity: dim ? 0.4 : 1 }}
  />
);

export const FriendsPanel = () => {
  const groupState = useGroup();
  return (
    <section className="flex flex-col gap-3" aria-labelledby="friends-heading">
      <SectionHeading id="friends-heading" size="heading-sm">
        Friends
      </SectionHeading>
      {groupState.membership ? <GroupView /> : <JoinForm />}
      <InlineAlert tone="danger" live="polite" onDismiss={groupState.error ? group.clearError : undefined}>
        {groupState.error || null}
      </InlineAlert>
    </section>
  );
};

const JoinForm = () => {
  const { syncing } = useGroup();
  const [name, setName] = useState(readName);
  const [code, setCode] = useState(takeInviteCode);
  const [submitted, setSubmitted] = useState<"create" | "join" | null>(null);

  const trimmed = name.trim();
  const nameError = submitted && !trimmed ? "Enter the name your friends will see." : undefined;
  const codeError = submitted === "join" && !isGroupCode(normaliseCode(code)) ? "Codes are 12 letters and digits." : undefined;

  const submit = async (action: "create" | "join") => {
    setSubmitted(action);
    if (!trimmed || (action === "join" && !isGroupCode(normaliseCode(code)))) return;
    try {
      localStorage.setItem(NAME_KEY, trimmed);
    } catch {
      // not worth failing over
    }
    await (action === "create" ? group.create(trimmed) : group.join(normaliseCode(code), trimmed));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submit(code.trim() ? "join" : "create");
  };

  return (
    <form className="flex flex-col gap-3" onSubmit={onSubmit} noValidate>
      <Paragraph size="sm" tone="muted" className="m-0">
        Start a group and send friends the invite link, or join with their code. Everyone's finds sync through this
        site, and anyone with the code can join, so share it only with friends.
      </Paragraph>
      <Input
        label="Your name"
        value={name}
        maxLength={LIMITS.nameLength}
        onChange={(e) => setName(e.target.value)}
        error={nameError}
        autoComplete="nickname"
      />
      <Input
        label="Group code"
        description="Leave empty to start a new group."
        value={code}
        onChange={(e) => setCode(e.target.value)}
        error={codeError}
        autoComplete="off"
        spellCheck={false}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          intent={code.trim() ? "primary" : "secondary"}
          text="Join group"
          disabled={syncing}
          onClick={() => void submit("join")}
        />
        <Button
          type="button"
          size="sm"
          intent={code.trim() ? "secondary" : "primary"}
          text="Start a group"
          disabled={syncing}
          onClick={() => void submit("create")}
        />
      </div>
    </form>
  );
};

const GroupView = () => {
  const groupState = useGroup();
  const { membership, prefs, syncing, lastSyncedAt } = groupState;
  const { visibleKinds } = useTracker();
  const view = useFoundView();
  const all = useAllLocations();
  const [copied, setCopied] = useState(false);
  const friends = useMemo(() => friendsOf(groupState), [groupState]);

  // Counts over trackable locations in the shown categories, like the progress bar.
  const { perStatus, perFriend } = useMemo(() => {
    const shown = new Set(visibleKinds);
    const perStatus: Record<CompareStatus, number> = { both: 0, mine: 0, theirs: 0, none: 0 };
    const perFriend = new Map<string, number>(friends.map((f) => [f.id, 0]));
    for (const l of all) {
      if (!shown.has(l.kind) || !CATEGORY_BY_KEY.get(l.kind)?.trackable) continue;
      perStatus[view.statusOf(l.id)]++;
      for (const f of friends) if (f.found[l.id]) perFriend.set(f.id, (perFriend.get(f.id) ?? 0) + 1);
    }
    return { perStatus, perFriend };
  }, [all, visibleKinds, view, friends]);

  if (!membership) return null;
  const inviteUrl = `${location.origin}${location.pathname}?join=${membership.code}`;

  const copyInvite = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      prompt("Copy this invite link:", inviteUrl);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <Paragraph size="sm" className="m-0">
        {`You're in group `}
        <strong className="font-mono">{formatCode(membership.code)}</strong>
        {` as ${membership.name}.`}
      </Paragraph>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" intent="primary" text={copied ? "Link copied" : "Copy invite link"} onClick={copyInvite} />
        <Button size="sm" intent="secondary" text={syncing ? "Syncing…" : "Sync now"} disabled={syncing} onClick={() => void group.sync()} />
      </div>
      <Paragraph size="sm" tone="muted" className="m-0" aria-live="polite">
        {`Synced ${timeAgo(lastSyncedAt)}. Updates every 30 seconds while this tab is open.`}
      </Paragraph>

      <SegmentedControl
        label="Show on the map"
        name="view-mode"
        options={MODES}
        value={view.mode}
        onValueChange={(v) => group.setMode(v as ViewMode)}
        fullWidth
      />
      <Paragraph size="sm" tone="muted" className="m-0">
        {view.mode === "mine"
          ? "Only your own finds count as found."
          : view.mode === "group"
            ? "A location counts as found once anyone ticked below has found it. Their markers show too."
            : "Colours show who found what. Untick a layer to hide it."}
      </Paragraph>

      {view.mode === "compare" && (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 text-label-sm">Layers</legend>
          {LAYERS.map(({ status, label }) => (
            <Checkbox
              key={status}
              checked={prefs.layers[status]}
              onCheckedChange={(v) => group.setLayer(status, v)}
              label={
                <span className="flex items-center gap-2">
                  <Swatch colour={COMPARE_COLOURS[status] || "#ffffff"} dim={status === "none"} />
                  <span>{label}</span>
                  <span className="ml-auto text-foreground-muted tabular-nums">{perStatus[status]}</span>
                </span>
              }
            />
          ))}
        </fieldset>
      )}

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 text-label-sm">{`Members (${friends.length + 1} of ${LIMITS.members})`}</legend>
        <Paragraph size="sm" className="m-0">
          {`${membership.name} (you): ${perStatus.both + perStatus.mine} found`}
        </Paragraph>
        {friends.length === 0 && (
          <Paragraph size="sm" tone="muted" className="m-0">
            No friends yet. Send them the invite link.
          </Paragraph>
        )}
        {friends.map((f) => (
          <Checkbox
            key={f.id}
            checked={!prefs.hiddenFriends.includes(f.id)}
            onCheckedChange={(v) => group.setFriendShown(f.id, v)}
            label={
              <span className="flex items-baseline gap-2">
                <span>{f.name}</span>
                <span className="ml-auto text-foreground-muted tabular-nums">{`${perFriend.get(f.id) ?? 0} found`}</span>
              </span>
            }
            description={`Updated ${timeAgo(f.updatedAt)}`}
          />
        ))}
      </fieldset>

      <Button
        size="sm"
        intent="danger"
        text="Leave group"
        onClick={() => {
          if (confirm("Leave the group? Your progress stays in this browser, but friends will no longer see it.")) {
            void group.leave();
          }
        }}
      />
    </div>
  );
};
