# CDU heat balance inputs

Use steady readings on one boundary. Enter the liquid share of metered power, fluid properties at test conditions and the project tolerances. Values in the example are fictional.

- `density` (number 0.01 to 10000) — Density (kg/m³).

- `cp` (number 0.001 to 100) — Specific heat (kJ/kg·K).

- `maxError` (number 0 to 100) — Balance tolerance (%).

- `minDewMargin` (number 0 to 100) — Min dew margin (K).

- `maxApproach` (number 0 to 150) — Max approach (K).

- `basis` (optional text) — Property record.

- `meter` (optional text) — Calibration record.

## readings

- `time` (ISO time with UTC offset) — Time.
- `flow` (number 0 to 1000000) — Liquid flow (L/min).
- `supply` (number -100 to 200) — Liquid supply (°C).
- `returnTemp` (number -100 to 200) — Liquid return (°C).
- `power` (number 0.001 to 10000000) — Liquid duty (kW).
- `facilitySupply` (optional number -100 to 200) — Facility supply (°C).
- `dewPoint` (optional number -100 to 200) — Room dew point (°C).
- `steady` (yes / no / unknown) — Same steady period.

## Fictional input

```json
{
  "density": 1000,
  "cp": 4.18,
  "maxError": 5,
  "minDewMargin": 3,
  "maxApproach": 6,
  "basis": "Fluid record 1",
  "meter": "Cal set A",
  "readings": [
    {
      "time": "2027-01-14T20:50:00Z",
      "flow": 120,
      "supply": 25,
      "returnTemp": 35,
      "power": 84,
      "facilitySupply": 20,
      "dewPoint": 17,
      "steady": "yes"
    },
    {
      "time": "2027-01-14T21:10:00Z",
      "flow": 102,
      "supply": 25,
      "returnTemp": 34,
      "power": 92,
      "facilitySupply": 18,
      "dewPoint": 23,
      "steady": "yes"
    }
  ]
}
```
