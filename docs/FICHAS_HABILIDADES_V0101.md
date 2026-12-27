# Fichas de habilidades (generadas desde `src/sim/config.ts`)

Fuente de verdad: la simulación. La presentación (`fight.ts`, `vfx.ts`, `hud.ts`, `atlasSkin.ts`) sólo reacciona a sus eventos (`cast`, `swing`, `hit`, `dash`, `stun`, …) y a la etiqueta `fx`. Tiempos en segundos; distancias en unidades de la arena (1280×720).

Los atajos de teclado y táctiles se definen en `src/game/settings.ts`/`touchLayout.ts`, no en la simulación; esta tabla usa los slots de la simulación.

## warrior

Vida 1700 · velocidad 250

| Slot | id | tipo | recarga | preparación | movimiento al preparar | alcance/radio | velocidad | daño | efectos | fx |
|---|---|---|---|---|---|---|---|---|---|---|
| basic | cut | melee | 0.65 | 0.11 | 0.75 | r84 120° |  | 26 | recover=0 | slash |
| a1 | power | melee | 5 | 0.26 | 0.4 | r98 100° |  | 95 | recover=0.1 | heavy |
| a2 | charge | dash | 8 | 0 | 0 |  | 1050 | 60 | slow={"dur":1.5,"mul":0.6} distance=300 recover=0.12 | charge |
| a3 | stun | melee | 12 | 0.14 | 0.5 | r88 90° |  | 40 | stun=1 recover=0.05 | bash |
| a4 | guard | guard | 18 | 0 | 1 |  |  |  | reduction=0.6 duration=3 recover=0 | guard |
| ult | fury | fury | 40 | 0.7 | 0.35 | ⌀128 |  | 180 | recover=0.2 | fury |
| dodge | dodge | roll | 4 | 0 | 0 |  | 820 |  | distance=150 recover=0.05 | roll |

## mage

Vida 1000 · velocidad 217

| Slot | id | tipo | recarga | preparación | movimiento al preparar | alcance/radio | velocidad | daño | efectos | fx |
|---|---|---|---|---|---|---|---|---|---|---|
| basic | missile | projectile | 0.7 | 0.08 | 0.9 | ⌀8 | 640 | 35 | recover=0 life=1.1 | arcane |
| a1 | fireball | projectile | 5 | 0.7 | 0.4 | ⌀15 | 470 | 120 | recover=0.1 life=1.6 | fire |
| a2 | blink | blink | 10 | 0 | 1 |  |  |  | distance=260 recover=0.05 | blink |
| a3 | nova | nova | 12 | 0.14 | 0.5 | ⌀135 |  | 40 | root=1.5 slow={"dur":1.5,"mul":0.65} recover=0.05 | nova |
| a4 | barrier | shield | 18 | 0 | 1 |  |  |  | absorb=160 duration=4 recover=0 | barrier |
| ult | storm | zone | 40 | 0.18 | 0.6 | r440 ⌀118 |  | 220 | duration=1.2 recover=0.1 | storm |
| dodge | dodge | roll | 4 | 0 | 0 |  | 820 |  | distance=150 recover=0.05 | roll |

## assassin

Vida 1200 · velocidad 275

| Slot | id | tipo | recarga | preparación | movimiento al preparar | alcance/radio | velocidad | daño | efectos | fx |
|---|---|---|---|---|---|---|---|---|---|---|
| basic | twin | melee | 0.6 | 0.08 | 0.85 | r72 110° |  | 20 | combo={"hits":2,"gap":0.1} recover=0 | slash |
| a1 | lethal | melee | 5 | 0.28 | 0.4 | r76 70° |  | 95 | recover=0.08 bonusVuln=1.8 | stab |
| a2 | shadowstep | blink | 10 | 0 | 1 |  |  |  | distance=240 recover=0.05 | shadow |
| a3 | cripple | melee | 13 | 0.16 | 0.5 | r76 80° |  | 30 | stun=0.7 slow={"dur":1.5,"mul":0.6} recover=0.05 | bash |
| a4 | evasion | guard | 14 | 0 | 1 |  |  |  | reduction=0.85 duration=1.1 recover=0 | evade |
| ult | dance | flurry | 40 | 0.3 | 0.2 | r104 |  | 40 | recover=0.15 | dance |
| dodge | dodge | roll | 4 | 0 | 0 |  | 820 |  | distance=150 recover=0.05 | roll |

## archer

Vida 1150 · velocidad 248

| Slot | id | tipo | recarga | preparación | movimiento al preparar | alcance/radio | velocidad | daño | efectos | fx |
|---|---|---|---|---|---|---|---|---|---|---|
| basic | shot | projectile | 0.8 | 0.14 | 0.8 | ⌀7 | 780 | 28 | recover=0 life=1.3 | arrow |
| a1 | pierce | projectile | 7.5 | 0.45 | 0.4 | ⌀8 | 900 | 80 | pierce=true recover=0.1 life=1.3 | arrowPierce |
| a2 | leap | leap | 7 | 0 | 0 |  | 900 |  | distance=250 recover=0.05 | leap |
| a3 | snare | projectile | 13 | 0.3 | 0.5 | ⌀8 | 720 | 20 | root=1.1 recover=0.05 life=1.2 | arrowSnare |
| a4 | curtain | smoke | 20 | 0 | 1 | ⌀95 |  |  | duration=3.2 recover=0 | smoke |
| ult | rain | rain | 40 | 0.2 | 0.6 | r460 ⌀135 |  | 42 | duration=1 recover=0.1 | rain |
| dodge | dodge | roll | 4 | 0 | 0 |  | 820 |  | distance=150 recover=0.05 | roll |

## barbarian

Vida 1450 · velocidad 238

| Slot | id | tipo | recarga | preparación | movimiento al preparar | alcance/radio | velocidad | daño | efectos | fx |
|---|---|---|---|---|---|---|---|---|---|---|
| basic | axe | melee | 0.8 | 0.18 | 0.6 | r92 140° |  | 36 | recover=0 | slash |
| a1 | devastate | melee | 8 | 0.55 | 0.25 | r108 150° |  | 130 | recover=0.25 | devastate |
| a2 | warleap | leap | 10 | 0 | 0 | ⌀95 | 800 | 60 | slow={"dur":1.2,"mul":0.65} distance=290 recover=0.2 | warleap |
| a3 | roar | nova | 15 | 0.3 | 0.4 | ⌀165 |  | 15 | stun=0.5 recover=0.05 | roar |
| a4 | resist | guard | 20 | 0 | 1 |  |  |  | reduction=0.4 duration=4 recover=0 | resist |
| ult | frenzy | buff | 50 | 0.35 | 0.5 |  |  |  | recover=0.05 | frenzy |
| dodge | dodge | roll | 4 | 0 | 0 |  | 820 |  | distance=150 recover=0.05 | roll |

## rogue

Vida 1200 · velocidad 260

| Slot | id | tipo | recarga | preparación | movimiento al preparar | alcance/radio | velocidad | daño | efectos | fx |
|---|---|---|---|---|---|---|---|---|---|---|
| basic | venom | melee | 0.6 | 0.1 | 0.85 | r70 100° |  | 18 | poison=1 recover=0 | slash |
| a1 | toxic | projectile | 6 | 0.2 | 0.6 | ⌀8 | 740 | 42 | poison=2 recover=0.05 life=1.1 | dagger |
| a2 | retreat | retreat | 9 | 0 | 0 |  | 760 |  | distance=230 recover=0.05 | retreat |
| a3 | trap | trap | 11 | 0.25 | 0.5 | ⌀36 |  |  | root=0.9 slow={"dur":2.5,"mul":0.55} poison=1 recover=0.05 | trap |
| a4 | bomb | smoke | 18 | 0 | 1 | ⌀115 |  |  | slow={"dur":0.4,"mul":0.65} reduction=0.35 duration=3.5 recover=0 | smoke |
| ult | ambush | ambush | 38 | 0.55 | 0.5 | ⌀105 |  | 100 | recover=0.2 | ambush |
| dodge | dodge | roll | 4 | 0 | 0 |  | 820 |  | distance=150 recover=0.05 | roll |

