// Test data for engine.js (load the page with ?fixture). Not the exercise content: steps.js is.
// Its map (to scale, kinds, legend, caption) and the nodes' `move` keys are the same as steps.js's, written by
// the same script; the steps exercise every move style: a tray move before and after its AGV is set, AGV drives,
// order badges, vacated stalls, a lift, and a path with a leg that is not an edge (drawn dotted).
// It follows section 6 of docs_plan/EXERCISE-EVENT-DAG.md and uses every feature of the contract at
// least once. Two arrows by "FixtureOnly" exist only to exercise the long-range routes (two columns
// across, and two rows down in one column). Add ?fixture&broken to append a step with data bugs, which
// must show the warning banner.
window.EXERCISE = {
 "meta": {
  "title": "Fixture: watch a DAG get built",
  "intro": "<p>Engine test data. The page replays <code>Plan()</code> one change at a time: a node, a field, an arrow. <b>Not</b> the real content; see <em>steps.js</em>.</p><ul><li>Press <code>next</code>.</li><li>Hover a card or an arrow.</li></ul>",
  "checked": {
   "sha": "0000000aa",
   "date": "2026-12-06"
  },
  "test": "Fixture.EveryFeatureOnce",
  "legend": {
   "tray": "written by tray assignment",
   "agv-chain": "ChainAgvEvent: one AGV's events in order",
   "agv-route": "OrderPickupAfterBlockingTrays: after the event that moves a tray off the route"
  }
 },
 "job": [
  [
   "type",
   "MOVE_TRAY"
  ],
  [
   "tray_id",
   "13"
  ],
  [
   "destination",
   "{node_id: 2068, heading: 0}"
  ],
  [
   "allow_reciprocal",
   "false"
  ]
 ],
 "stages": [
  {
   "id": "request",
   "title": "The request"
  },
  {
   "id": "expansion",
   "title": "Job expansion"
  },
  {
   "id": "trays",
   "title": "Tray assignment"
  },
  {
   "id": "agvs",
   "title": "AGV assignment"
  },
  {
   "id": "after",
   "title": "After the stages"
  }
 ],
 "nodes": {
  "E1": {
   "kind": "TRAY_MOVE",
   "grid": [
    2,
    2
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Tray ID",
     "13"
    ],
    [
     "Dest",
     "2068@0"
    ],
    [
     "Agv ID",
     "Unassigned"
    ]
   ],
   "to_string": "Task ID: {Task ID} TRAY_MOVE Tray ID: {Tray ID} Dest: {Dest} Agv ID: {Agv ID}",
   "move": {
    "token": "tray",
    "id": "13",
    "from": 2150,
    "to": 2068,
    "heading": 0,
    "carrier_field": "Agv ID"
   }
  },
  "E2": {
   "kind": "TRAY_MOVE",
   "grid": [
    0,
    2
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Tray ID",
     "10"
    ],
    [
     "Dest",
     "2087@90"
    ],
    [
     "Agv ID",
     "Unassigned"
    ]
   ],
   "to_string": "Task ID: {Task ID} TRAY_MOVE Tray ID: {Tray ID} Dest: {Dest} Agv ID: {Agv ID}",
   "move": {
    "token": "tray",
    "id": "10",
    "from": 2119,
    "to": 2087,
    "heading": 90,
    "carrier_field": "Agv ID"
   }
  },
  "E3": {
   "kind": "TRAY_MOVE",
   "grid": [
    1,
    2
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Tray ID",
     "11"
    ],
    [
     "Dest",
     "2117@90"
    ],
    [
     "Agv ID",
     "Unassigned"
    ]
   ],
   "to_string": "Task ID: {Task ID} TRAY_MOVE Tray ID: {Tray ID} Dest: {Dest} Agv ID: {Agv ID}",
   "move": {
    "token": "tray",
    "id": "11",
    "from": 2135,
    "to": 2117,
    "heading": 90,
    "carrier_field": "Agv ID"
   }
  },
  "E4": {
   "kind": "AGV_MOVE",
   "grid": [
    0,
    0
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Agv ID",
     "1"
    ],
    [
     "Start",
     "2134@90"
    ],
    [
     "Goal",
     "2119@90"
    ],
    [
     "Lift",
     "none"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Start: {Start} Goal: {Goal} Lift: {Lift}",
   "move": {
    "token": "agv",
    "id": "1",
    "from": 2134,
    "to": 2119,
    "heading": 90
   }
  },
  "E5": {
   "kind": "AGV_MOVE",
   "grid": [
    0,
    1
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Agv ID",
     "1"
    ],
    [
     "Start",
     "2119@90"
    ],
    [
     "Goal",
     "2119@90"
    ],
    [
     "Lift",
     "raise"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Start: {Start} Goal: {Goal} Lift: {Lift}"
  },
  "E6": {
   "kind": "AGV_MOVE",
   "grid": [
    0,
    3
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Agv ID",
     "1"
    ],
    [
     "Start",
     "2087@90"
    ],
    [
     "Goal",
     "2087@90"
    ],
    [
     "Lift",
     "lower"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Start: {Start} Goal: {Goal} Lift: {Lift}"
  },
  "E7": {
   "kind": "AGV_MOVE",
   "grid": [
    1,
    0
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Agv ID",
     "1"
    ],
    [
     "Start",
     "2087@90"
    ],
    [
     "Goal",
     "2135@90"
    ],
    [
     "Lift",
     "none"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Start: {Start} Goal: {Goal} Lift: {Lift}",
   "move": {
    "token": "agv",
    "id": "1",
    "from": 2087,
    "to": 2135,
    "heading": 90
   }
  },
  "E8": {
   "kind": "AGV_MOVE",
   "grid": [
    1,
    1
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Agv ID",
     "1"
    ],
    [
     "Start",
     "2135@90"
    ],
    [
     "Goal",
     "2135@90"
    ],
    [
     "Lift",
     "raise"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Start: {Start} Goal: {Goal} Lift: {Lift}"
  },
  "E9": {
   "kind": "AGV_MOVE",
   "grid": [
    1,
    3
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Agv ID",
     "1"
    ],
    [
     "Start",
     "2117@90"
    ],
    [
     "Goal",
     "2117@90"
    ],
    [
     "Lift",
     "lower"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Start: {Start} Goal: {Goal} Lift: {Lift}"
  },
  "E10": {
   "kind": "AGV_MOVE",
   "grid": [
    2,
    0
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Agv ID",
     "2"
    ],
    [
     "Start",
     "2147@90"
    ],
    [
     "Goal",
     "2150@90"
    ],
    [
     "Lift",
     "none"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Start: {Start} Goal: {Goal} Lift: {Lift}",
   "move": {
    "token": "agv",
    "id": "2",
    "from": 2147,
    "to": 2150,
    "heading": 90
   }
  },
  "E11": {
   "kind": "AGV_MOVE",
   "grid": [
    2,
    1
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Agv ID",
     "2"
    ],
    [
     "Start",
     "2150@90"
    ],
    [
     "Goal",
     "2150@90"
    ],
    [
     "Lift",
     "raise"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Start: {Start} Goal: {Goal} Lift: {Lift}"
  },
  "E12": {
   "kind": "AGV_MOVE",
   "grid": [
    2,
    3
   ],
   "fields": [
    [
     "Task ID",
     "0"
    ],
    [
     "Agv ID",
     "2"
    ],
    [
     "Start",
     "2068@0"
    ],
    [
     "Goal",
     "2068@0"
    ],
    [
     "Lift",
     "lower"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Start: {Start} Goal: {Goal} Lift: {Lift}"
  }
 },
 "tables": [
  {
   "id": "ctx.last_event_by_entity",
   "scope": "PlanContext",
   "note": "The last event of each entity, so the next one is chained after it."
  },
  {
   "id": "ctx.first_event_by_tray",
   "scope": "PlanContext",
   "note": "The first event that moves each tray; AGV assignment orders route crossings after it."
  },
  {
   "id": "state.last_event_by_tray",
   "label": "state.last_event_by_tray (shown by its label)",
   "scope": "tray assignment",
   "note": "Lives only while trays are assigned. Its heading is its label, not its id."
  },
  {
   "id": "state.last_occupying_agv_by_node",
   "scope": "AGV assignment",
   "note": "Which AGV stood last on each node."
  },
  {
   "id": "state.last_event_by_agv",
   "scope": "AGV assignment",
   "note": "The last event of each AGV, for ChainAgvEvent."
  }
 ],
 "map": {
  "nodes": [
   {
    "id": 2063,
    "x": 44.745,
    "y": 30.845,
    "type": "Waypoint",
    "label": "W2063",
    "headings": [
     90
    ]
   },
   {
    "id": 2064,
    "x": 44.745,
    "y": 33.182,
    "type": "Waypoint",
    "label": "W2064",
    "headings": [
     0,
     90
    ]
   },
   {
    "id": 2065,
    "x": 44.745,
    "y": 35.544,
    "type": "Waypoint",
    "label": "W2065",
    "headings": [
     90
    ]
   },
   {
    "id": 2066,
    "x": 44.745,
    "y": 38.49,
    "type": "Parking",
    "label": "P2066",
    "headings": [
     90
    ],
    "size": [
     5.791,
     2.21
    ]
   },
   {
    "id": 2067,
    "x": 44.745,
    "y": 40.776,
    "type": "Parking",
    "label": "P2067",
    "headings": [
     90
    ],
    "size": [
     5.791,
     2.21
    ]
   },
   {
    "id": 2068,
    "x": 45.528,
    "y": 25.549,
    "type": "Bay",
    "label": "B2068",
    "headings": [
     0
    ],
    "size": [
     5.791,
     2.21
    ],
    "door": true
   },
   {
    "id": 2069,
    "x": 45.528,
    "y": 30.845,
    "type": "Waypoint",
    "label": "W2069",
    "headings": [
     0,
     90
    ],
    "show_label": true
   },
   {
    "id": 2070,
    "x": 45.528,
    "y": 33.182,
    "type": "Waypoint",
    "label": "W2070",
    "headings": [
     0,
     90
    ]
   },
   {
    "id": 2071,
    "x": 51.673,
    "y": 23.2,
    "type": "AgvCharge",
    "label": "C2071",
    "headings": [
     90
    ],
    "show_label": true
   },
   {
    "id": 2072,
    "x": 51.673,
    "y": 25.486,
    "type": "Parking",
    "label": "P2072",
    "headings": [
     90
    ],
    "size": [
     5.791,
     2.21
    ]
   },
   {
    "id": 2073,
    "x": 51.673,
    "y": 28.508,
    "type": "Parking",
    "label": "P2073",
    "headings": [
     90
    ],
    "size": [
     5.791,
     2.21
    ]
   },
   {
    "id": 2074,
    "x": 51.673,
    "y": 30.845,
    "type": "Waypoint",
    "label": "W2074",
    "headings": [
     90
    ]
   },
   {
    "id": 2075,
    "x": 51.673,
    "y": 33.182,
    "type": "Parking",
    "label": "P2075",
    "headings": [
     90
    ],
    "size": [
     5.791,
     2.21
    ]
   },
   {
    "id": 2076,
    "x": 51.673,
    "y": 35.544,
    "type": "AgvCharge",
    "label": "C2076",
    "headings": [
     90
    ],
    "show_label": true
   },
   {
    "id": 2077,
    "x": 51.673,
    "y": 38.49,
    "type": "Parking",
    "label": "P2077",
    "headings": [
     90
    ],
    "size": [
     5.791,
     2.21
    ]
   },
   {
    "id": 2078,
    "x": 51.673,
    "y": 40.776,
    "type": "Parking",
    "label": "P2078",
    "headings": [
     90
    ],
    "size": [
     5.791,
     2.21
    ]
   },
   {
    "id": 2080,
    "x": 57.388,
    "y": 23.2,
    "type": "Parking",
    "label": "P2080",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2081,
    "x": 57.388,
    "y": 25.486,
    "type": "Parking",
    "label": "P2081",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2082,
    "x": 57.388,
    "y": 28.508,
    "type": "Parking",
    "label": "P2082",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2083,
    "x": 57.388,
    "y": 30.845,
    "type": "Waypoint",
    "label": "W2083",
    "headings": [
     90
    ],
    "show_label": true
   },
   {
    "id": 2084,
    "x": 57.388,
    "y": 33.182,
    "type": "Parking",
    "label": "P2084",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2085,
    "x": 57.388,
    "y": 35.544,
    "type": "Parking",
    "label": "P2085",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2086,
    "x": 57.388,
    "y": 38.49,
    "type": "Parking",
    "label": "P2086",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2087,
    "x": 57.388,
    "y": 40.776,
    "type": "Parking",
    "label": "P2087",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2096,
    "x": 63.332,
    "y": 23.2,
    "type": "Parking",
    "label": "P2096",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2097,
    "x": 63.332,
    "y": 25.486,
    "type": "Parking",
    "label": "P2097",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2098,
    "x": 63.332,
    "y": 28.508,
    "type": "Parking",
    "label": "P2098",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2099,
    "x": 63.332,
    "y": 30.845,
    "type": "Waypoint",
    "label": "W2099",
    "headings": [
     90
    ],
    "show_label": true
   },
   {
    "id": 2100,
    "x": 63.332,
    "y": 33.182,
    "type": "Waypoint",
    "label": "W2100",
    "headings": [
     90
    ],
    "show_label": true
   },
   {
    "id": 2101,
    "x": 63.332,
    "y": 35.544,
    "type": "Waypoint",
    "label": "W2101",
    "headings": [
     90
    ],
    "show_label": true
   },
   {
    "id": 2102,
    "x": 63.332,
    "y": 38.49,
    "type": "Waypoint",
    "label": "W2102",
    "headings": [
     90
    ],
    "show_label": true
   },
   {
    "id": 2103,
    "x": 63.332,
    "y": 40.776,
    "type": "Waypoint",
    "label": "W2103",
    "headings": [
     90
    ],
    "show_label": true
   },
   {
    "id": 2112,
    "x": 68.666,
    "y": 23.2,
    "type": "Parking",
    "label": "P2112",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2113,
    "x": 68.666,
    "y": 25.486,
    "type": "Parking",
    "label": "P2113",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2114,
    "x": 68.666,
    "y": 28.508,
    "type": "Parking",
    "label": "P2114",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2115,
    "x": 68.666,
    "y": 30.845,
    "type": "Waypoint",
    "label": "W2115",
    "headings": [
     90
    ]
   },
   {
    "id": 2116,
    "x": 68.666,
    "y": 33.182,
    "type": "Parking",
    "label": "P2116",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2117,
    "x": 68.666,
    "y": 35.544,
    "type": "Parking",
    "label": "P2117",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2118,
    "x": 68.666,
    "y": 38.49,
    "type": "Parking",
    "label": "P2118",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2119,
    "x": 68.666,
    "y": 40.776,
    "type": "Parking",
    "label": "P2119",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2128,
    "x": 74.609,
    "y": 23.2,
    "type": "Waypoint",
    "label": "W2128",
    "headings": [
     90
    ]
   },
   {
    "id": 2129,
    "x": 74.609,
    "y": 25.486,
    "type": "Waypoint",
    "label": "W2129",
    "headings": [
     90
    ]
   },
   {
    "id": 2130,
    "x": 74.609,
    "y": 28.508,
    "type": "Waypoint",
    "label": "W2130",
    "headings": [
     90
    ]
   },
   {
    "id": 2131,
    "x": 74.609,
    "y": 30.845,
    "type": "Waypoint",
    "label": "W2131",
    "headings": [
     90
    ]
   },
   {
    "id": 2132,
    "x": 74.609,
    "y": 33.182,
    "type": "Parking",
    "label": "P2132",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2133,
    "x": 74.609,
    "y": 35.544,
    "type": "Parking",
    "label": "P2133",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2134,
    "x": 74.609,
    "y": 38.49,
    "type": "Parking",
    "label": "P2134",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2135,
    "x": 74.609,
    "y": 40.776,
    "type": "Parking",
    "label": "P2135",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2143,
    "x": 79.943,
    "y": 23.2,
    "type": "Parking",
    "label": "P2143",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2144,
    "x": 79.943,
    "y": 25.486,
    "type": "Parking",
    "label": "P2144",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2145,
    "x": 79.943,
    "y": 28.508,
    "type": "Parking",
    "label": "P2145",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2146,
    "x": 79.943,
    "y": 30.845,
    "type": "Waypoint",
    "label": "W2146",
    "headings": [
     90
    ]
   },
   {
    "id": 2147,
    "x": 79.943,
    "y": 33.182,
    "type": "Parking",
    "label": "P2147",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2148,
    "x": 79.943,
    "y": 35.544,
    "type": "Parking",
    "label": "P2148",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2149,
    "x": 79.943,
    "y": 38.49,
    "type": "Parking",
    "label": "P2149",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   },
   {
    "id": 2150,
    "x": 79.943,
    "y": 40.776,
    "type": "Parking",
    "label": "P2150",
    "headings": [
     90
    ],
    "size": [
     5.029,
     2.21
    ]
   }
  ],
  "edges": [
   [
    2131,
    2132
   ],
   [
    2072,
    2073
   ],
   [
    2118,
    2134
   ],
   [
    2100,
    2084
   ],
   [
    2069,
    2070
   ],
   [
    2085,
    2086
   ],
   [
    2130,
    2114
   ],
   [
    2075,
    2070
   ],
   [
    2073,
    2082
   ],
   [
    2098,
    2082
   ],
   [
    2073,
    2074
   ],
   [
    2065,
    2076
   ],
   [
    2144,
    2145
   ],
   [
    2097,
    2081
   ],
   [
    2068,
    2069
   ],
   [
    2150,
    2135
   ],
   [
    2074,
    2075
   ],
   [
    2130,
    2131
   ],
   [
    2149,
    2134
   ],
   [
    2069,
    2063
   ],
   [
    2132,
    2133
   ],
   [
    2102,
    2118
   ],
   [
    2066,
    2077
   ],
   [
    2086,
    2102
   ],
   [
    2144,
    2129
   ],
   [
    2064,
    2070
   ],
   [
    2087,
    2103
   ],
   [
    2084,
    2085
   ],
   [
    2146,
    2131
   ],
   [
    2098,
    2099
   ],
   [
    2114,
    2098
   ],
   [
    2080,
    2081
   ],
   [
    2077,
    2086
   ],
   [
    2083,
    2099
   ],
   [
    2083,
    2084
   ],
   [
    2117,
    2133
   ],
   [
    2149,
    2150
   ],
   [
    2132,
    2116
   ],
   [
    2096,
    2097
   ],
   [
    2112,
    2113
   ],
   [
    2144,
    2143
   ],
   [
    2067,
    2078
   ],
   [
    2148,
    2149
   ],
   [
    2101,
    2102
   ],
   [
    2115,
    2116
   ],
   [
    2101,
    2117
   ],
   [
    2129,
    2130
   ],
   [
    2081,
    2082
   ],
   [
    2145,
    2146
   ],
   [
    2114,
    2115
   ],
   [
    2099,
    2115
   ],
   [
    2086,
    2087
   ],
   [
    2102,
    2103
   ],
   [
    2145,
    2130
   ],
   [
    2146,
    2147
   ],
   [
    2065,
    2066
   ],
   [
    2103,
    2119
   ],
   [
    2074,
    2069
   ],
   [
    2116,
    2100
   ],
   [
    2113,
    2114
   ],
   [
    2119,
    2135
   ],
   [
    2118,
    2119
   ],
   [
    2076,
    2085
   ],
   [
    2074,
    2083
   ],
   [
    2097,
    2098
   ],
   [
    2082,
    2083
   ],
   [
    2115,
    2131
   ],
   [
    2113,
    2097
   ],
   [
    2064,
    2063
   ],
   [
    2075,
    2076
   ],
   [
    2133,
    2134
   ],
   [
    2078,
    2087
   ],
   [
    2072,
    2081
   ],
   [
    2066,
    2067
   ],
   [
    2148,
    2133
   ],
   [
    2085,
    2101
   ],
   [
    2099,
    2100
   ],
   [
    2134,
    2135
   ],
   [
    2117,
    2118
   ],
   [
    2100,
    2101
   ],
   [
    2113,
    2129
   ],
   [
    2147,
    2132
   ],
   [
    2075,
    2084
   ],
   [
    2096,
    2080
   ],
   [
    2128,
    2112
   ],
   [
    2147,
    2148
   ],
   [
    2064,
    2065
   ],
   [
    2128,
    2129
   ],
   [
    2128,
    2143
   ],
   [
    2077,
    2078
   ],
   [
    2072,
    2071
   ],
   [
    2116,
    2117
   ],
   [
    2112,
    2096
   ]
  ],
  "view": {
   "x": [
    41.0,
    83.0
   ],
   "y": [
    21.5,
    42.5
   ],
   "y_up": true,
   "unit": "m",
   "tick": 5
  },
  "kinds": {
   "trays": {
    "role": "tray",
    "size": [
     4.267,
     2.134
    ],
    "prefix": "t",
    "vacated": true,
    "ordered": true,
    "emphasis": [
     "13"
    ]
   },
   "agvs": {
    "role": "agv",
    "size": [
     4.0,
     1.867
    ],
    "prefix": "a",
    "carrier": true
   }
  },
  "legend": [
   [
    "type:Parking",
    "parking stall (P), its parking window"
   ],
   [
    "type:Waypoint",
    "waypoint (W) on an aisle"
   ],
   [
    "type:Bay",
    "bay (B), door on the garage side"
   ],
   [
    "type:AgvCharge",
    "AGV charger (C)"
   ],
   [
    "kind:trays",
    "empty tray (bold: tray 13, the job's)"
   ],
   [
    "vacated:trays",
    "vacated in this stage"
   ],
   [
    "kind:agvs",
    "AGV (dashed: under a tray)"
   ],
   [
    "raised:agvs",
    "AGV with its lift raised"
   ],
   [
    "path",
    "path the step reads (dotted: not recorded)"
   ],
   [
    "move:trays",
    "tray move, no AGV yet"
   ],
   [
    "move:trays:carried",
    "AGV carrying the tray (number: order)"
   ],
   [
    "move:agvs",
    "AGV travelling empty"
   ],
   [
    "start",
    "start of a new move"
   ],
   [
    "goal",
    "goal of a new move"
   ]
  ],
  "caption": "275_sunrise_b around the job, to scale: x and y in metres from src/config/site_config/layouts/275_sunrise_b.yaml at 067f83ae5, y up as in the planner's plan viewer. Stalls are their parking window (MIDSIZE 5.03 x 2.21 m, XL 5.79 x 2.21 m); trays are kTrayLength x kTrayWidth (4.27 x 2.13 m) and AGVs kAgvLength x kAgvWidth (4.00 x 1.87 m), from src/common/include/common/constants.hpp. Heading 90 lies along x and faces -x, heading 0 faces +y; the chevron marks the front. Curved arrows join each move event's start and goal; they show which move a card stands for, not the route.",
  "initial": {
   "trays": {
    "6": 2118,
    "7": 2148,
    "9": 2133,
    "10": 2119,
    "11": 2135,
    "12": 2134,
    "13": 2150,
    "14": 2149
   },
   "agvs": {
    "1": 2134,
    "2": 2147
   }
  }
 },
 "steps": [
  {
   "stage": "request",
   "title": "Plan() receives the request and creates the PlanContext",
   "where": {
    "fn": "Scheduler::Plan",
    "file": "src/planner/scheduler/src/scheduler.cpp"
   },
   "text": "<p>Fixture step with no DAG change. The map starts from the initial state.</p>",
   "reads": [
    [
     "request.jobs",
     "1 job"
    ]
   ],
   "writes": [
    [
     "ctx.event_dag",
     "empty"
    ]
   ],
   "map": {
    "reset": true
   }
  },
  {
   "stage": "expansion",
   "title": "ExpandReparkTrayJob creates the tray move",
   "where": {
    "fn": "ExpandReparkTrayJob",
    "file": "src/planner/scheduler/src/task_planning/job_expansion/job_expansion.cpp"
   },
   "text": "<p>A node appears with all its fields. The side table gets its first row.</p>",
   "code": "auto event = MakeTrayMove(job_index, tray_id, destination);\nctx.AddChainedEvent(event);",
   "reads": [
    [
     "job.tray_id",
     "13"
    ]
   ],
   "writes": [
    [
     "event",
     "E1"
    ],
    [
     "ctx.last_event_by_entity[tray 13]",
     "E1"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E1"
    ]
   },
   "tables": [
    {
     "table": "ctx.last_event_by_entity",
     "key": "tray 13",
     "value": "E1"
    }
   ],
   "check": {
    "name": "tray_assignment input.dag",
    "events": [
     "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: Unassigned"
    ],
    "edges": []
   }
  },
  {
   "stage": "trays",
   "title": "PlanRootMove finds the root path and its blockers",
   "where": {
    "fn": "PlanRootMove",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/root_path.cpp"
   },
   "text": "<p>The path is sticky. The two marks are for this step only.</p>",
   "reads": [
    [
     "tray",
     "13"
    ]
   ],
   "writes": [
    [
     "root path",
     "2150 → 2135 → 2119 → 2103"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_tray",
     "clear": true
    }
   ],
   "map": {
    "reset": true,
    "path": [
     2150,
     2135,
     2119,
     2103
    ],
    "mark": [
     {
      "node": 2135,
      "label": "blocker 1 (tray 11)"
     },
     {
      "node": 2119,
      "label": "blocker 2 (tray 10)"
     }
    ]
   },
   "inferred": "The exact path is a search result the recording does not show."
  },
  {
   "stage": "trays",
   "title": "EmitMoveChain creates the move that parks tray 10",
   "where": {
    "fn": "TrayDagWriter::EmitMoveChain",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>A second node, applied to the working state: tray 10 moves on the map.</p>",
   "reads": [
    [
     "move",
     "tray 10 → 2087@90"
    ]
   ],
   "writes": [
    [
     "event",
     "E2"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E2"
    ]
   },
   "tables": [
    {
     "table": "ctx.first_event_by_tray",
     "key": "10",
     "value": "E2"
    },
    {
     "table": "state.last_event_by_tray",
     "key": "10",
     "value": "E2"
    }
   ],
   "map": {
    "move": [
     {
      "tray": 10,
      "to": 2087
     }
    ]
   }
  },
  {
   "stage": "trays",
   "title": "The second move of the round, chained after the first",
   "where": {
    "fn": "TrayDagWriter::EmitMoveChain",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>A node and an arrow in one step.</p>",
   "reads": [
    [
     "last_move",
     "E2"
    ]
   ],
   "writes": [
    [
     "event",
     "E3"
    ],
    [
     "arrow",
     "E2 → E3"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E3"
    ],
    "add_edges": [
     {
      "from": "E2",
      "to": "E3",
      "by": "EmitMoveChain",
      "origin": "tray"
     }
    ]
   },
   "tables": [
    {
     "table": "ctx.first_event_by_tray",
     "key": "11",
     "value": "E3"
    },
    {
     "table": "state.last_event_by_tray",
     "key": "11",
     "value": "E3"
    }
   ],
   "map": {
    "move": [
     {
      "tray": 11,
      "to": 2117
     }
    ]
   }
  },
  {
   "stage": "trays",
   "title": "OrderAfterPriorOccupants asks for the same arrow again",
   "where": {
    "fn": "OrderAfterPriorOccupants",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>AddDependency returns false: the arrow is there already. It pulses.</p>",
   "reads": [
    [
     "occupancy_history[2119@90]",
     "E2"
    ]
   ],
   "writes": [
    [
     "arrow",
     "none (exists)"
    ]
   ],
   "dag": {
    "repeat_edges": [
     {
      "from": "E2",
      "to": "E3",
      "by": "OrderAfterPriorOccupants"
     }
    ],
    "focus": [
     "E2",
     "E3"
    ]
   }
  },
  {
   "stage": "trays",
   "title": "The root move goes after the round",
   "where": {
    "fn": "task_planning::tray_assignment::AssignTrays",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>The third arrow, and tray 13 moves off the map into the bay.</p>",
   "reads": [
    [
     "last move of the round",
     "E3"
    ]
   ],
   "writes": [
    [
     "arrow",
     "E3 → E1"
    ]
   ],
   "dag": {
    "add_edges": [
     {
      "from": "E3",
      "to": "E1",
      "by": "AssignTrays",
      "origin": "tray"
     }
    ]
   },
   "tables": [
    {
     "table": "ctx.first_event_by_tray",
     "key": "13",
     "value": "E1"
    },
    {
     "table": "state.last_event_by_tray",
     "key": "13",
     "value": "E1"
    },
    {
     "table": "ctx.last_event_by_entity",
     "key": "tray 13",
     "remove": true
    }
   ],
   "map": {
    "move": [
     {
      "tray": 13,
      "to": 2068
     }
    ]
   },
   "check": {
    "name": "tray_assignment output.dag",
    "events": [
     "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: Unassigned",
     "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: Unassigned",
     "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: Unassigned"
    ],
    "edges": [
     [
      "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: Unassigned",
      "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: Unassigned"
     ],
     [
      "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: Unassigned",
      "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: Unassigned"
     ]
    ],
    "ctx.first_event_by_tray": {
     "10": "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: Unassigned",
     "11": "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: Unassigned",
     "13": "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: Unassigned"
    }
   }
  },
  {
   "stage": "agvs",
   "title": "AGV assignment starts again from the initial state",
   "where": {
    "fn": "MakeAgvAssignmentState",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>The map resets; the path is cleared; a new table fills.</p>",
   "reads": [
    [
     "working_state",
     "initial state"
    ]
   ],
   "writes": [
    [
     "last_occupying_agv_by_node",
     "2 entries"
    ]
   ],
   "dag": {
    "focus": [
     "E2"
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_tray",
     "clear": true
    },
    {
     "table": "state.last_occupying_agv_by_node",
     "key": "2134",
     "value": "a1"
    },
    {
     "table": "state.last_occupying_agv_by_node",
     "key": "2147",
     "value": "a2"
    }
   ],
   "map": {
    "reset": true,
    "path": null
   }
  },
  {
   "stage": "agvs",
   "title": "AddAgvPickupMove: a1 drives under tray 10",
   "where": {
    "fn": "AddAgvPickupMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>No arrow: a1 has no earlier event.</p>",
   "reads": [
    [
     "agv",
     "a1"
    ]
   ],
   "writes": [
    [
     "event",
     "E4"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E4"
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "1",
     "value": "E4"
    }
   ],
   "map": {
    "move": [
     {
      "agv": 1,
      "to": 2119
     }
    ],
    "path": [
     2134,
     2135,
     2119
    ]
   },
   "inferred": "Which of the two equal routes the search returns."
  },
  {
   "stage": "agvs",
   "title": "Raise the lift, chained after the drive",
   "where": {
    "fn": "AddAgvLiftChange",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>An agv-chain arrow.</p>",
   "reads": [
    [
     "last_event_by_agv[1]",
     "E4"
    ]
   ],
   "writes": [
    [
     "event",
     "E5"
    ],
    [
     "arrow",
     "E4 → E5"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E5"
    ],
    "add_edges": [
     {
      "from": "E4",
      "to": "E5",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "1",
     "value": "E5"
    }
   ],
   "map": {
    "lift": [
     {
      "agv": 1,
      "raised": true
     }
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "E2 gets its AGV",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>A field changes: the old value is struck through.</p>",
   "reads": [
    [
     "matching",
     "a1 → E2"
    ]
   ],
   "writes": [
    [
     "E2.Agv ID",
     "1"
    ],
    [
     "arrow",
     "E5 → E2"
    ]
   ],
   "dag": {
    "set_fields": [
     {
      "node": "E2",
      "field": "Agv ID",
      "value": "1"
     }
    ],
    "add_edges": [
     {
      "from": "E5",
      "to": "E2",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "1",
     "value": "E2"
    }
   ],
   "map": {
    "move": [
     {
      "tray": 10,
      "to": 2087
     },
     {
      "agv": 1,
      "to": 2087
     }
    ],
    "path": null
   }
  },
  {
   "stage": "agvs",
   "title": "Lower the lift",
   "where": {
    "fn": "AddAgvLiftChange",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>Vertical arrow, and a row leaves a table.</p>",
   "dag": {
    "add_nodes": [
     "E6"
    ],
    "add_edges": [
     {
      "from": "E2",
      "to": "E6",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "1",
     "value": "E6"
    },
    {
     "table": "state.last_occupying_agv_by_node",
     "key": "2134",
     "remove": true
    }
   ],
   "map": {
    "lift": [
     {
      "agv": 1,
      "raised": false
     }
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "Second round: drive to tray 11, ordered after tray 10's move",
   "where": {
    "fn": "OrderPickupAfterBlockingTrays",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/move_ordering.cpp"
   },
   "text": "<p>Two arrows into one card: a chain arrow from the bottom of column 0 and a route arrow.</p>",
   "dag": {
    "add_nodes": [
     "E7"
    ],
    "add_edges": [
     {
      "from": "E6",
      "to": "E7",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     },
     {
      "from": "E2",
      "to": "E7",
      "by": "OrderPickupAfterBlockingTrays",
      "origin": "agv-route"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "1",
     "value": "E7"
    }
   ],
   "map": {
    "move": [
     {
      "agv": 1,
      "to": 2135
     }
    ],
    "path": [
     2087,
     2103,
     2119,
     2135
    ],
    "mark": [
     {
      "node": 2119,
      "label": "tray 10 stood here"
     }
    ]
   },
   "inferred": "The route: three collinear hops along the south row."
  },
  {
   "stage": "agvs",
   "title": "Raise, assign E3, lower",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>Several changes at once, to test the highlighting of many.</p>",
   "dag": {
    "add_nodes": [
     "E8",
     "E9"
    ],
    "set_fields": [
     {
      "node": "E3",
      "field": "Agv ID",
      "value": "1"
     }
    ],
    "add_edges": [
     {
      "from": "E7",
      "to": "E8",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     },
     {
      "from": "E8",
      "to": "E3",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     },
     {
      "from": "E3",
      "to": "E9",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "1",
     "value": "E9"
    }
   ],
   "map": {
    "move": [
     {
      "tray": 11,
      "to": 2117
     },
     {
      "agv": 1,
      "to": 2117
     }
    ],
    "lift": [
     {
      "agv": 1,
      "raised": false
     }
    ],
    "path": null
   }
  },
  {
   "stage": "agvs",
   "title": "Third round: a2 takes the root move",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>Column 2 fills, plus two long-range fixture arrows.</p>",
   "dag": {
    "add_nodes": [
     "E10",
     "E11",
     "E12"
    ],
    "set_fields": [
     {
      "node": "E1",
      "field": "Agv ID",
      "value": "2"
     }
    ],
    "add_edges": [
     {
      "from": "E10",
      "to": "E11",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     },
     {
      "from": "E11",
      "to": "E1",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     },
     {
      "from": "E1",
      "to": "E12",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     },
     {
      "from": "E4",
      "to": "E1",
      "by": "FixtureOnly",
      "origin": "agv-route"
     },
     {
      "from": "E10",
      "to": "E12",
      "by": "FixtureOnly",
      "origin": "agv-route"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "2",
     "value": "E12"
    }
   ],
   "map": {
    "move": [
     {
      "agv": 2,
      "to": 2150
     }
    ],
    "lift": [
     {
      "agv": 2,
      "raised": true
     }
    ],
    "mark": [
     {
      "node": 2148,
      "label": "tray 7, no event"
     },
     {
      "node": 2149,
      "label": "tray 14, no event"
     }
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "The root move goes into the bay",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>A token on an off-map node, and a path that ends there.</p>",
   "map": {
    "move": [
     {
      "tray": 13,
      "to": 2068
     },
     {
      "agv": 2,
      "to": 2068
     }
    ],
    "path": [
     2150,
     2135,
     2119,
     2103,
     2068
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "RemoveRedundantEdges finds four implied arrows",
   "where": {
    "fn": "RemoveRedundantEdges",
    "file": "src/planner/planner_core/include/planner_core/event_dag.hpp"
   },
   "text": "<p>Marked redundant: dashed.</p>",
   "dag": {
    "mark_redundant": [
     {
      "from": "E2",
      "to": "E3"
     },
     {
      "from": "E2",
      "to": "E7"
     },
     {
      "from": "E4",
      "to": "E1"
     },
     {
      "from": "E10",
      "to": "E12"
     }
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "and removes them",
   "where": {
    "fn": "RemoveRedundantEdges",
    "file": "src/planner/planner_core/include/planner_core/event_dag.hpp"
   },
   "text": "<p>Removed arrows show once as ghosts, then are gone.</p>",
   "dag": {
    "remove_edges": [
     {
      "from": "E2",
      "to": "E3"
     },
     {
      "from": "E2",
      "to": "E7"
     },
     {
      "from": "E4",
      "to": "E1"
     },
     {
      "from": "E10",
      "to": "E12"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "clear": true
    }
   ],
   "check": {
    "name": "agv_assignment output.dag",
    "events": [
     "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 2",
     "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: 1",
     "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: 1",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2134@90 Goal: 2119@90 Lift: none",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2119@90 Goal: 2119@90 Lift: raise",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2087@90 Goal: 2087@90 Lift: lower",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2087@90 Goal: 2135@90 Lift: none",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2135@90 Goal: 2135@90 Lift: raise",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2117@90 Goal: 2117@90 Lift: lower",
     "Task ID: 0 AGV_MOVE Agv ID: 2 Start: 2147@90 Goal: 2150@90 Lift: none",
     "Task ID: 0 AGV_MOVE Agv ID: 2 Start: 2150@90 Goal: 2150@90 Lift: raise",
     "Task ID: 0 AGV_MOVE Agv ID: 2 Start: 2068@0 Goal: 2068@0 Lift: lower"
    ],
    "edges": [
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2134@90 Goal: 2119@90 Lift: none",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2119@90 Goal: 2119@90 Lift: raise"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2119@90 Goal: 2119@90 Lift: raise",
      "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: 1"
     ],
     [
      "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: 1",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2087@90 Goal: 2087@90 Lift: lower"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2087@90 Goal: 2087@90 Lift: lower",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2087@90 Goal: 2135@90 Lift: none"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2087@90 Goal: 2135@90 Lift: none",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2135@90 Goal: 2135@90 Lift: raise"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2135@90 Goal: 2135@90 Lift: raise",
      "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: 1"
     ],
     [
      "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: 1",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2117@90 Goal: 2117@90 Lift: lower"
     ],
     [
      "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: 1",
      "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 2"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 2 Start: 2147@90 Goal: 2150@90 Lift: none",
      "Task ID: 0 AGV_MOVE Agv ID: 2 Start: 2150@90 Goal: 2150@90 Lift: raise"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 2 Start: 2150@90 Goal: 2150@90 Lift: raise",
      "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 2"
     ],
     [
      "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 2",
      "Task ID: 0 AGV_MOVE Agv ID: 2 Start: 2068@0 Goal: 2068@0 Lift: lower"
     ]
    ],
    "ctx.first_event_by_tray": {
     "10": "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: 1",
     "11": "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: 1",
     "13": "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 2"
    }
   }
  },
  {
   "stage": "after",
   "title": "A check that must fail (fixture only)",
   "where": {
    "fn": "Scheduler::Plan",
    "file": "src/planner/scheduler/src/scheduler.cpp"
   },
   "text": "<p>The expected data below is deliberately wrong in one event, one arrow and one table entry.</p>",
   "check": {
    "name": "deliberately wrong",
    "events": [
     "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 1",
     "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: 1",
     "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: 1",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2134@90 Goal: 2119@90 Lift: none",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2119@90 Goal: 2119@90 Lift: raise",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2087@90 Goal: 2087@90 Lift: lower",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2087@90 Goal: 2135@90 Lift: none",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2135@90 Goal: 2135@90 Lift: raise",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2117@90 Goal: 2117@90 Lift: lower",
     "Task ID: 0 AGV_MOVE Agv ID: 2 Start: 2147@90 Goal: 2150@90 Lift: none",
     "Task ID: 0 AGV_MOVE Agv ID: 2 Start: 2150@90 Goal: 2150@90 Lift: raise",
     "Task ID: 0 AGV_MOVE Agv ID: 2 Start: 2068@0 Goal: 2068@0 Lift: lower"
    ],
    "edges": [
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2134@90 Goal: 2119@90 Lift: none",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Start: 2119@90 Goal: 2119@90 Lift: raise"
     ]
    ],
    "ctx.first_event_by_tray": {
     "10": "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: 1",
     "13": "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 1",
     "14": "Task ID: 0 TRAY_MOVE Tray ID: 14 Dest: 2000@0 Agv ID: 1"
    }
   }
  }
 ]
};

// ?fixture&broken: a step with data bugs (unknown node, unknown table, unknown map node, missing arrow).
if (typeof location !== "undefined" && /[?&]broken\b/.test(location.search)) {
  window.EXERCISE.steps.push({
    stage: "nowhere", title: "A step with data bugs (fixture only)",
    dag: { add_nodes: ["E99"], add_edges: [{ from: "E1", to: "E42", by: "Bug", origin: "tray" }], remove_edges: [{ from: "E5", to: "E9" }],
           set_fields: [{ node: "E1", field: "No such field", value: "x" }] },
    tables: [{ table: "ctx.no_such_table", key: "1", value: "E1" }],
    map: { move: [{ agv: 1, to: 9999 }], mark: [{ node: 1234, label: "unknown" }] }
  });
  // the map keys: an off-map box (no longer drawn) and a move to a node that is not on the map
  window.EXERCISE.map.offmap = [{ id: 2068, label: "B2068", type: "Bay" }];
  window.EXERCISE.nodes.E9.move = { token: "agv", id: "1", from: 2117, to: 4242 };
}
