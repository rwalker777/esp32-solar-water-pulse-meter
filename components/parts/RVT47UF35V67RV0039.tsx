import type { CapacitorProps } from "@tscircuit/props"

export const RVT47UF35V67RV0039 = (props: Omit<CapacitorProps, "capacitance">) => {
  const { name = "C1", ...restProps } = props

  return (
    <capacitor
      name={name}
      capacitance="47uF"
      polarized
      supplierPartNumbers={{
  "jlcpcb": [
    "C2836440"
  ]
}}
      manufacturerPartNumber="RVT47UF35V67RV0039"
      footprint={<footprint>
        <smtpad portHints={["pin2"]} pcbX="2.669921mm" pcbY="0mm" width="3.499993mm" height="1.1999976mm" shape="rect" />
<smtpad portHints={["pin1"]} pcbX="-2.669921mm" pcbY="0mm" width="3.499993mm" height="1.1999976mm" shape="rect" />
<silkscreenpath route={[{"x":3.355670200000077,"y":-0.7391400000000203},{"x":3.3757108000002063,"y":-3.3755330000001322},{"x":-1.981149199999777,"y":-3.3755330000001322},{"x":-3.3756091999998716,"y":-1.9810730000000376},{"x":-3.362248799999861,"y":-0.6856729999999516}]} />
<silkscreenpath route={[{"x":3.3695386000000553,"y":0.7078217999999197},{"x":3.3762188000001743,"y":3.3762950000000274},{"x":-1.9799807999999075,"y":3.3762950000000274},{"x":-3.3761171999999533,"y":1.9801585999999816},{"x":-3.3761171999999533,"y":0.6859269999999924}]} />

<fabricationnotepath route={[{"x":-2.8049473999998327,"y":0.6601206000000275},{"x":-2.8049473999998327,"y":-0.6598665999999866},{"x":-2.6069543999999496,"y":-0.6598665999999866},{"x":-2.6069543999999496,"y":0.6601206000000275},{"x":-2.8049473999998327,"y":0.6601206000000275}]} strokeWidth="0mm" isFilled hasStroke={false} />
<fabricationnotepath route={[{"x":-3.101949599999898,"y":0.09913620000008905},{"x":-3.101949599999898,"y":-0.0988822000001619},{"x":-2.309952199999884,"y":-0.0988822000001619},{"x":-2.309952199999884,"y":0.09913620000008905},{"x":-3.101949599999898,"y":0.09913620000008905}]} strokeWidth="0mm" isFilled hasStroke={false} />
<fabricationnotepath route={[{"x":3.102051200000119,"y":0.09913620000008905},{"x":3.102051200000119,"y":-0.0988822000001619},{"x":2.310053800000105,"y":-0.0988822000001619},{"x":2.310053800000105,"y":0.09913620000008905},{"x":3.102051200000119,"y":0.09913620000008905}]} strokeWidth="0mm" isFilled hasStroke={false} />
<courtyardoutline outline={[{"x":-4.669917499999883,"y":3.550120399999969},{"x":4.669917499999997,"y":3.550120399999969},{"x":4.669917499999997,"y":-3.5498664000000417},{"x":-4.669917499999883,"y":-3.5498664000000417},{"x":-4.669917499999883,"y":3.550120399999969}]} />
      </footprint>}
      cadModel={{
        objUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C2836440.obj?uuid=4098ac4942764b88998acce28312dfd8",
        stepUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C2836440.step?uuid=4098ac4942764b88998acce28312dfd8",
        pcbRotationOffset: 180,
        modelOriginPosition: { x: 0.00005080000016732811, y: 0.00012700000002041634, z: -0.02 },
      }}
      {...restProps}
    />
  )
}