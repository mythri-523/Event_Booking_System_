import { describe, expect, it } from "vitest";
import { availableSeats } from "../src/lib/inventory-math";

describe("availableSeats", () => {
  it("subtracts active reservations and confirmed bookings", () => {
    expect(availableSeats(100, 12, 37)).toBe(51);
  });
  it("allows exactly sold out inventory", () => {
    expect(availableSeats(10, 4, 6)).toBe(0);
  });
  it("rejects negative, fractional, or oversold counters", () => {
    expect(() => availableSeats(10, -1, 0)).toThrow(RangeError);
    expect(() => availableSeats(10, 1.5, 0)).toThrow(RangeError);
    expect(() => availableSeats(10, 5, 6)).toThrow(RangeError);
  });
});
