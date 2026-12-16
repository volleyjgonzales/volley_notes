window.EXERCISE = {
 "meta": {
  "title": "Watch the event DAG get built",
  "intro": "<p>One job, <code>MOVE_TRAY</code> tray 13 to bay B2068, followed through <code>Scheduler::Plan()</code>: job expansion creates the tray move, tray assignment adds the moves that clear its path, and AGV assignment adds the drives and lifts around each tray move. Each step shows one call: the node, field or arrow it adds, the data it read and wrote, and the garage as that stage sees it.</p><p>The example is the stage test <code>TrayAssignment.ResolvesManyBlockersThenAssignsAgvs</code>, which records the DAG before and after tray assignment and after AGV assignment. Steps that depend on a search result the recording does not show are marked as inferred.</p>",
  "checked": {
   "sha": "067f83ae5",
   "date": "2026-12-16"
  },
  "test": "TrayAssignment.ResolvesManyBlockersThenAssignsAgvs",
  "legend": {
   "tray": "Tray assignment: a chain of blocker moves, or a round's last move before the root move",
   "agv-chain": "ChainAgvEvent: each AGV's events in order",
   "agv-route": "OrderPickupAfterBlockingTrays: a drive to pickup waits for the first move of a tray on its route"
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
   "title": "Job expansion",
   "note": "From the code: the test builds this stage's event by hand."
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
     "Src",
     "2134@90"
    ],
    [
     "Dst",
     "2119@90"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Discrete Change: a{Agv ID} |Src: {Src} |Dst: {Dst}",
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
     "Lift",
     "Raise"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Discrete Change: a{Agv ID} {Lift} lift"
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
     "Lift",
     "Lower"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Discrete Change: a{Agv ID} {Lift} lift"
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
     "Src",
     "2087@90"
    ],
    [
     "Dst",
     "2135@90"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Discrete Change: a{Agv ID} |Src: {Src} |Dst: {Dst}",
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
     "Lift",
     "Raise"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Discrete Change: a{Agv ID} {Lift} lift"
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
     "Lift",
     "Lower"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Discrete Change: a{Agv ID} {Lift} lift"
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
     "Src",
     "2147@90"
    ],
    [
     "Dst",
     "2150@90"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Discrete Change: a{Agv ID} |Src: {Src} |Dst: {Dst}",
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
     "Lift",
     "Raise"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Discrete Change: a{Agv ID} {Lift} lift"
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
     "Lift",
     "Lower"
    ]
   ],
   "to_string": "Task ID: {Task ID} AGV_MOVE Agv ID: {Agv ID} Discrete Change: a{Agv ID} {Lift} lift"
  }
 },
 "tables": [
  {
   "id": "ctx.first_event_by_tray",
   "scope": "PlanContext",
   "note": "Each tray's first event. Tray assignment's StoreAssignedPlan puts its plan's table here; AGV assignment reads a copy of it in its AssignedPlan, and its StoreAssignedPlan puts that copy here."
  },
  {
   "id": "ctx.last_event_by_entity",
   "scope": "PlanContext",
   "note": "Each tray, AGV, bay or charger's last event; the next event of the same entity is ordered after it. Each stage's StoreAssignedPlan points it at that stage's copies."
  },
  {
   "id": "state.last_event_by_tray",
   "scope": "tray assignment",
   "note": "Each tray's last move in this stage; ChainTrayEvent orders the tray's next move after it."
  },
  {
   "id": "state.occupancy_history",
   "scope": "tray assignment",
   "note": "Which move occupied which poses. AddOccupant also marks every pose that would collide; the rows list the poses passed in."
  },
  {
   "id": "tray.state.plan.first_event_by_tray",
   "label": "state.plan.first_event_by_tray",
   "scope": "tray assignment",
   "note": "The AssignedPlan's first_event_by_tray: ChainTrayEvent records each tray's first move of this stage here, and StoreAssignedPlan moves it into the context."
  },
  {
   "id": "state.plan.first_event_by_tray",
   "scope": "AGV assignment",
   "note": "The AssignedPlan's copy of first_event_by_tray: it names the copied tray moves. OrderPickupAfterBlockingTrays reads it."
  },
  {
   "id": "state.last_event_by_agv",
   "scope": "AGV assignment",
   "note": "Each AGV's last event; ChainAgvEvent orders the AGV's next event after it."
  },
  {
   "id": "state.last_occupying_agv_by_node",
   "scope": "AGV assignment",
   "note": "The last AGV to arrive at each node; another AGV arriving there waits for that AGV's last event."
  },
  {
   "id": "state.last_pickup_move_by_agv",
   "scope": "AGV assignment",
   "note": "Each AGV's last drive to a pickup; mirrored onto AGVs that the AGV order DAG puts after it."
  },
  {
   "id": "state.pending_events",
   "scope": "AGV assignment",
   "note": "The roots of the second copy of the DAG, which the rounds consume."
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
   "title": "Plan() checks the request and creates the PlanContext",
   "where": {
    "fn": "Scheduler::Plan",
    "file": "src/planner/scheduler/src/scheduler.cpp"
   },
   "text": "<p><code>Plan()</code> checks the base state against the layout and disables the AGVs, nodes, bays and chargers that committed actions use (here none: no committed actions). It then creates the <code>PlanContext</code> that job expansion starts from, <code>expansion_ctx</code>: the initial state, an empty <code>event_dag</code> and empty side tables, and builds the keep-out masks. The map shows that initial state. It never changes; every stage below copies it and works on the copy.</p>",
   "code": "  const auto validated_state = ValidateBaseState(request_data.base_state, *layout_);\n  // ...\n  const auto& committed_actions = request_data.base_schedule.nodes;\n  auto initial_state = ExcludeCommittedResources(validated_state.value(), committed_actions);\n  // ...\n  auto expansion_ctx = std::make_unique<PlanContext>(request_data.id, std::move(initial_state), now);\n  // ...\n  expansion_ctx->keep_out_masks =\n      motion_planner::BuildKeepOutMasks(expansion_ctx->initial_state, collision_table_);",
   "reads": [
    [
     "base state",
     "a1 2134@90, a2 2147@90; trays 6, 7, 9, 10, 11, 12, 13, 14 (empty) on P2118, P2148, P2133, P2119, P2135, P2134, P2150, P2149; B2068 ready to retrieve"
    ],
    [
     "committed actions",
     "none"
    ],
    [
     "pending jobs",
     "one: MOVE_TRAY tray 13 to 2068@0"
    ]
   ],
   "writes": [
    [
     "ctx.initial_state",
     "the base state, nothing reserved"
    ],
    [
     "ctx.event_dag",
     "empty"
    ],
    [
     "side tables",
     "empty"
    ],
    [
     "ctx.keep_out_masks",
     "one mask per collision id"
    ]
   ],
   "map": {
    "reset": true
   }
  },
  {
   "stage": "request",
   "title": "Plan() hands the job to ExpandJob, which expands a copy of the context",
   "where": {
    "fn": "Scheduler::Plan",
    "file": "src/planner/scheduler/src/scheduler.cpp"
   },
   "text": "<p>For each pending job, <code>Plan()</code> calls <code>task_planning::ExpandJob</code> with the current context. <code>ExpandJob</code> takes it as const, expands the job into a copy and returns the copy. If expansion fails, it returns no context: the job is reported as failed and <code>Plan()</code> keeps the context it had, so a failed job leaves no event behind. The copy shares the event objects with the original. This request has one job.</p>",
   "code": "  for(const interfaces::msg::SchedulerJob& job : request_data.pending_jobs) {\n    if(auto expanded_ctx_or = task_planning::ExpandJob(\n           services_, *expansion_ctx, job, target_insert_ready_bay_fraction_, logger_)) {\n    // ...\n    else {\n      const auto& [message, is_retryable] = expanded_ctx_or.error();\n      response.scheduled_jobs.push_back(MakeFailedJob(job, message, is_retryable, logger_));",
   "reads": [
    [
     "job",
     "MOVE_TRAY, tray_id 13, destination 2068@0, allow_reciprocal false"
    ]
   ],
   "writes": [
    [
     "call",
     "task_planning::ExpandJob(services_, *expansion_ctx, job, …)"
    ]
   ]
  },
  {
   "stage": "expansion",
   "title": "ExpandJob copies the context; ExpandJobInto picks the method for MOVE_TRAY",
   "where": {
    "fn": "task_planning::ExpandJob → ExpandJobInto",
    "file": "src/planner/scheduler/src/task_planning/job_expansion/job_expansion.cpp"
   },
   "text": "<p><code>ExpandJob</code> copies the context into <code>expanded_ctx</code> and calls the file-local <code>ExpandJobInto</code> on the copy; the steps of this stage write to that copy. The job index is the number of jobs already scheduled: 0. A <code>MOVE_TRAY</code> job, like <code>REPARK_TRAY</code>, becomes a <code>TrayMoveRequest</code> for <code>ExpandReparkTrayJob</code>.</p><p><em>The test builds this stage's one event by hand, so the job-expansion steps come from reading the code, not from the recording. Their result is compared with the recording at the end of the stage.</em></p>",
   "code": "  const auto job_index = ctx.scheduled_jobs.size();\n  switch(job.type) {\n  // ...\n  case interfaces::msg::SchedulerJob::TYPE_REPARK_TRAY:\n  case interfaces::msg::SchedulerJob::TYPE_MOVE_TRAY: {\n    const TrayMoveRequest request {\n        .tray_id = job.tray_id,\n        .dest = job.destination,\n        .is_reciprocal_heading_allowed = job.allow_reciprocal,\n    };\n    return ExpandReparkTrayJob(services, ctx, request, job_index);",
   "reads": [
    [
     "ctx.scheduled_jobs.size()",
     "0"
    ],
    [
     "job.type",
     "MOVE_TRAY"
    ]
   ],
   "writes": [
    [
     "expanded_ctx",
     "copy of the context (no events)"
    ],
    [
     "request",
     "{tray_id 13, dest 2068@0, is_reciprocal_heading_allowed false}"
    ],
    [
     "call",
     "ExpandReparkTrayJob(services, ctx, request, 0)"
    ]
   ],
   "map": {
    "reset": true
   }
  },
  {
   "stage": "expansion",
   "title": "ExpandReparkTrayJob checks tray 13 in the planned state",
   "where": {
    "fn": "ExpandReparkTrayJob",
    "file": "src/planner/scheduler/src/task_planning/job_expansion/job_expansion.cpp"
   },
   "text": "<p>The method rebuilds its <code>working_state</code>: the initial state with every event planned so far applied. No event exists yet, so it equals the initial state. Tray 13 is in it, at P2150, and is not disabled. P2150 is not an EV charger, so no charging stop is needed before the move.</p>",
   "code": "  auto working_state_or = ComputeStateAfterPlannedEvents(ctx);\n    // ...\n    tray_opt = working_state.GetTray(*tray_id);\n    // ...\n    if(tray_opt->disabled) {\n    // ...\n    if(const auto ev_charger_opt = working_state.GetVecs(tray_opt->pose.node_id)) {",
   "reads": [
    [
     "planned events",
     "none"
    ],
    [
     "tray 13",
     "2150@90, enabled, empty"
    ],
    [
     "EV charger at 2150",
     "none"
    ]
   ],
   "writes": [
    [
     "working_state",
     "= initial state"
    ]
   ]
  },
  {
   "stage": "expansion",
   "title": "The destination is used as given",
   "where": {
    "fn": "ExpandReparkTrayJob",
    "file": "src/planner/scheduler/src/task_planning/job_expansion/job_expansion.cpp"
   },
   "text": "<p><code>allow_reciprocal</code> is false, so <code>ResolveTrayParkingPose</code> is not called and the destination stays 2068@0. The tray is not there already (it stands on 2150@90), so the job is not a no-op. The destination is then checked by <code>CheckReparkDestination</code>.</p>",
   "code": "  if(dest) {\n    if(tray_opt) {\n      if(request.is_reciprocal_heading_allowed) {\n      // ...\n      if(tray_opt->pose == *dest) {\n        return {};\n      }\n    }\n    if(const auto usable = CheckReparkDestination(services, ctx, working_state, tray_opt, *dest); !usable) {",
   "reads": [
    [
     "request.is_reciprocal_heading_allowed",
     "false"
    ],
    [
     "dest",
     "2068@0"
    ],
    [
     "tray 13 pose",
     "2150@90"
    ]
   ],
   "writes": [
    [
     "dest",
     "2068@0 (unchanged)"
    ]
   ]
  },
  {
   "stage": "expansion",
   "title": "CheckReparkDestination accepts B2068 @ 0°",
   "where": {
    "fn": "CheckReparkDestination",
    "file": "src/planner/scheduler/src/task_planning/job_expansion/job_expansion.cpp"
   },
   "text": "<p>Four checks, all passed: B2068 is not an EV charger; the pose 2068@0 is a vertex of the motion graph; the keep-out mask for tray 13's collision id allows that vertex; and the bay is not disabled. A failure here would fail the job: <code>ExpandJob</code> would return no context, and <code>Plan()</code> would keep the one it had.</p>",
   "code": "  const auto dest_vertex_opt = services.motion_graph.GetVertexFromPose(dest);\n  // ...\n  const auto keep_out_mask_or = ctx.FindKeepOutMask(collision_id);\n  // ...\n  const auto& keep_out_mask = keep_out_mask_or->get();\n  if(!keep_out_mask.IsEnabled(*dest_vertex_opt)) {\n  // ...\n  if(const auto bay_opt = working_state.GetBay(dest.node_id); bay_opt && bay_opt->disabled) {",
   "reads": [
    [
     "EV charger at 2068",
     "none"
    ],
    [
     "vertex 2068@0",
     "exists"
    ],
    [
     "keep-out mask (tray 13's collision id)",
     "2068@0 enabled"
    ],
    [
     "B2068",
     "ready to retrieve, enabled"
    ]
   ],
   "writes": [
    [
     "result",
     "usable"
    ]
   ]
  },
  {
   "stage": "expansion",
   "title": "MakeTrayMove creates E1 and AddChainedEvent adds it",
   "where": {
    "fn": "ExpandReparkTrayJob",
    "file": "src/planner/scheduler/src/task_planning/job_expansion/job_expansion.cpp"
   },
   "text": "<p><code>MakeTrayMove(0, 13, 2068@0)</code> creates E1, a <code>TRAY_MOVE</code> with job index 0, tray 13 and destination 2068@0. No AGV is chosen yet: <code>Agv ID</code> is Unassigned until AGV assignment. <code>AddChainedEvent</code> first calls <code>event_dag.AddEvent(E1)</code>: E1 is the first node of the DAG. The ordering calls below come next. The job names a tray, so E1 is not a fill move (a destination without a tray), and the fill-move orderings are skipped.</p>",
   "code": "  const auto tray_move = MakeTrayMove(job_index, tray_id, dest);\n  ctx.AddChainedEvent(tray_move);\n  if(dest) {\n    OrderAfterBayAndChargerEvents(ctx, working_state, *dest, tray_move);\n  }\n  const bool is_fill_move = !tray_id && dest;\n  // ...\n  if(is_fill_move && ctx.parallel_fill_job_indices.contains(job_index)) {\n  // ...\n  else {\n    ctx.OrderAfterJobLeafEvents(tray_move);\n  }",
   "reads": [
    [
     "job_index",
     "0"
    ],
    [
     "tray_id",
     "13"
    ],
    [
     "dest",
     "2068@0"
    ],
    [
     "is_fill_move",
     "false (tray 13 given)"
    ]
   ],
   "writes": [
    [
     "ctx.event_dag",
     "+ E1"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E1"
    ]
   }
  },
  {
   "stage": "expansion",
   "title": "E1 becomes tray 13's last event; no arrow",
   "where": {
    "fn": "PlanContext::ChainAfterLastEntityEvent",
    "file": "src/planner/scheduler/include/scheduler/plan_context.hpp"
   },
   "text": "<p>A tray move with a tray has an entity: tray 13. <code>ChainAfterLastEntityEvent</code> looks up the entity's last event in <code>last_event_by_entity</code>. There is none, so no arrow is added. The entry is set to E1, so a later job that moves tray 13 again would be ordered after E1.</p>",
   "code": "    auto& last_event = last_event_by_entity[entity];\n    if(last_event != nullptr) {\n      event_dag.AddDependency(last_event, event);\n    }\n    last_event = event;",
   "reads": [
    [
     "E1 entity",
     "tray 13"
    ],
    [
     "ctx.last_event_by_entity[t13]",
     "none"
    ]
   ],
   "writes": [
    [
     "ctx.last_event_by_entity[t13]",
     "E1"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   },
   "tables": [
    {
     "table": "ctx.last_event_by_entity",
     "key": "t13",
     "value": "E1"
    }
   ]
  },
  {
   "stage": "expansion",
   "title": "OrderAfterBayAndChargerEvents finds no earlier bay event",
   "where": {
    "fn": "OrderAfterBayAndChargerEvents",
    "file": "src/planner/scheduler/src/task_planning/job_expansion/job_expansion.cpp"
   },
   "text": "<p>The destination node 2068 is a bay, so the function looks for B2068's last event in <code>last_event_by_entity</code>. No job has used the bay in this plan, so there is none and no arrow is added. 2068 is not an EV charger, so the second check finds nothing either.</p>",
   "code": "  if(const auto bay_opt = working_state.GetBay(dest.node_id)) {\n    if(const auto it = last_event_by_entity.find(BayId(bay_opt->id)); it != last_event_by_entity.end()) {\n      ctx.event_dag.AddDependency(it->second, tray_move);\n    }\n  }\n  if(const auto ev_charger_opt = working_state.GetVecs(dest.node_id)) {",
   "reads": [
    [
     "bay at 2068",
     "B2068"
    ],
    [
     "ctx.last_event_by_entity[b2068]",
     "none"
    ],
    [
     "EV charger at 2068",
     "none"
    ]
   ],
   "writes": [
    [
     "arrows",
     "none"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   }
  },
  {
   "stage": "expansion",
   "title": "OrderAfterJobLeafEvents: E1 is the only leaf",
   "where": {
    "fn": "PlanContext::OrderAfterJobLeafEvents",
    "file": "src/planner/scheduler/include/scheduler/plan_context.hpp"
   },
   "text": "<p>E1 is not a fill move, so <code>OrderAfterJobLeafEvents</code> runs. Every leaf of the DAG that belongs to the same job would get an arrow to E1, so a job's events run in the order the job method created them. The only leaf is E1 itself, which is skipped. No arrow.</p>",
   "code": "    for(const auto& leaf : event_dag.GetLeafEvents()) {\n      if(leaf != event && leaf->GetJobIndex() == event->GetJobIndex()) {\n        event_dag.AddDependency(leaf, event);",
   "reads": [
    [
     "leaf events",
     "E1"
    ]
   ],
   "writes": [
    [
     "arrows",
     "none"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   }
  },
  {
   "stage": "expansion",
   "title": "Back in Plan(): the copy is adopted and the job scheduled; the DAG is the tray stage's input",
   "where": {
    "fn": "Scheduler::Plan",
    "file": "src/planner/scheduler/src/scheduler.cpp"
   },
   "text": "<p>Expansion succeeded, so <code>Plan()</code> adopts the returned copy as its context and <code>AddScheduledJob</code> records the job. After the loop the context becomes the shared <code>ctx</code> of the stages, and <code>Plan()</code> calls <code>task_planning::tray_assignment::AssignTrays</code>. The DAG, one event and no arrow, equals the tray stage's recorded <code>input.dag</code>.</p><p><em>Not part of this example:</em> a <code>RETRIEVE</code> job expands to the same kind of tray move, into the bay, and then adds a <code>BayTransition</code> with <code>PROCESS_RETRIEVE</code>, chained after the bay's last event and after the job's tray move.</p>",
   "code": "    if(auto expanded_ctx_or = task_planning::ExpandJob(\n           services_, *expansion_ctx, job, target_insert_ready_bay_fraction_, logger_)) {\n      expansion_ctx = std::move(expanded_ctx_or).value();\n      // ...\n      expansion_ctx->AddScheduledJob(job);\n  // ...\n  const PlanContextSPtr ctx = std::move(expansion_ctx);\n  // ...\n  if(ctx->scheduled_jobs.empty()) {\n  // ...\n  auto tray_assignment_or = task_planning::tray_assignment::AssignTrays(\n      services_, task_planning::tray_assignment::MakeInput(*ctx), logger_);",
   "reads": [
    [
     "expansion",
     "succeeded"
    ]
   ],
   "writes": [
    [
     "expansion_ctx",
     "the expanded copy (E1)"
    ],
    [
     "ctx.scheduled_jobs",
     "[job 0: MOVE_TRAY tray 13]"
    ],
    [
     "ctx",
     "shared pointer to that context"
    ]
   ],
   "check": {
    "name": "tray_assignment input.dag",
    "events": [
     "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: Unassigned"
    ],
    "edges": [],
    "ctx.first_event_by_tray": {}
   }
  },
  {
   "stage": "trays",
   "title": "AssignTrays gets a read-only input and starts from the initial state",
   "where": {
    "fn": "task_planning::tray_assignment::AssignTrays",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p><code>Plan()</code> passes <code>MakeInput(*ctx)</code>: const references to what the stage reads, among them the initial state, the DAG, <code>first_event_by_tray</code>, the AGV evictions and <code>last_event_by_entity</code>. The stage cannot change the context; it returns an <code>AssignedPlan</code>. Its state, local to this file, is built first: the plan, from <code>CopyInputPlan</code> (next step), a <code>working_state</code> copied from the initial state, an empty <code>last_event_by_tray</code> and an empty <code>occupancy_history</code>. Then it takes the events of the plan's copied DAG in topological order, [E1], and counts the AGV moves per AGV (none here).</p>",
   "code": "  TrayAssignmentState state {\n      .plan = CopyInputPlan(input),\n      .working_state = input.initial_state,\n      .occupancy_history = {services.collision_table, services.motion_graph},\n  };\n\n  const auto events = state.plan.event_dag.GetEventsInTopologicalOrder();\n  // ...\n  for(const auto& event : events.value()) {\n    if(event->GetType() == ScheduleEventType::AGV_MOVE) {\n      ++state.pending_move_count_by_agv[dynamic_cast<const AgvMove&>(*event).GetAgvId()];",
   "reads": [
    [
     "input",
     "const references into ctx"
    ],
    [
     "events in topological order",
     "[E1]"
    ],
    [
     "AGV moves",
     "none"
    ]
   ],
   "writes": [
    [
     "state.plan",
     "CopyInputPlan(input)"
    ],
    [
     "state.working_state",
     "= initial state"
    ],
    [
     "state.last_event_by_tray",
     "empty"
    ],
    [
     "state.occupancy_history",
     "empty"
    ]
   ],
   "map": {
    "reset": true
   }
  },
  {
   "stage": "trays",
   "title": "CopyInputPlan: the stage extends a copy of the DAG, with a clone of the tray move",
   "where": {
    "fn": "CopyInputPlan",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>The plan gets a copy of the DAG in which each tray move, here E1, is replaced by a clone, recorded in <code>cloned_event_by_input_event</code>. <code>first_event_by_tray</code> (empty), the AGV evictions (none) and <code>last_event_by_entity</code> are copied with each event resolved to its clone: tray 13's last event is E1's clone. From here on the card E1 stands for the clone, and every event and arrow of this stage goes into the plan's DAG. The context keeps the original E1, unchanged, until <code>StoreAssignedPlan</code>.</p>",
   "code": "  AssignedPlan plan {.event_dag = input.event_dag};\n  // ...\n    const auto* tray_move = dynamic_cast<const TrayMove*>(event.get());\n    // ...\n    ScheduleEventSPtr clone = std::make_shared<TrayMove>(*tray_move);\n    plan.event_dag.Replace(event, clone);\n    plan.cloned_event_by_input_event.emplace(event, std::move(clone));\n  // ...\n  for(const auto& [entity, event] : input.last_event_by_entity) {\n    plan.last_event_by_entity.emplace(entity, plan.ResolveEvent(event));\n  }",
   "reads": [
    [
     "ctx.event_dag",
     "E1, no arrow"
    ],
    [
     "ctx.first_event_by_tray",
     "empty"
    ],
    [
     "ctx.agv_evictions",
     "none"
    ],
    [
     "ctx.last_event_by_entity",
     "t13: E1"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "a copy: E1's clone, no arrow"
    ],
    [
     "state.plan.cloned_event_by_input_event",
     "E1 to its clone"
    ],
    [
     "state.plan.last_event_by_entity",
     "t13: E1's clone"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   }
  },
  {
   "stage": "trays",
   "title": "E1 has a tray and a destination: the root-move branch",
   "where": {
    "fn": "task_planning::tray_assignment::AssignTrays",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>E1 is a <code>TRAY_MOVE</code>. Its tray is set, so <code>ChooseEmptyTray</code> is not needed; its destination is set, so <code>AssignDestinationAndUnblockingMoves</code> is not needed either. E1 is a <b>root move</b>: a tray going to a given pose, whose path may have to be cleared first. <code>PlanRootMove</code> plans that path.</p>",
   "code": "    case ScheduleEventType::TRAY_MOVE:\n      break;\n    // ...\n    const auto move = std::dynamic_pointer_cast<TrayMove>(event);\n    // ...\n    if(!move->GetTrayId().has_value()) {\n    // ...\n    if(!move->GetDestination().has_value()) {\n    // ...\n    const uint16_t tray_id = move->GetTrayId().value();\n    const auto root_tray_path_or =\n        PlanRootMove(services, state.working_state, tray_id, move->GetDestination().value());",
   "reads": [
    [
     "E1 Tray ID",
     "13"
    ],
    [
     "E1 Dest",
     "2068@0"
    ]
   ],
   "writes": [
    [
     "call",
     "PlanRootMove(tray 13, 2068@0)"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   }
  },
  {
   "stage": "trays",
   "title": "PlanRootMove keeps the destination heading",
   "where": {
    "fn": "PlanRootMove",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/root_path.cpp"
   },
   "text": "<p>No tray is held in a bay, so no tray is immobile: the traversability mask lets tray 13 pass through every other tray (each one in the way only adds a cost) and ignores the AGVs. The pose 2068@0 is a vertex and the mask allows it, so <code>ResolveDestinationHeading</code> keeps it; the heading would be reversed only if the pose were missing from the graph.</p>",
   "code": "  const auto trays_held_in_bays = CollectTraysHeldInBaysExcept(state, tray_id);\n  const auto traversability_mask = BuildImmobileTrayMask(\n      services, CollisionEntityIdFromTrayState(tray, state, services.layout), state, trays_held_in_bays);\n  const auto destination_or =\n      ResolveDestinationHeading(services, traversability_mask, tray_id, requested_destination);\n  // ...\n  auto root_path_or = FindRootTrayPath(services, state, traversability_mask, tray, destination_or.value());",
   "reads": [
    [
     "trays held in bays",
     "none"
    ],
    [
     "vertex 2068@0",
     "exists, enabled in the mask"
    ]
   ],
   "writes": [
    [
     "destination",
     "2068@0"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   }
  },
  {
   "stage": "trays",
   "title": "FindRootTrayPath: the root path and its blockers, 11 then 10",
   "where": {
    "fn": "FindRootTrayPath",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/root_path.cpp"
   },
   "text": "<p>The search returns tray 13's path as steps, the first being the start pose 2150@90. Each step carries the trays in the way so far: 2135@90 adds tray 11, 2119@90 adds tray 10. The path's blockers, in path order, are [11, 10]. Every step's vertex becomes an illegal pose for parking. Back in <code>AssignTrays</code>, <code>SetDestination(2068@0)</code> leaves E1 as it was.</p>",
   "code": "  auto path_opt = motion_planner::tray_path_search::FindPath({.state = state,\n  // ...\n  std::set<uint16_t> blocking_tray_set;\n  for(const auto& step : root_path.steps) {\n    root_path.illegal_poses[step.vertex] = collision_id;\n    for(const auto blocking_tray_id : step.blocking_trays_so_far) {\n      if(blocking_tray_set.insert(blocking_tray_id).second) {\n        root_path.blocking_trays.push_back(blocking_tray_id);",
   "reads": [
    [
     "path search",
     "tray 13 from 2150@90 to 2068@0, other trays movable at a cost"
    ]
   ],
   "writes": [
    [
     "root path",
     "2150@90, 2135@90, 2119@90, 2103@90, 2102@90, 2086@90, ... 2068@0"
    ],
    [
     "blocking_trays",
     "[11, 10]"
    ],
    [
     "illegal_poses",
     "every vertex of the root path"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   },
   "map": {
    "path": [
     2150,
     2135,
     2119,
     2103,
     2102,
     2086,
     2068
    ],
    "mark": [
     {
      "node": 2135,
      "label": "blocker t11"
     },
     {
      "node": 2119,
      "label": "blocker t10"
     }
    ]
   },
   "inferred": "The path after W2103 is inferred: it must run through W2102 into P2086, the only way P2086 becomes illegal for tray 11 (see the search for tray 11 below); its route from P2086 to B2068 is not recorded and stays unknown."
  },
  {
   "stage": "trays",
   "title": "PlanRootPathClearing asks for a parking plan for tray 11",
   "where": {
    "fn": "PlanRootPathClearing",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/root_path.cpp"
   },
   "text": "<p>The clearing loop takes the first blocker, tray 11, and calls <code>FindTrayParkingPlan</code> on its own copy of the state. Tray 13 is immobile, so no plan may move it, and every root path pose is illegal, so tray 11 cannot park in its way. Inside, the poses of the two parked AGVs, 2134@90 and 2147@90, are added to the illegal poses.</p>",
   "code": "  while(!blocking_trays.empty()) {\n    const auto blocking_tray_id = blocking_trays.front();\n      // ...\n      auto plan_or = FindTrayParkingPlan(services, working_state,\n          {.tray_id = blocking_tray_id,\n              .immobile_trays = {tray_id},\n              .illegal_poses = std::move(illegal_poses)});\n      // ...\n      std::ranges::move(plan.tray_moves, std::back_inserter(round));\n      return plan.destination;",
   "reads": [
    [
     "blocking_trays",
     "[11, 10]"
    ],
    [
     "immobile trays",
     "{13}"
    ],
    [
     "illegal poses",
     "the root path; a1 at 2134@90; a2 at 2147@90"
    ]
   ],
   "writes": [
    [
     "call",
     "FindTrayParkingPlan(tray 11)"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   },
   "map": {
    "mark": [
     {
      "node": 2135,
      "label": "next blocker"
     }
    ]
   }
  },
  {
   "stage": "trays",
   "title": "Tray 11's first search ends behind tray 10, and tray 10 takes that stall",
   "where": {
    "fn": "FindTrayParkingPlan",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/blocking_trays.cpp"
   },
   "text": "<p>The search for open space (an empty stall that overlaps no illegal pose) lets tray 11 pass through other trays at a cost per tray. Its cheapest stall, P2087, lies behind tray 10, so tray 10 must move first. <code>FindBlockingTrayResolution</code> searches for tray 10 with tray 11's path made illegal, all but its end. Tray 10 reaches that end, P2087, with nothing in its way, along 2119, 2103, 2087. The move is applied to the search's own copy of the state and kept.</p>",
   "code": "    const auto search_result_opt =\n        FindDestinationForRootTray(services, working_state, resolve_request, collision_id);\n    // ...\n    for(const auto& blocking_tray_id : target.blocking_trays_so_far) {\n      resolution_opt = FindBlockingTrayResolution(services, working_state, resolve_request, blocking_tray_id,\n          search_result.blocking_tray_illegal_poses);\n    // ...\n    if(const auto applied = ApplyTrayMove(working_state, blocker_move); !applied) {\n    // ...\n    required_moves.push_back(std::move(blocker_move));",
   "reads": [
    [
     "tray 11",
     "2135@90"
    ],
    [
     "immobile trays",
     "{13}"
    ],
    [
     "illegal poses",
     "the root path; a1 at 2134@90; a2 at 2147@90"
    ]
   ],
   "writes": [
    [
     "first search",
     "P2087@90, behind tray 10"
    ],
    [
     "illegal poses for tray 10",
     "those, plus 2135@90, 2119@90, 2103@90"
    ],
    [
     "required_moves",
     "[tray 10 to 2087@90, occupied poses 2119@90, 2103@90, 2087@90]"
    ]
   ],
   "map": {
    "mark": [
     {
      "node": 2087,
      "label": "t11's first pick; t10 goes here"
     },
     {
      "node": 2119,
      "label": "blocker t10"
     }
    ]
   },
   "inferred": "Tray 10's destination P2087 is recorded. That tray 11's first search ended at P2087, and tray 10's path 2119, 2103, 2087, are inferred from the layout and the edge costs: P2087 is the cheapest stall behind one tray."
  },
  {
   "stage": "trays",
   "title": "The second search gives tray 11 P2117: P2087 is taken, P2086 is on the root path",
   "where": {
    "fn": "FindTrayParkingPlan",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/blocking_trays.cpp"
   },
   "text": "<p>The loop searches again for tray 11, now with tray 10 on P2087. The search takes the stall with the shortest drive. P2087 is taken. P2086 would be next, but the root path runs through it, so it overlaps an illegal pose. Then comes P2117, along 2119, 2103, 2102, 2101, with no tray in the way. The plan is that destination, the route the search found and the required moves, [tray 10 to 2087@90]. Clearing the root path does not use the route.</p>",
   "code": "    const auto search_result_opt =\n        FindDestinationForRootTray(services, working_state, resolve_request, collision_id);\n    // ...\n    if(target.blocking_trays_so_far.empty()) {\n      // A waypoint stash is reparked by a later plan; a repark here would run before this move.\n      return TrayParkingPlan {\n          .destination = services.motion_graph.GetPoseFromVertex(target.vertex).value(),\n          .route = search_result.route,\n          .tray_moves = std::move(required_moves),\n      };",
   "reads": [
    [
     "tray 10",
     "2087@90 in the search's copy of the state"
    ],
    [
     "P2086",
     "on the root path: illegal"
    ]
   ],
   "writes": [
    [
     "plan.destination",
     "2117@90"
    ],
    [
     "plan.route",
     "tray 11's search path, ending at 2117@90"
    ],
    [
     "plan.tray_moves",
     "[tray 10 to 2087@90]"
    ]
   ],
   "map": {
    "mark": [
     {
      "node": 2086,
      "label": "root path: illegal"
     },
     {
      "node": 2117,
      "label": "t11 goes here"
     }
    ]
   },
   "inferred": "P2117 is recorded; why it wins is inferred from the layout and the default edge costs. With P2086 illegal, P2117 (about 48.7 s) is just cheaper than P2085 (about 49.3 s); other free stalls are further or behind trays."
  },
  {
   "stage": "trays",
   "title": "One round: [tray 10, tray 11]; the root path is clear",
   "where": {
    "fn": "PlanRootPathClearing",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/root_path.cpp"
   },
   "text": "<p>The round is the plan's moves followed by the blocker's own move. Tray 11's move is given <b>every root path pose</b> as its occupied poses, so the root move will wait for it. Both moves are applied to the clearing's copy; <code>CollectTraysBlockingPath</code> then finds no tray on the root path, so the loop ends after one round, and the root tray never had to advance: <code>advanced_step_count</code> is 0.</p>",
   "code": "    std::vector<interfaces::msg::GaragePose> root_path_poses;\n    for(const auto& [vertex, _] : root_path_illegal_poses) {\n      root_path_poses.push_back(services.motion_graph.GetPoseFromVertex(vertex).value());\n    }\n    round.push_back({.tray_id = blocking_tray_id, .destination = dest, .occupied_poses = root_path_poses});\n    // ...\n    clearing.rounds.push_back(std::move(round));\n    // ...\n    blocking_trays = CollectTraysBlockingPath(\n        services, working_state, root_path.tray, std::span(root_tray_it, root_path.steps.end()));",
   "reads": [
    [
     "plan for tray 11",
     "dest 2117@90, moves [tray 10 to 2087@90]"
    ]
   ],
   "writes": [
    [
     "rounds",
     "[[tray 10 to 2087@90, tray 11 to 2117@90]]"
    ],
    [
     "advanced_step_count",
     "0"
    ],
    [
     "blocking_trays",
     "[] (loop ends)"
    ]
   ]
  },
  {
   "stage": "trays",
   "title": "EmitMoveChain, move 1: E2, tray 10 to 2087@90",
   "where": {
    "fn": "TrayDagWriter::EmitMoveChain",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>Back in <code>AssignTrays</code>, the round goes to <code>EmitMoveChain</code>. For tray 10 it creates E2 with <code>MakeTrayMove(0, 10, 2087@90)</code>, reads the source pose 2119@90, applies E2 to the stage's <code>working_state</code> (tray 10 now stands on P2087) and adds E2 to the plan's DAG. There are no predecessors and no earlier move in this chain, so no arrow.</p>",
   "code": "    std::shared_ptr<TrayMove> last_move;\n    for(const auto& planned_move : moves) {\n      const auto tray_move = MakeTrayMove(job_index, planned_move.tray_id, planned_move.destination);\n      const auto source_pose = state.working_state.GetTray(planned_move.tray_id).value().pose;\n      if(const auto applied = ApplyToWorkingState(*tray_move, state.working_state); !applied) {\n      // ...\n      state.plan.event_dag.AddEvent(tray_move);\n      for(const auto& predecessor : predecessors) {\n        state.plan.event_dag.AddDependency(predecessor, tray_move);\n      }",
   "reads": [
    [
     "planned move",
     "tray 10 to 2087@90"
    ],
    [
     "tray 10 pose",
     "2119@90"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E2"
    ],
    [
     "working_state",
     "tray 10 at 2087@90"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E2"
    ]
   },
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
   "title": "ChainTrayEvent: E2 is tray 10's first event",
   "where": {
    "fn": "ChainTrayEvent",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>Tray 10 has no earlier event in <code>last_event_by_tray</code>, so no arrow, and E2 is recorded as its first event in the plan's <code>first_event_by_tray</code>. <code>StoreAssignedPlan</code> moves that table into the context, where AGV assignment reads it. E2 also becomes tray 10's last event in this stage.</p>",
   "code": "  if(const auto it = state.last_event_by_tray.find(tray_id); it != state.last_event_by_tray.end()) {\n    state.plan.event_dag.AddDependency(it->second, event);\n  }\n  else {\n    state.plan.first_event_by_tray[tray_id] = event;\n  }\n  state.last_event_by_tray[tray_id] = event;",
   "reads": [
    [
     "state.last_event_by_tray[10]",
     "none"
    ]
   ],
   "writes": [
    [
     "state.plan.first_event_by_tray[10]",
     "E2"
    ],
    [
     "state.last_event_by_tray[10]",
     "E2"
    ]
   ],
   "dag": {
    "focus": [
     "E2"
    ]
   },
   "tables": [
    {
     "table": "tray.state.plan.first_event_by_tray",
     "key": "10",
     "value": "E2"
    },
    {
     "table": "state.last_event_by_tray",
     "key": "10",
     "value": "E2"
    }
   ]
  },
  {
   "stage": "trays",
   "title": "E2 is registered on its path and its source",
   "where": {
    "fn": "TrayDagWriter::EmitMoveChain",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>For each pose tray 10's move occupies, <code>OrderAfterPriorOccupants</code> asks the history who was there before. No other move is in the history, so nothing is ordered, and E2 is registered on the pose. At the destination the only occupant is E2 itself, which is skipped. Last, the source 2119@90 is registered with the collision id of any tray, so any later tray move through it waits for E2.</p>",
   "code": "      for(const auto& pose : planned_move.occupied_poses) {\n        if(const auto ordered = OrderAfterPriorOccupants(pose, collision_id, tray_move); !ordered) {\n        // ...\n        if(const auto registered = state.occupancy_history.AddOccupant(pose, collision_id, tray_move, true);\n      // ...\n      if(kind == ChainKind::ROOT_PATH_CLEARING) {\n        if(const auto ordered = OrderAfterPriorOccupants(planned_move.destination, collision_id, tray_move);\n      // ...\n      const auto source_collision_id =\n          kind == ChainKind::ROOT_PATH_CLEARING ? common::EnumInteger(CollisionEntityId::TRAY) : collision_id;\n      if(const auto registered =\n              state.occupancy_history.AddOccupant(source_pose, source_collision_id, tray_move, true);",
   "reads": [
    [
     "occupied poses",
     "2119@90, 2103@90, 2087@90"
    ],
    [
     "state.occupancy_history",
     "empty"
    ]
   ],
   "writes": [
    [
     "state.occupancy_history",
     "E2 on 2119@90, 2103@90, 2087@90, and on its source 2119@90"
    ]
   ],
   "dag": {
    "focus": [
     "E2"
    ]
   },
   "tables": [
    {
     "table": "state.occupancy_history",
     "key": "E2",
     "value": "path 2119@90, 2103@90, 2087@90 (tray 10's id); source 2119@90 (any tray)"
    }
   ],
   "inferred": "The occupied poses are tray 10's search path, which is inferred."
  },
  {
   "stage": "trays",
   "title": "EmitMoveChain, move 2: E3, tray 11 to 2117@90",
   "where": {
    "fn": "TrayDagWriter::EmitMoveChain",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>The second move of the round: <code>MakeTrayMove(0, 11, 2117@90)</code> creates E3. Its source is 2135@90. E3 is applied (tray 11 now stands on P2117) and added to the plan's DAG.</p>",
   "code": "      const auto tray_move = MakeTrayMove(job_index, planned_move.tray_id, planned_move.destination);\n      const auto source_pose = state.working_state.GetTray(planned_move.tray_id).value().pose;\n      if(const auto applied = ApplyToWorkingState(*tray_move, state.working_state); !applied) {\n      // ...\n      state.plan.event_dag.AddEvent(tray_move);",
   "reads": [
    [
     "planned move",
     "tray 11 to 2117@90"
    ],
    [
     "tray 11 pose",
     "2135@90"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E3"
    ],
    [
     "working_state",
     "tray 11 at 2117@90"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E3"
    ]
   },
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
   "title": "The chain inside the round: E2 → E3",
   "where": {
    "fn": "TrayDagWriter::EmitMoveChain",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>E3 is not the first move of the chain, so it is ordered after the previous one: <code>AddDependency(E2, E3)</code>. Tray 11 can leave only once tray 10 has cleared its way.</p>",
   "code": "      if(last_move) {\n        state.plan.event_dag.AddDependency(last_move, tray_move);\n      }",
   "reads": [
    [
     "last_move",
     "E2"
    ]
   ],
   "writes": [
    [
     "arrow",
     "E2 → E3"
    ]
   ],
   "dag": {
    "add_edges": [
     {
      "from": "E2",
      "to": "E3",
      "by": "EmitMoveChain",
      "origin": "tray"
     }
    ]
   }
  },
  {
   "stage": "trays",
   "title": "ChainTrayEvent: E3 is tray 11's first event",
   "where": {
    "fn": "ChainTrayEvent",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>Tray 11 has no earlier event either: no arrow, and E3 becomes its first event in the plan and its last event in the stage.</p>",
   "code": "  if(const auto it = state.last_event_by_tray.find(tray_id); it != state.last_event_by_tray.end()) {\n    state.plan.event_dag.AddDependency(it->second, event);\n  }\n  else {\n    state.plan.first_event_by_tray[tray_id] = event;\n  }\n  state.last_event_by_tray[tray_id] = event;",
   "reads": [
    [
     "state.last_event_by_tray[11]",
     "none"
    ]
   ],
   "writes": [
    [
     "state.plan.first_event_by_tray[11]",
     "E3"
    ],
    [
     "state.last_event_by_tray[11]",
     "E3"
    ]
   ],
   "dag": {
    "focus": [
     "E3"
    ]
   },
   "tables": [
    {
     "table": "tray.state.plan.first_event_by_tray",
     "key": "11",
     "value": "E3"
    },
    {
     "table": "state.last_event_by_tray",
     "key": "11",
     "value": "E3"
    }
   ]
  },
  {
   "stage": "trays",
   "title": "E3 meets E2 on the root path: the arrow is already there",
   "where": {
    "fn": "TrayDagWriter::OrderAfterPriorOccupants",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>E3's occupied poses are the root path's. On 2119@90 and 2103@90 the history holds E2, so <code>AddDependency(E2, E3)</code> is called again and returns false: the arrow exists. The prior occupants are taken in the order of their vertices in the DAG; here E2 is the only one. E3 is registered on every root path pose, from 2150@90 to 2068@0. No other move occupies its destination 2117@90, so that check adds nothing, and its source 2135@90 is registered for any tray.</p>",
   "code": "    const auto blockers_or = state.occupancy_history.GetBlockers(pose, collision_id);\n    // ...\n    for(const auto& blocker : SortEventsByVertex(state.plan.event_dag, blockers_or.value())) {\n      if(blocker == event) {\n        continue;\n      }\n      const auto is_dependency_added = state.plan.event_dag.AddDependency(blocker, event);",
   "reads": [
    [
     "occupied poses",
     "the root path, 2150@90 to 2068@0"
    ],
    [
     "occupants on 2119@90, 2103@90",
     "E2"
    ]
   ],
   "writes": [
    [
     "state.occupancy_history",
     "E3 on the root path and on its source 2135@90"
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
     "E3"
    ]
   },
   "tables": [
    {
     "table": "state.occupancy_history",
     "key": "E3",
     "value": "every root path pose, 2150@90 to 2068@0 (tray 11's id); source 2135@90 (any tray)"
    }
   ]
  },
  {
   "stage": "trays",
   "title": "The round's last move precedes the root move: E3 → E1",
   "where": {
    "fn": "task_planning::tray_assignment::AssignTrays",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>After each round, <code>AssignTrays</code> orders the root move after the round's last move. The round's last move is E3, so <code>AddDependency(E3, E1)</code> adds the arrow. With one round, this is the only such arrow.</p>",
   "code": "    for(const auto& round : clearing_or.value().rounds) {\n      const auto last_move_or =\n          writer.EmitMoveChain(round, move->GetJobIndex(), {}, ChainKind::ROOT_PATH_CLEARING);\n      // ...\n      state.plan.event_dag.AddDependency(last_move_or.value(), event);",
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
   }
  },
  {
   "stage": "trays",
   "title": "The root move's occupancy: the whole path, from the start",
   "where": {
    "fn": "task_planning::tray_assignment::AssignTrays",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>The root tray did not advance, so the remaining path is the whole root path, start included. The source is read from the stage's <code>working_state</code>: tray 13 still stands on 2150@90. <code>CommitRootMove</code> receives the source, the destination 2068@0, the remaining path and tray 13's collision id.</p>",
   "code": "    const auto remaining_path =\n        std::span(root_tray_path.steps).subspan(clearing_or.value().advanced_step_count);\n    const RootOccupancy root_occupancy {\n        .source = state.working_state.GetTray(tray_id).value().pose,\n        .destination = move->GetDestination().value(),\n        .remaining_path = remaining_path,\n        .collision_id = root_tray_path.tray.collision_id,\n    };\n    if(const auto committed = writer.CommitRootMove(event, tray_id, root_occupancy, {}); !committed) {",
   "reads": [
    [
     "advanced_step_count",
     "0"
    ],
    [
     "tray 13 pose",
     "2150@90"
    ]
   ],
   "writes": [
    [
     "root occupancy",
     "source 2150@90, destination 2068@0, the whole root path"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   }
  },
  {
   "stage": "trays",
   "title": "CommitRootMove orders E1 after the occupants of its ends: already done",
   "where": {
    "fn": "TrayDagWriter::CommitRootMove",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>Before registering E1, the method asks who occupied its destination and its source. E3 is registered on both, 2068@0 and 2150@90, because they are root path poses. Both calls to <code>AddDependency(E3, E1)</code> return false. E2 occupies neither pose, so no arrow E2 → E1 appears, which matches the recording.</p>",
   "code": "    const auto& [source, destination, remaining_path, collision_id] = occupancy;\n    const auto any_tray_id = common::EnumInteger(CollisionEntityId::TRAY);\n    if(const auto ordered = OrderAfterPriorOccupants(destination, any_tray_id, event); !ordered) {\n    // ...\n    // A move out of a bay waits for the bay's last transition.\n    if(const auto ordered = OrderAfterPriorOccupants(source, any_tray_id, event); !ordered) {",
   "reads": [
    [
     "occupants of 2068@0",
     "E3"
    ],
    [
     "occupants of 2150@90",
     "E3"
    ]
   ],
   "writes": [
    [
     "arrows",
     "none new"
    ]
   ],
   "dag": {
    "repeat_edges": [
     {
      "from": "E3",
      "to": "E1",
      "by": "OrderAfterPriorOccupants"
     }
    ],
    "focus": [
     "E1"
    ]
   }
  },
  {
   "stage": "trays",
   "title": "E1 is registered and applied: tray 13 is in the bay",
   "where": {
    "fn": "TrayDagWriter::CommitRootMove",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>E1 is registered at its source for any tray and on every pose of the remaining path. Then E1 is applied to the stage's <code>working_state</code>: tray 13 stands in B2068. A later move of this stage whose source, destination or occupied poses collide with these would be ordered after E1.</p>",
   "code": "    if(const auto registered = state.occupancy_history.AddOccupant(source, any_tray_id, event, true);\n    // ...\n    for(const auto& step : remaining_path) {\n      const auto pose = services.motion_graph.GetPoseFromVertex(step.vertex).value();\n      if(const auto registered = state.occupancy_history.AddOccupant(pose, collision_id, event, true);\n    // ...\n    if(const auto applied = ApplyToWorkingState(*event, state.working_state); !applied) {",
   "reads": [
    [
     "remaining path",
     "2150@90 to 2068@0"
    ]
   ],
   "writes": [
    [
     "state.occupancy_history",
     "E1 on its source and the root path"
    ],
    [
     "working_state",
     "tray 13 at 2068@0"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   },
   "tables": [
    {
     "table": "state.occupancy_history",
     "key": "E1",
     "value": "source 2150@90 (any tray); every root path pose (tray 13's id)"
    }
   ],
   "map": {
    "move": [
     {
      "tray": 13,
      "to": 2068
     }
    ]
   }
  },
  {
   "stage": "trays",
   "title": "ChainTrayEvent: E1 is tray 13's first event",
   "where": {
    "fn": "TrayDagWriter::CommitRootMove",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>A root move has no extra predecessors here. <code>ChainTrayEvent(13, E1)</code> finds no earlier event of tray 13 in this stage, so E1 becomes tray 13's first event. The plan now names the first event of each tray that moves: 10, 11 and 13.</p>",
   "code": "    for(const auto& predecessor : predecessors) {\n      state.plan.event_dag.AddDependency(predecessor, event);\n    }\n    ChainTrayEvent(state, tray_id, event);\n    return {};",
   "reads": [
    [
     "state.last_event_by_tray[13]",
     "none"
    ]
   ],
   "writes": [
    [
     "state.plan.first_event_by_tray[13]",
     "E1"
    ],
    [
     "state.last_event_by_tray[13]",
     "E1"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   },
   "tables": [
    {
     "table": "tray.state.plan.first_event_by_tray",
     "key": "13",
     "value": "E1"
    },
    {
     "table": "state.last_event_by_tray",
     "key": "13",
     "value": "E1"
    }
   ]
  },
  {
   "stage": "trays",
   "title": "No cycle: AssignTrays returns the plan",
   "where": {
    "fn": "task_planning::tray_assignment::AssignTrays",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p>All events are handled. <code>GetTopologicalOrdering</code> succeeds on the plan's DAG, so no arrow closed a cycle. The plan's DAG is three tray moves in a chain, E2 → E3 → E1, none with an AGV yet. <code>AssignTrays</code> returns the plan. The context has not changed: its DAG still holds the original E1 alone.</p>",
   "code": "  const auto new_total_ordering_opt = state.plan.event_dag.GetTopologicalOrdering();\n  if(!new_total_ordering_opt.has_value()) {\n  // ...\n  return std::move(state.plan);",
   "reads": [
    [
     "state.plan.event_dag",
     "E2, E3, E1; E2 → E3, E3 → E1"
    ]
   ],
   "writes": [
    [
     "result",
     "the AssignedPlan"
    ]
   ],
   "map": {
    "path": null
   }
  },
  {
   "stage": "trays",
   "title": "StoreAssignedPlan: the tray plan's DAG and its clone replace the context's",
   "where": {
    "fn": "task_planning::tray_assignment::StoreAssignedPlan",
    "file": "src/planner/scheduler/src/task_planning/tray_assignment/tray_assignment.cpp"
   },
   "text": "<p><code>AssignTrays</code> has returned; its state is gone. In <code>Plan()</code>, <code>StoreAssignedPlan</code> first checks the plan against the context's DAG: each input event, resolved to its clone, is in the plan, no two merged, every input arrow is kept, and the plan's tables name events of its DAG. Then the plan's DAG, <code>first_event_by_tray</code>, AGV evictions and <code>last_event_by_entity</code> replace the context's: tray 13's entry names E1's clone, and the original E1 is gone. Both equal the tray stage's recording.</p>",
   "code": "  if(const auto validated = ValidateAssignedPlan(assigned_plan, ctx.event_dag); !validated.has_value()) {\n  // ...\n  auto&& [event_dag, first_event_by_tray, agv_evictions, last_event_by_entity, cloned_event_by_input_event] =\n      std::move(assigned_plan);\n  ctx.event_dag = std::move(event_dag);\n  ctx.first_event_by_tray = std::move(first_event_by_tray);\n  ctx.agv_evictions = std::move(agv_evictions);\n  ctx.last_event_by_entity = std::move(last_event_by_entity);",
   "reads": [
    [
     "assigned plan",
     "3 events, 2 arrows; first_event_by_tray 10: E2, 11: E3, 13: E1"
    ],
    [
     "ctx.event_dag",
     "the original E1, no arrow"
    ]
   ],
   "writes": [
    [
     "ctx.event_dag",
     "the plan's DAG"
    ],
    [
     "ctx.first_event_by_tray",
     "10: E2, 11: E3, 13: E1"
    ],
    [
     "ctx.agv_evictions",
     "none"
    ],
    [
     "ctx.last_event_by_entity[t13]",
     "E1's clone"
    ]
   ],
   "dag": {
    "focus": [
     "E1",
     "E2",
     "E3"
    ]
   },
   "tables": [
    {
     "table": "ctx.last_event_by_entity",
     "key": "t13",
     "value": "E1"
    },
    {
     "table": "ctx.first_event_by_tray",
     "key": "10",
     "value": "E2"
    },
    {
     "table": "ctx.first_event_by_tray",
     "key": "11",
     "value": "E3"
    },
    {
     "table": "ctx.first_event_by_tray",
     "key": "13",
     "value": "E1"
    },
    {
     "table": "tray.state.plan.first_event_by_tray",
     "clear": true
    },
    {
     "table": "state.last_event_by_tray",
     "clear": true
    },
    {
     "table": "state.occupancy_history",
     "clear": true
    }
   ],
   "check": {
    "name": "tray_assignment output.dag",
    "events": [
     "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: Unassigned",
     "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: Unassigned",
     "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: Unassigned"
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
   "title": "AssignAgvs gets a read-only input and starts again from the initial state",
   "where": {
    "fn": "task_planning::agv_assignment::AssignAgvs",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p><code>Plan()</code> calls <code>AssignAgvs(services_, MakeInput(*ctx), logger_)</code>. <code>MakeInput</code> gathers const references to what the stage reads: the initial state, the DAG, <code>first_event_by_tray</code>, the AGV evictions, the jobs. The stage cannot change the context; it returns its result. The context holds the tray stage's plan: its clone of E1 and the two moves it created. AGVs 1 and 2 are enabled and assignable. The DAG has tray moves, so the stage runs; no rebalance opens a bay here.</p>",
   "code": "  const auto agv_ids = ClassifyAgvs(input);\n  const bool is_tray_move_planned = IsAnyTrayMovePlanned(input.event_dag);\n  const bool is_standby_possible = !agv_ids.assignable.empty() && IsAnyBayOpenedByRebalance(input);\n  if(!is_tray_move_planned && !is_standby_possible) {\n  // ...\n  const AssignmentContext context {\n      .services = services,\n      .input = input,\n      .assignable_agv_ids = agv_ids.assignable,\n      .logger = logger,\n  };\n  auto state = MakeAgvAssignmentState(context);",
   "reads": [
    [
     "AGVs",
     "a1 2134@90, a2 2147@90, both enabled, none unassignable"
    ],
    [
     "tray moves in the DAG",
     "E1, E2, E3"
    ],
    [
     "rebalance event opening a bay",
     "none"
    ]
   ],
   "writes": [
    [
     "context.assignable_agv_ids",
     "1, 2"
    ],
    [
     "context.input",
     "const references into ctx"
    ]
   ],
   "map": {
    "reset": true,
    "path": null
   }
  },
  {
   "stage": "agvs",
   "title": "CopyInputPlan: the stage extends a copy of the DAG, with copies of the tray moves",
   "where": {
    "fn": "CopyInputPlan",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p><code>MakeAgvAssignmentState</code> starts with <code>CopyInputPlan</code>. The <code>AssignedPlan</code> gets a copy of the DAG in which each tray move (and each AGV eviction, none here) is replaced by a copy of the event, and a <code>first_event_by_tray</code> that names the copies. From here on the cards E1, E2 and E3 stand for those copies, and every event and arrow of this stage goes into the plan's DAG. The context keeps the tray stage's moves (its clone of E1, and E2 and E3, which it created), unchanged until <code>StoreAssignedPlan</code>.</p>",
   "code": "  AssignedPlan plan {.event_dag = input.event_dag};\n  // ...\n    if(const auto* tray_move = dynamic_cast<const TrayMove*>(event.get())) {\n      clone = std::make_shared<TrayMove>(*tray_move);\n    // ...\n    plan.event_dag.Replace(event, clone);\n    plan.cloned_event_by_input_event.emplace(event, std::move(clone));\n  }\n  for(const auto& [tray_id, event] : input.first_event_by_tray) {\n    plan.first_event_by_tray.emplace(tray_id, plan.ResolveEvent(event));\n  }",
   "reads": [
    [
     "ctx.event_dag",
     "E2 → E3 → E1"
    ],
    [
     "ctx.first_event_by_tray",
     "10: E2, 11: E3, 13: E1"
    ],
    [
     "ctx.agv_evictions",
     "none"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "a copy: the copies of E2, E3, E1; E2 → E3, E3 → E1"
    ],
    [
     "state.plan.cloned_event_by_input_event",
     "each tray move to its copy"
    ],
    [
     "state.plan.first_event_by_tray",
     "10: E2, 11: E3, 13: E1 (the copies)"
    ]
   ],
   "dag": {
    "focus": [
     "E1",
     "E2",
     "E3"
    ]
   },
   "tables": [
    {
     "table": "state.plan.first_event_by_tray",
     "key": "10",
     "value": "E2"
    },
    {
     "table": "state.plan.first_event_by_tray",
     "key": "11",
     "value": "E3"
    },
    {
     "table": "state.plan.first_event_by_tray",
     "key": "13",
     "value": "E1"
    }
   ]
  },
  {
   "stage": "agvs",
   "title": "MakeAgvAssignmentState: a second copy to consume, and the AGVs at the initial state",
   "where": {
    "fn": "MakeAgvAssignmentState",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p><code>pending_events</code> is a copy of the plan's DAG that shares its event objects, so an AGV set on a copied tray move shows in both. The stage's <code>working_state</code> is the <b>initial</b> state: the trays are back on their stalls. Each assignable AGV gets a busy duration of zero, joins <code>assignable_agv_ids</code> and is recorded on its node in <code>last_occupying_agv_by_node</code> (renamed from <code>last_agv_by_node</code>).</p>",
   "code": "  auto pending_events(plan.event_dag);\n  AgvAssignmentState state {\n      .plan = std::move(plan),\n      .pending_events = std::move(pending_events),\n      .working_state = context.input.initial_state,\n  };\n  for(const auto agv_id : context.assignable_agv_ids) {\n    state.busy_duration_by_agv[agv_id] = motion_planner::Interval::Duration::zero();\n    state.assignable_agv_ids.insert(agv_id);\n    state.last_occupying_agv_by_node[state.working_state.GetAgv(agv_id).value().pose.node_id] = agv_id;\n  }",
   "reads": [
    [
     "AGVs",
     "a1 2134@90, a2 2147@90"
    ]
   ],
   "writes": [
    [
     "state.pending_events",
     "a copy of state.plan.event_dag"
    ],
    [
     "state.working_state",
     "= initial state"
    ],
    [
     "busy duration",
     "a1 0, a2 0"
    ],
    [
     "state.last_occupying_agv_by_node",
     "2134: a1, 2147: a2"
    ],
    [
     "state.assignable_agv_ids",
     "1, 2"
    ]
   ],
   "tables": [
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
   ]
  },
  {
   "stage": "agvs",
   "title": "Round 1: AssignReadyTrayMoves takes the root tray moves, only E2",
   "where": {
    "fn": "AssignReadyTrayMoves",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>The loop in <code>AssignAgvs</code> runs while <code>pending_events</code> has roots. Each round is <code>AssignReadyTrayMoves</code>, which takes the state and returns the next one. It first applies the roots that are not tray moves; a bay's transition to insert would wait while an assignable AGV stands in that bay. This plan has neither, so <code>ApplyNonTrayRootEvents</code> returns at once. Then AGVs are matched to the root tray moves: only E2 now.</p>",
   "code": "  if(const auto non_tray_events = ApplyNonTrayRootEvents(context, state); !non_tray_events) {\n  // ...\n  std::vector<std::shared_ptr<TrayMove>> ready_tray_moves;\n  for(const auto& event : state.pending_events.GetRootEvents()) {\n    if(auto tray_move = std::dynamic_pointer_cast<TrayMove>(event)) {\n      ready_tray_moves.push_back(std::move(tray_move));\n    }\n  }",
   "reads": [
    [
     "state.pending_events",
     "E2 → E3 → E1"
    ]
   ],
   "writes": [
    [
     "ready_tray_moves",
     "[E2]"
    ]
   ],
   "dag": {
    "focus": [
     "E2"
    ]
   },
   "tables": [
    {
     "table": "state.pending_events",
     "key": "roots",
     "value": "E2"
    }
   ]
  },
  {
   "stage": "agvs",
   "title": "Round 1: a cost for each AGV and E2",
   "where": {
    "fn": "ComputeAssignmentEdgeCosts",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/matching.cpp"
   },
   "text": "<p><code>MatchReadyTrayMoves</code> first computes a cost for each AGV and each ready tray move. <code>FindAgvsNotHeldByBays</code> leaves out an AGV that stands in a bay not ready to retrieve; neither AGV stands in a bay. The cost is the AGV's wait plus its pickup duration. The wait is how much longer the AGV is busy than the event's earliest start: both are 0 here. <code>ComputeAgvAssignmentCost</code> also refuses an AGV that carries another tray; neither carries one.</p>",
   "code": "  const auto free_agv_ids = FindAgvsNotHeldByBays(working_state, assignable_agv_ids);\n  AssignmentEdgeCosts edge_costs;\n  for(const auto& tray_move : ready_tray_moves) {\n    const auto earliest_start_it = state.earliest_start_by_event.find(tray_move);\n    const auto earliest_start = earliest_start_it == state.earliest_start_by_event.end()\n                                    ? motion_planner::Interval::Duration::zero()\n                                    : earliest_start_it->second;\n    for(const auto agv_id : free_agv_ids) {\n      const auto wait_for_agv_duration = std::max(\n          state.busy_duration_by_agv.at(agv_id) - earliest_start, motion_planner::Interval::Duration::zero());\n      if(const auto assignment_cost = ComputeAgvAssignmentCost(\n             services, agv_id, *tray_move, working_state, wait_for_agv_duration, &traversability_mask);",
   "reads": [
    [
     "root",
     "E2 (tray 10 at 2119@90)"
    ],
    [
     "busy",
     "a1 0, a2 0"
    ],
    [
     "earliest start of E2",
     "0"
    ]
   ],
   "writes": [
    [
     "edge costs",
     "(a1, E2), (a2, E2)"
    ]
   ],
   "dag": {
    "focus": [
     "E2"
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "The pickup duration: drive to the tray, then raise",
   "where": {
    "fn": "ComputeApproachAndLiftDuration",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/costs.cpp"
   },
   "text": "<p><code>ChoosePickupPose</code> gives the tray's node with a heading the AGV can lift from: the AGV's heading if it is the tray's or the opposite one, else the tray's. The cost is the travel time to that pose, on a mask that ignores the assignable AGVs (here both) and blocks tray legs (a lowered AGV drives under trays), bays and disabled nodes (none here), plus one raise, whose duration comes from the cost model's parameters. Here: a1 from 2134@90 and a2 from 2147@90 to 2119@90.</p>",
   "code": "  const auto approach_duration_opt = ComputeTravelDuration(\n      services, agv.pose, ChoosePickupPose(agv, tray), IsCarryingTray(agv), traversability_mask);\n  if(!approach_duration_opt.has_value()) {\n    return std::nullopt;\n  }\n  const auto lift_duration = agv.tray_id != tray.id ? ComputeAgvLiftDuration(services, LiftDirection::RAISE)\n                                                    : motion_planner::Interval::Duration::zero();\n  return approach_duration_opt.value() + lift_duration;",
   "reads": [
    [
     "tray 10",
     "2119@90"
    ],
    [
     "a1",
     "2134@90, lift down"
    ],
    [
     "a2",
     "2147@90, lift down"
    ]
   ],
   "writes": [
    [
     "pickup pose",
     "2119@90 for both"
    ]
   ]
  },
  {
   "stage": "agvs",
   "title": "SolveBottleneckAssignment gives E2 to a1",
   "where": {
    "fn": "MatchReadyTrayMoves",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/matching.cpp"
   },
   "text": "<p>No AGV stands on tray 10's node, so <code>MatchAgvsOnTrayNodes</code> matches nothing and the bottleneck solver decides (it moved here from the removed <code>task_planner</code> package). It minimises the largest cost in the matching; with one tray move that is the cheaper AGV. The recording shows a1. a2 is matched to no tray move this round.</p>",
   "code": "  auto tray_move_by_agv =\n      MatchAgvsOnTrayNodes(state.working_state, context.assignable_agv_ids, ready_tray_moves, edge_costs);\n  // ...\n    const auto matching_or = SolveBottleneckAssignment({\n        .agv_ids = remaining_agv_ids,\n        .tray_move_indices = remaining_tray_move_indices,\n        .edge_costs = remaining_edge_costs,\n    });\n    if(matching_or.has_value()) {\n      for(const auto& [agv_id, index_opt] : matching_or.value()) {\n        tray_move_by_agv.emplace(\n            agv_id, index_opt.has_value() ? ready_tray_moves[index_opt.value().value] : nullptr);",
   "reads": [
    [
     "AGVs on node 2119",
     "none"
    ],
    [
     "edge costs",
     "(a1, E2) lower than (a2, E2)"
    ]
   ],
   "writes": [
    [
     "tray_move_by_agv",
     "a1: E2, a2: none"
    ]
   ],
   "dag": {
    "focus": [
     "E2"
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "The AGV order DAG has no arrow; a1 is assigned to E2",
   "where": {
    "fn": "AssignMatchedTrayMoves",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>Back in <code>AssignReadyTrayMoves</code>, <code>BuildAgvOrderDag</code> orders an AGV after any other matched AGV whose body stands on its pickup pose. a2 at 2147 does not touch 2119@90, so the order DAG has no arrow and fixes no order between them; its vertices come in the iteration order of the matching's map. <code>AssignMatchedTrayMoves</code> walks its topological ordering, and the order does not matter here: a2 has no tray move and is skipped, and a1 is assigned to E2 by <code>AssignAgvToTrayMove</code>.</p>",
   "code": "  for(const auto& vertex : agv_assignment_order) {\n    const uint16_t agv_id = *agv_order_dag.GetNode(vertex);\n    const auto& tray_move = tray_move_by_agv.at(agv_id);\n    // No event matched to this AGV (more AGVs than root events).\n    if(tray_move == nullptr) {\n      continue;\n    }\n    const auto assignment_duration_or = AssignAgvToTrayMove(context, state, agv_id, tray_move, agv_order_dag);",
   "reads": [
    [
     "a2 pose",
     "2147@90"
    ],
    [
     "a1 pickup pose",
     "2119@90"
    ]
   ],
   "writes": [
    [
     "agv order DAG",
     "a1, a2, no arrow"
    ]
   ],
   "dag": {
    "focus": [
     "E2"
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "a1 is not under tray 10: a move to pickup is needed",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>a1 does not carry tray 10, and it is not on tray 10's node (it stands at 2134, under tray 12, lift down). So <code>AddAgvPickupMove</code> (renamed from <code>ScheduleAgvMoveToPickup</code>) plans the drive, then a raise follows.</p>",
   "code": "  const auto agv = state.working_state.GetAgv(agv_id).value();\n  // The cost functions never assign an AGV carrying a different tray, so it holds this tray or none.\n  if(agv.tray_id != tray.id) {\n    if(tray.pose.node_id != agv.pose.node_id ||\n        !IsSameOrOppositeHeading(agv.pose.heading, tray.pose.heading)) {\n      const auto pickup_travel_duration_or =\n          AddAgvPickupMove(context, state, agv, tray, tray_move, agv_order_dag);",
   "reads": [
    [
     "a1",
     "2134@90, no tray"
    ],
    [
     "tray 10",
     "2119@90"
    ]
   ],
   "writes": [
    [
     "call",
     "AddAgvPickupMove(a1, E2)"
    ]
   ],
   "dag": {
    "focus": [
     "E2"
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "AddAgvPickupMove creates E4: a1 2134@90 → 2119@90",
   "where": {
    "fn": "AddAgvPickupMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>a1's heading, 90, is the tray's, so <code>ChoosePickupPose</code> keeps it: the pickup pose is 2119@90. <code>MakeAgvPoseMove</code> creates E4, an <code>AGV_MOVE</code> from a1's pose to that pose, and <code>AddEvent</code> puts it in the plan's DAG. The context's DAG does not get it.</p>",
   "code": "  const auto agv_id = agv.id;\n  const auto pickup_pose = ChoosePickupPose(agv, tray);\n  const auto pickup_move = MakeAgvPoseMove(tray_move->GetJobIndex(), agv_id, agv.pose, pickup_pose);\n  state.plan.event_dag.AddEvent(pickup_move);",
   "reads": [
    [
     "a1 pose",
     "2134@90"
    ],
    [
     "tray 10 pose",
     "2119@90"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E4"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E4"
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "E4 is a1's first event; nobody arrived at 2119 before",
   "where": {
    "fn": "AddAgvPickupMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p><code>ChainAgvEvent</code> finds no earlier event of a1: no arrow; E4 becomes a1's last event. No bay transition is held for a1, so none is released. a1 has no parent in the AGV order DAG, so no move is mirrored. <code>OrderArrivalAfterPriorOccupant</code> finds no AGV recorded at node 2119 and records a1 there.</p>",
   "code": "  ChainAgvEvent(state, agv_id, pickup_move);\n  // ...\n  for(const auto& parent_agv_id : agv_order_dag.GetParents(*agv_vertex)) {\n    if(const auto pickup_move_it = state.last_pickup_move_by_agv.find(*parent_agv_id);\n        pickup_move_it != state.last_pickup_move_by_agv.end()) {\n      state.plan.event_dag.AddDependency(pickup_move_it->second, pickup_move);\n    // ...\n  if(const auto arrival_order =\n          OrderArrivalAfterPriorOccupant(state, pickup_pose.node_id, agv_id, pickup_move);",
   "reads": [
    [
     "state.last_event_by_agv[1]",
     "none"
    ],
    [
     "a1's parents in the order DAG",
     "none"
    ],
    [
     "state.last_occupying_agv_by_node[2119]",
     "none"
    ]
   ],
   "writes": [
    [
     "state.last_event_by_agv[1]",
     "E4"
    ],
    [
     "state.last_occupying_agv_by_node[2119]",
     "a1"
    ]
   ],
   "dag": {
    "focus": [
     "E4"
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "1",
     "value": "E4"
    },
    {
     "table": "state.last_occupying_agv_by_node",
     "key": "2119",
     "value": "a1"
    }
   ]
  },
  {
   "stage": "agvs",
   "title": "OrderPickupAfterBlockingTrays: the route passes a tray, but no arrow",
   "where": {
    "fn": "OrderPickupAfterBlockingTrays",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/move_ordering.cpp"
   },
   "text": "<p><code>AddAgvPickupMove</code> passes in a1's shortest route to the pickup pose. For each node after the start, except the pickup node, the function takes the tray that stood there in the <b>initial</b> state. The route passes P2135 (tray 11) or P2118 (tray 6). Tray 6 has no event; tray 11's first event, in the plan's copy of the table, is E3. The first test asks whether E3 can precede the tray move E2; E2 reaches E3, so <code>WouldCreateCycle(E3, E2)</code> is true and the arrow is skipped.</p>",
   "code": "  for(size_t position = 1; position < pickup_path.size(); ++position) {\n    const auto node_id = pickup_path[position].node_id;\n    // ...\n    const auto blocking_tray_opt = initial_state.GetTrayOnNode(node_id);\n    // ...\n    const auto first_event_it = plan.first_event_by_tray.find(blocking_tray_opt.value().id);\n    // ...\n    const auto& blocking_tray_move = first_event_it->second;\n    if(!plan.event_dag.WouldCreateCycle(blocking_tray_move, tray_move) &&\n        !plan.event_dag.WouldCreateCycle(blocking_tray_move, pickup_move)) {\n      plan.event_dag.AddDependency(blocking_tray_move, pickup_move);",
   "reads": [
    [
     "route",
     "2134 → 2135 or 2118 → 2119"
    ],
    [
     "initial trays on it",
     "tray 11 (state.plan.first_event_by_tray: E3) or tray 6 (none)"
    ],
    [
     "WouldCreateCycle(E3, E2)",
     "true"
    ]
   ],
   "writes": [
    [
     "arrows",
     "none"
    ]
   ],
   "dag": {
    "focus": [
     "E4",
     "E3"
    ]
   },
   "map": {
    "mark": [
     {
      "node": 2135,
      "label": "t11: E3, cycle"
     },
     {
      "node": 2118,
      "label": "t6: no event"
     }
    ]
   },
   "inferred": "Which of the two equally long routes the search returns is inferred; neither adds an arrow."
  },
  {
   "stage": "agvs",
   "title": "E4 is applied: a1 is under tray 10",
   "where": {
    "fn": "AddAgvPickupMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>E4 becomes a1's last pickup move, which a later round's mirroring would read. E4 is applied to the stage's <code>working_state</code>: a1 now stands at 2119, lift down, under tray 10. The drive's duration is that of the route found in the previous step, which ends at the pickup pose with its chosen heading.</p>",
   "code": "  state.last_pickup_move_by_agv[agv_id] = pickup_move;\n  // ...\n  if(const auto applied = pickup_move->ApplyTo(state.working_state); !applied) {\n  // ...\n  return motion_planner::ComputePathDuration(\n      pickup_path, context.services.motion_graph, context.services.cost_model, IsCarryingTray(agv));",
   "reads": [
    [
     "E4",
     "a1 2134@90 → 2119@90"
    ]
   ],
   "writes": [
    [
     "state.last_pickup_move_by_agv[1]",
     "E4"
    ],
    [
     "working_state",
     "a1 at 2119@90"
    ]
   ],
   "dag": {
    "focus": [
     "E4"
    ]
   },
   "tables": [
    {
     "table": "state.last_pickup_move_by_agv",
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
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "AddAgvLiftChange (raise) creates E5: E4 → E5",
   "where": {
    "fn": "AddAgvLiftChange",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>The raise is a second <code>AGV_MOVE</code>, E5, with a lift change instead of a pose change; a <code>LiftDirection</code> says whether it raises or lowers. <code>ChainAgvEvent</code> orders it after a1's last event, E4. Applied, it lifts tray 10 onto a1.</p>",
   "code": "  interfaces::msg::AgvLiftChanged lift_changed;\n  lift_changed.agv_id = lift_change.agv_id;\n  lift_changed.raised = lift_change.direction == LiftDirection::RAISE;\n  auto lift_event = std::make_shared<AgvMove>(lift_change.job_index, lift_changed);\n  state.plan.event_dag.AddEvent(lift_event);\n  ChainAgvEvent(state, lift_change.agv_id, lift_event);\n  // ...\n  if(const auto applied = lift_event->ApplyTo(state.working_state); !applied) {",
   "reads": [
    [
     "state.last_event_by_agv[1]",
     "E4"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E5"
    ],
    [
     "arrow",
     "E4 → E5"
    ],
    [
     "state.last_event_by_agv[1]",
     "E5"
    ],
    [
     "working_state",
     "a1 raised, carrying tray 10"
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
   "title": "E2 gets its AGV: Agv ID 1",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p><code>SetAgvId(1)</code> writes the AGV into E2's copy, which the plan's DAG and <code>pending_events</code> share. The context's E2, the event the tray stage created, still says Unassigned; <code>StoreAssignedPlan</code> replaces it with this copy at the end of the stage. This is the first field of an existing event that changes in the whole exercise.</p>",
   "code": "  tray_move->SetAgvId(agv_id);",
   "reads": [
    [
     "matched AGV",
     "a1"
    ]
   ],
   "writes": [
    [
     "E2 (copy) Agv ID",
     "1"
    ]
   ],
   "dag": {
    "set_fields": [
     {
      "node": "E2",
      "field": "Agv ID",
      "value": "1"
     }
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "ChainAgvEvent: E5 → E2; a1 will arrive at 2087",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>The tray move joins a1's chain after the raise: arrow E5 → E2. The tray move takes a1 to the tray's destination, so it counts as an arrival there: no AGV is recorded at 2087, and a1 is recorded.</p>",
   "code": "  ChainAgvEvent(state, agv_id, tray_move);\n  // The tray move relocates the AGV to its destination; treat it as an arrival there.\n  if(const auto arrival_order = OrderArrivalAfterPriorOccupant(state, destination.node_id, agv_id, tray_move);",
   "reads": [
    [
     "state.last_event_by_agv[1]",
     "E5"
    ],
    [
     "state.last_occupying_agv_by_node[2087]",
     "none"
    ]
   ],
   "writes": [
    [
     "arrow",
     "E5 → E2"
    ],
    [
     "state.last_event_by_agv[1]",
     "E2"
    ],
    [
     "state.last_occupying_agv_by_node[2087]",
     "a1"
    ]
   ],
   "dag": {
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
    },
    {
     "table": "state.last_occupying_agv_by_node",
     "key": "2087",
     "value": "a1"
    }
   ]
  },
  {
   "stage": "agvs",
   "title": "E2 is applied: a1 carries tray 10 to 2087",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p><code>ComputeTrayCarryDuration</code> times the loaded drive to the pose a1 ends in: the destination, turned by a1's 0 or 180 degree offset to the tray, here 0, so 2087@90. That time is added to this assignment's duration and E2 is applied. With an AGV set, applying a tray move moves the AGV and the tray it carries: a1 and tray 10 are now at 2087@90.</p>",
   "code": "  const auto agv_at_pickup_opt = state.working_state.GetAgv(agv_id);\n  // ...\n  const auto tray_travel_duration_opt =\n      ComputeTrayCarryDuration(context.services, agv_at_pickup, tray, destination);\n  // ...\n  assignment_duration += tray_travel_duration_opt.value();\n  if(const auto applied = tray_move->ApplyTo(state.working_state); !applied.has_value()) {",
   "reads": [
    [
     "E2",
     "tray 10 → 2087@90, Agv ID 1"
    ]
   ],
   "writes": [
    [
     "working_state",
     "a1 and tray 10 at 2087@90"
    ]
   ],
   "dag": {
    "focus": [
     "E2"
    ]
   },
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
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "AddAgvLiftChange (lower) creates E6: E2 → E6",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>The lower, E6, follows the tray move in a1's chain. Applied, it sets tray 10 down on P2087.</p>",
   "code": "  const auto lower_duration_or = AddAgvLiftChange(context, state,\n      {\n          .agv_id = agv_id,\n          .direction = LiftDirection::LOWER,\n          .job_index = job_index,\n      });",
   "reads": [
    [
     "state.last_event_by_agv[1]",
     "E2"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E6"
    ],
    [
     "arrow",
     "E2 → E6"
    ],
    [
     "state.last_event_by_agv[1]",
     "E6"
    ],
    [
     "working_state",
     "a1 lowered at 2087"
    ]
   ],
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
   "title": "E2 leaves pending_events; its children get an earliest start",
   "where": {
    "fn": "AssignMatchedTrayMoves",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>Back in <code>AssignMatchedTrayMoves</code>, E2 is removed from <code>pending_events</code>, which makes E3 its root. The assignment's duration (drive, raise, tray move, lower) becomes the earliest start of E2's children in the plan's DAG, E3 and E6, and is added to a1's busy duration.</p>",
   "code": "    state.pending_events.Remove(tray_move);\n\n    const auto assignment_duration = assignment_duration_or.value();\n    if(const auto propagated = PropagateEarliestStartToChildren(state, tray_move, assignment_duration);\n    // ...\n    state.busy_duration_by_agv[agv_id] += assignment_duration;",
   "reads": [
    [
     "assignment duration",
     "d1 = E4 + E5 + E2 + E6"
    ]
   ],
   "writes": [
    [
     "pending_events roots",
     "[E3]"
    ],
    [
     "earliest start",
     "E3: d1, E6: d1"
    ],
    [
     "busy",
     "a1 d1, a2 0"
    ]
   ],
   "dag": {
    "focus": [
     "E3"
    ]
   },
   "tables": [
    {
     "table": "state.pending_events",
     "key": "roots",
     "value": "E3"
    }
   ]
  },
  {
   "stage": "agvs",
   "title": "Round 2: E3 goes to a1",
   "where": {
    "fn": "ComputeAssignmentEdgeCosts",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/matching.cpp"
   },
   "text": "<p><code>AssignReadyTrayMoves</code> runs again. The only root is E3 (tray 11 at 2135@90). a1's wait is its busy duration minus E3's earliest start, d1 − d1 = 0; a2's is 0 too. So the costs are the pickup durations, from 2087@90 and 2147@90. No AGV stands on 2135, the order DAG has no arrow, and the matching gives E3 to a1, as recorded.</p>",
   "code": "      const auto wait_for_agv_duration = std::max(\n          state.busy_duration_by_agv.at(agv_id) - earliest_start, motion_planner::Interval::Duration::zero());\n      if(const auto assignment_cost = ComputeAgvAssignmentCost(\n             services, agv_id, *tray_move, working_state, wait_for_agv_duration, &traversability_mask);\n          assignment_cost.has_value()) {\n        edge_costs.emplace(AgvTrayMoveEdge {agv_id, tray_move.get()}, assignment_cost.value());",
   "reads": [
    [
     "root",
     "E3"
    ],
    [
     "a1",
     "2087@90, busy d1"
    ],
    [
     "a2",
     "2147@90, busy 0"
    ],
    [
     "earliest start of E3",
     "d1"
    ]
   ],
   "writes": [
    [
     "tray_move_by_agv",
     "a1: E3, a2: none"
    ]
   ],
   "dag": {
    "focus": [
     "E3"
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "E7: a1 2087@90 → 2135@90",
   "where": {
    "fn": "AddAgvPickupMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>a1 is at 2087, not under tray 11, so <code>AddAgvPickupMove</code> plans a drive to the pickup pose: E7, from 2087@90 to 2135@90.</p>",
   "code": "  const auto pickup_pose = ChoosePickupPose(agv, tray);\n  const auto pickup_move = MakeAgvPoseMove(tray_move->GetJobIndex(), agv_id, agv.pose, pickup_pose);\n  state.plan.event_dag.AddEvent(pickup_move);",
   "reads": [
    [
     "a1 pose",
     "2087@90"
    ],
    [
     "tray 11 pose",
     "2135@90"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E7"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E7"
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "ChainAgvEvent: E6 → E7; a1 will arrive at 2135",
   "where": {
    "fn": "ChainAgvEvent",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>a1's last event is the lower, E6, so the new move waits for it: arrow E6 → E7. <code>ChainAgvEvent</code> then looks for a bay transition held for a1 that this move would release; no transition is held in this plan, so this check adds no arrow here or at any other call. No mirroring (no parent in the order DAG). No AGV is recorded at 2135; a1 is recorded there.</p>",
   "code": "  if(const auto it = state.last_event_by_agv.find(agv_id); it != state.last_event_by_agv.end()) {\n    state.plan.event_dag.AddDependency(it->second, event);\n  }\n  state.last_event_by_agv[agv_id] = event;\n  if(const auto released_transition = FindTransitionReleasedBy(state, agv_id, *event)) {\n    state.plan.event_dag.AddDependency(event, released_transition);",
   "reads": [
    [
     "state.last_event_by_agv[1]",
     "E6"
    ],
    [
     "state.held_bay_transition_by_agv[1]",
     "none"
    ],
    [
     "state.last_occupying_agv_by_node[2135]",
     "none"
    ]
   ],
   "writes": [
    [
     "arrow",
     "E6 → E7"
    ],
    [
     "state.last_event_by_agv[1]",
     "E7"
    ],
    [
     "state.last_occupying_agv_by_node[2135]",
     "a1"
    ]
   ],
   "dag": {
    "add_edges": [
     {
      "from": "E6",
      "to": "E7",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "1",
     "value": "E7"
    },
    {
     "table": "state.last_occupying_agv_by_node",
     "key": "2135",
     "value": "a1"
    }
   ]
  },
  {
   "stage": "agvs",
   "title": "OrderPickupAfterBlockingTrays: E2 → E7",
   "where": {
    "fn": "OrderPickupAfterBlockingTrays",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/move_ordering.cpp"
   },
   "text": "<p>a1's route from 2087 to 2135 runs along the P2150 row through W2103 and P2119. In the <b>initial</b> state tray 10 stood on P2119, and its first event in the plan's copy of the table is E2. E3 does not reach E2 (E2 precedes it), and E7 has no arrow out yet: neither test finds a cycle, so <code>AddDependency(E2, E7)</code> adds the arrow. It is not in the recording, because the reduction removes it later.</p>",
   "code": "    const auto first_event_it = plan.first_event_by_tray.find(blocking_tray_opt.value().id);\n    // ...\n    const auto& blocking_tray_move = first_event_it->second;\n    if(!plan.event_dag.WouldCreateCycle(blocking_tray_move, tray_move) &&\n        !plan.event_dag.WouldCreateCycle(blocking_tray_move, pickup_move)) {\n      plan.event_dag.AddDependency(blocking_tray_move, pickup_move);",
   "reads": [
    [
     "route",
     "2087 → 2103 → 2119 → 2135"
    ],
    [
     "initial tray on 2119",
     "tray 10"
    ],
    [
     "state.plan.first_event_by_tray[10]",
     "E2"
    ],
    [
     "WouldCreateCycle(E2, E3)",
     "false"
    ],
    [
     "WouldCreateCycle(E2, E7)",
     "false"
    ]
   ],
   "writes": [
    [
     "arrow",
     "E2 → E7"
    ]
   ],
   "dag": {
    "add_edges": [
     {
      "from": "E2",
      "to": "E7",
      "by": "OrderPickupAfterBlockingTrays",
      "origin": "agv-route"
     }
    ]
   },
   "map": {
    "path": [
     2087,
     2103,
     2119,
     2135
    ]
   },
   "inferred": "The route is inferred: three straight drives along one row; every other route adds sideways moves and takes longer."
  },
  {
   "stage": "agvs",
   "title": "E7 is applied: a1 is under tray 11",
   "where": {
    "fn": "AddAgvPickupMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>E7 becomes a1's last pickup move and is applied: a1 stands at 2135, lift down, under tray 11.</p>",
   "code": "  state.last_pickup_move_by_agv[agv_id] = pickup_move;\n  // ...\n  if(const auto applied = pickup_move->ApplyTo(state.working_state); !applied) {",
   "reads": [
    [
     "E7",
     "a1 2087@90 → 2135@90"
    ]
   ],
   "writes": [
    [
     "state.last_pickup_move_by_agv[1]",
     "E7"
    ],
    [
     "working_state",
     "a1 at 2135@90"
    ]
   ],
   "dag": {
    "focus": [
     "E7"
    ]
   },
   "tables": [
    {
     "table": "state.last_pickup_move_by_agv",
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
    "path": null
   }
  },
  {
   "stage": "agvs",
   "title": "Raise: E8, E7 → E8",
   "where": {
    "fn": "AddAgvLiftChange",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>a1 raises tray 11: E8, chained after E7.</p>",
   "code": "  auto lift_event = std::make_shared<AgvMove>(lift_change.job_index, lift_changed);\n  state.plan.event_dag.AddEvent(lift_event);\n  ChainAgvEvent(state, lift_change.agv_id, lift_event);",
   "reads": [
    [
     "state.last_event_by_agv[1]",
     "E7"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E8"
    ],
    [
     "arrow",
     "E7 → E8"
    ],
    [
     "state.last_event_by_agv[1]",
     "E8"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E8"
    ],
    "add_edges": [
     {
      "from": "E7",
      "to": "E8",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "1",
     "value": "E8"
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
   "title": "E3 gets Agv ID 1",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p><code>SetAgvId(1)</code> on the copy of tray 11's move.</p>",
   "code": "  tray_move->SetAgvId(agv_id);",
   "reads": [
    [
     "matched AGV",
     "a1"
    ]
   ],
   "writes": [
    [
     "E3 (copy) Agv ID",
     "1"
    ]
   ],
   "dag": {
    "set_fields": [
     {
      "node": "E3",
      "field": "Agv ID",
      "value": "1"
     }
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "E8 → E3; a1 carries tray 11 to 2117",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>The tray move follows the raise in a1's chain: arrow E8 → E3. No AGV is recorded at 2117, so the arrival adds no arrow and records a1. E3 is applied: a1 and tray 11 are at 2117@90.</p>",
   "code": "  ChainAgvEvent(state, agv_id, tray_move);\n  // ...\n  if(const auto arrival_order = OrderArrivalAfterPriorOccupant(state, destination.node_id, agv_id, tray_move);\n  // ...\n  if(const auto applied = tray_move->ApplyTo(state.working_state); !applied.has_value()) {",
   "reads": [
    [
     "state.last_event_by_agv[1]",
     "E8"
    ],
    [
     "state.last_occupying_agv_by_node[2117]",
     "none"
    ]
   ],
   "writes": [
    [
     "arrow",
     "E8 → E3"
    ],
    [
     "state.last_event_by_agv[1]",
     "E3"
    ],
    [
     "state.last_occupying_agv_by_node[2117]",
     "a1"
    ],
    [
     "working_state",
     "a1 and tray 11 at 2117@90"
    ]
   ],
   "dag": {
    "add_edges": [
     {
      "from": "E8",
      "to": "E3",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "1",
     "value": "E3"
    },
    {
     "table": "state.last_occupying_agv_by_node",
     "key": "2117",
     "value": "a1"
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
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "Lower: E9, E3 → E9; E3 leaves pending_events",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>a1 sets tray 11 down: E9 after E3. Back in <code>AssignMatchedTrayMoves</code>, E3 is removed from <code>pending_events</code>, which makes E1 the root. E3's children, E1 and E9, get the earliest start d1 + d2, and a1's busy duration becomes d1 + d2.</p>",
   "code": "  const auto lower_duration_or = AddAgvLiftChange(context, state,\n      {\n          .agv_id = agv_id,\n          .direction = LiftDirection::LOWER,\n          .job_index = job_index,\n      });",
   "reads": [
    [
     "state.last_event_by_agv[1]",
     "E3"
    ],
    [
     "assignment duration",
     "d2"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E9"
    ],
    [
     "arrow",
     "E3 → E9"
    ],
    [
     "pending_events roots",
     "[E1]"
    ],
    [
     "earliest start",
     "E1: d1 + d2, E9: d1 + d2"
    ],
    [
     "busy",
     "a1 d1 + d2, a2 0"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E9"
    ],
    "add_edges": [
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
    },
    {
     "table": "state.pending_events",
     "key": "roots",
     "value": "E1"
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
   "title": "Round 3: E1 goes to a2",
   "where": {
    "fn": "MatchReadyTrayMoves",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/matching.cpp"
   },
   "text": "<p>The root is E1 (tray 13 at 2150@90). Both waits are 0 again: a1's busy duration equals E1's earliest start, and a2 has done nothing. The pickup durations are from 2117@90 and 2147@90; the matching gives E1 to a2, as recorded. a1 at 2117 does not touch the pickup pose 2150@90, so the order DAG has no arrow.</p>",
   "code": "    const auto matching_or = SolveBottleneckAssignment({\n        .agv_ids = remaining_agv_ids,\n        .tray_move_indices = remaining_tray_move_indices,\n        .edge_costs = remaining_edge_costs,\n    });\n    if(matching_or.has_value()) {\n      for(const auto& [agv_id, index_opt] : matching_or.value()) {\n        tray_move_by_agv.emplace(\n            agv_id, index_opt.has_value() ? ready_tray_moves[index_opt.value().value] : nullptr);",
   "reads": [
    [
     "root",
     "E1"
    ],
    [
     "a1",
     "2117@90, busy d1 + d2"
    ],
    [
     "a2",
     "2147@90, busy 0"
    ],
    [
     "earliest start of E1",
     "d1 + d2"
    ]
   ],
   "writes": [
    [
     "tray_move_by_agv",
     "a1: none, a2: E1"
    ]
   ],
   "dag": {
    "focus": [
     "E1"
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "E10: a2 2147@90 → 2150@90",
   "where": {
    "fn": "AddAgvPickupMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>a2 is not under tray 13, so <code>AddAgvPickupMove</code> plans a drive to the pickup pose: E10, from 2147@90 to 2150@90.</p>",
   "code": "  const auto pickup_pose = ChoosePickupPose(agv, tray);\n  const auto pickup_move = MakeAgvPoseMove(tray_move->GetJobIndex(), agv_id, agv.pose, pickup_pose);\n  state.plan.event_dag.AddEvent(pickup_move);",
   "reads": [
    [
     "a2 pose",
     "2147@90"
    ],
    [
     "tray 13 pose",
     "2150@90"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E10"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E10"
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "E10 is a2's first event; its route passes trays with no event",
   "where": {
    "fn": "AddAgvPickupMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>a2 has no earlier event: no arrow. No AGV is recorded at 2150; a2 is. The route along its column passes P2148 and P2149, where trays 7 and 14 stood; neither tray moves in this plan, so <code>OrderPickupAfterBlockingTrays</code> adds no arrow. E10 is applied: a2 stands under tray 13.</p>",
   "code": "  ChainAgvEvent(state, agv_id, pickup_move);\n  // ...\n  if(const auto arrival_order =\n          OrderArrivalAfterPriorOccupant(state, pickup_pose.node_id, agv_id, pickup_move);\n  // ...\n  OrderPickupAfterBlockingTrays(context.input.initial_state, pickup_path, pickup_move, tray_move, state.plan);\n  state.last_pickup_move_by_agv[agv_id] = pickup_move;\n  // ...\n  if(const auto applied = pickup_move->ApplyTo(state.working_state); !applied) {",
   "reads": [
    [
     "state.last_event_by_agv[2]",
     "none"
    ],
    [
     "state.last_occupying_agv_by_node[2150]",
     "none"
    ],
    [
     "route",
     "2147 → 2148 → 2149 → 2150"
    ],
    [
     "state.plan.first_event_by_tray[7], [14]",
     "none"
    ]
   ],
   "writes": [
    [
     "state.last_event_by_agv[2]",
     "E10"
    ],
    [
     "state.last_occupying_agv_by_node[2150]",
     "a2"
    ],
    [
     "state.last_pickup_move_by_agv[2]",
     "E10"
    ],
    [
     "working_state",
     "a2 at 2150@90"
    ]
   ],
   "dag": {
    "focus": [
     "E10"
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "2",
     "value": "E10"
    },
    {
     "table": "state.last_occupying_agv_by_node",
     "key": "2150",
     "value": "a2"
    },
    {
     "table": "state.last_pickup_move_by_agv",
     "key": "2",
     "value": "E10"
    }
   ],
   "map": {
    "move": [
     {
      "agv": 2,
      "to": 2150
     }
    ],
    "path": [
     2147,
     2148,
     2149,
     2150
    ]
   },
   "inferred": "The route is inferred; the recording confirms that it passes no tray with an event, since such an arrow into E10 would have no other path to replace it and would still be there."
  },
  {
   "stage": "agvs",
   "title": "Raise: E11, E10 → E11",
   "where": {
    "fn": "AddAgvLiftChange",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>a2 raises tray 13: E11, chained after E10.</p>",
   "code": "  auto lift_event = std::make_shared<AgvMove>(lift_change.job_index, lift_changed);\n  state.plan.event_dag.AddEvent(lift_event);\n  ChainAgvEvent(state, lift_change.agv_id, lift_event);",
   "reads": [
    [
     "state.last_event_by_agv[2]",
     "E10"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E11"
    ],
    [
     "arrow",
     "E10 → E11"
    ],
    [
     "state.last_event_by_agv[2]",
     "E11"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E11"
    ],
    "add_edges": [
     {
      "from": "E10",
      "to": "E11",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "2",
     "value": "E11"
    }
   ],
   "map": {
    "lift": [
     {
      "agv": 2,
      "raised": true
     }
    ],
    "path": null
   }
  },
  {
   "stage": "agvs",
   "title": "E1 gets Agv ID 2",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p><code>SetAgvId(2)</code> on the copy of the root move.</p>",
   "code": "  tray_move->SetAgvId(agv_id);",
   "reads": [
    [
     "matched AGV",
     "a2"
    ]
   ],
   "writes": [
    [
     "E1 (copy) Agv ID",
     "2"
    ]
   ],
   "dag": {
    "set_fields": [
     {
      "node": "E1",
      "field": "Agv ID",
      "value": "2"
     }
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "E11 → E1; a2 carries tray 13 into B2068",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>Arrow E11 → E1 puts the root move after a2's raise. No AGV is recorded at 2068, so the arrival adds no arrow. E1 is applied: a2 and tray 13 are in the bay. E1 now has two parents: E3 from tray assignment and E11 from AGV assignment.</p>",
   "code": "  ChainAgvEvent(state, agv_id, tray_move);\n  // ...\n  if(const auto arrival_order = OrderArrivalAfterPriorOccupant(state, destination.node_id, agv_id, tray_move);\n  // ...\n  if(const auto applied = tray_move->ApplyTo(state.working_state); !applied.has_value()) {",
   "reads": [
    [
     "state.last_event_by_agv[2]",
     "E11"
    ],
    [
     "state.last_occupying_agv_by_node[2068]",
     "none"
    ]
   ],
   "writes": [
    [
     "arrow",
     "E11 → E1"
    ],
    [
     "state.last_event_by_agv[2]",
     "E1"
    ],
    [
     "state.last_occupying_agv_by_node[2068]",
     "a2"
    ],
    [
     "working_state",
     "a2 and tray 13 at 2068@0"
    ]
   ],
   "dag": {
    "add_edges": [
     {
      "from": "E11",
      "to": "E1",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "2",
     "value": "E1"
    },
    {
     "table": "state.last_occupying_agv_by_node",
     "key": "2068",
     "value": "a2"
    }
   ],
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
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "Lower: E12, E1 → E12; pending_events is empty",
   "where": {
    "fn": "AssignAgvToTrayMove",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>a2 sets tray 13 down in the bay: E12 after E1. E1 is removed from <code>pending_events</code>, which leaves it with no root: <code>AssignReadyTrayMoves</code> returns the state and the loop in <code>AssignAgvs</code> ends. Every tray move has an AGV.</p>",
   "code": "  const auto lower_duration_or = AddAgvLiftChange(context, state,\n      {\n          .agv_id = agv_id,\n          .direction = LiftDirection::LOWER,\n          .job_index = job_index,\n      });",
   "reads": [
    [
     "state.last_event_by_agv[2]",
     "E1"
    ]
   ],
   "writes": [
    [
     "state.plan.event_dag",
     "+ E12"
    ],
    [
     "arrow",
     "E1 → E12"
    ],
    [
     "pending_events roots",
     "[] (loop ends)"
    ]
   ],
   "dag": {
    "add_nodes": [
     "E12"
    ],
    "add_edges": [
     {
      "from": "E1",
      "to": "E12",
      "by": "ChainAgvEvent",
      "origin": "agv-chain"
     }
    ]
   },
   "tables": [
    {
     "table": "state.last_event_by_agv",
     "key": "2",
     "value": "E12"
    },
    {
     "table": "state.pending_events",
     "key": "roots",
     "remove": true
    }
   ],
   "map": {
    "lift": [
     {
      "agv": 2,
      "raised": false
     }
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "OrderAgvMovesAfterBlockingAgvs adds no arrow",
   "where": {
    "fn": "OrderAgvMovesAfterBlockingAgvs",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/move_ordering.cpp"
   },
   "text": "<p><code>OrderAssignedEvents</code> runs three passes on the plan's DAG: this one and the last take the DAG and return it; the reduction between them works in place. This one replays the DAG from the initial state and asks, for each AGV pose move (E4, E7, E10), whether only other AGVs' bodies block its path. If so, it orders the move after the next departure of an AGV whose absence clears it, unless that would close a cycle. Such an arrow would survive the reduction; the recording has none.</p>",
   "code": "  for(size_t pass = 0; pass < kMaxAgvMoveOrderingPasses; ++pass) {\n    const auto missing_dependency_or = FindNextMissingAgvMoveDependency(services, initial_state, event_dag);\n    // ...\n    const auto& missing_dependency_opt = missing_dependency_or.value();\n    if(!missing_dependency_opt.has_value()) {\n      return event_dag;\n    }",
   "reads": [
    [
     "AGV pose moves",
     "E4, E7, E10"
    ]
   ],
   "writes": [
    [
     "arrows",
     "none"
    ]
   ],
   "dag": {
    "focus": [
     "E4",
     "E7",
     "E10"
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "RemoveRedundantEdges finds two arrows implied by longer paths",
   "where": {
    "fn": "Dag::RemoveRedundantEdges",
    "file": "src/planner/planner_core/include/planner_core/event_dag.hpp"
   },
   "text": "<p><code>OrderAssignedEvents</code> now reduces the plan's DAG. An arrow u → v is redundant when another child of u, earlier in the topological order, reaches v: then another path from u to v exists. Two qualify: E2 → E3, implied by E2 → E6 → E7 → E8 → E3, and E2 → E7, implied by E2 → E6 → E7. The order they impose does not change.</p>",
   "code": "  [[nodiscard]] stdx::Result RemoveRedundantEdges() {\n    // ...\n    std::vector<Edge> redundant_edges;\n    for(const auto& edge : boost::make_iterator_range(boost::edges(*graph_))) {\n      const Vertex parent = boost::source(edge, *graph_);\n      const Vertex child = boost::target(edge, *graph_);\n      for(const auto& other_edge : boost::make_iterator_range(boost::out_edges(parent, *graph_))) {\n        const Vertex sibling = boost::target(other_edge, *graph_);\n        if(other_edge != edge && position[sibling] < position[child] && reachable[sibling][child]) {\n          redundant_edges.push_back(edge);\n          break;",
   "reads": [
    [
     "arrows",
     "13"
    ]
   ],
   "writes": [
    [
     "redundant",
     "E2 → E3, E2 → E7"
    ]
   ],
   "dag": {
    "mark_redundant": [
     {
      "from": "E2",
      "to": "E3"
     },
     {
      "from": "E2",
      "to": "E7"
     }
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "The two redundant arrows are removed",
   "where": {
    "fn": "OrderAssignedEvents",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p>Eleven arrows remain. The tray stage's chain E2 → E3 is gone, but tray 11 still moves after tray 10, now through a1's chain.</p>",
   "code": "  if(const auto reduced = plan.event_dag.RemoveRedundantEdges(); !reduced) {\n    return stdx::Unexpected(reduced.error());\n  }",
   "reads": [
    [
     "redundant",
     "E2 → E3, E2 → E7"
    ]
   ],
   "writes": [
    [
     "arrows",
     "11"
    ]
   ],
   "dag": {
    "remove_edges": [
     {
      "from": "E2",
      "to": "E3"
     },
     {
      "from": "E2",
      "to": "E7"
     }
    ]
   }
  },
  {
   "stage": "agvs",
   "title": "No bay or charger transition: AssignAgvs returns the assigned plan",
   "where": {
    "fn": "OrderTransitionsAroundAgvLifts",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/move_ordering.cpp"
   },
   "text": "<p>The last pass (renamed from <code>OrderAllTransitionsAroundAgvLifts</code>) orders bay and charger transitions around the lifts of the AGVs that use them, and fails if an order would close a cycle. This plan has no transition, so it changes nothing. <code>AssignAgvs</code> returns the <code>AssignedPlan</code>: twelve events and eleven arrows. The context still holds the tray stage's DAG, three unassigned tray moves.</p>",
   "code": "  const auto ordering_opt = event_dag.GetTopologicalOrdering();\n  // ...\n  for(const auto event_vertex : ordering_opt.value()) {\n    const auto event = event_dag.GetEvent(event_vertex);\n\n    if(const auto* bay_transition = dynamic_cast<const BayTransition*>(event.get())) {\n    // ...\n    else if(const auto* vecs_transition = dynamic_cast<const VecsTransition*>(event.get())) {",
   "reads": [
    [
     "transitions",
     "none"
    ]
   ],
   "writes": [
    [
     "result",
     "the AssignedPlan"
    ]
   ]
  },
  {
   "stage": "agvs",
   "title": "StoreAssignedPlan: the plan's DAG and its copies replace the context's",
   "where": {
    "fn": "task_planning::agv_assignment::StoreAssignedPlan",
    "file": "src/planner/scheduler/src/task_planning/agv_assignment/agv_assignment.cpp"
   },
   "text": "<p><code>AssignAgvs</code> has returned; its state is gone. In <code>Plan()</code>, <code>StoreAssignedPlan</code> checks that the plan's DAG holds <code>ResolveEvent</code> of each entity's last event still in the context's DAG: its copy, or the event itself if it was not copied. <code>last_event_by_entity</code> is pointed at those: tray 13's entry now names this stage's copy of E1. The plan's DAG, <code>first_event_by_tray</code> and AGV evictions then replace the context's, which no longer refers to the tray stage's moves (its clone of E1, E2 and E3). Both equal the AGV stage's recording.</p>",
   "code": "  for(const auto& [entity, event] : ctx.last_event_by_entity) {\n    if(ctx.event_dag.Has(event) && !assigned_plan.event_dag.Has(assigned_plan.ResolveEvent(event))) {\n  // ...\n  for(auto& [entity, event] : ctx.last_event_by_entity) {\n    event = assigned_plan.ResolveEvent(event);\n  }\n  auto&& [event_dag, first_event_by_tray, agv_evictions, cloned_event_by_input_event] =\n      std::move(assigned_plan);\n  ctx.event_dag = std::move(event_dag);\n  ctx.first_event_by_tray = std::move(first_event_by_tray);\n  ctx.agv_evictions = std::move(agv_evictions);",
   "reads": [
    [
     "assigned plan",
     "12 events, 11 arrows; first_event_by_tray 10: E2, 11: E3, 13: E1 (copies)"
    ],
    [
     "ctx.last_event_by_entity[t13]",
     "E1 (the tray stage's clone)"
    ]
   ],
   "writes": [
    [
     "ctx.last_event_by_entity[t13]",
     "E1's copy"
    ],
    [
     "ctx.event_dag",
     "the plan's DAG"
    ],
    [
     "ctx.first_event_by_tray",
     "10: E2, 11: E3, 13: E1 (the copies)"
    ],
    [
     "ctx.agv_evictions",
     "none"
    ]
   ],
   "dag": {
    "focus": [
     "E1",
     "E2",
     "E3"
    ]
   },
   "tables": [
    {
     "table": "ctx.last_event_by_entity",
     "key": "t13",
     "value": "E1"
    },
    {
     "table": "ctx.first_event_by_tray",
     "key": "10",
     "value": "E2"
    },
    {
     "table": "ctx.first_event_by_tray",
     "key": "11",
     "value": "E3"
    },
    {
     "table": "ctx.first_event_by_tray",
     "key": "13",
     "value": "E1"
    },
    {
     "table": "state.plan.first_event_by_tray",
     "clear": true
    },
    {
     "table": "state.last_event_by_agv",
     "clear": true
    },
    {
     "table": "state.last_occupying_agv_by_node",
     "clear": true
    },
    {
     "table": "state.last_pickup_move_by_agv",
     "clear": true
    },
    {
     "table": "state.pending_events",
     "clear": true
    }
   ],
   "check": {
    "name": "agv_assignment output.dag",
    "events": [
     "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Lower lift",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Lower lift",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Raise lift",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Raise lift",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 |Src: 2087@90 |Dst: 2135@90",
     "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 |Src: 2134@90 |Dst: 2119@90",
     "Task ID: 0 AGV_MOVE Agv ID: 2 Discrete Change: a2 Lower lift",
     "Task ID: 0 AGV_MOVE Agv ID: 2 Discrete Change: a2 Raise lift",
     "Task ID: 0 AGV_MOVE Agv ID: 2 Discrete Change: a2 |Src: 2147@90 |Dst: 2150@90",
     "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: 1",
     "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: 1",
     "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 2"
    ],
    "edges": [
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Lower lift",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 |Src: 2087@90 |Dst: 2135@90"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Raise lift",
      "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: 1"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Raise lift",
      "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: 1"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 |Src: 2087@90 |Dst: 2135@90",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Raise lift"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 |Src: 2134@90 |Dst: 2119@90",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Raise lift"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 2 Discrete Change: a2 Raise lift",
      "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 2"
     ],
     [
      "Task ID: 0 AGV_MOVE Agv ID: 2 Discrete Change: a2 |Src: 2147@90 |Dst: 2150@90",
      "Task ID: 0 AGV_MOVE Agv ID: 2 Discrete Change: a2 Raise lift"
     ],
     [
      "Task ID: 0 TRAY_MOVE Tray ID: 10 Dest: 2087@90 Agv ID: 1",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Lower lift"
     ],
     [
      "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: 1",
      "Task ID: 0 AGV_MOVE Agv ID: 1 Discrete Change: a1 Lower lift"
     ],
     [
      "Task ID: 0 TRAY_MOVE Tray ID: 11 Dest: 2117@90 Agv ID: 1",
      "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 2"
     ],
     [
      "Task ID: 0 TRAY_MOVE Tray ID: 13 Dest: 2068@0 Agv ID: 2",
      "Task ID: 0 AGV_MOVE Agv ID: 2 Discrete Change: a2 Lower lift"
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
   "title": "Plan(): the repark check and a second reduction change nothing",
   "where": {
    "fn": "Scheduler::Plan",
    "file": "src/planner/scheduler/src/scheduler.cpp"
   },
   "text": "<p><code>CheckRetrievedTraysCanBeReparked</code> (renamed from <code>CheckRetrievedTraysCanLeaveBays</code>) looks only at <code>RETRIEVE</code> jobs; this plan has none. <code>RemoveRedundantEdges</code> runs again and finds nothing left to remove.</p>",
   "code": "  if(const auto tray_repark_after_retrieve =\n          task_planning::CheckRetrievedTraysCanBeReparked(services_, *ctx, validated_state.value());\n      !tray_repark_after_retrieve) {\n  // ...\n  if(const auto redundant_edge_removal = ctx->event_dag.RemoveRedundantEdges(); !redundant_edge_removal) {",
   "reads": [
    [
     "RETRIEVE jobs",
     "none"
    ],
    [
     "arrows",
     "11"
    ]
   ],
   "writes": [
    [
     "arrows",
     "11 (unchanged)"
    ]
   ]
  },
  {
   "stage": "after",
   "title": "The event DAG is final; the action DAG is built from it",
   "where": {
    "fn": "Scheduler::Plan",
    "file": "src/planner/scheduler/src/scheduler.cpp"
   },
   "text": "<p><code>ValidateEventSequence</code> replays the events to catch bad orders before motion planning. <code>PlanMotions</code> then gives each event its timing and trajectory, and <code>BuildActionGraph</code> builds the action DAG, a different graph, from these twelve events and eleven arrows. The first two are free functions (<code>validation.cpp</code>, <code>motion_planning.cpp</code>); <code>BuildActionGraph</code> is still a <code>Scheduler</code> member. The exercise ends here.</p>",
   "code": "  if(const auto event_sequence_validation = ValidateEventSequence(services_, *ctx);\n      !event_sequence_validation) {\n  // ...\n  const auto planned_timeline_or = PlanMotions(services_, *ctx, is_cost_audit_enabled_, logger_);\n  // ...\n  auto action_graph = BuildActionGraph(ctx, planned_timeline);",
   "reads": [
    [
     "ctx.event_dag",
     "12 events, 11 arrows"
    ]
   ],
   "writes": [
    [
     "next",
     "PlanMotions, BuildActionGraph"
    ]
   ]
  }
 ]
};
