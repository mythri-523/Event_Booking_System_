export function availableSeats(capacity: number, reserved: number, sold: number): number {
  if (![capacity, reserved, sold].every(Number.isSafeInteger) || capacity < 0 || reserved < 0 || sold < 0 || reserved + sold > capacity) {
    throw new RangeError("Inventory counters must be nonnegative whole numbers within event capacity.");
  }
  return capacity - reserved - sold;
}
