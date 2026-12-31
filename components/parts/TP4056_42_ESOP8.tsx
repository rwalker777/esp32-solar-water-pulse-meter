import type { ChipProps } from "@tscircuit/props"

const pinLabels = {
  pin1: ["TEMP"],
  pin2: ["PROG"],
  pin3: ["GND"],
  pin4: ["VCC"],
  pin5: ["BAT"],
  pin6: ["N_STDBY"],
  pin7: ["N_CHRG"],
  pin8: ["CE"],
  pin9: ["EP"]
} as const

const pinAttributes = {
  pin3: {requiresGround: true, mustBeConnected: true},
  pin4: {isInput: true, requiresPower: true, mustBeConnected: true},
  pin1: {isInput: true, mustBeConnected: true},
  pin2: {mustBeConnected: true},
  pin5: {isOutput: true, providesPower: true, mustBeConnected: true},
  pin6: {isOutput: true, canUseOpenDrain: true},
  pin7: {isOutput: true, canUseOpenDrain: true},
  pin8: {isInput: true, mustBeConnected: true},
  pin9: {requiresGround: true, mustBeConnected: true}
} satisfies NonNullable<ChipProps["pinAttributes"]>

export const TP4056_42_ESOP8 = (props: ChipProps<typeof pinLabels>) => {
  return (
    <chip
      pinLabels={pinLabels}
      pinAttributes={pinAttributes}
      supplierPartNumbers={{
  "jlcpcb": [
    "C16581"
  ]
}}
      manufacturerPartNumber="TP4056-42-ESOP8"
      footprint={<footprint>
        <smtpad portHints={["pin1"]} pcbX="-1.905mm" pcbY="-2.9083mm" width="0.5999988mm" height="1.1999976mm" shape="rect" />
<smtpad portHints={["pin2"]} pcbX="-0.635mm" pcbY="-2.9083mm" width="0.5999988mm" height="1.1999976mm" shape="rect" />
<smtpad portHints={["pin3"]} pcbX="0.635mm" pcbY="-2.9083mm" width="0.5999988mm" height="1.1999976mm" shape="rect" />
<smtpad portHints={["pin4"]} pcbX="1.905mm" pcbY="-2.9083mm" width="0.5999988mm" height="1.1999976mm" shape="rect" />
<smtpad portHints={["pin5"]} pcbX="1.905mm" pcbY="2.9083mm" width="0.5999988mm" height="1.1999976mm" shape="rect" />
<smtpad portHints={["pin6"]} pcbX="0.635mm" pcbY="2.9083mm" width="0.5999988mm" height="1.1999976mm" shape="rect" />
<smtpad portHints={["pin7"]} pcbX="-0.635mm" pcbY="2.9083mm" width="0.5999988mm" height="1.1999976mm" shape="rect" />
<smtpad portHints={["pin8"]} pcbX="-1.905mm" pcbY="2.9083mm" width="0.5999988mm" height="1.1999976mm" shape="rect" />
<smtpad portHints={["pin9"]} pcbX="0mm" pcbY="-0mm" width="3.2999934mm" height="2.3999952mm" shape="rect" />
{/* EP thermal vias: 3x2 grid of 0.3/0.6mm holes to the bottom GND pour (~1W at 1A charge).
    Pads stay inside the EP (+-1.3 x +-0.8 vs +-1.65 x +-1.2). Mask-covered so the bottom side is
    tented, which limits solder wicking; the top side sits inside the EP's own mask opening. */}
{[-1, 0, 1].flatMap((x) => [0.5, -0.5].map((y) => (
  <platedhole key={`ep${x}_${y}`} portHints={["pin9"]} shape="circle" holeDiameter="0.3mm"
    outerDiameter="0.6mm" pcbX={`${x}mm`} pcbY={`${y}mm`} coveredWithSolderMask />
)))}
<silkscreenpath route={[{"x":-2.549906000000007,"y":2.0500339999999966},{"x":2.5501600000000053,"y":2.0500339999999966}]} />
<silkscreenpath route={[{"x":2.549905999999993,"y":2.0500339999999966},{"x":2.549905999999993,"y":-2.050034000000011}]} />
<silkscreenpath route={[{"x":2.549905999999993,"y":-2.050034000000011},{"x":-2.5501600000000053,"y":-2.050034000000011}]} />
<silkscreenpath route={[{"x":-2.549906000000007,"y":0.8000999999999863},{"x":-2.549906000000007,"y":2.0500339999999966}]} />
<silkscreenpath route={[{"x":-2.549906000000007,"y":-0.8001000000000005},{"x":-2.549906000000007,"y":-2.050034000000011}]} />
<silkscreenpath route={[{"x":-2.499867999999992,"y":0.8000999999999863},{"x":-2.291342700086574,"y":0.6634482479307593},{"x":-2.1292805398622647,"y":0.47399546154056793},{"x":-2.0265793598305777,"y":0.24681938518638447},{"x":-1.9914127116567215,"y":-1.4210854715202004e-14},{"x":-2.0265793598305777,"y":-0.24681938518639868},{"x":-2.1292805398622647,"y":-0.47399546154058214},{"x":-2.291342700086574,"y":-0.6634482479307735},{"x":-2.499867999999992,"y":-0.8001000000000005}]} />
<silkscreencircle pcbX="-3.029966mm" pcbY="-2.500122mm" radius="0.17018mm" />
{/* Name past the VCC/BAT end: the EasyEDA position printed it across LED_CHG. A nonzero text rotation is
    absolute in tscircuit and 0 means "inherit", so 360 = horizontal on the board (part is placed at 90). */}
<silkscreentext text="{NAME}" pcbX="3.4mm" pcbY="0mm" pcbRotation={360} anchorAlignment="center" fontSize="0.8mm" />
<courtyardoutline outline={[{"x":-2.7000077999999945,"y":3.7582987999999915},{"x":2.699982399999996,"y":3.7582987999999915},{"x":2.699982399999996,"y":-3.7582988000000057},{"x":-2.7000077999999945,"y":-3.7582988000000057},{"x":-2.7000077999999945,"y":3.7582987999999915}]} />
      </footprint>}
      cadModel={{
        objUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C16581.obj?uuid=9e2b03dd4dce46a190ce3fa245369fb2",
        stepUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C16581.step?uuid=9e2b03dd4dce46a190ce3fa245369fb2",
        pcbRotationOffset: 90,
        modelOriginPosition: { x: 0.000012700000013410317, y: -0.000012699999984988608, z: -0.099425 },
      }}
      {...props}
    />
  )
}