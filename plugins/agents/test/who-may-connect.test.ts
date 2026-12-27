import { expect, test } from "bun:test";
import { isHomeAddress, whyRefused } from "../src/plugin-server/who-may-connect.ts";

test("only addresses on the home network and on the computer itself are let in", () => {
  for (const address of ["127.0.0.1", "192.168.1.20", "10.0.0.5", "172.16.0.1", "172.31.255.1", "::1", "::ffff:192.168.1.20", "fd12:3456::1", "fe80::1"]) expect([address, isHomeAddress(address)]).toEqual([address, true]);
  for (const address of ["8.8.8.8", "172.32.0.1", "192.169.1.1", "100.64.0.1", "::ffff:8.8.8.8", "2001:db8::1", "", "nonsense"]) expect([address, isHomeAddress(address)]).toEqual([address, false]);
});

test("the names that F1 may be opened by are those that agents can use", () => {
  const refused = (host: string) => whyRefused(new Headers({ host }), "192.168.1.20", ["f1.home.arpa"]);
  for (const host of ["192.168.1.5:4101", "localhost:4101", "f1.home.arpa:4101", "F1.home.arpa", "[::1]:4101"]) expect([host, refused(host)]).toEqual([host, undefined]);
  for (const host of ["example.com:4101", "f1.home.arpa.example.com"]) expect(refused(host)).toContain("F1_NAMES");
});

test("every sign of a proxy is refused, also when it says that the sender is at home", () => {
  for (const header of ["forwarded", "via", "x-forwarded-for", "x-real-ip", "cf-connecting-ip"]) {
    expect(whyRefused(new Headers({ host: "localhost", [header]: "192.168.1.20" }), "127.0.0.1", [])).toContain("proxy");
  }
});
