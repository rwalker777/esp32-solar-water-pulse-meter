import type { ChipProps } from "@tscircuit/props"

const pinLabels = {
  pin1: ["D1"],
  pin2: ["TEST"],
  pin3: ["D2"],
  pin4: ["NTC"],
  pin5: ["BAT"],
  pin6: ["ICHG"],
  pin7: ["SW"],
  pin8: ["VIN"],
  pin9: ["EP"]
} as const

const pinAttributes = {
  pin8: {requiresPower: true}
} as const

export const IP2312U_VSET = (props: ChipProps<typeof pinLabels>) => {
  return (
    <chip
      pinLabels={pinLabels}
      pinAttributes={pinAttributes}
      supplierPartNumbers={{
  "jlcpcb": [
    "C605432"
  ]
}}
      manufacturerPartNumber="IP2312U_VSET"
      footprint={<footprint>
        <smtpad portHints={["pin1"]} pcbX="-1.905mm" pcbY="-2.77241mm" width="0.5999988mm" height="1.7999964mm" radius="0.2999994mm" shape="pill" />
<smtpad portHints={["pin2"]} pcbX="-0.635mm" pcbY="-2.77241mm" width="0.5999988mm" height="1.7999964mm" radius="0.2999994mm" shape="pill" />
<smtpad portHints={["pin3"]} pcbX="0.635mm" pcbY="-2.77241mm" width="0.5999988mm" height="1.7999964mm" radius="0.2999994mm" shape="pill" />
<smtpad portHints={["pin4"]} pcbX="1.905mm" pcbY="-2.77241mm" width="0.5999988mm" height="1.7999964mm" radius="0.2999994mm" shape="pill" />
<smtpad portHints={["pin8"]} pcbX="-1.905mm" pcbY="2.77241mm" width="0.5999988mm" height="1.7999964mm" radius="0.2999994mm" shape="pill" />
<smtpad portHints={["pin7"]} pcbX="-0.635mm" pcbY="2.77241mm" width="0.5999988mm" height="1.7999964mm" radius="0.2999994mm" shape="pill" />
<smtpad portHints={["pin6"]} pcbX="0.635mm" pcbY="2.77241mm" width="0.5999988mm" height="1.7999964mm" radius="0.2999994mm" shape="pill" />
<smtpad portHints={["pin5"]} pcbX="1.905mm" pcbY="2.77241mm" width="0.5999988mm" height="1.7999964mm" radius="0.2999994mm" shape="pill" />
<smtpad portHints={["pin9"]} pcbX="0mm" pcbY="0mm" width="2.2899878mm" height="2.2899878mm" shape="rect" />
<silkscreenpath route={[{"x":-2.5262078000000656,"y":-1.5214091999999937},{"x":-2.5262078000000656,"y":1.5214092000001074},{"x":2.526207799999952,"y":1.5214092000001074},{"x":2.526207799999952,"y":-1.5214091999999937},{"x":-2.5262078000000656,"y":-1.5214091999999937}]} />
<silkscreencircle pcbX="-1.905mm" pcbY="-0.769112mm" radius="0.150114mm" />
<silkscreencircle pcbX="-2.651506mm" pcbY="-2.77241mm" radius="0.150114mm" />
<silkscreentext text="{NAME}" pcbX="-0.127mm" pcbY="4.3782mm" anchorAlignment="center" fontSize="1mm" />
<courtyardoutline outline={[{"x":-2.4549994000001334,"y":3.9224082000000635},{"x":2.4549994000000197,"y":3.9224082000000635},{"x":2.4549994000000197,"y":-3.9224082000000635},{"x":-2.4549994000001334,"y":-3.9224082000000635},{"x":-2.4549994000001334,"y":3.9224082000000635}]} />
      </footprint>}
      cadModel={{
        objUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C605432.obj?uuid=90114c2a4b6c4e4a9e50f5e75dee8698",
        stepUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C605432.step?uuid=90114c2a4b6c4e4a9e50f5e75dee8698",
        pcbRotationOffset: 90,
        modelOriginPosition: { x: 0.000012699999956566899, y: 0.000012699999956566899, z: 0.050575 },
      }}
      {...props}
    />
  )
}