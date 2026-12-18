# Midnight departures

Keep the next train visible when the date changes.

```ts
const next = trains.find(
  train => train.departure > now
)
```

## Test cases

- [x] Friday, 23:58 → Saturday, 00:04
- [x] Sunday, 23:58 → Monday, 00:04
- [ ] Cancel the 00:04 during a search

## Before the lookup

Fetch the remaining departures for today and the next day in the station’s time zone. Merge both lists, remove cancelled services and sort by departure time, earliest first.

Both `departure` and `now` are Unix timestamps in milliseconds. Comparing clock labels alone puts `00:04` before `23:58`.

## At the platform

The Bell Street train leaves North Quay at 00:04 sharp. At that instant it drops out of the results. The next scheduled service takes its place.

```ts
const minutes = Math.ceil(
  (departure - now) / 60_000
)
```

Round up so the board still shows **1 min** with thirty seconds left.

## An empty result

If either request fails, return a schedule error. Only a successful lookup across both days can tell us there are no upcoming departures in that window.
