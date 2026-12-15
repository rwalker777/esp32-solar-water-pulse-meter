import type { ChipProps } from "@tscircuit/props"

const pinLabels = {
  pin1: ["VIN"],
  pin2: ["GND"],
  pin3: ["EN"],
  pin4: ["NC"],
  pin5: ["VOUT"]
} as const

const pinAttributes = {
  pin1: {requiresPower: true, mustBeConnected: true, shouldHaveDecouplingCapacitor: true, recommendedDecouplingCapacitorCapacitance: "1uF"},
  pin2: {requiresGround: true, requiresVoltage: 0, mustBeConnected: true},
  pin4: {},
  pin3: {isInput: true},
  pin5: {isOutput: true, providesPower: true, providesVoltage: 3.3, shouldHaveDecouplingCapacitor: true, recommendedDecouplingCapacitorCapacitance: "1uF"}
} satisfies NonNullable<ChipProps["pinAttributes"]>

export const RT9080_33GJ5 = (props: ChipProps<typeof pinLabels>) => {
  return (
    <chip
      pinLabels={pinLabels}
      pinAttributes={pinAttributes}
      supplierPartNumbers={{
  "jlcpcb": [
    "C841192"
  ]
}}
      manufacturerPartNumber="RT9080-33GJ5"
      footprint={<footprint>
        <smtpad portHints={["pin1"]} pcbX="-0.94996mm" pcbY="-1.147572mm" width="0.532003mm" height="1.0450068mm" shape="rect" />
<smtpad portHints={["pin2"]} pcbX="0mm" pcbY="-1.147572mm" width="0.532003mm" height="1.0450068mm" shape="rect" />
<smtpad portHints={["pin3"]} pcbX="0.94996mm" pcbY="-1.147572mm" width="0.532003mm" height="1.0450068mm" shape="rect" />
<smtpad portHints={["pin4"]} pcbX="0.94996mm" pcbY="1.147572mm" width="0.532003mm" height="1.0450068mm" shape="rect" />
<smtpad portHints={["pin5"]} pcbX="-0.94996mm" pcbY="1.147572mm" width="0.532003mm" height="1.0450068mm" shape="rect" />
<silkscreenpath route={[{"x":1.5512034000000767,"y":-0.9011919999999236},{"x":1.5512034000000767,"y":0.9011920000000373}]} />
<silkscreenpath route={[{"x":-1.5512034000000767,"y":-0.9011919999999236},{"x":-1.5512034000000767,"y":0.9011920000000373}]} />
<silkscreenpath route={[{"x":0.45539659999997184,"y":0.9011920000000373},{"x":-0.4553966000000855,"y":0.9011920000000373}]} />
<silkscreencircle pcbX="-1.668272mm" pcbY="-1.299972mm" radius="0.150114mm" />
<silkscreentext text="{NAME}" pcbX="-0.1397mm" pcbY="2.6764mm" anchorAlignment="center" fontSize="1mm" />
<courtyardoutline outline={[{"x":-1.6999843999999484,"y":1.920075400000087},{"x":1.7000097999999753,"y":1.920075400000087},{"x":1.7000097999999753,"y":-1.9200753999999733},{"x":-1.6999843999999484,"y":-1.9200753999999733},{"x":-1.6999843999999484,"y":1.920075400000087}]} />
      </footprint>}
      cadModel={{
        objUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C841192.obj?uuid=c7fdf6dae3ca4abaabd1bafd2d31350d",
        stepUrl: "https://modelcdn.tscircuit.com/easyeda_models/assets/C841192.step?uuid=c7fdf6dae3ca4abaabd1bafd2d31350d",
        pcbRotationOffset: 90,
        modelOriginPosition: { x: 0, y: 0.000012700000070253736, z: 0.050795 },
      }}
      {...props}
    />
  )
}