import type { ChipProps } from "@tscircuit/props"

const pinLabels = {
  pin1: ["S1"],
  pin2: ["S2"],
  pin3: ["S3"],
  pin4: ["G"],
  pin5: ["D4"],
  pin6: ["D3"],
  pin7: ["D2"],
  pin8: ["D1"],
  pin9: ["D5"]
} as const

export const AONR21321 = (props: ChipProps<typeof pinLabels>) => {
  return (
    <chip
      pinLabels={pinLabels}
      supplierPartNumbers={{
  "jlcpcb": [
    "C541711"
  ]
}}
      manufacturerPartNumber="AONR21321"
      footprint={<footprint>
        <smtpad portHints={["pin1"]} pcbX="-0.975106mm" pcbY="-1.500124mm" width="0.3999992mm" height="0.7999984mm" shape="rect" />
<smtpad portHints={["pin2"]} pcbX="-0.324866mm" pcbY="-1.500124mm" width="0.3999992mm" height="0.7999984mm" shape="rect" />
<smtpad portHints={["pin3"]} pcbX="0.32512mm" pcbY="-1.500124mm" width="0.3999992mm" height="0.7999984mm" shape="rect" />
<smtpad portHints={["pin4"]} pcbX="0.975106mm" pcbY="-1.500124mm" width="0.3999992mm" height="0.7999984mm" shape="rect" />
<smtpad portHints={["pin8"]} pcbX="-0.975106mm" pcbY="1.500124mm" width="0.3999992mm" height="0.7999984mm" shape="rect" />
<smtpad portHints={["pin7"]} pcbX="-0.32512mm" pcbY="1.500124mm" width="0.3999992mm" height="0.7999984mm" shape="rect" />
<smtpad portHints={["pin6"]} pcbX="0.32512mm" pcbY="1.500124mm" width="0.3999992mm" height="0.7999984mm" shape="rect" />
<smtpad portHints={["pin5"]} pcbX="0.975106mm" pcbY="1.500124mm" width="0.3999992mm" height="0.7999984mm" shape="rect" />
<smtpad portHints={["pin9"]} pcbX="0mm" pcbY="0.350012mm" width="2.3999952mm" height="2.0999958mm" shape="rect" />
<silkscreenpath route={[{"x":1.4999716000000944,"y":1.4999970000001213},{"x":1.4999716000000944,"y":-1.4999969999997802}]} />
<silkscreenpath route={[{"x":-1.499971599999867,"y":1.4999970000001213},{"x":-1.499971599999867,"y":-1.4999969999997802}]} />
<silkscreencircle pcbX="-1.49987mm" pcbY="-2.100072mm" radius="0.104648mm" />
<silkscreentext text="{NAME}" pcbX="-0.057404mm" pcbY="2.89992mm" anchorAlignment="center" fontSize="1mm" />
<courtyardoutline outline={[{"x":-1.7499969999997802,"y":2.1501232000000527},{"x":1.749997000000235,"y":2.1501232000000527},{"x":1.749997000000235,"y":-2.150123199999939},{"x":-1.7499969999997802,"y":-2.150123199999939},{"x":-1.7499969999997802,"y":2.1501232000000527}]} />
      </footprint>}
      cadModel={{
        objUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C541711.obj?uuid=57a4d17d2f324694a8410e1537ff505d",
        stepUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C541711.step?uuid=57a4d17d2f324694a8410e1537ff505d",
        pcbRotationOffset: 90,
        modelOriginPosition: { x: 0, y: 0, z: 0 },
      }}
      {...props}
    />
  )
}