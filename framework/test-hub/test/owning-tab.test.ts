import { afterEach, beforeEach, expect, test } from "bun:test";
import { holdTimers, type HeldTimers } from "@f1/test-hub";
import { agreeWithTabs, answerWithin, askAgainAfter, type TabChannel } from "../../sdk/src/owning-tab.ts";

// The tabs of a browser agree on the one that owns its objects, also on a page without HTTPS, where a browser has no locks.
let answers: HeldTimers;
let repeats: HeldTimers;
const channels = new Set<TabChannel>();
beforeEach(() => {
  answers = holdTimers(answerWithin);
  repeats = holdTimers(askAgainAfter);
});
afterEach(() => {
  repeats.release();
  answers.release();
  channels.clear();
});

/** Opens a tab. The others get what it says, as with a `BroadcastChannel`. */
function openTab() {
  const channel: TabChannel = { onmessage: null, postMessage: (data) => [...channels].forEach((each) => each !== channel && each.onmessage?.({ data })) };
  channels.add(channel);
  const agreement = agreeWithTabs(channel);
  const tab = { isOwner: false, leave: agreement.leave, crash: () => void channels.delete(channel) };
  void agreement.owns.then(() => (tab.isOwner = true));
  return tab;
}
type Tab = ReturnType<typeof openTab>;
const owners = async (tabs: readonly Tab[]) => {
  await Bun.sleep(0);
  return tabs.filter(({ isOwner }) => isOwner).length;
};

test("only one tab owns the objects, also when several are opened at once", async () => {
  const tabs = [openTab(), openTab(), openTab()];
  expect(await owners(tabs)).toBe(0);
  answers.pass();
  expect(await owners(tabs)).toBe(1);
  tabs.push(openTab());
  answers.pass();
  repeats.pass();
  answers.pass();
  expect(await owners(tabs)).toBe(1);
});

test("another tab takes over when the one has been closed, also when it has said nothing", async () => {
  const first = openTab();
  answers.pass();
  const [second, third] = [openTab(), openTab()];
  first.crash();
  repeats.pass();
  answers.pass();
  expect(await owners([second, third])).toBe(1);
  const [owner, other] = second.isOwner ? [second, third] : [third, second];
  owner.leave();
  owner.crash();
  answers.pass();
  expect(await owners([other])).toBe(1);
});
