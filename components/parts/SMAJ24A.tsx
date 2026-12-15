import type { ChipProps } from "@tscircuit/props"

const pinLabels = {
  pin1: ["C"],
  pin2: ["A"]
} as const

export const SMAJ24A = (props: ChipProps<typeof pinLabels>) => {
  return (
    <chip
      pinLabels={pinLabels}
      symbol={
        <symbol>
          <port name="pin2" pinNumber={2} aliases={["A"]} direction="right" schX={0.36} schY={0} schStemLength={0.2} />
          <port name="pin1" pinNumber={1} aliases={["C"]} direction="left" schX={-0.44} schY={0} schStemLength={0.2} />
          <schematicpath points={[{"x":-0.14,"y":0},{"x":-0.24,"y":0}]} strokeColor="#880000" />
          <schematicpath points={[{"x":0.16,"y":0},{"x":0.06,"y":0}]} strokeColor="#880000" />
          <schematicpath points={[{"x":-0.14,"y":0.14},{"x":-0.14,"y":-0.14}]} strokeColor="#880000" />
          <schematicpath svgPath="M 0.06 0.14 L -0.14 0 L 0.06 -0.14 Z" strokeColor="#880000" />
          <schematictext schX={-0.04} schY={0.34} text="{NAME}" fontSize={0.2} anchor="bottom_center" />
        </symbol>
      }
      supplierPartNumbers={{
  "jlcpcb": [
    "C19077541"
  ]
}}
      manufacturerPartNumber="SMAJ24A"
      footprint={<footprint>
        <smtpad portHints={["pin2"]} pcbX="2.403983mm" pcbY="0.009398mm" width="2.0463764mm" height="1.620012mm" shape="rect" />
<smtpad portHints={["pin1"]} pcbX="-2.403983mm" pcbY="-0.009398mm" width="2.0463764mm" height="1.620012mm" shape="rect" />
<silkscreenpath route={[{"x":-1.0850880000000416,"y":1.3637006000000156},{"x":-1.0850880000000416,"y":-1.363700599999902}]} />
<silkscreenpath route={[{"x":-2.503500200000076,"y":-1.3637260000000424},{"x":2.164841999999908,"y":-1.3637260000000424}]} />
<silkscreenpath route={[{"x":-2.5260046000000784,"y":1.3636751999999888},{"x":2.1588729999999714,"y":1.3462000000000671}]} />
<silkscreenpath route={[{"x":2.158898399999998,"y":-1.3637260000000424},{"x":2.158898399999998,"y":-1.0132313999999951}]} />
<silkscreenpath route={[{"x":2.158898399999998,"y":1.269974599999955},{"x":2.158898399999998,"y":0.9194800000000214}]} />

<fabricationnotepath route={[{"x":-2.431973800000037,"y":-0.09659620000002178},{"x":-2.431973800000037,"y":0.09654539999996814},{"x":-1.6594836000000441,"y":0.09654539999996814},{"x":-1.6594836000000441,"y":-0.09659620000002178},{"x":-2.431973800000037,"y":-0.09659620000002178}]} strokeWidth="0mm" isFilled hasStroke={false} />
<fabricationnotepath route={[{"x":2.431770599999936,"y":-0.09659620000002178},{"x":2.431770599999936,"y":0.09654539999996814},{"x":1.6592803999999433,"y":0.09654539999996814},{"x":1.6592803999999433,"y":-0.09659620000002178},{"x":2.431770599999936,"y":-0.09659620000002178}]} strokeWidth="0mm" isFilled hasStroke={false} />
<fabricationnotepath route={[{"x":2.142083599999978,"y":-0.6437630000000354},{"x":2.142083599999978,"y":0.6437121999999817},{"x":1.948967400000015,"y":0.6437121999999817},{"x":1.948967400000015,"y":-0.6437630000000354},{"x":2.142083599999978,"y":-0.6437630000000354}]} strokeWidth="0mm" isFilled hasStroke={false} />
<courtyardoutline outline={[{"x":-3.677171200000089,"y":1.5499974000001657},{"x":3.677171199999975,"y":1.5499974000001657},{"x":3.677171199999975,"y":-1.549997400000052},{"x":-3.677171200000089,"y":-1.549997400000052},{"x":-3.677171200000089,"y":1.5499974000001657}]} />
      </footprint>}
      cadModel={{
        objUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C19077541.obj?uuid=c45541be4ee342138706b28195cdf845",
        stepUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C19077541.step?uuid=c45541be4ee342138706b28195cdf845",
        pcbRotationOffset: 0,
        modelOriginPosition: { x: 0, y: 0, z: -1.17 },
      }}
      {...props}
    />
  )
}