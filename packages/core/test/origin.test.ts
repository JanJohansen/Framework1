import { expect, test } from "bun:test";
import { hostname } from "node:os";
import { isFromOwnPage } from "../src/origin.ts";

// A browser says where a page came from, and only the page of F1 is let in.
const from = (origin: string, host = new URL(origin).host) => new Headers({ origin, host });

test("a page is let in at a number, at the name of the computer, and at the names that the user has chosen", () => {
  for (const name of ["192.168.1.5:4100", "localhost:4100", `${hostname().toLowerCase()}:4100`]) expect(isFromOwnPage(from(`http://${name}`))).toBe(true);
  expect(isFromOwnPage(from("http://f1.home.arpa:4100"))).toBe(false);
  expect(isFromOwnPage(from("http://f1.home.arpa:4100"), ["other.home", "F1.home.arpa"])).toBe(true);
});

test("a chosen name does not let in another website", () => {
  expect(isFromOwnPage(from("http://evil.example"), ["f1.home.arpa"])).toBe(false);
  expect(isFromOwnPage(from("http://f1.home.arpa.evil.example"), ["f1.home.arpa"])).toBe(false);
  expect(isFromOwnPage(from("http://evil.example", "f1.home.arpa"), ["f1.home.arpa"])).toBe(false);
});
