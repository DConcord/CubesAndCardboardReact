import { GameKnightEvent, ManagedEventTask, PlayerScore, tbd_pics } from "../types/Events";
import { PlayerNameDict, PlayersDict } from "../types/Players";

// The event form's rules, kept free of React so they can be tested directly.
// Nothing here changes its input: a failed save can always be retried with the same form.

/** `defaultDate` is the placeholder a new event starts with; it must be replaced before saving. */
export function isEventFormValid(form: GameKnightEvent, hosts: string[], defaultDate: string) {
  return (
    hosts.includes(form.host) &&
    !!form.date &&
    form.date !== defaultDate &&
    form.game !== "" &&
    form.game !== undefined &&
    !(form.format === "Reserved" && (!form.total_spots || form.total_spots < 2)) &&
    !(form.game !== "TBD" && !form.bgg_id)
  );
}

export const findDuplicates = (items: string[]) => items.filter((item, index) => items.indexOf(item) !== index);

export function isFinalScoreValid(scores: PlayerScore[], playersDict: PlayersDict) {
  return (
    findDuplicates(scores.map(({ player }) => player)).length === 0 &&
    scores.every(({ place, player, score }) => place > 0 && !!playersDict[player] && score !== "")
  );
}

/** A random (version 4) UUID. crypto.randomUUID is missing from some browsers this site supports. */
export function newEventId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/** Picks a placeholder picture that no other TBD event is using. */
export function pickTbdPic(activePics: (string | undefined)[], random = Math.random) {
  const available = tbd_pics.filter((pic) => !activePics.includes(pic));
  return available[Math.floor(random() * available.length)];
}

/**
 * Turns the form into the body the API expects. Fields set to undefined are dropped when it is sent.
 * A TBD event without a picture still needs one: see pickTbdPic.
 */
export function buildEventPayload(
  form: GameKnightEvent,
  task: ManagedEventTask,
  playerNameDict: PlayerNameDict = {}
): GameKnightEvent {
  const isTbd = form.game === "TBD";
  const body: GameKnightEvent = {
    ...form,
    total_spots: form.total_spots ?? undefined,
    bgg_id: isTbd ? undefined : form.bgg_id ?? undefined,
    pic_url: isTbd ? undefined : form.pic_url,
    refresh_image: isTbd || task !== "Modify" ? undefined : form.refresh_image,
  };
  if (task === "Clone") delete body.event_id;
  if (!isTbd && form.tbd_pic) body.tbd_pic = "";

  // Old events stored player names instead of IDs
  if (task === "Migrate") {
    const toIds = (names: string[]) => names.filter((name) => name in playerNameDict).map((name) => playerNameDict[name]);
    body.attending = toIds(form.attending);
    body.not_attending = toIds(form.not_attending);
    body.host = playerNameDict[form.host];
    if (form.organizer) body.organizer = playerNameDict[form.organizer];
    body.migrated = true;
  }

  // Old events stored places as strings. The API rejects any other field
  if (form.finalScore)
    body.finalScore = form.finalScore.map(({ place, player, score }) => ({
      place: parseInt(String(place)) || 0,
      player,
      score,
    }));
  return body;
}
