# Designing for midnight

**Decision** · Keep the next departure visible across midnight.

## What riders see

| Local time | Next to Bell Street | Wait |
| --- | --- | ---: |
| Fri 23:58 | Sat 00:04 | 6 min |
| Sat 00:00 | Sat 00:04 | 4 min |
| Sat 00:03 | Sat 00:04 | 1 min |

## Default search

When someone selects **Leave now**, show the next available train from North Quay. Include its platform, departure time and day of the week.

Keep the same result on screen as Friday becomes Saturday. Update the wait in place.

## Choosing a date

A rider planning a Friday trip can still ask for Friday only. If the last train has left, keep the selected date and offer a direct link to **Saturday’s first train**.

## When the board goes quiet

If the schedule is unavailable, say so and offer **Try again**. Reserve “No more trains today” for a complete search of a date the rider chose.

## Ready for review

- [ ] The 00:04 appears before midnight without a date change.
- [ ] A cancelled train drops out of the results.
- [ ] The Saturday link opens the correct departure.
- [ ] Focus stays put when the wait updates.
