# Stage 2 notes

Short notes for interviews. Each one is a real problem or choice from this stage.

## The same item can never be booked twice

There are two protections.

1. **A lock.** Booking an item locks its model row first, so bookings for one model take turns. The person who comes second gets a clear answer: "No Floor sander is free then."
2. **A database rule.** PostgreSQL refuses two calendar rows for one item if their times overlap. This holds even when the Java code has a mistake.

**Tests:** 200 requests at once for one last item gave 1 booking and 199 refusals. Another test skips the Java code and proves that the database rule refuses a clash by itself.

## Several items in one booking

Two bookings could each lock one model and wait forever for the other. Models are therefore always locked in the same order. A test sends 60 mixed bookings at once.

## Holding items while staff type

Choosing items and typing the customer's details takes time. The first step keeps the items for 15 minutes, and the second step turns the hold into a booking.

A hold is a booking row with the state `HELD`. The browser chooses its number, so pressing the button twice cannot make two bookings. A database rule cannot look at the clock, so expired holds are removed at the start of the next booking for the same model.

## Whose clock?

The shop's clock. The server sends local times without a time zone, and the browser shows them unchanged. Staff who travel still see the hours of the shop. A time that does not exist, because the clocks go forward, is refused with an explanation.

## The board without a mouse

Dragging across free days is only a shortcut. The New booking button does the same with a normal form. On a phone the board becomes a list for one day, because 14 columns do not fit. Browser tests cover both sizes and check accessibility.

## A test that failed once

**Seen:** the phone test stopped once at the step that places the hold.

**What was checked:** the same journey then passed eight times in a row, four at each size. In the load test below, a few requests took over five seconds during the first run and none did in the second.

**Conclusion:** a slow moment on a busy laptop is the likely cause. It is not proven, so it should be looked at again if it returns.

## Speed

Measured on a laptop on 27 December 2026, with 200 staff visits in 40 seconds, about 19 requests a second. No request failed.

| 95 of 100 requests were faster than | First run | Third run |
|---|---|---|
| Board, 100 items for two weeks | 984 ms | 50 ms |
| Place a hold | 3,251 ms | 38 ms |
| Confirm a booking | 776 ms | 32 ms |
| See what is free | 1,228 ms | 37 ms |

The third run shows the speed once Java has prepared its code and the laptop is quiet. The free live server has a tenth of a processor and will be slower. It has not been measured with bookings yet.
