# Design

Will's request: "Web game. Sailing sim. Top down simple and cute. Left stick controls rudder.
Right stick controls tightness of sails, kinda like skate, scoop along the bottom right to left to
tighten mainsail, ltr to let it out. Top for jib. Make it really accurate and tight. Have a map
with open ocean and islands and some time trial courses I can pick."

## The game in one paragraph

You sail a small sloop around a pocket archipelago, seen from straight above. The left thumb
steers. The right thumb works the sheets by sweeping along the rim of the stick. The wind shifts,
puffs roll visibly across the water, islands cast lulls, and the boat answers the way a real one
does: it will not sail into the wind, it heels and rounds up when overpowered, it loses way in a
bad tack. Free sailing has no goal. Time trials are short buoy courses against your own best.

The boat carries the real numbers of Will's 1978 Catalina 25 ([PHYSICS.md](PHYSICS.md)), so what
the game teaches about trim and helm carries over to her.

## Modes

- **Free sail.** Pick the wind (light 6 kn, moderate 10, fresh 15, or gusty) and go. Starts in the
  harbour. Time can be run at 2× or 4× for long passages; never in a time trial.
- **Time trials.** Pick a course from cards showing its map, wind arrow, your best time and
  medal. The wind for each course comes from a fixed seed, so every run meets the same shifts and
  puffs and times are comparable.
- **How to sail.** A short hands-on lesson: steer; scoop the main in and out; the jib on the top
  arc; where the wind is and the no-go zone; tack; gybe. Each step waits until you do it.

## The map

One hand-shaped archipelago about 2.5 km across, set in open sea out to 4 km from the centre.
Real units throughout: at 5 knots a kilometre takes six and a half minutes, so islands sit close
together and courses are short. Places the courses rely on, which the world node must provide
(names are suggestions):

- **Home Island**, the largest (about 400 m), with a sheltered harbour and dock on its lee side.
  Free sail and the lesson start here.
- **The Narrows**, a channel 90–120 m wide and about 600 m long between Home Island and a
  neighbour, for short-tacking.
- **The Sisters**, two islets with a 110 m gap between them: a natural gate.
- **The Crumbs**, a scatter of six to eight rocks and islets 15–40 m across: the slalom field.
- **Long Sandy**, a low sandbar island with wide shallows around it. Shallow water is drawn paler
  and the keel touches where the chart says it will.
- **Lighthouse Rock**, alone on the ocean side.
- At least 1.5 km of clear water to windward of the group for the open-water courses.

Beyond 4 km the sea fades into haze and the boat is turned gently back.

Running aground stops the boat and lets it back off; nothing breaks. Bumping a buoy is a nudge,
and in a time trial costs five seconds.

## Time-trial courses

Seven to start, from two minutes to about ten:

1. **Harbour Hop**: out to a buoy and back on a beam reach both ways.
2. **Windward–Leeward**: beat up to a mark, run back. Tacking and gybing.
3. **Triangle**: a beat and two reaches.
4. **Crumbs Slalom**: buoy gates through the islets, with their wind shadows.
5. **Lighthouse Lap**: round Lighthouse Rock and home, every point of sail.
6. **The Narrows**: short-tack up the channel against the wind.
7. **Grand Tour**: once round the whole group.

A run starts 80 m behind the line with way on, and the clock starts when the bow crosses it, so a
good start is one you time. Marks are rounded on a stated side (red: leave to port, green: leave
to starboard) or passed through as gates. Miss one and the next will not count until you go back.
Restart is instant.

After a run: time, splits against your best, medal, top speed, tacks and gybes, and how much of
the boat's potential speed you averaged. Medals are set against a reference sailor (the physics
node's helmsman sailing the same course). Your best run on each course is kept as a ghost. Bests,
ghosts and settings live in the browser; there are no accounts and no server.

## Look

Simple and cute, drawn entirely in code on a 2D canvas: flat pastel shapes, soft outlines, no
textures, no downloaded art.

- **Boat**: a chunky little sloop with a cabin, cockpit, tiller and a sailor who shifts to the
  high side. The sails are curved shapes that belly to leeward, flatten as they are sheeted in,
  and ripple when they luff. Telltales on each sail stream when the trim is right and droop or
  lift when it is not. Heel shows as the mast leaning out over the leeward rail. Wake and foam
  grow with speed. Any exaggeration of the boat's drawn size is cosmetic; collisions use the true
  hull.
- **Water**: teal shading to pale turquoise over shallows, ripples lying along the wind, gust
  patches drifting through as darker water, wind streaks.
- **Islands**: rounded, with a sand ring, trees, rocks, a few houses, the lighthouse, docks.
  Gulls, a seal on a rock, a whale spout far out.
- **Marks**: bobbing buoys in red and green, flagged gates, dashed start and finish lines, the
  next mark highlighted with an arrow and distance when it is off screen.

Camera: north up by default (the wind then keeps a steady direction on screen), boat-up as a
setting. It follows smoothly, leads a little in the direction of travel, and zooms with speed
and on the shoulder buttons.

## HUD

Kept small: the wind (true and apparent) on a compass ring; speed in knots; heel; the trim ring
that mirrors the right stick ([CONTROLS.md](CONTROLS.md)); the timer and splits in a trial; a
map on demand. An optional coach line shows percent of best speed for the present wind angle.

## Sound

Synthesised in the browser: wind, water along the hull rising with speed, flogging sails, the
sheet ratchet, the boom coming across, a bell at the marks, gulls. One volume, one mute.

## Runs on

Desktop, Steam Deck and phone browsers, 60 frames a second on a phone. Gamepad first; keyboard
and touch complete. Installable and playable offline once loaded.

## Not in this build

Other boats, multiplayer, online leaderboards, spinnakers, reefing, tides and currents, waves that
move the boat, weather beyond wind, damage, a public URL. Each is a clean follow-up if wanted.

## Decisions made here

- The right stick defaults to easy sheets (task 2926, Will after first play): hold it down to sheet
  the main in, up to let it out, and the crew trims the jib. The rim scoop is a setting.
- The jib is self-tending in the model: one jib sheet value, and the sail crosses on its own in
  a tack. Handling the lazy and working sheets separately would spend the top arc on bookkeeping.
- Wheel-style steering is the default; tiller-style is a setting, because the real boat has a
  tiller.
- Fixed-keel displacement and draft are the default; the swing keel is a setting.
- Real speeds and distances, not a sped-up world. The map is drawn small instead.
- Sheet gain does not depend on load. Hauling against a full sail takes the same sweep, so the
  control stays predictable. The rumble carries the load instead.
