import { RESOURCES, DAILY_TIPS, TYPE_TIPS, TIP_ACTION_LABEL, PRACTICES } from './learnContent';

jest.mock('@/constants/gamblingApps', () => ({}));

test('no duplicate links, all https', () => {
  const urls = RESOURCES.map((r) => r.url);
  expect(new Set(urls).size).toBe(urls.length);
  urls.forEach((u) => expect(u).toMatch(/^https:\/\//));
});

test('type-tagged resources point to a specific page, not a homepage', () => {
  RESOURCES.filter((r) => r.topics).forEach((r) => expect(new URL(r.url).pathname.length).toBeGreaterThan(1));
});

test('every tip has a working action and every practice has steps', () => {
  [...DAILY_TIPS, ...Object.values(TYPE_TIPS)].forEach((t) => expect(TIP_ACTION_LABEL[t!.action]).toBeTruthy());
  PRACTICES.forEach((p) => expect(p.steps.length).toBeGreaterThan(0));
});
