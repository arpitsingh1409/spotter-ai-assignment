# Assumptions and limitations

## Assumptions

Where the brief is silent or can be read two ways, the app does this.

1. **Wind means the stronger of wind speed and gusts.** The brief says only "wind". A gust is what tips a trailer, so the higher of the two is scored.
2. **"Load weight" is the cargo, not the whole truck.** An empty truck and trailer weigh about 35,000 lb, so a 30,000 lb rule on the whole truck would apply to every truck. The risk rules use the cargo. TomTom needs the whole truck's weight to pick legal roads, so it is sent the cargo plus the empty truck (35,000 lb unless changed), up to the 80,000 lb US limit.
3. **A value on a boundary takes the higher level.** The brief's table has gaps and overlaps: 0.25 in/hr of rain appears in two rows. The one exception is where the brief says "over": exactly 1.00 in/hr of rain or 3.0 in/hr of snow is still Severe.
4. **No Travel miles are ranked first.** The brief's ranking list starts at Severe. A route that should not be driven must not win, so No Travel miles are compared before it. If even the best route has some, the app says travel is not advised.
5. **Each checkpoint stands for the road halfway to its neighbours.** That is how miles per level are counted: at 25-mile spacing, one Severe checkpoint is 25 Severe miles. Its weather is the forecast hour nearest the truck's arrival, and rain is Open-Meteo's rain plus showers for that hour.
6. **All times are on the origin's clock.** The departure is read as local time at the origin, and every time shown uses that clock, with its label (for example "MST").
7. **The weather picture shows risk, not raw weather.** Each square is scored with the same rules as a checkpoint, load rules included. The slider counts hours from the departure hour.
8. **Fewer than three routes.** If TomTom returns fewer, the server asks for a detour on each side of the direct line. If there are still fewer, the app shows what it has and says so.
9. **Strict ranking by default, Relaxed as a choice.** Strict follows the brief's order exactly, so a slower route can win on a small difference in average risk. In one real run a 16h 26m route at 0.04 beat a 14h 7m route at 0.10. Relaxed counts average risks within 0.10 of the calmest route as equal, and the fastest of those wins; on that run it picked the faster route. The 0.10 is not from the brief: it is about one mile in ten being one level worse. No Travel, Severe and High miles are never relaxed.

## Limitations

1. **No rest breaks.** Arrival times assume continuous driving. A real driver must stop, so on a long trip the later checkpoints are reached later than shown.
2. **The free weather allowance.** Open-Meteo's free plan allows 600 calls a minute and 10,000 a day, one per position. A trip may therefore use at most 380 checkpoints and 200 weather squares. 10-mile spacing works up to about 1,200 miles per route and 25-mile spacing up to about 3,100; past that the choice is greyed out. About 30 new long trips use up a day's allowance, and the app then says so.
3. **Relaxed only covers small gaps.** A route that is more than 0.10 calmer on average still wins in both modes, however much slower it is. Each card shows its numbers so the driver can see the trade.
4. **Weather squares can be coarse.** Squares start about 10 miles wide and grow until at most 200 cover the corridor. On Denver to Chicago they came out about 38 miles wide. Checkpoints are not affected: they use their own position.
5. **How far ahead.** Departures up to 13 days ahead and trips of up to 72 hours of driving, so the whole trip fits inside the 16-day forecast.
6. **One server, memory only.** Plans and weather answers are kept in the server's memory for an hour. A restart forgets them and the browser asks again. Several servers would need a shared store such as Redis.
7. **US only**, in miles, mph, inches and pounds.
