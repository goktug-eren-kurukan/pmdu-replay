# UAV power diagnostics

For our senior design project at Gazi University, we're building a power management and distribution unit (PMDU) for a UAV. I worked on the data pipeline, fault detection and the C implementation of the diagnostic model. This repo contains a browser replay of that part of the project.

**[Open the interactive replay](https://goktug-eren-kurukan.github.io/pmdu-replay/)**

To run it offline, [download the ZIP](https://github.com/goktug-eren-kurukan/pmdu-replay/archive/refs/heads/main.zip), unzip it and open `index.html` in a browser.

![A simulated ESC fault at the first warning. The hybrid score has reached 1.02 while the rules are still at 0.54.](figures/replay.png)

## What to try

Select **ESC oscillation**, jump to **Fault injected** and press **Play**. The simulated motor controller starts oscillating at 142.7 s. At 168.1 s the hybrid detector raises a warning. The electrical checks alone are still below threshold.

Then try **Camera overcurrent**. In that case the electrical checks pick up the fault first. That's why I kept both approaches.

## How it works

Every 100 ms the diagnostic code reduces simulated sensor readings and motor commands to 32 features. An autoencoder trained on healthy flights measures how far a window departs from normal operation. In parallel, a set of rules checks electrical quantities such as voltage dips and current residuals.

The hybrid detector takes the larger of the scaled scores and waits for three consecutive windows above its threshold. It only raises a warning. Hardware protection is a separate part of the design.

The seven examples in [flights.js](flights.js) contain recorded outputs from the INT8 C reference. The browser draws the traces and replays the warning flag. It doesn't need a trained model or a serial connection.

## What I found

I checked the frozen detector on a separate set of 398 simulated flights (Set C). There were 300 healthy flights and 14 examples of each of seven faults.

| Detector | Faults detected | Before touchdown | Median delay on ESC oscillation |
| --- | ---: | ---: | ---: |
| Electrical rules | 98/98 | 93/98 | 49.0 s |
| Autoencoder alone | 86/98 | 85/98 | 16.9 s |
| Hybrid, INT8 C | 98/98 | 93/98 | 24.2 s |

The autoencoder alone was fastest on ESC oscillation but missed 12 faults across the full set. The hybrid warned earlier than the rules on all 14 oscillation flights. Each line in the first chart pairs the two warnings from one flight.

<p><img src="figures/delay.svg" width="49%" alt="Paired ESC warning delays"><img src="figures/airborne.svg" width="49%" alt="First warnings before touchdown by fault type"></p>

The five late warnings matter. Four involved sensor drift and one involved a rise in cell resistance. Counting only whether a fault was eventually detected would hide those cases.

**All data here is simulated.** The hybrid raised no false alarms in 30 healthy hours on Set C, but it raised five in 60 hours on two earlier sets. I still need bench measurements to see how well the thresholds transfer to a physical board.
