import { TestApi } from "./api";
import { expect, test } from "./test";

// The API must refuse badly formed requests, even from a signed-in admin.
// Nothing can be saved if it does not: no real event is named in any of them.
const NO_EVENT = "00000000-0000-4000-8000-000000000000";

test("badly formed RSVPs are refused", async ({ browser, env }) => {
  const api = await TestApi.connect(env, browser);
  try {
    const rsvp = { event_id: NO_EVENT, user_id: api.user.id, rsvp: "attending" };
    const json = "application/json";
    const add = (type: string, body: object) =>
      api.http.post("/api/event/rsvp", { headers: { "Content-Type": type }, data: JSON.stringify(body) });
    const remove = (params: Record<string, string>) => api.http.delete("/api/event/rsvp", { params });

    const refused = {
      "not sent as JSON": await add("text/plain", { unexpected: 1 }),
      "unknown answer": await add(json, { ...rsvp, rsvp: "maybe" }),
      "extra field": await add(json, { ...rsvp, unexpected: 1 }),
      "missing player": await add(json, { event_id: NO_EVENT, rsvp: "attending" }),
      "removing with an unknown answer": await remove({ ...rsvp, rsvp: "maybe" }),
      "removing with an ID that is not a UUID": await remove({ ...rsvp, event_id: "1" }),
    };
    const statuses = Object.fromEntries(Object.entries(refused).map(([name, r]) => [name, r.status()]));
    console.log(statuses);
    for (const [name, status] of Object.entries(statuses)) expect([400, 415], name).toContain(status);
  } finally {
    await api.close();
  }
});
