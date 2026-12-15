import type { InductorProps } from "@tscircuit/props"

export const FXL0630_150_M = (props: Omit<InductorProps, "inductance">) => {
  return (
    <inductor
      inductance="15uH"
      supplierPartNumbers={{
  "jlcpcb": [
    "C177243"
  ]
}}
      manufacturerPartNumber="FXL0630-150-M"
      footprint={<footprint>
        <smtpad portHints={["pin1"]} pcbX="3.12801mm" pcbY="0mm" width="2.4239982mm" height="3.620008mm" shape="rect" />
<smtpad portHints={["pin2"]} pcbX="-3.12801mm" pcbY="0mm" width="2.4239982mm" height="3.620008mm" shape="rect" />
<silkscreenpath route={[{"x":-3.5761929999999893,"y":1.962404000000106},{"x":-3.5761929999999893,"y":3.3761934000000338},{"x":3.5761929999998756,"y":3.3761934000000338},{"x":3.5761929999998756,"y":1.962404000000106}]} />
<silkscreenpath route={[{"x":-3.5761929999999893,"y":-1.9624039999999923},{"x":-3.5761929999999893,"y":-3.3761934000000338},{"x":3.5761929999998756,"y":-3.3761934000000338},{"x":3.5761929999998756,"y":-1.9624039999999923}]} />
<silkscreentext text="{NAME}" pcbX="0mm" pcbY="4.3782mm" anchorAlignment="center" fontSize="1mm" />
<courtyardoutline outline={[{"x":-4.590009100000088,"y":3.5499933999999485},{"x":4.590009099999975,"y":3.5499933999999485},{"x":4.590009099999975,"y":-3.5499933999999485},{"x":-4.590009100000088,"y":-3.5499933999999485},{"x":-4.590009100000088,"y":3.5499933999999485}]} />
      </footprint>}
      cadModel={{
        objUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C177243.obj?uuid=ca68ccebff4c4984bc8d5aa65119d168",
        stepUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C177243.step?uuid=ca68ccebff4c4984bc8d5aa65119d168",
        pcbRotationOffset: 0,
        modelOriginPosition: { x: 0, y: 0, z: -0.01 },
      }}
      {...props}
    />
  )
}