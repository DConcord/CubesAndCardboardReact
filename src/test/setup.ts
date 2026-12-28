import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from "vitest";
import * as auth from "./auth";
import { NOW } from "./fixtures";
import { rejectedByContract, server } from "./server";

vi.mock("amazon-cognito-passwordless-auth/react", () => ({ usePasswordless: () => auth.authState }));

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
beforeEach(() => {
  // Only Date is faked; real timers keep user-event and react-query working normally
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  server.resetHandlers();
  auth.signOut();
  localStorage.clear();
  vi.useRealTimers();
  expect(rejectedByContract.splice(0), "The API would reject this request").toEqual([]);
});
afterAll(() => server.close());
