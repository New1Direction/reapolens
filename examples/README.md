# Builds to try

Made by ReapoLens's "What can I make?" from parts on a shelf, then tested hard by another Claude that didn't see the code. Claude got one try to repair each.
Open one on the Build page with **Open a shared build**, give it the file next to it or your own, and press Run. They run offline in the sandbox.
In the terminal: `repolen run examples/old-tape-right-speed.repolen --parts --with examples/old-tape-right-speed.txt`.

| Build | What goes in | Hard tests held |
| --- | --- | --- |
| **Goat slipping early** names the animals whose milk is slowly falling behind the herd | `goat-slipping-early.csv`: a row per day, a column per animal, and a row with the days they gave birth | 19 of 20 |
| **Where my playing stumbles** shows where a piano player keeps breaking off | `where-my-playing-stumbles.txt`: the bytes a digital piano sends, one message on a line with its time: `1.000) 90 4C 40` | 17 of 20 |
| **Old tape, right speed** tells how far off speed a copied cassette is, stretch by stretch, from the mains hum in it. Gets the median filter of the drone autopilot `PX4/PX4-Autopilot` (BSD-3-Clause) first | `old-tape-right-speed.txt`: the mains where it was recorded and copied, then the low hum peaks you read off in a sound editor | 20 of 20 |
| **Which milking unit limps** names the milking units whose beat is uneven, has changed or differs from the rest. Gets the robust statistics of `tensorflow/tensorflow` (Apache-2.0) first | `which-milking-unit-limps.txt`: a date and a unit per line, then the times of its ticks in seconds | 17 of 20 |
| **Plan progress lights** shows how far a Markdown plan with check boxes is. Gets its parts from `stablyai/orca` (MIT) first | a plan of yours, such as `PLAN.md` | 20 of 20, twice |

The example files are made up. No farmer, piano player or archive has used these with their own records yet, so don't rely on them for an
animal's health.
