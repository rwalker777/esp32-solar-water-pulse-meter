import type { ChipProps } from "@tscircuit/props"

const pinLabels = {
  pin1: ["VG"],
  pin2: ["GND"],
  pin3: ["N_CHRG"],
  pin4: ["N_DONE"],
  pin5: ["COM"],
  pin6: ["MPPT"],
  pin7: ["BAT"],
  pin8: ["CSP"],
  pin9: ["VCC"],
  pin10: ["DRV"]
} as const

const pinAttributes = {
  pin2: {requiresGround: true},
  pin9: {requiresPower: true}
} as const

export const CN3791 = (props: ChipProps<typeof pinLabels>) => {
  return (
    <chip
      pinLabels={pinLabels}
      pinAttributes={pinAttributes}
      supplierPartNumbers={{
  "jlcpcb": [
    "C154992"
  ]
}}
      manufacturerPartNumber="CN3791"
      footprint={<footprint>
        <smtpad portHints={["pin1"]} pcbX="-1.999996mm" pcbY="-2.756662mm" width="0.5249926mm" height="2.0135088mm" radius="0.2624963mm" shape="pill" />
<smtpad portHints={["pin2"]} pcbX="-0.999998mm" pcbY="-2.756662mm" width="0.5249926mm" height="2.0135088mm" radius="0.2624963mm" shape="pill" />
<smtpad portHints={["pin3"]} pcbX="0mm" pcbY="-2.756662mm" width="0.5249926mm" height="2.0135088mm" radius="0.2624963mm" shape="pill" />
<smtpad portHints={["pin4"]} pcbX="0.999998mm" pcbY="-2.756662mm" width="0.5249926mm" height="2.0135088mm" radius="0.2624963mm" shape="pill" />
<smtpad portHints={["pin5"]} pcbX="1.999996mm" pcbY="-2.756662mm" width="0.5249926mm" height="2.0135088mm" radius="0.2624963mm" shape="pill" />
<smtpad portHints={["pin10"]} pcbX="-1.999996mm" pcbY="2.756662mm" width="0.5249926mm" height="2.0135088mm" radius="0.2624963mm" shape="pill" />
<smtpad portHints={["pin9"]} pcbX="-0.999998mm" pcbY="2.756662mm" width="0.5249926mm" height="2.0135088mm" radius="0.2624963mm" shape="pill" />
<smtpad portHints={["pin8"]} pcbX="0mm" pcbY="2.756662mm" width="0.5249926mm" height="2.0135088mm" radius="0.2624963mm" shape="pill" />
<smtpad portHints={["pin7"]} pcbX="0.999998mm" pcbY="2.756662mm" width="0.5249926mm" height="2.0135088mm" radius="0.2624963mm" shape="pill" />
<smtpad portHints={["pin6"]} pcbX="1.999996mm" pcbY="2.756662mm" width="0.5249926mm" height="2.0135088mm" radius="0.2624963mm" shape="pill" />
<silkscreenpath route={[{"x":-2.5262078000000656,"y":-1.5214091999999937},{"x":-2.5262078000000656,"y":1.5214092000001074},{"x":2.526207799999952,"y":1.5214092000001074},{"x":2.526207799999952,"y":-1.5214091999999937},{"x":-2.5262078000000656,"y":-1.5214091999999937}]} />
<silkscreencircle pcbX="-1.999996mm" pcbY="-0.769112mm" radius="0.150114mm" />
<silkscreencircle pcbX="-2.715006mm" pcbY="-2.756662mm" radius="0.150114mm" />
<silkscreentext text="{NAME}" pcbX="-0.1778mm" pcbY="4.5052mm" anchorAlignment="center" fontSize="1mm" />
<courtyardoutline outline={[{"x":-2.649995200000035,"y":4.013416399999983},{"x":2.649995199999921,"y":4.013416399999983},{"x":2.649995199999921,"y":-4.013416399999869},{"x":-2.649995200000035,"y":-4.013416399999869},{"x":-2.649995200000035,"y":4.013416399999983}]} />
      </footprint>}
      cadModel={{
        objUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C154992.obj?uuid=7cd75f43348d488d9a1f1863cfd56869",
        stepUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C154992.step?uuid=7cd75f43348d488d9a1f1863cfd56869",
        pcbRotationOffset: 90,
        modelOriginPosition: { x: 0, y: 0, z: 0.025575 },
      }}
      {...props}
    />
  )
}